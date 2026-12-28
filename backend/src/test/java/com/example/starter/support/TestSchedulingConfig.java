package com.example.starter.support;

import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.beans.factory.support.BeanDefinitionRegistryPostProcessor;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.config.TaskManagementConfigUtils;

/**
 * 통합 테스트에서 {@code @Scheduled} 메서드가 저절로 돌지 않게 한다. 테스트는 그 메서드를 직접 부른다.
 *
 * <p>{@code @EnableScheduling} 을 어디에 붙였든 그것이 등록하는 빈을 뺀다. 저절로 돌면 테스트가 준비한 줄을 다른 스레드가 바꾼다.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestSchedulingConfig {

    @Bean
    static BeanDefinitionRegistryPostProcessor scheduledMethodsDoNotRun() {
        return TestSchedulingConfig::removeScheduledProcessor;
    }

    private static void removeScheduledProcessor(BeanDefinitionRegistry registry) {
        String processor = TaskManagementConfigUtils.SCHEDULED_ANNOTATION_PROCESSOR_BEAN_NAME;
        if (registry.containsBeanDefinition(processor)) {
            registry.removeBeanDefinition(processor);
        }
    }
}
