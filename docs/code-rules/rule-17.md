# rule-17: 바깥을 부르는 HTTP 클라이언트는 연결과 응답의 시간 제한을 정한다

## 까닭

Java 의 HTTP 클라이언트는 대개 시간 제한 없이 기다린다. 바깥 서비스가 멈추면 요청을 처리하는 스레드가 하나씩 묶여 우리 서버도 함께 멈춘다.

운영에서 겪고 올린 규칙은 아니다. 이 템플릿에서 직접 재 보고 채택 기준의 예외로 두었다. `RestClient.builder()` 로 만든 클라이언트가 답하지 않는 서버를 부르게 했더니 10초가 지나도 포기하지 않았고, 다른 검사는 모두 통과했다(2026-12-28).

## 지키는 방법

`infra` 에서 클라이언트를 만들 때 두 제한을 함께 정한다. 값은 [rule-16](rule-16.md) 처럼 설정으로 받는다.

```java
HttpClient client = HttpClient.newBuilder().connectTimeout(settings.connectTimeout()).build();
JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
factory.setReadTimeout(settings.readTimeout());
RestClient restClient = RestClient.builder().baseUrl(settings.baseUrl()).requestFactory(factory).build();
```

바깥 호출은 트랜잭션 밖에서 한다. 까닭은 [`backend/AGENTS.md`](../../backend/AGENTS.md) 에 있다.

## 예외

없음. 테스트 코드는 검사하지 않는다.

## 검사

`ArchitectureRulesTest.HTTP_CLIENTS_HAVE_TIMEOUTS` 가 클래스마다 클라이언트를 만드는 호출과 시간 제한을 정하는 호출의 수를 견준다.
`RestClient`, `RestTemplate`, JDK `HttpClient` 와 Spring 의 JDK 용 요청 factory 둘을 본다. 다른 라이브러리의 클라이언트와, 정한 값이 알맞은지는 리뷰에서 본다.
아직 바깥 호출이 없어, `HttpClientExamples` 의 예로 규칙이 실제로 잡는지 함께 확인한다.
