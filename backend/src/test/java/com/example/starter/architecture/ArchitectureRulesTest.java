package com.example.starter.architecture;

import static com.tngtech.archunit.base.DescribedPredicate.describe;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.methods;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noMethods;
import static com.tngtech.archunit.library.Architectures.layeredArchitecture;
import static org.assertj.core.api.Assertions.assertThat;

import com.example.starter.StarterApplication;
import com.example.starter.support.IntegrationTest;
import com.tngtech.archunit.core.domain.AccessTarget;
import com.tngtech.archunit.core.domain.AccessTarget.CodeUnitAccessTarget;
import com.tngtech.archunit.core.domain.JavaAnnotation;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.domain.properties.HasAnnotations;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.CompositeArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import java.lang.annotation.Annotation;
import java.time.Clock;
import java.util.Calendar;
import java.util.Date;
import java.util.GregorianCalendar;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import org.junit.jupiter.params.ParameterizedTest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.data.repository.Repository;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.BootstrapWith;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.ContextHierarchy;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestExecutionListeners;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.TestPropertySources;
import org.springframework.test.context.bean.override.BeanOverride;
import org.springframework.test.context.bean.override.mockito.MockitoBeans;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBeans;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;

/**
 * 코드 규칙 중 ArchUnit 으로 검사하는 것이다.
 *
 * <p>규칙의 까닭과 예외는 docs/code-rules/INDEX.md 에서 번호로 찾는다. 규칙을 고치면 일부러 위반을 만들어 잡히는지 본다.
 */
class ArchitectureRulesTest {

    /** 글자로 적지 않는다. 패키지 이름을 바꾸면 함께 바뀐다. */
    private static final String BASE_PACKAGE = StarterApplication.class.getPackageName();

    private static final JavaClasses PRODUCTION = new ClassFileImporter()
            .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
            .importPackages(BASE_PACKAGE);

    private static final JavaClasses TESTS = new ClassFileImporter()
            .withImportOption(ImportOption.Predefined.ONLY_INCLUDE_TESTS)
            .importPackages(BASE_PACKAGE);

    /** rule-1. java.time 의 now 는 Clock 을 넘긴 것만 허용한다. 호출과 메서드 참조(Instant::now)를 모두 본다. */
    static final ArchRule NO_DIRECT_NOW = noClasses()
            .should()
            .accessTargetWhere(describe("현재 시각을 직접 구한다", access -> readsCurrentTime(access.getTarget())))
            .because("현재 시각은 주입된 Clock 으로 구한다(rule-1)");

    /** rule-1. 시계 빈을 만드는 shared.config 만 시스템 시계를 만든다. */
    static final ArchRule SYSTEM_CLOCK_ONLY_IN_CONFIG = noClasses()
            .that()
            .resideOutsideOfPackage(BASE_PACKAGE + ".shared.config")
            .should()
            .accessTargetWhere(describe("시스템 시계를 만든다", access -> createsSystemClock(access.getTarget())))
            .because("시스템 시계는 ClockConfig 만 만든다(rule-1)");

    private static boolean readsCurrentTime(AccessTarget target) {
        JavaClass owner = target.getOwner();
        return switch (target.getName()) {
            case "now" -> owner.getPackageName().startsWith("java.time") && !takes(target, Clock.class);
            case "currentTimeMillis" -> owner.isEquivalentTo(System.class);
            case "getInstance" -> owner.isAssignableTo(Calendar.class);
            case "<init>" -> (owner.isEquivalentTo(Date.class) || owner.isEquivalentTo(GregorianCalendar.class))
                    && target instanceof CodeUnitAccessTarget constructor
                    && constructor.getRawParameterTypes().isEmpty();
            default -> false;
        };
    }

    /** systemUTC, system(zone), tickSeconds(zone) 등이다. 다른 시계를 받아 만드는 tick, offset 은 허용한다. */
    private static boolean createsSystemClock(AccessTarget target) {
        return target.getOwner().isEquivalentTo(Clock.class)
                && (target.getName().startsWith("system") || target.getName().startsWith("tick"))
                && !takes(target, Clock.class);
    }

