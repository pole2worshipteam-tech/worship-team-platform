// 설치 설정 — (4.5.3) Vercel 환경 변수 APP_CONFIG에 넣으면 이 파일은 고치지 않아도 돼요(앱 빌더 › 설치 따라가기가 만들어 줘요).
//  직접 넣으려면 이 파일을 assets/config.js로 복사해서 값을 바꾸세요.
// Supabase → Project Settings → API 에서 복사해 넣으세요.
// 이 두 값은 웹페이지에 공개되어도 괜찮은 값입니다. (service_role 키는 절대 여기에 넣지 마세요)
window.APP_CONFIG = {
  SUPABASE_URL: "https://xxxx.supabase.co",
  SUPABASE_ANON_KEY: "공개 anon 키",
  TEAM_NAME: "○○교회 찬양팀",          // 긴 이름 — 안내 문구에 들어가요 (예: "○○교회 찬양팀장입니다")
  BRAND: {
    name: "○○ 찬양팀",                 // 앱 이름 — 창 제목 · 알림 · 배치표 이미지
    short: "○○",                       // 짧은 이름 — 파일 이름 · 로고 대신 글자
    color: "#18181B",                  // 브랜드 색
    logo: null,                        // 밝은 바탕용 로고 경로 (예: "assets/logo.png"). 없으면 짧은 이름 글자로
    logoWhite: null,                   // 어두운 바탕용 흰 로고 경로
    storagePrefix: "wt",               // 브라우저 저장 키 앞부분 — 영문·숫자. 설치 뒤에는 바꾸지 마세요 (바꾸면 각자 기기에 저장된 메모·보기 설정이 안 보여요)
  },
  CONTACT_EMAIL: null,                 // 개인정보처리방침 문의 메일 (없으면 '찬양팀 리더십'만)
  // 켤 제품 — 찬양(worship) · 팀 운영(ops) · 사람(people) · 소통(comm). 빼면 메뉴 · 탭 · 홈 카드 · 알림 설정에서 빠져요(데이터는 그대로)
  //  서버 알림 · 예약 알림도 같이 맞추려면 Vercel 환경 변수 PRODUCTS에 같은 목록을 쉼표로 (예: worship,ops). 없으면 서버는 전부 켠 것으로 봐요
  PRODUCTS: ["worship", "ops", "people", "comm"],
  //  4.5.1 데모 모드(?demo=1 — 브라우저 안 가짜 데이터로 화면 둘러보기). 팀원이 쓰는 사이트라면 false로 막아 두세요
  // DEMO: false,
};
// 4.5.3 위 Supabase 주소가 예시 값이면 Vercel 환경 변수 APP_CONFIG(/api/config)에서 읽어요 — 바로 다음 스크립트보다 먼저 들어와요
//  데모(?demo=) · 내 컴퓨터(http)에서는 부르지 않아요
if (/xxxx\.supabase\.co/.test(window.APP_CONFIG.SUPABASE_URL) && location.protocol === "https:" && !/[?&]demo=/.test(location.search)) document.write('<script src="/api/config"><\/script>');
