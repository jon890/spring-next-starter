# spring-next-starter

A starter template for a service with a **Spring Boot** backend and a **Next.js** web app.
It ships with a running skeleton, code rules that are enforced by tests, a public-repository safety check, and GitHub Actions CI.

[한국어 README](README.ko.md)

## What's inside

| Path | What it is |
| --- | --- |
| `backend/` | Spring Boot 4.1, Java 25, Gradle (Kotlin DSL), MySQL + Flyway, JPA auditing (`created_at`, `updated_at`) driven by an injected `Clock`, ArchUnit rules, Spotless and Checkstyle |
| `web/` | Next.js 16 (App Router), TypeScript, Tailwind CSS 4, pnpm, oxlint and oxfmt |
| `backend/Dockerfile`, `web/Dockerfile` | Production images: non-root, health-checked, and stopped gracefully |
| `contracts/` | The source of truth for the API, one file per feature joined by `openapi.yaml`. Backend responses are tested against it, and the web types are generated from it |
| `compose.yaml` | Local MySQL for development. Its image tag is also the version the MySQL check uses |
| `scripts/` | Local checks, public-repository safety check, PR size check (TypeScript run directly by Node 24) |
| `docs/code-rules/` | Numbered code rules, each linked to the check that enforces it |
| `.github/workflows/` | CI (`public-safe`, `backend`, `mysql`, `images`, `web`), PR size check, Gradle dependency submission, and an optional Claude code review |
| `.tool-versions` | The one place that sets the Java, Node.js, and pnpm versions, for local use and CI |
| `AGENTS.md` | Repository rules for humans and AI coding agents (`CLAUDE.md` links to it) |
| [`docs/development-loop.md`](docs/development-loop.md) | How to go from a request to a merge with coding agents, and how to split work with the optional `orch` tool (Korean) |
| `docs/adr/` | Decisions that are costly to reverse, with the reasons, and the criteria for writing one down |
| `docs/code-review.md` | What a review reports and what it leaves out, for people and for the optional Claude review |
| `docs/features/` | One document per feature: how it works now, and the agreed spec for the next change |

### What you get

