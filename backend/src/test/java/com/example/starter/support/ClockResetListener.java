package com.example.starter.support;

import org.springframework.test.context.TestContext;
import org.springframework.test.context.support.AbstractTestExecutionListener;

/** 테스트가 끝날 때마다 {@link MutableClock} 을 처음 시각으로 되돌린다. {@link IntegrationTest} 가 등록한다. */
public class ClockResetListener extends AbstractTestExecutionListener {

    @Override
    public void afterTestMethod(TestContext testContext) {
        testContext.getApplicationContext().getBean(MutableClock.class).set(TestClockConfig.START);
    }
}
