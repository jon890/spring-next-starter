package com.example.starter.shared.logging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.example.starter.support.IntegrationTest;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

/** rule-14: 요청 번호를 확인한다. */
@IntegrationTest
class RequestIdFilterTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    @DisplayName("성공과 오류 응답 모두에 요청마다 다른 번호를 헤더로 준다")
    void addsHeaderToEveryResponse() throws Exception {
        assertThat(UUID.fromString(requestId("/api/system/info")))
                .isNotEqualTo(UUID.fromString(requestId("/no-such-path")));
    }

    @Test
    @DisplayName("클라이언트가 보낸 번호 대신 서버가 만든 번호를 로그와 응답에 똑같이 남기고, 요청이 끝나면 지운다")
    void ignoresClientValueAndCleansUp() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/");
        request.addHeader(RequestIdFilter.HEADER, "client-value");
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicReference<String> logged = new AtomicReference<>();
        MockFilterChain chain = new MockFilterChain(new HttpServlet() {
            private static final long serialVersionUID = 1L;

            @Override
            protected void doGet(HttpServletRequest req, HttpServletResponse res) {
                logged.set(MDC.get(RequestIdFilter.LOG_FIELD));
            }
        });

        new RequestIdFilter().doFilter(request, response, chain);

        assertThat(logged.get()).isNotNull()
                .isNotEqualTo("client-value")
                .isEqualTo(response.getHeader(RequestIdFilter.HEADER));
        assertThat(MDC.get(RequestIdFilter.LOG_FIELD)).isNull();
    }

    private String requestId(String path) throws Exception {
        return mockMvc.perform(get(path)).andReturn().getResponse().getHeader(RequestIdFilter.HEADER);
    }
}
