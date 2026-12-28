# web

Next.js 16(App Router)과 TypeScript, Tailwind CSS 4 를 쓴다. 패키지 관리자는 pnpm 이고 버전은 루트의 `.tool-versions` 가 정한다([rule-11](../docs/code-rules/rule-11.md)).

저장소 전체에 걸리는 규칙은 루트 [`AGENTS.md`](../AGENTS.md) 가 갖는다.

## backend 호출

backend 는 서버에서 `src/lib/backend.ts` 의 함수로만 부른다([rule-13](../docs/code-rules/rule-13.md)). 브라우저가 직접 부르지 않으므로 CORS 설정이 필요 없다.
주소는 환경 변수 `BACKEND_URL` 로 받고 기본값은 `http://localhost:8080` 이다.
이미지와 상태 확인 경로 `/healthz` 는 [rule-15](../docs/code-rules/rule-15.md) 가 정한다.
응답 타입은 손으로 쓰지 않는다. [`contracts/`](../contracts/README.md) 의 계약을 고치고 `pnpm contract` 로 `src/lib/contract.generated.ts` 를 다시 만든다.

Cache Components(`cacheComponents: true`)가 켜져 있다. 요청마다 새로 읽을 데이터는 `await connection()` 뒤에 읽고 `<Suspense>` 로 감싼다.
예시는 `src/app/page.tsx` 의 `BackendStatus` 다.

## 검사

```bash
# cwd: web/
pnpm lint           # oxlint. 규칙은 oxlint.config.mts
pnpm format:check   # oxfmt. 고치려면 pnpm format
pnpm contract:check # 만들어 둔 타입이 계약과 같은지 본다. 고치려면 pnpm contract
pnpm typecheck
pnpm test           # Node 내장 테스트
pnpm build
pnpm test:browser   # 빌드한 화면을 브라우저로 본다. 먼저 pnpm build 를 돌린다
```

화면 테스트는 `test/browser/` 에 두고 이름을 `*.spec.ts` 로 짓는다. 처음 한 번 `pnpm exec playwright install --only-shell chromium` 으로 브라우저를 받는다.

- 기본은 데스크톱 폭에서만 돈다. 배치나 넘침을 보는 테스트만 제목 끝에 `@mobile` 을 붙여 휴대폰 폭에서도 돌린다.
- 정한 시간만큼 기다리지 않는다. 보이는 상태를 `await expect(...)` 로 기다린다. lint 가 막는다.
- 필요한 데이터와 가짜 backend 는 테스트마다 스스로 준비한다. 가짜 backend 의 답은 계약에서 만든 타입으로 적는다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
