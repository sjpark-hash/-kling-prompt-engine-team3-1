/**
 * 사이트 전체(정적 파일 + /api/* 함수 포함)를 막는 진짜 문지기.
 * Netlify에서 만들었던 auth.js가 안 먹혔던 이유는 그게 "특정 URL을 호출해야만
 * 실행되는 함수"였기 때문. 이 파일은 functions/ 최상위에 있는 _middleware.js라서
 * 이 사이트로 들어오는 모든 요청(정적 index.html 포함)보다 먼저 실행된다.
 *
 * 필요 환경변수 (Cloudflare Pages 대시보드 > Settings > Environment variables):
 *   BASIC_USER, BASIC_PASS
 */

function isValid(authHeader, user, pass) {
  if (!authHeader) return false;
  const [scheme, encoded] = authHeader.split(' ');
  if (scheme !== 'Basic' || !encoded) return false;
  let decoded;
  try {
    decoded = atob(encoded);
  } catch (e) {
    return false;
  }
  const sepIndex = decoded.indexOf(':');
  if (sepIndex === -1) return false;
  const username = decoded.slice(0, sepIndex);
  const password = decoded.slice(sepIndex + 1);
  return username === user && password === pass;
}

export async function onRequest(context) {
  const { request, env, next } = context;

  const expectedUser = env.BASIC_USER;
  const expectedPass = env.BASIC_PASS;

  // 환경변수 미설정 시 "열어둔 채 방치"하지 않고 명확히 알림 (fail-closed)
  if (!expectedUser || !expectedPass) {
    return new Response(
      '이 사이트는 아직 접근 제한이 설정되지 않았습니다. Cloudflare Pages > Settings > Environment variables 에서 BASIC_USER, BASIC_PASS를 설정해주세요.',
      { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
    );
  }

  const authHeader = request.headers.get('Authorization');

  if (!isValid(authHeader, expectedUser, expectedPass)) {
    return new Response('인증이 필요합니다.', {
      status: 401,
      headers: {
        'WWW-Authenticate': 'Basic realm="Kling Prompt Engine - Team3 Only"',
        'Cache-Control': 'no-store',
      },
    });
  }

  return next();
}
