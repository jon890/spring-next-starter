#!/usr/bin/env node
// Markdown 의 상대 링크가 가리키는 파일과 제목이 있는지 본다. 바깥 주소와 코드 블록 안의 글은 보지 않는다.
//
// 사용법: node scripts/checks/check-doc-links.ts
// 종료 코드: 0 맞다, 1 끊긴 링크가 있다
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";

/** 코드 블록과 백틱 안의 글을 빈칸으로 바꾼다. 줄 번호는 그대로다. */
function prose(markdown: string): string[] {
  let fence: string | null = null;
  return markdown.split("\n").map((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence !== null) {
      if (mark?.startsWith(fence)) fence = null;
      return "";
    }
    if (mark) {
      fence = mark;
      return "";
    }
    return line;
  });
}

/** GitHub 이 제목에서 만드는 앵커다. 같은 제목이 또 나오면 뒤에 번호가 붙는다. */
export function anchors(markdown: string): Set<string> {
  const seen = new Map<string, number>();
  const result = new Set<string>();
  for (const line of prose(markdown)) {
    const heading = /^#{1,6}\s+(.+?)\s*#*$/.exec(line)?.[1];
    if (!heading) continue;
    const slug = heading
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
      .replaceAll(" ", "-");
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    result.add(count === 0 ? slug : `${slug}-${count}`);
  }
  return result;
}

/** 저장소 root 를 기준으로 적은 Markdown 파일들의 끊긴 링크다. */
export function brokenLinks(root: string, files: string[]): string[] {
  const problems: string[] = [];
  for (const file of files) {
    prose(readFileSync(join(root, file), "utf8")).forEach((line, index) => {
      // 링크의 글에는 백틱이 있을 수 있어, 링크를 품지 않은 백틱만 지운다.
      const text = line.replace(/`[^`]*\]\([^`]*`/g, "");
      for (const [, target] of text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
        const [path, anchor] = target.split("#").map(decodeURIComponent);
        const where = `${file}:${index + 1}: ${target}`;
        const destination = path ? normalize(join(dirname(file), path)) : file;
        if (!existsSync(join(root, destination))) {
          problems.push(`${where} 가 가리키는 파일이 없다`);
        } else if (anchor && destination.endsWith(".md") && !anchors(readFileSync(join(root, destination), "utf8")).has(anchor)) {
          problems.push(`${where} 가 가리키는 제목이 ${destination} 에 없다`);
        }
      }
    });
  }
  return problems;
}

/** 추적하는 파일과 새 파일이다. `CLAUDE.md` 같은 링크 파일은 원본에서 본다. */
function markdownFiles(): string[] {
  return execFileSync("git", ["ls-files", "-z", "-co", "--exclude-standard", "*.md"], { encoding: "utf8" })
    .split("\0")
    .filter((file) => file && existsSync(file) && !lstatSync(file).isSymbolicLink() && statSync(file).isFile());
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const files = markdownFiles();
  const problems = brokenLinks(".", files);
  for (const problem of problems) console.log(problem);
  if (problems.length > 0) process.exitCode = 1;
  else console.log("통과: 문서의 링크가 모두 살아 있다");
}
