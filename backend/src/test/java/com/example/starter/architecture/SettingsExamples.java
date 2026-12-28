package com.example.starter.architecture;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

/** rule-16 의 예다. Good 은 따라 쓸 모양이고 Bad 는 규칙이 잡아야 하는 모양이다. 쓰는 까닭은 HttpClientExamples 와 같다. */
final class SettingsExamples {

    private SettingsExamples() {}

    @Validated
    @ConfigurationProperties("example")
    record GoodSettings(Duration timeout) {}

    static class GoodValue {
        GoodValue(@Value("${example.timeout}") Duration timeout) {}
    }

    @ConfigurationProperties("example")
    record BadNotValidated(Duration timeout) {}

    @Validated
    @ConfigurationProperties("example")
    record BadDefaultValue(@DefaultValue("3s") Duration timeout) {}

    @Validated
    @ConfigurationProperties("example")
    static class BadFieldDefault {
        Duration timeout = Duration.ofSeconds(3);
    }

    static class BadValueParameter {
        BadValueParameter(@Value("${example.timeout:3s}") Duration timeout) {}
    }

    static class BadValueField {
        @Value("${example.timeout:3s}")
        Duration timeout;
    }
}
