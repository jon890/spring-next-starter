# rule-9: 통합 테스트는 Spring 컨텍스트 하나를 함께 쓴다

## 까닭

Spring 은 설정이 다른 테스트마다 컨텍스트를 새로 띄운다. 테스트마다 `@MockitoBean` 이나 `@TestPropertySource` 를 붙이면 기동이 테스트 시간의 대부분을 차지하고, 띄워 둔 컨텍스트가 메모리를 채운다.

컨텍스트와 함께 DB 와 시계도 나눠 쓴다. 앞 테스트가 남긴 줄이나 옮긴 시각이 있으면 실행 순서에 따라 결과가 달라진다. 예약 작업이 저절로 돌면 테스트가 준비한 줄을 다른 스레드가 바꾼다.

## 지키는 방법

- 통합 테스트에는 `support/IntegrationTest` 하나만 붙인다. `@MockitoBean`, `@TestPropertySource`, `@Import`, `@WebMvcTest`, 테스트 안의 `@TestConfiguration` 처럼 컨텍스트를 나누는 선언을 두지 않는다.
- 바깥 시스템의 대역은 `support` 에 빈으로 만들어 `IntegrationTest` 의 `@Import` 에 더하고 모든 테스트가 함께 쓴다. `TestClockConfig` 가 그 예다.
- 빈이 필요 없는 테스트는 Spring 없이 객체를 직접 만들어 돌린다.
- 테스트는 저장한 줄을 지우거나 시계를 되돌리지 않는다. `DatabaseCleanupListener` 와 `ClockResetListener` 가 테스트마다 컨텍스트가 뜬 직후로 되돌린다. 자동 번호는 되돌리지 않으므로 id 의 값을 기대하지 않는다.
- `@Scheduled` 메서드는 통합 테스트에서 저절로 돌지 않는다(`TestSchedulingConfig`). 테스트가 직접 부른다.

## 예외

`IntegrationTest` 만 예외다. 모든 테스트에 필요한 설정은 거기에 더한다.

## 검사

`ArchitectureRulesTest.TESTS_SHARE_ONE_CONTEXT` 가 테스트 클래스와 그 필드, 메서드의 애너테이션을 본다. 직접 만든 애너테이션이 위 선언을 품고 있어도 잡는다.
DB 를 되돌리는지는 `DatabaseCleanupListenerTest` 가, 시계와 예약 작업은 `SharedStateTest` 가 본다.
