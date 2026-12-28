import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { anchors, brokenLinks } from "./check-doc-links.ts";

/** docs/a.md 에 글을 쓰고, 옆에 b.md 를 둔 임시 저장소를 검사한다. */
function check(t: TestContext, text: string): string[] {
  const root = mkdtempSync(join(tmpdir(), "starter-links-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs/a.md"), text);
  writeFileSync(join(root, "docs/b.md"), "# 큰 제목\n\n## `코드` 와 [링크](x), 그리고 A/B\n");
  return brokenLinks(root, ["docs/a.md"]);
}

test("있는 파일과 폴더, 있는 제목, 바깥 주소는 통과한다", (t) => {
  const text = "# 처음\n[b](b.md) [`b`](./b.md#큰-제목) [위](../docs/) [여기](#처음) [밖](https://example.com/x)\n";
  assert.deepEqual(check(t, text), []);
});

test("없는 파일을 가리키면 문서와 줄 번호를 알린다", (t) => {
  assert.deepEqual(check(t, "첫 줄\n[c](c.md)\n"), ["docs/a.md:2: c.md 가 가리키는 파일이 없다"]);
});

test("글이 백틱으로 감싸인 링크도 본다", (t) => {
  assert.equal(check(t, "[`c`](c.md)\n").length, 1);
});

test("없는 제목을 가리키면 잡는다", (t) => {
  assert.match(check(t, "[b](b.md#지운-제목)\n").join(), /제목이 docs\/b\.md 에 없다/);
});

test("코드 블록과 백틱 안에 예로 적은 링크는 보지 않는다", (t) => {
  assert.deepEqual(check(t, "```markdown\n[c](c.md)\n```\n`[c](c.md)` 처럼 쓴다\n"), []);
});

test("제목의 앵커를 GitHub 처럼 만든다", () => {
  const text = "## `코드` 와 [링크](x), 그리고 A/B\n## 같은 제목\n## 같은 제목\n```\n## 코드 안\n```\n";
  assert.deepEqual([...anchors(text)], ["코드-와-링크-그리고-ab", "같은-제목", "같은-제목-1"]);
});
