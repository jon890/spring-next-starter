package com.example.starter.contract;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcBuilderCustomizer;
import org.springframework.context.annotation.Bean;

/** rule-12: 통합 테스트가 MockMvc 로 받은 모든 응답을 계약과 대조한다. 테스트마다 따로 부르지 않아도 된다. */
@TestConfiguration(proxyBeanMethods = false)
public class ApiContractConfig {

    @Bean
    MockMvcBuilderCustomizer verifyApiContract() {
        ApiContract contract = ApiContract.load();
        return builder -> builder.alwaysExpect(contract::verify);
    }
}
