package com.example.starter;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.starter.support.IntegrationTest;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * rule-8: 빈 MySQL 에서 운영과 같은 순서로 기동한 뒤 스키마를 본다.
 *
 * <p>{@code node scripts/checks/check-mysql.ts} 가 일회용 MySQL 을 띄우고 접속 값을 환경 변수로 준다. 컨텍스트가 뜨면 Flyway 가 마이그레이션을
 * 모두 적용했고 Hibernate 가 엔티티와 스키마를 대조한 것이다({@code ddl-auto: validate}).
 */
@Tag("mysql")
@IntegrationTest
class MysqlSchemaTest {

    private static final String COLLATION = "utf8mb4_0900_ai_ci";

    /** 대소문자를 구분하려고 칸에 일부러 적는 값이다. 서버 기본값과 다르니 적지 않고 이 값이 되는 일은 없다. */
    private static final String CASE_SENSITIVE = "utf8mb4_bin";

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private Flyway flyway;

    @BeforeEach
    void setUp() {
        ConnectionCallback<String> product = connection -> connection.getMetaData().getDatabaseProductName();
        assertThat(jdbc.execute(product))
                .as("이 테스트는 node scripts/checks/check-mysql.ts 로 돌린다")
                .isEqualTo("MySQL");
    }

    @Test
    @DisplayName("빈 MySQL 에 마이그레이션이 모두 적용되고 엔티티와 스키마가 맞는다")
    void appliesEveryMigration() {
        assertThat(flyway.info().applied()).isNotEmpty();
        assertThat(flyway.info().pending()).isEmpty();
    }

    @Test
    @DisplayName("모든 테이블과 문자열 칸의 정렬 규칙이 같다. 칸에 일부러 적은 utf8mb4_bin 만 다르다")
    void keepsSingleCollation() {
        assertThat(jdbc.queryForObject("SELECT @@collation_server", String.class))
                .as("서버 기본값이 규칙과 같으면 정렬 규칙을 적지 않은 테이블을 찾지 못한다")
                .isNotEqualTo(COLLATION);

        List<String> others = jdbc.queryForList(
                """
                SELECT CONCAT(table_name, ' 테이블: ', table_collation) FROM information_schema.tables
                WHERE table_schema = DATABASE() AND table_name <> 'flyway_schema_history' AND table_collation <> ?
                UNION ALL
                SELECT CONCAT(table_name, '.', column_name, ' 칸: ', collation_name) FROM information_schema.columns
                WHERE table_schema = DATABASE() AND table_name <> 'flyway_schema_history'
                AND collation_name NOT IN (?, ?)
                """,
                String.class,
                COLLATION,
                COLLATION,
                CASE_SENSITIVE);
        assertThat(others)
                .as("CREATE TABLE 끝에 DEFAULT CHARSET = utf8mb4 COLLATE = %s 를 적는다(rule-8)", COLLATION)
                .isEmpty();
    }
}
