// =====================================================================
//  4.3.2 바탕 · 알림 — 공지 · 알림 화면 틀(탭 등록 AD.notifyTab) · 알림 종류 표(NINFO · NDEF · NSCHED) · 설정 › 알림 · 보낸 기록
//  공지 보내기 · 투표 탭은 소통(products/comm/admin.js)이 등록해요
// =====================================================================
(function () {
  const AD = (window.AD = window.AD || {});
  const { api, memberName, modal, nav, NOTIFY_NAME, S } = AD;


  // ---------------------------------------------------------------- 보내기 창 (014)
  //  팀원에게 가는 안내·독촉: 푸시 발송 + 카톡 문구 복사(푸시를 못 받는 사람용)를 한 창에서
  //  o = { title, ctx: 같은 안내끼리 묶는 키, label: 보낸 기록 이름, url,
  //        groups: [{ id, label, people }], push(sel) → { title, body }, text(sel, names) → 카톡 문구 }
  const warnHours = () => S.settings?.resend_warn_hours ?? 24;

  // ================================================================ 공지 · 알림 (013)
  //  4.3.2 공지 · 알림 화면의 탭은 등록해요: AD.notifyTab(키, 이름, 그리기, { at }) — 바탕은 '알림 설정'(설정 › 알림으로) · '보낸 기록', 공지 보내기 · 투표는 소통
  const NTABS = [];
  const notifyTab = (key, label, draw, o = {}) => { NTABS.push({ key, label, draw, at: 50, ...o }); };
  const ntabs = () => NTABS.slice().sort((a, b) => a.at - b.at).filter((t) => !t.product || PRODUCTS.on(t.product));
  const firstTab = () => ntabs().find((t) => t.key !== "settings")?.key || "log";
  const NV = { tab: null, sel: "remind", draft: null, target: "all", date: null, pick: new Set(), title: "", body: "", vote: null };
  //  4.2.13 함수로 — 제품 안 스위치(team_settings.features)는 loadAll 뒤에야 들어와서 그릴 때마다 걸러요 (4.2.12 알려진 문제)
  const NK_ALL = ["open", "minopen", "poll", "remind", "lineup", "practice", "apply", "trainee", "notice", "prayer_new", "prayer_remind", "prayer_urgent", "birthday_soon", "birthday_today", "conti_open", "conti_remind", "conti_up", "conti_edit", "applied_up", "backup_pick", "backup_edit", "sat_vote", "sat_decide", "proc"];
  const nkinds = () => NK_ALL.filter((k) => PRODUCTS.notify(k));   // 4.2.6 꺼진 제품의 알림은 목록에서 빠져요
  const NINFO = {
    open: { who: "정식 팀원 전체", when: "리더가 월말 응답을 열 때 (확인 창에서 고름)", vars: ["월", "마감일", "이름"] },
    minopen: { who: "그 사역 응답 대상", when: "따로 받는 사역을 만들거나 응답을 다시 열 때 (확인 창에서 고름)", vars: ["사역", "마감일", "이름"] },
    poll: { who: "그 사역 본 섬김 '가능' 응답자", when: "연습 가능 시간 취합을 열 때 (확인 창에서 고름)", vars: ["사역", "마감일", "이름"] },
    remind: { who: "아직 안 끝낸 사람만", when: "", vars: ["무엇", "마감일", "남은 것", "이름"] },
    lineup: { who: "팀원 전체 (배치된 사람은 내 섬김 포함)", when: "배치표를 공개할 때 (확인 창에서 고름)", vars: ["월", "내 섬김", "이름"] },
    practice: { who: "그 예배에 배치된 사람", when: "사역 연습 시간을 확정할 때 (확인 창에서 고름)", vars: ["사역", "연습 일시"] },
    apply: { who: "리더십", when: "지원서가 들어오는 즉시", vars: ["지원자", "포지션"] },
    trainee: { who: "그 주차 나눔 리더 (안 정했으면 리더십)", when: "", vars: ["수습생", "주차"] },
    notice: { who: "공지를 쓸 때 고른 대상", when: "공지를 보낼 때", vars: ["제목", "내용", "이름"] },
    prayer_new: { who: "팀원 전체 (수습 포함)", when: "", vars: ["인원", "개수", "이름"] },
    prayer_remind: { who: "팀원 전체 (수습 포함)", when: "", vars: ["개수", "인원", "이름"] },
    prayer_urgent: { who: "올린 사람을 뺀 팀원 전체", when: "팀원이 '급한 기도'로 올릴 때", vars: ["대상", "이름"] },
    birthday_soon: { who: "리더십 (생일인 본인은 빼고)", when: "", vars: ["생일자", "며칠", "날짜", "정산", "이름"] },
    birthday_today: { who: "리더십 (생일인 본인은 빼고)", when: "", vars: ["생일자", "날짜", "정산", "이름"] },
    conti_open: { who: "그 예배 인도자 · 밴드 마스터", when: "", vars: ["예배", "마감", "인원", "이름"] },
    conti_remind: { who: "콘티를 아직 안 올린 예배의 인도자 · 밴드 마스터", when: "", vars: ["예배", "마감", "마감일", "이름"] },
    conti_up: { who: "그 예배 섬김자 (올린 사람 빼고)", when: "인도자가 콘티를 처음 올릴 때", vars: ["예배", "곡", "올린 사람", "이름"] },
    conti_edit: { who: "그 예배 섬김자 (올린 사람 빼고)", when: "올라온 콘티를 고쳐서 다시 올릴 때 (악보만 바뀌면 보내지 않아요)", vars: ["예배", "바뀐 것", "올린 사람", "이름"] },
    sat_vote: { get who() { return `시간을 바꿀 때 고른 대상 (그 주 섬김 인원 · 배치 전이면 ${ACT.n("practice")} '가능' 응답자)`; }, get when() { return `섬김 일정에서 ${ACT.n("practice")} 시간을 바꾸며 '가능 여부 묻기'를 고를 때`; }, vars: ["날짜", "시간", "마감", "원래 시간", "이름"] },
    sat_decide: { who: "그 투표 대상 (투표 없이 취소하면 그 주 대상)", when: "바꾼 시간 확정 · 원래 시간으로 · 연습 취소를 고를 때 (확인 창에서 고름)", vars: ["날짜", "결정", "내용", "이름"] },
    proc: { who: "팀원 전체", when: "찬양 › 곡에서 예배 진행곡을 바꿀 때 (확인 창에서 고름)", vars: ["곡", "이름"] },
    applied_up: { who: "그 예배 라인업 (올린 사람 빼고)", when: "그 예배 적용찬양을 처음 올릴 때만 (그 뒤로 고치면 알림 없이 '수정됨')", vars: ["예배", "곡", "올린 사람", "이름"] },
    backup_pick: { who: "그 예배 라인업 (확정한 사람 빼고)", when: "인도자가 백업찬양 후보를 '확정'할 때 · 확정 전에는 팀원에게 후보가 안 보여요", vars: ["예배", "곡", "인도자", "이름"] },
    backup_edit: { who: "그 예배 라인업 (수정한 사람 빼고)", when: "확정한 백업찬양 후보를 고쳐서 '수정'을 누를 때", vars: ["예배", "바뀐 것", "곡", "인도자", "이름"] },
  };
  const NSAMPLE = { "월": "11월", "마감일": "10/31(토)", "사역": "원스텝", "무엇": "11월 섬김 응답", "남은 것": "3개 남았어요", "이름": "이은혜",
    "내 섬김": "11/8 싱어 리더 · 11/15 섬겨요", "연습 일시": "11/10(화) 19:00–21:00", "지원자": "이도현", "포지션": "싱어", "수습생": "이도현", "주차": "3",
    get "제목"() { return `이번 주 ${ACT.j("meeting", "은")} 없어요`; }, get "내용"() { return `${ACT.j("practice", "은")} 그대로 11:00에 있어요`; }, "인원": "12", "개수": "12", "대상": "김하늘",
    "생일자": "김하늘", "며칠": "3일", "날짜": "10/23(금)", get "정산"() { return PRODUCTS.on("people.gift") ? "생일선물 정산 참여 · 선물 준비해요" : ""; },   // 4.2.14 정산을 끄면 빈 칸(문구에서 빠져요)
    get "예배"() { return `11/8 ${WK.name}`; }, "마감": "11/4(수) 22:00", "곡": "주님 다시 오실 때까지 · 은혜 · 송축해 내 영혼", "바뀐 것": "키 A → Bb · 곡 추가: 은혜", "올린 사람": "이은혜",
    "시간": "14:00–17:00", "원래 시간": "13:00–16:00", "결정": "없어요", "인도자": "이은혜" };
  const NDEF = {
    get open() { return ["{월} 섬김 응답을 받고 있어요", `{마감일}까지 ${ACT.n("practice")}·${WK.name} 가능 여부를 체크해 주세요`]; },
    minopen: ["{사역} 섬김 응답을 받고 있어요", "{마감일}까지 가능 여부를 체크해 주세요"],
    poll: ["{사역} 연습 시간을 골라 주세요", "{마감일}까지 · 되는 칸을 눌러 주세요"],
    remind: ["[{마감일} 마감] {무엇}", "{남은 것}. 지금 체크해 주세요"],
    lineup: ["{월} 배치표가 나왔어요", "{내 섬김}"],
    practice: ["{사역} 연습 시간이 정해졌어요", "{연습 일시}"],
    apply: ["새 지원서가 들어왔어요", "{지원자} · {포지션} · 모집에서 확인하세요"],
    trainee: ["{수습생}님 수습 {주차}주차 기록을 남겨 주세요", "오늘 나눔 내용을 적어 주세요"],
    notice: ["[공지] {제목}", "{내용}"],
    prayer_new: ["이번 주 기도제목이 올라왔어요", "{인원}명의 기도제목을 함께 품어요"],
    prayer_remind: ["오늘 저녁, 함께 기도해요", "이번 주 기도제목 {개수}개를 함께 기도해요"],
    prayer_urgent: ["급한 기도제목이 올라왔어요", "{대상}님을 위해 함께 기도해 주세요"],
    birthday_soon: ["{생일자}님 생일이 {며칠} 남았어요", "{날짜} · {정산}"],
    birthday_today: ["오늘은 {생일자}님 생일이에요", "{정산} · 축하 메시지를 보내 주세요"],
    conti_open: ["{예배} 콘티를 준비해 주세요", "{마감}까지 올려 주세요 · 섬김자 {인원}명"],
    conti_remind: ["[{마감일} 마감] {예배} 콘티", "아직 콘티가 올라오지 않았어요. {마감}까지 올려 주세요"],
    conti_up: ["{예배} 콘티가 올라왔어요", "{곡}"],
    conti_edit: ["{예배} 콘티가 수정됐어요", "{바뀐 것}"],
    get sat_vote() { return [`[투표] {날짜} ${ACT.n("practice")} 시간이 바뀌었어요`, "{시간}에 연습할 수 있는지 알려 주세요 · {마감} 마감"]; },
    get sat_decide() { return [`{날짜} ${ACT.n("practice")} {결정}`, "{내용}"]; },
    proc: ["예배 진행곡이 바뀌었어요", "{곡}"],
    applied_up: ["{예배} 적용찬양이 올라왔어요", "{곡}"],
    backup_pick: ["{예배} 백업찬양 후보가 정해졌어요", "{곡}"],
    backup_edit: ["{예배} 백업찬양 후보가 바뀌었어요", "{바뀐 것}"],
  };
  const NSCHED = { remind: [{ days: 1, hour: 18 }, { days: 0, hour: 10 }], trainee: { dow: 6, hour: 18 }, prayer_new: { dow: 6, hour: 21 }, prayer_remind: { days: [2, 4], hour: 20 }, birthday_soon: { days: 3, hour: 9 }, birthday_today: { hour: 9 },
    conti_open: { days: 7, hour: 18 }, conti_remind: [{ days: 1, hour: 18 }, { days: 0, hour: 18 }] };
  const DOWN = ["주일", "월", "화", "수", "목", "금", "토"];
  const hourLabel = (h) => `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}시`;
  const dayLabel = (d) => (d ? `마감 ${d}일 전` : "마감 당일");
  // 서버(_notify.js fill)와 같은 규칙
  const nfill = (t, vars) => String(t || "").replace(/\{([^}]+)\}(까지)?/g, (m, k, kk) => {
    const v = vars[k]; if (v === undefined) return m; if (v === null || v === "") return "\u0000"; return v + (kk || "");
  }).replace(/\u0000\s*(·\s*)?/g, "").replace(/\s*·\s*$/, "").trim();
  const remindSched = (s) => [].concat(s?.schedule || [{ days: 1, hour: 18 }, { days: 0, hour: 10 }]);
  const whenOf = (k, s) => k === "remind" || k === "conti_remind" ? [].concat(s?.schedule ?? NSCHED[k]).map((x) => `${dayLabel(x.days)} ${hourLabel(x.hour)}`).join(" · ") || "보내는 때 없음"
    : k === "conti_open" ? `예배 ${s?.schedule?.days ?? 7}일 전 ${hourLabel(s?.schedule?.hour ?? 18)}`
    : k === "trainee" ? `매주 ${DOWN[s?.schedule?.dow ?? 6]}요일 ${hourLabel(s?.schedule?.hour ?? 18)}`
    : k === "prayer_new" ? `${DOWN[s?.schedule?.dow ?? 6]}요일 ${hourLabel(s?.schedule?.hour ?? 21)}부터 · 한 번`
    : k === "prayer_remind" ? `매주 ${([].concat(s?.schedule?.days ?? [2, 4])).map((d) => DOWN[d]).join("·") || "요일 없음"} ${hourLabel(s?.schedule?.hour ?? 20)}`
    : k === "birthday_soon" ? `생일 ${s?.schedule?.days ?? 3}일 전 ${hourLabel(s?.schedule?.hour ?? 9)}`
    : k === "birthday_today" ? `생일 당일 ${hourLabel(s?.schedule?.hour ?? 9)}`
    : NINFO[k].when.replace(/ \(.*\)$/, "");
  const kindTag = (k) => `<span class="ktag ${k}">${NOTIFY_KIND[k] || "알림"}</span>`;

  async function renderNotify() {
    const tabs = ntabs().map((t) => [t.key, t.label]);
    if (!NV.tab || NV.tab === "settings" || !tabs.some(([k]) => k === NV.tab)) NV.tab = firstTab();   // 4.2.7.1 알림 설정은 설정 › 알림 · 4.2.2 꺼진 제품 탭이면 첫 탭
    $("#content").innerHTML = `<div class="page-head"><h1 class="page-title">${PRODUCTS.on("comm") ? "공지 · 알림" : "알림"}</h1>
        <div class="row"><span class="small muted" id="myDev"></span><button type="button" class="btn btn-ghost btn-sm" id="myDevBtn" hidden></button></div></div>
      <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-ntab="${k}" aria-selected="${NV.tab === k}">${l}</button>`).join("")}</div>
      <div class="x-col x-g16" id="nBody"></div>`;
    $$("[data-ntab]").forEach((b) => b.addEventListener("click", () => { if (b.dataset.ntab === "settings") return nav("settings/notify"); NV.tab = b.dataset.ntab; renderNotify(); }));
    devLine();
    return (NTABS.find((t) => t.key === NV.tab)?.draw || drawNotifyLog)();
  }
  // 이 PC(브라우저)에서도 받기
  async function devLine() {
    const st = await PWA.state();
    const el = $("#myDev"), b = $("#myDevBtn"); if (!el) return;
    const T = { on: "이 브라우저에서도 알림을 받아요", off: "이 브라우저는 알림 꺼짐", denied: "이 브라우저는 알림이 차단돼 있어요", unsupported: "", install: "", inapp: "" };
    el.textContent = T[st] || "";
    if (st === "on" || st === "off") { b.hidden = false; b.textContent = st === "on" ? "끄기" : "이 브라우저에서도 받기"; }
    b.onclick = async () => {
      b.disabled = true;
      try { if (st === "on") await PWA.disable(); else await PWA.enable(); toast(st === "on" ? "알림을 껐어요" : "이 브라우저에서도 알림을 받아요"); }
      catch (e) { toast(e.message, 4000); }
      b.disabled = false; devLine();
    };
  }

  async function drawNotifySettings() {
    const { data } = await sb.from("notify_settings").select("*");
    const rows = Object.fromEntries((data || []).map((r) => [r.kind, r]));
    const cur = (k) => rows[k] || { kind: k, enabled: true, title: NDEF[k][0], body: NDEF[k][1], schedule: NSCHED[k] ? JSON.parse(JSON.stringify(NSCHED[k])) : null };
    const NKINDS = nkinds();
    if (!NKINDS.includes(NV.sel)) { NV.sel = NKINDS[0]; NV.draft = null; }
    if (!NV.draft || NV.draft.kind !== NV.sel) NV.draft = JSON.parse(JSON.stringify(cur(NV.sel)));
    const d = NV.draft, k = d.kind, info = NINFO[k];
    const dirty = JSON.stringify(d) !== JSON.stringify(cur(k));
    const hours = (sel) => Array.from({ length: 16 }, (_, i) => i + 7).map((h) => `<option value="${h}" ${h === sel ? "selected" : ""}>${hourLabel(h)}</option>`).join("");
    let whenHTML;
    if (k === "remind" || k === "conti_remind") {
      const sc = [].concat(d.schedule || []);
      whenHTML = [0, 1].map((i) => { const x = sc[i]; return `<div class="row x-13">
          <span>${i ? "두 번째" : "첫 번째"}</span><div class="seg" data-sc-on="${i}" role="group" aria-label="${i ? "두 번째" : "첫 번째"} 알림"><button type="button" data-v="1" aria-pressed="${!!x}">보내요</button><button type="button" data-v="0" aria-pressed="${!x}">안 보내요</button></div>
          <select data-sc-days="${i}" ${x ? "" : "disabled"} aria-label="며칠 전">${[0, 1, 2, 3].map((n) => `<option value="${n}" ${x?.days === n ? "selected" : ""}>${dayLabel(n)}</option>`).join("")}</select>
          <select data-sc-hour="${i}" ${x ? "" : "disabled"} aria-label="시각">${hours(x?.hour ?? 18)}</select></div>`; }).join("")
        + (k === "remind" ? `<span class="small muted">${[PRODUCTS.on("ops") && "월말 응답 · 따로 받는 사역 응답 · 연습 시간 취합", PRODUCTS.on("comm") && "공지 투표"].filter(Boolean).join(" · ")} 마감에 모두 적용돼요. 마감일을 정해 둔 것만 보내요. 같은 알림은 한 번만 가요.</span>`
          : `<span class="small muted">콘티 마감(찬양 › 콘티에서 정함) 기준이에요. 콘티가 이미 올라온 예배에는 보내지 않아요.</span>`);
    } else if (k === "conti_open") {
      const sc = d.schedule || NSCHED.conti_open;
      whenHTML = `<div class="row x-13"><span>예배</span>
          <select id="scBd" aria-label="며칠 전">${[3, 4, 5, 6, 7, 10, 14].map((n) => `<option value="${n}" ${sc.days === n ? "selected" : ""}>${n}일 전</option>`).join("")}</select>
          <select id="scHour" aria-label="시각">${hours(sc.hour)}</select></div>
        <span class="small muted">배치표가 공개된 예배만 보내요. 그때 이미 콘티가 올라왔으면 보내지 않아요.</span>`;
    } else if (k === "trainee") {
      const sc = d.schedule || { dow: 6, hour: 18 };
      whenHTML = `<div class="row x-13"><span>수습 주차마다</span>
          <select id="scDow" aria-label="요일">${DOWN.map((w, i) => `<option value="${i}" ${sc.dow === i ? "selected" : ""}>${w}요일</option>`).join("")}</select>
          <select id="scHour" aria-label="시각">${hours(sc.hour)}</select><span>에 그 주차 기록이 비어 있으면</span></div>`;
    } else if (k === "prayer_new") {
      const sc = d.schedule || NSCHED.prayer_new;
      whenHTML = `<div class="row x-13"><span>기도 주간(${rowDayName()} ${ACT.n("meeting")}부터)마다</span>
          <select id="scDow" aria-label="요일">${DOWN.map((w, i) => `<option value="${i}" ${sc.dow === i ? "selected" : ""}>${w}요일</option>`).join("")}</select>
          <select id="scHour" aria-label="시각">${hours(sc.hour)}</select><span>부터</span></div>
        <span class="small muted">그때까지 올라온 기도제목이 있으면 한 번 보내요. 없으면 하루 동안 기다렸다가 올라오는 대로 보내요.</span>`;
    } else if (k === "prayer_remind") {
      const sc = d.schedule || NSCHED.prayer_remind, days = [].concat(sc.days || []);
      whenHTML = `<div class="row x-13"><span>매주</span>
          <span class="chips2" id="scDays">${DOWN.map((w, i) => `<button type="button" data-day="${i}" aria-pressed="${days.includes(i)}">${w}</button>`).join("")}</span>
          <select id="scHour" aria-label="시각">${hours(sc.hour)}</select></div>
        <span class="small muted">이번 주 기도제목이 하나도 없으면 보내지 않아요.</span>`;
    } else if (k === "birthday_soon" || k === "birthday_today") {
      const sc = d.schedule || NSCHED[k];
      whenHTML = `<div class="row x-13"><span>생일</span>
          ${k === "birthday_soon" ? `<select id="scBd" aria-label="며칠 전">${[1, 2, 3, 4, 5, 7].map((n) => `<option value="${n}" ${sc.days === n ? "selected" : ""}>${n}일 전</option>`).join("")}</select>` : `<span>당일</span>`}
          <select id="scHour" aria-label="시각">${hours(sc.hour)}</select></div>
        <span class="small muted">생년월일이 들어 있는 활동 중인 멤버만 보내요 (양력 · 2/29 생일은 평년이면 2/28). 생일인 리더십 본인에게는 안 가요.</span>`;
    } else whenHTML = `<span class="small x-n">${esc(info.when)}에 바로 보내요.</span>`;

    $("#nBody").innerHTML = `<section class="card bordered warnset"><div><b>다시 보내기 경고</b><span class="small muted">'보내기' 창에서 같은 안내를 이 시간 안에 받은 사람에게 다시 보내려고 하면 경고해요. 0이면 경고하지 않아요.</span></div>
        <label class="row x2-55"><input type="number" id="warnH" min="0" max="168" step="1" value="${warnHours()}" class="input" style="width:88px"> 시간</label>
        <button type="button" class="btn btn-ghost btn-sm" id="warnSave">저장</button></section>
      <div class="nset">
      <nav class="nlist" aria-label="알림 종류">${NKINDS.map((x) => { const r = x === k ? d : cur(x); return `<button type="button" data-nk="${x}" aria-current="${x === k}">
        <span><b>${NOTIFY_NAME[x]}</b><small>${esc(whenOf(x, r))}</small></span><span class="onoff ${r.enabled ? "" : "off"}">${r.enabled ? "켬" : "끔"}</span></button>`; }).join("")}</nav>
      <section class="panel">
        <div class="devrow"><span><h2 style="display:block">${NOTIFY_NAME[k]}</h2><span class="small muted">받는 사람 · ${esc(info.who)}</span></span>
          <span class="small" style="font-weight:600;flex:none">${d.enabled ? "보내요" : "안 보내요"}</span>
          <button type="button" class="switch" role="switch" id="nOn" aria-checked="${d.enabled}" aria-label="이 알림 보내기"></button></div>
        ${k === "notice" && !d.enabled ? `<p class="notice warn x-m0">꺼 두면 공지는 알림함에만 남고 푸시는 안 가요.</p>` : ""}
        <div class="whenbox"><b class="small">보내는 때</b>${whenHTML}</div>
        <label class="field">제목<input type="text" id="nsT" maxlength="80" value="${esc(d.title)}"></label>
        <label class="field">내용<textarea id="nsB" maxlength="300" style="min-height:70px">${esc(d.body)}</textarea></label>
        <div class="row"><span class="small muted x-b">넣을 수 있는 말</span>
          ${info.vars.filter((v) => v !== "정산" || PRODUCTS.on("people.gift")).map((v) => `<button type="button" class="varbtn" data-var="${v}" title="예: ${esc(NSAMPLE[v])}">{${v}}</button>`).join("")}
          <span class="small muted">누르면 마지막으로 누른 칸(제목·내용)에 들어가요</span></div>
        <div class="x-col x-g6"><span class="small muted x-b">미리보기 · 예시 값</span>
          <div class="phone-pv"><img src="assets/icon-192.png" alt=""><span><small>${esc(BRAND.name)} · ${NSCHED[k] ? "예약" : "지금"}</small><b id="nsPT"></b><span class="pb" id="nsPB"></span></span></div></div>
        <div class="row x-je">${dirty ? `<span class="small" style="color:var(--warn);font-weight:600;margin-right:auto">저장 안 한 변경이 있어요</span>` : ""}
          <button type="button" class="btn btn-ghost" id="nsReset">기본 문구로</button>
          <button type="button" class="btn btn-ghost" id="nsTest">나에게 테스트</button>
          <button type="button" class="btn btn-primary" id="nsSave">저장</button></div>
      </section></div>`;

    $("#warnSave").addEventListener("click", async () => {
      const h = Math.round(+$("#warnH").value);
      if (!(h >= 0 && h <= 168)) return toast("0~168 사이로 적어 주세요");
      const { error } = await sb.from("team_settings").update({ resend_warn_hours: h }).eq("id", 1);
      if (error) return toast("저장하지 못했어요: " + error.message, 4000);
      S.settings = await loadSettings(true);
      toast(h ? `같은 안내를 ${h}시간 안에 다시 보내면 경고해요` : "다시 보내기 경고를 껐어요");
    });
    const pv = () => {
      const v = k === "remind" ? { ...NSAMPLE, "마감일": "내일" } : NSAMPLE;
      $("#nsPT").textContent = nfill(d.title, v) || " "; $("#nsPB").textContent = nfill(d.body, v);
    };
    pv();
    let lastField = "nsB";
    $("#nsT").addEventListener("focus", () => (lastField = "nsT")); $("#nsB").addEventListener("focus", () => (lastField = "nsB"));
    $("#nsT").addEventListener("input", (e) => { d.title = e.target.value; pv(); });
    $("#nsB").addEventListener("input", (e) => { d.body = e.target.value; pv(); });
    $$("[data-var]").forEach((b) => b.addEventListener("click", () => {
      const el = $("#" + lastField), tag = `{${b.dataset.var}}`;
      const a = el.selectionStart ?? el.value.length, z = el.selectionEnd ?? el.value.length;
      el.value = el.value.slice(0, a) + tag + el.value.slice(z);
      if (lastField === "nsT") d.title = el.value; else d.body = el.value;
      el.focus(); el.setSelectionRange(a + tag.length, a + tag.length); pv();
    }));
    $$("[data-nk]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.nk === k) return;
      const go = () => { NV.sel = b.dataset.nk; NV.draft = null; drawNotifySettings(); };
      if (JSON.stringify(d) !== JSON.stringify(cur(k))) return modal({ title: "저장하지 않고 넘어갈까요?", body: `<p class="x-m0">${NOTIFY_NAME[k]}에서 바꾼 내용이 사라져요.</p>`, confirmLabel: "넘어가기", onConfirm: async (close) => { close(); go(); } });
      go();
    }));
    $("#nOn").addEventListener("click", () => { d.enabled = !d.enabled; drawNotifySettings(); });
    const sched = () => {
      if (k === "remind" || k === "conti_remind") d.schedule = [0, 1].filter((i) => $(`[data-sc-on="${i}"] [aria-pressed=true]`)?.dataset.v === "1").map((i) => ({ days: +$(`[data-sc-days="${i}"]`).value, hour: +$(`[data-sc-hour="${i}"]`).value }));
      if (k === "trainee" || k === "prayer_new") d.schedule = { dow: +$("#scDow").value, hour: +$("#scHour").value };
      if (k === "prayer_remind") d.schedule = { days: $$("#scDays [aria-pressed=true]").map((b) => +b.dataset.day), hour: +$("#scHour").value };
      if (k === "birthday_soon" || k === "conti_open") d.schedule = { days: +$("#scBd").value, hour: +$("#scHour").value };
      if (k === "birthday_today") d.schedule = { hour: +$("#scHour").value };
    };
    // 4.2.6 체크박스 → 칩 두 개 (보내요 · 안 보내요)
    $$("[data-sc-on] button").forEach((b) => b.addEventListener("click", () => { b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); sched(); drawNotifySettings(); }));
    $$("[data-sc-days], [data-sc-hour], #scDow, #scHour, #scBd").forEach((el) => el.addEventListener("change", () => { sched(); drawNotifySettings(); }));
    $$("#scDays [data-day]").forEach((b) => b.addEventListener("click", () => { b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); sched(); drawNotifySettings(); }));
    $("#nsReset").addEventListener("click", () => { d.title = NDEF[k][0]; d.body = NDEF[k][1]; drawNotifySettings(); });
    $("#nsTest").addEventListener("click", async (e) => {
      if (!d.title.trim()) return toast("제목을 적어 주세요");
      e.currentTarget.disabled = true;
      try { const r = await api("/api/notify", { kind: "test", test_kind: k, title: d.title, body: d.body });
        toast(r.noPushReady ? "알림함에 넣었어요 (푸시 키 설정 필요)" : r.pushed ? "내 기기로 테스트 알림을 보냈어요" : "알림함에 넣었어요. 이 계정으로 알림을 켠 기기가 없어서 푸시는 안 갔어요", 4500); }
      catch (err) { toast(err.message, 4000); }
      if ($("#nsTest")) $("#nsTest").disabled = false;
    });
    $("#nsSave").addEventListener("click", async () => {
      if (!d.title.trim()) return toast("제목을 적어 주세요");
      if ((k === "remind" || k === "conti_remind") && d.enabled && !d.schedule.length) return toast("보내는 때를 하나 이상 골라 주세요");
      if (k === "prayer_remind" && d.enabled && !d.schedule.days.length) return toast("요일을 하나 이상 골라 주세요");
      if ((k === "remind" || k === "conti_remind") && d.schedule.length === 2 && d.schedule[0].days === d.schedule[1].days && d.schedule[0].hour === d.schedule[1].hour) return toast("두 번이 같은 때예요. 다르게 골라 주세요");
      const { error } = await sb.from("notify_settings").upsert({ kind: k, enabled: d.enabled, title: d.title.trim(), body: d.body.trim(), schedule: d.schedule ?? null });
      if (error) return toast("저장하지 못했어요: " + error.message, 4000);
      toast(`${NOTIFY_NAME[k]} 설정을 저장했어요`); NV.draft = null; if (k === "notice") NV.noticeSetting = null; drawNotifySettings();
    });
  }

  async function drawNotifyLog() {
    const { data } = await sb.from("notifications").select("*").order("created_at", { ascending: false }).limit(60);
    const list = data || [];
    const reads = list.length ? (await sb.from("notification_inbox").select("notification_id, read_at").in("notification_id", list.map((n) => n.id))).data || [] : [];
    $("#nBody").innerHTML = `<p class="lead x-m0">최근 60개. 푸시 = 휴대폰으로 간 사람, 알림함 = 앱 안 알림 목록에 남은 사람이에요.</p>
      <section class="panel"><div class="sentlist">${list.map((n) => `<div><span class="h">${kindTag(n.kind)}<b>${esc(n.title)}</b><span class="small muted">${fmtDateTime(n.created_at)}</span></span>
          ${n.body ? `<span class="small">${esc(n.body)}</span>` : ""}
          <span class="small muted">${esc(n.target_label || "")} · 푸시 ${n.pushed}명 · 알림함 ${n.recipients}명 · 읽음 ${reads.filter((r) => r.notification_id === n.id && r.read_at).length}명${n.created_by ? " · " + esc(memberName(n.created_by)) : " · 자동"}</span></div>`).join("")
        || `<span class="small muted">아직 보낸 알림이 없어요.</span>`}</div></section>`;
  }


  // ---------------------------------------------------------------- 바탕에 등록 (알림 메뉴 · 설정 › 알림)
  notifyTab("settings", "알림 설정", () => nav("settings/notify"), { at: 30 });
  notifyTab("log", "보낸 기록", () => drawNotifyLog(), { at: 40 });
  AD.page("notify", renderNotify);
  AD.card("notifyCard", { cat: "notify", at: 10, name: "알림마다 켜기 · 문구 · 보내는 때 · 다시 보내기 경고", html: () => `<div class="x-col x-g16" id="nBody"></div>`, bind: () => drawNotifySettings() });
  // 다른 파일이 쓰는 것
  AD.keep("NV", NV, ["tab", "sel"]);   // 4.3.5.1 assets/admin.js에서 (새로고침해도 공지 · 알림 탭 기억)
  Object.assign(AD, { notifyTab, warnHours, NV, NDEF, hourLabel, nfill, renderNotify, drawNotifySettings });
})();
