package com.example.starter.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/** rule-9: 함께 쓰는 컨텍스트의 시계와 예약 작업이 다른 테스트에 영향을 주지 않는지 확인한다. DB 는 {@link DatabaseCleanupListenerTest} 가 본다. */
@IntegrationTest
class SharedStateTest {

    @Autowired
    private MutableClock clock;

    @RepeatedTest(2)
    @DisplayName("앞 테스트가 옮긴 시계가 다음 테스트에 남지 않는다")
    void resetsClockAfterEachTest() {
        assertThat(clock.instant()).isEqualTo(TestClockConfig.START);

        clock.advance(Duration.ofDays(1));
    }

    @Test
    @DisplayName("시간대를 바꾼 시계도 테스트가 옮긴 시각을 따라간다")
    void zonedClockFollows() {
        Clock seoul = clock.withZone(ZoneId.of("Asia/Seoul"));

        clock.advance(Duration.ofHours(15));

        assertThat(LocalDate.now(seoul)).isEqualTo(LocalDate.of(2026, 1, 2));
    }

    @Test
    @DisplayName("예약 작업은 테스트 설정이 있으면 저절로 돌지 않고, 없으면 돈다")
    void doesNotRunScheduledMethods() throws InterruptedException {
        try (var context = new AnnotationConfigApplicationContext(ScheduledProbe.class)) {
            assertThat(context.getBean(ScheduledProbe.class).ran.await(5, TimeUnit.SECONDS)).isTrue();
        }
        try (var context = new AnnotationConfigApplicationContext(ScheduledProbe.class, TestSchedulingConfig.class)) {
            assertThat(context.getBean(ScheduledProbe.class).ran.await(200, TimeUnit.MILLISECONDS)).isFalse();
        }
    }
}

/** 띄우자마자 도는 예약 작업이다. */
@TestConfiguration(proxyBeanMethods = false)
@EnableScheduling
class ScheduledProbe {

    final CountDownLatch ran = new CountDownLatch(1);

    @Scheduled(fixedDelay = 1000)
    void run() {
        ran.countDown();
    }
}