    private static boolean takes(AccessTarget target, Class<?> type) {
        return target instanceof CodeUnitAccessTarget method
                && method.getRawParameterTypes().stream().anyMatch(parameter -> parameter.isEquivalentTo(type));
    }

    /** rule-3. */
    static final ArchRule TEST_METHODS_HAVE_DISPLAY_NAME = methods()
            .that()
            .areAnnotatedWith(Test.class)
            .or()
            .areAnnotatedWith(ParameterizedTest.class)
            .or()
            .areAnnotatedWith(RepeatedTest.class)
            .or()
            .areAnnotatedWith(TestFactory.class)
            .should()
            .beAnnotatedWith(DisplayName.class)
            .because("테스트 문장은 DisplayName 으로 쓴다(rule-3)");

    /** rule-4. 층에 들지 않는 클래스는 아래 규칙들이 보지 못하므로 먼저 막는다. 애플리케이션 클래스와 shared 만 예외다. */
    static final ArchRule CLASSES_BELONG_TO_LAYER = classes()
            .should()
            .resideInAnyPackage(BASE_PACKAGE, BASE_PACKAGE + ".shared..", "..presentation..", "..application..",
                    "..domain..", "..infra..")
            .because("기능의 클래스는 presentation, application, domain, infra 가운데 하나에 둔다(rule-4)");

    /** rule-4. shared 의 설정과 오류 타입처럼 층에 들지 않는 패키지는 보지 않는다. 아직 클래스가 없는 층은 건너뛴다. */
    static final ArchRule LAYER_DIRECTION = layeredArchitecture()
            .consideringOnlyDependenciesInLayers()
            .withOptionalLayers(true)
            .layer("presentation")
            .definedBy("..presentation..")
            .layer("application")
            .definedBy("..application..")
            .layer("domain")
            .definedBy("..domain..")
            .layer("infra")
            .definedBy("..infra..")
            .whereLayer("presentation")
            .mayNotBeAccessedByAnyLayer()
            .whereLayer("application")
            .mayOnlyBeAccessedByLayers("presentation")
            .whereLayer("infra")
            .mayOnlyBeAccessedByLayers("application")
            .because("층은 presentation, application, infra, domain 방향으로만 의존한다(rule-4)");

    /** rule-4. 저장소를 domain 에 두어도 컨트롤러가 바로 부르지 못하게 한다. */
    static final ArchRule PRESENTATION_DOES_NOT_USE_REPOSITORIES = noClasses()
            .that()
            .resideInAPackage("..presentation..")
            .should()
            .dependOnClassesThat()
            .areAssignableTo(Repository.class)
            .because("컨트롤러는 application 을 거쳐 저장소를 쓴다(rule-4)")
            // 예시 API 를 지워 컨트롤러가 하나도 없어도 통과한다.
            .allowEmptyShould(true);

    /** rule-4. Spring 과 Jakarta 의 Transactional 을 모두 본다. */
    static final ArchRule TRANSACTIONAL_ONLY_IN_APPLICATION = CompositeArchRule.of(noClasses()
            .that()
            .resideOutsideOfPackage("..application..")
            .should()
            .beMetaAnnotatedWith(Transactional.class)
            .orShould()
            .beMetaAnnotatedWith(jakarta.transaction.Transactional.class))
            .and(noMethods()
                    .that()
                    .areDeclaredInClassesThat()
                    .resideOutsideOfPackage("..application..")
                    .should()
                    .beMetaAnnotatedWith(Transactional.class)
                    .orShould()
                    .beMetaAnnotatedWith(jakarta.transaction.Transactional.class))
            .because("트랜잭션은 application 이 연다(rule-4)");

    /** rule-4. */
    static final ArchRule DOMAIN_DOES_NOT_DEPEND_ON_WEB = noClasses()
            .that()
            .resideInAPackage("..domain..")
            .should()
            .dependOnClassesThat()
            .resideInAnyPackage("org.springframework.web..", "jakarta.servlet..")
            .because("domain 은 웹 계층을 모른다(rule-4)");

