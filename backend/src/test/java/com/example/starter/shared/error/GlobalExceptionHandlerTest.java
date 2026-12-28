package com.example.starter.shared.error;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.example.starter.support.IntegrationTest;
import jakarta.servlet.RequestDispatcher;
import java.util.Locale;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** rule-6: 오류 응답의 모양과 로그 수준을 확인한다. */
@IntegrationTest
class GlobalExceptionHandlerTest {

    @Autowired
    private MockMvc mockMvc;

    private final Logger logger = (Logger) LoggerFactory.getLogger(GlobalExceptionHandler.class);
    private final ListAppender<ILoggingEvent> logs = new ListAppender<>();

    @BeforeEach
    void setUp() {
        logger.setLevel(Level.DEBUG);
        logs.start();
        logger.addAppender(logs);
    }

    @AfterEach
    void tearDown() {
        logger.detachAppender(logs);
        logger.setLevel(null);
    }

    @Test
    @DisplayName("본문의 칸이 틀리면 400 과 틀린 칸을 모두 알리고, 보낸 값은 로그에 남기지 않는다")
    void reportsInvalidBody() throws Exception {
        expectError(postBody("{\"name\": \" \", \"count\": -98765}"), 400, "INVALID_REQUEST",
                "count must be greater than 0, name must not be blank");

        assertLogged(Level.INFO, "-98765");
        assertThat(logs.list.getFirst().getFormattedMessage()).contains("route=/test/errors/body");
    }

    @Test
    @DisplayName("JSON 으로 읽을 수 없는 본문은 500 이 아니라 400 으로 답하고, 본문을 로그에 남기지 않는다")
    void reportsUnreadableBody() throws Exception {
        expectError(postBody("{secret-value"), 400, "INVALID_REQUEST", "Failed to read request");

        assertLogged(Level.INFO, "secret-value");
    }

    @Test
    @DisplayName("경로 변수의 형식이 틀리면 400 으로 답하고, 보낸 값은 로그에 남기지 않는다")
    void reportsTypeMismatch() throws Exception {
        expectError(get("/test/errors/items/secret-value?size=1"), 400, "INVALID_REQUEST",
                "Failed to convert 'id' with value: 'secret-value'");

        assertLogged(Level.INFO, "secret-value");
        assertThat(logs.list.getFirst().getFormattedMessage()).contains("route=/test/errors/items/{id}");
    }

    @Test
    @DisplayName("필수 인자가 없으면 400 으로 답하고 빠진 인자를 알린다")
    void reportsMissingParameter() throws Exception {
        expectError(get("/test/errors/items/1"), 400, "INVALID_REQUEST", "Required parameter 'size' is not present.");
    }

    @Test
    @DisplayName("인자가 허용 범위를 넘으면 400 으로 답하고 그 인자를 알린다")
    void reportsInvalidParameter() throws Exception {
        expectError(get("/test/errors/items/1?size=101"), 400, "INVALID_REQUEST",
                "size must be less than or equal to 100");
    }

    @Test
    @DisplayName("폼 칸의 형식이 틀리면 400 으로 답하고 Java 타입 이름을 드러내지 않는다")
    void reportsFormTypeMismatchWithoutJavaTypes() throws Exception {
        expectError(get("/test/errors/form?name=a&count=many"), 400, "INVALID_REQUEST", "count has an invalid format");
    }

    @Test
    @DisplayName("없는 경로는 500 이 아니라 404 로 답하고, 경로를 뺀 DEBUG 로그만 남긴다")
    void reportsUnknownPath() throws Exception {
        expectError(get("/no-such-path"), 404, "NOT_FOUND", "no such path");

        assertLogged(Level.DEBUG, "no-such-path");
    }

    @Test
    @DisplayName("받지 않는 메서드는 405 로 답하고 받는 메서드를 Allow 헤더로 알린다")
    void reportsUnsupportedMethod() throws Exception {
        expectError(post("/test/errors/unexpected"), 405, "METHOD_NOT_ALLOWED", "Method 'POST' is not supported.")
                .andExpect(header().string("Allow", "GET"));

        assertLogged(Level.INFO, "POST");
    }

    @Test
    @DisplayName("본문의 미디어 타입을 받지 않으면 Spring 이 정한 415 를 그대로 쓰고 같은 모양으로 답한다")
    void keepsStatusDecidedBySpring() throws Exception {
        expectError(post("/test/errors/body").contentType(MediaType.TEXT_PLAIN).content("a"), 415, "INVALID_REQUEST",
                "Content-Type 'text/plain;charset=UTF-8' is not supported.");
    }

    @Test
    @DisplayName("ApiException 은 정한 코드와 메시지로 답한다")
    void reportsApiException() throws Exception {
        expectError(get("/test/errors/api-exception"), 404, "NOT_FOUND", "order not found");

        assertLogged(Level.INFO, "order not found");
    }

    @Test
    @DisplayName("ResponseStatusException 도 정한 상태를 지키며 같은 모양으로 답한다")
    void reportsResponseStatusException() throws Exception {
        expectError(get("/test/errors/status-exception"), 409, "INVALID_REQUEST", "already closed");
    }

    @Test
    @DisplayName("예상하지 못한 오류는 까닭을 숨긴 500 으로 답하고, 스택과 함께 ERROR 로 남긴다")
    void hidesUnexpectedCause() throws Exception {
        expectError(get("/test/errors/unexpected"), 500, "INTERNAL_ERROR", "internal error");

        assertThat(logs.list).singleElement().satisfies(event -> {
            assertThat(event.getLevel()).isEqualTo(Level.ERROR);
            assertThat(event.getThrowableProxy().getClassName()).isEqualTo(IllegalStateException.class.getName());
        });
    }

    @Test
    @DisplayName("HTML 만 받겠다는 요청에도 오류는 JSON 으로 답한다")
    void answersJsonRegardlessOfAccept() throws Exception {
        expectError(get("/no-such-path").accept(MediaType.TEXT_HTML), 404, "NOT_FOUND", "no such path");
    }

    @Test
    @DisplayName("컨트롤러에 오기 전에 거절된 요청도 그 상태와 같은 모양으로 답한다")
    void reportsErrorRaisedBeforeController() throws Exception {
        expectError(get("/error").requestAttr(RequestDispatcher.ERROR_STATUS_CODE, 401), 401, "INVALID_REQUEST",
                "request rejected");
        expectError(get("/error").requestAttr(RequestDispatcher.ERROR_STATUS_CODE, 500), 500, "INTERNAL_ERROR",
                "internal error");
        expectError(get("/error"), 404, "NOT_FOUND", "request rejected");
    }

    private static MockHttpServletRequestBuilder postBody(String json) {
        return post("/test/errors/body").contentType(MediaType.APPLICATION_JSON).content(json);
    }

    private ResultActions expectError(MockHttpServletRequestBuilder request, int status, String code, String message)
            throws Exception {
        RequestBuilder english = request.locale(Locale.ENGLISH);
        String expected = "{\"code\": \"%s\", \"message\": \"%s\"}".formatted(code, message);
        return mockMvc.perform(english)
                .andExpect(status().is(status))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(content().json(expected, JsonCompareMode.STRICT));
    }

    private void assertLogged(Level level, String hidden) {
        assertThat(logs.list).singleElement().satisfies(event -> {
            assertThat(event.getLevel()).isEqualTo(level);
            assertThat(event.getFormattedMessage()).doesNotContain(hidden);
            assertThat(event.getThrowableProxy()).isNull();
        });
    }
}
