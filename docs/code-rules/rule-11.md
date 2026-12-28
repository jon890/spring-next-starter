# rule-11: 개발 도구 버전은 .tool-versions 한 곳에서 정한다

## 까닭

Java, Node.js, pnpm 버전이 CI, `package.json`, Gradle, 문서에 따로 있으면 하나만 올리고 나머지를 잊는다. 그러면 로컬과 CI 가 다른 버전으로 돌거나, 문서가 지난 버전을 안내한다.

## 지키는 방법

- 버전은 루트의 `.tool-versions` 에서 올린다. mise 와 asdf, CI 의 setup action, 로컬 검사가 이 파일을 읽는다.
- 이 파일을 읽지 못하는 자리는 같은 값을 적고 검사가 맞춰 본다. `web/package.json` 의 `packageManager`, `engines.node`, `@types/node` 와 Gradle toolchain, 두 Dockerfile 의 기본 이미지, 문서의 Java 와 Node 메이저 버전이 그 자리다.
- workflow 에는 버전 숫자를 적지 않고 `node-version-file`, `java-version-file` 로 읽는다. pnpm 은 setup action 이 `packageManager` 를 읽는다.

Gradle 버전은 wrapper 가, 라이브러리 버전은 `backend/gradle/libs.versions.toml` 과 `web/package.json` 이 갖는다.

## 예외

README 가 적은 "Gradle 을 돌릴 JDK 17 이상" 은 Gradle 이 요구하는 하한이라 `.tool-versions` 와 다르다.

## 검사

`scripts/checks/check-tool-versions.ts` 가 위 자리의 값이 `.tool-versions` 와 맞는지 본다.