    /** rule-9. 붙이면 다른 설정의 컨텍스트가 하나 더 뜬다. 이 애너테이션을 품은 것(@WebMvcTest, @MockitoBean 등)도 함께 잡는다. */
    private static final List<Class<? extends Annotation>> CONTEXT_SPLITTING = List.of(
            ActiveProfiles.class,
            BeanOverride.class,
            BootstrapWith.class,
            ContextConfiguration.class,
            ContextHierarchy.class,
            DirtiesContext.class,
            DynamicPropertySource.class,
            Import.class,
            MockitoBeans.class,
            MockitoSpyBeans.class,
            TestExecutionListeners.class,
            TestPropertySource.class,
            TestPropertySources.class);

    /** rule-9. */
    static final ArchRule TESTS_SHARE_ONE_CONTEXT = classes()
            .that()
            .doNotBelongToAnyOf(IntegrationTest.class)
            .should(shareOneContext())
            .because("통합 테스트는 IntegrationTest 하나만 붙여 Spring 컨텍스트를 함께 쓴다(rule-9)");

    private static ArchCondition<JavaClass> shareOneContext() {
        return new ArchCondition<>("Spring 컨텍스트를 나누는 선언을 두지 않는다") {
            @Override
            public void check(JavaClass type, ConditionEvents events) {
                if (type.isMetaAnnotatedWith(Configuration.class)) {
                    // 따로 둔 설정 클래스는 IntegrationTest 가 넣을 때만 쓰인다. 테스트 안의 설정 클래스는 그 테스트의 컨텍스트만 바꾼다.
                    if (type.isNestedClass()) {
                        events.add(SimpleConditionEvent.violated(type, type.getName() + ": 테스트 안에 설정 클래스를 뒀다"));
                    }
                    return;
                }
                Stream.<HasAnnotations<?>>concat(Stream.of(type), type.getMembers().stream())
                        .flatMap(target -> target.getAnnotations().stream())
                        .map(JavaAnnotation::getRawType)
                        .filter(annotation -> !annotation.isEquivalentTo(IntegrationTest.class))
                        .filter(annotation -> CONTEXT_SPLITTING.stream()
                                .anyMatch(kind -> annotation.isEquivalentTo(kind)
                                        || annotation.isMetaAnnotatedWith(kind)))
                        .forEach(annotation -> events.add(
                                SimpleConditionEvent.violated(type,
                                        type.getName() + ": @" + annotation.getSimpleName())));
            }
        };
    }

    /** rule-16. record 는 칸에 기본값을 적을 수 없다. 아직 대상이 없어 비어 있어도 통과한다. 실제로 잡는지는 SettingsExamples 로 본다. */
    static final ArchRule SETTINGS_ARE_VALIDATED_RECORDS = classes()
            .that()
            .areAnnotatedWith(ConfigurationProperties.class)
            .should()
            .beRecords()
            .andShould()
            .beAnnotatedWith(Validated.class)
            .allowEmptyShould(true)
            .because("틀린 설정은 기동할 때 드러나야 한다(rule-16)");

    /** rule-16. 기본값이 yml 에도 있으면 어느 값이 쓰이는지 두 곳을 견줘야 한다. */
    static final ArchRule DEFAULTS_ONLY_IN_YML = classes()
            .should(haveNoDefaultInCode())
            .because("설정의 기본값은 application.yml 에만 둔다(rule-16)");

    private static final Pattern PLACEHOLDER_WITH_DEFAULT = Pattern.compile("\\$\\{[^}]*:");

