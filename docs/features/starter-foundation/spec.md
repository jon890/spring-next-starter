# 시작 템플릿 기반

## 목표

다른 사람이 이 template repository 로 새 저장소를 만들고 README 만 보고 backend 와 web 을 띄울 수 있다.
처음부터 규칙과 검사, CI 가 함께 있어 비밀값이나 개인 정보가 공개 저장소에 들어가기 전에 막힌다.

## 범위

이번 PR 의 범위는 「실행되는 최소 골격, README 사용법, CI, 공개 정보 검사」 다.

- backend: Spring Boot 골격, MySQL 과 Flyway, 감사 필드(생성·수정 시각), 예시 API 하나, ArchUnit 으로 검사하는 코드 규칙
- web: Next.js 골격, 서버에서 backend 를 불러 연결 상태를 보이는 예시 화면
- 규칙과 도구: `AGENTS.md`, 코드 규칙 번호 체계, PR 크기 경고, 공개 정보 검사, 로컬 빠른 검사, 편집기 설정과 줄바꿈 고정(`.editorconfig`, `.gitattributes`)
- CI: GitHub Actions 의 public-safe, backend, web, pr-size, 선택 기능인 Claude 코드 리뷰
- 문서: 영어 `README.md` 와 한국어 `README.ko.md`

범위 밖이며 뒤 PR 로 미루는 것:

- 인증과 사용자 관리, 서버가 내는 API 문서
- 자동 수정 도구(OpenRewrite), 파일 길이 기준
- 패키지 이름을 한 번에 바꾸는 스크립트, 이미지 게시와 배포

규칙과 도구는 다른 저장소에서 쓰던 것을 일반화해 옮긴다. 특정 제품에 딸린 규칙, 용어, 운영 절차는 옮기지 않는다.

## 요구사항과 인수 조건

