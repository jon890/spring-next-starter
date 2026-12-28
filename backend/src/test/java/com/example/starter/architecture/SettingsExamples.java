package com.example.starter.architecture;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** rule-16 의 예다. Good 은 따라 쓸 모양이고 Bad 는 규칙이 잡아야 하는 모양이다. 쓰는 까닭은 HttpClientExamples 와 같다. */
final class SettingsExamples {

    private SettingsExamples() {}

    @Validated
    @ConfigurationProperties("example")
    record GoodSettings(Duration timeout) {}

    @ConfigurationProperties("example")
    record BadSettings(Duration timeout) {}
}
