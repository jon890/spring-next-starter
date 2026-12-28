# rule-4: 층은 정한 방향으로만 의존하고, 트랜잭션은 application 이 연다

## 까닭

컨트롤러가 저장소를 바로 부르면 application 이 맡은 권한 확인과 트랜잭션을 건너뛴다.
domain 이 HTTP 요청과 응답 타입을 알면 API 모양이 바뀔 때 업무 규칙까지 함께 고쳐야 한다.
`@Transactional` 이 여러 층에 있으면 어디까지 함께 되돌아가는지 알기 어렵다.

이 규칙은 코드가 적을 때 켜 두는 편이 싸다. 나중에 켜면 그동안 쌓인 위반을 따로 고쳐야 한다.

## 지키는 방법

패키지는 `<기능>.<층>` 으로 나눈다. `controller`, `service`, `repository`, `config` 같은 다른 이름을 쓰면 실패한다. 층이 아닌 패키지는 방향을 검사할 수 없기 때문이다.

| 층 | 담는 것 | 쓸 수 있는 층 |
| --- | --- | --- |
| `presentation` | 컨트롤러, 요청과 응답 | `application`, `domain` |
| `application` | 서비스, 트랜잭션, 예약 작업 | `domain`, `infra` |
| `infra` | 저장소(`JpaRepository`), 바깥 시스템 연동과 그 설정 | `domain` |
| `domain` | 엔티티와 업무 규칙 | 없음 |

- `domain` 은 `org.springframework.web` 과 `jakarta.servlet` 도 쓰지 않는다.
- `@Transactional` 은 `application` 에만 붙인다. Spring 과 Jakarta 의 것 모두 같다.
- `infra` 가 `application` 을 불러야 할 것 같으면 `domain` 에 인터페이스를 두고 `infra` 가 구현한다.

## 예외

애플리케이션 클래스와 `shared` 는 층에 들지 않아도 된다. `shared.config`, `shared.error` 처럼 층이 아닌 곳은 방향을 보지 않는다. 다만 `@Transactional` 은 거기에도 붙이지 않는다.
테스트 코드는 검사하지 않는다.

## 검사

`ArchitectureRulesTest` 의 아래 규칙이 본다.

- `CLASSES_BELONG_TO_LAYER`: 기능의 클래스가 네 층 가운데 하나에 있는지
- `LAYER_DIRECTION`: 위 표의 방향
- `PRESENTATION_DOES_NOT_USE_REPOSITORIES`: 저장소를 `domain` 에 두었을 때도 컨트롤러가 바로 부르지 않는지
- `DOMAIN_DOES_NOT_DEPEND_ON_WEB`: `domain` 이 웹 타입을 쓰지 않는지
- `TRANSACTIONAL_ONLY_IN_APPLICATION`: `@Transactional` 의 자리
