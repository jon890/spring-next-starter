import org.gradle.api.tasks.testing.logging.TestExceptionFormat

plugins {
    id("java")
    id("checkstyle")
    alias(libs.plugins.spring.boot)
    alias(libs.plugins.spring.dependency.management)
    alias(libs.plugins.spotless)
}

group = "com.example"
version = "0.1.0-SNAPSHOT"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(25)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation(libs.bundles.spring.boot.starters)
    implementation(libs.flyway.mysql)
    runtimeOnly(libs.mysql.connector.j)
    // 관리 포트의 /actuator/prometheus 를 만든다.
    runtimeOnly(libs.micrometer.registry.prometheus)

    testImplementation(libs.bundles.spring.test)
    testImplementation(libs.archunit)
    // 응답을 contracts/openapi.yaml 과 대조한다(rule-12).
    testImplementation(libs.json.schema.validator)
    testRuntimeOnly(libs.junit.platform.launcher)
    testRuntimeOnly(libs.h2.database)
}

// 규칙은 config/checkstyle/checkstyle.xml 이 갖는다.
checkstyle {
    toolVersion = libs.versions.checkstyle.get()
}

// rule-10: 바뀐 파일만이 아니라 전체를 본다. ./gradlew spotlessApply 가 고친다.
spotless {
    java {
        target("src/*/java/**/*.java")
        eclipse(libs.versions.eclipse.jdt.get()).configFile("config/spotless/eclipse-formatter.xml")
    }
}

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    options.compilerArgs.addAll(listOf("-parameters", "-Xlint:all", "-Werror"))
}

tasks.withType<Test>().configureEach {
    // 보고서를 열지 않아도 무엇이 왜 깨졌는지 보이게 한다.
    testLogging { exceptionFormat = TestExceptionFormat.FULL }
    // 테스트가 읽는 파일이다. 알리지 않으면 계약만 고쳤을 때 지난 결과를 다시 쓴다.
    inputs.file("../contracts/openapi.yaml").withPathSensitivity(PathSensitivity.NONE)
}

tasks.test {
    useJUnitPlatform { excludeTags("mysql") }
}

// 실제 MySQL 이 있어야 하는 테스트다. MySQL 을 띄우고 접속 값을 주는 scripts/checks/check-mysql.ts 로 돌린다.
tasks.register<Test>("mysqlTest") {
    description = "실제 MySQL 에서 마이그레이션과 스키마를 검사한다"
    group = LifecycleBasePlugin.VERIFICATION_GROUP
    testClassesDirs = sourceSets.test.get().output.classesDirs
    classpath = sourceSets.test.get().runtimeClasspath
    useJUnitPlatform { includeTags("mysql") }
    // DB 는 입력으로 잡히지 않는다. 지난 결과를 다시 쓰지 않는다.
    outputs.upToDateWhen { false }
}
