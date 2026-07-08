/**
 * /api/generate 로 매핑되는 Cloudflare Pages Function.
 * _middleware.js를 통과한 요청만 여기 도달한다(사이트 전체 인증이 이미 끝난 상태).
 * 자유서술(피사체/동작/배경/감정 우회 표현/디렉팅 분석)만 Gemini에 위임하고,
 * 결정론적 규칙(Negative 조립, 배치순서, 기본값 등)은 여기서 절대 처리하지 않는다
 * — 그건 브라우저의 rule-engine.js가 담당한다.
 *
 * 필요 환경변수: GEMINI_API_KEY (Cloudflare Pages > Settings > Environment variables)
 */

const GEMINI_MODEL = 'gemini-2.5-flash-lite';

export async function onRequestPost(context) {
  const { request, env } = context;

  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'GEMINI_API_KEY가 설정되지 않았습니다.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let input;
  try {
    input = await request.json();
  } catch (e) {
    return new Response(JSON.stringify({ error: '잘못된 요청 본문입니다.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const {
    mode, category, subjectDesc, actionDesc, background,
    lighting, moodStyle, physicsHint, needsEmotionWorkaround,
    dressExceptionNote, uiConflictNote,
  } = input;

  const systemInstruction = `너는 영문 비디오/이미지 프롬프트 번역 보조자다. 아래 한국어 필드들을 KlingAI 프롬프트에 바로 삽입 가능한 자연스러운 영문 구문으로 변환하라.
규칙:
- 안전/노출/딥러닝 방어 관련 키워드는 절대 만들지 마라 (그건 별도 시스템이 처리한다).
- 각 필드는 짧고 자연스러운 영문 구(phrase)로만 반환한다. 문장 전체를 새로 창작하지 말고 입력 의미를 충실히 옮겨라.
- physicsHint가 있으면 actionPhrase 안에 자연스럽게 1~2개만 녹여 넣는다 (나열 금지).
- needsEmotionWorkaround가 true면, actionDesc에 담긴 감정을 "표정/시선/자세로만 표현하고 입은 항상 다문 상태"인 영문 구문으로 변환하라 (예: expressed through ... , mouth remaining closed 형태).
- directingAnalysis는 한국어로, 1~2문장, 이번 요청에서 무엇을 보정/우회했는지 설명한다. dressExceptionNote나 uiConflictNote가 있으면 그 내용을 반드시 포함한다.
- 반드시 아래 JSON 형식으로만 응답하고, 다른 텍스트는 절대 포함하지 마라.

{
  "subjectPhrase_en": "...",
  "actionPhrase_en": "...",
  "backgroundPhrase_en": "...",
  "lightingPhrase_en": "...",
  "moodStylePhrase_en": "...",
  "directingAnalysis_ko": "..."
}`;

  const userContent = JSON.stringify({
    mode, category, subjectDesc, actionDesc, background,
    lighting, moodStyle, physicsHint, needsEmotionWorkaround,
    dressExceptionNote, uiConflictNote,
  });

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;

  try {
    const res = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: userContent }] }],
        systemInstruction: { parts: [{ text: systemInstruction }] },
        generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return new Response(JSON.stringify({ error: 'Gemini API 오류', detail: errText }), {
        status: res.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return new Response(JSON.stringify({ error: 'Gemini 응답 파싱 실패', raw: data }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      return new Response(JSON.stringify({ error: 'JSON 파싱 실패', raw: text }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: '서버 오류', detail: String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
