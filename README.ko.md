# spring-next-starter

**Spring Boot** backend 와 **Next.js** web 으로 시작하는 서비스의 템플릿이다.
실행되는 골격, 테스트로 검사하는 코드 규칙, 공개 저장소 안전 검사, GitHub Actions CI 를 함께 담았다.

[English README](README.md)

## 구성

| 경로 | 내용 |
| --- | --- |
| `backend/` | Spring Boot 4.1, Java 25, Gradle(Kotlin DSL), MySQL 과 Flyway, 주입된 `Clock` 으로 채우는 JPA auditing(`created_at`, `updated_at`), ArchUnit 규칙, Spotless 와 Checkstyle |
| `web/` | Next.js 16(App Router), TypeScript, Tailwind CSS 4, pnpm, oxlint 와 oxfmt |
| `backend/Dockerfile`, `web/Dockerfile` | 운영 이미지. 관리자 권한 없이 돌고, 상태를 알리고, 정상 종료한다 |
| `contracts/` | API 의 원본. 기능마다 파일을 나누고 `openapi.yaml` 이 묶는다. backend 의 응답을 여기와 대조하고, 웹의 타입을 여기서 만든다 |
| `compose.yaml` | 로컬 개발용 MySQL. MySQL 검사도 이 이미지 버전을 쓴다 |
| `scripts/` | 로컬 검사, 공개 저장소 안전 검사, PR 크기 검사(Node 24 가 바로 실행하는 TypeScript) |
| `docs/code-rules/` | 번호를 붙인 코드 규칙. 규칙마다 검사가 연결돼 있다 |
| `.github/workflows/` | CI(`public-safe`, `backend`, `mysql`, `images`, `web`), PR 크기 검사, Gradle 의존성 제출, 선택 기능인 Claude 코드 리뷰 |
| `.tool-versions` | Java, Node.js, pnpm 버전을 정하는 한 곳. 로컬과 CI 가 함께 읽는다 |
| `AGENTS.md` | 사람과 AI 코딩 에이전트가 함께 읽는 저장소 규칙(`CLAUDE.md` 는 이 파일의 링크) |
| [`docs/development-loop.md`](docs/development-loop.md) | 요구부터 머지까지 에이전트와 함께 도는 방법. 선택 도구 `orch` 로 일을 나눠 맡기는 법도 담는다 |
| `docs/adr/` | 되돌리기 어려운 결정과 그 까닭, 무엇을 남길지의 기준 |
| `docs/code-review.md` | 리뷰가 올리는 것과 올리지 않는 것. 사람과 선택 기능인 Claude 리뷰가 함께 쓴다 |
| `docs/features/` | 기능마다 문서 하나. 지금 동작하는 방식과 다음 변경에 합의한 스펙을 담는다 |

### 템플릿이 주는 것

