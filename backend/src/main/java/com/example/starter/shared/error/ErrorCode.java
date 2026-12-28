package com.example.starter.shared.error;

import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;

/**
 * 클라이언트에 돌려주는 고정 오류 코드다.
 *
 * <p>화면이 구분해야 하는 업무 오류가 생기면 {@code ORDER_CLOSED(HttpStatus.CONFLICT)} 처럼 여기에 더하고 {@link ApiException} 으로 던진다.
 */
public enum ErrorCode {
    /** 요청이 잘못됐다. 415 처럼 Spring 이 더 자세한 4xx 상태를 정한 오류도 이 코드로 답한다. */
    INVALID_REQUEST(HttpStatus.BAD_REQUEST),
    NOT_FOUND(HttpStatus.NOT_FOUND),
    METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR);

    private final HttpStatus status;

    ErrorCode(HttpStatus status) {
        this.status = status;
    }

    public HttpStatus status() {
        return status;
    }

    /** Spring 이 상태만 정한 오류의 코드다. */
    static ErrorCode from(HttpStatusCode status) {
        if (status.is5xxServerError()) {
            return INTERNAL_ERROR;
        }
        return switch (status.value()) {
            case 404 -> NOT_FOUND;
            case 405 -> METHOD_NOT_ALLOWED;
            default -> INVALID_REQUEST;
        };
    }
}
