package com.example.starter.contract;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcBuilderCustomizer;
import org.springframework.context.annotation.Bean;

/** rule-12: 통합 테스트가 MockMvc 로 받은 모든 응답을 계약과 대조한다. 테스트마다 따로 부르지 않아도 된다. */
@TestConfiguration(proxyBeanMethods = false)
public class ApiContractConfig {

    /** 계약과 맞는 성공 응답을 받은 API 다. {@link ApiContractCoverageTest} 가 본다. */
    static final Set<String> SUCCEEDED = ConcurrentHashMap.newKeySet();

    @Bean
    MockMvcBuilderCustomizer verifyApiContract() {
        ApiContract contract = ApiContract.load();
        return builder -> builder.alwaysExpect(result -> contract.verify(result).ifPresent(SUCCEEDED::add));
    }
}
