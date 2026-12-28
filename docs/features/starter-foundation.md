# 시작 템플릿 기반

템플릿이 처음부터 갖는 실행 골격과 검사가 지금 어떻게 동작하는지 적는다.
합의한 요구사항과 인수 조건은 [`starter-foundation/spec.md`](starter-foundation/spec.md) 가 갖는다.

## 실행 흐름

1. `compose.yaml` 이 로컬 MySQL(`starter` 데이터베이스)을 띄운다. healthcheck 는 TCP 접속으로 본다.
2. backend 가 기동하며 Flyway 가 `db/migration` 을 적용하고(늦게 머지한 낮은 버전도 적용한다), Hibernate 가 엔티티와 스키마를 대조한다.
3. web 의 첫 화면이 요청마다 서버에서 `GET {BACKEND_URL}/api/system/info` 를 부른다. 답이 오면 애플리케이션 이름과 서버 시각을 보인다. 실패하면 까닭(접속 실패, 시간 초과, 오류 답, 읽을 수 없는 답)에 맞는 문구를 보인다.

API 의 경로와 응답은 `contracts/` 의 계약이 정한다. 진입 파일이 기능마다 나눈 파일을 잇는다. 고치는 순서는 [`contracts/README.md`](../../contracts/README.md) 가 갖는다.

오류가 나면 backend 는 `{"code", "message"}` 한 가지 모양으로 답한다. 상태와 로그 수준은 [rule-6](../code-rules/rule-6.md) 이 갖는다.

## 검사 흐름

| 언제 | 무엇이 | 돌리는 것 |
| --- | --- | --- |
| push 전 | `scripts/dev/check-local.ts --fast` | 공개 정보, 규칙 목록, 문서 링크, 마이그레이션, 계약 파일, 도구 버전, 스크립트 테스트, PR 크기, web 의 lint·포맷·계약 타입·타입·테스트, backend 의 포맷·Checkstyle·테스트 |
| PR 과 main push | `.github/workflows/ci.yml` | public-safe(공개 정보, 규칙 목록, 문서 링크, 마이그레이션, 계약 파일, 도구 버전, 스크립트 테스트), backend(`./gradlew build`. 포맷과 Checkstyle 포함), mysql(`scripts/checks/check-mysql.ts`), images(`scripts/checks/check-images.ts`), web(lint, 포맷, 계약 타입, 타입, 테스트, 빌드, 화면 테스트) |
| Ready PR | `.github/workflows/claude-code-review.yml` | secret 이 있으면 Claude 리뷰, 없으면 건너뜀. 기준은 [`docs/code-review.md`](../code-review.md) |
| main 의 Gradle 설정이 바뀔 때 | `.github/workflows/dependency-submission.yml` | backend 의 의존성 목록을 GitHub 에 알린다 |
| PR | `.github/workflows/pr-size.yml` | 운영 코드 변경 줄. 400줄을 넘으면 `size:large` 라벨, 1500줄을 넘으면 경고. 크기로는 실패하지 않는다 |

실제 MySQL 검사와 이미지 검사는 Docker 가 있어야 해서 로컬 검사에 넣지 않고 따로 돌린다.
로컬 검사는 `origin/main` 과의 공통 조상을 구하지 못하면(예: 원격이 없는 새 저장소) PR 크기 단계를 건너뛰고 알린다.
각 검사의 정확한 조건은 그 스크립트와 workflow 가 갖는다. 코드 규칙은 [`docs/code-rules/INDEX.md`](../code-rules/INDEX.md) 가 갖는다.
