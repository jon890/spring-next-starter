# rule-15: 이미지는 관리자 권한 없이 돌고, 상태를 알리고, 종료 신호에 스스로 끝난다

## 까닭

앱에 구멍이 있어도 컨테이너의 관리자 권한까지 넘어가지 않게 한다.
셸을 거쳐 앱을 띄우면 종료 신호가 앱에 가지 않아, 처리하던 요청이 끊긴 채 강제로 끝난다.
지표에는 경로와 내부 상태가 드러나 앱과 같은 포트로 내지 않는다.

## 지키는 방법

- `backend/Dockerfile`, `web/Dockerfile` 이 `USER`, `HEALTHCHECK`, 셸을 거치지 않는 `ENTRYPOINT` 나 `CMD` 를 둔다.
- 기본 이미지의 버전은 `.tool-versions` 와 같게 둔다([rule-11](rule-11.md)).
- backend 는 앱 포트 8080 에 `/livez`, `/readyz` 만, 관리 포트 8081 에 `/actuator/health` 와 `/actuator/prometheus` 를 낸다. 관리 포트는 인증이 없으니 바깥에 열지 않는다.
- web 은 `/healthz` 로 상태를 알린다. backend 를 부르지 않는다. backend 가 꺼졌다고 web 까지 다시 띄우지 않게 하려는 것이다.
- 정상 종료 설정은 따로 적지 않는다. Spring Boot 는 `server.shutdown` 의 기본값이 `graceful` 이고, 처리하던 요청을 30초까지 기다린다. `docker stop` 은 기본으로 10초만 기다리므로 배포 도구의 대기 시간을 30초보다 길게 둔다.

## 예외

없음. 이미지를 게시하고 배포하는 일은 이 템플릿이 정하지 않는다.

## 검사

```bash
# cwd: 저장소 루트. Docker 가 있어야 한다
node scripts/checks/check-images.ts
```

두 이미지를 만들어 MySQL 과 함께 띄우고, 상태 확인, 사용자, 지표의 포트, 로그의 모양, 종료를 본다. CI 의 `images` job 도 같은 명령을 돌린다.
앱 포트에 actuator 가 없는지는 `ActuatorExposureTest` 도 본다.
