#!/usr/bin/env node
// 도구 버전이 .tool-versions 와 맞는지 본다.
//
// 버전이 CI, package.json, Gradle, 문서에 따로 있으면 하나만 올리고 나머지를 잊는다. 그러면 로컬과 CI 가 다른 버전으로 돌거나,
// 문서가 지난 버전을 안내한다. 그래서 .tool-versions 에서만 올리고, 이 파일을 읽지 못하는 자리는 여기서 맞춰 본다.
// Gradle 버전은 wrapper 가, 라이브러리 버전은 backend/gradle/libs.versions.toml 과 web/package.json 이 갖는다.
//
// - web/package.json 의 packageManager 는 pnpm 과 같고, engines.node 는 nodejs 의 메이저부터 받는다
// - web 의 @types/node 는 nodejs 의 메이저와 같다
// - Gradle toolchain 은 java 의 메이저와 같다
// - backend 와 web 의 Dockerfile 이 쓰는 기본 이미지는 java, nodejs 와 버전이 모두 같다
// - 문서에 적은 Java, JDK, Node 의 메이저가 같다. Gradle 을 돌리는 JDK 의 하한은 예외다
// - workflow 는 버전 숫자를 직접 적지 않는다
//
// 종료 코드: 0 맞다, 1 어긋난 곳이 있다
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const WORKFLOWS = ".github/workflows";
const problems: string[] = [];
const read = (file: string) => readFileSync(file, "utf8");

const tools = new Map(
  read(".tool-versions")
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => line.trim().split(/\s+/, 2) as [string, string]),
);

function same(where: string, actual: string | undefined, expected: string): void {
  if (actual !== expected) problems.push(`${where}: ${actual ?? "찾지 못했다"}. .tool-versions 에 맞추면 ${expected}`);
}

const nodeMajor = tools.get("nodejs")?.split(".")[0] ?? "";
const javaMajor = /^temurin-(\d+)\./.exec(tools.get("java") ?? "")?.[1] ?? "";
if (!nodeMajor || !javaMajor || !tools.has("pnpm")) {
  problems.push(".tool-versions: nodejs, pnpm, java(temurin-<버전>)가 모두 있어야 한다");
}

const web = JSON.parse(read("web/package.json"));
same("web/package.json 의 packageManager", web.packageManager, `pnpm@${tools.get("pnpm")}`);
same("web/package.json 의 engines.node", web.engines?.node, `>=${nodeMajor}`);
same("web/package.json 의 @types/node", web.devDependencies?.["@types/node"], `^${nodeMajor}`);
same("backend/build.gradle.kts 의 toolchain", /JavaLanguageVersion\.of\((\d+)\)/.exec(read("backend/build.gradle.kts"))?.[1], javaMajor);
// 이미지 태그는 `+` 를 쓸 수 없어 25.0.5.1+2 를 25.0.5.1_2 로 적는다.
const javaTag = /^temurin-(.+?)\.\d+\.LTS$/.exec(tools.get("java") ?? "")?.[1].replace("+", "_") ?? "";
for (const [file, image, version] of [
  ["backend/Dockerfile", "eclipse-temurin", javaTag],
  ["web/Dockerfile", "node", tools.get("nodejs") ?? ""],
]) {
  const found = [...read(file).matchAll(/^FROM (\S+):([\w.]+)/gm)];
  if (found.length === 0) problems.push(`${file}: FROM 을 찾지 못했다`);
  for (const [, name, tag] of found) if (name === image) same(`${file} 의 ${image}`, tag, version);
  if (!found.some(([, name]) => name === image)) problems.push(`${file}: ${image} 이미지를 찾지 못했다`);
}

for (const file of ["README.md", "README.ko.md", "backend/AGENTS.md"]) {
  for (const [text, name, version] of read(file).matchAll(/(?<!돌릴 )\b(Java|JDK|Node(?:\.js)?) (\d+)\b(?! or later to run Gradle)/g)) {
    same(`${file} 의 "${text}"`, version, name.startsWith("Node") ? nodeMajor : javaMajor);
  }
}

for (const file of readdirSync(WORKFLOWS).filter((name) => /\.ya?ml$/.test(name))) {
  read(join(WORKFLOWS, file))
    .split("\n")
    .forEach((line, index) => {
      if (/^\s*(java|node|pnpm)-version:/.test(line)) {
        problems.push(`${WORKFLOWS}/${file}:${index + 1}: 버전을 직접 적었다. <도구>-version-file: .tool-versions 로 읽는다`);
      }
    });
}

for (const problem of problems) console.log(problem);
if (problems.length > 0) process.exitCode = 1;
else console.log("통과: 도구 버전이 .tool-versions 와 맞다");
