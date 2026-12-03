// 제품 등록부 — 플랫폼 바탕 + 제품 4개 (open-source/ROADMAP.md)
//  · 켜는 곳: config.js APP_CONFIG.PRODUCTS = ["worship", "ops", "people", "comm"] (설치 설정 — 화면에서는 안 바꿔요)
//    목록이 없으면(예전 config.js) 전부 켬
//  · 바탕(늘 있음): 로그인 · 멤버 · 포지션 · 권한 · 푸시 알림 · 설정 · 홈 · 대시보드
//  · 꺼진 제품: 관리 메뉴 · 팀원 탭 · 홈 카드 · 알림 설정에서 빠지고, 주소로 들어와도 홈으로 — 데이터는 그대로
//  · 4.2.6: 섬김 + 모임 → 팀 운영(ops) 하나로. 예전 이름(serve · gather)이 목록에 있으면 팀 운영으로 읽어요
//    서버(api/_products.js)는 Vercel 환경 변수 PRODUCTS로 같은 목록을 읽어요 — 알림 종류 표(NOTIFY)는 두 파일이 같아야 해요
//  · 4.2.8 제품 안 스위치(운영 중 리더십이 켜고 끔): team_settings.features = { "ops.serve": false } (없거나 true면 켬)
//    이름은 '제품.스위치' — on("ops.serve") = 팀 운영이 켜져 있고 스위치도 켜짐. loadSettings가 setFeatures로 채워요
//  · 4.2.13 소통 안 스위치: comm.pray(기도제목) · comm.pledge(다짐 · 면담 기록). 둘 다 끄면 나눔(관리 · 팀원 탭)이 통째로 빠져요
//  · 4.2.14 사람 안 스위치: people.gift(생일선물 정산) · people.nurture(양육 연동 — 서버 환경 변수도 있어야 가져와요)
//  · 4.2.15 팀 운영 안 스위치: ops.ministry(사역) — 섬김(ops.serve)에 기대요(DEP): 섬김을 끄면 사역도 꺼진 것으로 봐요
//  · 4.2.16 찬양 안 스위치: worship.backup(백업찬양 · 기도회) · worship.code(악보집 코드 체계 — 백업찬양에 기대요, 끄면 번호)
//          · worship.applied(적용찬양) · worship.video(예배 영상 연결 · 곡 시간 중간값)
(function () {
  const LIST = [
    { key: "worship", name: "찬양", desc: "콘티 · 곡 · 악보 · 기도회 · 기록" },
    { key: "ops", name: "팀 운영", desc: "정기 활동 · 출석 · 월말 응답 · 배치표 · 섬김 일정 · 사역" },
    { key: "people", name: "사람", desc: "모집 · 수습 · 기수 · 인원 전망 · 생일" },
    { key: "comm", name: "소통", desc: "공지 · 투표 · 나눔" },
  ];
  const LEGACY = { serve: "ops", gather: "ops" };
  const DEP = { "ops.ministry": "ops.serve", "worship.code": "worship.backup" };   // 4.2.15 스위치가 다른 스위치에 기댈 때 (그것이 꺼지면 같이 꺼짐) · 4.2.16 코드 체계
  // 4.2.8 제품 안 스위치
  const FEATURES = [
    { key: "worship.backup", name: "백업찬양", desc: "악보집에서 후보를 골라 두고 기도회 때 인도자가 넘기면 모두의 악보가 같이 넘어가요" },
    { key: "worship.code", name: "악보집 코드", desc: "악보집 쪽마다 첫 줄의 코드(키 · 주제 · 번호, 예: g40)로 곡을 찾고 예약 — 끄면 번호" },
    { key: "worship.applied", name: "적용찬양", desc: "예배마다 교역자가 정해 준 곡을 사진으로 올려 콘티 다음에 이어 봐요" },
    { key: "worship.video", name: "예배 영상 연결", desc: "YouTube 재생목록의 예배 영상을 콘티에 붙이고, 영상에서 잰 곡 시간(중간값)을 써요" },
    { key: "ops.serve", name: "섬김(배치)", desc: "월말 응답 · 배치표 · 섬김 일정 · 사역 — 끄면 모임만 (연습 대상 = 팀원 전체)" },
    { key: "comm.pray", name: "기도제목", desc: "팀원이 기도제목을 올리고 함께 기도 · 기도 알림 3가지" },
    { key: "comm.pledge", name: "다짐", desc: "정식 팀원의 내 다짐 · 리더십 면담 기록" },
    { key: "ops.ministry", name: "사역", get desc() { return `${window.WK?.name || "주일"} 예배 말고 따로 섬기는 예배(사역) · 따로 받는 응답 · 연습 시간 취합 — 섬김(배치)이 켜져 있을 때만`; } },
    { key: "people.gift", name: "생일선물 정산", desc: "멤버마다 참여 · 미참여 · 생일 알림에 정산 여부" },
    { key: "people.nurture", name: "양육 연동", desc: "다른 양육 플랫폼의 출석 등급을 전화번호로 맞춰 가져오기" },
  ];
  // 관리 화면 주소(#view) → 제품. 없는 것은 바탕
  const ADMIN = {
    schedule: "ops.serve", lineup: "ops.serve", respond: "ops.serve", ministry: "ops.ministry", attendance: "ops",
    conti: "worship", songs: "worship", history: "worship",
    pipeline: "people", app: "people", forecast: "people", templates: "people",   // 4.3.5.3 안내 문구 · 서약서 = 지원자 · 수습 것
    sharing: ["comm.pray", "comm.pledge"],   // 4.2.13 둘 중 하나라도 켜져 있으면
  };
  // 팀원 화면(#view) → 제품
  const MEMBER = { worship: "worship", serve: "ops.serve", respond: "ops.serve", lineup: "ops.serve", pray: ["comm.pray", "comm.pledge"] };   // 4.2.13 나눔 탭 (다짐만 켜져 있으면 다짐을 쓰는 정식 팀원에게만 — me.html)
  // 알림 종류 → 제품 (api/_products.js NOTIFY와 같게). 여러 제품이면 하나라도 켜져 있으면 켬
  const NOTIFY = {
    open: "ops.serve", minopen: "ops.ministry", poll: "ops.ministry", lineup: "ops.serve", practice: "ops.ministry", sat_vote: "ops", sat_decide: "ops",   // 4.2.15 사역 알림(minopen · poll · practice) = 사역 스위치
    remind: ["ops.serve", "comm"],   // 섬김 응답 · 사역 연습 시간 마감(섬김) + 공지 투표 마감(소통)
    apply: "people", trainee: "people", birthday_soon: "people", birthday_today: "people",
    notice: "comm", prayer_new: "comm.pray", prayer_remind: "comm.pray", prayer_urgent: "comm.pray",   // 4.2.13 기도 알림 = 기도제목 스위치
    conti_open: "worship", conti_remind: "worship", conti_up: "worship", conti_edit: "worship",
    applied_up: "worship.applied", backup_pick: "worship.backup", backup_edit: "worship.backup", proc: "worship",   // 4.2.16 적용찬양 · 백업찬양 알림 = 각 스위치
  };
  const cfg = () => {
    const c = (window.APP_CONFIG || {}).PRODUCTS;
    return Array.isArray(c) ? c.map((k) => LEGACY[k] || k) : null;
  };
  let feat = {};
  const P = {
    LIST,
    NOTIFY,
    FEATURES,
    // 4.2.8 team_settings.features를 넣어요 (loadSettings · 설정에서 바꾼 뒤)
    setFeatures(f) { feat = f && typeof f === "object" ? { ...f } : {}; },
    feature: (k) => feat[k] !== false,
    keys: () => LIST.map((p) => p.key),
    // 그 제품이 켜져 있는지 (모르는 이름 · 바탕은 늘 켬)
    on(k) {
      if (!k) return true;
      if (Array.isArray(k)) return k.some((x) => P.on(x));
      if (k.includes(".")) return P.on(k.split(".")[0]) && feat[k] !== false && (!DEP[k] || P.on(DEP[k]));   // 4.2.8 제품 안 스위치 · 4.2.15 기대는 스위치
      const c = cfg();
      return c ? c.includes(LEGACY[k] || k) : true;
    },
    // 켜진 제품 목록
    active: () => LIST.filter((p) => P.on(p.key)).map((p) => p.key),
    admin: (view) => P.on(ADMIN[view]),
    member: (view) => P.on(MEMBER[view]),
    notify: (kind) => P.on(NOTIFY[kind]),
    of: { admin: (v) => ADMIN[v] || null, member: (v) => MEMBER[v] || null, notify: (k) => NOTIFY[k] || null },
  };
  window.PRODUCTS = P;
})();
