# 이렇게 만든 까닭과 검사는 scripts/checks/check-images.ts 가 갖는다. JDK 버전은 .tool-versions 와 같게 둔다. 검사가 맞춰 본다.
FROM eclipse-temurin:25.0.5.1_2-jdk-alpine AS builder
WORKDIR /app

# 라이브러리를 먼저 받아, 소스만 바뀌면 이 단계를 다시 쓴다.
COPY gradlew settings.gradle.kts build.gradle.kts gradle.properties ./
COPY gradle ./gradle
RUN ./gradlew dependencies --configuration runtimeClasspath --no-daemon --quiet > /dev/null

COPY src ./src
RUN ./gradlew bootJar --no-daemon

FROM eclipse-temurin:25.0.5.1_2-jre-alpine
WORKDIR /app

# 기본 이미지가 만들어진 뒤에 나온 보안 수정을 받는다.
RUN apk upgrade --no-cache && adduser -S -D -H -u 10001 app
COPY --from=builder /app/build/libs/*.jar app.jar
USER 10001

ENV SPRING_PROFILES_ACTIVE=prod
# 8080 은 앱, 8081 은 지표와 상태를 내는 관리 포트다. 8081 은 바깥에 열지 않는다.
EXPOSE 8080 8081

HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/readyz"]

# 셸을 거치지 않아 종료 신호가 JVM 에 바로 간다. 옵션을 더하려면 환경 변수 JAVA_TOOL_OPTIONS 를 준다.
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=70", "-jar", "app.jar"]
