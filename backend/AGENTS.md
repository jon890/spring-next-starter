# backend

Spring Boot 4.1 과 Java 25, Gradle(Kotlin DSL)을 쓴다. JDK 25 가 없으면 Gradle toolchain 이 내려받는다. 운영 DB 는 MySQL, 테스트 DB 는 MySQL 모드의 H2 이고 스키마는 Flyway 가 만든다.

저장소 전체에 걸리는 규칙은 루트 [`AGENTS.md`](../AGENTS.md) 가 갖는다.

## 변경 전에 고를 규칙

| 변경 대상 | 규칙 |
| --- | --- |
| 시각과 감사 필드 | [rule-1](../docs/code-rules/rule-1.md) |
| 테스트 이름 | [rule-3](../docs/code-rules/rule-3.md) |
| 통합 테스트 | [rule-9](../docs/code-rules/rule-9.md) |
| 패키지와 의존 방향, 트랜잭션 | [rule-4](../docs/code-rules/rule-4.md) |
| 설정 값과 비밀값 | [rule-5](../docs/code-rules/rule-5.md), [rule-16](../docs/code-rules/rule-16.md) |
| 바깥 HTTP 호출 | [rule-17](../docs/code-rules/rule-17.md) |
| 운영 로그와 요청 번호 | [rule-14](../docs/code-rules/rule-14.md) |
| 이미지, 상태 확인, 지표 | [이미지 검사](../scripts/checks/check-images.ts)의 머리말 |
| API 의 경로와 응답 | [rule-12](../docs/code-rules/rule-12.md) |
| 오류 응답과 오류 로그 | [rule-6](../docs/code-rules/rule-6.md) |
| 코드 모양과 import | [rule-10](../docs/code-rules/rule-10.md) |
| 마이그레이션 | [rule-7](../docs/code-rules/rule-7.md), [rule-8](../docs/code-rules/rule-8.md) |

## 패키지 배치

`com.example.starter.<기능>.<층>` 으로 나눈다. 층은 `presentation`, `application`, `domain`, `infra` 이고 의존 방향은 [rule-4](../docs/code-rules/rule-4.md) 가 정한다.
바깥 HTTP 호출은 트랜잭션을 열기 전이나 커밋한 뒤에 한다. 트랜잭션 안에서 부르면 응답을 기다리는 동안 DB 연결을 쥐고 있는다.

오래전에 읽은 엔티티를 통째로 저장하지 않는다. 그 사이 다른 요청이 바꾼 칸을 되돌린다. 예약 작업처럼 읽고 나서 늦게 쓰는 코드는 `UPDATE … WHERE status = …` 처럼 필요한 칸만 조건을 붙여 고친다.

여러 기능이 함께 쓰는 설정과 부모 타입은 `shared` 에 둔다.

- `shared/config/ClockConfig`: 현재 시각을 주는 `Clock` 빈
- `shared/config/JpaAuditingConfig`, `shared/domain/BaseTimeEntity`: 엔티티의 `created_at`, `updated_at` 을 `Clock` 으로 채운다
- `shared/error`: 업무 오류로 던지는 `ApiException` 과 코드 목록 `ErrorCode`, 모든 오류를 같은 모양으로 답하는 처리기
- `shared/logging/RequestIdFilter`: 요청마다 번호를 만들어 로그와 응답 헤더에 붙인다
- `system/presentation/SystemInfoController`: web 이 연결을 확인하는 예시 API(`GET /api/system/info`). 새 기능을 만들 때 지우거나 바꿔도 된다

## 마이그레이션

`src/main/resources/db/migration/V<YYYYMMDDHHMMSS>__<설명>.sql` 로 더한다. 버전은 UTC 작성 시각이다. 이름을 짓는 법과 예외는 [rule-7](../docs/code-rules/rule-7.md) 이 갖는다.
테이블과 컬럼 이름은 lower_snake_case 로 쓴다.
시각은 `Instant` 로 다루고 UTC 로 저장한다(`hibernate.jdbc.time_zone: UTC`).
`BaseTimeEntity` 를 상속한 엔티티의 테이블에는 `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL` 을 둔다.
**main 에 머지한 마이그레이션 파일은 고치지 않는다.** Flyway 가 주석까지 체크섬에 넣어 기동이 멈춘다.
테이블을 바꾸는 SQL 과 데이터를 고치는 SQL 은 파일을 나눈다.
새 테이블의 끝에는 `ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci` 를 적는다. 까닭은 [rule-8](../docs/code-rules/rule-8.md) 이 갖는다.
`src/test/resources/db/test-migration/` 은 테스트 전용 테이블이다. 운영 DB 에는 적용되지 않는다.

## 테스트

통합 테스트는 `support/IntegrationTest` 애너테이션 하나만 붙인다. 테스트마다 설정이 다르면 Spring 컨텍스트가 여러 번 떠 느려진다([rule-9](../docs/code-rules/rule-9.md)).
테스트가 바꾼 DB 와 시계는 테스트가 끝날 때마다 되돌아간다. 저장한 줄을 직접 지우지 않는다.
시각은 `MutableClock` 을 주입받아 정하고 옮긴다. 예약 작업(`@Scheduled`)은 저절로 돌지 않으므로 그 메서드를 직접 부른다.

```bash
# cwd: backend/
./gradlew test                                   # 테스트와 ArchUnit 규칙
./gradlew test --tests '*ArchitectureRulesTest'  # 구조 규칙만
node ../scripts/checks/check-mysql.ts            # 실제 MySQL 에서 마이그레이션과 스키마 검사. Docker 가 있어야 한다
./gradlew spotlessApply                          # Java 포맷을 고친다
./gradlew check                                  # 테스트, 포맷, Checkstyle
./gradlew build                                  # 컴파일 경고도 실패로 본다(-Werror)
```