- **An example API and page.** `GET /api/system/info` (`SystemInfoController`) returns the application name and the server time. The home page (`web/src/app/page.tsx`) calls it from the server through `web/src/lib/backend.ts`, which is server-only, so the browser never calls the backend directly and CORS needs no setup.
- **One API contract.** `contracts/` defines every path and response. Backend integration tests compare the real responses with it, and the web app uses types generated from it, so a renamed field fails a check instead of a page.
- **Backend calls that explain failures.** `web/src/lib/backend.ts` returns either the data or the reason it failed (unreachable, timed out, rejected with an error code, or an unreadable answer such as a proxy's HTML page), with a time limit and one log line that leaves out the values you sent.
- **Time you can control.** A `Clock` bean is injected wherever the current time is needed. JPA auditing fills `created_at` and `updated_at` from that `Clock` when an entity extends `BaseTimeEntity`.
- **One error format.** Every error is answered as `{"code": "...", "message": "..."}`: invalid input is 400, an unknown path 404, an unsupported method 405, and anything unexpected 500. Throw `ApiException` with an `ErrorCode` for your own errors. Server errors are logged at ERROR with a stack trace and rejected requests at INFO without the values the client sent. Do not put client input in exception messages, because stack traces include them.
- **Logs you can search.** In production, the backend writes one JSON object per line. Each request gets a server-made id, found as `request_id` in the backend log and the web app's failure log, and in the `X-Request-Id` response header.
- **Browser tests.** Playwright opens the built home page with the backend up and down. Tests that check layout also run at phone width, and lint rejects fixed waits.
- **Production images.** Both images run without root, report their health, and finish running requests on a stop signal. Metrics (`/actuator/prometheus`) and detailed health are served only on the management port, 8081, which has no authentication, so do not expose it. On a stop signal the backend waits up to 30 seconds for running requests. `docker stop` waits only 10 by default, so give your deployment tool a stop timeout longer than 30 seconds.
- **Test support.** Annotate an integration test with `@IntegrationTest` to share one Spring context; the database and the clock go back to their initial state after each test, and `@Scheduled` methods run only when a test calls them. `MutableClock` lets a test set and advance the time. Tests run on an in-memory H2 database in MySQL mode with the same Flyway migrations as production, so they need no Docker. A separate check applies the migrations to a real MySQL. Test-only tables go in `backend/src/test/resources/db/test-migration`.
- **Code rules checked by tests.** Numbered rules, listed under [Code rules](#code-rules).
- **Checks and CI.** One local command, the same checks in GitHub Actions, and a PR size warning (see [Checks](#checks)).
## Prerequisites

The versions are in `.tool-versions`. With [mise](https://mise.jdx.dev/) or asdf, `mise install` (or `asdf install`) in the repository installs all of them. Otherwise:

- A JDK 17 or later to run Gradle. If JDK 25 is not installed, Gradle downloads it on the first build (toolchain auto-provisioning), which takes a few minutes once.
- Node.js 24 or later
- pnpm, enabled through Corepack: `corepack enable`

You also need Docker for the local MySQL.

## Getting started

### 1. Create your repository

Click **Use this template** on GitHub, or use the GitHub CLI:

```bash
gh repo create my-app --template jon890/spring-next-starter --private --clone
cd my-app
```

### 2. Start MySQL

```bash
docker compose up -d --wait mysql
```

`--wait` returns once MySQL accepts connections (the first start takes a little longer while it initializes).
The account in `compose.yaml` is a local-only example. In any other environment, always set `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD`; otherwise the backend falls back to the local defaults.

### 3. Run the backend

```bash
cd backend
./gradlew bootRun
```

Check that it is up:

```bash
curl http://localhost:8080/api/system/info
curl http://localhost:8080/readyz
```

### 4. Run the web app

In another terminal:

```bash
cd web
pnpm install
pnpm dev
```

Open <http://localhost:3000>. The page shows **Connected to starter** when the backend is running, and **Not connected** otherwise. If something answers but not as expected, the page says so instead.
The web server calls the backend at `BACKEND_URL` (default `http://localhost:8080`). To change it, copy `web/.env.example` to `web/.env.local`.

## Adding an API

1. Describe the path and its responses in `contracts/<feature>.yaml`, named after the backend package, and link the path from `contracts/openapi.yaml`. Schemas shared by several features go in `contracts/common/`. [`contracts/README.md`](contracts/README.md) (Korean) has the details.
2. Run `pnpm contract` in `web/` to regenerate the TypeScript types, and commit the result.
3. Write the controller and an `@IntegrationTest`. Every response a test receives through MockMvc is compared with the contract automatically.
4. Add a function to `web/src/lib/backend.ts` and use it from a server component.

## Adding a component library

The web app ships with Tailwind CSS only. To add [shadcn/ui](https://ui.shadcn.com/):

```bash
cd web
pnpm dlx shadcn@latest init
pnpm dlx shadcn@latest add button
```

## Running the tests

```bash
# backend: needs neither Docker nor MySQL (H2 in MySQL mode)
cd backend
./gradlew test

# migrations and schema on a real, disposable MySQL: needs Docker (run from the repository root)
node scripts/checks/check-mysql.ts

# production images: builds and starts both, needs Docker (run from the repository root)
node scripts/checks/check-images.ts

# web
cd web
pnpm lint
pnpm contract:check
pnpm typecheck
pnpm test

# web in a real browser: download it once, then build and run
pnpm exec playwright install --only-shell chromium
pnpm build
pnpm test:browser
pnpm format:check
```

`node scripts/dev/check-local.ts --fast` (see [Checks](#checks)) runs the backend and web tests above, except the browser tests, together with the repository checks.

## Make it yours

- Rename the Java package `com.example.starter` and the `group` in `backend/build.gradle.kts`. Replace the path `com/example/starter` in `docs/code-rules/INDEX.md` too; the rule index check fails until you do.
- Change `spring.application.name` in `backend/src/main/resources/application.yml` and the database name in `compose.yaml`.
- Add your tables as new migrations (see [Migrations](#migrations)). Leave the placeholder `V..__init.sql` that came with the template; it does nothing.
- Replace the example API (`system/presentation/SystemInfoController`, `contracts/system.yaml` and its link in `contracts/openapi.yaml`, and `fetchSystemInfo` in `web/src/lib/backend.ts`) and the example page (`web/src/app/page.tsx` and its browser test, `web/test/browser/home.spec.ts`).
- Delete or rewrite the template's own feature docs, `docs/features/starter-foundation.md` and `docs/features/starter-foundation/`, and start your own under `docs/features/`.
- Update `LICENSE` with your own copyright holder if needed.
- Edit `AGENTS.md` to describe your product.

## Checks

Run the fast checks before you push:

```bash
node scripts/dev/check-local.ts --fast
```

It runs the public-repository safety check, the code rule index check, the document link check, the migration check, the contract file check, the tool version check, the tests of the scripts, the PR size check, web lint/format/contract types/typecheck/tests, and the backend format check, Checkstyle, and tests (including ArchUnit rules).
To fix formatting, run `./gradlew spotlessApply` in `backend/` and `pnpm format` in `web/`.
Run it without `--fast` to also build the backend and the web app and run the browser tests. The exact steps and their order are described at the top of `scripts/dev/check-local.ts`.
The MySQL check needs Docker, so it is a separate command: run `node scripts/checks/check-mysql.ts` when you change a migration or an entity. CI always runs it.
The same goes for `node scripts/checks/check-images.ts`, which you run when you change a Dockerfile or production settings.

### Public-repository safety check

`scripts/checks/check-public-safe.ts` scans tracked files for private keys, well-known token shapes, credentials in URLs, private IP addresses, email addresses outside the example domains, and passwords or keys written directly in configuration files. For a password that is only used on your machine, end its line with `# public-safe: <reason>`.
To also block values that only you know (host names, account names, paths), keep a list of regular expressions **outside the repository** and point to it:

```bash
PUBLIC_REPO_DENYLIST=/path/to/denylist.txt node scripts/checks/check-public-safe.ts
```

In CI, put the same lines in a repository secret named `PUBLIC_REPO_DENYLIST`. It is optional; without it, only the built-in shapes are checked.

### Migrations

Name a new migration `V<YYYYMMDDHHMMSS>__<description>.sql` with the current UTC time (`date -u +%Y%m%d%H%M%S`), so that branches do not compete for the next number. Flyway runs with `out-of-order` on, so a file merged late is still applied.
End every `CREATE TABLE` with `ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci`; otherwise the table follows the default of whichever server it runs on.

Flyway stops the backend when a file that was already applied has changed, even in a comment. `scripts/checks/check-migrations.ts` catches that before you deploy: it fails when a migration that is already in `main` was edited, renamed, or deleted. Write a new migration instead. Files that are not merged yet can still change.

### Code rules

Each rule in [`docs/code-rules/INDEX.md`](docs/code-rules/INDEX.md) has a fixed number, a reason, and a linked check.
`scripts/checks/check-rule-index.ts` verifies that the index, the rule files, and the checks match.
The rule documents are written in Korean. The rules are:

| Rule | Meaning |
| --- | --- |
| [rule-1](docs/code-rules/rule-1.md) | Get the current time from an injected `Clock`, not from `now()` calls |
| [rule-3](docs/code-rules/rule-3.md) | Name each test method with `@DisplayName` |
| [rule-4](docs/code-rules/rule-4.md) | Layers depend in one direction, controllers do not call repositories, and only `application` opens transactions |
| [rule-5](docs/code-rules/rule-5.md) | Tracked files hold no secrets, personal data, or production values |
| [rule-6](docs/code-rules/rule-6.md) | Answer every error in one shape with `code` and `message` |
| [rule-7](docs/code-rules/rule-7.md) | Version migrations by the time they were written, and never edit one that is merged into main |
| [rule-8](docs/code-rules/rule-8.md) | Migrations also apply to a real MySQL, and every text column has the same collation |
| [rule-9](docs/code-rules/rule-9.md) | Integration tests share one Spring context |
| [rule-10](docs/code-rules/rule-10.md) | Formatters and linters decide the code style, and the whole repository is checked |
| [rule-12](docs/code-rules/rule-12.md) | The contract in `contracts/` is the source of truth for the API |
| [rule-13](docs/code-rules/rule-13.md) | The web app calls the backend only from the server, through `lib/backend.ts` |
| [rule-14](docs/code-rules/rule-14.md) | Production logs are one JSON object per line, with a server-made id per request |
| [rule-16](docs/code-rules/rule-16.md) | Settings are validated types, and defaults live only in `application.yml` |
| [rule-17](docs/code-rules/rule-17.md) | HTTP clients set connect and read timeouts |

### Claude code review (optional)

`.github/workflows/claude-code-review.yml` asks Claude to review the current PR commit when the PR is opened, reopened, marked ready for review, or updated with a new commit. The model job has read permissions. A separate job posts the result. Drafts and pull requests from forks are skipped.

To turn it on, add one of these repository secrets:

- `ANTHROPIC_API_KEY`: an API key from the Anthropic Console. Each review is billed as API usage, so the cost depends on the PR size.
- `CLAUDE_CODE_OAUTH_TOKEN`: a token created with `claude setup-token`, which uses your Claude subscription.

Without either secret, the review job is skipped and CI stays green.

When Claude reports that its usage is exhausted, the workflow requests a Codex review and waits for completion on the current commit. See [the review guide](docs/code-review.md) (Korean) for setup and required checks.

### Security updates

`.github/dependabot.yml` asks for security fixes only for npm packages. Docker base images and GitHub Actions pinned to a commit SHA, as they are here, never get security pull requests, so their version bumps arrive once a month in a single pull request. When it raises a base image, raise `.tool-versions` in the same pull request. `.github/workflows/dependency-submission.yml` reports the backend's Gradle dependencies to GitHub, which cannot read `build.gradle.kts` itself.

GitHub does not copy these settings from a template, so turn them on in a new repository under **Settings > Advanced Security**: **Dependency graph**, **Dependabot alerts**, and **Dependabot security updates**. Then run the **Dependency submission** workflow once from the Actions tab.

### PR size

`scripts/pr/pr-size.ts` counts changed lines of production code, tests, and docs separately.
A PR above the `LARGE_THRESHOLD` of production code lines is flagged `size:large`, and one above `WARN_THRESHOLD` also gets a warning to consider splitting it. Size alone never fails the check. Both values are constants at the top of the script.

## License

[MIT](LICENSE)
