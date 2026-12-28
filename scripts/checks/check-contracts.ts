#!/usr/bin/env node
// 계약 파일의 자리와 서로 가리키는 방향을 본다. 파일을 고르는 순서는 contracts/README.md 가 갖는다(rule-12).
//
// - 파일은 openapi.yaml, <기능>.yaml, common/<이름>.yaml 뿐이고, 기능 이름과 같은 backend 패키지가 있다
// - 진입 파일은 가리키기만 하고, 기능 파일의 경로를 빠짐없이 같은 이름으로 잇는다
// - 기능 파일은 자기 파일과 common/ 만, common 은 common/ 만 가리킨다
// - 아무도 가리키지 않는 파일이 없고, 스키마와 응답의 이름이 파일끼리 겹치지 않는다
//
// 줄 모양으로 읽는다. 들여쓰기는 두 칸이다. YAML 이 맞는지와 참조가 실제로 있는지는 `pnpm contract:check` 가 본다.
//
// 종료 코드: 0 맞다, 1 어긋난 곳이 있다
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join, posix } from "node:path";
import { pathToFileURL } from "node:url";

const DIR = "contracts";
const ENTRY = "openapi.yaml";
const BACKEND = "backend/src/main/java";

function list(root: string, directory: string): string[] {
  return readdirSync(join(root, directory), { recursive: true }).map((name) => String(name).replaceAll("\\", "/"));
}

/** 참조가 가리키는 파일과 그 안의 자리다. 자기 파일을 가리키면 파일은 자기 이름이다. */
function references(file: string, text: string): { file: string; pointer: string }[] {
  return [...text.matchAll(/\$ref: *(?:"([^"]+)"|'([^']+)'|([^\s}]+))/g)].map((match) => {
    const [target, pointer = ""] = (match[1] ?? match[2] ?? match[3]).split("#");
    return { file: target ? posix.join(posix.dirname(file), target) : file, pointer };
  });
}

/** 맨 위 `name:` 아래에서 들여쓰기가 `depth` 인 열쇠들이다. */
function keys(text: string, name: string, depth: number): string[] {
  const section = new RegExp(`^${name}:\\n((?:[ #].*\\n|\\n)*)`, "m").exec(`${text}\n`)?.[1] ?? "";
  return [...section.matchAll(new RegExp(`^ {${depth}}([^\\s#][^:]*):`, "gm"))].map(([, key]) => key.replace(/^["']|["']$/g, ""));
}

export function check(root: string): string[] {
  const problems: string[] = [];
  const files = list(root, DIR).filter((name) => name.endsWith(".yaml"));
  const texts = new Map(files.map((file) => [file, readFileSync(join(root, DIR, file), "utf8").replaceAll("\r\n", "\n")]));
  const packages = new Set(list(root, BACKEND).map((name) => posix.basename(name)));
  const entry = texts.get(ENTRY);
  if (entry === undefined) return [`${DIR}/${ENTRY}: 진입 파일이 없다`];

  if (/^ +(get|post|put|patch|delete|type|schema):/m.test(entry)) {
    problems.push(`${DIR}/${ENTRY}: 진입 파일은 가리키기만 한다. 경로와 스키마는 기능 파일에 적는다`);
  }
  const linked = new Set(references(ENTRY, entry).map(({ file, pointer }) => `${file}#${pointer}`));
  const reached = new Set<string>();
  const owners = new Map<string, string>();

  for (const [file, text] of texts) {
    const common = file.startsWith("common/");
    if (file !== ENTRY && !/^(common\/)?[a-z][a-z0-9-]*\.yaml$/.test(file)) {
      problems.push(`${DIR}/${file}: 계약은 <기능>.yaml 이나 common/<이름>.yaml 에 둔다`);
    } else if (file !== ENTRY && !common && !packages.has(file.replace(".yaml", ""))) {
      problems.push(`${DIR}/${file}: 이름이 같은 backend 패키지가 없다. 기능 파일의 이름은 <기능> 패키지와 같게 한다`);
    }
    for (const { file: target } of references(file, text)) {
      if (target !== file) reached.add(target);
      if (file !== ENTRY && target !== file && !target.startsWith("common/")) {
        problems.push(`${DIR}/${file}: ${target} 를 직접 가리킨다. 함께 쓰는 스키마는 common/ 으로 옮긴다`);
      }
    }
    if (file === ENTRY) continue;
    for (const path of keys(text, "paths", 2)) {
      const pointer = `/paths/${path.replaceAll("~", "~0").replaceAll("/", "~1")}`;
      if (!linked.has(`${file}#${pointer}`)) {
        problems.push(`${DIR}/${file}: ${path} 를 진입 파일이 잇지 않는다. ${ENTRY} 의 paths 에 $ref: "./${file}#${pointer}" 를 더한다`);
      } else if (!keys(entry, "paths", 2).includes(path)) {
        problems.push(`${DIR}/${ENTRY}: ${file} 의 ${path} 를 다른 이름으로 이었다`);
      }
    }
    for (const name of keys(text, "components", 4)) {
      const owner = owners.get(name);
      if (owner) problems.push(`${DIR}/${file}: ${name} 은 ${owner} 에도 있다. 웹 타입의 이름이 되므로 겹치지 않게 짓는다`);
      owners.set(name, file);
    }
  }
  for (const file of files) {
    if (file !== ENTRY && !reached.has(file)) problems.push(`${DIR}/${file}: 아무도 가리키지 않는다. 진입 파일에 잇거나 지운다`);
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const problems = existsSync(DIR) ? check(".") : [`${DIR} 폴더가 없다`];
  for (const problem of problems) console.log(problem);
  if (problems.length > 0) process.exitCode = 1;
  else console.log("통과: 계약 파일의 자리와 참조가 맞다");
}