| ID | 요구사항 | 관측할 인수 조건 |
| --- | --- | --- |
| R1 | backend 가 MySQL 에 붙어 뜨고 예시 API 와 health 를 돌려준다 | `docker compose up -d --wait mysql` 뒤 `./gradlew bootRun` 이 뜨고 `GET /api/system/info` 가 애플리케이션 이름과 시각을, `GET /readyz` 가 `UP` 을 돌려준다 |
| R2 | 엔티티의 생성·수정 시각을 주입된 Clock 으로 채운다 | `BaseTimeEntityTest` 가 저장 때 두 시각이 시계 값과 같고, 수정 때 `updated_at` 만 바뀌는 것을 확인한다 |
| R3 | 코드 규칙이 검사와 연결된다 | `ArchitectureRulesTest` 가 ArchUnit 으로 볼 수 있는 규칙을 검사하고, 일부러 위반을 만들면 실패한다. `check-rule-index.ts` 가 목록과 파일, 검사의 짝을 확인한다 |
| R4 | web 이 서버에서 backend 를 불러 연결 상태를 보인다 | backend 가 떠 있으면 첫 화면에 `Connected to starter` 가, 꺼져 있으면 `Not connected` 가 보인다. 오류나 읽을 수 없는 답이 오면 그 까닭이 보이고, 어느 때도 화면이 깨지지 않는다 |
| R5 | 공개 정보 검사가 비밀값과 개인 정보를 막는다 | 개인키 머리말, 토큰 모양, 예시 도메인이 아닌 메일 주소, 설정 파일에 바로 적은 비밀번호를 추적 파일에 넣으면 `check-public-safe.ts` 가 1 로 끝나고 줄 위치만 보인다. 값 목록 파일을 주면 그 값도 잡는다 |
| R6 | 큰 PR 을 알린다 | `pr-size.ts` 가 운영 코드·테스트·문서를 나눠 세고, 운영 코드가 1500줄을 넘으면 경고를 내고 0 으로 끝난다. lockfile 과 Gradle wrapper 는 세지 않는다 |
| R7 | 로컬 빠른 검사 하나로 push 전 검사를 돈다 | `node scripts/dev/check-local.ts --fast` 가 공개 정보, 규칙 목록, PR 크기, web 의 lint·포맷·타입, backend 테스트를 돌고 처음 실패한 단계에서 멈춘다 |
| R8 | CI 가 PR 과 main push 에서 같은 검사를 돈다 | PR 에서 public-safe, backend, web, pr-size job 이 통과한다. action 은 커밋 SHA 로 고정돼 있다 |
| R9 | README 대로 처음 쓰는 사람이 띄울 수 있다 | 이 저장소를 새 폴더로 복제해 README 의 준비물과 명령만으로 backend 와 web 을 띄우고 R1, R4 를 관측한다 |
| R10 | secret 이 있으면 Claude 가 PR 을 리뷰하고, 없으면 건너뛴다 | secret 이 없는 저장소의 Ready PR 에서 `claude-review-enabled` 가 통과하고 `claude-review` 는 skipped 다. secret 을 넣은 저장소에서는 리뷰 댓글이 달린다 |
| R11 | 모든 오류를 `code` 와 `message` 를 가진 같은 모양으로 답한다 | 틀린 입력은 400, 없는 경로는 404, 받지 않는 메서드는 405, 그 밖의 서버 오류는 500 이고 본문의 칸은 둘뿐이다. 5xx 는 ERROR, 4xx 는 INFO, 없는 경로는 DEBUG 로 남고 4xx 로그에는 보낸 값이 없다 |
| R12 | 마이그레이션 버전이 겹치지 않고, main 에 머지한 파일이 바뀌지 않는다 | 이름이 UTC 작성 시각이 아니거나 버전이 같으면 `check-migrations.ts` 가 1 로 끝난다. `origin/main` 에 있는 파일을 고치거나 지워도 1 로 끝난다. 견줄 기준을 찾지 못하면 2 로 끝난다 |
| R13 | 마이그레이션이 실제 MySQL 에서 적용되고 엔티티와 맞는다 | `check-mysql.ts` 가 `compose.yaml` 과 같은 버전의 빈 MySQL 에서 backend 를 띄운다. 적용에 실패하거나, 엔티티와 어긋나거나, 정렬 규칙이 다른 칸이 있으면 1 로 끝난다. `./gradlew test` 는 그대로 Docker 없이 돈다 |
| R14 | 통합 테스트가 컨텍스트 하나를 함께 쓰고 서로 영향을 주지 않는다 | 테스트에 `@MockitoBean` 처럼 컨텍스트를 나누는 선언을 두면 `ArchitectureRulesTest` 가 실패한다. 앞 테스트가 저장한 줄과 옮긴 시각은 다음 테스트에 보이지 않고, 예약 작업은 저절로 돌지 않는다 |
| R15 | 층의 의존 방향과 트랜잭션의 자리가 정해져 있다 | 기능의 클래스가 정한 네 층 밖에 있거나, 컨트롤러가 저장소를 바로 부르거나, `domain` 이 다른 층을 쓰거나, `application` 밖에 `@Transactional` 을 붙이면 `ArchitectureRulesTest` 가 실패한다 |
| R16 | 코드 모양을 도구가 정하고 전체를 검사한다 | Java 의 포맷이 다르거나 쓰지 않는 import, 별표 import, 빈 catch, 중괄호 없는 제어문이 있으면 `./gradlew check` 가 실패한다. web 은 `pnpm lint` 와 `pnpm format:check` 가 실패한다 |
| R17 | 도구 버전을 한 곳에서 정한다 | CI 와 로컬 검사가 `.tool-versions` 를 읽는다. `packageManager`, Gradle toolchain, 문서의 버전이 다르면 `check-tool-versions.ts` 가 1 로 끝난다 |
| R18 | API 계약과 구현이 어긋나지 않는다 | 컨트롤러와 계약 가운데 한쪽에만 있는 경로가 있거나, 응답의 칸이 계약과 다르거나, 성공하는 응답을 받는 통합 테스트가 없는 API 가 있으면 backend 테스트가 실패한다. 웹이 계약에 없는 칸을 보내면 `pnpm typecheck` 가 실패한다. 계약만 고치고 타입을 다시 만들지 않으면 `pnpm contract:check` 가 실패한다 |
| R19 | 웹은 서버에서 도우미로만 backend 를 부르고 실패 까닭을 안다 | `web/src` 에서 `fetch` 나 `backend-request.ts` 의 함수를 직접 부르면 `pnpm lint` 가 실패한다. 접속 실패, 시간 초과, 오류 답, HTML 답을 구분하고 보낸 값을 뺀 로그 한 줄을 남긴다 |
| R20 | 운영 로그를 요청마다 찾을 수 있다 | 운영 이미지의 backend 로그는 모두 JSON 한 줄이다. 서버가 만든 번호가 로그의 `request_id`, 응답의 `X-Request-Id`, web 의 실패 로그에 똑같이 남고, 클라이언트가 보낸 번호는 쓰지 않는다 |
| R21 | 두 이미지가 안전하게 뜨고 끝난다 | 관리자 권한 없이 돌고 상태 확인이 통과한다. 지표는 관리 포트에서만 나온다. `docker stop` 뒤 강제로 끊기지 않고 끝난다 |
| R22 | 틀린 설정과 멈춘 바깥 서비스에 대비한다 | `@Validated` 없는 `@ConfigurationProperties`, 코드에 둔 설정의 기본값, 시간 제한 없는 HTTP 클라이언트가 있으면 `ArchitectureRulesTest` 가 실패한다 |
| R23 | 취약한 의존성을 알림으로 받는다 | `Dependency submission` 을 돌리면 저장소의 의존성 그래프에 Gradle 의존성이 보인다 |
| R24 | 계약 파일이 기능마다 나뉘고 서로 얽히지 않는다 | 기능 파일이 다른 기능 파일을 가리키거나, 진입 파일에 잇지 않은 경로나 파일이 있거나, 이름이 같은 backend 패키지가 없으면 `check-contracts.ts` 가 1 로 끝난다. 나눈 뒤에도 웹 타입과 backend 대조가 그대로 돈다 |
| R25 | 첫 화면이 실제 브라우저에서 맞게 보인다 | backend 가 떠 있을 때와 꺼져 있을 때의 문구가 보이고, 휴대폰 폭에서도 가로로 넘치지 않는다. 화면 테스트에 정한 시간만큼 기다리는 코드를 쓰면 `pnpm lint` 가 실패한다 |
| R26 | 문서의 링크가 살아 있고, 결정을 남기는 기준이 있다 | 없는 파일이나 제목을 가리키는 링크가 있으면 `check-doc-links.ts` 가 1 로 끝난다. ADR 로 둘 결정과 양식은 `docs/adr/README.md` 에 있다 |
| R27 | 자동 리뷰가 정한 기준을 따르고 필요한 권한만 갖는다 | 리뷰 workflow 가 `docs/code-review.md` 를 읽는다. 모델을 돌리는 job 에는 쓰기 권한이 없다 |

