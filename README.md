# Kling AI 프롬프트 엔진 (3팀) — Cloudflare Pages 버전

Netlify에서 겪었던 "재배포할 때마다 크레딧 소모" 문제를 피하기 위해 Cloudflare Pages로 옮긴 버전입니다.

## 이전 버전과 달라진 점

| | Netlify 버전 | Cloudflare 버전 |
|---|---|---|
| Gemini 호출 함수 위치 | `netlify/functions/generate.js` | `functions/api/generate.js` |
| 접근 제한 | `_headers` 파일 (Netlify 전용 문법, 유료 아니면 부분적으로만 동작) | `functions/_middleware.js` (사이트 전체를 실제로 막는 진짜 문지기) |
| 배포당 과금 | 15크레딧/회 (무료 300개 소진되면 한 달 정지) | 별도 배포 과금 없음 |
| 상업/사내 사용 | Hobby 플랜은 비상업적 용도만 허용 | 무료 플랜에서도 상업/사내 사용 허용 |

## 배포 방법

### 1. Gemini API 키 (이미 있다면 그대로 재사용)
이전에 발급받은 3팀 전용 Gemini API 키를 그대로 쓰시면 됩니다. 새로 발급받을 필요 없습니다.

### 2. GitHub 저장소 준비
1. 기존 저장소를 그대로 써도 되고, 새 저장소를 만들어도 됩니다.
2. 이 폴더(`index.html`, `rule-engine.js`, `functions/` 전체)를 저장소 최상위에 업로드
   - **주의**: 지난번처럼 폴더째로 끌어다 놓아서 한 겹 더 감싸지지 않도록, 업로드 후 저장소에서 `index.html`이 최상위에 바로 보이는지 꼭 확인
   - **번역 기능 끄고** 작업하기 (지난번 문제 원인이었던 것 기억해주세요)

### 3. Cloudflare 계정 및 Pages 프로젝트 생성
1. https://dash.cloudflare.com/ 접속 → 가입 (무료)
2. 왼쪽 메뉴에서 **Workers & Pages** → **Create application** → **Pages** 탭 → **Connect to Git**
3. GitHub 계정 연동 → 저장소 선택
4. Build settings:
   - Framework preset: **None**
   - Build command: **비워두기**
   - Build output directory: **`/`** (루트)
5. **Save and Deploy** 클릭

### 4. 환경변수 등록
1. 방금 만든 Pages 프로젝트 → **Settings** → **Environment variables**
2. **Add variable**을 세 번 눌러 아래 세 개를 추가 (Production과 Preview 둘 다 체크):
   - `GEMINI_API_KEY` = 발급받은 Gemini 키
   - `BASIC_USER` = 예: `team3`
   - `BASIC_PASS` = 원하는 비밀번호
3. 저장 후 **재배포** (Deployments 탭 → 최근 배포 옆 `...` → Retry deployment)

### 5. 확인
1. 발급된 주소(`프로젝트이름.pages.dev`)로 접속
2. 브라우저 기본 로그인 창이 뜨면 정상 (아까 정한 아이디/비번 입력)
3. 로그인 후 폼 작성 → 생성 버튼 → 결과 확인

## 참고
- 이 버전은 재배포를 몇 번 하든 별도로 크레딧이 깎이지 않으니, 디버깅하면서 자잘하게 여러 번 커밋해도 괜찮습니다.
- `_middleware.js`는 `BASIC_USER`/`BASIC_PASS`가 설정 안 돼 있으면 사이트를 열어두는 대신 아예 503으로 막아버리도록 만들어뒀습니다 (설정 깜빡하고 방치되는 것 방지).
