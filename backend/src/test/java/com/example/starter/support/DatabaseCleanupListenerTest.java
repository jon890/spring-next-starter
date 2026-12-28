package com.example.starter.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;
import java.util.List;
import javax.sql.DataSource;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/** rule-9: 테스트마다 DB 를 되돌리는지 확인한다. */
@IntegrationTest
class DatabaseCleanupListenerTest {

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private DataSource dataSource;

    @RepeatedTest(2)
    @DisplayName("앞 테스트가 저장한 줄이 다음 테스트에 남지 않는다")
    void removesRowsAfterEachTest() {
        insert("남긴 줄");

        assertThat(names()).containsExactly("남긴 줄");
    }

    @Test
    @DisplayName("처음부터 있던 줄은 테스트가 고치거나 지워도 처음 값으로 돌아온다")
    void restoresRowsThatExistedBefore() throws SQLException {
        insert("고칠 줄");
        insert("지울 줄");
        List<?> before = jdbc.queryForList("SELECT * FROM auditing_probe ORDER BY id");
        DatabaseBaseline baseline = DatabaseBaseline.capture(dataSource);

        jdbc.update("UPDATE auditing_probe SET name = '바뀐 줄' WHERE name = '고칠 줄'");
        jdbc.update("DELETE FROM auditing_probe WHERE name = '지울 줄'");
        insert("더한 줄");
        baseline.restore(dataSource);

        assertThat(jdbc.queryForList("SELECT * FROM auditing_probe ORDER BY id")).isEqualTo(before);
    }

    private void insert(String name) {
        jdbc.update(
                "INSERT INTO auditing_probe (name, created_at, updated_at) VALUES (?, '2026-01-01 00:00:00', '2026-01-01 00:00:00')",
                name);
    }

    private List<String> names() {
        return jdbc.queryForList("SELECT name FROM auditing_probe", String.class);
    }
}
