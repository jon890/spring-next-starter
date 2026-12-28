# 코드 규칙 목록

번호는 고정하며 폐지한 번호를 다시 쓰지 않는다. 폐지한 번호: 2, 11, 15
규칙의 까닭과 예외는 각 `rule-N.md` 가, 정확한 실행 조건과 범위는 연결한 검사 코드가 갖는다.

이 목록은 `scripts/checks/check-rule-index.ts` 가 확인한다.
표의 줄과 규칙 파일이 짝을 이루는지, 검사 파일이 그 번호를 언급하는지, 폐지한 번호를 다시 쓰지 않는지, 규칙 수가 상한을 넘지 않는지를 본다.

## 채택 기준

- 규칙은 코드가 갖출 상태로 쓴다. 하지 말아야 할 행동의 나열로 쓰지 않는다.
- **겪은 문제이고 검사로 막을 수 있는 것만 규칙으로 둔다.** 일어날 법한 일을 미리 규칙으로 만들지 않는다. 검사할 수 없는 것은 `AGENTS.md` 에 한 줄로 적는다.
- 컴파일러나 프레임워크가 이미 막거나, 검사의 메시지만 보고 고칠 수 있으면 규칙 문서를 두지 않는다. 까닭은 그 검사의 머리말에 적는다.
- 새 조건은 먼저 있는 규칙에 합친다. 규칙 수의 상한은 `check-rule-index.ts` 의 `RULE_LIMIT` 이다. 상한에 닿으면 올리기 전에 합치거나 뺄 규칙을 찾는다.
- 새 규칙은 문서와 검사를 같은 PR 에 넣는다.
- 검사를 고치면 일부러 위반을 만들어 잡히는지 본다.

## 규칙

| 번호 | 규칙 한 문장 | 검사 |
| --- | --- | --- |
| [rule-1](rule-1.md) | 현재 시각은 주입된 Clock 으로 구한다. | [NO_DIRECT_NOW](../../backend/src/test/java/com/example/starter/architecture/ArchitectureRulesTest.java) |
| [rule-3](rule-3.md) | 테스트 문장은 메서드의 DisplayName 으로 쓴다. | [TEST_METHODS_HAVE_DISPLAY_NAME](../../backend/src/test/java/com/example/starter/architecture/ArchitectureRulesTest.java) |
| [rule-4](rule-4.md) | 층은 정한 방향으로만 의존하고, 트랜잭션은 application 이 연다. | [CLASSES_BELONG_TO_LAYER](../../backend/src/test/java/com/example/starter/architecture/ArchitectureRulesTest.java), [LAYER_DIRECTION](../../backend/src/test/java/com/example/starter/architecture/ArchitectureRulesTest.java), [TRANSACTIONAL_ONLY_IN_APPLICATION](../../backend/src/test/java/com/example/starter/architecture/ArchitectureRulesTest.java) |
| [rule-5](rule-5.md) | 추적 파일에 비밀값, 개인 정보, 운영 값을 두지 않는다. | [공개 정보 검사](../../scripts/checks/check-public-safe.ts) |
| [rule-6](rule-6.md) | 모든 오류를 code 와 message 를 가진 같은 모양으로 답한다. | [GlobalExceptionHandlerTest](../../backend/src/test/java/com/example/starter/shared/error/GlobalExceptionHandlerTest.java) |
| [rule-7](rule-7.md) | 마이그레이션은 작성 시각으로 버전을 짓고, main 에 머지한 파일은 고치지 않는다. | [마이그레이션 검사](../../scripts/checks/check-migrations.ts) |
| [rule-8](rule-8.md) | 마이그레이션은 실제 MySQL 에서도 적용되고, 모든 문자열 칸의 정렬 규칙이 같다. | [MysqlSchemaTest](../../backend/src/test/java/com/example/starter/MysqlSchemaTest.java), [MySQL 검사](../../scripts/checks/check-mysql.ts) |
| [rule-9](rule-9.md) | 통합 테스트는 Spring 컨텍스트 하나를 함께 쓴다. | [TESTS_SHARE_ONE_CONTEXT](../../backend/src/test/java/com/example/starter/architecture/ArchitectureRulesTest.java), [DatabaseCleanupListenerTest](../../backend/src/test/java/com/example/starter/support/DatabaseCleanupListenerTest.java), [SharedStateTest](../../backend/src/test/java/com/example/starter/support/SharedStateTest.java) |
| [rule-10](rule-10.md) | 코드 모양은 포매터와 lint 가 정하고, 저장소 전체를 검사한다. | [Spotless](../../backend/build.gradle.kts), [Checkstyle](../../backend/config/checkstyle/checkstyle.xml), [oxfmt](../../web/.oxfmtrc.json), [oxlint](../../web/oxlint.config.mts) |
| [rule-12](rule-12.md) | API 의 모양은 contracts/ 의 계약이 원본이다. | [계약 파일 검사](../../scripts/checks/check-contracts.ts), [ApiContractTest](../../backend/src/test/java/com/example/starter/contract/ApiContractTest.java), [ApiContractConfig](../../backend/src/test/java/com/example/starter/contract/ApiContractConfig.java), [ApiContractCoverageTest](../../backend/src/test/java/com/example/starter/contract/ApiContractCoverageTest.java) |
| [rule-13](rule-13.md) | 웹은 서버에서 lib/backend.ts 의 함수로만 backend 를 부른다. | [no-restricted-globals](../../web/oxlint.config.mts), [backend-request.test.ts](../../web/test/backend-request.test.ts) |
| [rule-14](rule-14.md) | 운영 로그는 JSON 한 줄이고, 요청마다 서버가 만든 번호가 붙는다. | [RequestIdFilterTest](../../backend/src/test/java/com/example/starter/shared/logging/RequestIdFilterTest.java) |
| [rule-16](rule-16.md) | 설정은 검증하는 타입으로 받고, 기본값은 application.yml 한 곳에만 둔다. | [SETTINGS_ARE_VALIDATED_RECORDS](../../backend/src/test/java/com/example/starter/architecture/ArchitectureRulesTest.java), [DEFAULTS_ONLY_IN_YML](../../backend/src/test/java/com/example/starter/architecture/ArchitectureRulesTest.java) |
| [rule-17](rule-17.md) | 바깥을 부르는 HTTP 클라이언트는 연결과 응답의 시간 제한을 정한다. | [HTTP_CLIENTS_HAVE_TIMEOUTS](../../backend/src/test/java/com/example/starter/architecture/ArchitectureRulesTest.java) |

## 규칙을 더하는 순서

1. 다음 번호로 `rule-N.md` 를 만든다. 까닭, 예외, 검사를 적는다.
2. 검사를 만든다. ArchUnit 규칙이면 `ArchitectureRulesTest` 에 상수와 테스트를 더하고 주석이나 DisplayName 에 `rule-N` 을 적는다.
3. 위 표에 줄을 더한다.
4. 일부러 위반을 만들어 검사가 잡는지 본 뒤 되돌린다.
5. `node scripts/checks/check-rule-index.ts` 로 목록을 확인한다.
