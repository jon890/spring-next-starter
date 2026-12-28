# 에이전트와 함께 개발하는 흐름

요구를 정하고 머지하기까지 한 바퀴를 짧게 도는 방법을 설명한다.
여러 에이전트에게 일을 나눠 맡길 때는 공개 플러그인 [fos-skills](https://github.com/jon890/fos-skills) 의 `orch` 를 쓸 수 있다.

**`orch` 는 선택이다.** 이 템플릿은 `orch` 의 파일이나 설정에 기대지 않는다. 아래 [빨리 돌게 하는 것](#빨리-돌게-하는-것)은 혼자 고치거나 다른 에이전트 도구를 써도 그대로 쓸 수 있다.

## orch 가 하는 일

사용자와 대화하는 세션이 일을 나눠 다른 에이전트(worker)에게 맡긴다. worker 는 저마다 다른 Git 워크트리에서 PR 하나를 만들고 CI 실패, 충돌, 리뷰를 처리한다.
맡긴 세션은 변경 내용과 CI, 리뷰를 확인하고 차례로 머지한 뒤 워크트리와 브랜치를 정리한다. 머지는 사용자가 허락했을 때만 한다.

- **쓰면 좋은 때**: 서버와 화면처럼 따로 고칠 수 있는 일이 둘 이상이거나, 새 기능의 요구와 설계부터 정해야 하거나, 준비된 PR 여러 개를 차례로 머지할 때
- **필요 없는 때**: 파일 한두 개를 혼자 짧게 고치거나, 짧은 조사를 하거나, 같은 파일을 계속 고쳐 일을 나눌 수 없을 때

## 처음 준비

1. [Orca](https://orca.dev/download) 앱과 `orca` CLI, Git, Node.js, GitHub CLI 를 설치하고 `gh auth login` 으로 로그인한다. Node.js 는 이 저장소의 `.tool-versions` 버전이면 된다.
2. Claude Code 에 플러그인을 설치하고 세션을 새로 연다.

   ```bash
   claude plugin marketplace add jon890/fos-skills
   claude plugin install fos-skills@fos-skills
   ```

3. Orca 에서 내 저장소를 열고 `/fos-skills:foreman` 으로 처음 설정을 도와 달라고 한다. `foreman` 은 `orch` 명령을 쓰는 스킬의 이름이다. `orch init` 이 저장소를 읽어 설정을 제안하면 아래 값을 확인해 준다.

| 묻는 것 | 이 템플릿의 값 |
| --- | --- |
| 기준 브랜치 | `main` |
| 검증 명령 | `node scripts/dev/check-local.ts --fast` |
| 필수 CI 체크 | [`ci.yml`](../.github/workflows/ci.yml) 의 job 이름 |
| 포맷 명령 | `backend/` 의 `./gradlew spotlessApply`, `web/` 의 `pnpm format` |

설정과 작업 기록은 `.orch/` 에 생기고, `orch` 가 이 폴더를 Git 에서 빼 둔다. 자세한 준비는 [foreman 안내](https://github.com/jon890/fos-skills/blob/main/skills/orch/README.md#준비)에, 명령의 뜻은 `orch --help` 에 있다.
`orch` 가 마이그레이션 순서도 보게 하려면(`migrations.dirs`) `migrations.out_of_order` 를 `true` 로 둔다. 이 템플릿은 Flyway 의 `out-of-order` 를 켜 두었다.

## 한 바퀴

"주문 목록 API 와 화면 추가" 를 예로 든다.

```mermaid
---
config:
  look: handDrawn
---
flowchart LR
    A[요구 정하기] --> B[설계와 PR 나누기]
    B --> C[계약 PR]
    C --> D[서버 PR]
    C --> E[화면 PR]
    D --> F[검사와 리뷰]
    E --> F
    F -->|고칠 것| D
    F -->|고칠 것| E
    F --> G[머지와 정리]
    G -->|다음 기능| A

    classDef user fill:#FFF4E0,stroke:#E09A1A,color:#4A3000
    classDef agent fill:#E8F1FB,stroke:#3B7DD8,color:#0B2545
    classDef check fill:#E9F7EF,stroke:#2E9E5B,color:#0E3B22
    class A user
    class B,C,D,E agent
    class F,G check
```

시작할 때 사용자는 이렇게 말한다.

```text
/fos-skills:foreman 주문 목록 API 와 화면을 추가해 줘. PR 을 열고 머지까지 맡길게.
```

| 단계 | 사용자가 정하는 것 | 에이전트가 하는 일 |
| --- | --- | --- |
| 요구 | 정렬 순서, 한 번에 보일 개수, 빈 목록의 문구. 정리된 스펙을 읽고 확인한다 | 코드를 읽고 정할 것만 권장안과 함께 묻는다. 답을 `docs/features/<기능 ID>/spec.md` 에 적는다 |
| 설계 | 되돌리기 어려운 선택이 있을 때만 답한다 | 층마다 맡을 일과 테이블, PR 순서를 정한다 |
| 구현 | 없음 | 계약 PR 을 먼저 머지하고, 서버와 화면을 두 worker 가 동시에 만든다 |
| 검사와 리뷰 | 새로 정할 것이 나왔을 때만 답한다 | 로컬 검사와 CI 를 돌리고, 스펙대로 동작하는지 실행해 보고, 리뷰를 반영한다 |
| 머지 | 처음에 허락하지 않았으면 머지할지 답한다 | 차례로 머지하고 워크트리와 브랜치를 지운다 |

버그 수정이나 정리처럼 정할 것이 없는 일은 요구와 설계를 건너뛰고 바로 맡긴다.
Orca 없이도 `/fos-skills:spec`, `technical-design`, `plan`, `implementation`, `verify` 스킬을 지금 세션에서 차례로 불러 같은 순서로 할 수 있다.

### 서버와 화면을 동시에 맡기는 순서

**계약만 담은 PR 은 머지할 수 없다.** 계약에 있는 API 가 컨트롤러에 없으면 `ApiContractTest` 가 실패한다. 그래서 첫 PR 에 아래를 함께 담는다.

1. `contracts/order.yaml` 에 `GET /api/orders` 를 적어 `contracts/openapi.yaml` 에 잇고, `web/` 에서 `pnpm contract` 로 타입을 만든다.
2. 빈 목록을 돌려주는 `OrderController` 와 응답 타입을 더한다.

이 PR 을 머지하면 서버 쪽은 `backend/` 에서 테이블, 저장소, 서비스를 채우고, 화면 쪽은 `web/` 에서 만든 타입으로 화면을 만든다. 고치는 폴더가 달라 서로 기다리지 않는다.
도중에 응답의 모양을 바꿔야 하면 계약과 서버를 함께 고친 PR 을 먼저 머지한다.

## 빨리 돌게 하는 것

- **push 전에 한 명령으로 확인한다.** [`check-local.ts --fast`](../scripts/dev/check-local.ts) 는 Docker 없이 돌고 처음 실패한 단계에서 멈춘다. 템플릿 상태에서 Java 파일 하나를 고치고 세 번 쟀을 때 14~16초였다(2026-12-28, M1 Max 32GB, 의존성을 이미 받았고 Gradle 데몬이 떠 있었으며 다른 작업도 돌고 있었다). 코드와 테스트가 늘면 길어진다.
- **규칙을 리뷰 대신 검사가 알려 준다.** [코드 규칙](code-rules/INDEX.md)마다 검사가 연결돼 있다. 트랜잭션을 엉뚱한 층에 열면 리뷰를 기다리지 않고 로컬에서 안다.
- **계약이 서버와 화면을 나눈다.** 서버의 응답과 화면의 타입을 [같은 계약](../contracts/README.md)에 맞춘다([rule-12](code-rules/rule-12.md)). 화면이 보내는 요청 본문은 대조하지 않으므로, 저장하는 화면은 실제로 띄워 확인한다.
- **병렬 브랜치의 마이그레이션이 덜 부딪친다.** 버전을 [작성 시각으로 짓고](code-rules/rule-7.md), 늦게 머지한 파일도 적용한다. 다른 브랜치의 테이블이 필요하면 그 PR 을 먼저 머지한다.

로컬 빠른 검사에는 웹 빌드와 실제 MySQL 검사가 없다. 마이그레이션이나 엔티티를 고쳤으면 `node scripts/checks/check-mysql.ts` 도 돌린다. CI 는 둘 다 돌린다.
