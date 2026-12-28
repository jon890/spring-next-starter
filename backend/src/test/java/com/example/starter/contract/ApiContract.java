package com.example.starter.contract;

import com.networknt.schema.Error;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SpecificationVersion;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.http.HttpStatusCode;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.servlet.HandlerMapping;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * API 의 원본인 contracts/ 를 읽어 실제 응답과 대조한다. 규칙은 docs/code-rules/rule-12.md 가 갖는다.
 *
 * <p>스키마 검증기는 {@code $ref} 를 풀며 본문을 검사하는 일만 맡는다. 어느 응답과 대조할지는 이 클래스가 고른다.
 */
final class ApiContract {

    private static final Set<String> METHODS = Set.of("get", "post", "put", "patch", "delete");
    private static final String ERROR_SCHEMA = "#/components/schemas/ApiErrorResponse";

    private final ObjectMapper mapper = JsonMapper.builder().build();
    private final SchemaRegistry schemas = SchemaRegistry.withDefaultDialect(SpecificationVersion.DRAFT_2020_12);
    private final ObjectNode document;

    /** 나눠 둔 파일을 한 문서로 합친다. 스키마 이름이 파일끼리 겹치지 않는 것은 check-contracts.ts 가 지킨다. */
    ApiContract(Path directory) {
        try (Stream<Path> files = Files.walk(directory)) {
            Map<Path, JsonNode> documents = files.filter(file -> file.toString().endsWith(".yaml"))
                    .collect(Collectors.toMap(Path::normalize, this::read));
            document = (ObjectNode) documents.remove(directory.resolve("openapi.yaml").normalize());
            linkPaths(directory, documents);
            documents.values().forEach(file -> mergeComponents(file.path("components")));
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
        document.findParents("$ref").forEach(ApiContract::pointInside);
        document.at("/components/schemas").forEach(ApiContract::rejectUnknownFields);
    }

    private JsonNode read(Path file) {
        try {
            return mapper.valueToTree(new Yaml().load(Files.readString(file)));
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    /** 진입 파일의 {@code ./system.yaml#/paths/~1api~1system~1info} 를 그 파일의 내용으로 바꾼다. */
    private void linkPaths(Path directory, Map<Path, JsonNode> documents) {
        ObjectNode paths = (ObjectNode) document.get("paths");
        for (String path : List.copyOf(paths.propertyNames())) {
            String[] reference = paths.get(path).path("$ref").asString().split("#", 2);
            JsonNode item = documents.get(directory.resolve(reference[0]).normalize()).at(reference[1]);
            if (item.isMissingNode()) {
                throw new IllegalStateException("contracts/openapi.yaml 의 %s 가 가리키는 경로가 없다".formatted(path));
            }
            paths.set(path, item);
        }
    }

    private void mergeComponents(JsonNode components) {
        components.properties().forEach(kind -> {
            ObjectNode merged = document.withObject("/components/" + kind.getKey());
            kind.getValue().properties().forEach(entry -> merged.set(entry.getKey(), entry.getValue()));
        });
    }

    /** 모두 한 문서에 합쳤으므로 참조에서 파일 이름을 뺀다. */
    private static void pointInside(JsonNode holder) {
        String reference = holder.get("$ref").asString();
        ((ObjectNode) holder).put("$ref", reference.substring(reference.indexOf('#')));
    }

    /** 계약에 있는 {@code GET /api/orders/{}} 의 목록이다. 경로 변수는 자리만 견주려고 이름을 뺀다. */
    Set<String> operations() {
        Set<String> operations = new TreeSet<>();
        document.path("paths").properties().forEach(path -> path.getValue().propertyNames().stream()
                .filter(METHODS::contains)
                .forEach(method -> operations.add(operation(method, path.getKey()))));
        return operations;
    }

    static String operation(String method, String path) {
        return method.toUpperCase(Locale.ROOT) + " " + path.replaceAll("\\{[^}]*}", "{}");
    }

    Set<String> errorCodes() {
        return document.at("/components/schemas/ErrorCode/enum").valueStream()
                .map(JsonNode::asString)
                .collect(Collectors.toCollection(TreeSet::new));
    }

    /**
     * 계약에 있는 API 의 응답과, 어디서 났든 모든 오류 응답을 대조한다. 그 밖의 경로(actuator, 테스트 전용 API)는 지나간다.
     *
     * @return 계약에 있는 API 가 성공으로 답했으면 {@link #operations()} 에 든 그 이름
     */
    Optional<String> verify(MvcResult result) throws IOException {
        MockHttpServletResponse response = result.getResponse();
        String method = result.getRequest().getMethod().toLowerCase(Locale.ROOT);
        Object route = result.getRequest().getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        String name = operation(method, String.valueOf(route));
        JsonNode operation = route == null ? null : find(name);
        if (operation != null) {
            verifyBody(result, schemaOf(operation, response.getStatus(), method + " " + route));
        } else if (HttpStatusCode.valueOf(response.getStatus()).isError()) {
            verifyBody(result, mapper.createObjectNode().put("$ref", ERROR_SCHEMA));
        }
        return operation == null || HttpStatusCode.valueOf(response.getStatus()).isError()
                ? Optional.empty()
                : Optional.of(name);
    }

    private JsonNode find(String operation) {
        for (var path : document.path("paths").properties()) {
            for (var method : path.getValue().properties()) {
                if (operation(method.getKey(), path.getKey()).equals(operation)) {
                    return method.getValue();
                }
            }
        }
        return null;
    }

    /** 본문이 없는 응답(204)이면 null 이다. */
    private JsonNode schemaOf(JsonNode operation, int status, String name) {
        JsonNode responses = operation.path("responses");
        JsonNode response = responses.has(String.valueOf(status))
                ? responses.get(String.valueOf(status))
                : HttpStatusCode.valueOf(status).isError() ? responses.get("default") : null;
        if (response == null) {
            throw new AssertionError("%s 의 %d 응답이 계약에 없다".formatted(name, status));
        }
        if (response.has("$ref")) {
            response = document.at(response.get("$ref").asString().substring(1));
        }
        if (!response.has("content")) {
            return null;
        }
        JsonNode schema = response.path("content").path("application/json").get("schema");
        if (schema == null) {
            throw new AssertionError("%s 의 %d 응답에 application/json 스키마가 없다".formatted(name, status));
        }
        return schema;
    }

    private void verifyBody(MvcResult result, JsonNode schema) throws IOException {
        String body = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
        String name = result.getRequest().getMethod() + " " + result.getRequest().getRequestURI();
        if (schema == null) {
            if (!body.isEmpty()) {
                throw new AssertionError("%s: 계약에는 본문이 없는데 응답에 본문이 있다".formatted(name));
            }
            return;
        }
        // 스키마 안의 $ref 가 문서의 맨 위에서 시작하므로 components 를 함께 준다.
        ObjectNode root = mapper.createObjectNode();
        root.set("components", document.get("components"));
        root.setAll((ObjectNode) schema);
        List<Error> errors = schemas.getSchema(root)
                .validate(mapper.readTree(body), context -> context.executionConfig(config -> config
                        .formatAssertionsEnabled(true)));
        if (!errors.isEmpty()) {
            throw new AssertionError("%s: 응답이 contracts/ 의 계약과 다르다%n%s".formatted(name,
                    errors.stream().map(Error::toString).collect(Collectors.joining("\n"))));
        }
    }

    /** 응답에만 있는 칸도 찾는다. 계약이 additionalProperties 를 적은 모양은 그 뜻을 따른다. */
    private static void rejectUnknownFields(JsonNode schema) {
        if (schema instanceof ObjectNode object && object.has("properties") && !object.has("additionalProperties")) {
            object.put("additionalProperties", false);
        }
        schema.forEach(ApiContract::rejectUnknownFields);
    }

    static ApiContract load() {
        return new ApiContract(Path.of("../contracts"));
    }
}
