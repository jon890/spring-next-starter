package com.example.starter.shared.error;

/** 모든 오류 응답의 본문이다. 화면은 {@code code} 로 구분하고 {@code message} 는 사람이 읽는다. */
public record ApiErrorResponse(String code, String message) {}
