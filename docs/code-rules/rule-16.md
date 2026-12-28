# rule-16: 설정은 검증하는 타입으로 받고, 기본값은 application.yml 한 곳에만 둔다

## 까닭

빠지거나 틀린 설정이 기동할 때 드러나지 않으면, 그 설정을 처음 쓰는 요청이 실패할 때에야 안다.
기본값이 yml 과 코드에 함께 있으면 어느 값이 쓰이는지 두 곳을 견줘야 한다.

## 지키는 방법

- 여러 값을 묶는 설정은 `@ConfigurationProperties` 를 붙인 record 로 받고(칸에 기본값을 적을 수 있는 class 는 쓰지 않는다) `@Validated` 를 함께 붙인다. 칸에는 `@NotNull`, `@Positive` 같은 조건을 적는다.
- 기본값은 `application.yml` 에만 적는다. `@DefaultValue`, `@Value("${이름:기본값}")`, record 의 생성자에서 넣는 값으로 두지 않는다.
- 환경마다 다른 값은 `${DB_URL:...}` 처럼 yml 에서 환경 변수로 받는다.

```java
@Validated
@ConfigurationProperties("payment")
record PaymentSettings(@NotNull URI baseUrl, @NotNull Duration readTimeout) {}
```

이 타입을 빈으로 쓰려면 `@Configuration` 클래스에 `@EnableConfigurationProperties(PaymentSettings.class)` 를 붙인다.

## 예외

없음.

## 검사

`ArchitectureRulesTest` 의 두 규칙이 본다. `SettingsExamples` 의 예로 실제로 잡는지 함께 확인한다.

- `SETTINGS_ARE_VALIDATED_RECORDS`: `@ConfigurationProperties` 타입이 record 이고 `@Validated` 가 있는지
- `DEFAULTS_ONLY_IN_YML`: 운영 코드에 `@DefaultValue` 나 기본값이 있는 `@Value` 가 없는지

record 의 생성자에서 `null` 을 기본값으로 바꾸는 것은 잡지 못한다. 리뷰에서 본다.
