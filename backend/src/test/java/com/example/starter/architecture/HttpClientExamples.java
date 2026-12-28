package com.example.starter.architecture;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.time.Duration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestTemplate;

/**
 * rule-17 의 예다. Good 은 따라 쓸 모양이고 Bad 는 규칙이 잡아야 하는 모양이다.
 *
 * <p>운영 코드에 아직 바깥 호출이 없어 규칙만 돌리면 아무것도 보지 않고 통과한다. ArchitectureRulesTest 가 이 예로 규칙이 실제로 잡는지 본다.
 */
final class HttpClientExamples {

    private HttpClientExamples() {}

    static final class GoodRestClient {

        /** 연결은 2초, 응답은 5초까지 기다린다. 값은 부르는 곳에 맞춰 설정으로 받는다. */
        RestClient create(String baseUrl) {
            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
            JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
            factory.setReadTimeout(Duration.ofSeconds(5));
            return RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
        }
    }

    static final class BadDefaultRestClient {

        RestClient create() {
            return RestClient.create();
        }
    }

    static final class BadRestClientBuilder {

        RestClient create() {
            return RestClient.builder().build();
        }
    }

    static final class BadReadTimeout {

        JdkClientHttpRequestFactory create() {
            return new JdkClientHttpRequestFactory(
                    HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build());
        }
    }

    static final class BadConnectTimeout {

        SimpleClientHttpRequestFactory create() {
            SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
            factory.setReadTimeout(Duration.ofSeconds(5));
            return factory;
        }
    }

    static final class BadJdkRequest {

        HttpRequest create() {
            return HttpRequest.newBuilder(URI.create("https://example.com")).build();
        }
    }

    static final class BadRestTemplate {

        RestTemplate create() {
            return new RestTemplate();
        }
    }
}