## 설계

### 사용자 결정

| 날짜 | 결정 |
| --- | --- |
| 2026-10-16 | template repository, 프론트는 Next.js |
| 2026-11-01 | 공개 template repository. README 사용법, 라이선스, 운영 값·개인 정보 없음 검사를 포함한다 |
| 2026-11-02 | 저장소 이름 `spring-next-starter`, 라이선스 MIT |
| 2026-11-02 | backend 는 Java 25 구성(권장안 Java 21 대신). JDK 25 는 Gradle toolchain 으로 받고 README 에 준비 방법을 적는다 |
| 2026-11-02 | web 은 Next.js 16, pnpm, Tailwind CSS 4 만. README 에 shadcn 붙이는 법을 적는다 |
| 2026-11-02 | 옮길 규칙은 권장 범위. 포매터와 정적 분석 도구는 뒤 PR |
| 2026-11-02 | CI 는 권장 네 job 에 Claude 리뷰 workflow 를 더한다. secret 이 없으면 건너뛰고 README 에 secret 준비와 비용을 적는다 |
| 2026-12-28 | PR 크기는 1500줄을 넘어도 실패하지 않고 경고만 한다. 예외 라벨은 없앤다 |
| 2026-12-28 | Java 는 Spotless 와 Checkstyle, web 은 oxlint 와 oxfmt 로 처음부터 전체를 검사한다. 도구 버전은 `.tool-versions` 한 곳에 둔다(R16, R17) |
| 2026-12-28 | API 계약을 진입 파일, 기능 파일, 공용 파일로 나눈다(R24) |
| 2026-12-28 | API 의 원본은 `contracts/` 하나로 두고, 서버가 내는 문서와 Java 코드 생성은 넣지 않는다(R18, R19) |
| 2026-12-28 | 운영 로그, Dockerfile, 설정과 시간 제한 규칙, 보안 업데이트를 더한다. 이미지 게시와 배포는 넣지 않고, Dependabot 은 보안 수정만 받는다(R20~R23) |
| 2026-12-28 | Docker 이미지와 GitHub Actions 는 보안 PR 이 오지 않아, 버전 올림을 한 달에 한 번 PR 하나로 묶어 받는다 |
| 2026-12-28 | 화면 테스트, ADR 과 리뷰의 기준 문서를 더한다. ADR 목록 생성기는 넣지 않는다(R25~R27) |
| 2026-12-28 | 공통 예외 처리, 작성 시각 마이그레이션과 잠금, 실제 MySQL 검사, 컨텍스트와 층의 구조 규칙을 더한다(R11~R15) |
| 2026-12-28 | 규칙은 겪은 문제이고 검사로 막을 수 있는 것만 둔다. 생성자 주입과 도구 버전은 규칙에서 빼고, 도구 버전의 검사는 남긴다(R3, R17) |
| 2026-12-28 | 배포한 파일을 손으로 잠그는 목록을 없애고 `origin/main` 과 견준다(R12) |
| 2026-11-02 | 루트 README.md 는 영어, README.ko.md 는 같은 내용의 한국어. 나머지 문서와 주석은 한국어 |

