// =====================================================================
//  사람 — 다른 제품도 쓰는 것 (4.3.5.1 assets/admin.js에서 옮김 · 바탕 다음, 다른 제품 파일보다 앞에 불러요)
//  안내 문구 · 서약서 화면 / 지원 · 안내 기록 도우미(STAGES · tpl · logMessage …) / 양육 출석 등급(팀 운영 대시보드도 씀) / 사람 스위치 글(SW_TEXT)
//  사람 화면 본체는 같은 폴더의 admin.js (팀 운영 다음)
// =====================================================================
(function () {
  const AD = /** @type {ADBox} */ (window.AD = window.AD || /** @type {any} */ ({}));
  const { api, modal, S } = AD;


  const STAGES = [
    { id: "applied", title: "접수", hint: "서류 확인 후 면접 대상자 선정", next: "면접으로 이동" },
    { id: "interview", title: "면접", hint: "면접관별 평가표 입력", next: "수습 시작" },
    { id: "trainee", title: "수습", hint: "주간 나눔 기록 · 주차별 안내", next: "정식 전환" },
    { id: "member", title: "정식 전환", hint: "최근 60일 · 팀 앞 소개와 기도로 환영" },
  ];
  const STAGE_IDX = Object.fromEntries(STAGES.map((s, i) => [s.id, i]));
  const REASON = { not_selected: "미선발", hold: "보류", reapply: "추후 재지원 권유", withdrawn: "중도 하차" };
  const REASON_TPL = { not_selected: "2-1", hold: "3-hold", reapply: "3-reapply", withdrawn: null };
  const SCORE = { ok: "충분", mid: "보완 필요", weak: "미흡" };
  const RESULT = { pass: "합격 (수습 전환)", pass_cond: "조건부 수습", hold: "보류", reapply: "추후 재지원 권유" };

  const app = (id) => S.apps.find((a) => a.id === id);
  const tpl = (code) => S.templates.find((t) => t.code === code);
  const sent = (appId, code) => S.logs.some((l) => l.application_id === appId && l.template_code === code);
  const ctxOf = (a, extra = {}) => ({ name: a.name, email: a.email, interviewAt: a.interview_at,
    interviewPlace: a.interview_place, traineeStart: a.trainee_start, ...extra });
  const pp = (appId) => S.postpones.filter((p) => p.application_id === appId);
  const alumniOf = (a) => (S.alumni || []).filter((x) => x.name === a.name);
  const tstate = (a) => traineeState(a.trainee_start, pp(a.id), AD.traineeWeeksOf ? AD.traineeWeeksOf(a) : 5);   // 4.3.3.3 주 수 = 그 공고의 수습 설정 (사람 제품이 알려 줘요)

  async function logMessage(appId, code) {
    if (!code) return;
    const { data, error } = await sb.from("message_log").insert({ application_id: appId, template_code: code, sent_by: S.me.id }).select().single();
    if (!error && data) S.logs.push(data);
  }
  const traineeLabel = (m) => {
    const a = S.apps.find((x) => x.user_id === m.id);
    if (!a) return "수습";
    const st = tstate(a), n = AD.traineeWeeksOf ? AD.traineeWeeksOf(a) : 5;
    return st.paused ? `수습 ${st.nextWeek}주차 연기` : st.week === 0 ? "수습 시작 전" : st.week > n ? `수습 ${n}주 완료` : `수습 ${st.week}주차`;
  };

  const giftOn = () => PRODUCTS.on("people.gift");   // 4.2.14 생일선물 정산 스위치 (끄면 칸을 숨기고 값은 그대로)
  // ---------------------------------------------------------------- v36: 양육 출석 등급 (연동한 양육 플랫폼 · 리더십만 — 설정 › 사람 '양육 연동')
  //  nurture_grades(팀원마다 A~E · 바뀐 때) · nurture_sync(마지막 가져온 결과) — 매일 새벽 5시 · '지금 가져오기'
  const NG_CLS = { A: "chip-ok", B: "chip-ok", C: "chip-mid", D: "chip-bad", E: "chip-bad" };
  const ngLow = (g) => g === "C" || g === "D" || g === "E";
  const kstDay = (ts) => (ts ? new Date(ts).toLocaleDateString("sv-SE", { timeZone: BRAND.tz }) : "");
  async function loadNurture(force) {
    if (!PRODUCTS.on("people.nurture")) return (S.nurture = { at: Date.now(), on: false, map: new Map(), sync: null });   // 4.2.14 양육 연동 스위치 — 끄면 등급 상자 · 칩 · 대시보드 줄이 모두 빠져요
    if (S.nurture && S.nurture.on && !force && Date.now() - S.nurture.at < 60000) return S.nurture;
    const [g, st] = await Promise.all([sb.from("nurture_grades").select("*"), sb.from("nurture_sync").select("*").maybeSingle()]);
    S.nurture = { at: Date.now(), on: !g.error, map: new Map((g.data || []).map((x) => [x.member_id, x])), sync: st.data || null };
    return S.nurture;
  }
  const ngOf = (id) => S.nurture?.map.get(id) || null;
  const ngTip = (x) => `양육 출석 등급 ${x.grade}${x.prev_grade && x.prev_grade !== x.grade ? ` · ${md(kstDay(x.changed_at))}에 ${x.prev_grade}에서 바뀜` : ""}`;
  const ngChip = (x, label = "양육") => (x ? `<span class="chip ${NG_CLS[x.grade]}" title="${esc(ngTip(x))}">${label} ${x.grade}${x.prev_grade && x.prev_grade !== x.grade ? `<small class="ng-was">${x.prev_grade < x.grade ? "↓" : "↑"}</small>` : ""}</span>` : "");
  function nurtureBox() {
    const N = S.nurture; if (!N?.on) return "";
    const st = N.sync, miss = st?.missing || [];
    const line = !st ? "아직 가져온 적이 없어요 · 연결하면 매일 새벽 5시에 가져와요"
      : st.ok === false ? `마지막 시도 ${fmtDateTime(st.synced_at)} · 가져오지 못했어요: ${st.error || ""}`
      : `${fmtDateTime(st.synced_at)}${st.by_name ? ` · ${st.by_name}` : " · 자동"} · ${st.matched || 0}명 맞춤${miss.length ? ` · 못 찾은 ${miss.length}명` : ""}`;
    return `<section class="card bordered ng-box"><div class="ng-hd"><span class="x-col x-g4"><b>양육 출석 등급</b><span class="small ${st?.ok === false ? "ng-err" : "muted"}">${esc(line)}</span></span>
        <button type="button" class="btn btn-soft btn-sm" id="ngSync">지금 가져오기</button></div>
      ${miss.length ? `<details class="ng-miss"><summary class="small">양육 명단에서 못 찾은 팀원 ${miss.length}명</summary><p class="small x-m0">${miss.map((x) => `${esc(x.name)}${x.why ? ` <span class="muted">(${esc(x.why)})</span>` : ""}`).join(", ")}</p>
        <p class="small muted x-m0">전화번호로 맞춰요. 양쪽에 같은 번호가 적혀 있는지 확인해 주세요 (띄어쓰기 · '-'는 상관없어요).</p></details>` : ""}</section>`;
  }
  function bindNurture(after) {
    $("#ngSync")?.addEventListener("click", async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = "가져오는 중…";
      try { const r = await api("/api/members-bulk", { action: "nurture-sync" }); await loadNurture(true); toast(`${r.matched}명의 등급을 가져왔어요${r.changed ? ` · 바뀐 사람 ${r.changed}명` : ""}${r.missing ? ` · 못 찾은 ${r.missing}명` : ""}`, 4000); after(); }
      catch (err) { await loadNurture(true).catch(() => {}); toast(err.message, 6000); after(); }
    });
  }

  // ---------------------------------------------------------------- 안내 문구
  async function renderTemplates() {
    const { data: pledges } = await sb.from("pledge_versions").select("*").order("created_at", { ascending: false });
    const pv = pledges || [];
    const active = pv.find((p) => p.is_active);
    const signers = (id) => S.apps.filter((a) => a.pledge_version_id === id).length;
    $("#content").innerHTML = `
      <a href="#settings" class="back x-ss">‹ 설정</a>
      <div class="page-head"><h1 class="page-title">안내 문구·서약서</h1></div>

      <section class="card bordered x-col x-g12" id="pledgeCard">
        <div class="x-row x-wrap x-ab x-sb x-g8">
          <h2 class="x-h">서약서 <span class="chip chip-ok" style="margin-left:6px">지원서에 쓰는 중</span></h2>
          <span class="small muted">${active ? `${fmtDate(active.created_at, { year: "numeric", month: "long", day: "numeric" })}부터 · 서약 ${signers(active.id)}명` : "활성 서약서 없음"}</span>
        </div>
        <p class="small muted x-m0">고쳐서 저장하면 <b>새 버전</b>이 돼요. 이미 서약한 사람은 서약 당시 문구가 그대로 남고, 새 지원자부터 바뀐 문구로 서약해요.</p>
        <label class="field">제목<input type="text" id="pTitle" maxlength="100" value="${esc(active?.title || "")}"></label>
        <label class="field">내용<textarea id="pBody" style="min-height:420px;font-size:14px;line-height:1.8">${esc(active?.content || "")}</textarea></label>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <details><summary class="small x2-18">이전 버전 ${Math.max(pv.length - 1, 0)}개</summary>
            <ul style="margin:8px 0 0;padding-left:18px;font-size:13px">${pv.filter((p) => !p.is_active).map((p) =>
              `<li>${esc(p.title)} · ${fmtDate(p.created_at, { year: "numeric", month: "numeric", day: "numeric" })} · 서약 ${signers(p.id)}명</li>`).join("") || "<li>없음</li>"}</ul></details>
          <button type="button" class="btn btn-primary btn-sm" id="pSave">새 버전으로 저장</button>
        </div>
      </section>

      <h2 style="font-size:16px;font-weight:600;margin-top:8px">안내 문구</h2>
      <p class="lead">정해진 시점 · 정해진 문구 · 정해진 발신자. 톤은 인사 → 본론 → 유의사항 → 축복의 마무리로 맞춰요.</p>
      <p class="notice ok x-m0">자동으로 채워지는 자리: [이름] [면접 일시] [면접 장소] [수습 시작일] [사이트 주소] [아이디] [임시 비밀번호]. 나머지 [대괄호]는 보낼 때 직접 채워요.</p>
      <div class="x-col x-g12" id="tplList">${S.templates.map((t) => `
        <section class="card bordered" data-code="${t.code}" style="display:flex;flex-direction:column;gap:10px">
          <div class="x-row x-wrap x-ab x-sb x-g8">
            <h2 class="x-h">${esc(t.title)}</h2>
            <span class="x-row x-wrap x-g6"><span class="chip chip-violet">${esc(t.timing)}</span>${t.sensitive ? `<span class="chip chip-warn">전화 먼저</span>` : ""}</span>
          </div>
          <textarea class="input" style="min-height:220px;font-size:14px" aria-label="${esc(t.title)} 문구">${esc(t.body)}</textarea>
          <div style="display:flex;justify-content:flex-end"><button type="button" class="btn btn-soft btn-sm" data-save>저장</button></div>
        </section>`).join("")}</div>`;
    $("#tplList").onclick = async (e) => {
      if (!e.target.closest("[data-save]")) return;
      const sec = e.target.closest("[data-code]");
      const body = sec.querySelector("textarea").value.trim();
      if (!body) return toast("문구를 비워 둘 수 없어요");
      const { error } = await sb.from("message_templates").update({ body }).eq("code", sec.dataset.code);
      if (error) return toast("저장하지 못했습니다");
      tpl(sec.dataset.code).body = body;
      toast("문구를 저장했어요");
    };
    $("#pSave").onclick = () => {
      const title = $("#pTitle").value.trim(), content = $("#pBody").value.trim();
      if (!title || !content) return toast("제목과 내용을 채워 주세요");
      if (active && title === active.title && content === active.content) return toast("바뀐 내용이 없어요");
      modal({
        title: "서약서 새 버전 저장",
        body: `<p class="x-m0">지금부터 지원서에는 새 문구가 보여요. 이미 서약한 ${active ? signers(active.id) + "명을 포함한 " : ""}기존 지원자·팀원의 서약 기록은 바뀌지 않아요.</p>`,
        confirmLabel: "새 버전으로 저장",
        onConfirm: async (close) => {
          // 활성 서약서는 하나만: 기존 것을 먼저 내리고 새 것을 올림
          if (active) { const { error } = await sb.from("pledge_versions").update({ is_active: false }).eq("id", active.id); if (error) throw new Error("저장하지 못했습니다"); }
          const { error } = await sb.from("pledge_versions").insert({ title, content, is_active: true });
          if (error) {
            if (active) await sb.from("pledge_versions").update({ is_active: true }).eq("id", active.id);   // 되돌리기
            throw new Error("저장하지 못했습니다");
          }
          close(); toast("서약서를 새 버전으로 저장했어요"); renderTemplates();
        },
      });
    };
  }
  const SW_TEXT = {
    // 4.2.14 사람 안 스위치 (같은 카드 · 같은 저장 틀)
    "people.gift": { id: "giftOnCard", name: "생일선물 정산", desc: "멤버마다 생일선물 정산 참여 · 미참여를 적고, 생일 알림 문구의 {정산}에 넣어요." },
    "people.nurture": { id: "ngOnCard", name: "양육 연동", desc: "다른 양육 플랫폼의 출석 등급(A~E)을 전화번호로 맞춰 매일 새벽 5시에 가져와요. 서버 환경 변수(NURTURE_GRADES_URL · NURTURE_SHARE_KEY)도 있어야 해요." },
  };

  // ================================================================ 바탕에 등록
  AD.setCat({ key: "templates", name: "안내 문구 · 서약서", at: 80, href: "templates", desc: "지원자 · 수습 안내 문구 · 서약서 버전", product: "people" });   // 4.3.5.3 바탕에서 옮김 — 사람을 끄면 분류 · 주소가 같이 빠져요
  AD.page("templates", renderTemplates, { nav: "settings" });

  // 다른 파일이 쓰는 것
  Object.assign(AD, { STAGES, STAGE_IDX, REASON, REASON_TPL, SCORE, RESULT, app, tpl, sent, ctxOf, pp, alumniOf, tstate, logMessage, traineeLabel, giftOn, SW_TEXT, loadNurture, ngOf, ngLow, ngChip, nurtureBox, bindNurture, kstDay });
})();