    private static ArchCondition<JavaClass> haveNoDefaultInCode() {
        return new ArchCondition<>("코드에 설정의 기본값을 두지 않는다") {
            @Override
            public void check(JavaClass type, ConditionEvents events) {
                Stream<HasAnnotations<?>> parameters = type.getCodeUnits()
                        .stream()
                        .flatMap(unit -> unit.getParameters().stream());
                Stream.concat(type.getMembers().stream(), parameters)
                        .flatMap(target -> target.getAnnotations().stream())
                        .filter(annotation -> annotation.getRawType().isEquivalentTo(DefaultValue.class)
                                || annotation.getRawType().isEquivalentTo(Value.class)
                                        && PLACEHOLDER_WITH_DEFAULT
                                                .matcher(annotation.get("value").orElse("").toString())
                                                .find())
                        .forEach(annotation -> events.add(SimpleConditionEvent.violated(type,
                                type.getName() + ": " + annotation.getDescription())));
            }
        };
    }

    /** rule-17. */
    static final ArchRule HTTP_CLIENTS_HAVE_TIMEOUTS = classes()
            .should(new HttpClientTimeouts())
            .because("바깥이 멈춰도 우리 서버가 함께 멈추지 않아야 한다(rule-17)");

    @Test
    @DisplayName("rule-1: 운영 코드는 현재 시각을 직접 구하지 않는다")
    void noDirectNow() {
        NO_DIRECT_NOW.check(PRODUCTION);
        SYSTEM_CLOCK_ONLY_IN_CONFIG.check(PRODUCTION);
    }

    @Test
    @DisplayName("rule-3: 테스트 메서드에 DisplayName 이 있다")
    void testMethodsHaveDisplayName() {
        TEST_METHODS_HAVE_DISPLAY_NAME.check(TESTS);
    }

    @Test
    @DisplayName("rule-4: 기능의 클래스는 정한 네 층 가운데 하나에 있다")
    void classesBelongToLayer() {
        CLASSES_BELONG_TO_LAYER.check(PRODUCTION);
    }

    @Test
    @DisplayName("rule-4: domain 은 웹 계층에 의존하지 않는다")
    void domainDoesNotDependOnWeb() {
        DOMAIN_DOES_NOT_DEPEND_ON_WEB.check(PRODUCTION);
    }

    @Test
    @DisplayName("rule-4: 층은 정한 방향으로만 의존하고 컨트롤러는 저장소를 바로 부르지 않는다")
    void layersFollowDirection() {
        LAYER_DIRECTION.check(PRODUCTION);
        PRESENTATION_DOES_NOT_USE_REPOSITORIES.check(PRODUCTION);
    }

    @Test
    @DisplayName("rule-4: 트랜잭션은 application 에서만 연다")
    void transactionalOnlyInApplication() {
        TRANSACTIONAL_ONLY_IN_APPLICATION.check(PRODUCTION);
    }

    @Test
    @DisplayName("rule-9: 테스트는 Spring 컨텍스트를 나누는 선언을 두지 않는다")
    void testsShareOneContext() {
        TESTS_SHARE_ONE_CONTEXT.check(TESTS);
    }

    @Test
    @DisplayName("rule-16: 설정은 검증하는 record 로 받고 코드에 기본값을 두지 않는다. 어긴 예는 모두 잡는다")
    void settingsAreValidatedWithoutDefaults() {
        ArchRule settings = CompositeArchRule.of(SETTINGS_ARE_VALIDATED_RECORDS).and(DEFAULTS_ONLY_IN_YML);
        settings.check(PRODUCTION);
        assertCatchesOnlyBadExamples(settings, SettingsExamples.class);
    }

    @Test
    @DisplayName("rule-17: HTTP 클라이언트에 연결과 응답의 시간 제한이 있다. 없는 예는 모두 잡는다")
    void httpClientsHaveTimeouts() {
        HTTP_CLIENTS_HAVE_TIMEOUTS.check(PRODUCTION);
        assertCatchesOnlyBadExamples(HTTP_CLIENTS_HAVE_TIMEOUTS, HttpClientExamples.class);
    }

    private static void assertCatchesOnlyBadExamples(ArchRule rule, Class<?> examples) {
        for (Class<?> example : examples.getDeclaredClasses()) {
            assertThat(rule.evaluate(new ClassFileImporter().importClasses(example)).hasViolation())
                    .as(example.getSimpleName())
                    .isEqualTo(example.getSimpleName().startsWith("Bad"));
        }
    }
}
