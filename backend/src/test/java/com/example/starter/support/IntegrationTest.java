package com.example.starter.support;

import com.example.starter.contract.ApiContractConfig;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestExecutionListeners;
import org.springframework.test.context.TestExecutionListeners.MergeMode;

/**
 * 통합 테스트가 함께 쓰는 Spring 컨텍스트 설정이다.
 *
 * <p>테스트마다 설정이 다르면 컨텍스트가 여러 번 떠 느려진다. 통합 테스트는 이 애너테이션만 붙인다(docs/code-rules/rule-9.md).
 * 테스트가 바꾼 DB 와 시계는 {@link DatabaseCleanupListener} 와 {@link ClockResetListener} 가 되돌린다.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import({TestClockConfig.class, TestSchedulingConfig.class, ApiContractConfig.class})
@TestExecutionListeners(listeners = {DatabaseCleanupListener.class,
        ClockResetListener.class}, mergeMode = MergeMode.MERGE_WITH_DEFAULTS)
public @interface IntegrationTest {}