### 구성

- backend(R1, R2): Java 25(Gradle toolchain 과 foojay resolver 로 없으면 내려받는다), Spring Boot 4.1, Gradle Kotlin DSL 과 version catalog(`backend/gradle/libs.versions.toml`). 운영 MySQL, 테스트는 MySQL 모드 H2. Flyway 가 스키마를 만들고 Hibernate 는 `validate` 만 한다. 시각은 UTC 로 저장한다. 로컬 MySQL 은 루트 `compose.yaml` 이 띄운다. 접속 값은 `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` 로 덮어쓴다.
- 감사 필드(R2): `BaseTimeEntity` 가 `created_at`, `updated_at` 을 갖고 `JpaAuditingConfig` 가 `Clock` 빈으로 채운다. 확인용 엔티티와 테이블은 테스트 소스와 `db/test-migration` 에만 둔다.
- web(R4): Next.js 16 App Router, TypeScript, Tailwind CSS 4, pnpm. 컴포넌트 라이브러리는 넣지 않는다. backend 는 서버 컴포넌트에서 `BACKEND_URL` 로 부르고, 실패하면 까닭을 담은 결과를 돌려받아 화면에 알맞은 문구를 보인다.
- 규칙(R3): 번호 체계(INDEX.md 와 rule-N.md, 검사 연결)를 두고, 규칙은 검사가 붙은 일반적인 것만 둔다. 상세는 [`docs/code-rules/INDEX.md`](../../code-rules/INDEX.md).
- 스크립트(R5~R7): Node 24 가 바로 실행하는 TypeScript 로 쓴다. 템플릿을 쓰는 사람이 web 때문에 Node 를 이미 갖고 있어 다른 런타임이 필요 없다.
- CI(R8): `.github/workflows/ci.yml`(public-safe, backend, web)과 `pr-size.yml`. secret 없이 포크한 저장소에서도 통과한다. `PUBLIC_REPO_DENYLIST` secret 은 선택이다.
- Claude 리뷰(R10): `.github/workflows/claude-code-review.yml`. Draft 가 아닌 같은 저장소 PR 에서 `ANTHROPIC_API_KEY` 나 `CLAUDE_CODE_OAUTH_TOKEN` 이 있을 때만 돈다.
- 문서 언어: 루트 `README.md` 는 영어, `README.ko.md` 는 같은 내용의 한국어. `AGENTS.md`, `docs/`, 코드 주석은 한국어.

