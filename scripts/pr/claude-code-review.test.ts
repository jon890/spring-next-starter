import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(new URL("../../.github/workflows/claude-code-review.yml", import.meta.url), "utf8");
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function script(step: string, ...args: string[]) {
  const blocks = workflow.split(/^      - /m);
  const block = blocks.find((text) => text.startsWith(`id: ${step}\n`));
  const body = block?.split(/^          script: \|\n/m)[1];
  const source = body?.match(/^(?: {12}[^\n]*\n|\n)+/)?.[0];
  assert.ok(source, `${step} 스크립트가 필요하다`);
  return new AsyncFunction(...args, source);
}

function summary() {
  return { addRaw() { return this; }, async write() {} };
}

async function classify(outcome: string, messages?: object[], review = "") {
  const outputs: Record<string, string> = {};
  const warnings: string[] = [];
  const core = {
    summary: summary(),
    setOutput(key: string, value: string) { outputs[key] = value; },
    warning(message: string) { warnings.push(message); },
  };
  const env = { OUTCOME: outcome, EXECUTION_FILE: messages ? "/runner/fake.json" : "", REVIEW: review };
  const requireFile = () => ({ readFileSync: () => JSON.stringify(messages) });
  await script("classify", "core", "process", "require")(core, { env }, requireFile);
  return { outputs, warnings };
}

test("정상 Claude 리뷰를 그대로 전달한다", async () => {
  const review = JSON.stringify({ summary: "검토했습니다", findings: [] });
  const { outputs, warnings } = await classify("success", undefined, review);
  assert.equal(outputs.review, review);
  assert.deepEqual(warnings, []);
});

test("Claude가 현재 사용량 소진을 명시하면 경고를 남기고 대체 경로로 넘긴다", async () => {
  const { outputs, warnings } = await classify("failure", [{
    type: "result", subtype: "success", is_error: true, result: "You've hit your weekly limit · resets 6am (Asia/Seoul)",
  }]);
  assert.equal(outputs.fallback, "true");
  assert.equal(warnings.length, 1);
});

test("Claude 구독의 한도 거절과 실행 실패가 함께 있으면 대체 경로로 넘긴다", async () => {
  const { outputs } = await classify("failure", [
    { type: "rate_limit_event", rate_limit_info: { status: "rejected", rateLimitType: "five_hour" } },
    { type: "assistant", error: "rate_limit" },
    { type: "result", subtype: "error_during_execution", is_error: true },
  ]);
  assert.equal(outputs.fallback, "true");
});

test("Claude API가 잔액 또는 지정 사용량의 소진을 명시하면 대체 경로로 넘긴다", async () => {
  for (const response of [
    { error: "billing_error", text: "Credit balance is too low" },
    { error: "unknown", text: "API Error: 400 You have reached your specified API usage limits." },
  ]) {
    const { outputs } = await classify("failure", [
      {
        type: "assistant", isApiErrorMessage: true, apiErrorStatus: 400, error: response.error,
        message: { content: [{ type: "text", text: response.text }] },
      },
      { type: "result", subtype: "error_during_execution", is_error: true },
    ]);
    assert.equal(outputs.fallback, "true");
  }
});

test("준비 단계 실패, 결과 누락, 일반 장애, 경고만 받은 실패는 대체 경로로 넘기지 않는다", async () => {
  const genericError = { type: "result", subtype: "error_during_execution", is_error: true, errors: ["503 Service Unavailable"] };
  const oldLimit = { type: "result", subtype: "success", is_error: true, result: "You've hit your limit · resets 6am" };
  for (const [outcome, messages, error] of [
    ["skipped", [oldLimit], /결과를 받지 못했다/],
    ["success", undefined, /결과를 받지 못했다/],
    ["failure", undefined, /결과를 받지 못했다/],
    ["failure", [genericError], /유효한 결과를 반환하지 못했다/],
    ["failure", [{ type: "rate_limit_event", rate_limit_info: { status: "allowed_warning" } }, genericError], /유효한 결과를 반환하지 못했다/],
    ["failure", [{ type: "assistant", message: { content: [{ type: "text", text: oldLimit.result }] } }, genericError], /유효한 결과를 반환하지 못했다/],
  ] as const) {
    await assert.rejects(classify(outcome, messages ? [...messages] : undefined), error);
  }
});

const head = "1234567890abcdef1234567890abcdef12345678";
const old = "1234567890badbad1234567890abcdef12345678";
const repo = { owner: "example", repo: "starter" };
const actionsBot = { login: "github-actions[bot]" };
const codexBot = { login: "chatgpt-codex-connector[bot]" };
const before = "2027-01-01T10:00:00Z";
const after = "2027-01-01T10:01:00Z";
const claudeReview = JSON.stringify({ summary: "검토했습니다", findings: [] });

