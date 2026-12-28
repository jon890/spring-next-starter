package com.example.starter.shared.error;

import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.MessageSourceResolvable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.ErrorResponse;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * 컨트롤러에서 나온 모든 오류를 {@link ApiErrorResponse} 로 답한다. 규칙은 docs/code-rules/rule-6.md 가 갖는다.
 *
 * <p>Spring MVC 의 오류(입력 오류, 없는 경로, 받지 않는 메서드 등)를 어떤 상태로 답할지는 부모 클래스가 정한다. 여기서는 본문과 로그만 정한다.
 * 컨트롤러에 오기 전에 난 오류는 {@link FallbackErrorController} 가 답한다.
 *
 * <p>Spring Security 를 넣으면 {@code AccessDeniedException} 과 {@code AuthenticationException} 은 받아서 다시 던진다. 그러지 않으면
 * {@link #handleUnexpected} 가 먼저 받아 403 과 401 이 500 으로 나간다.
 */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Object> handleApi(ApiException ex, WebRequest request) {
        ApiErrorResponse body = new ApiErrorResponse(ex.code().name(), ex.getMessage());
        return respond(ex, body, new HttpHeaders(), ex.code().status(), request);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Object> handleUnexpected(Exception ex, WebRequest request) {
        return handleExceptionInternal(ex, null, new HttpHeaders(), ErrorCode.INTERNAL_ERROR.status(), request);
    }

    /** 부모 클래스는 405 마다 보낸 메서드를 WARN 으로 따로 남긴다. 다른 4xx 와 같은 로그 한 줄만 남기려고 바꾼다. */
    @Override
    protected ResponseEntity<Object> handleHttpRequestMethodNotSupported(
            HttpRequestMethodNotSupportedException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return handleExceptionInternal(ex, null, headers, status, request);
    }

    /** 부모 클래스가 Spring MVC 의 오류마다 상태와 헤더(405 의 {@code Allow} 등)를 정한 뒤 부른다. */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(
            Exception ex, Object body, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ApiErrorResponse error = new ApiErrorResponse(ErrorCode.from(status).name(), message(ex, body, status));
        return respond(ex, error, headers, status, request);
    }

    private ResponseEntity<Object> respond(
            Exception ex, ApiErrorResponse error, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        log(ex, error.code(), status, request);
        // Spring 의 예외가 준 헤더는 고칠 수 없어 복사한다.
        HttpHeaders copied = new HttpHeaders();
        copied.putAll(headers);
        // 형식을 정해 두면 text/event-stream 이나 text/html 만 받는 요청도 오류 본문을 받는다.
        copied.setContentType(MediaType.APPLICATION_JSON);
        return super.handleExceptionInternal(ex, error, copied, status, request);
    }

    /**
     * 주소, 인자, 본문, 오류 메시지에는 사용자가 보낸 값이 있을 수 있어 남기지 않는다. 경로는 {@code /api/orders/{id}} 같은 틀로 남긴다.
     *
     * <p>5xx 만 원인을 찾을 수 있게 스택을 남긴다. 예외를 만들 때 메시지에 입력값을 넣지 않는다.
     */
    private static void log(Exception ex, String code, HttpStatusCode status, WebRequest request) {
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE,
                RequestAttributes.SCOPE_REQUEST);
        String route = pattern == null ? "-" : pattern.toString();
        String cause = ex.getClass().getSimpleName();
        if (status.is5xxServerError()) {
            log.error("request failed: status={} code={} route={}", status.value(), code, route, ex);
        } else if (ex instanceof NoResourceFoundException || ex instanceof NoHandlerFoundException) {
            // 서버 결함이 아니고, 주소를 훑는 요청이 자주 온다.
            log.debug("no such path: status={} code={} cause={}", status.value(), code, cause);
        } else {
            log.info("request rejected: status={} code={} route={} cause={}", status.value(), code, route, cause);
        }
    }

    /** 5xx 의 까닭은 응답에 담지 않는다. 4xx 는 무엇을 고쳐 보내야 하는지 알린다. */
    private static String message(Exception ex, Object body, HttpStatusCode status) {
        if (status.is5xxServerError()) {
            return "internal error";
        }
        return switch (ex) {
            case MethodArgumentNotValidException invalid -> describe(null, invalid.getAllErrors());
            case HandlerMethodValidationException invalid -> invalid.getParameterValidationResults().stream()
                    .map(result -> describe(result.getMethodParameter().getParameterName(),
                            result.getResolvableErrors()))
                    .collect(Collectors.joining(", "));
            case NoResourceFoundException _,NoHandlerFoundException _ -> "no such path";
            default -> body instanceof ProblemDetail problem
                    ? problem.getDetail()
                    : ex instanceof ErrorResponse response ? response.getBody().getDetail() : "invalid request";
        };
    }

    /** {@code name must not be blank} 처럼 칸이나 인자의 이름과 까닭을 잇는다. 오류의 순서는 실행마다 달라 정렬한다. */
    private static String describe(String parameter, List<? extends MessageSourceResolvable> errors) {
        Stream<String> messages = errors.stream().map(error -> {
            if (error instanceof FieldError field) {
                // 형 변환 오류의 기본 메시지에는 Java 타입 이름이 들어 있다.
                return field.getField() + " "
                        + (field.isBindingFailure() ? "has an invalid format" : field.getDefaultMessage());
            }
            return parameter == null ? error.getDefaultMessage() : parameter + " " + error.getDefaultMessage();
        });
        return messages.sorted().collect(Collectors.joining(", "));
    }
}
