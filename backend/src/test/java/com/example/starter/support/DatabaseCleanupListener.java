package com.example.starter.support;

import java.sql.SQLException;
import java.util.Map;
import java.util.WeakHashMap;
import javax.sql.DataSource;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.TestContext;
import org.springframework.test.context.support.AbstractTestExecutionListener;

/**
 * 테스트가 끝날 때마다 DB 를 컨텍스트가 뜬 직후로 되돌린다. {@link IntegrationTest} 가 등록한다.
 *
 * <p>통합 테스트는 컨텍스트와 DB 를 함께 쓴다. 되돌리지 않으면 앞 테스트가 남긴 줄 때문에 순서에 따라 결과가 달라진다. 테스트는 줄을 직접 지우지 않는다.
 */
public class DatabaseCleanupListener extends AbstractTestExecutionListener {

    private static final Map<ApplicationContext, DatabaseBaseline> BASELINES = new WeakHashMap<>();

    /** afterTestMethod 는 순서 값이 큰 리스너부터 불린다. 테스트의 트랜잭션을 끝내는 리스너(4000)보다 작아 그 뒤에 돈다. */
    @Override
    public int getOrder() {
        return 3500;
    }

    @Override
    public void beforeTestClass(TestContext testContext) throws SQLException {
        ApplicationContext context = testContext.getApplicationContext();
        if (!BASELINES.containsKey(context)) {
            BASELINES.put(context, DatabaseBaseline.capture(context.getBean(DataSource.class)));
        }
    }

    @Override
    public void afterTestMethod(TestContext testContext) throws SQLException {
        ApplicationContext context = testContext.getApplicationContext();
        BASELINES.get(context).restore(context.getBean(DataSource.class));
    }
}