type Comment = { user: { login: string }; body: string; created_at: string };
type Review = { user: { login: string }; commit_id: string; submitted_at: string; state: string };

function fixture() {
  const current = { number: 1, state: "open", draft: false, head: { sha: head, repo: { full_name: "example/starter" } } };
  const comments: Comment[] = [];
  const reviews: Review[] = [];
  const posted: string[] = [];
  const requests: string[] = [];
  const commitShas: Record<string, string> = {};
  const github = {
    paginate: async (endpoint: () => unknown) => endpoint(),
    rest: {
      pulls: {
        get: async () => ({ data: current }),
        listReviews: () => reviews,
        createReview: async ({ commit_id }: { commit_id: string }) => { posted.push(commit_id); },
      },
      issues: {
        listComments: () => comments,
        createComment: async ({ body }: { body: string }) => {
          const data = { user: actionsBot, body, created_at: before };
          comments.push(data);
          return { data };
        },
      },
      repos: { getCommit: async ({ ref }: { ref: string }) => ({ data: { sha: commitShas[ref] } }) },
    },
  };
  const requester = {
    rest: {
      users: { getAuthenticated: async () => ({}) },
      issues: {
        createComment: async ({ body }: { body: string }) => { requests.push(body); },
      },
    },
  };
  const run = script("publish", "github", "context", "core", "process", "getOctokit", "setTimeout");
  function publish(env: Record<string, string> = {}) {
    const event = { ...current, head: { ...current.head, sha: head } };
    return run(
      github, { repo, payload: { pull_request: event } }, { summary: summary() },
      { env: { CLAUDE_JOB: "success", FALLBACK: "true", CODEX_TOKEN: "fixture", ...env } },
      () => requester, (resolve: () => void) => resolve(),
    );
  }
  return { current, comments, reviews, posted, requests, commitShas, github, requester, publish };
}

function claim(sha: string, user = actionsBot): Comment {
  return { user, body: `<!-- codex-fallback-request:${sha} -->\n예약`, created_at: before };
}

test("명시적 소진 뒤 현재 커밋을 한 번 요청하고 완료 전에는 재실행해도 실패한다", async () => {
  const f = fixture();
  f.comments.push(claim(old), claim(head, { login: "contributor" }));
  await assert.rejects(f.publish(), /완료를 확인하지 못했다/);
  await assert.rejects(f.publish(), /완료를 확인하지 못했다/);
  assert.deepEqual(f.requests, [`@codex review\n\n최신 커밋 \`${head}\`을 리뷰해 주세요.`]);
  assert.equal(f.comments.filter((comment) => comment.user === actionsBot && comment.body.includes(head)).length, 1);
});

test("요청 전송에 실패해도 예약을 보존해 다음 실행에서 중복 요청을 보내지 않는다", async () => {
  const f = fixture();
  const createComment = f.requester.rest.issues.createComment;
  f.requester.rest.issues.createComment = async (request) => {
    await createComment(request);
    throw new Error("GitHub 응답을 받지 못했다");
  };
  await assert.rejects(f.publish(), /응답을 받지 못했다/);
  await assert.rejects(f.publish(), /완료를 확인하지 못했다/);
  assert.equal(f.requests.length, 1);
});

test("이전 커밋, 다른 작성자, 예약 전 리뷰, 접수만 알리는 댓글은 완료로 인정하지 않는다", async () => {
  const f = fixture();
  f.comments.push(claim(head), { user: codexBot, body: "Codex review is running", created_at: after });
  f.reviews.push(
    { user: codexBot, commit_id: old, submitted_at: after, state: "COMMENTED" },
    { user: actionsBot, commit_id: head, submitted_at: after, state: "COMMENTED" },
    { user: codexBot, commit_id: head, submitted_at: before, state: "COMMENTED" },
    { user: codexBot, commit_id: head, submitted_at: after, state: "DISMISSED" },
  );
  await assert.rejects(f.publish(), /완료를 확인하지 못했다/);
  assert.deepEqual(f.requests, []);
});

test("예약 이후 현재 커밋의 Codex 리뷰가 제출되면 게시 체크를 통과한다", async () => {
  const f = fixture();
  f.comments.push(claim(head));
  f.reviews.push({ user: codexBot, commit_id: head, submitted_at: after, state: "COMMENTED" });
  await f.publish();
  assert.deepEqual(f.requests, []);
  assert.deepEqual(f.posted, []);
});

