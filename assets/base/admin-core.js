// =====================================================================
//  4.3.1 바탕 · 관리 화면 — 공용 상자 AD · 바탕 알림(on/emit) · 기억할 칸(keep) · 표 읽기(table · loadAll)
//  멤버 · 직책 도우미 · 저장(동시 수정 보호 saveRpc) · 칸 글(fieldText) · 서버 부르기(api) · 푸시 보내기
//  불러오는 순서: admin-core → admin-nav → admin-home → admin-settings → admin-data → admin.js(제품 코드) → admin-start
// =====================================================================
(function () {
  const AD = /** @type {ADBox} */ (window.AD = window.AD || /** @type {any} */ ({}));

  // ---------------------------------------------------------------- 4.3.1 바탕 알림 (제품 코드가 따라 할 일을 걸어 둬요)
  //  AD.on("settings", fn) — 설정(team_settings)을 다시 읽은 뒤
  const HOOKS = {};
  const on = (ev, fn) => { (HOOKS[ev] ||= []).push(fn); };
  const emit = (ev, ...a) => { for (const f of HOOKS[ev] || []) f(...a); };
  //  AD.keep(이름, 상태 객체, [칸…]) — 새로고침해도 보던 탭 · 달 · 필터를 기억할 칸 (admin-start.js가 저장 · 되살림)
  const UI_FIELDS = {};
  const keep = (name, o, ks) => { UI_FIELDS[name] = [o, ks]; };
  //  AD.memberPanel({ on: (m) => 보일지, html: (m) => 상자 자리, draw: (m) => 채우기 }) — 4.3.2 멤버 상세 맨 아래에 제품이 붙이는 칸
  const memberPanels = [];
  const memberPanel = (o) => { memberPanels.push(o); };


  const S = {
    me: null, apps: [], logs: [], members: [], extras: [], evals: [], templates: [], items: [], postpones: [],
    guests: [], skills: [], settings: null,
    drag: null, newIds: new Set(), memberFilter: "all",
  };
  keep("S", S, ["memberFilter", "memberGroup"]);
  const LEVEL = { 3: "상", 2: "중", 1: "하" };
  // 리더십 직책 (018 · 038: role_titles 표에서 — loadAll이 채움)
  const TITLES = {}, TITLE_SHORT = {}, TITLE_ORDER = [];
  function setTitles(rows) {
    S.titles = (rows || []).slice().sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code));
    for (const o of [TITLES, TITLE_SHORT]) for (const k of Object.keys(o)) delete o[k];
    TITLE_ORDER.splice(0, TITLE_ORDER.length, ...S.titles.map((t) => t.code));
    for (const t of S.titles) { TITLES[t.code] = t.name; TITLE_SHORT[t.code] = t.short || t.name; }
  }
  const memberName = (id) => S.members.find((m) => m.id === id)?.name ?? "—";
  const admins = () => S.members.filter((m) => m.role === "admin" && m.is_active);
  // 최상위 리더십 (015)
  const isOwner = () => !!S.me?.is_owner;
  // 021: 예배MC · 교역자 — 리더십 권한(알림 · 정보), 섬김 응답 · 출석 · 자동 추천에서는 빠짐. 배치는 어느 자리든
  const OBS = { mc: "예배MC", pastor: "교역자" };
  const isObs = (m) => !!OBS[m?.status];
  const obsChip = (m) => (isObs(m) ? `<span class="chip chip-obs">${OBS[m.status]}</span>` : "");
  const ownerOf = () => S.members.find((m) => m.is_owner);
  const lockedFor = (m) => !!m.is_owner && m.id !== S.me.id;   // 다른 리더가 보는 최상위 리더십 계정
  const leaderChip = (m) => (m.is_owner ? `<span class="chip chip-owner">최상위 리더십</span>` : isObs(m) ? obsChip(m) : m.role === "admin" ? `<span class="chip chip-violet">리더십</span>` : "")
    + (m.role_title ? `<span class="chip chip-title">${TITLES[m.role_title]}</span>` : "");
  const firstLogin = (m) => m.is_active && m.must_change_password;
  const removeReasons = () => S.settings?.remove_reasons || DEFAULT_LISTS.remove_reasons;   // 038: 설정에서

  // ---------------------------------------------------------------- 데이터
  //  4.3.1 표 읽기는 등록해요: AD.table(S의 칸, () => 읽기, { product, critical: 못 읽으면 알림, hint: 못 읽을 때 콘솔 안내 })
  //   바탕 표(멤버 · 멀티 포지션 · 직책 · 탈퇴 기록 · 안내 문구)는 여기서, 제품 표는 제품 코드가. 꺼진 제품의 표는 읽지 않아요(처음 값 [] 그대로)
  const TABLES = [];
  const table = (key, q, o = {}) => { TABLES.push({ key, q, ...o }); };
  table("members", () => sb.from("members").select("*").order("name"), { critical: true });
  table("extras", () => sb.from("member_extra_positions").select("*"), { critical: true });
  table("templates", () => sb.from("message_templates").select("*").order("sort_order"), { critical: true });
  table("alumni", () => sb.from("alumni").select("*").order("left_at", { ascending: false }));
  async function loadAll() {
    const list = TABLES.filter((t) => !t.product || PRODUCTS.on(t.product));
    const [titles, ...res] = await Promise.all([sb.from("role_titles").select("*").order("sort_order"), ...list.map((t) => t.q())]);
    const err = res.find((r, i) => r.error && list[i].critical);
    if (err) { toast("데이터를 불러오지 못했습니다. 새로고침해 주세요."); console.error(err.error); }
    list.forEach((t, i) => { if (res[i].error && t.hint) console.error(t.hint, res[i].error); S[t.key] = res[i].data || []; });
    const meNow = S.members.find((m) => m.id === S.me?.id); if (meNow) S.me = meNow;
    if (titles.error) console.error("migration_038을 실행했는지 확인해 주세요.", titles.error);
    setTitles(titles.data);
    S.settings = await loadSettings(true); emit("settings"); AD.filterAreas();   // 4.2.8 · 4.3.1 설정을 다시 읽으면 제품 코드가 따라 할 일(emit)
    await loadPositions(true);
    // 4.2.9.1 팀 운영이 없는 설치면 DB에도 '섬김 끔'을 적어 둬요 — 악보 권한(migration_049 serve_off) · 서버가 같은 값을 보게
    //  4.5.1: 이렇게 자동으로 끈 것은 'ops.serve_auto'로 표시 → 나중에 팀 운영을 켜면(빌더 · 데모에서 제품을 바꿔 볼 때 · 설치 뒤 더할 때) 되돌려요. 리더십이 직접 끈 것은 그대로
    if (!PRODUCTS.on("ops") && S.me?.role === "admin" && "features" in S.settings && S.settings.features?.["ops.serve"] !== false) {
      const f = { ...(S.settings.features || {}), "ops.serve": false, "ops.serve_auto": true };
      const { error } = await sb.from("team_settings").update({ features: f }).eq("id", 1);
      if (!error) S.settings.features = f; else console.error(error);
    } else if (PRODUCTS.on("ops") && S.me?.role === "admin" && S.settings.features?.["ops.serve_auto"]) {
      const { "ops.serve": _s, "ops.serve_auto": _a, ...f } = S.settings.features;
      const { error } = await sb.from("team_settings").update({ features: f }).eq("id", 1);
      if (!error) { S.settings.features = f; PRODUCTS.setFeatures(f); emit("settings"); AD.filterAreas(); } else console.error(error);
    }
  }

  // 020: 동시 수정 보호 — 연 때의 값(before)과 저장할 값(after)을 함께 보내 내가 바꾼 칸만 저장
  //  그 사이 다른 리더가 같은 칸을 고쳤으면 아무것도 저장하지 않고 { conflict: [{ field, label, now }] }
  async function saveRpc(fn, args) {
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { data };
    if (error.code === "PT409") { let c = []; try { c = JSON.parse(error.details || "[]"); } catch {} return { conflict: c }; }
    throw new Error(error.message || "저장하지 못했습니다");
  }
  // 칸 값 → 사람이 읽는 글 (충돌 안내 · 변경 기록)
  const DAYS = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${+v.slice(0, 4)}. ${+v.slice(5, 7)}. ${+v.slice(8, 10)}` : v);
  function fieldText(field, v) {
    if (v === null || v === undefined || v === "") return "비어 있음";
    const f = String(field).replace(/^skill:/, "level");
    if (f === "gender") return GENDER[v] || v;
    if (f === "gift_join") return v ? "참여" : "미참여";
    if (["main_position", "position_code"].includes(f)) return positionName(v);
    if (f === "role_title") return TITLES[v] || v;
    if (f === "role") return v === "admin" ? "리더십" : "팀원";
    if (f === "level") return LEVEL[v] || v;
    if (f === "status") return ATT[v] || { active: "정식", trainee: "수습", mc: "예배MC", pastor: "교역자" }[v] || v;
    if (f === "meeting_status") return MEETING[v] || v;
    if (f === "cohort") return v + "기";
    if (f === "title_until") return v + "기까지";
    if (["leader_id", "member_id", "interviewer_id"].includes(f)) return memberName(v);
    if (f === "stage") return { applied: "접수", interview: "면접", trainee: "수습", member: "정식 전환", closed: "종료" }[v] || v;
    if (typeof v === "boolean") return v ? "예" : "아니요";
    if (typeof v === "object") return Array.isArray(v) ? v.map((x) => fieldText(f, x)).join(", ") : "(바뀜)";
    const s = DAYS(String(v));
    return s.length > 40 ? s.slice(0, 40) + "…" : s;
  }
  const conflictBox = (list, tail) => `<div class="notice warn conflict x-col x-g6" role="alert">
    <b>저장하지 않았어요 · 그 사이 다른 리더가 먼저 고친 칸이 있어요</b>
    <ul style="margin:0;padding-left:18px;font-weight:500;line-height:1.7">${list.map((c) => `<li>${esc(c.label)} · 지금 <b>${esc(fieldText(c.field, c.now))}</b></li>`).join("")}</ul>
    <span class="small x2-29">${tail}</span></div>`;

  async function api(path, payload) {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(payload),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "요청을 처리하지 못했습니다.");
    return j;
  }

  // ---------------------------------------------------------------- 푸시 알림 (013)
  const NOTIFY_NAME = { open: "섬김 응답 열림", minopen: "사역 응답 열림", poll: "연습 시간 요청", remind: "마감 임박", lineup: "배치표 공개", practice: "연습 시간 확정", apply: "새 지원서", trainee: "수습 기록 차례", notice: "리더 공지",
    prayer_new: "기도제목 올라옴", prayer_remind: "주중 함께 기도", prayer_urgent: "급한 기도", birthday_soon: "생일 다가옴", birthday_today: "생일 당일",
    conti_open: "콘티 준비 안내", conti_remind: "콘티 마감 임박", conti_up: "콘티 올라옴", conti_edit: "콘티 수정됨",
    sat_vote: "연습 시간 변경 투표", sat_decide: "연습 시간 결정 · 취소", proc: "예배 진행곡 바뀜",
    applied_up: "적용찬양 올라옴", backup_pick: "백업찬양 확정", backup_edit: "백업찬양 수정" };
  async function notifyEnabled(kind) {
    const { data } = await sb.from("notify_settings").select("enabled").eq("kind", kind).maybeSingle();
    return data ? data.enabled : true;
  }
  async function sentAny(keys) {
    if (!keys.length) return false;
    const { data } = await sb.from("notify_sent").select("key").in("key", keys);
    return (data || []).length > 0;
  }
  // 확인 창 안 '푸시 알림도 보내기' — 처음 보내는 거면 켜진 채로, 이미 보냈으면 꺼진 채로
  async function pushRow(kind, keys, who) {
    if (!(await notifyEnabled(kind))) return `<p class="small muted x-m0">푸시 알림: '${NOTIFY_NAME[kind]}'은 설정 › 알림에서 꺼져 있어요.</p>`;
    const again = await sentAny(keys);
    return `<label class="pushrow"><input type="checkbox" id="pushChk" ${again ? "" : "checked"}><span><b>푸시 알림도 보내기</b><small>${esc(who)}${again ? " · 이미 한 번 보냈어요" : ""}</small></span></label>`;
  }
  const pushChecked = () => !!$("#pushChk")?.checked;
  async function sendPush(kind, params) {
    try {
      const r = await api("/api/notify", { kind, ...params });
      if (r.skipped) return "";
      return r.noPushReady ? ` · 알림함 ${r.recipients}명 (푸시 키 설정 필요)` : ` · 푸시 ${r.pushed}명 / 알림함 ${r.recipients}명`;
    } catch (e) { return ` · 알림을 보내지 못했어요 (${e.message})`; }
  }
  const msgOnly = (text) => `<div class="msg" id="mMsg">${esc(text)}</div>`;
  const streakLimit = () => +S.settings?.streak_limit || DEFAULT_LISTS.streak_limit;   // 팀모임 연속 결석 경고 기준 (038: 설정에서)
  // 019: 기본 인원(자동 추천·공석 표시) / 최대 인원(직접 추가할 수 있는 자리)
  const baseOf = (p) => Math.min(p.base_count ?? p.max_count, p.max_count);

  // 다른 파일이 쓰는 것
  // 4.3.4.1 AD.live(화면들, 표들) — 그 화면을 보는 동안 다른 사람이 그 표를 고치면 알려요 (base/live.js)
  const live = (views, tables) => window.LIVE?.watch(views, tables);
  Object.assign(AD, { live, on, emit, keep, UI_FIELDS, memberPanel, memberPanels, table, S, LEVEL, TITLES, TITLE_SHORT, TITLE_ORDER, setTitles, memberName, admins, isOwner, OBS, isObs, obsChip, ownerOf, lockedFor, leaderChip, firstLogin, removeReasons, loadAll, saveRpc, fieldText, conflictBox, api, NOTIFY_NAME, notifyEnabled, sentAny, pushRow, pushChecked, sendPush, msgOnly, streakLimit, baseOf });
})();
