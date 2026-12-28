# rule-8: 마이그레이션은 실제 MySQL 에서도 적용되고, 모든 문자열 칸의 정렬 규칙이 같다

## 까닭

평소 테스트는 Docker 없이 빨리 돌게 MySQL 모드의 H2 를 쓴다. H2 를 통과한 SQL 이 MySQL 에서는 실패할 수 있다.

`CREATE TABLE` 에 정렬 규칙을 적지 않으면 서버 기본값을 따른다. 서버마다 기본값이 달라 테이블끼리 정렬 규칙이 어긋날 수 있고, 어긋난 두 칸을 비교하면 MySQL 이 오류 1267 로 거절한다.

## 지키는 방법

- 새 테이블의 끝에 `ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci` 를 적는다.
- MySQL 버전은 `compose.yaml` 의 이미지 한 곳에서 정한다. 운영과 같은 버전으로 둔다. 검사 스크립트도 이 값을 읽는다.
- MySQL 에서만 다르게 도는 쿼리를 쓰면 그 테스트에 `@Tag("mysql")` 을 붙인다. H2 로 도는 `./gradlew test` 에서는 빠지고 아래 명령에서 돈다.

## 예외

- 쿠폰 번호나 토큰처럼 대소문자를 구분할 칸에는 `COLLATE utf8mb4_bin` 을 적어도 된다. MySQL 은 `_bin` 칸과 다른 칸의 비교를 `_bin` 으로 하므로 오류 1267 이 나지 않는다. 테이블의 기본값은 바꾸지 않는다.
- Flyway 가 스스로 만드는 `flyway_schema_history` 는 보지 않는다.

## 검사

```bash
# cwd: 저장소 루트. Docker 가 있어야 한다
node scripts/checks/check-mysql.ts
```

일회용 MySQL 을 띄워 `MysqlSchemaTest` 를 돌리고 컨테이너를 지운다. CI 의 `mysql` job 도 같은 명령을 돌린다.
`MysqlSchemaTest` 는 빈 DB 에 마이그레이션을 모두 적용하고 Hibernate 가 엔티티와 스키마를 대조하며(`ddl-auto: validate`) 뜨는지, 모든 테이블과 문자열 칸의 정렬 규칙이 같은지 본다.
