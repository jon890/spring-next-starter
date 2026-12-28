package com.example.starter.shared.error;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** 오류 응답을 확인하는 테스트 전용 API 다. */
@RestController
@RequestMapping("/test/errors")
class ErrorProbeController {

    record Body(@NotBlank String name, @Positive int count) {}

    @PostMapping("/body")
    void body(@Valid @RequestBody Body body) {}

    @GetMapping("/items/{id}")
    void item(@PathVariable long id, @RequestParam @Max(100) int size) {}

    @GetMapping("/form")
    void form(@Valid Body body) {}

    @GetMapping("/api-exception")
    void apiException() {
        throw new ApiException(ErrorCode.NOT_FOUND, "order not found");
    }

    @GetMapping("/status-exception")
    void statusException() {
        throw new ResponseStatusException(HttpStatus.CONFLICT, "already closed");
    }

    @GetMapping("/unexpected")
    void unexpected() {
        throw new IllegalStateException("db password is wrong");
    }
}
