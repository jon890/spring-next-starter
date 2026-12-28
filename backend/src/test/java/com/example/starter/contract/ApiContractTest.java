package com.example.starter.contract;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.starter.shared.error.ErrorCode;
import com.example.starter.support.IntegrationTest;
import java.util.Arrays;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/** rule-12: 컨트롤러와 오류 코드가 contracts/openapi.yaml 과 같은지 본다. 응답의 모양은 {@link ApiContractConfig} 가 대조한다. */
@IntegrationTest
class ApiContractTest {

    private final ApiContract contract = ApiContract.load();

    /** actuator 는 다른 매핑이 맡아 여기 들어 있지 않다. */
    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping mapping;

    @Test
    @DisplayName("컨트롤러의 경로와 메서드가 계약과 같다. 한쪽에만 있으면 실패한다")
    void controllersMatchContract() {
        Set<String> operations = new TreeSet<>();
        mapping.getHandlerMethods().keySet().forEach(info -> info.getPatternValues().stream()
                .filter(path -> !path.equals("/error") && !path.startsWith("/test/"))
                .forEach(path -> {
                    assertThat(info.getMethodsCondition().getMethods()).as("%s 는 받는 메서드를 정한다", path).isNotEmpty();
                    info.getMethodsCondition().getMethods()
                            .forEach(method -> operations.add(ApiContract.operation(method.name(), path)));
                }));

        assertThat(operations).as("컨트롤러(실제)와 contracts/openapi.yaml(기대)의 API")
                .containsExactlyInAnyOrderElementsOf(contract.operations());
    }

    @Test
    @DisplayName("backend 의 오류 코드가 계약의 ErrorCode 와 같다")
    void errorCodesMatchContract() {
        assertThat(Arrays.stream(ErrorCode.values()).map(Enum::name))
                .containsExactlyInAnyOrderElementsOf(contract.errorCodes());
    }
}
