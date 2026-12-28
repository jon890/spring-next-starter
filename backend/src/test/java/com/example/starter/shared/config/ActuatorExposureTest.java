package com.example.starter.shared.config;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.starter.support.IntegrationTest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

/** 앱 포트에서 보이는 actuator 를 확인한다. 관리 포트는 scripts/checks/check-images.ts 가 실제로 띄워 본다. */
@IntegrationTest
class ActuatorExposureTest {

    @Autowired
    private MockMvc mockMvc;

    @ParameterizedTest
    @ValueSource(strings = {"/livez", "/readyz"})
    @DisplayName("앱 포트는 살아 있는지와 요청을 받을 수 있는지를 답한다")
    void answersProbes(String path) throws Exception {
        mockMvc.perform(get(path)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/actuator", "/actuator/prometheus", "/actuator/health"})
    @DisplayName("앱 포트는 지표를 비롯한 actuator 를 내지 않는다")
    void hidesActuator(String path) throws Exception {
        mockMvc.perform(get(path)).andExpect(status().isNotFound());
    }
}
