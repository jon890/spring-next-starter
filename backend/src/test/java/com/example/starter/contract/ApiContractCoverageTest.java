package com.example.starter.contract;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;

/**
 * rule-12: 계약의 API 마다 통합 테스트가 성공하는 응답을 한 번은 받았는지 본다. 받지 않은 응답은 계약과 대조되지 않기 때문이다.
 *
 * <p>다른 테스트가 남긴 기록을 보므로 맨 뒤에 돈다. 순서는 junit-platform.properties 가 켠다. 이 클래스만 따로 돌리면 실패한다.
 */
@Order(Integer.MAX_VALUE)
class ApiContractCoverageTest {

    @Test
    @DisplayName("계약의 API 마다 성공하는 응답을 받는 통합 테스트가 있다. 전체 테스트를 돌릴 때만 맞다")
    void everyOperationIsCalled() {
        assertThat(ApiContractConfig.SUCCEEDED).as("통합 테스트가 성공하는 응답을 받은 API")
                .containsAll(ApiContract.load().operations());
    }
}