- **예시 API 와 화면.** `GET /api/system/info`(`SystemInfoController`)가 애플리케이션 이름과 서버 시각을 돌려준다. 첫 화면(`web/src/app/page.tsx`)이 서버에서 `web/src/lib/backend.ts` 를 거쳐 이 API 를 부른다. 이 도우미는 서버 전용이라 브라우저가 backend 를 직접 부르지 않으므로 CORS 설정이 필요 없다.
- **API 계약 하나.** `contracts/` 가 모든 경로와 응답을 정한다. backend 통합 테스트가 실제 응답을 이 계약과 대조하고 웹은 여기서 만든 타입을 쓴다. 칸 이름을 바꾸면 화면이 깨지기 전에 검사가 실패한다.
- **까닭을 알려 주는 backend 호출.** `web/src/lib/backend.ts` 는 데이터나 실패한 까닭(접속 실패, 시간 초과, 오류 코드로 거절, 프록시의 HTML 페이지처럼 읽을 수 없는 답)을 돌려준다. 시간 제한이 있고, 보낸 값을 뺀 로그 한 줄을 남긴다.
- **제어할 수 있는 시각.** 현재 시각이 필요한 곳에는 `Clock` 빈을 주입한다. 엔티티가 `BaseTimeEntity` 를 상속하면 JPA auditing 이 그 `Clock` 으로 `created_at` 과 `updated_at` 을 채운다.
- **한 가지 모양의 오류 응답.** 모든 오류를 `{"code": "...", "message": "..."}` 로 답한다. 틀린 입력은 400, 없는 경로는 404, 받지 않는 메서드는 405, 예상하지 못한 오류는 500 이다. 직접 정하는 오류는 `ErrorCode` 를 담은 `ApiException` 으로 던진다. 서버 오류는 스택과 함께 ERROR 로, 거절한 요청은 클라이언트가 보낸 값 없이 INFO 로 남긴다. 예외 메시지는 스택에 함께 남으므로 입력값을 넣지 않는다.
- **찾을 수 있는 로그.** 운영에서 backend 는 로그 하나를 JSON 한 줄로 낸다. 요청마다 서버가 만든 번호가 backend 로그와 web 의 실패 로그에 `request_id` 로, 응답 헤더에 `X-Request-Id` 로 남는다.
- **화면 테스트.** Playwright 가 빌드한 첫 화면을 backend 가 떠 있을 때와 꺼져 있을 때 열어 본다. 배치를 보는 테스트는 휴대폰 폭에서도 돌고, 정한 시간만큼 기다리는 코드는 lint 가 막는다.
- **운영 이미지.** 두 이미지 모두 관리자 권한 없이 돌고, 상태를 알리고, 종료 신호를 받으면 처리하던 요청을 마친다. 지표(`/actuator/prometheus`)와 상세한 상태는 관리 포트 8081 에서만 낸다. 이 포트는 인증이 없으니 바깥에 열지 않는다. backend 는 처리하던 요청을 30초까지 기다린다. `docker stop` 은 기본으로 10초만 기다리므로 배포 도구의 종료 대기 시간을 30초보다 길게 둔다.
- **테스트 지원.** 통합 테스트에 `@IntegrationTest` 를 붙이면 Spring 컨텍스트를 함께 쓰고, 테스트가 끝날 때마다 DB 와 시계가 처음 상태로 돌아가며, 예약 작업은 테스트가 부를 때만 돈다. `MutableClock` 으로 테스트가 시각을 정하고 옮긴다. 테스트는 MySQL 모드의 메모리 H2 에서 운영과 같은 Flyway 마이그레이션을 적용해 돌므로 Docker 가 필요 없다. 실제 MySQL 에 마이그레이션을 적용해 보는 검사는 따로 있다. 테스트 전용 테이블은 `backend/src/test/resources/db/test-migration` 에 둔다.
- **테스트로 검사하는 코드 규칙.** 번호를 붙인 규칙이다([코드 규칙](#코드-규칙) 참고).
- **검사와 CI.** 로컬 명령 하나, GitHub Actions 의 같은 검사, PR 크기 경고([검사](#검사) 참고).

## 준비물

버전은 `.tool-versions` 에 있다. [mise](https://mise.jdx.dev/) 나 asdf 를 쓰면 저장소에서 `mise install`(또는 `asdf install`)로 모두 설치한다. 쓰지 않으면 아래를 준비한다.

- Gradle 을 돌릴 JDK 17 이상. JDK 25 가 없으면 Gradle 이 첫 빌드 때 내려받는다(toolchain 자동 설치). 처음 한 번 몇 분 걸린다.
- Node.js 24 이상
- pnpm. Corepack 으로 켠다: `corepack enable`

로컬 MySQL 을 띄울 Docker 도 필요하다.

## 시작하기

### 1. 저장소 만들기

GitHub 에서 **Use this template** 을 누르거나 GitHub CLI 를 쓴다.

```bash
gh repo create my-app --template jon890/spring-next-starter --private --clone
cd my-app
```

### 2. MySQL 띄우기

```bash
docker compose up -d --wait mysql
```

`--wait` 는 MySQL 이 접속을 받을 때까지 기다린다. 첫 기동은 초기화 때문에 조금 더 걸린다.
`compose.yaml` 의 계정은 로컬 전용 예시 값이다. 다른 환경에서는 `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` 를 반드시 준다. 주지 않으면 backend 가 로컬 기본값으로 붙으려 한다.

### 3. backend 실행

```bash
cd backend
./gradlew bootRun
```

떴는지 확인한다.

```bash
curl http://localhost:8080/api/system/info
curl http://localhost:8080/readyz
```

### 4. web 실행

다른 터미널에서 실행한다.

```bash
cd web
pnpm install
pnpm dev
```

<http://localhost:3000> 을 연다. backend 가 떠 있으면 **Connected to starter**, 아니면 **Not connected** 가 보인다. 답은 왔지만 기대한 답이 아니면 그 사정을 보인다.
web 서버는 `BACKEND_URL`(기본 `http://localhost:8080`)로 backend 를 부른다. 바꾸려면 `web/.env.example` 을 `web/.env.local` 로 복사해 고친다.

## API 더하기

1. backend 패키지와 이름이 같은 `contracts/<기능>.yaml` 에 경로와 응답을 적고, `contracts/openapi.yaml` 에서 그 경로를 잇는다. 여러 기능이 쓰는 스키마는 `contracts/common/` 에 둔다. 자세한 것은 [`contracts/README.md`](contracts/README.md) 에 있다.
2. `web/` 에서 `pnpm contract` 로 TypeScript 타입을 다시 만들고 커밋한다.
3. 컨트롤러와 `@IntegrationTest` 를 쓴다. 테스트가 MockMvc 로 받은 응답은 모두 저절로 계약과 대조된다.
4. `web/src/lib/backend.ts` 에 함수를 더하고 서버 컴포넌트에서 쓴다.

## 컴포넌트 라이브러리 붙이기

web 은 Tailwind CSS 만 담았다. [shadcn/ui](https://ui.shadcn.com/) 를 붙이려면 아래를 실행한다.

```bash
cd web
pnpm dlx shadcn@latest init
pnpm dlx shadcn@latest add button
```

## 테스트 돌리기

```bash
# backend: Docker 와 MySQL 이 필요 없다(MySQL 모드의 H2)
cd backend
./gradlew test

# 일회용 실제 MySQL 에서 마이그레이션과 스키마 검사: Docker 가 필요하다(저장소 루트에서 돌린다)
node scripts/checks/check-mysql.ts

# 운영 이미지 둘을 만들어 띄워 본다: Docker 가 필요하다(저장소 루트에서 돌린다)
node scripts/checks/check-images.ts

# web
cd web
pnpm lint
pnpm contract:check
pnpm typecheck
pnpm test

# 실제 브라우저로 보는 web: 브라우저는 처음 한 번만 받는다
pnpm exec playwright install --only-shell chromium
pnpm build
pnpm test:browser
pnpm format:check
```

`node scripts/dev/check-local.ts --fast`([검사](#검사) 참고)는 저장소 검사와 함께 위의 backend 와 web 명령을 돈다. 화면 테스트는 뺀다.

## 내 프로젝트로 바꾸기

- Java 패키지 `com.example.starter` 와 `backend/build.gradle.kts` 의 `group` 을 바꾼다. `docs/code-rules/INDEX.md` 의 경로 `com/example/starter` 도 함께 바꾼다. 바꾸지 않으면 규칙 목록 검사가 실패한다.
- `backend/src/main/resources/application.yml` 의 `spring.application.name` 과 `compose.yaml` 의 데이터베이스 이름을 바꾼다.
- 내 테이블을 새 마이그레이션으로 더한다([마이그레이션](#마이그레이션) 참고). 템플릿이 준 `V..__init.sql` 은 아무 일도 하지 않는 빈자리이니 그대로 둔다.
- 예시 API(`system/presentation/SystemInfoController`, `contracts/system.yaml` 과 `contracts/openapi.yaml` 의 연결, `web/src/lib/backend.ts` 의 `fetchSystemInfo`)와 예시 화면(`web/src/app/page.tsx` 와 화면 테스트 `web/test/browser/home.spec.ts`)을 바꾼다.
- 템플릿 자체의 기능 문서 `docs/features/starter-foundation.md` 와 `docs/features/starter-foundation/` 를 지우거나 고치고, `docs/features/` 에 내 기능 문서를 시작한다.
- 필요하면 `LICENSE` 의 저작권자를 바꾼다.
- `AGENTS.md` 에 내 제품을 설명한다.

## 검사

push 전에 빠른 검사를 돌린다.

```bash
node scripts/dev/check-local.ts --fast
```

공개 저장소 안전 검사, 코드 규칙 목록 검사, 문서 링크 검사, 마이그레이션 검사, 계약 파일 검사, 도구 버전 검사, 스크립트 테스트, PR 크기 검사, web 의 lint, 포맷, 계약 타입, 타입 검사와 테스트, backend 의 포맷 검사와 Checkstyle, 테스트(ArchUnit 규칙 포함)를 돈다.
포맷은 `backend/` 에서 `./gradlew spotlessApply`, `web/` 에서 `pnpm format` 으로 고친다.
`--fast` 없이 돌리면 backend 와 web 빌드, 화면 테스트까지 한다. 정확한 단계와 순서는 `scripts/dev/check-local.ts` 의 머리말이 갖는다.
MySQL 검사는 Docker 가 필요해 따로 둔 명령이다. 마이그레이션이나 엔티티를 고쳤으면 `node scripts/checks/check-mysql.ts` 를 돌린다. CI 는 늘 돌린다.
Dockerfile 이나 운영 설정을 고쳤을 때 돌리는 `node scripts/checks/check-images.ts` 도 같다.

### 공개 저장소 안전 검사

`scripts/checks/check-public-safe.ts` 가 추적 파일에서 개인키, 알려진 토큰 모양, 주소 안의 계정과 비밀번호, 사설 IP, 예시 도메인이 아닌 메일 주소, 설정 파일에 바로 적은 비밀번호와 키를 찾는다. 내 컴퓨터에서만 쓰는 비밀번호면 그 줄 끝에 `# public-safe: <까닭>` 을 적는다.
나만 아는 값(호스트 이름, 계정 이름, 경로)까지 막으려면 정규식 목록을 **저장소 밖에** 두고 경로를 준다.

```bash
PUBLIC_REPO_DENYLIST=/path/to/denylist.txt node scripts/checks/check-public-safe.ts
```

CI 에서는 같은 줄을 `PUBLIC_REPO_DENYLIST` 라는 repository secret 에 넣는다. 선택이다. 없으면 내장 패턴만 검사한다.

### 마이그레이션

새 마이그레이션의 이름은 지금 UTC 시각(`date -u +%Y%m%d%H%M%S`)으로 `V<YYYYMMDDHHMMSS>__<설명>.sql` 로 짓는다. 브랜치끼리 다음 번호를 다투지 않게 하려는 것이다. Flyway 의 `out-of-order` 를 켜 두어 늦게 머지한 파일도 적용된다.
`CREATE TABLE` 의 끝에는 `ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci` 를 적는다. 적지 않으면 테이블이 서버마다 다른 기본값을 따른다.

이미 적용한 파일이 주석 하나라도 바뀌면 Flyway 가 backend 의 기동을 멈춘다. `scripts/checks/check-migrations.ts` 가 배포하기 전에 잡는다. `main` 에 있는 마이그레이션을 고치거나, 이름을 바꾸거나, 지우면 실패한다. 바꿀 내용은 새 마이그레이션으로 쓴다. 아직 머지하지 않은 파일은 고쳐도 된다.

### 코드 규칙

[`docs/code-rules/INDEX.md`](docs/code-rules/INDEX.md) 의 규칙마다 고정 번호와 까닭, 연결한 검사가 있다.
`scripts/checks/check-rule-index.ts` 가 목록과 규칙 파일, 검사가 맞는지 확인한다.
규칙은 아래와 같다.

| 규칙 | 내용 |
| --- | --- |
| [rule-1](docs/code-rules/rule-1.md) | 현재 시각은 `now()` 호출이 아니라 주입된 `Clock` 으로 구한다 |
| [rule-3](docs/code-rules/rule-3.md) | 테스트 메서드마다 `@DisplayName` 으로 문장을 쓴다 |
| [rule-4](docs/code-rules/rule-4.md) | 층은 한 방향으로만 의존하고, 컨트롤러는 저장소를 바로 부르지 않으며, 트랜잭션은 `application` 만 연다 |
| [rule-5](docs/code-rules/rule-5.md) | 추적 파일에 비밀값, 개인 정보, 운영 값을 두지 않는다 |
| [rule-6](docs/code-rules/rule-6.md) | 모든 오류를 `code` 와 `message` 를 가진 같은 모양으로 답한다 |
| [rule-7](docs/code-rules/rule-7.md) | 마이그레이션은 작성 시각으로 버전을 짓고, main 에 머지한 파일은 고치지 않는다 |
| [rule-8](docs/code-rules/rule-8.md) | 마이그레이션은 실제 MySQL 에서도 적용되고, 모든 문자열 칸의 정렬 규칙이 같다 |
| [rule-9](docs/code-rules/rule-9.md) | 통합 테스트는 Spring 컨텍스트 하나를 함께 쓴다 |
| [rule-10](docs/code-rules/rule-10.md) | 코드 모양은 포매터와 lint 가 정하고, 저장소 전체를 검사한다 |
| [rule-12](docs/code-rules/rule-12.md) | API 의 모양은 `contracts/` 의 계약이 원본이다 |
| [rule-13](docs/code-rules/rule-13.md) | 웹은 서버에서 `lib/backend.ts` 의 함수로만 backend 를 부른다 |
| [rule-14](docs/code-rules/rule-14.md) | 운영 로그는 JSON 한 줄이고, 요청마다 서버가 만든 번호가 붙는다 |
| [rule-16](docs/code-rules/rule-16.md) | 설정은 검증하는 타입으로 받고, 기본값은 `application.yml` 한 곳에만 둔다 |
| [rule-17](docs/code-rules/rule-17.md) | HTTP 클라이언트는 연결과 응답의 시간 제한을 정한다 |

### Claude 코드 리뷰(선택)

`.github/workflows/claude-code-review.yml` 이 PR을 열거나 다시 열거나 Ready로 올릴 때, 또는 새 커밋을 올릴 때 Claude에게 현재 커밋의 리뷰를 맡긴다. 모델을 돌리는 job은 읽기 권한을 갖고 결과는 다른 job이 올린다. Draft와 포크에서 연 PR은 건너뛴다.

켜려면 아래 repository secret 중 하나를 넣는다.

- `ANTHROPIC_API_KEY`: Anthropic Console 에서 만든 API 키. 리뷰마다 API 사용량으로 과금되고 비용은 PR 크기에 따라 다르다.
- `CLAUDE_CODE_OAUTH_TOKEN`: `claude setup-token` 으로 만든 토큰. Claude 구독을 쓴다.

둘 다 없으면 리뷰 job 을 건너뛰고 CI 는 통과한다.

Claude가 사용량 소진을 알리면 Codex에 리뷰를 요청하고 현재 커밋의 리뷰가 끝날 때까지 기다린다. 설정과 필수 검사는 [코드 리뷰 문서](docs/code-review.md)를 본다.

### 보안 업데이트

`.github/dependabot.yml` 은 npm 패키지의 보안 수정만 받는다. Docker 기본 이미지와, 이 저장소처럼 커밋 SHA 로 고정한 GitHub Actions 에는 보안 PR 이 오지 않아, 버전 올림을 한 달에 한 번 PR 하나로 묶어 받는다. 그 PR 이 기본 이미지를 올리면 `.tool-versions` 도 함께 올린다. GitHub 은 `build.gradle.kts` 를 직접 읽지 못해, `.github/workflows/dependency-submission.yml` 이 backend 의 Gradle 의존성을 알린다.

이 설정은 템플릿에서 복사되지 않는다. 새 저장소의 **Settings > Advanced Security** 에서 **Dependency graph**, **Dependabot alerts**, **Dependabot security updates** 를 켠다. 그다음 Actions 탭에서 **Dependency submission** 을 한 번 돌린다.

### PR 크기

`scripts/pr/pr-size.ts` 가 운영 코드, 테스트, 문서의 변경 줄을 나눠 센다.
운영 코드가 `LARGE_THRESHOLD` 줄을 넘으면 `size:large` 로 알리고, `WARN_THRESHOLD` 줄을 넘으면 나눌 수 있는지 보라는 경고도 낸다. 크기만으로는 실패하지 않는다. 두 값은 스크립트 맨 위의 상수다.

## 라이선스

[MIT](LICENSE)
