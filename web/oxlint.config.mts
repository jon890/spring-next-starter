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
});
