package com.example.starter.support;

import java.sql.Blob;
import java.sql.Clob;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import javax.sql.DataSource;

/**
 * 어느 순간 모든 테이블에 있던 줄이다. {@link #restore} 가 그 뒤에 달라진 테이블을 되돌린다.
 *
 * <p>테이블을 모두 비우지 않는 까닭은 마이그레이션이 넣은 줄을 남기려는 것이다. 자동 번호는 되돌리지 않으므로 테스트는 id 의 값을 기대하지 않는다.
 */
final class DatabaseBaseline {

    /** columns 는 따옴표로 감싼 칸 이름이다. DB 가 계산하는 칸은 다시 넣을 수 없어 뺀다. */
    private record Table(String name, List<String> columns) {}

    private final Map<Table, List<List<Object>>> rowsByTable;

    private DatabaseBaseline(Map<Table, List<List<Object>>> rowsByTable) {
        this.rowsByTable = rowsByTable;
    }

    static DatabaseBaseline capture(DataSource dataSource) throws SQLException {
        try (Connection connection = dataSource.getConnection()) {
            Map<Table, List<List<Object>>> rowsByTable = new LinkedHashMap<>();
            for (Table table : tables(connection)) {
                rowsByTable.put(table, read(connection, table));
            }
            return new DatabaseBaseline(rowsByTable);
        }
    }

    /** 외래 키의 순서를 따지지 않으려고 되돌리는 동안 외래 키 검사를 끈다. */
    void restore(DataSource dataSource) throws SQLException {
        try (Connection connection = dataSource.getConnection()) {
            checkForeignKeys(connection, false);
            try {
                for (Map.Entry<Table, List<List<Object>>> entry : rowsByTable.entrySet()) {
                    if (!read(connection, entry.getKey()).equals(entry.getValue())) {
                        execute(connection, "DELETE FROM " + entry.getKey().name());
                        insert(connection, entry.getKey(), entry.getValue());
                    }
                }
            } finally {
                checkForeignKeys(connection, true);
            }
        }
    }

    private static List<Table> tables(Connection connection) throws SQLException {
        String quote = connection.getMetaData().getIdentifierQuoteString();
        List<Table> tables = new ArrayList<>();
        for (String name : names(connection.getMetaData()
                .getTables(connection.getCatalog(), connection.getSchema(), "%", new String[] {"TABLE", "BASE TABLE"}),
                "TABLE_NAME")) {
            List<String> columns = new ArrayList<>();
            try (ResultSet found = connection.getMetaData().getColumns(connection.getCatalog(), connection.getSchema(),
                    name, "%")) {
                while (found.next()) {
                    if (!"YES".equals(found.getString("IS_GENERATEDCOLUMN"))) {
                        columns.add(quote + found.getString("COLUMN_NAME") + quote);
                    }
                }
            }
            tables.add(new Table(quote + name + quote, columns));
        }
        return tables;
    }

    private static List<String> names(ResultSet result, String column) throws SQLException {
        try (result) {
            List<String> names = new ArrayList<>();
            while (result.next()) {
                names.add(result.getString(column));
            }
            return names;
        }
    }

    private static List<List<Object>> read(Connection connection, Table table) throws SQLException {
        String sql = "SELECT " + String.join(", ", table.columns()) + " FROM " + table.name();
        try (Statement statement = connection.createStatement(); ResultSet result = statement.executeQuery(sql)) {
            List<List<Object>> rows = new ArrayList<>();
            while (result.next()) {
                List<Object> row = new ArrayList<>();
                for (int index = 1; index <= table.columns().size(); index++) {
                    row.add(value(result, index));
                }
                rows.add(row);
            }
            return rows;
        }
    }

    /** LOB 는 연결을 닫으면 읽을 수 없어 내용으로 바꾼다. */
    private static Object value(ResultSet result, int index) throws SQLException {
        Object value = result.getObject(index);
        return switch (value) {
            case Clob _ -> result.getString(index);
            case Blob _ -> result.getBytes(index);
            case null, default -> value;
        };
    }

    private static void insert(Connection connection, Table table, List<List<Object>> rows) throws SQLException {
        if (rows.isEmpty()) {
            return;
        }
        String marks = String.join(", ", Collections.nCopies(table.columns().size(), "?"));
        String sql = "INSERT INTO " + table.name() + " (" + String.join(", ", table.columns()) + ") VALUES (" + marks
                + ")";
        try (PreparedStatement statement = connection.prepareStatement(sql)) {
            for (List<Object> row : rows) {
                for (int index = 0; index < row.size(); index++) {
                    statement.setObject(index + 1, row.get(index));
                }
                statement.addBatch();
            }
            statement.executeBatch();
        }
    }

    private static void checkForeignKeys(Connection connection, boolean on) throws SQLException {
        String product = connection.getMetaData().getDatabaseProductName();
        execute(connection, switch (product) {
            case "H2" -> "SET REFERENTIAL_INTEGRITY " + (on ? "TRUE" : "FALSE");
            case "MySQL" -> "SET FOREIGN_KEY_CHECKS = " + (on ? 1 : 0);
            default -> throw new IllegalStateException("외래 키 검사를 끄는 법을 모르는 DB 다: " + product);
        });
    }

    private static void execute(Connection connection, String sql) throws SQLException {
        try (Statement statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }
}