### 실패 동작

- backend 가 꺼져 있거나 3초 안에 답하지 않으면 web 은 `Not connected` 를 보인다. JSON 이 아닌 답이면 다른 서버가 답했을 수 있다고 알린다(R4).
- 공개 정보 검사는 걸린 줄의 내용을 출력하지 않고 파일과 줄 번호, 종류만 보인다. 값 목록에 걸린 비공개 값이 CI 로그에 남지 않게 하려는 것이다(R5).
- 값 목록 파일을 읽지 못하거나 정규식이 잘못됐으면 줄 번호만 알리고 2 로 끝난다. git 저장소 밖처럼 검사를 돌리지 못해도 2 로 끝난다. 변수가 없으면 형태 패턴만 검사하고 알린다(R5).

### 테스트 방법

| ID | 방법 |
| --- | --- |
| R1 | `SystemInfoControllerTest`(MockMvc), 그리고 README 절차로 실제 MySQL 에 붙여 `curl` |
| R2 | `BaseTimeEntityTest` |
| R3 | `./gradlew test`, 규칙마다 일부러 위반을 넣어 실패를 본 뒤 되돌린다, `check-rule-index.ts` |
| R4 | 개발 서버와 빌드 서버에서 backend 를 켜고 끈 상태로 첫 화면을 받는다 |
| R5, R6 | 임시 git 저장소에 위반 파일을 만들어 스크립트를 돌린다 |
| R7 | `node scripts/dev/check-local.ts --fast` |
| R8 | PR 의 CI 결과 |
| R9 | 새 폴더로 복제해 README 절차를 그대로 따른다 |
| R10 | 이 저장소에 secret 이 없는 상태로 PR 을 Ready 로 올려 job 결과를 본다. secret 이 있는 경우는 사용자가 secret 을 넣은 뒤 확인한다 |
| R11 | `GlobalExceptionHandlerTest` |
| R12 | `check-migrations.test.ts` |
| R13 | `node scripts/checks/check-mysql.ts` |
| R14 | `ArchitectureRulesTest`, `DatabaseCleanupListenerTest`, `SharedStateTest` |
| R15 | `ArchitectureRulesTest` |
| R16 | 항목마다 일부러 어긴 파일을 만들어 실패를 본 뒤 되돌린다 |
| R17 | 값을 하나씩 바꿔 `check-tool-versions.ts` 가 실패하는지 본 뒤 되돌린다 |
| R18 | `ApiContractTest`, 계약을 일부러 바꿔 실패를 본 뒤 되돌린다 |
| R19 | `web/test/backend-request.test.ts`, 첫 화면을 까닭마다 띄워 본다 |
| R20 | `RequestIdFilterTest`, `web/test/backend-request.test.ts`, `node scripts/checks/check-images.ts` |
| R21 | `node scripts/checks/check-images.ts`, `ActuatorExposureTest` |
| R22 | `ArchitectureRulesTest` 가 `SettingsExamples`, `HttpClientExamples` 의 예로 확인한다 |
| R23 | main 에 머지한 뒤 workflow 를 한 번 돌리고 의존성 그래프를 본다 |
| R24 | `check-contracts.test.ts`, 기능 하나를 더해 타입과 응답 대조가 도는지 본 뒤 되돌린다 |
| R25 | `pnpm test:browser`, 화면을 일부러 넘치게 하고 문구를 바꿔 실패를 본 뒤 되돌린다 |
| R26 | `check-doc-links.test.ts` |
| R27 | 올리는 코드는 가짜 GitHub 으로 돌려 본다. 모델을 부르는 것은 secret 이 있는 저장소의 Ready PR 에서 확인한다 |

## 미결정

없음
