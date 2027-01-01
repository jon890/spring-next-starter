import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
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
  const summaries: string[] = [];
  const core = {
    summary: { ...summary(), addRaw(message: string) { summaries.push(message); return this; } },
    setOutput(key: string, value: string) { outputs[key] = value; },
    warning(message: string) { warnings.push(message); },
  };
  const env = { OUTCOME: outcome, EXECUTION_FILE: messages ? "/runner/fake.json" : "", REVIEW: review };
  const requireFile = () => ({ readFileSync: () => JSON.stringify(messages) });
  await script("classify", "core", "process", "require")(core, { env }, requireFile);
  return { outputs, warnings, summaries };
}

test("정상 Claude 리뷰를 그대로 전달한다", async () => {
  const review = JSON.stringify({ summary: "검토했습니다", findings: [] });
  const { outputs, warnings } = await classify("success", undefined, review);
  assert.equal(outputs.review, review);
  assert.deepEqual(warnings, []);
});

test("Claude가 현재 사용량 소진을 명시하면 경고와 실행 요약을 남긴다", async () => {
  const { outputs, warnings, summaries } = await classify("failure", [{
    type: "result", subtype: "success", is_error: true, result: "You've hit your weekly limit · resets 6am (Asia/Seoul)",
  }]);
  assert.equal(outputs["usage-exhausted"], "true");
  assert.equal(warnings.length, 1);
  assert.deepEqual(summaries, warnings);
});

test("Claude 구독의 한도 거절과 실행 실패가 함께 있으면 소진 상태를 남긴다", async () => {
  const { outputs } = await classify("failure", [
    { type: "rate_limit_event", rate_limit_info: { status: "rejected", rateLimitType: "five_hour" } },
    { type: "assistant", error: "rate_limit" },
    { type: "result", subtype: "error_during_execution", is_error: true },
  ]);
  assert.equal(outputs["usage-exhausted"], "true");
});

test("구독 한도 거절 뒤에 일반 종료 오류가 함께 있으면 실패를 유지한다", async () => {
  await assert.rejects(classify("failure", [
    { type: "rate_limit_event", rate_limit_info: { status: "rejected", rateLimitType: "five_hour" } },
    { type: "assistant", error: "rate_limit" },
    { type: "result", subtype: "error_during_execution", is_error: true, errors: ["503 Service Unavailable"] },
  ]), /유효한 결과를 반환하지 못했다/);
});

test("알려지지 않은 제한 유형은 구독 한도 소진으로 보지 않는다", async () => {
  await assert.rejects(classify("failure", [
    { type: "rate_limit_event", rate_limit_info: { status: "rejected", rateLimitType: "requests_per_minute" } },
    { type: "assistant", error: "rate_limit" },
    { type: "result", subtype: "error_during_execution", is_error: true },
  ]), /유효한 결과를 반환하지 못했다/);
});

test("Claude API가 잔액 또는 지정 사용량의 소진을 명시하면 소진 상태를 남긴다", async () => {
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
    assert.equal(outputs["usage-exhausted"], "true");
  }
});