test("Codex 무지적 댓글은 축약 SHA를 조회해 전체 최신 SHA를 확인한 뒤 인정한다", async () => {
  const f = fixture();
  const short = head.slice(0, 10);
  f.comments.push(claim(head), {
    user: codexBot, body: `Codex Review: Didn't find any major issues.\n\nReviewed commit: \`${short}\``, created_at: after,
  });
  f.commitShas[short] = old;
  await assert.rejects(f.publish(), /완료를 확인하지 못했다/);
  f.commitShas[short] = head;
  await f.publish();
});

test("HEAD가 바뀐 실행은 예약이나 요청을 쓰지 않고 실패한다", async () => {
  const f = fixture();
  f.current.head.sha = old;
  await assert.rejects(f.publish(), /최신 커밋/);
  assert.deepEqual(f.requests, []);
  assert.deepEqual(f.comments, []);
});

test("예약을 쓰는 사이 HEAD가 바뀌면 Codex에 지난 커밋을 요청하지 않는다", async () => {
  const f = fixture();
  const reserve = f.github.rest.issues.createComment;
  f.github.rest.issues.createComment = async (request) => {
    const response = await reserve(request);
    f.current.head.sha = old;
    return response;
  };
  await assert.rejects(f.publish(), /최신 커밋/);
  assert.deepEqual(f.requests, []);
});

test("Codex 응답을 읽는 사이 HEAD가 바뀌면 게시 체크를 통과하지 않는다", async () => {
  const f = fixture();
  f.comments.push(claim(head));
  f.github.rest.pulls.listReviews = () => {
    f.current.head.sha = old;
    return [{ user: codexBot, commit_id: head, submitted_at: after, state: "COMMENTED" }];
  };
  await assert.rejects(f.publish(), /최신 커밋/);
});

test("Codex 리뷰 조회가 권한 오류로 실패하면 완료로 처리하지 않는다", async () => {
  const f = fixture();
  f.comments.push(claim(head));
  f.github.rest.pulls.listReviews = () => { throw new Error("403 Forbidden"); };
  await assert.rejects(f.publish(), /403 Forbidden/);
  assert.deepEqual(f.requests, []);
});

test("Claude 결과가 있어도 이미 대체 리뷰를 요청한 커밋은 Codex 완료를 기다린다", async () => {
  const f = fixture();
  f.comments.push(claim(head));
  await assert.rejects(f.publish({ FALLBACK: "", REVIEW: claudeReview }), /완료를 확인하지 못했다/);
  assert.deepEqual(f.posted, []);
});

test("일반 Claude 게시와 실패 처리를 유지하고 Codex 요청 토큰이 없으면 실패한다", async () => {
  const f = fixture();
  await f.publish({ FALLBACK: "", REVIEW: claudeReview });
  assert.deepEqual(f.posted, [head]);
  await assert.rejects(f.publish({ CLAUDE_JOB: "failure" }), /결과를 확인할 수 없다/);
  await assert.rejects(f.publish({ CODEX_TOKEN: "" }), /CODEX_REVIEW_REQUEST_TOKEN/);
  assert.deepEqual(f.requests, []);
  assert.deepEqual(f.comments, []);
});

test("최신 커밋 변경 때 실행하고 동일 PR 게시 단계의 동시 실행을 막는다", () => {
  assert.match(workflow, /types: \[[^\]]*\bsynchronize\b/);
  assert.match(workflow, /group: claude-review-publish-\$\{\{ github\.event\.pull_request\.number \}\}\n      cancel-in-progress: false/);
});

test("게시 작업은 같은 저장소의 준비된 PR에만 쓰고 PR 코드를 체크아웃하지 않는다", () => {
  const publishJob = workflow.split(/^  post-pr-feedback:\n/m)[1].split(/^  claude-review-publish:\n/m)[0];
  assert.match(publishJob, /github\.event\.pull_request\.draft == false/);
  assert.match(publishJob, /github\.event\.pull_request\.head\.repo\.full_name == github\.repository/);
  assert.match(publishJob, /needs: \[secret-check, claude-review\]/);
  assert.match(publishJob, /always\(\)/);
  assert.doesNotMatch(publishJob, /actions\/checkout|pull_request_target/);
});

test("큐가 읽는 최종 체크는 업체 응답 대신 게시 작업 성공 여부만 사용한다", () => {
  const gate = workflow.split(/^  claude-review-publish:\n/m)[1];
  assert.match(gate, /needs: \[secret-check, post-pr-feedback\]/);
  assert.match(gate, /always\(\)/);
  assert.match(gate, /POST_RESULT: \$\{\{ needs\.post-pr-feedback\.result \}\}/);
  assert.match(gate, /if \[ "\$POST_RESULT" != success \]; then[\s\S]+exit 1/);
  assert.doesNotMatch(gate, /secrets\.|outputs\.review|script:|pull-requests: write/);
});
