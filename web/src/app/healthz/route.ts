// 컨테이너의 상태 확인이 부른다. backend 가 꺼져 있어도 web 은 살아 있는 것이라 backend 를 부르지 않는다.
export function GET() {
  return new Response("ok");
}
