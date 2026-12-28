package com.example.starter.shared.logging;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 요청마다 번호를 만들어 그 요청의 로그({@code request_id})와 응답 헤더에 붙인다. 규칙은 docs/code-rules/rule-14.md 가 갖는다.
 *
 * <p>번호는 늘 서버가 만든다. 클라이언트가 보낸 번호를 쓰면 로그에 아무 글이나 넣을 수 있다. 다른 스레드로 넘긴 일의 로그에는 붙지 않는다.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter {

    static final String HEADER = "X-Request-Id";
    static final String LOG_FIELD = "request_id";

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String requestId = UUID.randomUUID().toString();
        response.setHeader(HEADER, requestId);
        try (MDC.MDCCloseable _ = MDC.putCloseable(LOG_FIELD, requestId)) {
            chain.doFilter(request, response);
        }
    }
}
