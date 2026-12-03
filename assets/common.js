// 공통 유틸 — config.js, supabase-js 다음에 불러옵니다.
(function () {
  const cfg = window.APP_CONFIG;
  window.sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  window.$ = (sel, root = document) => root.querySelector(sel);
  window.$$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  window.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // 026: 찾기 — 띄어쓰기 · 대소문자 무시 + 초성 (ㅁㅇㅇㅇㅂ → 마음의 예배, 섞어서 마ㅇㅇ도). 쌍자음(ㄲ ㄸ ㅃ ㅆ ㅉ)은 따로
  //   KO.match(이름, 찾는 말) → true/false · KO.norm(문자열) · KO.has(찾는 말이 있는지)
  window.KO = (() => {
    const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
    const norm = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, "");
    const isCho = (c) => CHO.includes(c);
    const choOf = (c) => { const n = c.charCodeAt(0) - 0xac00; return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : null; };
    function match(hay, q) {
      const Q = norm(q); if (!Q) return true;
      const H = norm(hay); if (!H) return false;
      if (![...Q].some(isCho)) return H.includes(Q);
      const qa = [...Q], ha = [...H];
      for (let i = 0; i + qa.length <= ha.length; i++) {
        let ok = true;
        for (let j = 0; j < qa.length; j++) { const a = qa[j], b = ha[i + j]; if (a === b || (isCho(a) && choOf(b) === a)) continue; ok = false; break; }
        if (ok) return true;
      }
      return false;
    }
    return { norm, match, has: (q) => !!norm(q) };
  })();

  window.toast = (msg, ms = 2600) => {
    document.querySelectorAll(".toast").forEach((t) => t.remove());
    const el = document.createElement("div");
    el.className = "toast"; el.setAttribute("role", "status"); el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
  };

  // ---------- 날짜 (한국 시간 기준) ----------
  const TZ = BRAND.tz;
  window.fmtDate = (iso, opt = {}) => {
    if (!iso) return "";
    const d = typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + "T00:00:00+09:00") : new Date(iso);
    return d.toLocaleString("ko-KR", { timeZone: TZ, month: "numeric", day: "numeric", ...opt });
  };
  window.fmtDateTime = (iso) => fmtDate(iso, { weekday: "short", hour: "numeric", minute: "2-digit" });
  window.todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
  window.addDays = (iso, n) => {
    const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const dow = (iso) => new Date(iso + "T00:00:00Z").getUTCDay();
  window.dowOf = dow;
  // v41.6 정기 예배 요일 · 이름 (team_settings.worship_dow · worship_name — loadSettings가 채움, 기본 주일)
  //  한 주 줄(team_meetings.meeting_date) = 예배 전날. 함수 이름의 'Saturday' · 'sunday'는 예전 이름 그대로 (= 주 줄 · 예배일)
  window.WK = { dow: 0, name: "주일" };
  const rowDow = () => (WK.dow + 6) % 7;
  window.nextSaturday = () => {
    const t = todayISO();
    return addDays(t, ((rowDow() - dow(t) + 7) % 7) || 7);
  };
  // 오늘이 주 줄 요일(예배 전날)이면 오늘, 아니면 다가오는 그 요일
  window.upcomingSaturday = (iso = todayISO()) => addDays(iso, (rowDow() - dow(iso) + 7) % 7);
  // 오늘이 주 줄 요일이면 오늘, 아니면 지난 그 요일
  window.lastSaturday = (iso = todayISO()) => addDays(iso, -((dow(iso) - rowDow() + 7) % 7));
  // 그날이거나 다가오는 예배일
  window.nextWorship = (iso = todayISO()) => addDays(iso, (WK.dow - dow(iso) + 7) % 7);
  // 주 줄 요일 이름 ('토요일')
  window.rowDayName = () => "일월화수목금토"[rowDow()] + "요일";
  window.md = (iso) => { const [, m, d] = iso.split("-"); return `${+m}/${+d}`; };
  // 11/21 (토)
  window.mdw = (iso) => `${md(iso)} (${["주일", "월", "화", "수", "목", "금", "토"][dow(iso)]})`;
  // 그 달의 주일 목록 (monthISO = "YYYY-MM-01")
  window.sundaysOf = (monthISO) => {
    const out = []; let d = monthISO;
    while (dow(d) !== WK.dow) d = addDays(d, 1);
    while (d.slice(0, 7) === monthISO.slice(0, 7)) { out.push(d); d = addDays(d, 7); }
    return out;
  };
  // 그 달의 토요일 목록
  window.saturdaysOf = (monthISO) => {
    const out = []; let d = monthISO;
    while (dow(d) !== rowDow()) d = addDays(d, 1);
    while (d.slice(0, 7) === monthISO.slice(0, 7)) { out.push(d); d = addDays(d, 7); }
    return out;
  };
  window.monthOf = (iso) => iso.slice(0, 8) + "01";
  window.addMonths = (monthISO, n) => {
    const [y, m] = monthISO.split("-").map(Number);
    const t = new Date(Date.UTC(y, m - 1 + n, 1));
    return t.toISOString().slice(0, 10);
  };
  window.monthLabel = (monthISO) => `${+monthISO.slice(5, 7)}월`;
  window.dday = (iso) => {
    const n = Math.round((+new Date(iso) - +new Date(todayISO())) / 86400000);
    return n > 0 ? `D-${n}` : n === 0 ? "오늘 마감" : "마감 지남";
  };

  // ---------- 시간 ----------
  // "19:00:00" → "19:00"
  window.hm = (t) => (t ? String(t).slice(0, 5) : "");
  window.timeRange = (a, b) => (a ? `${hm(a)}${b ? "–" + hm(b) : ""}` : "");
  window.toMin = (t) => { const [h, m] = hm(t).split(":").map(Number); return h * 60 + m; };
  window.fromMin = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  // 기본 시간 (설정 표가 아직 없으면 이 값)
  window.DEFAULT_TIMES = { sat_practice_start: "11:00", sat_practice_end: "13:30", sunday_start: "09:00", sunday_end: "12:30" };
  // 038: 운영 목록 기본값 (설정이 비어 있을 때 · 공개판 중립 값). 우리 팀 값은 DB(migration_038)에
  window.DEFAULT_LISTS = {
    reason_tags: ["직장", "학업·시험", "가족 일정", "건강", "여행", "다른 섬김"],
    remove_reasons: ["졸업·이동", "본인 요청", "기타"],
    exit_reasons: [{ code: "military", label: "군입대", back: 2, away: "복무", away_label: "군복무 중" }, { code: "abroad", label: "유학" }, { code: "move", label: "이사·이직" }, { code: "etc", label: "기타" }],
    streak_limit: 5,
  };
  /** @type {any} */
  let settingsCache = null;
  window.loadSettings = async (force = false) => {
    if (settingsCache && !force) return settingsCache;
    const [{ data }, pk, oc, ac] = await Promise.all([sb.from("team_settings").select("*").eq("id", 1).maybeSingle(),
      window.PROCK ? sb.from("proc_kinds").select("*").order("sort_order") : { data: null, error: null },
      window.PROCK ? sb.from("occasions").select("*").order("sort_order") : { data: null, error: null },
      sb.from("activity_types").select("*").order("sort_order")]);
    if (ac?.error) console.error("migration_041을 실행했는지 확인해 주세요.", ac.error);
    window.PRODUCTS?.setFeatures(data?.features);   // 4.2.8 제품 안 스위치 (섬김 등) — ACT보다 먼저
    ACT.set(ac?.error ? null : ac?.data);
    // v41.6 정기 예배 요일 · 이름
    WK.dow = Number.isInteger(data?.worship_dow) ? data.worship_dow : 0;
    WK.name = data?.worship_name || "주일";
    if (pk?.error) console.error("migration_039을 실행했는지 확인해 주세요.", pk.error);
    settingsCache = { ...DEFAULT_TIMES, rec_order: ["skill", "balance", "consecutive", "gender"], rec_basis: "month", ...(data || {}) };
    if (!settingsCache.rec_order.includes("gender")) settingsCache.rec_order = [...settingsCache.rec_order, "gender"];
    // 038: 목록 값 (비어 있으면 기본값)
    for (const k of Object.keys(DEFAULT_LISTS)) if (settingsCache[k] == null || (Array.isArray(settingsCache[k]) && !settingsCache[k].length)) settingsCache[k] = JSON.parse(JSON.stringify(DEFAULT_LISTS[k]));
    REASON_TAGS.splice(0, REASON_TAGS.length, ...settingsCache.reason_tags);
    window.PROCK?.set(pk?.data, settingsCache.flow_default, oc?.error ? null : oc?.data);   // v40: 예배 진행곡 종류 · 기본 순서 · v41.1: 정기 특별순서
    settingsCache.proc_kinds_all = pk?.data || null;
    settingsCache.occasions_all = oc?.error ? null : oc?.data || null;
    settingsCache.activity_all = ac?.error ? null : ac?.data || null;
    return settingsCache;
  };
  // 토요 연습 / 주일 시간: 그날 바꾼 시간이 있으면 그것, 없으면 기본 시간
  window.satTime = (row, st) => [row?.practice_start || st.sat_practice_start, row?.practice_end || st.sat_practice_end];
  window.sunTime = (svc, st) => [svc?.start_time || st.sunday_start, svc?.end_time || st.sunday_end];

  // ---------- 사역 연습 가능 시간 ----------
  // 후보 날짜: 골라 둔 날짜(poll_dates)가 있으면 그것, 없으면 poll_from ~ poll_to
  window.pollDays = (mi) => {
    if (mi?.poll_dates?.length) return [...mi.poll_dates].sort();
    const out = [];
    for (let d = mi?.poll_from; d && mi.poll_to && d <= mi.poll_to; d = addDays(d, 1)) out.push(d);
    return out;
  };
  // 하루 안의 30분 칸 시작 시각
  window.pollTimes = (mi) => {
    const out = [];
    for (let t = toMin(mi.poll_day_start); t < toMin(mi.poll_day_end); t += 30) out.push(fromMin(t));
    return out;
  };
  window.GENDER = { m: "남", f: "여" };
  // ---------- 생일 (016 · 양력) ----------
  // 다가오는 생일: { date: 올해 또는 내년 생일, days: 오늘부터 며칠 } · 2/29는 평년이면 2/28
  window.nextBirthday = (birth, today = todayISO()) => {
    if (!birth) return null;
    const md2 = birth.slice(5, 10);
    const on = (y) => { const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; return `${y}-${md2 === "02-29" && !leap ? "02-28" : md2}`; };
    let y = +today.slice(0, 4), d = on(y);
    if (d < today) d = on(++y);
    return { date: d, days: Math.round((+new Date(d + "T00:00:00Z") - +new Date(today + "T00:00:00Z")) / 864e5), age: y - +birth.slice(0, 4) };
  };
  window.birthLabel = (birth) => (birth ? `${+birth.slice(0, 4)}. ${+birth.slice(5, 7)}. ${+birth.slice(8, 10)}` : "");
  window.GIFT = { true: "참여", false: "미참여", null: "미정" };

  // ---------- 출석 ----------
  window.ATT = { present: "출석", late: "지각", absent: "결석" };
  // v41.2: 정기 활동 (activity_types) — 이름 · 짧은 이름 · 요일(예배 기준 며칠 전) · 대상 · 하는 일
  //   loadSettings가 표를 읽어 다시 채워요. 기본 3개(practice · meeting · rehearsal)는 전용 동작, 그 밖(v41.3)은 범용 활동
  //   범용 활동: 주기(rule) · 요일 · 기본 시간 · 대상 · 열림 확인(has_status) · 주마다 시간 · 취소 · 열림 = activity_days
  //   j(code, "을" | "이" | "은" | "과" | "으로", 짧게?) = 이름 + 받침에 맞는 조사
  const ACT_DEFAULT = [
    { code: "practice", name: "연습", short: "연습", offset_days: -1, target: "lineup", sort_order: 1 },
    { code: "meeting", name: "팀모임", short: "모임", offset_days: -1, target: "all", sort_order: 2 },
    { code: "rehearsal", name: "예배 리허설", short: "리허설", offset_days: 0, target: "lineup", sort_order: 3 },
  ];
  const JOSA2 = { 을: ["을", "를"], 이: ["이", "가"], 은: ["은", "는"], 과: ["과", "와"], 으로: ["으로", "로"] };
  window.ACT = {
    rows: [],
    set(rows) {
      const got = (rows && rows.length ? rows : ACT_DEFAULT).filter((r) => r.active !== false);
      // 저장 구조가 아는 3개는 늘 있어야 해요 (표에 빠져 있으면 기본값)
      ACT_DEFAULT.forEach((d) => { if (!got.some((r) => r.code === d.code)) got.push(d); });
      ACT.rows = got.slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    },
    row: (c) => ACT.rows.find((r) => r.code === c) || ACT_DEFAULT.find((r) => r.code === c) || { code: c, name: c, short: c, offset_days: 0 },
    n: (c) => ACT.row(c).name,
    s: (c) => ACT.row(c).short || ACT.row(c).name,
    j(c, jo, short) {
      const w = short ? ACT.s(c) : ACT.n(c), ch = w.charCodeAt(w.length - 1) - 0xac00;
      const jong = ch >= 0 && ch <= 11171 ? ch % 28 : (/[0-9a-z]$/i.test(w) ? 1 : 0);
      const [a, b] = JOSA2[jo] || [jo, jo];
      return w + (jo === "으로" ? (jong && jong !== 8 ? a : b) : jong ? a : b);
    },
    // 그 주 토요일 줄(team_meetings.meeting_date) 기준 날짜 — 예배(토요일 + 1) + offset
    date: (c, sat) => addDays(sat, 1 + (ACT.row(c).offset_days ?? 0)),
    base: (c) => ACT_DEFAULT.some((d) => d.code === c),
    // v41.5 그 활동 요일 한 글자 ('토') — 예배 요일 + offset
    dc: (c) => "일월화수목금토"[(((window.WK?.dow ?? 0) + (ACT.row(c).offset_days ?? 0)) % 7 + 7) % 7],
    // v41.3 범용 활동
    generic: () => ACT.rows.filter((r) => !ACT.base(r.code)),
    // 그 주(토요일 줄)에 주기가 맞는지 — 예배 날짜(토요일 + 1) 기준
    hits: (c, sat) => (ACT.base(c) ? true : !!window.PROCK?.hits(ACT.row(c).rule || { type: "weekly" }, addDays(sat, 1))),
    day: (row, c) => (row?.activity_days || []).find((x) => x.kind === c) || null,
    // 범용 활동의 그 주 상태: off(주기 아님) · cancel(취소) · yes · no · tbd(열림 확인을 켠 활동만)
    state(row, c, sat) {
      if (!ACT.hits(c, sat)) return "off";
      const d = ACT.day(row, c);
      if (d?.cancelled) return "cancel";
      return ACT.row(c).has_status ? d?.status || "tbd" : "yes";
    },
    time(row, c) { const d = ACT.day(row, c), r = ACT.row(c); return [d?.start_time || r.start_time || null, d?.end_time || r.end_time || null]; },
    // v41.4 섬김 응답을 받는 새 활동 (그 주에 주기가 맞는 것)
    //  4.2.8 섬김을 끄면 응답 · 배치 조건이 없어요
    asks: (sat) => (window.PRODUCTS && !PRODUCTS.on("ops.serve") ? [] : ACT.generic().filter((r) => r.asks_response && ACT.hits(r.code, sat))),
    // 가능해야 배치하는 새 활동
    needs: (sat) => (window.PRODUCTS && !PRODUCTS.on("ops.serve") ? [] : ACT.generic().filter((r) => r.asks_response && r.serve_required && ACT.hits(r.code, sat))),
    // 4.2.8 그 활동 대상이 팀원 전체인지 (팀모임 · '팀원 전체' 활동 · 섬김을 끄면 전부)
    all: (c) => c === "meeting" || (window.PRODUCTS && !PRODUCTS.on("ops.serve")) || (!ACT.base(c) && ACT.row(c).target === "all"),
    // 한 주 응답 칸: 토요 연습 · 새 활동 · 주일 (날짜순) — kind = availability.kind
    slots(sun) {
      const sat = addDays(sun, -1), rank = (k) => (k === "sat_practice" ? 0 : k === "sunday" ? 2 : 1);
      // date = 저장 날짜(토요 연습은 예배 전날 줄), day = 그 활동 날짜(보이는 날짜 · 순서)
      return [{ date: sat, day: ACT.date("practice", sat), kind: "sat_practice", sun }, ...ACT.asks(sat).map((r) => ({ date: ACT.date(r.code, sat), day: ACT.date(r.code, sat), kind: r.code, sun })), { date: sun, day: sun, kind: "sunday", sun }]
        .sort((a, b) => a.day.localeCompare(b.day) || rank(a.kind) - rank(b.kind));
    },
  };
  ACT.set(null);
  // 038: 결석 · 불참 사유 칩 — 설정(team_settings.reason_tags)에서. loadSettings가 같은 배열을 채워요
  window.REASON_TAGS = [];
  window.MEETING = { yes: "있음", no: "없음", tbd: "미정" };

  // ---------- 수습 일정 ----------
  // n주차 토요일 = 시작일 + 7×(n−1) + (n주차 이전·당일에 시작된 연기 주 수 합)×7
  // postpones: [{ from_week, weeks }]
  window.traineeWeekSat = (start, n, postpones = []) => {
    const shift = postpones.filter((p) => p.from_week <= n).reduce((s, p) => s + p.weeks, 0);
    return addDays(start, 7 * (n - 1 + shift));
  };
  // { week: 0 시작 전 · 1~N · N+1 완료, paused: 연기로 쉬는 중, resume: 다시 시작하는 날 } — N = 그 공고의 주 수 (4.3.3.3, 없으면 5)
  window.traineeState = (start, postpones = [], weeks = 5) => {
    if (!start) return { week: 0, paused: false };
    const today = todayISO(), N = Math.max(1, weeks | 0);
    let week = 0;
    for (let n = 1; n <= N; n++) if (traineeWeekSat(start, n, postpones) <= today) week = n;
    if (week === 0) return { week: 0, paused: false, resume: traineeWeekSat(start, 1, postpones) };
    const weekEnd = addDays(traineeWeekSat(start, week, postpones), 7);
    if (today < weekEnd) return { week, paused: false };
    if (week === N) return { week: N + 1, paused: false };
    return { week, paused: true, nextWeek: week + 1, resume: traineeWeekSat(start, week + 1, postpones) };
  };
  window.traineeWeek = (start, postpones = [], weeks = 5) => traineeState(start, postpones, weeks).week;
  // 4.3.3.3 수습 단계 설정(posting_stages.config) → 빠진 값은 공개판 중립 기본으로 채워요 (migration_054 설명)
  //  items[n] = { week, title, desc, plan, leader_note, template_code } · fields = 주마다 남길 기록 칸
  //  기록 칸 key가 아래 넷이면 trainee_weeks의 그 칸, 나머지는 trainee_weeks.values에 들어가요
  window.TRAINEE_COLS = { sat_attended: "check", sun_attended: "check", leader_id: "person", note: "memo" };
  window.TRAINEE_FIELDS_DEFAULT = [{ key: "leader_id", label: "기록 리더", kind: "person" }, { key: "note", label: "주간 기록", kind: "memo", hint: "이번 주 이야기를 짧게 남겨 주세요" }];
  window.traineePlan = (cfg) => {
    const c = cfg && typeof cfg === "object" ? cfg : {};
    const weeks = Math.min(26, Math.max(1, parseInt(String(c.weeks), 10) || 4));
    const given = Array.isArray(c.items) ? c.items : [];
    const items = Array.from({ length: weeks }, (_, i) => {
      const x = given.find((g) => +g.week === i + 1) || {};
      return { week: i + 1, title: x.title || `${i + 1}주차`, desc: x.desc || "", plan: x.plan || "", leader_note: x.leader_note || "", template_code: x.template_code || "" };
    });
    const fields = (Array.isArray(c.fields) && c.fields.length ? c.fields : TRAINEE_FIELDS_DEFAULT)
      .filter((f) => f && f.key && ["attend", "check", "person", "memo"].includes(f.kind)).map((f) => ({ ...f, label: f.label || "기록" }));
    const ws = ["practice", "service", "monday"].includes(c.week_start) ? c.week_start : "practice";
    const sr = c.service_row && (c.service_row.title || c.service_row.sub) ? { title: c.service_row.title || "", sub: c.service_row.sub || "" } : null;
    return { weeks, week_start: ws, items, fields, remind: c.remind !== false, service_row: sr };
  };
  // 수습 주를 시작하는 요일의 다음 날짜 (연습 날 = 주 줄 요일 · 예배 날 · 월요일)
  window.traineeStartDay = (ws) => {
    const t = todayISO(), want = ws === "service" ? WK.dow : ws === "monday" ? 1 : rowDow();
    return addDays(t, ((want - dow(t) + 7) % 7) || 7);
  };
  window.traineeStartDayName = (ws) => "일월화수목금토"[ws === "service" ? WK.dow : ws === "monday" ? 1 : rowDow()] + "요일";
  // 그 주(시작일부터 7일) 안의 주 줄 날짜 (연습 · 모임 출석이 걸린 날)
  window.traineeRowIn = (s) => addDays(s, (rowDow() - dow(s) + 7) % 7);

  // ---------- 포지션 ----------
  let positionsCache = null;
  window.loadPositions = async (force = false) => {
    if (positionsCache && !force) return positionsCache;
    const { data, error } = await sb.from("positions").select("*").order("sort_order");
    if (error) throw error;
    // 4.4.6: 숨긴 포지션(active false)은 고르기 목록에서 빼요 · 이름(positionName · POS_SHORT)은 모두에서 찾음 · 설정 카드는 window.__posAll
    window.__posAll = data;
    positionsCache = data.filter((p) => p.active !== false);
    for (const k of Object.keys(POS_SHORT)) delete POS_SHORT[k];
    for (const p of data) POS_SHORT[p.code] = p.short_name || p.name;
    return positionsCache;
  };
  window.positionName = (code) => (window.__posAll || positionsCache)?.find((p) => p.code === code)?.name ?? code ?? "";
  // 038: 짧은 이름 — positions.short_name(없으면 이름). loadPositions가 채워요 · 표에 없는 코드는 코드 그대로 (positionName과 같게)
  window.POS_SHORT = new Proxy({}, { get: (t, k) => (k in t || typeof k !== "string" || k === "then" ? t[k] : k) });

  // ---------- 로그인 ----------
  // 로그인 뒤 돌아올 곳 (015: 알림을 눌렀는데 로그인이 풀려 있던 경우 그 화면으로)
  const here = () => encodeURIComponent(location.pathname.replace(/^.*\//, "/") + location.hash);
  window.safeNext = (v) => { v = String(v || ""); return /^\/(me|admin)\.html(#[A-Za-z0-9:_.\/-]{0,120})?$/.test(v) ? v : null; };
  window.requireMember = async ({ admin = false } = {}) => {
    const back = here();   // 화면이 주소를 정리하기 전에 기억 (알림 주소의 항목 부분까지)
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { location.replace(`login.html?next=${back}`); return null; }
    const { data: me } = await sb.from("members").select("*").eq("id", session.user.id).maybeSingle();
    if (!me || !me.is_active) { await sb.auth.signOut(); location.replace("login.html?denied=1"); return null; }
    if (me.must_change_password) { location.replace(`login.html?change=1&next=${back}`); return null; }
    if (admin && me.role !== "admin") { location.replace("me.html"); return null; }
    return { session, me };
  };
  window.logout = async () => { await sb.auth.signOut(); location.replace("login.html"); };

  // ---------- 안내 문구 ----------
  // 템플릿의 [대괄호] 자리를 아는 값으로 채움. 모르는 자리는 그대로 둠.
  window.fillTemplate = (body, v = {}) => {
    const map = {
      "이름": v.name,
      "면접 일시": v.interviewAt ? fmtDateTime(v.interviewAt) : null,
      "면접 장소": v.interviewPlace,
      "수습 시작일": v.traineeStart ? fmtDate(v.traineeStart, { weekday: "short" }) : null,
      "사이트 주소": location.origin + "/login.html",
      "아이디": v.email,
      "임시 비밀번호": v.tempPassword,
    };
    return body.replace(/\[([^\]]+)\]/g, (m, key) => (map[key] ? map[key] : m));
  };

  window.copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch {}
      ta.remove(); return ok;
    }
  };

  // ---------- 아이콘 ----------
  const P = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  window.ICON = {
    home: `<svg viewBox="0 0 24 24" ${P}><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>`,
    check: `<svg viewBox="0 0 24 24" ${P}><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 9h18M8.5 14.5l2.5 2.5 4.5-5"/></svg>`,
    table: `<svg viewBox="0 0 24 24" ${P}><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 9v12"/></svg>`,
    user: `<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>`,
    pray: `<svg viewBox="0 0 24 24" ${P}><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/><path d="M12 11v5M9.5 13.5h5"/></svg>`,
    bell: `<svg viewBox="0 0 24 24" ${P}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>`,
    download: `<svg viewBox="0 0 24 24" ${P}><path d="M12 3v12M7 10l5 5 5-5M4 19h16"/></svg>`,
    music: `<svg viewBox="0 0 24 24" ${P}><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>`,
    share: `<svg viewBox="0 0 24 24" ${P}><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>`,
  };

  // ---------- 013: 앱(홈 화면에 추가) · 푸시 알림 ----------
  const UA = navigator.userAgent || "";
  const b64ToBytes = (s) => {
    const pad = "=".repeat((4 - (s.length % 4)) % 4);
    const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
  };
  window.PWA = {
    isStandalone: () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
    platform: () => (/iphone|ipad|ipod/i.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) ? "ios" : /android/i.test(UA) ? "android" : "desktop",
    // 카카오톡 등 앱 안 브라우저: 설치·알림이 안 됨
    inApp: () => /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|Line\/|DaumApps/i.test(UA),
    pushSupported: () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
    async register() {
      if (!("serviceWorker" in navigator)) return null;
      try { return await navigator.serviceWorker.register("/sw.js"); } catch { return null; }
    },
    async subscription() {
      if (!PWA.pushSupported()) return null;
      const reg = await navigator.serviceWorker.getRegistration("/");
      return reg ? reg.pushManager.getSubscription() : null;
    },
    // on · off · denied · install(아이폰: 홈 화면 앱에서만) · inapp · unsupported
    async state() {
      if (PWA.inApp()) return "inapp";
      if (PWA.platform() === "ios" && !PWA.isStandalone()) return "install";
      if (!PWA.pushSupported()) return "unsupported";
      if (Notification.permission === "denied") return "denied";
      const sub = await PWA.subscription();
      if (!sub) return "off";
      // 이 기기 구독이 지금 계정으로 저장돼 있는지 (다른 계정에서 켰던 기기일 수 있음)
      const { data } = await sb.from("push_subscriptions").select("endpoint").eq("endpoint", sub.endpoint).maybeSingle();
      return data ? "on" : "off";
    },
    async enable() {
      const reg = (await PWA.register()) || (await navigator.serviceWorker.ready);
      const perm = await Notification.requestPermission();
      if (perm !== "granted") throw new Error(perm === "denied" ? "알림이 차단돼 있어요. 휴대폰 설정에서 이 앱의 알림을 허용해 주세요." : "알림을 허용해야 받을 수 있어요.");
      const r = await fetch("/api/push-key");
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.key) throw new Error(j.error || "알림 키를 불러오지 못했어요. 리더에게 알려 주세요.");
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(j.key) });
      const k = sub.toJSON().keys || {};
      const { error } = await sb.rpc("save_push_subscription", { p_endpoint: sub.endpoint, p_p256dh: k.p256dh, p_auth: k.auth, p_ua: UA.slice(0, 300) });
      if (error) throw new Error("알림을 켜지 못했어요. 다시 시도해 주세요.");
      return true;
    },
    async disable() {
      const sub = await PWA.subscription();
      if (!sub) return;
      await sb.rpc("remove_push_subscription", { p_endpoint: sub.endpoint });
      try { await sub.unsubscribe(); } catch {}
    },
  };
  window.NOTIFY_KIND = { open: "응답", minopen: "응답", poll: "연습", remind: "마감", lineup: "배치", practice: "연습", apply: "지원", trainee: "수습", notice: "공지", message: "안내", prayer: "기도", birthday: "생일", conti: "콘티" };

  // ---------- 013: 배치표 표 (보기 · 이미지 저장) ----------
  //  row = { date: "9월 6일", sub: "ONE STEP" | "", green: 사역 줄, cells: { leader: [{ n, b, me }], singer: [...], key_main, ... } }
  //  b = 싱어 리더·밴드 마스터(굵게), 칸이 비면 X
  // 4.4.6: 칸 = 포지션 표(순서 · 짧은 이름) — 표를 아직 못 읽었으면 처음 8개
  const LCOLS_DEF = [["leader", "인도"], ["singer", "싱어"], ["key_main", "메인"], ["key_second", "세컨"], ["e_guitar", "일렉"], ["bass", "베이스"], ["drum", "드럼"], ["acoustic", "어쿠스틱"]];
  const lcolsAll = () => (window.__posAll?.length ? window.__posAll.map((p) => [p.code, p.short_name || p.name]) : LCOLS_DEF);
  // 021: 선택 포지션(기본 인원 0 · 숨긴 포지션)은 그 표에 한 명이라도 있을 때만 칸을 만듦
  const optional = (k) => { const p = window.__posAll?.find((x) => x.code === k); return p ? p.base_count === 0 || p.active === false : k === "acoustic"; };
  const colsOf = (rows) => lcolsAll().filter(([k]) => !optional(k) || rows.some((r) => (r.cells[k] || []).length));
  const korDate = (iso) => `${+iso.slice(5, 7)}월 ${+iso.slice(8, 10)}일`;
  // 019: 한 칸에 5명 이상(싱어 5~6명)이면 두 줄로 나눠 칸이 너무 넓어지지 않게
  const cellLines = (list) => (list.length > 4 ? [list.slice(0, Math.ceil(list.length / 2)), list.slice(Math.ceil(list.length / 2))] : [list]);
  window.LTABLE = {
    get COLS() { return lcolsAll(); },
    colsOf,
    korDate,
    cellLines,
    html(rows) {
      const LCOLS = colsOf(rows);
      const one = (x) => `<span class="${x.b ? "b" : ""} ${x.me ? "me" : ""}">${esc(x.n)}</span>`;
      const cell = (list) => list.length ? cellLines(list).map((ln) => ln.map(one).join(" ")).join("<br>") : `<span>X</span>`;
      return `<div class="lt-wrap"><table class="lt"><thead><tr><th class="lt-d"></th>${LCOLS.map(([, l]) => `<th>${l}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((r) => `<tr class="${r.green ? "g" : ""}"><th class="lt-d" scope="row">${esc(r.date)}${r.sub ? `<br><span>${esc(r.sub)}</span>` : ""}</th>
          ${LCOLS.map(([k]) => `<td>${cell(r.cells[k] || [])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    },
    // 보내 준 표 모양 그대로 PNG로 (2배 해상도)
    async png(rows, title) {
      const LCOLS = colsOf(rows);
      const FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      const allText = (title || "") + rows.map((r) => r.date + r.sub + Object.values(r.cells).flat().map((x) => x.n).join("")).join("") + "인도싱어메인세컨일렉베이스드럼어쿠스틱X" + LCOLS.map(([, l]) => l).join("") + (window.BRAND?.name || "");
      try { await Promise.all([500, 700, 800].map((w) => document.fonts.load(`${w} 19px "Pretendard Variable"`, allText))); } catch {}
      const S = 2, FS = 19, PX = 18, PY = 16, LH = 26, GAP = 9, M = 22;
      const cv = document.createElement("canvas"), g = cv.getContext("2d");
      const font = (w, size = FS) => `${w} ${size}px ${FONT}`;
      const tw = (t, w) => { g.font = font(w); return g.measureText(t).width; };
      const lineW = (ln) => ln.reduce((s, x, i) => s + tw(x.n, x.b ? 800 : 500) + (i ? GAP : 0), 0);
      const cellW = (list) => list.length ? Math.max(...cellLines(list).map(lineW)) : tw("X", 500);
      const widths = [Math.max(120, ...rows.map((r) => Math.max(tw(r.date, 800), r.sub ? tw(r.sub, 800) : 0) + PX * 2)),
        ...LCOLS.map(([k, l]) => Math.max(tw(l, 700), ...rows.map((r) => cellW(r.cells[k] || []))) + PX * 2)];
      const linesOf = (r) => Math.max(r.sub ? 2 : 1, ...LCOLS.map(([k]) => cellLines(r.cells[k] || []).length));
      const rowH = rows.map((r) => linesOf(r) * LH + PY * 2), headH = LH + PY * 2;
      const titleH = title ? 44 : 0;
      const W = Math.ceil(widths.reduce((a, b) => a + b, 0) + M * 2), H = Math.ceil(M * 2 + titleH + headH + rowH.reduce((a, b) => a + b, 0));
      cv.width = W * S; cv.height = H * S; g.scale(S, S);
      g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, W, H);
      g.textBaseline = "middle";
      if (title) {
        g.fillStyle = BRAND.col("#17092E"); g.font = font(800, 22); g.fillText(title, M + 2, M + 14);
        const tx = M + 2 + g.measureText(title).width + 10;
        g.fillStyle = "#6B7684"; g.font = font(500, 15); g.fillText(BRAND.name, tx, M + 16);
      }
      const x0 = M, y0 = M + titleH;
      const xs = widths.reduce((acc, w) => acc.concat(acc[acc.length - 1] + w), [x0]);
      // 배경: 헤더 줄 + 날짜 열
      g.fillStyle = "#EAF2FB";
      g.fillRect(x0, y0, xs[xs.length - 1] - x0, headH);
      g.fillRect(x0, y0, widths[0], headH + rowH.reduce((a, b) => a + b, 0));
      // 글자
      g.fillStyle = BRAND.col("#17092E"); g.font = font(700);
      LCOLS.forEach(([, l], i) => g.fillText(l, xs[i + 1] + PX, y0 + headH / 2));
      let y = y0 + headH;
      rows.forEach((r, ri) => {
        const h = rowH[ri], color = r.green ? "#4E9A6A" : BRAND.col("#17092E");
        g.fillStyle = color; g.font = font(800);
        if (r.sub) { g.fillText(r.date, x0 + PX, y + PY + LH / 2); g.fillText(r.sub, x0 + PX, y + PY + LH * 1.5); }
        else g.fillText(r.date, x0 + PX, y + h / 2);
        LCOLS.forEach(([k], i) => {
          const list = r.cells[k] || [];
          if (!list.length) { g.font = font(500); g.fillText("X", xs[i + 1] + PX, y + PY + LH / 2); return; }
          cellLines(list).forEach((ln, li) => {
            let x = xs[i + 1] + PX; const cy = y + PY + LH / 2 + li * LH;
            ln.forEach((nm) => { g.font = font(nm.b ? 800 : 500); g.fillText(nm.n, x, cy); x += g.measureText(nm.n).width + GAP; });
          });
        });
        y += h;
      });
      // 선
      g.strokeStyle = "#DCE5EF"; g.lineWidth = 1;
      const yEnd = y0 + headH + rowH.reduce((a, b) => a + b, 0);
      const hline = (py) => { g.beginPath(); g.moveTo(x0, py); g.lineTo(xs[xs.length - 1], py); g.stroke(); };
      let yy = y0;
      [0, headH, ...rowH].forEach((h) => { yy += h; hline(yy >= yEnd ? yEnd - 0.5 : yy + 0.5); });
      xs.forEach((x, i) => { const px = i === xs.length - 1 ? x - 0.5 : x + 0.5; g.beginPath(); g.moveTo(px, y0); g.lineTo(px, yEnd); g.stroke(); });
      return new Promise((ok) => cv.toBlob((b) => ok(b), "image/png"));
    },
    // 폰: 공유 창(카톡으로 바로) · PC: 다운로드
    async save(blob, name) {
      const file = new File([blob], name, { type: "image/png" });
      const touch = matchMedia("(pointer: coarse)").matches;
      if (touch && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return "shared"; }
        catch (e) { if (e.name === "AbortError") return "cancel"; }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      return "saved";
    },
  };

  document.querySelectorAll("[data-team-name]").forEach((el) => (el.textContent = cfg.TEAM_NAME));
})();