test("준비 단계 실패, 결과 누락, 일반 장애, 경고만 받은 실패는 소진으로 분류하지 않는다", async () => {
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
const repo = { owner: "example", repo: "starter" };
const review = {
  summary: "검토했습니다",
  findings: [{ grade: "P2", title: "제목", body: "설명", path: "example.ts", line: 2 }],
};

async function publish(result: string, payload: string, postError?: Error) {
  const posted: Record<string, unknown>[] = [];
  const pr = { number: 1, state: "open", draft: false, head: { sha: head, repo: { full_name: "example/starter" } } };
  const github = { rest: { pulls: {
    get: async () => ({ data: pr }),
    createReview: async (request: Record<string, unknown>) => {
      posted.push(request);
      if (posted.length === 1 && postError) throw postError;
    },
  } } };
  const process = { env: { CLAUDE_JOB: result, REVIEW: payload } };
  await script("publish", "github", "context", "process")(github, { repo, payload: { pull_request: pr } }, process);
  return posted;
}

test("정상 리뷰의 줄 지적과 검토한 커밋을 그대로 게시한다", async () => {
  const [posted] = await publish("success", JSON.stringify(review));
  assert.equal(posted.commit_id, head);
  assert.equal(posted.event, "COMMENT");
  assert.deepEqual(posted.comments, [{ path: "example.ts", line: 2, side: "RIGHT", body: "**P2: 제목**\n\n설명" }]);
});

test("GitHub가 변경 범위 밖의 줄을 거절하면 지적을 리뷰 본문에 남긴다", async () => {
  const posts = await publish("success", JSON.stringify(review), Object.assign(new Error("Unprocessable"), { status: 422 }));
  assert.equal(posts.length, 2);
  assert.match(String(posts[1].body), /example\.ts:2/);
  assert.equal(posts[1].comments, undefined);
});

test("Claude 결과나 GitHub 게시가 실패하면 게시 작업도 실패한다", async () => {
  await assert.rejects(publish("failure", JSON.stringify(review)), /결과를 확인할 수 없다/);
  await assert.rejects(publish("success", ""), /결과를 확인할 수 없다/);
  await assert.rejects(publish("success", '{"summary":"","findings":[]}'), /형식이 올바르지 않다/);
  await assert.rejects(publish("success", JSON.stringify(review), new Error("GitHub 장애")), /GitHub 장애/);
});

function job(name: string) {
  const text = workflow.split(new RegExp(`^  ${name}:\\n`, "m"))[1]?.split(/^  (?:#|[\w-]+:)/m)[0];
  assert.ok(text);
  return text;
}

function eligible(name: string, result: string, exhausted: string, draft = false, fork = false, enabled = "true") {
  const condition = job(name).match(/if: >-\n\s+\$\{\{([\s\S]*?)\}\}/)?.[1];
  assert.ok(condition);
  const github = { event: { pull_request: { draft, head: { repo: { full_name: fork ? "fork/starter" : "example/starter" } } } }, repository: "example/starter" };
  const needs = { "secret-check": { result: "success", outputs: { enabled } }, "claude-review": { result, outputs: { "usage-exhausted": exhausted } } };
  const expression = condition.replace(/\.([a-z]+(?:-[a-z]+)+)\b/g, (_, field) => `['${field}']`);
  return new Function("github", "needs", "always", `return (${expression})`)(github, needs, () => true);
}

test("명시적 소진 때만 두 게시 작업을 건너뛰고 일반 실패는 최종 검사까지 전달한다", () => {
  for (const name of ["post-pr-feedback", "claude-review-publish"]) {
    assert.equal(eligible(name, "success", "true"), false);
    assert.equal(eligible(name, "success", ""), true);
    assert.equal(eligible(name, "failure", "true"), true);
    assert.equal(eligible(name, "failure", ""), true);
    assert.equal(eligible(name, "success", "", true), false);
    assert.equal(eligible(name, "success", "", false, true), false);
    assert.equal(eligible(name, "skipped", "", false, false, "false"), false);
  }
  const gate = job("claude-review-publish");
  assert.match(gate, /needs: \[secret-check, claude-review, post-pr-feedback\]/);
  const run = gate.split("        run: |\n")[1]?.replace(/^ {10}/gm, "");
  assert.ok(run);
  for (const status of ["success", "failure", "cancelled", "skipped", ""]) {
    assert.equal(spawnSync("bash", ["-ec", run], { env: { ...process.env, POST_RESULT: status } }).status, status === "success" ? 0 : 1);
  }
  assert.doesNotMatch(gate, /secrets\.|outputs\.review|script:|pull-requests: write/);
});

test("리뷰 이벤트와 PR 쓰기 권한에 자동 Codex 요청을 더하지 않는다", () => {
  assert.match(workflow, /types: \[opened, ready_for_review, reopened\]/);
  assert.doesNotMatch(workflow, /CODEX_REVIEW_REQUEST_TOKEN|@codex review|codex-fallback-request|issues\.createComment/);
  assert.match(job("post-pr-feedback"), /pull-requests: write/);
  assert.doesNotMatch(job("post-pr-feedback"), /actions\/checkout|contents: read/);
});
