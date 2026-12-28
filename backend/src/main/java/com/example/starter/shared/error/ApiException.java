package com.example.starter.shared.error;

/**
 * 정해진 {@link ErrorCode} 로 답할 업무 오류다.
 *
 * <p>메시지는 응답 본문에 그대로 나간다. 내부 사정이나 비밀값을 적지 않는다.
 */
public class ApiException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final ErrorCode code;

    public ApiException(ErrorCode code, String message) {
        this(code, message, null);
    }

    public ApiException(ErrorCode code, String message, Throwable cause) {
        super(message, cause);
        this.code = code;
    }

    public ErrorCode code() {
        return code;
    }
}
