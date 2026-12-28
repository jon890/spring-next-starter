// 코드 규칙: rule-10. 까닭은 docs/code-rules/rule-10.md 가 갖는다.
import { defineConfig } from "oxlint";

export default defineConfig({
  // 적은 플러그인만 켜진다.
  plugins: ["typescript", "oxc", "import", "react", "nextjs", "jsx-a11y"],
  // 잘못된 코드를 찾는 묶음이다. 플러그인의 규칙 대부분이 여기 들어 있다. 묶음에 없는 규칙만 아래에서 켠다.
  categories: { correctness: "error" },
  ignorePatterns: [
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/lib/contract.generated.ts",
  ],
  rules: {
    "no-array-constructor": "error",
    "no-var": "error",
    "prefer-const": "error",
    "prefer-rest-params": "error",
    "prefer-spread": "error",
    "import/no-anonymous-default-export": "error",
    "typescript/ban-ts-comment": "error",
    "typescript/no-empty-object-type": "error",
    "typescript/no-explicit-any": "error",
    "typescript/no-namespace": "error",
    "typescript/no-require-imports": "error",
    "typescript/no-unnecessary-type-constraint": "error",
    "typescript/no-unsafe-function-type": "error",
    "react/display-name": "error",
    "react/jsx-no-comment-textnodes": "error",
    "react/no-unescaped-entities": "error",
    "react/require-render-return": "error",
    "react/rules-of-hooks": "error",
    "react/unsupported-syntax": "error",

    // next/image 의 Image 도 <img> 처럼 본다.
    "jsx-a11y/alt-text": ["error", { elements: ["img"], img: ["Image"] }],
    // README 가 안내하는 shadcn/ui 의 label, breadcrumb 이 걸린다. 감싼 컴포넌트라 쓰는 쪽을 봐야 맞는지 알 수 있다.
    "jsx-a11y/label-has-associated-control": "off",
    "jsx-a11y/prefer-tag-over-role": "off",
  },
  overrides: [
    {
      // rule-13: backend 는 lib/backend.ts 의 함수로만 부른다. 브라우저 코드인지 파일 이름으로는 알 수 없어 src 전체에서 막는다.
      files: ["src/**/*.{ts,tsx}"],
      rules: {
        "no-restricted-globals": [
          "error",
          {
            globals: [
              {
                name: "fetch",
                message:
                  "backend 는 서버에서 lib/backend.ts 의 함수로 부른다. 다른 곳을 불러야 하면 rule-13 의 예외를 본다.",
              },
            ],
            checkGlobalObject: true,
          },
        ],
        // 바로 부르면 계약의 타입을 거치지 않고, server-only 가 없어 브라우저에서도 돈다.
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                regex: "(^|/)backend-request(\\.ts)?$",
                allowTypeImports: true,
                message:
                  "lib/backend.ts 에 API 의 함수를 더해 부른다(rule-13). 타입은 import type 으로 가져온다.",
              },
            ],
          },
        ],
      },
    },
    {
      // fetch 를 직접 부르는 파일이다. 더할 때는 까닭을 적는다.
      files: ["src/lib/backend-request.ts"],
      rules: { "no-restricted-globals": "off" },
    },
    {
      files: ["src/lib/backend.ts"],
      rules: { "no-restricted-imports": "off" },
    },
    {
      // 정한 시간만큼 기다리면 느린 CI 에서 가끔 실패한다. `await expect(...)` 는 보일 때까지 기다린다.
      files: ["test/browser/**/*.ts"],
      rules: {
        "no-restricted-properties": [
          "error",
          {
            property: "waitForTimeout",
            message: "시간 대신 보이는 상태를 `await expect(...)` 로 기다린다.",
          },
        ],
        "no-restricted-globals": [
          "error",
          {
            globals: [
              {
                name: "setTimeout",
                message:
                  "시간 대신 보이는 상태를 `await expect(...)` 로 기다린다.",
              },
            ],
            checkGlobalObject: true,
          },
        ],
        "no-restricted-imports": [
          "error",
          { paths: ["node:timers/promises", "timers/promises"] },
        ],
      },
    },
  ],
});
