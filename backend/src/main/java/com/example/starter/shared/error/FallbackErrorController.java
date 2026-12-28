package com.example.starter.shared.error;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.webmvc.error.ErrorController;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 컨트롤러에 오기 전에 난 오류를 {@link ApiErrorResponse} 로 답한다. 필터의 예외나 {@code sendError} 가 그 예다.
 *
 * <p>서블릿 컨테이너가 그 요청을 {@code /error} 로 다시 보낸다. 이 빈이 없으면 Spring Boot 가 다른 모양의 본문으로 답한다.
 */
@RestController
public class FallbackErrorController implements ErrorController {

    @RequestMapping("/error")
    public ResponseEntity<ApiErrorResponse> error(HttpServletRequest request) {
        // 상태가 없으면 누가 /error 를 직접 부른 것이다.
        HttpStatusCode status = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE) instanceof Integer value
                ? HttpStatusCode.valueOf(value)
                : HttpStatus.NOT_FOUND;
        String message = status.is5xxServerError() ? "internal error" : "request rejected";
        return ResponseEntity.status(status)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new ApiErrorResponse(ErrorCode.from(status).name(), message));
    }
}
