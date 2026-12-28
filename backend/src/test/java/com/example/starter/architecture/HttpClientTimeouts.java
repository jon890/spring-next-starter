package com.example.starter.architecture;

import com.tngtech.archunit.core.domain.AccessTarget.CodeUnitCallTarget;
import com.tngtech.archunit.core.domain.JavaCall;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.util.function.Predicate;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestTemplate;

/**
 * rule-17: 바깥을 부르는 HTTP 클라이언트를 만드는 클래스가 연결과 응답의 시간 제한도 정하는지 본다.
 *
 * <p>한 클래스에서 만드는 호출보다 시간 제한을 정하는 호출이 적으면 위반이다. 어느 제한이 어느 클라이언트의 것인지까지는 따라가지 않는다.
 */
final class HttpClientTimeouts extends ArchCondition<JavaClass> {

    private static final String CONSTRUCTOR = "<init>";

    HttpClientTimeouts() {
        super("HTTP 클라이언트를 만들 때 연결과 응답의 시간 제한을 정한다");
    }

    @Override
    public void check(JavaClass type, ConditionEvents events) {
        forbid(type, events, "RestClient.create()", call(RestClient.class, "create"));
        forbid(type, events, "HttpClient.newHttpClient()", call(HttpClient.class, "newHttpClient"));
        forbid(type, events, "new RestTemplate()", emptyConstructor(RestTemplate.class));
        forbid(type, events, "new JdkClientHttpRequestFactory()", emptyConstructor(JdkClientHttpRequestFactory.class));

        require(type, events, "RestClient.builder() 마다 requestFactory()", call(RestClient.class, "builder"),
                call(RestClient.Builder.class, "requestFactory"));
        require(type, events, "HttpClient.newBuilder() 마다 connectTimeout()", call(HttpClient.class, "newBuilder"),
                call(HttpClient.Builder.class, "connectTimeout"));
        require(type, events, "HttpRequest.newBuilder() 마다 timeout()", call(HttpRequest.class, "newBuilder"),
                call(HttpRequest.Builder.class, "timeout"));
        require(type, events, "JdkClientHttpRequestFactory 마다 setReadTimeout()",
                call(JdkClientHttpRequestFactory.class, CONSTRUCTOR),
                call(JdkClientHttpRequestFactory.class, "setReadTimeout"));
        for (String setter : new String[] {"setConnectTimeout", "setReadTimeout"}) {
            require(type, events, "SimpleClientHttpRequestFactory 마다 " + setter + "()",
                    call(SimpleClientHttpRequestFactory.class, CONSTRUCTOR),
                    call(SimpleClientHttpRequestFactory.class, setter));
        }
    }

    private static Predicate<CodeUnitCallTarget> call(Class<?> owner, String name) {
        return target -> target.getOwner().isEquivalentTo(owner) && target.getName().equals(name);
    }

    private static Predicate<CodeUnitCallTarget> emptyConstructor(Class<?> owner) {
        return call(owner, CONSTRUCTOR).and(target -> target.getRawParameterTypes().isEmpty());
    }

    private static long count(JavaClass type, Predicate<CodeUnitCallTarget> wanted) {
        return type.getCodeUnitCallsFromSelf().stream().map(JavaCall::getTarget).filter(wanted).count();
    }

    private static void forbid(JavaClass type, ConditionEvents events, String name,
            Predicate<CodeUnitCallTarget> call) {
        if (count(type, call) > 0) {
            violate(type, events, name + " 는 시간 제한을 정할 수 없다");
        }
    }

    private static void require(JavaClass type, ConditionEvents events, String message,
            Predicate<CodeUnitCallTarget> made, Predicate<CodeUnitCallTarget> limited) {
        if (count(type, limited) < count(type, made)) {
            violate(type, events, message + " 이 필요하다");
        }
    }

    private static void violate(JavaClass type, ConditionEvents events, String message) {
        events.add(SimpleConditionEvent.violated(type, type.getName() + ": " + message));
    }
}
