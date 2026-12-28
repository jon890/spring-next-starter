# rule-1: 현재 시각은 주입된 Clock 으로 구한다

## 까닭

`Instant.now()` 처럼 시각을 직접 구하면 테스트가 시각을 정할 수 없다.
만료, 정렬, 감사 필드처럼 시각에 따라 결과가 달라지는 코드를 검증하지 못한다.

## 지키는 방법

`java.time.Clock` 빈을 생성자로 받아 `clock.instant()` 를 쓴다. 날짜가 필요하면 시간대를 정해 `LocalDate.now(clock.withZone(ZoneId.of("Asia/Seoul")))` 로 쓴다.
빈은 `shared/config/ClockConfig` 가 만든다. 통합 테스트는 `support/TestClockConfig` 가 `MutableClock` 으로 바꾼다.

## 예외

없음. 테스트 코드는 검사하지 않는다.

## 검사

운영 코드의 호출과 메서드 참조(`Instant::now`)를 `ArchitectureRulesTest` 가 본다.

- `NO_DIRECT_NOW`: `Clock` 을 넘기지 않은 `java.time` 의 `now`(시간대를 넘긴 것도 포함), `System.currentTimeMillis`, `new Date()`, `Calendar.getInstance` 와 `new GregorianCalendar()`
- `SYSTEM_CLOCK_ONLY_IN_CONFIG`: `shared.config` 밖에서 시스템 시계를 만드는 `Clock.systemUTC`, `Clock.system`, `Clock.tickSeconds` 등
