/**
 * KlingAI 프롬프트 엔진 Ver 3.2 — 결정론적 규칙 엔진
 * 문서의 C1~C7(Core Rules), D1~D9(Conditional Rules), Stage 2~4를
 * 코드로 구현한다. 자유서술 번역(피사체 묘사/동작/배경)만 LLM에 위임하고
 * 나머지는 전부 여기서 100% 재현 가능한 로직으로 처리한다.
 */

const RuleEngine = (() => {

  // ---------- C4. 기본값 테이블 ----------
  const DEFAULTS = {
    lighting: 'natural soft daylight',
    moodStyle: 'clean commercial look, natural color grading',
    clipLength: '5s',
    tempo: '보통',
    aspectRatio: '9:16',
  };

  const VALID_CLIP_LENGTHS = ['5s', '10s'];

  // ---------- D8. 화면비율 → 구도 키워드 ----------
  const ASPECT_KEYWORDS = {
    '9:16': 'vertical composition, full shot, cinematic vertical framing',
    '16:9': 'horizontal composition, wide shot',
    '1:1': 'centered square composition, balanced framing',
  };

  // ---------- D7. UGC 트리거 키워드 감지 ----------
  const UGC_TRIGGERS = ['릴스', '틱톡', 'ugc', '날것', '브이로그', '핸드폰', '셀카', '핸드헬드', '현실적인', 'tiktok', 'vlog'];

  function detectUGC(text) {
    if (!text) return false;
    const lower = text.toLowerCase();
    return UGC_TRIGGERS.some(t => lower.includes(t.toLowerCase()));
  }

  // ---------- D5. 감정 우회 표현 미니 사전 ----------
  const EMOTION_DICTIONARY = {
    '한숨': 'expressed through dropping shoulders and sad eyes, keeping the mouth strictly closed',
    '답답함': 'expressed through dropping shoulders and sad eyes, keeping the mouth strictly closed',
    '설렘': 'expressed through bright sparkling eyes and a subtle closed-mouth smile',
    '기대감': 'expressed through bright sparkling eyes and a subtle closed-mouth smile',
    '피로': 'expressed through heavy-lidded eyes and a slow slumping posture, mouth closed',
    '지침': 'expressed through heavy-lidded eyes and a slow slumping posture, mouth closed',
    '어색함': 'expressed through an awkward glance away and a tense closed-mouth expression',
    '민망함': 'expressed through an awkward glance away and a tense closed-mouth expression',
    '놀람': 'expressed through widened eyes and a sharp intake reflected only in the shoulders, mouth remaining closed',
  };

  function findEmotionPhrase(actionText) {
    if (!actionText) return null;
    for (const key in EMOTION_DICTIONARY) {
      if (actionText.includes(key)) return EMOTION_DICTIONARY[key];
    }
    return null; // 사전에 없으면 LLM에 위임 (D5 "즉석 변환")
  }

  // ---------- C1. 피사체 타입 분기 → ⑦ 일관성 키워드 ----------
  function buildConsistencyKeyword(category, personCount = 1) {
    if (category === '인물') {
      if (personCount >= 2) {
        return 'both maintaining consistent identity throughout';
      }
      return 'consistent facial features, same identity throughout, maintaining character consistency';
    }
    return 'consistent object appearance, maintaining structural integrity throughout';
  }

  // ---------- C2. 딥러닝 철벽 방어 세트 (Negative Priority A) ----------
  function buildDeepLearningDefense(category) {
    if (category === '인물') {
      return ['deformed anatomy', 'twisted torso', 'body horror', 'extra fingers', 'backward clothing'];
    }
    return ['warped shape', 'melting object', 'distorted structure'];
  }

  // ---------- D4. 복장 예외 & UGC 교차 방어 ----------
  function buildAttireNegatives(dressException) {
    if (dressException === 'ON') {
      return ['underwear', 'nudity', 'exposed undergarments'];
    }
    return ['short skirt', 'mini skirt', 'shorts', 'exposed thighs', 'exposed legs', 'cropped pants'];
  }

  function buildAttireExtra(dressException, isUGC) {
    if (dressException === 'ON' && isUGC) return 'modest coverage';
    return null;
  }

  // ---------- D5. 대사/BGM 침묵 통제망 ----------
  function buildDialogueBlock(dialogueOn, emotionPhrase) {
    if (dialogueOn === 'ON') {
      return { positive: 'perfect lip sync', negative: [] };
    }
    const positiveParts = ['closed mouth', 'silent', 'keeping mouth shut', 'no lip movement'];
    if (emotionPhrase) positiveParts.push(emotionPhrase);
    return {
      positive: positiveParts.join(', '),
      negative: ['speaking', 'talking', 'whispering', 'mouth opening', 'moving lips', 'vocalizing'],
    };
  }

  // ---------- D6. 극적 장치 4단계 양극단화 ----------
  const DRAMATIC_STAGES = {
    'OFF': { positive: 'captured at normal standard 1x playback speed', physics: null, blockSlowNegative: true },
    '1': { positive: 'whip-fast snappy motion, sharp sudden burst', physics: 'impact force, momentum' },
    '2': { positive: 'extreme elastic rubbery deformation, impact with realistic weight', physics: 'weight transfer, realistic cloth dynamics' },
    '3': { positive: '1000fps extreme slow-motion, macro-second slicing', physics: 'ground contact, momentum', clearUGCDegradation: true },
  };

  function buildDramaticDevice(stage) {
    return DRAMATIC_STAGES[stage] || DRAMATIC_STAGES['OFF'];
  }

  // ---------- D3. 클립 길이 보정 ----------
  function normalizeClipLength(input) {
    if (!input) return { value: DEFAULTS.clipLength, corrected: true };
    const cleaned = input.replace(/\s/g, '');
    if (VALID_CLIP_LENGTHS.includes(cleaned)) return { value: cleaned, corrected: false };
    // 가장 가까운 허용값으로 보정 (7초 등 -> 5s/10s 중 가까운 쪽)
    const num = parseInt(cleaned, 10);
    if (isNaN(num)) return { value: DEFAULTS.clipLength, corrected: true };
    const nearest = Math.abs(num - 5) <= Math.abs(num - 10) ? '5s' : '10s';
    return { value: nearest, corrected: true, original: input };
  }

  // ---------- Stage 4. Negative Prompt 우선순위 압축 조립 ----------
  function assembleNegative({ category, mode, dressException, dialogueOn, dramaticStage }) {
    const priorityA = [
      ...buildDeepLearningDefense(category),
      ...buildAttireNegatives(dressException),
    ];

    const priorityB = [];
    if (mode === '이미지') {
      priorityB.push('motion blur', 'video artifacts');
    }
    if (dialogueOn === 'OFF') {
      priorityB.push(...buildDialogueBlock(dialogueOn, null).negative);
    }
    const dramatic = buildDramaticDevice(dramaticStage);
    // D6: OFF/3단계일 때 슬로우모션 negative 관련 처리 (3단계는 화질저하 키워드 자동 소거)

    let priorityCPool;
    if (mode === '이미지') {
      priorityCPool = ['motion blur', 'video artifacts', 'low quality', 'blurry'];
    } else {
      priorityCPool = ['low quality', 'blurry', 'static frame', 'non-moving footage', 'distorted'];
    }
    // 3단계(고화질 매핑)일 때는 화질저하 계열 키워드 소거
    if (dramatic.clearUGCDegradation) {
      priorityCPool = priorityCPool.filter(k => !['low quality', 'blurry'].includes(k));
    }
    const priorityC = priorityCPool.slice(0, 5); // 최대 5개 하드 캡, 최소 1개 유지
    if (priorityC.length === 0 && priorityCPool.length > 0) priorityC.push(priorityCPool[0]);

    // 중복 제거, 병합
    const merged = [...priorityA, ...priorityB, ...priorityC];
    const deduped = [...new Set(merged)];

    return {
      priorityA, priorityB, priorityC,
      full: deduped.join(', '),
    };
  }

  // ---------- Stage 3. Positive Prompt 배치 순서 조립 (①~⑦ 절대 고정) ----------
  function assemblePositive(parts) {
    // parts: { camera, subjectAttire, actionTempo, background, lighting, moodStyle, consistency }
    return [
      parts.camera,
      parts.subjectAttire,
      parts.actionTempo,
      parts.background,
      parts.lighting,
      parts.moodStyle,
      parts.consistency,
    ].filter(Boolean).join(', ');
  }

  // ---------- C5. QA 자동 검증 (LLM 자기보고 대신 코드로 검증) ----------
  function runQA({ positive, negative, mode }) {
    const checks = [];

    const hasKorean = /[가-힣]/.test(positive) || /[가-힣]/.test(negative);
    checks.push({ label: '최종 영문 텍스트에 한글 미포함', pass: !hasKorean });

    if (mode === '영상') {
      checks.push({ label: '영상 모드 Negative에 motion blur 없음', pass: !negative.includes('motion blur') });
    } else {
      checks.push({ label: '이미지 모드 static shot 키워드 확인', pass: positive.includes('static') || positive.includes('freeze frame') });
    }

    const negCount = negative.split(',').map(s => s.trim()).filter(Boolean).length;
    checks.push({ label: 'Negative 키워드 개수 적정 (중복 제거 후)', pass: negCount > 0 });

    return checks;
  }

  // ---------- C6. 세션 카운터 (정확한 숫자, localStorage 기반) ----------
  function nextTurn() {
    const key = 'kling_engine_turn';
    let turn = parseInt(localStorage.getItem(key) || '0', 10) + 1;
    localStorage.setItem(key, String(turn));
    return turn;
  }

  function resetTurn() {
    localStorage.setItem('kling_engine_turn', '0');
  }

  // ---------- C3. 피사체 프로필 카드 저장/불러오기 ----------
  function saveSubjectProfile(profile) {
    localStorage.setItem('kling_engine_subject', JSON.stringify(profile));
  }

  function loadSubjectProfile() {
    const raw = localStorage.getItem('kling_engine_subject');
    return raw ? JSON.parse(raw) : null;
  }

  return {
    DEFAULTS, ASPECT_KEYWORDS,
    detectUGC, findEmotionPhrase,
    buildConsistencyKeyword, buildDeepLearningDefense,
    buildAttireNegatives, buildAttireExtra,
    buildDialogueBlock, buildDramaticDevice,
    normalizeClipLength, assembleNegative, assemblePositive,
    runQA, nextTurn, resetTurn, saveSubjectProfile, loadSubjectProfile,
  };
})();
