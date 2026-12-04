// =====================================================================
//  사람 · 관리 화면 (4.3.3 assets/products/people/) — 모집 · 수습(파이프라인) · 지원자 상세 · 인원 전망 · 설정 › 사람 · 대시보드 생일 · 새 지원서 실시간
//  admin.js 다음, 소통보다 먼저 불러와요. 맨 아래 '바탕에 등록' 묶음이 메뉴 · 주소 · 대시보드 · 표 · 설정을 바탕에 알려요
//  지원 · 안내 기록 도우미(STAGES · app · ctxOf · logMessage 등)는 아직 admin.js — 멤버 상세 · 안내 문구 화면이 같이 써요
// =====================================================================
(function () {
  const AD = /** @type {ADBox} */ (window.AD = window.AD || /** @type {any} */ ({}));
  const { admins, alumniOf, api, app, bindNurture, impactConfirm, kstDay, loadNurture, ngChip, ngOf, nurtureBox, baseOf, conflictBox, ctxOf, extrasOf, giftOn, headCount, loadAll, logMessage, memberName, modal, msgBox, nav, NOTIFY_NAME, pp, REASON, REASON_TPL, RESULT, route, S, saveRpc, SCORE, sent, sinceOf, STAGE_IDX, STAGES, SW_TEXT, swOf, TITLE_ORDER, TITLE_SHORT, TITLES, tpl, traineeLabel, tstate, updateTodoCount } = AD;


  // ---------------------------------------------------------------- 파이프라인
  function cardTodo(a) {
    if (a.stage === "applied")
      return sent(a.id, "1") ? { text: "① 접수 확인 보냄" } : { text: "① 접수 확인 보내기", pending: true, code: "1" };
    if (a.stage === "interview") {
      const st = curEvalStage(a), first = !st || evalStages(a.posting_id)[0] === st;
      if (first && !sent(a.id, "2")) return { text: "② 면접 일정 안내 보내기", pending: true, code: "2" };
      const who = evaluatorsOf(st).map((m) => m.id);
      const n = new Set(evalsAt(a, st).filter((e) => Object.keys(e.scores || {}).length && who.includes(e.interviewer_id)).map((e) => e.interviewer_id)).size;
      return { text: `평가표 ${n}/${who.length} 입력`, pending: false, partial: n < who.length };
    }
    if (a.stage === "trainee") {
      const st = tstate(a), w = st.week, P = planOf(a);
      // 4.3.3.3 주차에 연결한 안내 문구 — 그 주부터 마지막 주까지 보낼 차례로 떠요 (늦은 주 것 먼저)
      if (w >= 1 && w <= P.weeks) for (const it of P.items.slice().reverse()) {
        const t = it.template_code && w >= it.week && !sent(a.id, it.template_code) && tpl(it.template_code);
        if (t) return { text: `${t.title} 보내기`, pending: true, code: it.template_code };
      }
      if (w > P.weeks) return { text: `${P.weeks}주 완료 · 전환 결정`, pending: true };
      if (st.paused) return { text: `${st.nextWeek}주차 연기 · ${md(st.resume)} 재개`, partial: true };
      return { text: w === 0 ? "④ 수습 시작 안내 보냄" : `${w}주차 · ${P.items[w - 1].title}` };
    }
    if (a.stage === "member")
      return sent(a.id, "7") ? { text: "⑦ 전환 통보 보냄" } : { text: "⑦ 전환 통보 보내기", pending: true, code: "7" };
    return { text: "" };
  }

  function cardMeta(a) {
    if (a.stage === "applied") return `${md(a.created_at.slice(0, 10))} 접수${a.small_group ? " · " + a.small_group : ""}`;
    if (a.stage === "interview") { const nm = curEvalStage(a)?.name || "면접";
      return a.interview_at ? `${nm} ${fmtDateTime(a.interview_at)}${a.interview_place ? " · " + a.interview_place : ""}` : `${nm} 일정 미정`; }
    if (a.stage === "trainee") {
      const st = tstate(a), w = st.week, n = planOf(a).weeks;
      if (st.paused) return `수습 ${w}주차까지 · ${md(st.resume)}부터 ${st.nextWeek}주차`;
      return w === 0 ? `${fmtDate(st.resume, { weekday: "short" })} 수습 시작` : w > n ? `수습 ${n}주 완료` : `수습 ${w}주차`;
    }
    if (a.stage === "member") return `${md((a.converted_at || a.stage_changed_at).slice(0, 10))} 정식 전환`;
    return "";
  }

  function renderPipeline() {
    const cutoff = addDays(todayISO(), -60);
    const cols = boardCols(); CUR_COLS = cols;
    const byStage = (c) => S.apps.filter((a) => inBoard(a) && a.stage === c.coarse && colOf(a, cols) === c && (c.coarse !== "member" || (a.converted_at || a.stage_changed_at || "").slice(0, 10) >= cutoff));
    const closed = S.apps.filter((a) => inBoard(a) && a.stage === "closed").slice(0, 16);
    const live = livePostings(), cur = boardPosting();

    $("#content").innerHTML = `
      <div class="page-head">
        <h1 class="page-title">모집·수습</h1>
        <div class="x2-30">
          <span class="small muted x-b">공고</span>
          <span class="x-row x-wrap x-g6" style="align-items:center">${live.length > 1
            ? `<span class="segbar" role="group" aria-label="공고" id="postingPick"><button type="button" data-p="all" aria-pressed="${cur === "all"}">전체</button>${live.map((x) => `<button type="button" data-p="${x.id}" aria-pressed="${cur === x.id}">${esc(x.title)}</button>`).join("")}</span>`
            : live.length ? `<b class="small">${esc(live[0].title)}</b><span class="chip ${live[0].status === "open" ? "chip-ok" : "chip-mid"}">${POST_STATUS[live[0].status]}</span>` : `<span class="small muted">열린 공고 없음</span>`}
            <a class="btn btn-sm" href="#postings">공고 관리</a></span>
        </div>
      </div>
      <p class="lead">카드를 다음 단계로 끌어 놓으면 그 시점에 보낼 표준 안내 문구가 떠요. 민감한 안내(미선발·보류·재지원 권유)는 전화 먼저 하고 문자로 확인해요.</p>
      <div class="board">
        ${cols.map((c) => {
          const list = byStage(c);
          return `<section class="col" data-stage="${c.coarse}" data-col="${c.key}" aria-label="${esc(c.title)}">
            <div class="col-head"><h2>${esc(c.title)}</h2><span>${list.length}명</span></div>
            <p class="col-hint">${esc(c.hint)}</p>
            ${list.map((a) => cardHTML(a, c)).join("") || ""}
          </section>`;
        }).join("")}
      </div>
      <section class="endzone" id="endzone" aria-label="종료">
        <div style="display:flex;flex-direction:column;gap:2px;min-width:200px">
          <h2 class="x-14 x-b">종료</h2>
          <span class="small" style="color:var(--muted-2)">미선발 · 보류 · 재지원 권유 · 중도 하차 — 여기로 끌어 놓기</span>
        </div>
        <div class="ended">${closed.map((a) => `<a href="#app/${a.id}">${esc(a.name)}<small>${esc(keyLabel(a.closed_reason, a.posting_id))}</small></a>`).join("") || `<span class="small muted">아직 없어요</span>`}</div>
        <div class="x-mla" id="purgeBox"></div>
      </section>`;

    $("#postingPick")?.addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (b) { PB.posting = b.dataset.p; renderPipeline(); } });
    renderPurgeBox();
    bindBoard();
    updateTodoCount();
  }

  // 종료 후 3개월 지난 지원서 일괄 삭제 (개인정보 파기)
  async function renderPurgeBox() {
    const { data } = await sb.rpc("purgeable_applications");
    const list = data || [];
    const box = $("#purgeBox"); if (!box) return;
    box.innerHTML = list.length
      ? `<button type="button" class="btn btn-danger btn-sm" id="purgeBtn">3개월 지난 ${list.length}건 삭제</button>`
      : `<span class="small muted">종료 후 3개월 지난 지원서 없음</span>`;
    $("#purgeBtn")?.addEventListener("click", () => modal({
      title: `지원서 ${list.length}건 삭제`,
      body: `<p class="x-m0">미선발·보류·재지원 권유로 종료된 지 3개월이 지난 지원서예요. 지원서·서약·평가표·안내 기록이 모두 지워지고 되돌릴 수 없어요.</p>
        <ul style="margin:0;padding-left:18px;font-size:13px">${list.map((x) => `<li>${esc(x.name)} · ${esc(keyLabel(x.closed_reason))} · ${fmtDate(x.closed_at, { year: "numeric", month: "numeric", day: "numeric" })} 종료</li>`).join("")}</ul>`,
      confirmLabel: `${list.length}건 삭제`, danger: true,
      onConfirm: async (close) => {
        const { data: n, error } = await sb.rpc("purge_closed_applications");
        if (error) throw new Error("삭제하지 못했습니다");
        await loadAll(); close(); toast(`지원서 ${n}건을 삭제했어요`); route();
      },
    }));
  }

  let CUR_COLS = [];
  function cardHTML(a, col) {
    const t = cardTodo(a);
    const st = col || { next: STAGES[STAGE_IDX[a.stage]].next };
    const w = a.stage === "trainee" ? tstate(a).week : 0;
    return `<article class="kcard" draggable="true" data-id="${a.id}" style="${S.newIds.has(a.id) ? "border-color:var(--violet-mid);box-shadow:0 0 0 2px rgb(var(--c-8654cb) / .2)" : ""}">
      <div class="row1"><a class="name" href="#app/${a.id}">${esc(a.name)}</a><span class="chip chip-violet">${esc(positionName(a.applied_position))}</span></div>
      ${boardPosting() === "all" && livePostings().length > 1 && postingOf(a.posting_id) ? `<span class="chip x-ss">${esc(postingOf(a.posting_id).title)}</span>` : ""}
      ${["applied", "interview"].includes(a.stage) && alumniOf(a).length ? `<span class="chip chip-mid x-ss">같은 이름 탈퇴 기록 · 재가입?</span>` : ""}
      <span class="meta">${esc(cardMeta(a))}</span>
      ${a.stage === "trainee" ? `<div class="weeks">${Array.from({ length: planOf(a).weeks }, (_, k) => k + 1).map((i) => `<span class="${i < w ? "done" : i === w ? "now" : ""}"></span>`).join("")}</div>` : ""}
      ${t.text ? `<button type="button" class="todo ${t.pending ? "pending" : t.partial ? "pending" : "done"}" ${t.code ? `data-msg="${t.code}"` : "disabled"}>${esc(t.text)}</button>` : ""}
      ${!col?.stage && boardPosting() === "all" && evalStages(a.posting_id).length > 1 && a.stage === "interview" ? `<span class="chip x-ss">${esc(curEvalStage(a)?.name || "")}</span>` : ""}
      ${st.next ? `<button type="button" class="next" data-next="${a.id}">${esc(st.next)}</button>` : ""}
    </article>`;
  }

  function bindBoard() {
    const board = $(".board"), end = $("#endzone");
    board.addEventListener("click", (e) => {
      const msg = e.target.closest("[data-msg]");
      if (msg) return openMessage(app(msg.closest(".kcard").dataset.id), msg.dataset.msg);
      const nx = e.target.closest("[data-next]");
      if (nx) { const a = app(nx.dataset.next), c = colOf(a, CUR_COLS); return openMoveTo(a, CUR_COLS[c.i + 1]); }
    });
    board.addEventListener("dragstart", (e) => {
      const c = e.target.closest(".kcard"); if (!c) return;
      S.drag = c.dataset.id; c.classList.add("dragging");
      e.dataTransfer.setData("text/plain", c.dataset.id); e.dataTransfer.effectAllowed = "move";
      const a = app(S.drag);
      const cc = colOf(a, CUR_COLS), nextCol = cc && CUR_COLS[cc.i + 1] && $(`.col[data-col="${CUR_COLS[cc.i + 1].key}"]`);
      nextCol?.classList.add("drop-ok");
      if (a.stage !== "member") end.classList.add("drop-ok");
    });
    board.addEventListener("dragend", () => {
      S.drag = null;
      $$(".drop-ok").forEach((x) => x.classList.remove("drop-ok"));
      $$(".dragging").forEach((x) => x.classList.remove("dragging"));
    });
    const allowCol = (col) => { if (!S.drag) return false; const c = colOf(app(S.drag), CUR_COLS); return !!c && CUR_COLS[c.i + 1]?.key === col.dataset.col; };
    $$(".col").forEach((col) => {
      col.addEventListener("dragover", (e) => { if (allowCol(col)) e.preventDefault(); });
      col.addEventListener("drop", (e) => { e.preventDefault(); if (allowCol(col)) openMoveTo(app(S.drag), CUR_COLS.find((c) => c.key === col.dataset.col)); });
    });
    end.addEventListener("dragover", (e) => { if (S.drag && app(S.drag).stage !== "member") e.preventDefault(); });
    end.addEventListener("drop", (e) => { e.preventDefault(); if (S.drag) openMove(app(S.drag), "closed"); });
  }
  const sensitiveNote = `<p class="notice warn x-m0">민감한 안내예요. 전화로 먼저 이야기한 뒤 이 문구로 확인해 주세요.</p>`;

  // 단계와 무관하게 안내 문구 보내기 (①⑤⑥⑦ 등)
  function openMessage(a, code) {
    const t = tpl(code); if (!t) return toast("안내 문구를 찾을 수 없습니다");
    const text = fillTemplate(t.body, ctxOf(a));
    modal({
      step: t.timing, title: `${a.name}님 · ${t.title}`,
      body: (t.sensitive ? sensitiveNote : "") + msgBox(text),
      confirmLabel: "복사 · 보냄 기록",
      onConfirm: async (close) => {
        await copyText($("#mMsg").textContent);
        await logMessage(a.id, code);
        close(); toast("문구를 복사했어요. 카톡에 붙여 넣어 보내 주세요"); route();
      },
    });
  }

  function openMove(a, to) {
    const from = a.stage;
    if (to === "interview") return moveToInterview(a);
    if (to === "trainee") return moveToTrainee(a);
    if (to === "member") return a.stage === "trainee" ? moveToMember(a) : moveToMemberDirect(a);   // 4.3.3.3 수습이 없는 공고 = 바로 정식 (계정은 이때)
    if (to === "closed") return moveToClosed(a, from);
  }

  function moveToInterview(a) {
    const first = evalStages(a.posting_id)[0] || null, nm = first?.name || "면접";   // 4.3.3.2 첫 평가 단계 이름
    const code = first ? enterCode(first) : "2", t = code ? tpl(code) : null;   // 4.3.3.4 그 단계 '들어올 때' 문구 (없으면 문구 없이)
    modal({
      step: t?.timing || nm, title: `${a.name}님 · 접수 → ${nm}`,
      body: `<div class="grid2">
          <label class="field">${esc(nm)} 일시<input type="datetime-local" id="ivAt"></label>
          <label class="field">${esc(nm)} 장소<input type="text" id="ivPlace" maxlength="100" placeholder="예: 본당 2층"></label>
        </div>${t ? msgBox("") : `<p class="small muted x-m0">이 단계에 들어올 때 보낼 문구가 없어요.</p>`}`,
      onInput: () => { if (t) $("#mMsg").textContent = fillTemplate(t.body, ctxOf(a, { interviewAt: kst($("#ivAt").value), interviewPlace: $("#ivPlace").value.trim() })); },
      confirmLabel: t ? `문구 복사하고 ${nm}${ro(nm)} 이동` : `${nm}${ro(nm)} 이동`,
      onConfirm: async (close) => {
        const at = kst($("#ivAt").value), place = $("#ivPlace").value.trim() || null;
        const { error } = await sb.rpc("advance_application", { p_id: a.id, p_to: "interview", p_interview_at: at, p_interview_place: place });
        if (error) throw new Error(error.message);
        if (t) { await copyText($("#mMsg").textContent); await logMessage(a.id, code); }
        Object.assign(a, { stage: "interview", interview_at: at, interview_place: place, stage_changed_at: new Date().toISOString() });
        await loadAll(); close(); toast(t ? `${nm}${ro(nm)} 옮겼어요. 문구를 복사했어요` : `${nm}${ro(nm)} 옮겼어요`); route();
      },
    });
  }
  const kst = (v) => (v ? new Date(v + ":00+09:00").toISOString() : null);

  // 4.3.3.4 결과 문구가 없을 때 쓰는 계정 안내 (공개판 중립)
  const ACCOUNT_MSG = { timing: "수습 시작", title: "수습 시작 안내", body: "안녕하세요, [이름]님.\n[수습 시작일]부터 수습을 시작해요.\n\n· 주소: [사이트 주소]\n· 아이디: [아이디]\n· 임시 비밀번호: [임시 비밀번호]\n(첫 로그인 때 비밀번호를 바꿔 주세요)" };
  function moveToTrainee(a) {
    const from = curEvalStage(a), trSt = trStageOf(a);
    const nexts = resultsOf(from).filter((r) => r.then !== "close");   // 4.3.3.4 이 평가 단계의 '다음 단계로' 결과
    const tOf = (key) => { const r = nexts.find((x) => x.key === key); const c = r ? resultCode(r, trSt || { kind: "trainee" }) : "4"; return (c && tpl(c)) || (c === "4" ? tpl("4") : null) || ACCOUNT_MSG; };
    const myEvals = S.evals.filter((e) => e.application_id === a.id);
    const weak = myEvals.reduce((n, e) => n + Object.values(e.scores || {}).filter((v) => v === "weak").length, 0);
    const prev = alumniOf(a), P = planOf(a), fromDoc = a.stage === "applied" || !nexts.length;   // 4.3.3.3 평가 단계가 없는 공고는 접수에서 바로 (결과 칸 없음)
    const pick0 = (weak && nexts.find((r) => r.then === "next_cond")) || nexts[0];
    let t = tOf(fromDoc ? "" : pick0?.key);
    const rejoinMsg = (extra = {}) => fillTemplate(`안녕하세요, [이름]님.\n${BRAND.teamName}장입니다.\n\n다시 찬양팀으로 돌아와 주셔서 감사하고 반가워요. 면담에서 나눈 대로 수습 없이 바로 함께하게 되었습니다.\n\n로그인해서 섬김 응답과 배치표를 확인할 수 있어요.\n· 주소: [사이트 주소]\n· 아이디: [아이디]\n· 임시 비밀번호: [임시 비밀번호]\n(첫 로그인 때 비밀번호를 바꿔 주세요)\n\n다시 함께 걸어갈 날들을 기대하며 기도하겠습니다.\n\n○○ 찬양팀장 드림`, ctxOf(a, extra));
    modal({
      step: t.timing, title: `${a.name}님 · ${fromDoc ? "접수" : esc(curEvalStage(a)?.name || "면접")} → 수습 시작`,
      body: `${prev.length ? `<div class="notice warn" style="margin:0;display:flex;flex-direction:column;gap:8px">
            <span>같은 이름의 탈퇴 기록이 있어요: ${prev.map((x) => `${esc(positionName(x.main_position))} · ${x.joined_at ? md(x.joined_at.slice(0, 10)) + " ~ " : ""}${md(x.left_at)} 탈퇴${x.reason ? " (" + esc(x.reason) + ")" : ""}`).join(" / ")}</span>
            <label style="display:flex;gap:8px;align-items:center;font-weight:600;color:var(--ink)"><input class="x2-10" type="checkbox" id="rejoin"> 재가입 — 면담만 하고 수습 없이 바로 정식 (규정 제3조 바항)</label></div>` : ""}
        <div class="x-col x-g14 ${fromDoc ? "hidden" : ""}" id="traineeFields">
        ${weak ? `<p class="notice warn x-m0">평가표에 '미흡'이 ${weak}개 있어요. 판정 기준상 보류 또는 조건부 수습을 검토해 주세요.</p>` : ""}
        <div class="field"><span>${esc(from?.name || "면접")} 결과</span>
          ${resultSeg(nexts, pick0?.key)}</div>
        <label class="field" id="condWrap">조건 (수습 때 함께 볼 점)<input type="text" id="cond" maxlength="500" placeholder="예: 합주 시 타 파트 청취 보완"></label>
        </div>
        <div class="grid2">
          <label class="field">주 포지션<select id="pos"></select></label>
          <label class="field" id="startWrap">수습 시작일 (${traineeStartDayName(P.week_start)})<input type="date" id="start" value="${traineeStartDay(P.week_start)}"></label>
        </div>
        <p class="small muted x-m0">로그인 계정이 만들어지고, 임시 비밀번호가 아래 문구에 들어가요.</p>
        ${msgBox("")}`,
      onInput: (e) => {
        if (e?.target?.closest?.("#res button")) {
          $$("#res button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.target.closest("button"))));
        }
        const rj = !!$("#rejoin")?.checked, pick = nexts.find((r) => r.key === $("#res [aria-pressed=true]")?.dataset.v);
        if (!fromDoc) t = tOf(pick?.key);
        $("#traineeFields").classList.toggle("hidden", rj || fromDoc);
        $("#startWrap").classList.toggle("hidden", rj);
        $("#condWrap").classList.toggle("hidden", rj || pick?.then !== "next_cond");
        $("#mMsg").textContent = rj ? rejoinMsg() : fillTemplate(t.body, ctxOf(a, { traineeStart: $("#start").value }));
        $("#mOk").textContent = rj ? "바로 정식 전환" : "수습 시작";
      },
      confirmLabel: "수습 시작",
      onConfirm: async (close) => {
        const rj = !!$("#rejoin")?.checked;
        const result = fromDoc ? "pass" : $("#res [aria-pressed=true]").dataset.v, pick = nexts.find((r) => r.key === result);
        const start = $("#start").value;
        if (!rj && !start) throw new Error("수습 시작일을 정해 주세요.");
        if (!rj && pick?.then === "next_cond" && !$("#cond").value.trim()) throw new Error("조건을 적어 주세요.");
        const r = await api("/api/start-trainee", rj
          ? { applicationId: a.id, mainPosition: $("#pos").value, rejoin: true }
          : { applicationId: a.id, mainPosition: $("#pos").value, startDate: start, result, condition: pick?.then === "next_cond" ? $("#cond").value : "" });
        if (rj || t.code) await logMessage(a.id, rj ? "7" : t.code);
        await loadAll();
        const text = rj ? rejoinMsg({ tempPassword: r.tempPassword }) : fillTemplate(t.body, ctxOf(app(a.id), { tempPassword: r.tempPassword }));
        close();
        modal({
          step: rj ? "재가입 안내" : t.code === "4" ? "③ 합격 + ④ 수습 시작 안내" : t.title, title: rj ? `${a.name}님 다시 함께해요` : `${a.name}님 수습을 시작했어요`,
          body: `<p class="x-m0">임시 비밀번호 <span class="temp-pw">${esc(r.tempPassword)}</span></p>
            <p class="small muted x-m0">임시 비밀번호는 지금 한 번만 보여요. 문구를 복사해 카톡으로 보내 주세요.</p>${msgBox(text)}`,
          cancelLabel: "닫기", confirmLabel: "문구 복사",
          onConfirm: async () => { toast((await copyText(text)) ? "복사했어요" : "복사하지 못했어요. 문구를 길게 눌러 복사해 주세요"); },
        });
        route();
      },
    });
    loadPositions().then((ps) => {
      $("#pos").innerHTML = ps.map((p) => `<option value="${p.code}" ${p.code === a.applied_position ? "selected" : ""}>${esc(p.name)}</option>`).join("");
    });
  }

  function moveToMember(a) {
    const t = tpl("7");
    modal({
      step: t.timing, title: `${a.name}님 · 수습 → 정식 전환`,
      body: `<p class="x-m0">수습 ${planOf(a).weeks}주를 함께 돌아보고 전환을 결정했다면 진행해 주세요. 멤버 화면에서 '수습' 표시가 사라지고 섬김 배치 대상이 돼요.</p>${msgBox(fillTemplate(t.body, ctxOf(a)))}`,
      confirmLabel: "복사 · 정식 전환",
      onConfirm: async (close) => {
        const { error } = await sb.rpc("advance_application", { p_id: a.id, p_to: "member" });
        if (error) throw new Error(error.message);
        await copyText($("#mMsg").textContent);
        await logMessage(a.id, "7");
        await loadAll();
        close(); toast(`${a.name}님을 정식 팀원으로 맞이했어요`); route();
      },
    });
  }

  // 4.3.3.3 수습 단계가 없는 공고: 접수 · 평가 → 바로 정식 전환 (계정은 이때 만들어요)
  function moveToMemberDirect(a) {
    const est = a.stage === "interview" ? curEvalStage(a) : null, from = a.stage === "applied" ? "접수" : est?.name || "면접";
    const nexts = est ? resultsOf(est).filter((r) => r.then !== "close") : [];   // 4.3.3.4 평가 단계에서면 결과를 골라요
    const fin = pStages(a.posting_id).find((x) => x.kind === "final") || { kind: "final" };
    const pickNow = () => nexts.find((r) => r.key === $("#res [aria-pressed=true]")?.dataset.v) || nexts[0];
    const tNow = () => { const r = pickNow(), c = r ? resultCode(r, fin) : "7"; return (c && tpl(c)) || null; };
    const text = (pw) => { const t = tNow(); return t ? fillTemplate(t.body, ctxOf(a, pw ? { tempPassword: pw } : {})) : ""; };
    const t0 = tpl("7");
    modal({
      step: t0?.timing || "정식 전환", title: `${a.name}님 · ${esc(from)} → 정식 전환`,
      body: `<p class="x-m0">이 공고는 수습 없이 바로 정식 팀원이 돼요. 로그인 계정이 만들어져요.</p>
        ${nexts.length ? `<div class="field"><span>${esc(from)} 결과</span>${resultSeg(nexts, nexts[0].key)}</div>
        <label class="field ${nexts[0].then === "next_cond" ? "" : "hidden"}" id="condWrap">조건 (함께 볼 점)<input type="text" id="cond" maxlength="500"></label>` : ""}
        <label class="field">주 포지션<select id="pos"></select></label>${msgBox(text())}`,
      onInput: (e) => {
        if (e?.target?.closest?.("#res button")) $$("#res button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.target.closest("button"))));
        if (!nexts.length) return;
        $("#condWrap").classList.toggle("hidden", pickNow().then !== "next_cond");
        $("#mMsg").textContent = text();
      },
      confirmLabel: "정식 전환",
      onConfirm: async (close) => {
        const pk = nexts.length ? pickNow() : null, t = tNow();
        if (pk?.then === "next_cond" && !$("#cond").value.trim()) throw new Error("조건을 적어 주세요.");
        const r = await api("/api/start-trainee", { applicationId: a.id, mainPosition: $("#pos").value, direct: true, result: pk?.key || null, condition: pk?.then === "next_cond" ? $("#cond").value : "" });
        if (t) await logMessage(a.id, t.code);
        await loadAll(); close();
        const msg = text(r.tempPassword) + `\n\n· 주소: ${location.origin}/login.html\n· 아이디: ${a.email}\n· 임시 비밀번호: ${r.tempPassword}`;
        modal({ step: "정식 전환", title: `${a.name}님 정식 팀원이 됐어요`,
          body: `<p class="x-m0">임시 비밀번호 <span class="temp-pw">${esc(r.tempPassword)}</span></p>
            <p class="small muted x-m0">임시 비밀번호는 지금 한 번만 보여요. 문구를 복사해 카톡으로 보내 주세요.</p>${msgBox(msg)}`,
          cancelLabel: "닫기", confirmLabel: "문구 복사",
          onConfirm: async () => { toast((await copyText(msg)) ? "복사했어요" : "복사하지 못했어요. 문구를 길게 눌러 복사해 주세요"); } });
        route();
      },
    });
    loadPositions().then((ps) => { $("#pos").innerHTML = ps.map((p) => `<option value="${p.code}" ${p.code === a.applied_position ? "selected" : ""}>${esc(p.name)}</option>`).join(""); });
  }

  function moveToClosed(a, from) {
    // 4.3.3.4 평가 단계에서는 그 단계의 '종료' 결과 + 중도 하차
    const est = from === "interview" ? curEvalStage(a) : null;
    const closes = est ? resultsOf(est).filter((r) => r.then === "close") : null;
    const options = from === "applied" ? ["not_selected", "withdrawn"] : from === "interview" ? (est ? [...closes.map((r) => r.key), "withdrawn"] : ["hold", "reapply", "not_selected", "withdrawn"]) : ["hold", "withdrawn"];   // 4.3.3.1 지원 취소 = 중도 하차 (기록은 남아요)
    const labelOf = (o) => closes?.find((r) => r.key === o)?.label || REASON[o];
    const codeOf = (o) => { const r = closes?.find((x) => x.key === o); return r ? resultCode(r, null) : REASON_TPL[o]; };
    modal({
      step: "종료", title: `${a.name}님 · ${est ? esc(est.name) : STAGES[STAGE_IDX[from]].title} → 종료`,
      body: `<div class="field"><span>종료 사유</span><div class="seg" id="why">${options.map((o, i) =>
          `<button type="button" data-v="${esc(o)}" aria-pressed="${i === 0}">${esc(labelOf(o))}</button>`).join("")}</div></div>
        ${from === "trainee" ? `<p class="small muted x-m0">수습생 계정은 로그인할 수 없게 바뀌어요.</p>` : ""}
        <div id="whyMsg"></div>`,
      onInput: (e) => {
        if (e?.target?.closest?.("#why button")) $$("#why button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.target.closest("button"))));
        const code = codeOf($("#why [aria-pressed=true]").dataset.v);
        const t = code && tpl(code);
        if (!$("#whyMsg").dataset.code || $("#whyMsg").dataset.code !== String(code)) {
          $("#whyMsg").dataset.code = String(code);
          $("#whyMsg").innerHTML = t ? `<span class="step" style="font-size:12px;font-weight:600;color:var(--violet-mid)">${esc(t.title)}</span>${sensitiveNote}${msgBox(fillTemplate(t.body, ctxOf(a)))}`
            : `<p class="small muted x-m0">보낼 표준 문구가 없는 사유예요.</p>`;
        }
      },
      confirmLabel: "종료 처리",
      onConfirm: async (close) => {
        const reason = $("#why [aria-pressed=true]").dataset.v;
        const { error } = await sb.rpc("advance_application", { p_id: a.id, p_to: "closed", p_reason: reason });
        if (error) throw new Error(error.message);
        const code = codeOf(reason) && tpl(codeOf(reason)) ? codeOf(reason) : null;
        if (code) { await copyText($("#mMsg").textContent); await logMessage(a.id, code); }
        await loadAll();
        close(); toast(code ? "종료했어요. 문구를 복사했어요" : "종료했어요"); route();
      },
    });
  }

  // ---------------------------------------------------------------- 지원자 상세
  let detailTab = null;
  const deepSeen = new Set();   // 알림으로 들어온 주소는 한 번만 그 자리로 (015)
  async function renderDetail(id, sub) {
    const a = app(id);
    if (!a) { $("#content").innerHTML = `<div class="empty">지원자를 찾을 수 없습니다. 이미 지워졌을 수 있어요. <a href="#pipeline">모집·수습으로</a></div>`; return; }
    const { data: weeks } = await sb.from("trainee_weeks").select("*").eq("application_id", id).order("week");
    const P = planOf(a);
    // 4.3.3.3 '출석에서 가져와요' 칸이 있으면 그 사람의 출석 기록 (팀 운영이 켜져 있을 때)
    const att = a.user_id && PRODUCTS.on("ops") && P.fields.some((f) => f.kind === "attend")
      ? ((await sb.from("attendance").select("kind, status, meeting_id, team_meetings(meeting_date)").eq("member_id", a.user_id)).data || []) : [];
    const deepWeek = /^week\d{1,2}$/.test(sub || "") && +sub.slice(4) >= 1 && +sub.slice(4) <= P.weeks && !deepSeen.has(location.hash) ? +sub.slice(4) : 0;
    if (deepWeek) { deepSeen.add(location.hash); detailTab = { id, tab: "trainee" }; }
    if (!detailTab || detailTab.id !== id) detailTab = { id, tab: a.stage === "trainee" || a.stage === "member" ? "trainee" : "eval" };

    // 4.3.3.2 단계 줄 = 그 공고의 단계 (공고가 없으면 예전 네 단계)
    const ps = pStages(a.posting_id), stageLabel = { applied: "지원", interview: "면접", trainee: "수습", member: "정식 전환" };
    const order = ps.length ? ps.map((x) => ({ coarse: KIND_COARSE[x.kind], label: x.kind === "eval" ? x.name : stageLabel[KIND_COARSE[x.kind]], st: x }))
      : ["applied", "interview", "trainee", "member"].map((c) => ({ coarse: c, label: stageLabel[c], st: null }));
    const at = (c) => order.findIndex((o) => o.st ? o.st.id === a.stage_id : false);
    const byCoarse = (c) => order.findIndex((o) => o.coarse === c);
    const reached = a.stage === "closed" ? (at() >= 0 && order[at()].coarse === a.closed_from ? at() : byCoarse(a.closed_from)) : (at() >= 0 ? at() : byCoarse(a.stage));
    const stages = order.map((o, i) => {
      if (a.stage === "closed" && i === reached) return `<li class="closed">${esc(o.label)} · ${esc(keyLabel(a.closed_reason, a.posting_id))}</li>`;
      if (i < reached) return `<li>${esc(o.label)} 완료</li>`;
      if (i === reached) {
        const tw = tstate(a);
        const label = o.coarse !== "trainee" ? esc(o.label) : tw.paused ? `수습 ${tw.nextWeek}주차 연기 중` : tw.week ? `수습 ${Math.min(tw.week, P.weeks)}주차` : "수습 시작 전";
        return `<li class="now">${label}</li>`;
      }
      return `<li class="todo">${esc(o.label)}</li>`;
    }).join("");
    const pcols = (() => { const keep = PB.posting; PB.posting = a.posting_id || "all"; const c = boardCols(); PB.posting = keep; return c; })();
    const curCol = colOf(a, pcols), nextCol = curCol ? pcols[curCol.i + 1] : null;
    const active = ["applied", "interview", "trainee"].includes(a.stage);

    // 평가 단계마다 평가표 탭 (공고에 평가 단계가 없으면 예전 '면접 평가표' 하나)
    const evs = evalStages(a.posting_id);
    const evalTabs = evs.length ? evs.map((x) => [`eval:${x.id}`, `${x.name} 평가표`]) : [["eval:", "면접 평가표"]];
    const tabs = [...evalTabs, ...(a.trainee_start ? [["trainee", "수습 기록"]] : []), ["app", "지원서"], ["log", "안내 기록"]];
    if (detailTab.tab === "eval") detailTab.tab = a.stage === "interview" && curEvalStage(a) ? `eval:${curEvalStage(a).id}` : evalTabs[0][0];
    if (!tabs.some(([k]) => k === detailTab.tab)) detailTab.tab = evalTabs[0][0];

    $("#content").innerHTML = `
      <a href="#pipeline" style="font-size:13px;font-weight:600;text-decoration:none;align-self:flex-start">‹ 모집·수습</a>
      <section class="headcard">
        <div class="x-col x-g6">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h1 class="page-title">${esc(a.name)}</h1>
            <span class="chip chip-violet">${esc(positionName(a.applied_position))}</span>${livePostings().length > 1 && postingOf(a.posting_id) ? `<span class="chip">${esc(postingOf(a.posting_id).title)}</span>` : ""}</div>
          <span class="small muted">${esc(a.phone)} · ${esc(a.email)}${a.small_group ? " · " + esc(a.small_group) : ""} · ${md(a.created_at.slice(0, 10))} 지원</span>
        </div>
        <ol class="stages" aria-label="진행 단계">${stages}</ol>
        <div class="x-row x-wrap x-g8" style="align-items:center">
          <select class="select" id="sendSel" aria-label="안내 문구 보내기" style="width:auto"><option value="">안내 문구 보내기…</option>
            ${S.templates.map((t) => `<option value="${t.code}">${esc(t.title)}${sent(a.id, t.code) ? " ✓" : ""}</option>`).join("")}</select>
          ${active && nextCol && curCol.next ? `<button type="button" class="btn btn-primary" id="dNext">${esc(curCol.next)}</button>` : ""}
          ${active ? `<button type="button" class="btn btn-danger" id="dClose">종료</button>` : ""}
        </div>
      </section>
      <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${detailTab.tab === k}">${l}</button>`).join("")}</div>
      <div id="tabBody"></div>`;

    $("#sendSel").onchange = (e) => { if (e.target.value) { openMessage(a, e.target.value); e.target.value = ""; } };
    $("#dNext")?.addEventListener("click", () => openMoveTo(a, nextCol));
    $("#dClose")?.addEventListener("click", () => openMove(a, "closed"));
    $(".tabs").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b) { detailTab.tab = b.dataset.tab; renderDetail(id); } };

    const body = $("#tabBody");
    if (detailTab.tab.startsWith("eval:")) renderEval(a, body, evs.find((x) => `eval:${x.id}` === detailTab.tab) || null);
    if (detailTab.tab === "trainee") renderWeeks(a, weeks || [], body, att);
    if (deepWeek) {
      const row = body.querySelector(`.weekrow[data-week="${deepWeek}"]`);
      if (row) {
        row.scrollIntoView({ block: "center" }); row.classList.add("deep-hit");
        const note = row.querySelector("textarea[data-field]");
        if (note && !note.value.trim()) note.focus({ preventScroll: true });
        else toast(`${deepWeek}주차 기록은 이미 남겼어요. 고칠 수 있어요`, 3500);
      }
    }
    if (detailTab.tab === "app") renderAppTab(a, body);
    if (detailTab.tab === "log") renderLog(a, body);
  }

  function renderEval(a, body, st) {
    const sc = scaleOf(st), items = itemsOf(st), who = evaluatorsOf(st), iAm = who.some((m) => m.id === S.me.id);
    const evals = evalsAt(a, st);
    const mine = evals.find((e) => e.interviewer_id === S.me.id) || { scores: {}, note: "" };
    const others = who.filter((m) => m.id !== S.me.id);
    const F = evalFlags(st, evals);
    const filled = Object.keys(mine.scores || {}).length;
    const TONE = { ok: "chip-ok", mid: "chip-mid", weak: "chip-bad" };
    const chip = (v) => v != null && v !== "" ? `<span class="chip ${TONE[toneOf(sc, v)] || "chip-violet"}">${esc(gradeName(sc, v))}</span>` : `<span class="small x2-16">—</span>`;
    const choices = sc.type === "grade" ? sc.grades.map((g) => [g.k, g.name, toneOf(sc, g.k)])
      : Array.from({ length: Math.max(0, Math.min(11, sc.max - sc.min + 1)) }, (_, i) => [String(sc.min + i), String(sc.min + i), ""]);
    const ruleText = [F.r.weak ? `'${F.lowName}' ${F.r.weak.count || 1}개 이상이면 보류 또는 조건부 수습` : "", F.r.pass?.avg != null ? `평균 ${F.r.pass.avg} 이상이면 합격 기준 넘음` : ""].filter(Boolean).join(" · ");
    let prevArea = null;
    body.innerHTML = `<section class="x-col x-g14">
      <div class="verdict ${F.review ? "warn" : "ok"}"><b>${F.review ? `'${esc(F.lowName)}' ${F.low}개 — 보류 또는 조건부 수습 검토` : F.r.weak ? `'${esc(F.lowName)}' 없음` : "참고 표시 없음"}${F.pass ? ` · 합격 기준 넘음 (평균 ${(Math.round(F.avg * 10) / 10)})` : ""}</b>
        <span class="small">${iAm ? `내 평가 ${filled} / ${items.length} 입력` : "평가자가 아니라서 읽기만 해요"}${ruleText ? ` · 판정 기준: ${esc(ruleText)}` : ""}</span></div>
      ${a.interview_result && (!st || st === evalStages(a.posting_id).slice(-1)[0]) ? `<p class="notice ${resultsOf(st || curEvalStage(a), true).find((r) => r.key === a.interview_result)?.then?.startsWith("next") ?? a.interview_result.startsWith("pass") ? "ok" : "warn"}" style="margin:0">${esc((st || curEvalStage(a))?.name || "면접")} 결과: ${esc(keyLabel(a.interview_result, a.posting_id))}${a.interview_condition ? " · 조건: " + esc(a.interview_condition) : ""}</p>` : ""}
      ${!items.length && st && (S.sitems || []).length ? `<p class="notice x-m0">이 단계에 평가표 항목이 없어요. 공고 관리 › 전형에서 더해 주세요.</p>` : ""}
      <div class="evaltable"><table>
        <thead><tr><th>영역</th><th>항목</th>${others.map((m) => `<th>${esc(m.name)}</th>`).join("")}${iAm ? `<th class="me">내 평가 · ${esc(S.me.name)}</th>` : ""}</tr></thead>
        <tbody>${items.map((it) => {
          const start = it.area !== prevArea; prevArea = it.area;
          return `<tr class="${start ? "area-start" : ""}"><td class="area">${start ? esc(it.area) : ""}</td><td class="x-b">${esc(it.label)}</td>
            ${others.map((m) => `<td>${chip(evals.find((e) => e.interviewer_id === m.id)?.scores?.[it.code])}</td>`).join("")}
            ${iAm ? `<td><div class="seg" role="radiogroup" aria-label="${esc(it.label)}" data-item="${it.code}">${choices.map(([k, t, tone]) =>
              `<button type="button" data-v="${esc(k)}" ${tone ? `data-tone="${tone}"` : ""} aria-pressed="${String(mine.scores?.[it.code]) === k}">${esc(t)}</button>`).join("")}</div></td>` : ""}</tr>`;
        }).join("")}</tbody></table></div>
      <div class="notes3">
        ${others.map((m) => `<div><b>${esc(m.name)} 메모</b><span class="x2-32">${esc(evals.find((e) => e.interviewer_id === m.id)?.note) || `<span class="muted small">아직 없어요</span>`}</span></div>`).join("")}
        ${iAm ? `<label class="x2-11"><b class="x2-17">내 메모</b>
          <textarea id="myNote" maxlength="1000" placeholder="면접에서 나눈 이야기, 수습 때 함께 볼 점" style="border:0;padding:0;min-height:60px;resize:vertical;outline:none;font-size:14px">${esc(mine.note || "")}</textarea></label>` : ""}
      </div></section>`;
    if (!iAm) return;
    const sid = st?.id || null;
    const mineNow = () => S.evals.find((e) => e.application_id === a.id && e.interviewer_id === S.me.id && (!st || evalStageOf(e, a) === sid));
    const save = async (patch) => {
      const cur = mineNow();
      const row = { application_id: a.id, interviewer_id: S.me.id, ...(sid ? { stage_id: sid } : {}), scores: cur?.scores || {}, note: cur?.note ?? null, ...patch };
      const { data, error } = await sb.from("interview_evaluations").upsert(row, sid ? { onConflict: "application_id,stage_id,interviewer_id" } : undefined).select().single();
      if (error) { toast("저장하지 못했습니다"); return false; }
      S.evals = S.evals.filter((e) => e !== cur).concat([data]);
      return true;
    };
    body.querySelectorAll(".seg[data-item]").forEach((g) => g.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const scores = { ...(mineNow()?.scores || {}) };
      if (String(scores[g.dataset.item]) === b.dataset.v) delete scores[g.dataset.item]; else scores[g.dataset.item] = b.dataset.v;
      if (await save({ scores })) renderEval(a, body, st);
    }));
    $("#myNote").addEventListener("change", async (e) => { if (await save({ note: e.target.value.trim() || null })) toast("메모를 저장했어요"); });
  }

  // 4.3.3.3 수습 기록: 주 수 · 주차 제목 · 리더 안내 · 기록 칸이 공고의 수습 설정을 따라요
  const ATT_TEXT = { present: ["출석", "chip-ok"], late: ["지각", "chip-mid"], absent: ["결석", "chip-bad"], excused: ["사유", "chip-mid"] };
  const twVal = (r, key) => (key in TRAINEE_COLS ? r[key] : (r.values || {})[key]) ?? null;
  const weekRange = (P, s) => P.week_start === "practice" ? `${md(ACT.date("practice", s))} – ${md(addDays(s, 1))}` : `${md(s)} – ${md(addDays(s, 6))}`;
  function renderWeeks(a, weeks, body, att = []) {
    const leaders = admins(), P = planOf(a), opsOn = PRODUCTS.on("ops");
    const list = pp(a.id), st = tstate(a), w = st.week;
    const canPostpone = (n) => a.stage === "trainee" && n >= Math.max(st.paused ? st.nextWeek : w, 1);
    // 팀 운영을 안 쓰면 '출석에서 가져와요' 칸은 직접 체크해요
    const kindOf = (f) => (f.kind === "attend" && !opsOn ? "check" : f.kind);
    const leftF = P.fields.filter((f) => ["check", "attend"].includes(kindOf(f))), rightF = P.fields.filter((f) => ["person", "memo"].includes(kindOf(f)));
    const editF = P.fields.filter((f) => kindOf(f) !== "attend");
    const attSeg = (field, val) => `<div class="seg" data-field="${field}">
      <button type="button" data-v="true" data-tone="ok" aria-pressed="${val === true}">참석</button>
      <button type="button" data-v="false" data-tone="no" aria-pressed="${val === false}">불참</button></div>`;
    const attOf = (f, s) => {
      const end = addDays(s, 6), src = f.source || "practice";
      const hit = att.find((x) => x.kind === src && (x.team_meetings?.meeting_date || "") >= s && (x.team_meetings?.meeting_date || "") <= end);
      return hit && ATT_TEXT[hit.status] ? `<span class="chip ${ATT_TEXT[hit.status][1]}" style="align-self:flex-start">${ATT_TEXT[hit.status][0]}</span>` : `<span class="small muted">${a.user_id ? "출석 기록 없음" : "계정이 없어요"}</span>`;
    };
    body.innerHTML = `<section class="x-col x-g12">
      <p class="lead x-m0">주마다 기록을 남겨요. 마지막 ${P.weeks}주차에 이 기록을 함께 보고 전환을 결정해요. 주차 · 기록 칸은 공고 관리 › 전형 › 수습에서 바꿔요.</p>
      ${a.interview_condition ? `<p class="notice warn x-m0">조건부 수습 · ${esc(a.interview_condition)}</p>` : ""}
      ${st.paused ? `<p class="notice warn x-m0">${st.nextWeek}주차가 미뤄져 있어요 · ${fmtDate(st.resume, { weekday: "short" })}부터 다시 시작해요</p>` : ""}
      ${P.items.map((info) => {
        const n = info.week;
        const r = weeks.find((x) => x.week === n) || { week: n };
        const sat = traineeWeekSat(a.trainee_start, n, list);
        const moved = list.filter((p) => p.from_week === n).map((p) => `
          <div class="postpone" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 14px;border-radius:12px;background:var(--warn-bg);color:var(--warn);font-size:13px;font-weight:600">
            <span>${n}주차부터 ${p.weeks}주 연기${p.reason ? " · " + esc(p.reason) : ""}</span>
            <span class="small" style="font-weight:500;color:#8A5A3A">${esc(memberName(p.created_by))} · ${fmtDate(p.created_at)}</span>
            ${a.stage === "trainee" ? `<button type="button" class="btn btn-ghost btn-sm x-mla" data-undo="${p.id}">되돌리기</button>` : ""}
          </div>`).join("");
        return `${moved}<article class="weekrow ${n === w && !st.paused ? "now" : ""}" data-week="${n}">
          <div class="x-col x-g4"><span class="wk">${n}주</span><span class="wt">${esc(info.title)}</span>
            <span class="small muted">${weekRange(P, sat)}</span>
            ${info.leader_note ? `<span class="small" style="color:var(--muted-2);white-space:pre-wrap">${esc(info.leader_note)}</span>` : ""}
            ${canPostpone(n) ? `<button type="button" class="btn btn-ghost btn-sm" data-postpone="${n}" style="align-self:flex-start;margin-top:6px">이 주부터 미루기</button>` : ""}</div>
          <div class="x-col x-g10">
            ${leftF.map((f) => `<div class="x-col x-g4"><span class="small muted x-b">${esc(f.label)}</span>${kindOf(f) === "attend" ? attOf(f, sat) : attSeg(f.key, twVal(r, f.key))}</div>`).join("")}
          </div>
          <div class="x-col x-g8">
            ${rightF.map((f) => kindOf(f) === "person"
              ? `<label class="field x-12">${esc(f.label)}<select class="select" data-field="${f.key}" style="min-height:34px;font-size:14px">
              <option value="">선택</option>${leaders.map((m) => `<option value="${m.id}" ${twVal(r, f.key) === m.id ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select></label>`
              : `<textarea class="input" data-field="${f.key}" maxlength="500" placeholder="${esc(f.hint || f.label)}" aria-label="${esc(f.label)}">${esc(twVal(r, f.key) || "")}</textarea>`).join("")}
            <div data-wconflict></div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <span class="small muted">${r.updated_by ? `${esc(memberName(r.updated_by))} · ${fmtDate(r.updated_at)} 저장` : ""}</span>
              ${editF.length ? `<button type="button" class="btn btn-soft btn-sm" data-save>저장</button>` : ""}</div>
          </div></article>`;
      }).join("")}
      ${a.stage === "trainee" ? `<div class="decision"><span style="display:flex;flex-direction:column;gap:2px;margin-right:8px"><b class="x-14">수습 ${P.weeks}주를 마치고 결정</b>
        <span class="small muted">정식 전환을 누르면 ⑦ 전환 통보 문구가 떠요</span></span>
        <button type="button" class="btn btn-primary" id="decConvert">정식 전환</button>
        <button type="button" class="btn btn-ghost" id="decClose">보류 · 중도 하차</button></div>` : ""}
    </section>`;

    body.querySelectorAll(".weekrow").forEach((row) => {
      row.querySelectorAll(".seg").forEach((g) => g.addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        const on = b.getAttribute("aria-pressed") !== "true";
        g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(on && x === b)));
      }));
      // 020: 연 때의 값 기준으로 저장 — 같은 주차를 다른 리더가 먼저 고쳤으면 덮어쓰지 않고 알려 줌
      const r0 = weeks.find((x) => x.week === +row.dataset.week) || {};
      const wbase = Object.fromEntries(editF.map((f) => [f.key, twVal(r0, f.key)]));
      row.querySelector("[data-save]")?.addEventListener("click", async (ev) => {
        const week = +row.dataset.week;
        const after = Object.fromEntries(editF.map((f) => {
          if (kindOf(f) === "check") { const p = row.querySelector(`.seg[data-field="${f.key}"] [aria-pressed=true]`); return [f.key, p ? p.dataset.v === "true" : null]; }
          const el = row.querySelector(`[data-field="${f.key}"]`);
          return [f.key, (kindOf(f) === "memo" ? el.value.trim() : el.value) || null];
        }));
        const btn = ev.currentTarget; btn.disabled = true;
        let res;
        try { res = await saveRpc("save_trainee_week", { p_application_id: a.id, p_week: week, p_before: wbase, p_after: after }); }
        catch (e) { btn.disabled = false; return toast(e.message || "저장하지 못했습니다"); }
        btn.disabled = false;
        if (res.conflict) {
          res.conflict.forEach((c) => (wbase[c.field] = c.now));
          const shown = res.conflict.map((c) => { const f = P.fields.find((x) => x.key === c.field) || { label: c.field, kind: "memo" };
            return { label: f.label, field: f.kind === "person" ? "leader_id" : "note", now: kindOf(f) === "check" ? (c.now == null ? null : c.now ? "참석" : "불참") : c.now }; });
          row.querySelector("[data-wconflict]").innerHTML = conflictBox(shown, "확인했으면 저장을 한 번 더 누르세요. 내가 적은 값으로 바꿔요.");
          return;
        }
        toast(`${week}주차 기록을 저장했어요`);
        renderDetail(a.id);
      });
    });
    $("#decConvert")?.addEventListener("click", () => openMove(a, "member"));
    $("#decClose")?.addEventListener("click", () => openMove(a, "closed"));
    body.querySelectorAll("[data-postpone]").forEach((b) => b.addEventListener("click", () => openPostpone(a, +b.dataset.postpone)));
    body.querySelectorAll("[data-undo]").forEach((b) => b.addEventListener("click", () => {
      const p = list.find((x) => String(x.id) === b.dataset.undo);
      modal({
        title: `${p.from_week}주차 연기 되돌리기`,
        body: `<p class="x-m0">${p.from_week}주차부터 ${p.weeks}주 미뤘던 일정을 원래대로 돌려요.</p>`,
        confirmLabel: "되돌리기",
        onConfirm: async (close) => {
          const { error } = await sb.from("trainee_postpones").delete().eq("id", p.id);
          if (error) throw new Error("되돌리지 못했습니다");
          S.postpones = S.postpones.filter((x) => x.id !== p.id);
          close(); toast("일정을 되돌렸어요"); renderDetail(a.id);
        },
      });
    }));
  }

  function openPostpone(a, from) {
    const list = pp(a.id);
    const preview = () => {
      const k = +$("#ppWeeks").value;
      const after = list.concat([{ from_week: from, weeks: k }]);
      $("#ppPreview").innerHTML = Array.from({ length: planOf(a).weeks }, (_, k) => k + 1).map((n) => {
        const before = traineeWeekSat(a.trainee_start, n, list), now = traineeWeekSat(a.trainee_start, n, after);
        return `<div style="display:grid;grid-template-columns:48px 1fr;gap:8px;padding:4px 0;${n < from ? "color:var(--faint)" : ""}">
          <b>${n}주</b><span>${before === now ? md(before) + " (그대로)" : `${md(before)} → <b class="x2-17">${md(now)}</b>`}</span></div>`;
      }).join("");
    };
    modal({
      step: "수습 일정", title: `${a.name}님 · ${from}주차부터 미루기`,
      body: `<p class="x-m0">${from > 1 ? `1~${from - 1}주차 날짜와 기록은 그대로 두고, ` : ""}${from}주차부터 뒤로 밀어요.</p>
        <div class="grid2">
          <label class="field">얼마나 미룰까요<select id="ppWeeks">${[1, 2, 3, 4].map((k) => `<option value="${k}">${k}주</option>`).join("")}</select></label>
          <label class="field">사유 (리더십만 봐요)<input type="text" id="ppReason" maxlength="200" placeholder="예: 가족 일정으로 불참"></label>
        </div>
        <div id="ppPreview" style="background:var(--bg);border-radius:12px;padding:12px 16px;font-size:13px"></div>
        <p class="small muted x-m0">수습생 홈의 주차와 일정도 함께 바뀌어요. 바뀐 일정은 카톡으로 따로 알려 주세요.</p>`,
      onInput: preview,
      confirmLabel: "미루기",
      onConfirm: async (close) => {
        const row = { application_id: a.id, from_week: from, weeks: +$("#ppWeeks").value, reason: $("#ppReason").value.trim() || null, created_by: S.me.id };
        const { data, error } = await sb.from("trainee_postpones").insert(row).select().single();
        if (error) throw new Error(error.message || "미루지 못했습니다");
        S.postpones.push(data);
        close(); toast(`${from}주차부터 ${row.weeks}주 미뤘어요`); renderDetail(a.id);
      },
    });
  }

  function renderAppTab(a, body) {
    const q = [a.q_practice && `${ACT.n("meeting")} 참여`, a.q_sunday && `${WK.name} 예배 참여`, a.q_group && "순모임 참여"].filter(Boolean);
    body.innerHTML = `<section class="card bordered"><dl class="kv" style="grid-template-columns:140px minmax(0,1fr);gap:14px 20px;line-height:1.65">
      <dt>지원 자격</dt><dd>${q.join(" · ")} ${q.length === 3 ? `<span class="chip chip-ok">3항목 확인</span>` : ""}</dd>
      <dt>연락처</dt><dd>${esc(a.phone)}</dd><dt>이메일</dt><dd>${esc(a.email)}</dd><dt>순모임</dt><dd>${esc(a.small_group) || "—"}</dd>
      <dt>기수 · 생년월일</dt><dd>${a.cohort ? a.cohort + "기" : "—"} · ${a.birth_date ? birthLabel(a.birth_date) : "—"}</dd>
      <dt>지원 포지션</dt><dd>${esc(positionName(a.applied_position))}</dd>
      <dt>지원 동기</dt><dd>${esc(a.motivation) || "—"}</dd><dt>이루고 싶은 것</dt><dd>${esc(a.goal) || "—"}</dd>${answersHTML(a)}
      <dt>서약</dt><dd>${esc(a.pledge_title)} · ${fmtDate(a.pledged_at)} 서약
        <details class="x-mt8"><summary class="x2-18">원문 보기</summary><div class="pledge-box x-mt8">${esc(a.pledge_content)}</div></details></dd>
      <dt>관리자 메모</dt><dd><textarea class="input x2-19" id="memo" maxlength="1000" placeholder="리더십끼리만 보는 메모">${esc(a.admin_memo || "")}</textarea>
        <div class="x-mt8" id="memoConflict"></div></dd>
    </dl></section>
    <div class="x-row x-wrap x-g8" style="align-items:center"><button type="button" class="btn btn-sm btn-danger" id="appDelete">지원서 삭제</button>
      <span class="small muted">되돌릴 수 없어요. 기록을 남기려면 '종료'에서 중도 하차로 옮겨요.</span></div>`;
    $("#appDelete").onclick = () => deleteApplication(a);
    // 020: 연 때의 메모를 기준으로 저장 — 그 사이 다른 리더가 고쳤으면 덮어쓰지 않고 알려 줌
    let memoBase = a.admin_memo || null;
    const saveMemo = async () => {
      const v = $("#memo").value.trim() || null;
      const r = await saveRpc("save_fields", { p_table: "applications", p_key: { id: a.id }, p_before: { admin_memo: memoBase }, p_after: { admin_memo: v } });
      if (r.conflict) {
        memoBase = r.conflict[0]?.now ?? null;
        $("#memoConflict").innerHTML = conflictBox(r.conflict, `지금 저장된 메모는 아래와 같아요. 내 내용은 칸에 그대로 있어요. 합쳐서 고친 뒤
          <button type="button" class="btn btn-soft btn-sm" id="memoForce">내 내용으로 저장</button>`)
          + `<div class="note-box" style="white-space:pre-wrap;margin-top:8px">${esc(memoBase || "(비어 있음)")}</div>`;
        $("#memoForce").onclick = saveMemo;
        return;
      }
      memoBase = v; a.admin_memo = v; $("#memoConflict").innerHTML = ""; toast("메모를 저장했어요");
    };
    $("#memo").addEventListener("change", () => saveMemo().catch((e) => toast(e.message)));
  }

  function renderLog(a, body) {
    const logs = S.logs.filter((l) => l.application_id === a.id);
    body.innerHTML = `<section class="loglist">${logs.length ? logs.map((l) => `<div><span class="muted x-b">${fmtDate(l.sent_at, { hour: "numeric", minute: "2-digit" })}</span>
        <b>${esc(tpl(l.template_code)?.title || l.template_code)}</b><span class="muted">${esc(memberName(l.sent_by))}</span></div>`).join("")
      : `<div><span class="muted">아직 보낸 안내가 없어요</span></div>`}</section>
      <p class="small muted x-m0">지원자가 "지금 내가 어느 단계에 있는지" 항상 알 수 있게 하는 게 목적이에요. 위의 "안내 문구 보내기"로 보내면 여기에 남아요.</p>`;
  }
  // ---------------------------------------------------------------- 4.3.3.1 공고 (migration_052)
  //  공고마다 포지션 · 접수 기간 · 신청서 질문 · 전형 단계가 따로예요. 공고 하나에 전형 하나
  //  전형 단계는 4.3.3.1에서 보기만 — 평가표 · 평가자(4.3.3.2) · 수습 주차(4.3.3.3)는 다음 업데이트에서
  const PB = { posting: "", tab: "basic", stage: "" };   // 보드에서 고른 공고 · 공고 설정 탭 · 펼친 단계
  const POST_STATUS = { draft: "준비 중", open: "받는 중", closed: "끝남" };
  const STAGE_KIND = { doc: "서류", eval: "평가", trainee: "수습", final: "정식" };
  // 질문 종류 이름은 구글 폼과 같게 (숫자 = 단답형에 숫자만, 동의 = 체크 하나를 꼭 해야 하는 칸 — 구글 폼에는 따로 없어요)
  const Q_KIND = { short: "단답형", long: "장문형", one: "객관식 질문", many: "체크박스", number: "단답형 · 숫자", date: "날짜", agree: "동의 체크박스" };
  const Q_ICON = {
    short: '<path d="M4 10h12M4 14h8"/>', long: '<path d="M4 7h16M4 11h16M4 15h16M4 19h10"/>', one: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
    many: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>', number: '<path d="M9 4 7 20M17 4l-2 16M4 9h16M3 15h16"/>',
    date: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', agree: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>' };
  const Q_TONE = { short: "chip-pre", long: "chip-pre", number: "chip-pre", one: "chip-violet", many: "chip-violet", date: "chip-mid", agree: "chip-ok" };
  const qKindChip = (k) => `<span class="chip ${Q_TONE[k]}" style="gap:6px;min-width:128px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Q_ICON[k]}</svg>${Q_KIND[k]}</span>`;
  const postings = () => (S.postings || []).slice().sort((a, b) => +(a.status === "closed") - +(b.status === "closed") || a.sort_order - b.sort_order || String(a.created_at).localeCompare(String(b.created_at)));
  const livePostings = () => postings().filter((p) => p.status !== "closed");
  const postingOf = (id) => (S.postings || []).find((p) => p.id === id);
  /** @type {(pid: string) => PostingStage[]} */
  const pStages = (pid) => (S.pstages || []).filter((s) => s.posting_id === pid && !s.hidden_at).sort((a, b) => a.sort_order - b.sort_order);
  const pQuestions = (pid, hidden = false) => (S.pquestions || []).filter((q) => q.posting_id === pid && !!q.hidden_at === hidden).sort((a, b) => a.sort_order - b.sort_order);
  const stageName = (s) => s.kind === "trainee" ? `수습 ${s.config?.weeks || 4}주` : s.name;
  // 4.3.3.3 지원자의 수습 설정 = 지금 있는 수습 단계 → 그 공고의 수습 단계 → 공고 없는 예전 지원서는 5주
  /** @type {(a: Row<"applications">) => PostingStage | null} */
  const trStageOf = (a) => (S.pstages || []).find((x) => x.id === a.stage_id && x.kind === "trainee") || pStages(a.posting_id).find((x) => x.kind === "trainee") || null;
  /** @type {(a: Row<"applications">) => TraineePlan} */
  const planOf = (a) => { const st = trStageOf(a); return traineePlan(st ? st.config : { weeks: 5 }); };
  // ---- 4.3.3.2 평가 단계 (migration_053): 평가표 · 척도 · 참고 표시 · 평가자
  const KIND_COARSE = { doc: "applied", eval: "interview", trainee: "trainee", final: "member" };
  const ro = (w) => { const c = String(w).charCodeAt(String(w).length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 && c % 28 !== 8 ? "으로" : "로"; };
  const DEF_SCALE = { type: "grade", grades: [{ k: "ok", name: "충분", pts: 3 }, { k: "mid", name: "보완 필요", pts: 2 }, { k: "weak", name: "미흡", pts: 1 }] };
  const evalStages = (pid) => pStages(pid).filter((s) => s.kind === "eval");
  // 지원자가 지금 있는(또는 마지막으로 있던) 평가 단계 · 평가 기록의 단계 (예전 기록에 단계가 없으면 첫 평가 단계)
  const curEvalStage = (a) => { const es = evalStages(a.posting_id); return es.find((s) => s.id === a.stage_id) || es[0] || null; };
  const evalStageOf = (e, a) => e.stage_id || evalStages(a.posting_id)[0]?.id || null;
  // 4.3.3.4 평가 단계 결과 · 들어올 때 문구 (posting_stages.config.results · enter_template — migration_055 설명)
  //  then: next(다음 단계로) · next_cond(다음 단계로 · 조건을 적어요) · close(종료) / template_code: auto(다음 단계에 맞춰) · ''(안 보냄) · 코드
  const RES_THEN = { next: "다음 단계로", next_cond: "다음 단계로 · 조건을 적어요", close: "종료" };
  /** @type {(st: PostingStage) => PostingStage | null} */
  const nextStageOf = (st) => { const ss = pStages(st.posting_id); return ss[ss.findIndex((x) => x.id === st.id) + 1] || null; };
  /** @param {PostingStage | null} st @param {boolean} [all] 숨긴 결과도 @returns {EvalResult[]} */
  function resultsOf(st, all = false) {
    const given = st && Array.isArray(st.config?.results) && st.config.results.length ? st.config.results : null;
    if (given) return given.filter((r) => all || !r.hidden).map((r) => ({ tone: "", template_code: "auto", ...r }));
    const nx = st ? nextStageOf(st) : null, toTr = !st || nx?.kind === "trainee";
    return [{ key: "pass", label: toTr ? RESULT.pass : "합격", tone: "ok", then: "next", template_code: "auto" },
      { key: "pass_cond", label: toTr ? RESULT.pass_cond : "조건부 합격", tone: "", then: "next_cond", template_code: "auto" },
      { key: "hold", label: REASON.hold, tone: "mid", then: "close", template_code: "auto" },
      { key: "reapply", label: REASON.reapply, tone: "gray", then: "close", template_code: "auto" },
      { key: "not_selected", label: REASON.not_selected, tone: "gray", then: "close", template_code: "auto" }];
  }
  // 이 평가 단계로 들어올 때 보낼 문구 코드 (auto = 첫 평가 단계면 ②)
  /** @type {(st: Partial<PostingStage> | null) => string} */
  const enterCode = (st) => { const c = st?.config?.enter_template ?? "auto"; return c === "auto" ? (st && evalStages(st.posting_id)[0]?.id === st.id ? "2" : "") : c; };
  // 결과 r을 골라 to 단계(없으면 종료)로 갈 때 보낼 문구 코드
  /** @type {(r: EvalResult, to: Partial<PostingStage> | null) => string} */
  const resultCode = (r, to) => {
    if (r.template_code !== "auto") return r.template_code || "";
    if (r.then === "close") return REASON_TPL[r.key] || "";
    return !to ? "" : to.kind === "trainee" ? "4" : to.kind === "final" ? "7" : to.kind === "eval" ? enterCode(to) : "";
  };
  // 기록에 남은 결과 · 종료 사유 key → 이름 (그 공고의 평가 단계 결과 → 기본 이름)
  /** @type {(key: string | null, pid?: string | null) => string} */
  const keyLabel = (key, pid) => {
    if (!key) return "";
    for (const st of (S.pstages || []).filter((x) => x.kind === "eval" && (!pid || x.posting_id === pid))) { const r = (st.config?.results || []).find((y) => y.key === key); if (r) return r.label; }
    return REASON[key] || RESULT[key] || key;
  };
  const resultSeg = (list, pick) => `<div class="seg" id="res">${list.map((r) => `<button type="button" data-v="${esc(r.key)}" aria-pressed="${r.key === pick}">${esc(r.label)}</button>`).join("")}</div>`;
  const evalsAt = (a, st) => S.evals.filter((e) => e.application_id === a.id && (!st || evalStageOf(e, a) === st.id));
  const scaleOf = (st) => st?.config?.scale || DEF_SCALE;
  // 단계 평가표가 하나도 없으면(migration_053 전) 예전 평가표(eval_items)
  const itemsOf = (st) => st && (S.sitems || []).length ? S.sitems.filter((i) => i.stage_id === st.id && !i.hidden_at).sort((x, y) => x.sort_order - y.sort_order) : S.items;
  const evaluatorsOf = (st) => { const ids = st?.config?.evaluators || []; const ad = admins(); return ids.length ? ad.filter((m) => ids.includes(m.id)) : ad; };
  // 등급 → 칩 색 (점수 높은 것부터 충분 · 보완 · 미흡 색)
  const toneOf = (sc, k) => { if (sc.type !== "grade") return ""; const g = sc.grades.slice().sort((x, y) => y.pts - x.pts), i = g.findIndex((x) => x.k === k);
    return i < 0 ? "" : i === 0 ? "ok" : i === g.length - 1 ? "weak" : "mid"; };
  const gradeName = (sc, v) => sc.type === "grade" ? (sc.grades.find((g) => g.k === v)?.name ?? v) : String(v);
  const ptsOf = (sc, v) => sc.type === "grade" ? sc.grades.find((g) => g.k === v)?.pts : +v;
  // 참고 표시 (결과는 리더십이 정해요)
  function evalFlags(st, evals) {
    const sc = scaleOf(st), r = st?.config?.rules || { weak: { k: "weak", count: 1 } }, vals = evals.flatMap((e) => Object.values(e.scores || {}));
    const nums = vals.map((v) => ptsOf(sc, v)).filter((x) => typeof x === "number" && !isNaN(x));
    const avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
    const low = r.weak ? vals.filter((v) => sc.type === "grade" ? v === r.weak.k : +v <= +r.weak.max).length : 0;
    return { sc, r, avg, low, lowName: r.weak ? (sc.type === "grade" ? gradeName(sc, r.weak.k) : `${r.weak.max}점 이하`) : "",
      review: !!r.weak && low >= (r.weak.count || 1), pass: r.pass?.avg != null && avg != null && avg >= +r.pass.avg };
  }
  // 보드 칸: 공고를 하나 고르면 그 공고의 단계, '전체'는 예전 네 칸
  function boardCols() {
    const pid = boardPosting(), ss = pid !== "all" ? pStages(pid) : [];
    if (!ss.length) return STAGES.map((st, i) => ({ key: st.id, coarse: st.id, stage: null, title: st.title, hint: st.hint, next: st.next, i }));
    const evs = ss.filter((x) => x.kind === "eval");
    return ss.map((x, i) => {
      const nx = ss[i + 1], coarse = KIND_COARSE[x.kind], st = STAGES[STAGE_IDX[coarse]];
      const title = x.kind === "eval" ? x.name : x.kind === "trainee" ? stageName(x) : st.title;
      const hint = x.kind !== "eval" ? st.hint : x.name === "면접" ? st.hint : "평가자별 평가표 입력";
      const next = !nx ? null : nx.kind === "eval" ? `${nx.name}${ro(nx.name)} 이동` : nx.kind === "trainee" ? "수습 시작" : "정식 전환";   // 4.3.3.3 평가 · 수습 단계가 없는 공고도
      return { key: x.id, coarse, stage: x, title, hint, next, i, firstEval: x.kind === "eval" && evs[0] === x };
    });
  }
  const colOf = (a, cols) => cols.find((c) => c.key === a.stage_id) || cols.find((c) => c.coarse === a.stage);
  // 다음 칸으로: 평가 단계끼리는 move_eval_stage, 나머지는 예전 흐름
  function openMoveTo(a, col) {
    if (a.stage === "interview" && col.coarse === "interview" && col.stage) return moveEvalStage(a, col.stage);
    return openMove(a, col.coarse);
  }
  // 평가 단계 → 다른 평가 단계. 4.3.3.4 앞으로 갈 때는 지금 단계의 결과를 고르고, 그 결과(또는 들어갈 단계)의 문구를 띄워요
  function moveEvalStage(a, st) {
    const from = curEvalStage(a), fwd = !from || st.sort_order > from.sort_order;
    const nexts = fwd && from ? resultsOf(from).filter((r) => r.then !== "close") : [];
    const pickNow = () => nexts.find((r) => r.key === $("#res [aria-pressed=true]")?.dataset.v) || nexts[0] || null;
    const codeNow = () => { const r = pickNow(); return r ? resultCode(r, st) : fwd ? enterCode(st) : ""; };
    const msg = () => { const t = codeNow() && tpl(codeNow()); return t ? fillTemplate(t.body, ctxOf(a, { interviewAt: kst($("#evAt")?.value || ""), interviewPlace: $("#evPlace")?.value.trim() || "" })) : ""; };
    modal({ step: st.name, title: `${a.name}님 · ${from?.name || "평가"} → ${st.name}`,
      body: `${nexts.length ? `<div class="field"><span>${esc(from.name)} 결과</span>${resultSeg(nexts, nexts[0].key)}</div>
          <label class="field ${nexts[0].then === "next_cond" ? "" : "hidden"}" id="condWrap">조건 (다음 단계에서 함께 볼 점)<input type="text" id="cond" maxlength="500"></label>` : ""}
        ${st.config?.schedule === false ? `<p class="small muted x-m0">${esc(st.name)} 단계로 옮겨요.</p>` : `<div class="grid2">
          <label class="field">${esc(st.name)} 일시<input type="datetime-local" id="evAt"></label>
          <label class="field">${esc(st.name)} 장소<input type="text" id="evPlace" maxlength="100" placeholder="예: 본당 2층"></label></div>
        <p class="small muted x-m0">비워 두고 나중에 정해도 돼요.</p>`}
        <div id="evMsg">${msgBox("")}</div>`,
      onInput: (e) => {
        if (e?.target?.closest?.("#res button")) $$("#res button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.target.closest("button"))));
        if (nexts.length) $("#condWrap").classList.toggle("hidden", pickNow().then !== "next_cond");
        const m = msg();
        $("#evMsg").classList.toggle("hidden", !m); $("#mMsg").textContent = m;
        $("#mOk").textContent = m ? `문구 복사하고 ${st.name}${ro(st.name)} 옮기기` : `${st.name}${ro(st.name)} 옮기기`;
      },
      confirmLabel: `${st.name}${ro(st.name)} 옮기기`,
      onConfirm: async (close) => {
        const pk = pickNow(), code = codeNow(), m = msg();
        if (pk?.then === "next_cond" && !$("#cond").value.trim()) throw new Error("조건을 적어 주세요.");
        const { error } = await sb.rpc("move_eval_stage", { p_id: a.id, p_stage_id: st.id, p_at: kst($("#evAt")?.value || ""), p_place: $("#evPlace")?.value.trim() || null,
          ...(pk ? { p_result: pk.key, p_condition: pk.then === "next_cond" ? $("#cond").value.trim() : null } : {}) });
        if (error) throw new Error(error.message);
        if (m) { await copyText(m); await logMessage(a.id, code); }
        await loadAll(); close(); toast(m ? `${st.name}${ro(st.name)} 옮겼어요. 문구를 복사했어요` : `${st.name}${ro(st.name)} 옮겼어요`); route();
      } });
  }
  const applyUrl = (p) => `${location.origin}/apply.html${p.slug ? `?p=${encodeURIComponent(p.slug)}` : ""}`;
  const posNames = (codes) => (codes || []).map((c) => positionName(c)).join(" · ") || "—";
  // 보드 공고: 고른 게 없거나 사라졌으면 받는 공고가 하나뿐일 때 그것, 아니면 전체
  function boardPosting() {
    const live = livePostings();
    if (PB.posting && (PB.posting === "all" || live.some((p) => p.id === PB.posting))) return PB.posting;
    return live.length === 1 ? live[0].id : "all";
  }
  const inBoard = (a) => { const b = boardPosting(); return b === "all" || a.posting_id === b || !a.posting_id; };
  // 같은 기간에 열린 다른 공고와 겹치는 포지션
  const overlapOf = (p, codes) => postings().filter((x) => x.id !== p.id && x.status === "open").flatMap((x) => codes.filter((c) => x.positions.includes(c)).map((c) => [c, x]));

  function renderPostings() {
    const list = postings();
    $("#content").innerHTML = `
      <a href="#pipeline" style="font-size:13px;font-weight:600;text-decoration:none;align-self:flex-start">‹ 모집·수습</a>
      <div class="page-head">
        <h1 class="page-title">공고</h1>
        <div class="x-row x-wrap x-g8">${list.length ? `<button type="button" class="btn" id="pCopy">지난 공고에서 복사</button>` : ""}<button type="button" class="btn btn-primary" id="pNew">+ 새 공고</button></div>
      </div>
      <p class="lead">공고마다 포지션 · 신청서 · 전형을 따로 정해요. 공고 하나에 전형은 하나예요. 받는 공고가 둘 이상이면 지원서 첫 화면에서 공고를 골라요.</p>
      ${list.map((p) => {
        const apps = S.apps.filter((a) => a.posting_id === p.id);
        const n = (st) => apps.filter((a) => a.stage === st).length;
        const chain = pStages(p.id).map((s) => `<span class="chip">${esc(stageName(s))} ${n({ doc: "applied", eval: "interview", trainee: "trainee", final: "member" }[s.kind])}</span>`).join(`<span class="small muted" aria-hidden="true">›</span>`);
        return `<section class="card bordered x-col x-g12">
          <div class="x-row x-wrap x-g8" style="align-items:center"><h2 class="x-h">${esc(p.title)}</h2>
            <span class="chip ${p.status === "open" ? "chip-ok" : p.status === "draft" ? "chip-mid" : ""}">${POST_STATUS[p.status]}</span>
            <span class="small muted">${[p.cohort ? `${p.cohort}기` : "", p.opens_on || p.closes_on ? `접수 ${p.opens_on ? md(p.opens_on) : ""} – ${p.closes_on ? md(p.closes_on) : ""}` : "", `지원 ${apps.length}명`].filter(Boolean).join(" · ")}</span></div>
          <span class="small">포지션 ${esc(posNames(p.positions))}</span>
          <div class="x-row x-wrap x-g6" style="align-items:center">${chain}</div>
          <div class="x-row x-wrap x-g8">${p.status === "open" ? `<button type="button" class="btn btn-sm" data-url="${esc(p.id)}">신청서 주소 복사</button>` : ""}<a class="btn btn-sm" href="#posting/${p.id}">설정</a><button type="button" class="btn btn-sm btn-primary" data-board="${esc(p.id)}">지원자 보기</button></div>
        </section>`;
      }).join("") || `<div class="empty">아직 공고가 없어요. '+ 새 공고'로 만들어요.</div>`}`;
    $("#content").onclick = async (e) => {
      const u = e.target.closest("[data-url]"), bd = e.target.closest("[data-board]");
      if (u) { await copyText(applyUrl(postingOf(u.dataset.url))); toast("신청서 주소를 복사했어요"); }
      if (bd) { PB.posting = bd.dataset.board; nav("#pipeline"); }
    };
    $("#pNew").onclick = () => newPosting(null);
    $("#pCopy")?.addEventListener("click", () => newPosting(list[0]));
  }

  // 4.5.2 새 공고 템플릿 — 고른 뒤 전형 · 신청서 탭(고급)에서 고쳐 써요. 문구는 공개판 중립 값
  const EV = (name) => ["eval", name, { evaluators: [], scale: DEF_SCALE, rules: { weak: { k: "weak", count: 1 } }, schedule: true }];
  const Q = (kind, label, o = {}) => ({ kind, label, help: o.help ?? null, options: o.options || [], required: o.required ?? true, positions: null, field: null });
  const YN = [{ t: "네", v: "yes" }, { t: "어려워요", v: "no" }];
  const POST_TPL = [
    { key: "basic", name: "기본", desc: "서류 → 면접 → 수습 4주 → 정식 전환. 질문은 이름 · 연락처 · 이메일만 있어요.",
      stages: [["doc", "서류 접수", {}], EV("면접"), ["trainee", "수습", { weeks: 4 }], ["final", "정식 전환", {}]], questions: [] },
    { key: "audition", name: "오디션 모집", desc: "서류 → 오디션 → 면담 → 수습 5주 → 정식 전환. 경력 · 오디션 곡 · 연습 참여 · 지원 동기 질문이 들어 있어요.",
      stages: [["doc", "서류 접수", {}], EV("오디션"), EV("면담"), ["trainee", "수습", { weeks: 5 }], ["final", "정식 전환", {}]],
      questions: [Q("long", "찬양 · 연주 경력", { help: "섬겼던 곳 · 기간 · 맡은 파트를 적어 주세요. 처음이면 '처음'이라고 적어도 돼요" }),
        Q("short", "오디션에서 부르거나 연주할 곡"), Q("one", "매주 연습에 함께할 수 있나요", { options: YN }), Q("long", "지원 동기")] },
    { key: "simple", name: "간단 모집", desc: "신청 → 면담 → 정식 전환. 지원 동기 질문 하나만 있어요.",
      stages: [["doc", "신청", {}], EV("면담"), ["final", "정식 전환", {}]], questions: [Q("long", "지원 동기", { required: false })] },
  ];
  // 새 공고: 템플릿(4.5.2)에서 시작하거나, 지난 공고를 복사(단계 · 질문 · 소개 글 · 평가표까지)
  function newPosting(from) {
    const list = postings();
    let tpl = POST_TPL[0];
    modal({ title: from ? "지난 공고에서 복사" : "새 공고",
      body: `${from ? `<label class="field">어느 공고를 복사할까요<select class="select" id="npFrom">${list.map((p) => `<option value="${p.id}">${esc(p.title)} · ${POST_STATUS[p.status]}</option>`).join("")}</select></label>` : ""}
        <label class="field">공고 이름<input class="input" id="npTitle" maxlength="40" placeholder="예: 21기 싱어"></label>
        ${from ? "" : `<div class="field"><span>어떻게 시작할까요</span><div class="seg" role="group" aria-label="공고 템플릿" id="npTpl">${POST_TPL.map((t, i) => `<button type="button" data-tpl="${t.key}" aria-pressed="${i === 0}">${t.name}</button>`).join("")}</div></div>`}
        <p class="small muted x-m0" id="npDesc">${from ? "포지션 · 신청서 질문 · 전형 · 소개 글을 그대로 가져와요. 준비 중으로 만들어지니 고친 뒤 받는 중으로 바꿔요." : `${tpl.desc} 고른 뒤 공고 화면의 전형 · 신청서(고급 설정)에서 고쳐 써요.`}</p>`,
      onInput: (e) => { const b = e?.type === "click" && /** @type {HTMLElement} */ (e.target).closest?.("[data-tpl]"); if (!b) return;   // 모달 틀의 onInput = 입력 · 누름 때마다
        tpl = POST_TPL.find((t) => t.key === /** @type {HTMLElement} */ (b).dataset.tpl) || tpl;
        $("#npTpl").querySelectorAll("[data-tpl]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); $("#npDesc").textContent = `${tpl.desc} 고른 뒤 공고 화면의 전형 · 신청서(고급 설정)에서 고쳐 써요.`; },
      confirmLabel: "만들기",
      onConfirm: async (close) => {
        const title = $("#npTitle").value.trim(); if (!title) throw new Error("공고 이름을 적어 주세요");
        const src = from ? postingOf($("#npFrom").value) : null;
        const { data: p, error } = await sb.from("postings").insert({ title, status: "draft", copied_from: src?.id || null, positions: src?.positions || [], cohort: src?.cohort ?? null,
          intro: src?.intro ?? null, agree_note: src?.agree_note ?? null, privacy_items: src?.privacy_items ?? null, sort_order: (Math.max(0, ...list.map((x) => x.sort_order)) + 10) }).select().single();
        if (error) throw new Error("만들지 못했어요");
        const stages = /** @type {any[]} */ (src ? pStages(src.id).map((s) => ({ posting_id: p.id, sort_order: s.sort_order, kind: s.kind, name: s.name, config: s.config || {} }))
          : tpl.stages.map(([kind, name, config], i) => ({ posting_id: p.id, sort_order: (i + 1) * 10, kind, name, config: JSON.parse(JSON.stringify(config)) })));
        const r1 = await sb.from("posting_stages").insert(stages);
        const qs = src ? pQuestions(src.id).map((q) => ({ posting_id: p.id, sort_order: q.sort_order, kind: q.kind, label: q.label, help: q.help, options: q.options || [], required: q.required, positions: q.positions, field: q.field }))
          : tpl.questions.map((q, i) => ({ ...q, posting_id: p.id, sort_order: (i + 1) * 10 }));
        const r2 = qs.length ? await sb.from("posting_questions").insert(qs) : { error: null };
        if (r1.error || r2.error) throw new Error("단계 · 질문을 다 만들지 못했어요. 설정에서 확인해 주세요");
        if (src && (S.sitems || []).length) {   // 4.3.3.2 평가표도 복사 (단계 이름 · 순서로 짝지어요)
          const { data: made } = await sb.from("posting_stages").select("*").eq("posting_id", p.id);
          const its = evalStages(src.id).flatMap((x) => { const to = (made || []).find((m) => m.kind === "eval" && m.sort_order === x.sort_order && m.name === x.name);
            return to ? itemsOf(x).map((i) => ({ stage_id: to.id, code: i.code, area: i.area, label: i.label, sort_order: i.sort_order })) : []; });
          if (its.length) await sb.from("stage_eval_items").insert(its);
        }
        await loadAll(); close(); toast("공고를 만들었어요"); PB.tab = "basic"; nav(`#posting/${p.id}`);
      } });
  }

  function renderPosting(id) {
    const p = postingOf(id);
    if (!p) { $("#content").innerHTML = `<div class="empty">공고를 찾을 수 없어요. <a href="#postings">‹ 공고 목록</a></div>`; return; }
    const adv = AD.advOpen("posting");   // 4.5.4 전형(단계 · 평가표) · 신청서(질문)는 고급 — 접혀 있으면 기본 탭만
    if (!adv) PB.tab = "basic";
    const tabs = adv ? [["basic", "기본"], ["stages", "전형"], ["form", "신청서"]] : [];
    $("#content").innerHTML = `
      <a href="#postings" style="font-size:13px;font-weight:600;text-decoration:none;align-self:flex-start">‹ 공고 목록</a>
      <div class="page-head"><h1 class="page-title">${esc(p.title)}</h1>
        <div class="x-row x-wrap x-g8" style="align-items:center"><span class="chip ${p.status === "open" ? "chip-ok" : p.status === "draft" ? "chip-mid" : ""}">${POST_STATUS[p.status]}</span>
          <a class="btn btn-sm" href="${esc(applyUrl(p))}" target="_blank" rel="noopener">신청서 미리 보기</a></div></div>
      ${S.apps.some((a) => a.posting_id === p.id) ? `<p class="notice warn x-m0">지원자가 있는 공고예요. 바꾸면 저장하기 전에 영향을 보여 드려요. 빼거나 숨긴 것은 지우지 않아요.</p>` : ""}
      ${tabs.length ? `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${PB.tab === k}">${l}</button>`).join("")}</div>` : ""}
      <div id="tabBody" class="x-col x-g16"></div>
      ${AD.advRow("posting", 2, "전형 단계 · 평가표 · 신청서 질문")}`;
    if (tabs.length) $(".tabs").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b) { PB.tab = b.dataset.tab; renderPosting(id); } };
    AD.advBind($("#content"), "posting", () => renderPosting(id));
    const body = $("#tabBody");
    if (PB.tab === "basic") drawPostingBasic(p, body);
    if (PB.tab === "stages") drawPostingStages(p, body);
    if (PB.tab === "form") drawPostingForm(p, body);
  }

  async function drawPostingBasic(p, body) {
    const all = await loadPositions();
    const segOne = (id, opts, cur) => `<div class="seg" id="${id}" role="group">${opts.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${t}</button>`).join("")}</div>`;
    body.innerHTML = `<section class="card bordered x-col x-g16">
        <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">
          <label class="field">공고 이름<input class="input" id="pbTitle" maxlength="40" value="${esc(p.title)}"></label>
          <label class="field">기수<input class="input" id="pbCohort" inputmode="numeric" maxlength="3" value="${p.cohort ?? ""}"><span class="hint">비워도 돼요</span></label>
        </div>
        <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">
          <label class="field">접수 시작<input class="input" type="date" id="pbOpen" value="${p.opens_on || ""}"></label>
          <label class="field">접수 마감<input class="input" type="date" id="pbClose" value="${p.closes_on || ""}"><span class="hint">지원서 고르기 화면에 보여요</span></label>
        </div>
        <div class="field"><span>상태</span>${segOne("pbStatus", [["draft", "준비 중"], ["open", "받는 중"], ["closed", "끝남"]], p.status)}
          <span class="hint">받는 중인 공고만 지원서에 보여요. 끝내도 지원자 · 기록은 그대로예요.</span></div>
        <div class="field"><span>이 공고의 포지션</span><div class="seg" id="pbPos" role="group">${all.map((x) => `<button type="button" data-v="${x.code}" aria-pressed="${p.positions.includes(x.code)}">${esc(x.name)}</button>`).join("")}</div>
          <div id="pbOverlap"></div></div>
        <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">
          <label class="field">주소 이름<input class="input" id="pbSlug" maxlength="40" value="${esc(p.slug || "")}"><span class="hint">영문 소문자 · 숫자 · - (예: 21-singer)</span></label>
          <div class="field"><span>신청서 주소</span><span class="x-row x-g8" style="align-items:center"><span class="small muted" id="pbUrl" style="word-break:break-all">${esc(applyUrl(p))}</span><button type="button" class="btn btn-sm" id="pbCopyUrl">복사</button></span></div>
        </div>
        <label class="field">소개 글<textarea class="input" id="pbIntro" maxlength="500" rows="2">${esc(p.intro || "")}</textarea><span class="hint">지원서 맨 위 '지원부터 정식 팀원까지 N단계로 함께합니다.' 뒤에 붙어요</span></label>
        <label class="field">'지원 자격 확인' 칸 설명<textarea class="input" id="pbAgree" maxlength="300" rows="2">${esc(p.agree_note || "")}</textarea><span class="hint">동의 체크박스 질문이 있을 때 보여요</span></label>
        <label class="field">개인정보 '수집 항목'<input class="input" id="pbPrivacy" maxlength="500" value="${esc(p.privacy_items || "")}"><span class="hint">비우면 질문 이름으로 만들어요</span></label>
        <button type="button" class="btn btn-primary x-ss" id="pbSave">저장</button>
      </section>`;
    const pressed = (sel) => [...body.querySelectorAll(`${sel} [aria-pressed=true]`)].map((b) => b.dataset.v);
    const drawOverlap = () => {
      const st = pressed("#pbStatus")[0], ov = st === "open" ? overlapOf(p, pressed("#pbPos")) : [];
      $("#pbOverlap").innerHTML = ov.length ? `<p class="notice x-m0 x-mt8">${ov.map(([c, x]) => `${esc(positionName(c))}는 '${esc(x.title)}' 공고도 받고 있어요.`).join(" ")} 한 사람은 열린 공고 하나에만 지원할 수 있어요.</p>` : "";
    };
    body.querySelector("#pbStatus").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; $$("#pbStatus button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); drawOverlap(); };
    body.querySelector("#pbPos").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); drawOverlap(); };
    drawOverlap();
    $("#pbCopyUrl").onclick = async () => { await copyText(applyUrl(p)); toast("신청서 주소를 복사했어요"); };
    $("#pbSave").onclick = () => {
      const v = { title: $("#pbTitle").value.trim(), cohort: $("#pbCohort").value.replace(/\D/g, "") ? +$("#pbCohort").value.replace(/\D/g, "") : null,
        opens_on: $("#pbOpen").value || null, closes_on: $("#pbClose").value || null, status: pressed("#pbStatus")[0], positions: all.map((x) => x.code).filter((c) => pressed("#pbPos").includes(c)),
        slug: $("#pbSlug").value.trim().toLowerCase() || null, intro: $("#pbIntro").value.trim() || null, agree_note: $("#pbAgree").value.trim() || null, privacy_items: $("#pbPrivacy").value.trim() || null };
      if (!v.title) return toast("공고 이름을 적어 주세요");
      if (v.slug && !/^[a-z0-9-]{2,40}$/.test(v.slug)) return toast("주소 이름은 영문 소문자 · 숫자 · - 로 2자 이상이에요");
      if (v.status === "open" && !v.positions.length) return toast("받는 중으로 바꾸려면 포지션을 하나 이상 골라 주세요");
      const live = S.apps.filter((a) => a.posting_id === p.id && ["applied", "interview", "trainee"].includes(a.stage));
      const gone = p.positions.filter((c) => !v.positions.includes(c)), L = [];
      if (p.status === "open" && v.status !== "open") L.push(`지원서에서 이 공고가 빠져요. 진행 중인 지원자 <b>${live.length}명</b>은 그대로 진행해요.`);
      if (gone.length) { const n = S.apps.filter((a) => a.posting_id === p.id && gone.includes(a.applied_position)).length; L.push(`${esc(posNames(gone))}를 빼요.${n ? ` 이미 지원한 <b>${n}명</b>은 그대로 남아요.` : ""}`); }
      impactConfirm(L.length ? [{ title: "공고를 바꿀까요?", lines: L }] : [], async () => {
        const { error } = await sb.from("postings").update(v).eq("id", p.id);
        if (error) return toast(/slug|unique/.test(error.message) ? "같은 주소 이름을 쓰는 공고가 있어요" : "저장하지 못했어요");
        await loadAll(); toast("공고를 저장했어요"); renderPosting(p.id);
      }, { confirmLabel: "저장" });
    };
  }

  function drawPostingStages(p, body) {
    const ss = pStages(p.id), evs = ss.filter((x) => x.kind === "eval");
    const atStage = (x) => S.apps.filter((a) => a.stage_id === x.id && a.stage !== "closed").length;
    body.innerHTML = `<section class="card bordered x-col x-g12">
        <div class="x-row x-wrap x-g8" style="align-items:center"><h2 class="x-h">전형</h2>
          <span class="x-row x-g8 x-mla">${ss.some((x) => x.kind === "trainee") ? "" : `<button type="button" class="btn btn-sm" id="stAddTr">+ 수습 단계</button>`}<button type="button" class="btn btn-sm btn-primary" id="stAdd">+ 평가 단계 추가</button></span></div>
        <p class="small muted x-m0">위에서 아래로 진행돼요. 서류 접수는 늘 처음, 정식 전환은 늘 끝이에요. 평가 단계는 몇 개든, 수습은 하나까지 둘 수 있어요. 수습이 없으면 정식 전환 때 계정을 만들어요.</p>
        <ol class="x-col x-g6" style="list-style:none;margin:0;padding:0">${ss.map((x, i) => {
          const ei = evs.indexOf(x), n = atStage(x);
          return `<li class="x-row x-wrap x-g12" style="align-items:center;padding:10px 12px;border:1px solid ${PB.stage === x.id ? "var(--violet-soft)" : "var(--line)"};border-radius:12px">
            <b class="small" style="width:24px;text-align:center;color:var(--violet)">${i + 1}</b><span class="chip ${x.kind === "eval" ? "chip-violet" : "chip-gray"}">${STAGE_KIND[x.kind]}</span><b>${esc(stageName(x))}</b>
            <span class="small muted">${x.kind === "eval" ? `${itemsOf(x).length}항목 · ${scaleOf(x).type === "grade" ? scaleOf(x).grades.map((g) => g.name).join(" / ") : `${scaleOf(x).min} – ${scaleOf(x).max}점`} · 평가자 ${x.config?.evaluators?.length ? evaluatorsOf(x).map((m) => m.name).join(" · ") : "리더십 모두"}` : x.kind === "trainee" ? (() => { const P = traineePlan(x.config); return `${P.weeks}주 · 기록 칸 ${P.fields.length}개 · 문구 ${P.items.filter((i) => i.template_code).length}개`; })() : ""}</span>
            <span class="small muted x-mla">${n}명</span>
            ${x.kind === "eval" ? `<span class="x-row x-g6"><button type="button" class="btn btn-sm" data-sup="${x.id}" aria-label="위로" ${ei === 0 ? "disabled" : ""}>↑</button><button type="button" class="btn btn-sm" data-sdown="${x.id}" aria-label="아래로" ${ei === evs.length - 1 ? "disabled" : ""}>↓</button>
              <button type="button" class="btn btn-sm" data-sedit="${x.id}">${PB.stage === x.id ? "닫기" : "설정"}</button><button type="button" class="btn btn-sm" data-shide="${x.id}" ${evs.length < 2 ? "disabled" : ""}>빼기</button></span>`
              : x.kind === "trainee" ? `<span class="x-row x-g6"><button type="button" class="btn btn-sm" data-sedit="${x.id}">${PB.stage === x.id ? "닫기" : "설정"}</button><button type="button" class="btn btn-sm" data-shide="${x.id}">빼기</button></span>` : ""}</li>
            ${PB.stage === x.id ? `<li id="stEditor"></li>` : ""}`;
        }).join("")}</ol>
      </section>`;
    if (PB.stage && $("#stEditor")) { const x = ss.find((y) => y.id === PB.stage); (x.kind === "trainee" ? drawTraineeEditor : drawStageEditor)(p, x, $("#stEditor")); }
    const re = async (msg) => { await loadAll(); if (msg) toast(msg); renderPosting(p.id); };
    body.querySelector("section").onclick = async (e) => {
      const b = e.target.closest("button"); if (!b || b.closest("#stEditor")) return;
      if (b.id === "stAdd") return addEvalStage(p);
      if (b.id === "stAddTr") return addTraineeStage(p);
      if (b.dataset.sedit) { PB.stage = PB.stage === b.dataset.sedit ? "" : b.dataset.sedit; return renderPosting(p.id); }
      if (b.dataset.sup || b.dataset.sdown) {
        const i = evs.findIndex((x) => x.id === (b.dataset.sup || b.dataset.sdown)), j = b.dataset.sup ? i - 1 : i + 1;
        if (j < 0 || j >= evs.length) return;
        const r = await Promise.all([sb.from("posting_stages").update({ sort_order: evs[j].sort_order }).eq("id", evs[i].id), sb.from("posting_stages").update({ sort_order: evs[i].sort_order }).eq("id", evs[j].id)]);
        if (r.some((z) => z.error)) return toast("옮기지 못했어요");
        return re();
      }
      if (b.dataset.shide) {
        const x = ss.find((y) => y.id === b.dataset.shide), n = atStage(x);
        if (n) return toast(`이 단계에 있는 지원자 ${n}명을 먼저 다른 단계로 옮겨 주세요`, 3500);
        const ev = S.evals.filter((e2) => e2.stage_id === x.id).length;
        const lines = x.kind === "trainee" ? ["새 지원자는 수습 없이 바로 정식 전환돼요 (계정은 정식 전환 때 만들어요)", "수습을 마친 사람의 기록은 그대로 남아요"]
          : [ev ? `이 단계에 쓴 평가 <b>${ev}개</b>는 지우지 않고 숨겨요` : "아직 쓴 평가는 없어요", "새 지원자는 이 단계를 거치지 않아요"];
        impactConfirm([{ title: `'${stageName(x)}' 단계를 뺄까요?`, lines }], async () => {
          const { error } = await sb.from("posting_stages").update({ hidden_at: new Date().toISOString() }).eq("id", x.id);
          if (error) return toast("빼지 못했어요");
          PB.stage = ""; re("단계를 뺐어요");
        }, { confirmLabel: "빼기" });
      }
    };
  }

  // 평가 단계 추가: 마지막 평가 단계 뒤(없으면 서류 뒤) · 척도 = 충분 / 보완 필요 / 미흡 · 평가표는 비어 있어요(앞 평가 단계에서 가져올 수 있어요)
  function addEvalStage(p) {
    const ss = pStages(p.id), evs = ss.filter((x) => x.kind === "eval"), after = evs.slice(-1)[0] || ss.find((x) => x.kind === "doc");
    const nextOrder = ss.find((x) => x.sort_order > after.sort_order)?.sort_order;
    modal({ title: "평가 단계 추가",
      body: `<label class="field">단계 이름<input class="input" id="nsName" maxlength="20" placeholder="예: 오디션 · 실기 · 면접"></label>
        ${evs.length ? `<div class="field"><span>평가표</span><div class="seg" id="nsCopy"><button type="button" data-v="" aria-pressed="true">비워서 시작</button>${evs.map((x) => `<button type="button" data-v="${x.id}" aria-pressed="false">${esc(x.name)}에서 가져오기</button>`).join("")}</div></div>` : ""}
        <p class="small muted x-m0">${esc(after.kind === "eval" ? after.name : "서류 접수")} 다음에 들어가요. 순서는 전형 탭에서 바꿀 수 있어요.</p>`,
      onInput: (e) => { const b = e?.target?.closest?.("#nsCopy button"); if (b) $$("#nsCopy button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); },
      confirmLabel: "추가",
      onConfirm: async (close) => {
        const name = $("#nsName").value.trim(); if (!name) throw new Error("단계 이름을 적어 주세요");
        const from = evs.find((x) => x.id === $("#nsCopy [aria-pressed=true]")?.dataset.v);
        const order = nextOrder != null ? Math.floor((after.sort_order + nextOrder) / 2) : after.sort_order + 10;
        if (order === after.sort_order) throw new Error("단계 순서 번호가 꽉 찼어요. 단계를 한 번 옮긴 뒤 다시 해 주세요");
        const cfg = from ? { ...from.config, evaluators: from.config?.evaluators || [] } : { evaluators: [], scale: DEF_SCALE, rules: { weak: { k: "weak", count: 1 } }, schedule: true };
        const { data: st, error } = await sb.from("posting_stages").insert({ posting_id: p.id, sort_order: order, kind: "eval", name, config: cfg }).select().single();
        if (error) throw new Error("더하지 못했어요");
        if (from) {
          const its = itemsOf(from).map((i) => ({ stage_id: st.id, code: i.code, area: i.area, label: i.label, sort_order: i.sort_order }));
          if (its.length) { const r = await sb.from("stage_eval_items").insert(its); if (r.error) toast("평가표를 다 가져오지 못했어요"); }
        }
        PB.stage = st.id; await loadAll(); close(); toast("평가 단계를 더했어요"); renderPosting(p.id);
      } });
  }

  // 4.3.3.3 수습 단계 추가 (공고에 하나까지): 마지막 평가 단계 뒤 · 정식 전환 앞 · 공개판 기본 4주
  async function addTraineeStage(p) {
    const ss = pStages(p.id), fin = ss.find((x) => x.kind === "final"), before = ss.filter((x) => x.kind !== "final").slice(-1)[0];
    const order = fin && before ? Math.floor((before.sort_order + fin.sort_order) / 2) : (before?.sort_order || 0) + 10;
    if (before && order === before.sort_order) return toast("단계 순서 번호가 꽉 찼어요. 평가 단계를 한 번 옮긴 뒤 다시 해 주세요", 3500);
    const { data: st, error } = await sb.from("posting_stages").insert({ posting_id: p.id, sort_order: order, kind: "trainee", name: "수습", config: { weeks: 4 } }).select().single();
    if (error) return toast("더하지 못했어요");
    PB.stage = st.id; await loadAll(); toast("수습 단계를 더했어요. 주차와 기록 칸을 정해 주세요"); renderPosting(p.id);
  }

  // 4.3.3.3 수습 설정: 주 수 · 한 주의 시작 · 주차(제목 · 설명 · 이번 주 일정 · 리더 안내 · 보낼 문구) · 기록 칸 · 기록 알림
  const TR_KIND = [["attend", "출석에서 가져와요"], ["check", "참석 · 불참 체크"], ["person", "사람 고르기"], ["memo", "메모"]];
  const newKey = () => "f_" + Math.random().toString(36).slice(2, 8);
  function drawTraineeEditor(p, st, box) {
    const P0 = traineePlan(st.config), opsOn = PRODUCTS.on("ops");
    const D = { weeks: P0.weeks, week_start: P0.week_start, remind: P0.remind, service_row: P0.service_row ? { ...P0.service_row } : { title: "", sub: "" },
      items: P0.items.map((x) => ({ ...x })), fields: P0.fields.map((f) => ({ ...f, _orig: f.key, _kind: f.kind })) };
    const live = S.apps.filter((a) => a.stage === "trainee" && (a.stage_id === st.id || (!a.stage_id && a.posting_id === p.id)));
    const srcs = [["practice", ACT.n("practice")], ["meeting", ACT.n("meeting")], ["rehearsal", ACT.n("rehearsal")], ...ACT.generic().map((r) => [r.code, ACT.n(r.code)])];
    const tplOpts = (cur) => `<option value="">보낼 문구 없음</option>${S.templates.map((t) => `<option value="${esc(t.code)}" ${t.code === cur ? "selected" : ""}>${esc(t.title)}</option>`).join("")}`;
    const seg = (id, opts, cur, label) => `<div class="seg" id="${id}" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${esc(t)}</button>`).join("")}</div>`;
    const sync = () => {
      const q = (sel) => box.querySelector(sel);
      D.service_row = { title: q("#trSrT").value.trim(), sub: q("#trSrS").value.trim() };
      box.querySelectorAll("[data-wk]").forEach((row) => {
        const it = D.items[+row.dataset.wk - 1];
        it.title = row.querySelector("[data-k=title]").value.trim(); it.desc = row.querySelector("[data-k=desc]").value.trim();
        it.plan = row.querySelector("[data-k=plan]").value.trim(); it.leader_note = row.querySelector("[data-k=leader_note]").value.trim();
        it.template_code = row.querySelector("[data-k=template_code]").value;
      });
      box.querySelectorAll("[data-fi]").forEach((row) => {
        const f = D.fields[+row.dataset.fi];
        f.label = row.querySelector("[data-k=label]").value.trim();
        const sr = row.querySelector("[data-k=source]"); if (sr) f.source = sr.value;
      });
    };
    const draw = () => {
      const N = D.weeks;
      while (D.items.length < N) D.items.push({ week: D.items.length + 1, title: `${D.items.length + 1}주차`, desc: "", plan: "", leader_note: "", template_code: "" });
      box.innerHTML = `<section class="card x-col x-g16" style="margin:2px 0 8px 36px;border-color:var(--violet-soft)">
        <div style="display:flex;flex-wrap:wrap;gap:16px 28px;align-items:flex-end">
          <div class="field"><span>주 수</span><span class="x-row x-g8" style="align-items:center">
            <button type="button" class="btn btn-sm" id="trMinus" aria-label="한 주 줄이기" ${N <= 1 ? "disabled" : ""}>−</button>
            <b style="font-size:16px;font-weight:600;min-width:40px;text-align:center" id="trN">${N}주</b>
            <button type="button" class="btn btn-sm" id="trPlus" aria-label="한 주 늘리기" ${N >= 26 ? "disabled" : ""}>+</button></span></div>
          <div class="field"><span>한 주의 시작</span>${seg("trStart", [...(opsOn ? [["practice", `${ACT.n("practice")} 날`]] : []), ["service", `예배 날 (${WK.name})`], ["monday", "월요일"]], D.week_start, "한 주의 시작")}</div>
          <div class="field"><span>계정</span><span style="min-height:34px;display:flex;align-items:center">수습을 시작할 때 만들어요 (이메일 · 임시 비밀번호)</span></div>
        </div>
        ${live.length ? `<p class="small muted x-m0">진행 중인 수습생 ${live.length}명은 주 수를 줄여도 이미 지난 주차 기록이 그대로 남아요. 늘리면 그만큼 끝나는 날이 뒤로 가요.</p>` : ""}
        <div class="field"><span>수습생 홈 '이번 주 일정' · 예배 날 줄 <span class="hint">비우면 안 보여요</span></span>
          <div style="display:flex;flex-wrap:wrap;gap:8px"><input class="input" id="trSrT" maxlength="40" placeholder="예: 예배 전 세팅 참관" value="${esc(D.service_row.title)}" style="flex:1 1 200px">
            <input class="input" id="trSrS" maxlength="60" placeholder="예: 예배 후 리더와 짧게 나눔" value="${esc(D.service_row.sub)}" style="flex:2 1 240px"></div></div>

        <div class="x-col x-g8"><div class="x-row x-wrap x-g8" style="align-items:center"><b class="x-14">주차</b><span class="small muted">제목 · 설명 · 이번 주 일정은 수습생 홈에 보여요. 리더 안내 · 보낼 문구는 리더십만 봐요</span></div>
          ${D.items.slice(0, N).map((it, i) => `<div data-wk="${i + 1}" style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;padding:12px;border:1px solid var(--line);border-radius:12px${i === N - 1 ? ";background:var(--tint)" : ""}">
            <b class="small" style="width:40px;padding-top:8px;color:var(--violet)">${i + 1}주</b>
            <div class="x-col x-g6" style="flex:1 1 240px;min-width:0"><input class="input" data-k="title" maxlength="30" value="${esc(it.title)}" aria-label="${i + 1}주 제목">
              <textarea class="input" data-k="desc" maxlength="200" rows="2" placeholder="설명 (수습생 홈)" aria-label="${i + 1}주 설명">${esc(it.desc)}</textarea>
              <input class="input" data-k="plan" maxlength="60" value="${esc(it.plan)}" placeholder="이번 주 일정 한 줄 (비우면 설명)" aria-label="${i + 1}주 이번 주 일정"></div>
            <div class="x-col x-g6" style="flex:1 1 240px;min-width:0"><textarea class="input" data-k="leader_note" maxlength="300" rows="2" placeholder="리더 안내 (리더십만)" aria-label="${i + 1}주 리더 안내">${esc(it.leader_note)}</textarea>
              <select class="select" data-k="template_code" aria-label="${i + 1}주 보낼 문구">${tplOpts(it.template_code)}</select>
              ${i === N - 1 ? `<span class="small muted">마지막 주 · 지원자 화면에 '정식 전환 · 보류 · 중도 하차' 결정 단추가 떠요</span>` : `<span class="small muted">이 주가 되면 보드 카드에 '보내기'가 떠요</span>`}</div>
            <span class="x-col x-g6"><button type="button" class="btn btn-sm" data-wup="${i}" aria-label="${i + 1}주 위로" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="btn btn-sm" data-wdown="${i}" aria-label="${i + 1}주 아래로" ${i === N - 1 ? "disabled" : ""}>↓</button></span>
          </div>`).join("")}</div>

        <div class="x-col x-g8"><div class="x-row x-wrap x-g8" style="align-items:center"><b class="x-14">주마다 남길 기록 칸</b><span class="small muted">지원자 상세 › 수습 기록에 주차마다 이 칸들이 생겨요</span>
            <button type="button" class="btn btn-sm x-mla" id="trAddF">+ 기록 칸</button></div>
          ${D.fields.map((f, i) => { const col = TRAINEE_COLS[f.key];
            const ok = (k) => !col || (col === "check" ? ["check", "attend"].includes(k) : k === col);
            return `<div data-fi="${i}" style="display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:12px">
              <input class="input" data-k="label" maxlength="20" value="${esc(f.label)}" aria-label="칸 이름" style="flex:0 1 200px">
              <div class="seg" role="group" aria-label="${esc(f.label)} 칸 종류" data-fkind="${i}">${TR_KIND.filter(([k]) => k !== "attend" || opsOn).map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${f.kind === k}" ${ok(k) ? "" : "disabled"}>${t}</button>`).join("")}</div>
              ${f.kind === "attend" && opsOn ? `<select class="select" data-k="source" aria-label="어느 출석" style="width:auto">${srcs.map(([c, n]) => `<option value="${esc(c)}" ${(f.source || "practice") === c ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>` : ""}
              <span class="x-row x-g6 x-mla"><button type="button" class="btn btn-sm" data-fup="${i}" aria-label="위로" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="btn btn-sm" data-fdown="${i}" aria-label="아래로" ${i === D.fields.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="btn btn-sm" data-fdel="${i}" aria-label="빼기">×</button></span>
            </div>`; }).join("") || `<p class="small muted x-m0">기록 칸이 없어요. 없으면 공개판 기본(기록 리더 · 주간 기록)으로 보여요.</p>`}
          ${opsOn ? `<div class="x-row x-wrap x-g8" style="align-items:center"><span class="chip">팀 운영</span><span class="small muted">'출석에서 가져와요'는 출석 › 주간 체크의 그 주 기록을 그대로 보여 줘요. 팀 운영을 안 쓰는 팀은 이 종류가 안 보이고 직접 체크해요.</span></div>` : ""}
          <div class="x-row x-wrap x-g8" style="align-items:center"><span class="small muted x-b">'사람 고르기' 칸의 사람에게</span>${seg("trRemind", [["1", "주마다 기록 알림 보내요"], ["0", "안 보내요"]], D.remind ? "1" : "0", "기록 알림")}<span class="small muted">(알림 설정의 '수습 기록' 알림 · 사람을 안 골랐으면 리더십 모두)</span></div>
        </div>
        <div class="x-row x-g8" style="justify-content:flex-end"><button type="button" class="btn" id="trCancel">취소</button><button type="button" class="btn btn-primary" id="trSave">저장</button></div>
      </section>`;
    };
    draw();
    box.onclick = (e) => {
      const b = e.target.closest("button"); if (!b || b.disabled) return;
      sync();
      if (b.id === "trMinus") D.weeks = Math.max(1, D.weeks - 1);
      else if (b.id === "trPlus") D.weeks = Math.min(26, D.weeks + 1);
      else if (b.closest("#trStart")) D.week_start = b.dataset.v;
      else if (b.closest("#trRemind")) D.remind = b.dataset.v === "1";
      else if (b.dataset.wup || b.dataset.wdown) {
        const i = +(b.dataset.wup ?? b.dataset.wdown), j = b.dataset.wup ? i - 1 : i + 1, X = D.items, keep = ["title", "desc", "plan", "leader_note", "template_code"];
        const a1 = Object.fromEntries(keep.map((k) => [k, X[i][k]])); keep.forEach((k) => { X[i][k] = X[j][k]; X[j][k] = a1[k]; });
      } else if (b.id === "trAddF") D.fields.push({ key: newKey(), label: "새 기록", kind: "memo", _orig: null, _kind: null });
      else if (b.dataset.fup || b.dataset.fdown) { const i = +(b.dataset.fup ?? b.dataset.fdown), j = b.dataset.fup ? i - 1 : i + 1; [D.fields[i], D.fields[j]] = [D.fields[j], D.fields[i]]; }
      else if (b.dataset.fdel) D.fields.splice(+b.dataset.fdel, 1);
      else if (b.closest("[data-fkind]")) {
        const f = D.fields[+b.closest("[data-fkind]").dataset.fkind];
        f.kind = b.dataset.v;
        // 이미 쓴 값이 있을 수 있는 칸(values)의 종류를 바꾸면 새 칸으로 — 예전 값은 숨겨져요
        if (!(f.key in TRAINEE_COLS) && f._orig === f.key && f._kind !== f.kind) f.key = newKey();
        if (!(f.key in TRAINEE_COLS) && f._kind === f.kind && f._orig) f.key = f._orig;
      } else if (b.id === "trCancel") { PB.stage = ""; return renderPosting(p.id); }
      else if (b.id === "trSave") return save();
      else return;
      draw();
    };
    const save = () => {
      if (D.items.slice(0, D.weeks).some((x) => !x.title)) return toast("주차 제목을 모두 적어 주세요");
      if (D.fields.some((f) => !f.label)) return toast("기록 칸 이름을 모두 적어 주세요");
      const config = { ...st.config, weeks: D.weeks, week_start: D.week_start, remind: D.remind,
        items: D.items.slice(0, D.weeks).map((x, i) => ({ week: i + 1, title: x.title, desc: x.desc, plan: x.plan, leader_note: x.leader_note, template_code: x.template_code })),
        fields: D.fields.map(({ key, label, kind, source, hint }) => ({ key, label, kind, ...(kind === "attend" ? { source: source || "practice" } : {}), ...(hint ? { hint } : {}) })),
        service_row: D.service_row.title || D.service_row.sub ? D.service_row : null };
      const L = [];
      if (live.length && D.weeks < P0.weeks) L.push(`주 수를 ${P0.weeks}주 → <b>${D.weeks}주</b>로 줄여요. 진행 중인 ${live.length}명 중 ${D.weeks}주가 지난 사람은 바로 '완료'로 보여요. 지난 기록은 그대로 남아요.`);
      if (live.length && D.weeks > P0.weeks) L.push(`주 수를 ${P0.weeks}주 → <b>${D.weeks}주</b>로 늘려요. 진행 중인 ${live.length}명도 끝나는 날이 ${D.weeks - P0.weeks}주 뒤로 가요.`);
      const gone = P0.fields.filter((f) => !D.fields.some((x) => x.key === f.key));
      if (live.length && gone.length) L.push(`${gone.map((f) => `'${esc(f.label)}'`).join(", ")} 칸을 빼요. 이미 남긴 값은 지우지 않고 숨겨요.`);
      if (live.length && D.week_start !== P0.week_start) L.push("한 주의 시작을 바꿔요. 이미 시작한 사람의 주차 날짜는 그대로예요 (시작일부터 7일씩).");
      impactConfirm(L.length ? [{ title: "수습 설정을 바꿀까요?", lines: L }] : [], async () => {
        const { error } = await sb.from("posting_stages").update({ config }).eq("id", st.id);
        if (error) return toast("저장하지 못했어요");
        await loadAll(); toast("수습 설정을 저장했어요"); renderPosting(p.id);
      }, { confirmLabel: "저장" });
    };
  }

  // 평가 단계 설정: 이름 · 일시 받기 · 평가자 · 평가표 · 척도 · 참고 표시
  function drawStageEditor(p, st, box) {
    const used = S.evals.filter((e) => e.stage_id === st.id && Object.keys(e.scores || {}).length);
    const usedVals = new Set(used.flatMap((e) => Object.values(e.scores || {})));
    const usedCodes = new Set(used.flatMap((e) => Object.keys(e.scores || {})));
    const D = { name: st.name, schedule: st.config?.schedule !== false, evaluators: [...(st.config?.evaluators || [])],
      items: itemsOf(st).map((i) => ({ ...i })), scale: JSON.parse(JSON.stringify(scaleOf(st))), rules: JSON.parse(JSON.stringify(st.config?.rules || {})),
      results: JSON.parse(JSON.stringify(resultsOf(st, true))), enter: st.config?.enter_template ?? "auto" };   // 4.3.3.4
    const leaders = admins();
    // 4.3.3.4 결과 · 들어올 때 문구 — 기본(auto)이 지금 무엇을 보내는지 같이 보여 줘요
    const nx = nextStageOf(st), nxName = nx ? stageName(nx) : "다음 단계";
    const resDefault = () => JSON.stringify(resultsOf({ ...st, config: { ...(st.config || {}), results: null } }, true));
    const usedKey = (k) => S.apps.filter((a) => a.posting_id === st.posting_id && (a.interview_result === k || a.closed_reason === k)).length;
    const tplName = (c) => (c ? tpl(c)?.title || `문구 ${c}` : "보내지 않음");
    const tplOpts = (cur, autoCode) => `<option value="auto" ${cur === "auto" ? "selected" : ""}>기본 · ${esc(tplName(autoCode))}</option><option value="" ${cur === "" ? "selected" : ""}>보내지 않음</option>${S.templates.map((t) => `<option value="${esc(t.code)}" ${t.code === cur ? "selected" : ""}>${esc(t.title)}</option>`).join("")}`;
    const draw = () => {
      const sc = D.scale, grade = sc.type === "grade";
      let prev = null;
      box.innerHTML = `<section class="card x-col x-g16" style="margin:2px 0 8px 36px;border-color:var(--violet-soft)">
        <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">
          <label class="field">단계 이름<input class="input" id="seName" maxlength="20" value="${esc(D.name)}"></label>
          <div class="field"><span>일시 · 장소</span><div class="seg" id="seSched"><button type="button" data-v="1" aria-pressed="${D.schedule}">받기</button><button type="button" data-v="0" aria-pressed="${!D.schedule}">안 받기</button></div></div>
        </div>
        <div class="field"><span>평가자 <span class="hint">고른 사람만 평가표를 써요. 다른 리더십은 읽기만 해요</span></span>
          <div class="seg" id="seWho"><button type="button" data-v="" aria-pressed="${!D.evaluators.length}">리더십 모두</button>${leaders.map((m) => `<button type="button" data-v="${m.id}" aria-pressed="${D.evaluators.includes(m.id)}">${esc(m.name)}</button>`).join("")}</div></div>

        <div class="x-col x-g8"><b class="x-14">평가표</b>
          ${D.items.map((it, i) => { const start = it.area !== prev; prev = it.area;
            return `<div class="x-row x-wrap x-g6" style="align-items:center${start && i ? ";margin-top:6px" : ""}"><input class="input" data-ia="${i}" maxlength="40" value="${esc(it.area)}" aria-label="영역" style="width:140px">
              <input class="input" data-il="${i}" maxlength="100" value="${esc(it.label)}" aria-label="항목" style="flex:1;min-width:120px">
              <button type="button" class="btn btn-sm" data-iup="${i}" aria-label="위로" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="btn btn-sm" data-idown="${i}" aria-label="아래로" ${i === D.items.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="btn btn-sm" data-idel="${i}" aria-label="항목 빼기">×</button></div>`; }).join("") || `<span class="small muted">아직 항목이 없어요</span>`}
          <button type="button" class="btn btn-sm x-ss" id="seAddItem">+ 항목</button></div>

        <div class="x-col x-g8"><div class="x-row x-wrap x-g8" style="align-items:center"><b class="x-14">척도</b>
          <span class="segbar" role="group" aria-label="척도 종류" id="seType"><button type="button" data-v="grade" aria-pressed="${grade}" ${used.length && !grade ? "disabled" : ""}>등급</button><button type="button" data-v="score" aria-pressed="${!grade}" ${used.length && grade ? "disabled" : ""}>점수</button></span>
          ${used.length ? `<span class="small muted">이미 쓴 평가가 있어서 척도 종류는 그대로예요</span>` : ""}</div>
          ${grade ? sc.grades.map((g, i) => `<div class="x-row x-g6" style="align-items:center"><input class="input" data-gn="${i}" maxlength="12" value="${esc(g.name)}" aria-label="등급 이름" style="width:160px">
              <input class="input" data-gp="${i}" inputmode="decimal" maxlength="4" value="${g.pts}" aria-label="점수" style="width:72px"><span class="small muted">점</span>
              <button type="button" class="btn btn-sm" data-gdel="${i}" aria-label="등급 빼기" ${sc.grades.length <= 2 || usedVals.has(g.k) ? "disabled" : ""}>×</button></div>`).join("")
            + `<button type="button" class="btn btn-sm x-ss" id="seAddGrade" ${sc.grades.length >= 6 ? "disabled" : ""}>+ 등급</button><span class="small muted">점수는 평균 · 참고 표시에 써요. 이미 쓴 등급은 뺄 수 없어요</span>`
            : `<div class="x-row x-g8" style="align-items:center"><input class="input" id="seMin" inputmode="numeric" maxlength="3" value="${sc.min}" aria-label="가장 낮은 점수" style="width:72px"><span class="small">점부터</span>
              <input class="input" id="seMax" inputmode="numeric" maxlength="3" value="${sc.max}" aria-label="가장 높은 점수" style="width:72px"><span class="small">점까지</span></div>`}</div>

        <div class="x-col x-g8"><b class="x-14">참고 표시 <span class="small muted" style="font-weight:400">결과는 리더십이 함께 보고 정해요</span></b>
          <div class="x-row x-wrap x-g6" style="align-items:center"><div class="seg" id="seR1"><button type="button" data-v="1" aria-pressed="${!!D.rules.weak}">켬</button><button type="button" data-v="0" aria-pressed="${!D.rules.weak}">끔</button></div>
            <span class="small">평가자 모두 합쳐</span>${grade ? `<select class="select" id="seR1k" style="width:auto">${sc.grades.map((g) => `<option value="${esc(g.k)}" ${D.rules.weak?.k === g.k ? "selected" : ""}>'${esc(g.name)}'</option>`).join("")}</select>`
              : `<input class="input" id="seR1max" inputmode="numeric" maxlength="3" value="${D.rules.weak?.max ?? sc.min}" style="width:72px"><span class="small">점 이하를</span>`}
            <input class="input" id="seR1n" inputmode="numeric" maxlength="2" value="${D.rules.weak?.count ?? 1}" style="width:64px"><span class="small">개 이상이면</span><span class="chip chip-mid">검토 필요</span></div>
          <div class="x-row x-wrap x-g6" style="align-items:center"><div class="seg" id="seR2"><button type="button" data-v="1" aria-pressed="${D.rules.pass?.avg != null}">켬</button><button type="button" data-v="0" aria-pressed="${D.rules.pass?.avg == null}">끔</button></div>
            <span class="small">평균</span><input class="input" id="seR2avg" inputmode="decimal" maxlength="4" value="${D.rules.pass?.avg ?? ""}" style="width:72px"><span class="small">점 이상이면</span><span class="chip chip-ok">합격 기준 넘음</span></div></div>

        <div class="x-col x-g8"><b class="x-14">결과 <span class="small muted" style="font-weight:400">리더십이 고를 수 있는 결과예요. 결과마다 그다음과 보낼 안내 문구를 정해요</span></b>
          ${D.results.map((r, i) => r.hidden ? "" : `<div class="x-row x-wrap x-g6" style="align-items:center;padding:8px 10px;border:1px solid var(--line);border-radius:12px" data-ri="${i}">
              <input class="input" data-rl="${i}" maxlength="20" value="${esc(r.label)}" aria-label="결과 이름" style="width:160px">
              <select class="select" data-rt="${i}" aria-label="${esc(r.label)} 그다음" style="flex:1 1 180px;width:auto;min-width:0;max-width:100%">${Object.entries(RES_THEN).map(([k, t]) => `<option value="${k}" ${r.then === k ? "selected" : ""}>${k === "close" ? t : `${t} (${esc(nxName)})`}</option>`).join("")}</select>
              <select class="select" data-rc="${i}" aria-label="${esc(r.label)} 안내 문구" style="flex:1 1 200px;width:auto;min-width:0;max-width:100%">${tplOpts(r.template_code, resultCode({ ...r, template_code: "auto" }, nx))}</select>
              <span class="x-row x-g6 x-mla"><button type="button" class="btn btn-sm" data-rup="${i}" aria-label="위로">↑</button><button type="button" class="btn btn-sm" data-rdown="${i}" aria-label="아래로">↓</button><button type="button" class="btn btn-sm" data-rdel="${i}" aria-label="결과 빼기">×</button></span></div>`).join("")}
          <div class="x-row x-wrap x-g8" style="align-items:center"><button type="button" class="btn btn-sm" id="seAddRes">+ 결과</button><span class="small muted">'중도 하차'는 늘 있어요. 이미 고른 결과를 빼면 그 지원자 기록에는 이름이 남아요</span></div>
          <label class="field" style="max-width:420px">이 단계에 들어올 때 보낼 문구<select class="select" id="seEnter">${tplOpts(D.enter, enterCode({ ...st, config: { ...(st.config || {}), enter_template: "auto" } }))}</select></label></div>

        <div class="x-row x-g8" style="padding-top:4px"><button type="button" class="btn btn-primary" id="seSave">저장</button><button type="button" class="btn" id="seClose">닫기</button></div>
      </section>`;
    };
    const pull = () => {   // 입력칸 값을 D로
      D.name = $("#seName").value.trim();
      $$("[data-ia]").forEach((x) => (D.items[+x.dataset.ia].area = x.value.trim()));
      $$("[data-il]").forEach((x) => (D.items[+x.dataset.il].label = x.value.trim()));
      if (D.scale.type === "grade") { $$("[data-gn]").forEach((x) => (D.scale.grades[+x.dataset.gn].name = x.value.trim())); $$("[data-gp]").forEach((x) => (D.scale.grades[+x.dataset.gp].pts = +x.value)); }
      else { D.scale.min = +$("#seMin").value; D.scale.max = +$("#seMax").value; }
      const on = (id) => $(`#${id} [aria-pressed=true]`)?.dataset.v === "1";
      D.rules = {};
      if (on("seR1")) D.rules.weak = D.scale.type === "grade" ? { k: $("#seR1k").value, count: Math.max(1, +$("#seR1n").value || 1) } : { max: +$("#seR1max").value, count: Math.max(1, +$("#seR1n").value || 1) };
      if (on("seR2") && $("#seR2avg").value.trim() !== "") D.rules.pass = { avg: +$("#seR2avg").value };
      $$("[data-rl]").forEach((x) => { const r = D.results[+x.dataset.rl]; r.label = x.value.trim(); r.then = $(`[data-rt="${x.dataset.rl}"]`).value; r.template_code = $(`[data-rc="${x.dataset.rl}"]`).value; });
      D.enter = $("#seEnter").value;
    };
    draw();
    box.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const one = (sel) => { $$(`${sel} button`).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); };
      if (b.closest("#seSched")) { D.schedule = b.dataset.v === "1"; return one("#seSched"); }
      if (b.closest("#seR1") || b.closest("#seR2")) return one(b.closest("#seR1") ? "#seR1" : "#seR2");
      if (b.closest("#seWho")) {
        if (!b.dataset.v) D.evaluators = []; else D.evaluators = D.evaluators.includes(b.dataset.v) ? D.evaluators.filter((x) => x !== b.dataset.v) : [...D.evaluators, b.dataset.v];
        pull(); return draw();
      }
      pull();
      if (b.closest("#seType")) { D.scale = b.dataset.v === "grade" ? JSON.parse(JSON.stringify(DEF_SCALE)) : { type: "score", min: 1, max: 5 }; D.rules = D.scale.type === "grade" ? { weak: { k: "weak", count: 1 } } : {}; return draw(); }
      if (b.id === "seAddItem") { D.items.push({ code: `i${Date.now().toString(36)}`, area: D.items.slice(-1)[0]?.area || "", label: "", sort_order: 0, isNew: true }); draw(); return $$("[data-il]").slice(-1)[0]?.focus(); }
      if (b.dataset.idel != null) { D.items.splice(+b.dataset.idel, 1); return draw(); }
      if (b.dataset.iup != null || b.dataset.idown != null) { const i = +(b.dataset.iup ?? b.dataset.idown), j = b.dataset.iup != null ? i - 1 : i + 1; [D.items[i], D.items[j]] = [D.items[j], D.items[i]]; return draw(); }
      if (b.id === "seAddRes") { D.results.push({ key: `r_${Date.now().toString(36)}`, label: "", tone: "", then: "close", template_code: "" }); draw(); return $$("[data-rl]").slice(-1)[0]?.focus(); }
      if (b.dataset.rdel != null) { const i = +b.dataset.rdel; if (usedKey(D.results[i].key)) D.results[i].hidden = true; else D.results.splice(i, 1); return draw(); }
      if (b.dataset.rup != null || b.dataset.rdown != null) {
        const vis = D.results.map((r, i) => (r.hidden ? -1 : i)).filter((i) => i >= 0), i = +(b.dataset.rup ?? b.dataset.rdown), k = vis.indexOf(i), j = vis[b.dataset.rup != null ? k - 1 : k + 1];
        if (j == null) return; [D.results[i], D.results[j]] = [D.results[j], D.results[i]]; return draw();
      }
      if (b.id === "seAddGrade") { D.scale.grades.push({ k: `g${Date.now().toString(36)}`, name: "", pts: 0 }); return draw(); }
      if (b.dataset.gdel != null) { D.scale.grades.splice(+b.dataset.gdel, 1); return draw(); }
      if (b.id === "seClose") { PB.stage = ""; return renderPosting(p.id); }
      if (b.id === "seSave") return saveStage();
    };
    const saveStage = () => {
      if (!D.name) return toast("단계 이름을 적어 주세요");
      if (D.items.some((i) => !i.area || !i.label)) return toast("평가표 항목마다 영역과 항목을 적어 주세요");
      const sc = D.scale;
      if (sc.type === "grade" && (sc.grades.some((g) => !g.name || isNaN(g.pts)) || new Set(sc.grades.map((g) => g.name)).size !== sc.grades.length)) return toast("등급마다 다른 이름과 점수를 적어 주세요");
      if (sc.type === "score" && !(Number.isInteger(sc.min) && Number.isInteger(sc.max) && sc.min < sc.max && sc.max - sc.min <= 10)) return toast("점수는 정수로, 낮은 점수 < 높은 점수 (10칸 안)로 적어 주세요");
      if (D.rules.pass && isNaN(D.rules.pass.avg)) return toast("평균 기준을 숫자로 적어 주세요");
      const vis = D.results.filter((r) => !r.hidden);
      if (vis.some((r) => !r.label) || new Set(vis.map((r) => r.label)).size !== vis.length) return toast("결과마다 다른 이름을 적어 주세요");
      if (!vis.some((r) => r.then !== "close")) return toast("'다음 단계로' 결과가 하나는 있어야 해요");
      const keep = new Set(D.items.map((i) => i.code)), gone = itemsOf(st).filter((i) => !keep.has(i.code));
      const goneUsed = gone.filter((i) => usedCodes.has(i.code)), L = [];
      if (goneUsed.length) L.push(`뺀 항목 ${goneUsed.map((i) => `'${esc(i.label)}'`).join(" · ")}에 쓴 평가는 지우지 않고 숨겨요`);
      const R0 = JSON.stringify(st.config?.rules || {}), R1 = JSON.stringify(D.rules);
      if (used.length && R0 !== R1) L.push(`참고 표시 기준이 바뀌어요. 이미 쓴 평가 <b>${used.length}개</b>의 '검토 필요' · '합격 기준 넘음' 표시가 새 기준으로 다시 계산돼요`);
      if (used.length && JSON.stringify(st.config?.scale) !== JSON.stringify(sc)) L.push("등급 이름 · 점수가 바뀌어요. 이미 쓴 평가는 새 이름 · 점수로 보여요");
      const hid = D.results.filter((r) => r.hidden && !resultsOf(st, true).find((x) => x.key === r.key)?.hidden);
      if (hid.length) L.push(`뺀 결과 ${hid.map((r) => `'${esc(r.label)}'`).join(" · ")}는 이미 고른 지원자 <b>${hid.reduce((n, r) => n + usedKey(r.key), 0)}명</b>의 기록에 이름으로 남아요`);
      const renamed = resultsOf(st, true).filter((x) => usedKey(x.key) && D.results.find((r) => r.key === x.key && r.label !== x.label));
      if (renamed.length) L.push(`결과 이름이 바뀌어요 (${renamed.map((x) => `'${esc(x.label)}' → '${esc(D.results.find((r) => r.key === x.key).label)}'`).join(" · ")}). 이미 고른 기록도 새 이름으로 보여요`);
      impactConfirm(L.length ? [{ title: `'${D.name}' 단계를 저장할까요?`, lines: L }] : [], async () => {
        const cfg = { ...(st.config || {}), evaluators: D.evaluators, scale: sc, rules: D.rules, schedule: D.schedule };
        // 4.3.3.4 기본 그대로면 적지 않아요 (다음 단계가 바뀌면 기본 이름 · 문구도 따라가게)
        if (JSON.stringify(D.results) === resDefault()) delete cfg.results; else cfg.results = D.results;
        if (D.enter === "auto") delete cfg.enter_template; else cfg.enter_template = D.enter;
        const r1 = await sb.from("posting_stages").update({ name: D.name, config: cfg }).eq("id", st.id);
        const rows = D.items.map((i, n) => ({ stage_id: st.id, code: i.code, area: i.area, label: i.label, sort_order: (n + 1) * 10, hidden_at: null }));
        const r2 = rows.length ? await sb.from("stage_eval_items").upsert(rows, { onConflict: "stage_id,code" }) : { error: null };
        const r3 = gone.length ? await sb.from("stage_eval_items").update({ hidden_at: new Date().toISOString() }).eq("stage_id", st.id).in("code", gone.map((i) => i.code)) : { error: null };
        if (r1.error || r2.error || r3.error) return toast("다 저장하지 못했어요. 다시 해 주세요");
        await loadAll(); toast("단계를 저장했어요"); renderPosting(p.id);
      }, { confirmLabel: "저장" });
    };
  }

  function drawPostingForm(p, body) {
    const qs = pQuestions(p.id), hid = pQuestions(p.id, true);
    const answered = (q) => S.apps.filter((a) => a.posting_id === p.id && (q.field ? a[q.field] != null && a[q.field] !== false : a.answers?.[q.id] != null)).length;
    const row = (q, i, n) => `<li class="x-row x-wrap x-g8" style="align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:12px">
        ${qKindChip(q.kind)}<span style="flex:1;min-width:180px">${esc(q.label)}${q.required ? ` <b style="color:var(--bad)" title="필수">*</b>` : ""}${q.positions?.length ? ` <span class="chip chip-gray">${esc(posNames(q.positions))}만</span>` : ""}${q.field ? ` <span class="small muted">· 기본 항목</span>` : ""}</span>
        <span class="x-row x-g6"><button type="button" class="btn btn-sm" data-up="${q.id}" aria-label="위로" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="btn btn-sm" data-down="${q.id}" aria-label="아래로" ${i === n - 1 ? "disabled" : ""}>↓</button>
          <button type="button" class="btn btn-sm" data-edit="${q.id}">수정</button><button type="button" class="btn btn-sm" data-hide="${q.id}">숨기기</button></span></li>`;
    body.innerHTML = `<section class="card bordered x-col x-g12">
        <div class="x-row x-wrap x-g8" style="align-items:center"><h2 class="x-h">신청서 질문</h2><span class="small muted">${qs.length}개 · 이 공고 신청서에만 보여요</span>
          <button type="button" class="btn btn-sm btn-primary x-mla" id="qAdd">+ 질문 추가</button></div>
        <p class="small muted x-m0">이름 · 연락처 · 이메일 · 지원 포지션 · 서약 · 개인정보 동의는 늘 있어요. 동의 체크박스는 '지원 자격 확인' 칸에, 장문형은 아래 칸에 모여요. <b style="color:var(--bad)">*</b> = 필수</p>
        <ol class="x-col x-g6" style="list-style:none;margin:0;padding:0">${qs.map((q, i) => row(q, i, qs.length)).join("") || `<li class="small muted">아직 질문이 없어요</li>`}</ol>
        ${hid.length ? `<details><summary class="small">숨긴 질문 ${hid.length}개 (답은 지원서에 '지난 항목'으로 남아요)</summary>
          <ul class="x-col x-g6 x-mt8" style="list-style:none;margin:0;padding:0">${hid.map((q) => `<li class="x-row x-g8" style="align-items:center">${qKindChip(q.kind)}<span style="flex:1">${esc(q.label)}</span><button type="button" class="btn btn-sm" data-show="${q.id}">다시 보이기</button></li>`).join("")}</ul></details>` : ""}
      </section>`;
    const byId = (id) => (S.pquestions || []).find((q) => q.id === id);
    body.onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "qAdd") return editQuestion(p, null);
      if (b.dataset.edit) return editQuestion(p, byId(b.dataset.edit));
      if (b.dataset.up || b.dataset.down) {
        const i = qs.findIndex((q) => q.id === (b.dataset.up || b.dataset.down)), j = b.dataset.up ? i - 1 : i + 1;
        if (j < 0 || j >= qs.length) return;
        const [x, y] = [qs[i], qs[j]];
        const r = await Promise.all([sb.from("posting_questions").update({ sort_order: y.sort_order }).eq("id", x.id), sb.from("posting_questions").update({ sort_order: x.sort_order }).eq("id", y.id)]);
        if (r.some((z) => z.error)) return toast("옮기지 못했어요");
        await loadAll(); return renderPosting(p.id);
      }
      if (b.dataset.hide) {
        const q = byId(b.dataset.hide), n = answered(q);
        return impactConfirm(n ? [{ title: `'${q.label}'을 숨길까요?`, lines: [`이미 답한 지원서 <b>${n}개</b>의 답은 지우지 않고 '지난 항목'으로 남겨요`, "새 지원서에는 이 질문이 안 보여요", "숨긴 질문은 다시 보이게 할 수 있어요"] }] : [], async () => {
          const { error } = await sb.from("posting_questions").update({ hidden_at: new Date().toISOString() }).eq("id", q.id);
          if (error) return toast("숨기지 못했어요");
          await loadAll(); toast("질문을 숨겼어요"); renderPosting(p.id);
        }, { confirmLabel: "숨기기" });
      }
      if (b.dataset.show) {
        const { error } = await sb.from("posting_questions").update({ hidden_at: null, sort_order: Math.max(0, ...qs.map((q) => q.sort_order)) + 10 }).eq("id", b.dataset.show);
        if (error) return toast("바꾸지 못했어요");
        await loadAll(); toast("질문을 다시 보이게 했어요"); renderPosting(p.id);
      }
    };
  }

  function editQuestion(p, q) {
    const kind = q?.kind || "short", fixed = !!q?.field;
    const opts = (q?.options || []).map((o) => o.t).join("\n");
    modal({ title: q ? "질문 수정" : "질문 추가",
      body: `<label class="field">질문<input class="input" id="eqLabel" maxlength="200" value="${esc(q?.label || "")}"></label>
        <label class="field">종류${fixed ? ` <span class="hint">기본 항목이라 종류는 그대로예요</span>` : ""}<select class="select" id="eqKind" ${fixed ? "disabled" : ""}>${Object.entries(Q_KIND).map(([k, t]) => `<option value="${k}" ${k === kind ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label class="field">설명 <span class="hint">질문 아래 작게 (비워도 돼요)</span><input class="input" id="eqHelp" maxlength="300" value="${esc(q?.help || "")}"></label>
        <label class="field" id="eqOptWrap">옵션 <span class="hint">한 줄에 하나</span><textarea class="input" id="eqOpts" rows="4" ${fixed ? "disabled" : ""}>${esc(opts)}</textarea></label>
        <div class="field"><span>필수</span><div class="seg" id="eqReq"><button type="button" data-v="1" aria-pressed="${!!q?.required}">필수</button><button type="button" data-v="0" aria-pressed="${!q?.required}">선택</button></div></div>
        <div class="field"><span>어떤 포지션 지원자에게 보일까요</span><div class="seg" id="eqPos"><button type="button" data-v="" aria-pressed="${!q?.positions?.length}">모두</button>${p.positions.map((c) => `<button type="button" data-v="${c}" aria-pressed="${!!q?.positions?.includes(c)}">${esc(positionName(c))}</button>`).join("")}</div></div>`,
      onInput: (e) => {
        const b = e?.target?.closest?.("button");
        if (b?.closest("#eqReq")) $$("#eqReq button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        if (b?.closest("#eqPos")) {
          if (!b.dataset.v) $$("#eqPos button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
          else { b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); const any = $$("#eqPos button[data-v]:not([data-v=''])").some((x) => x.getAttribute("aria-pressed") === "true"); $("#eqPos [data-v='']").setAttribute("aria-pressed", String(!any)); }
        }
        $("#eqOptWrap").classList.toggle("hidden", !["one", "many"].includes($("#eqKind").value));
      },
      confirmLabel: q ? "질문 저장" : "추가",
      onConfirm: async (close) => {
        const k = $("#eqKind").value, label = $("#eqLabel").value.trim();
        if (!label) throw new Error("질문을 적어 주세요");
        const lines = $("#eqOpts").value.split("\n").map((x) => x.trim()).filter(Boolean);
        if (!fixed && ["one", "many"].includes(k) && lines.length < 2) throw new Error("옵션을 두 개 이상 적어 주세요");
        const pos = $$("#eqPos button[aria-pressed=true]").map((x) => x.dataset.v).filter(Boolean);
        const v = /** @type {any} */ ({ label, help: $("#eqHelp").value.trim() || null, required: $("#eqReq [aria-pressed=true]").dataset.v === "1", positions: pos.length ? pos : null });
        if (!fixed) { v.kind = k; v.options = ["one", "many"].includes(k) ? lines.map((t, i) => ({ v: String(i + 1), t })) : []; }
        const qs = pQuestions(p.id);
        const { error } = q ? await sb.from("posting_questions").update(v).eq("id", q.id)
          : await sb.from("posting_questions").insert({ ...v, posting_id: p.id, sort_order: Math.max(0, ...qs.map((x) => x.sort_order)) + 10 });
        if (error) throw new Error("저장하지 못했어요");
        await loadAll(); close(); toast(q ? "질문을 고쳤어요" : "질문을 더했어요"); renderPosting(p.id);
      } });
    $("#eqOptWrap").classList.toggle("hidden", !["one", "many"].includes(kind));
  }

  // 지원서 탭: 이 공고 질문의 답 (기본 칸에 이어진 질문은 원래 줄에 있어요)
  function answersHTML(a) {
    const all = (S.pquestions || []).filter((q) => q.posting_id === a.posting_id && !q.field).sort((x, y) => (+!!x.hidden_at - +!!y.hidden_at) || x.sort_order - y.sort_order);
    const val = (q) => { const v = a.answers?.[q.id]; if (v == null || v === "") return "—";
      const t = (x) => q.options?.find((o) => o.v === x)?.t || x;
      return Array.isArray(v) ? v.map(t).join(" · ") : q.kind === "agree" ? (v ? "동의" : "—") : t(String(v)); };
    return all.filter((q) => !q.hidden_at || a.answers?.[q.id] != null).map((q) => `<dt>${esc(q.label)}${q.hidden_at ? ` <span class="small muted">지난 항목</span>` : ""}</dt><dd>${esc(val(q))}</dd>`).join("");
  }
  // 지원서 삭제 (리더십) — 되돌릴 수 없어요. 기록을 남기려면 '종료 › 중도 하차'
  function deleteApplication(a) {
    const ev = S.evals.filter((e) => e.application_id === a.id).length, lg = S.logs.filter((l) => l.application_id === a.id).length;
    modal({ title: `${a.name}님의 지원서를 지울까요?`, danger: true, confirmLabel: "지원서 삭제",
      body: `<ul style="margin:0;padding-left:18px;font-size:13px;display:flex;flex-direction:column;gap:4px"><li>신청서 답 · 서약${ev ? ` · 평가 ${ev}개` : ""}${lg ? ` · 안내 기록 ${lg}개` : ""}가 함께 지워져요.</li><li>지운 뒤에는 되돌릴 수 없어요.</li><li>같은 연락처로 다시 지원할 수 있게 돼요.</li></ul>
        <p class="small muted x-m0">기록을 남기고 싶으면 닫고 '종료'에서 중도 하차로 옮기세요. 다시 지원하는 것도 풀려요.</p>`,
      onConfirm: async (close) => {
        const { error } = await sb.from("applications").delete().eq("id", a.id);
        if (error) throw new Error("지우지 못했어요");
        await loadAll(); close(); toast("지원서를 지웠어요"); nav("#pipeline");
      } });
  }

  async function peopleImpact(key, off) {
    const gift = key === "people.gift", name = SW_TEXT[key].name;
    if (!off) return [{ title: `${name}을 다시 쓸까요?`, lines: gift
      ? ["멤버 상세 · 정보 수정 · 멤버 추가 · 엑셀 등록에 정산 칸이 다시 보여요", "대시보드 생일 칸 · 생일 알림 문구 · 팀원 내 정보에 정산이 다시 들어가요", "적어 두었던 참여 · 미참여는 그대로예요"]
      : ["멤버 목록 '양육 출석 등급' 상자 · 멤버 상세 등급 · 대시보드 '양육 출석 C 이하'가 다시 보여요", "서버 환경 변수가 있으면 매일 새벽 5시 가져오기가 다시 돌아요", "가져왔던 등급은 그대로예요"] }];
    const L = [];
    if (gift) {
      const ms = S.members.filter((m) => m.is_active && m.gift_join != null), y = ms.filter((m) => m.gift_join).length;
      if (ms.length) L.push(`정산을 적어 둔 팀원 <b>${ms.length}명</b>(참여 ${y} · 미참여 ${ms.length - y})의 값은 지우지 않고 숨겨요`);
      L.push("멤버 상세 · 정보 수정 · 멤버 추가 · 엑셀 등록(틀 포함)에서 정산 칸이 빠져요");
      L.push("대시보드 '다가오는 생일'의 선물 대상 표시가 빠져요");
      L.push(`알림 '${NOTIFY_NAME.birthday_soon}' · '${NOTIFY_NAME.birthday_today}' 문구의 {정산}이 빈 칸이 돼요(그 부분만 빠지고 알림은 가요)`);
      L.push("팀원 내 정보의 정산 줄이 빠져요");
    } else {
      const n = await headCount(sb.from("nurture_grades").select("member_id", { count: "exact", head: true }));
      if (n) L.push(`가져온 등급 <b>${n}명</b>은 지우지 않고 숨겨요`);
      L.push("멤버 목록 '양육 출석 등급' 상자 · 멤버 상세 등급 · 대시보드 '양육 출석 C 이하'가 빠져요");
      L.push("매일 새벽 5시 가져오기와 '지금 가져오기'가 멈춰요");
    }
    L.push("지우지 않아서 다시 켜면 그대로 보여요");
    return [{ title: `${name}을 끌까요?`, lines: L }];
  }

  // ---------------------------------------------------------------- 인원 전망 (018 · 019)
  //  기수로 졸업을 계산하고(지금 기 + 15기까지 남음), 리더십이 고른 이탈 가정(낙관 / 비관 = 낙관 + 추가)을 더해
  //  앞으로 몇 년 동안 포지션별로 몇 명을 뽑아야 하는지 보여 줌
  //  019: 주/보조 포지션 모두 1로 셈(보조는 따로 표시) · 기 시작 월(기본 11월)에 다음 기로 넘어감
  //       리더십 승계: 직책 예상 종료 · 비관은 직책이 해마다 바뀐다고 가정 · 승계 후보 지정
  const FC = { tab: "plan", sc: "opt", plan: "min", t: 0, pf: "all" };
  // 038: 이탈 사유는 설정(team_settings.exit_reasons)에서 — applyLists가 채움
  //   back: 기본으로 몇 기 뒤 돌아오는지 · away: 자리 비운 동안 칸에 쓰는 짧은 말(있으면 '복무'처럼 비운 자리로 보여요)
  const EXIT_REASON = {}, EXIT_INFO = {};
  const GAP_WHY = { grad: "졸업", term: "임기 종료", rotate: "1년 임기" };
  const exitAwayLabel = (x) => x.away_label || `${x.away} 중`;
  const exitAwayWords = () => Object.values(EXIT_INFO).filter((x) => x.away).map((x) => exitAwayLabel(x).replace(/ 중$/, ""));
  function applyLists() {
    for (const o of [EXIT_REASON, EXIT_INFO]) for (const k of Object.keys(o)) delete o[k];
    for (const x of S.settings?.exit_reasons || DEFAULT_LISTS.exit_reasons) { EXIT_REASON[x.code] = x.label; EXIT_INFO[x.code] = x; GAP_WHY[x.code] = x.label; }
  }
  // 4.4.6: 전망할 포지션 = 숨기지 않은 포지션 중 기본 인원이 있는 것(선택 포지션은 빼요) · 표를 못 읽었으면 처음 7개
  const FC_POS_DEF = ["leader", "singer", "key_main", "key_second", "e_guitar", "bass", "drum"];
  const fcPos = () => { const ps = (window.__allPositions || []).filter((p) => p.base_count > 0); return ps.length ? ps.map((p) => p.code) : FC_POS_DEF; };
  const fcKind = (c) => (window.__allPositions || []).find((p) => p.code === c)?.kind || (c === "leader" ? "leader" : c === "singer" ? "vocal" : "band");
  const CAND_PART = { any: "포지션 무관", lead: "인도자 중에서", vocal: "싱어 중에서", band: "밴드 중에서" };
  const FC_DEFAULT = {
    term: 20, termMonth: 11, termStart: "2026-11", grad: 15, young: 43, recruitAge: 0, horizon: 5,
    min: { leader: 2, singer: 8, key_main: 2, key_second: 2, e_guitar: 2, bass: 2, drum: 2 },
    room: { leader: 3, singer: 10, key_main: 3, key_second: 3, e_guitar: 3, bass: 3, drum: 3 },
    // 4.4.6 더한 포지션의 기본 최소 · 여유 = 종류(인도 · 보컬 · 밴드)대로
    kindMin: { leader: 2, vocal: 8, band: 2 }, kindRoom: { leader: 3, vocal: 10, band: 3 },
    cand: { team_lead: { part: "any", years: 2 }, singer_lead: { part: "vocal", years: 2 }, band_lead: { part: "band", years: 2 }, treasurer: { part: "any", years: 1 } },
  };
  function fcCfg() {
    const f = S.settings?.forecast || {};
    const byKind = (o) => Object.fromEntries(fcPos().map((c) => [c, FC_DEFAULT[o][fcKind(c)]]));
    return { ...FC_DEFAULT, ...f, min: { ...byKind("kindMin"), ...FC_DEFAULT.min, ...(f.min || {}) }, room: { ...byKind("kindRoom"), ...FC_DEFAULT.room, ...(f.room || {}) },
      cand: Object.fromEntries(TITLE_ORDER.map((t) => [t, { part: "any", years: 2, ...FC_DEFAULT.cand[t], ...((f.cand || {})[t] || {}) }])) };
  }
  // 지금 기: 저장한 기(term)가 시작된 달(termStart)부터 12개월마다 한 기씩 넘어감
  function termNow(cfg) {
    const tm = Math.min(12, Math.max(1, +cfg.termMonth || 11));
    const [ay, am] = String(cfg.termStart || `${todayISO().slice(0, 4)}-${String(tm).padStart(2, "0")}`).split("-").map(Number);
    const [y, m] = todayISO().split("-").map(Number);
    const adv = Math.max(0, Math.floor(((y * 12 + m) - (ay * 12 + am)) / 12));
    return { term: +cfg.term + adv, adv, startY: ay + adv, month: am };
  }
  const termStartLabel = (TN, k, full = false) => `${full ? TN.startY + k : `'${String(TN.startY + k).slice(2)}`}.${TN.month}`;
  // 함께한 햇수 (함께한 날 기준, 올해가 1년째)
  const expOf = (m) => {
    const s = sinceOf(m); if (!s) return 1;
    const [y1, m1] = s.split("-").map(Number), [y2, m2] = todayISO().split("-").map(Number);
    return Math.max(0, Math.floor(((y2 - y1) * 12 + (m2 - m1)) / 12)) + 1;
  };
  const fmtN = (x) => (Math.round(x * 10) / 10).toString();

  function fcModel(cfg, exits, sc, heirs = []) {
    const ex = new Map(exits.filter((e) => sc === "pess" || e.scenario === "opt").map((e) => [e.member_id, e]));
    const ppl = S.members.filter((m) => m.is_active).map((m) => {
      const main = m.main_position || null;
      const subs = extrasOf(m.id).filter((c) => c !== main);
      const pos = [main, ...subs].filter(Boolean);
      return { m, id: m.id, name: m.name, cohort: m.cohort ?? null, gender: m.gender, pos, main, subs,
        title: m.role_title || null, until: m.title_until ?? null, exp0: expOf(m), ex: ex.get(m.id) };
    });
    const TN = termNow(cfg);
    const T0 = TN.term, H = +cfg.horizon, G = +cfg.grad;
    const byCohort = (p, k) => p.cohort == null || p.cohort >= T0 + k + G;
    const stateAt = (p, k) => {
      if (!byCohort(p, k)) return "grad";
      const e = p.ex, T = T0 + k;
      if (e && T >= e.out_term && !(e.back_term && T >= e.back_term)) return EXIT_INFO[e.reason]?.away ? "mil" : "gone";
      return "on";
    };
    const recruitCohort = (k) => +cfg.young + k - +cfg.recruitAge;
    function run(plan) {
      const recs = [], years = [];
      let N0 = 0;
      for (let k = 0; k <= H; k++) {
        const T = T0 + k;
        const main = Object.fromEntries(fcPos().map((c) => [c, 0])), sub = Object.fromEntries(fcPos().map((c) => [c, 0]));
        let heads = 0;
        // 019: 주/보조 상관없이 그 포지션에 1명으로 셈 (보조는 따로 모아 표시)
        ppl.forEach((p) => { if (stateAt(p, k) !== "on") return; heads++; if (p.main in main) main[p.main]++; p.subs.forEach((c) => { if (c in sub) sub[c]++; }); });
        recs.forEach((r) => { if (r.cohort < T + G) return; heads++; if (r.pos) main[r.pos] += 1; });
        const have = Object.fromEntries(fcPos().map((c) => [c, main[c] + sub[c]]));
        if (k === 0) N0 = heads;
        const need = Object.fromEntries(fcPos().map((c) => [c, k === 0 ? 0 : Math.max(0, Math.ceil(cfg.min[c] - have[c] - 1e-9))]));
        const minT = fcPos().reduce((s, c) => s + need[c], 0);
        const keepT = k === 0 ? 0 : Math.max(0, N0 - heads);
        const add = k === 0 || plan === "none" ? 0 : plan === "keep" ? Math.max(minT, keepT) : minT;
        const mine = [];
        if (add) {
          fcPos().forEach((c) => { for (let i = 0; i < need[c]; i++) mine.push({ k, pos: c, cohort: recruitCohort(k) }); });
          while (mine.length < add) mine.push({ k, pos: null, cohort: recruitCohort(k) });
        }
        recs.push(...mine);
        years.push({ k, T, have, main, sub, need, minT, keepT, heads, add, recs: mine, total: heads + add });
      }
      return { years, recs, N0 };
    }
    const moves = Array.from({ length: H + 1 }, (_, k) => {
      const T = T0 + k;
      if (!k) return { grads: [], outs: [], backs: [] };
      return {
        grads: ppl.filter((p) => byCohort(p, k - 1) && !byCohort(p, k)),
        outs: ppl.filter((p) => byCohort(p, k) && p.ex && +p.ex.out_term === T),
        backs: ppl.filter((p) => byCohort(p, k) && p.ex && +p.ex.back_term === T),
      };
    });
    const partOk = (p, part) => part === "lead" ? p.pos.includes("leader") : part === "vocal" ? p.pos.includes("singer")
      : part === "band" ? p.pos.some((c) => fcKind(c) === "band") : true;
    // 직책: 졸업·이탈 · 예상 종료(이 기까지) · 비관이면 1년 임기(다음 기에 바뀜) 중 가장 빠른 때 공백
    const leads = TITLE_ORDER.map((t) => {
      const h = ppl.find((p) => p.title === t), c = cfg.cand[t];
      const hs = heirs.filter((x) => x.role_title === t).sort((a, b) => a.rank - b.rank).map((x) => ppl.find((p) => p.id === x.member_id)).filter(Boolean);
      if (!h) return { t, holder: null, c, heirs: hs };
      let k = null, why = null;
      for (let i = 1; i <= H; i++) {
        const s = stateAt(h, i);
        if (s !== "on") { k = i; why = s === "grad" ? "grad" : h.ex?.reason || "etc"; break; }
        if (h.until != null && T0 + i > h.until) { k = i; why = "term"; break; }
        if (sc === "pess") { k = i; why = "rotate"; break; }
      }
      if (k === null) return { t, holder: h, c, k: null, heirs: hs };
      const cands = ppl.filter((p) => p !== h && stateAt(p, k) === "on" && stateAt(p, k + 1) === "on" && p.exp0 + k >= +c.years && partOk(p, c.part));
      // 지정 후보: 그 기에 남아 있는지
      const heirInfo = hs.map((p) => { const s = stateAt(p, k), s2 = stateAt(p, k + 1);
        return { p, ok: s === "on", note: s === "grad" ? "그때 졸업" : s !== "on" ? `그때 ${EXIT_REASON[p.ex?.reason] || "이탈"}` : s2 === "grad" ? "그다음 기 졸업" : s2 !== "on" ? `그다음 기 ${EXIT_REASON[p.ex?.reason] || "이탈"}` : "" }; });
      const okHeirs = heirInfo.filter((x) => x.ok);
      // 경고: 다음 기(1년 안)에 비는데 남아 있는 지정 후보가 없음 · 또는 지정 후보도 없고 조건 맞는 사람이 1명 이하
      const urgent = k <= 1 && !okHeirs.length;
      const thin = !okHeirs.length && cands.length <= 1;
      return { t, holder: h, c, k, T: T0 + k, why, cands, heirs: hs, heirInfo, okHeirs, alert: urgent || thin, urgent, thin };
    });
    return { cfg, TN, ppl, stateAt, byCohort, run, moves, leads, T0, H, G, noCohort: ppl.filter((p) => p.cohort == null) };
  }

  async function renderForecast() {
    const [{ data: exits, error }, hr] = await Promise.all([sb.from("forecast_exits").select("*").order("id"), sb.from("forecast_heirs").select("*")]);
    if (error) { $("#content").innerHTML = `<div class="empty">이탈 가정을 불러오지 못했어요. migration_017을 실행했는지 확인해 주세요.</div>`; return; }
    if (hr.error) console.error("migration_018을 실행했는지 확인해 주세요.", hr.error);
    S.fcExits = exits || []; S.fcHeirs = hr.data || [];
    const cfg = fcCfg();
    if (FC.t > +cfg.horizon) FC.t = 0;
    if (FC.tab === "settings") FC.tab = "plan";   // 4.2.7.1 기준 설정은 설정 › 사람
    const TN = termNow(cfg);
    const scSeg = `<div class="seg" id="fcSc" role="group" aria-label="시나리오"><span class="small muted x2-20">시나리오</span>
        <button type="button" data-sc="opt" aria-pressed="${FC.sc === "opt"}">낙관</button><button type="button" data-sc="pess" data-tone="weak" aria-pressed="${FC.sc === "pess"}">비관</button></div>`;
    const TABS = [["plan", "충원 계획"], ["pyramid", "인구 구조"], ["exits", `이탈 가정 ${S.fcExits.length || ""}`], ["settings", "기준 설정"]];
    $("#content").innerHTML = `<div class="page-head"><div class="x-col x-g4">
          <h1 class="page-title">인원 전망 <span class="chip chip-violet x2-53">리더십 전용</span></h1>
          <p class="lead x-m0">${TN.term}기 명단 기준 (${termStartLabel(TN, 0, true)}월 시작) · 졸업은 기수로 계산 (${TN.term}기에는 ${TN.term + +cfg.grad}기까지, ${TN.term + 1}기에는 ${TN.term + 1 + +cfg.grad}기까지)</p></div>
        ${["plan", "pyramid"].includes(FC.tab) ? scSeg : ""}</div>
      ${TN.adv ? `<div class="notice ok x-m0">기 시작 월(${TN.month}월)이 지나 ${TN.term}기로 넘어갔어요. 기준 설정을 저장하면 이 기준으로 고정돼요.</div>` : ""}
      <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" data-fct="${k}" aria-selected="${FC.tab === k}">${l}</button>`).join("")}</div>
      <div class="x-col x-g16" id="fcBody"></div>`;
    $$("[data-fct]").forEach((b) => b.addEventListener("click", () => { if (b.dataset.fct === "settings") return nav("settings/people"); FC.tab = b.dataset.fct; renderForecast(); }));   // 4.2.7.1
    $$("#fcSc [data-sc]").forEach((b) => b.addEventListener("click", () => { FC.sc = b.dataset.sc; renderForecast(); }));
    const M = fcModel(cfg, S.fcExits, FC.sc, S.fcHeirs);
    if (FC.tab === "pyramid") return drawFcPyramid(M);
    if (FC.tab === "exits") return drawFcExits(M);
    return drawFcPlan(M);
  }

  const fcNoCohort = (M) => M.noCohort.length ? `<div class="notice warn" style="display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center">
      <span>기수를 모르는 ${M.noCohort.length}명(${M.noCohort.slice(0, 6).map((p) => esc(p.name)).join(", ")}${M.noCohort.length > 6 ? " 외" : ""})은 졸업하지 않는 것으로 셈했어요.</span>
      <a class="x-b" href="#members">멤버에서 기수 넣기</a></div>` : "";
  const posLine = (p) => p.subs.length ? `주 ${POS_SHORT[p.main] || "—"} · 보조 ${p.subs.map((c) => POS_SHORT[c] || c).join("·")}` : POS_SHORT[p.main] || "—";

  // 리더십 승계 카드 (019.5: 긴급도 순 · 짧은 상태 배지 · 후보 칩 한 번에 고르기). at = 인구 구조에서 보는 기(몇 년 뒤)
  // 단계: bad(빨강) = 비어 있음 · 다음 기 공백인데 후보 없음 · 후보 부족 / warn(주황) = 공백 예정, 후보 없음 / ok(초록) = 후보 있음 · 기간 안엔 그대로
  const leadLevel = (L) => (!L.holder ? "bad" : L.k == null ? "ok" : L.okHeirs?.length ? "ok" : L.alert ? "bad" : "warn");
  const LV_RANK = { bad: 0, warn: 1, ok: 2 };
  const sortLeads = (leads) => leads.slice().sort((a, b) => (LV_RANK[leadLevel(a)] - LV_RANK[leadLevel(b)])
    || ((a.holder ? 1 : 0) - (b.holder ? 1 : 0)) || ((a.k ?? 99) - (b.k ?? 99)) || (TITLE_ORDER.indexOf(a.t) - TITLE_ORDER.indexOf(b.t)));
  const leadWho = (h) => [esc(h.name), h.cohort ? `${h.cohort}기` : "", POS_SHORT[h.main] || ""].filter(Boolean).join(" · ");
  function leadBadge(M, L) {
    const lv = leadLevel(L);
    if (!L.holder) return [lv, "비어 있음"];
    if (L.k == null) return [lv, `${M.H}년 안에는 그대로`];
    const when = L.k === 1 ? `다음 기(${M.T0 + 1}기) 공백` : `${M.T0 + L.k}기부터 공백`;
    if (lv === "ok") return [lv, `${when} · 후보 있음`];
    if (lv === "bad") return [lv, `${when} · ${L.urgent ? "후보 없음" : "후보 부족"}`];
    return [lv, `${when} · 후보 없음`];
  }
  function fcLeadHTML(M, at = null) {
    const lastOn = (p) => (p.cohort == null ? null : p.cohort - M.G);   // 졸업 전 마지막 기
    return sortLeads(M.leads).map((L) => {
      const name = TITLES[L.t], [lv, btxt] = leadBadge(M, L);
      if (!L.holder) return `<div class="fc-lead empty lv-bad" data-lead="${L.t}" data-lv="bad"><b>${name}</b><span class="fc-badge bad">비어 있음</span><a href="#members" class="small">멤버 › 정보 수정에서 정하기</a></div>`;
      const h = L.holder, who = leadWho(h);
      if (at !== null) {
        // 인구 구조 오른쪽: 그 기 기준 짧게
        let txt, cls = lv;
        if (L.k === null || at < L.k) { const left = L.k === null ? null : L.k - at;
          txt = left === null ? `${M.H}년 안에는 그대로` : `${M.T0 + L.k}기부터 공백 · ${left === 1 ? "다음 해" : left + "년 뒤"}`; }
        else { txt = `공백 · ${GAP_WHY[L.why] || L.why}`; cls = L.okHeirs.length ? "warn" : "bad"; }
        const hs = L.okHeirs?.length ? L.okHeirs.map((x) => esc(x.p.name)).join(", ") : L.heirs.map((p) => esc(p.name)).join(", ");
        return `<div class="fc-lead lv-${cls}" data-lead="${L.t}" data-lv="${cls}"><div class="fc-lead-hd"><b>${name}</b><span>${who}</span></div>
          <span class="fc-badge ${cls}">${txt}</span>${hs ? `<span class="small muted">후보 ${hs}</span>` : ""}</div>`;
      }
      // 충원 계획: 이름 줄 → 상태 배지 → 임기 → 승계 후보 칩
      const last = lastOn(h);
      const opts = []; for (let t = M.T0; t <= M.T0 + M.H && (last == null || t < last); t++) opts.push(t);
      const until = `<select class="select fc-until" data-until="${h.id}" aria-label="${name} 예상 종료">
          <option value="" ${h.until == null ? "selected" : ""}>졸업까지${last != null ? ` (${last}기까지)` : ""}</option>
          ${opts.map((t) => `<option value="${t}" ${+h.until === t ? "selected" : ""}>${t}기까지 · ${t === M.T0 ? "이번 기" : `${t - M.T0}년 더`}</option>`).join("")}
          ${h.until != null && !opts.includes(+h.until) ? `<option value="${h.until}" selected>${h.until}기까지</option>` : ""}</select>`;
      const info = L.heirInfo || L.heirs.map((p) => ({ p, ok: true, note: "" }));
      const picked = new Set(L.heirs.map((p) => p.id));
      const more = (L.cands || []).filter((p) => !picked.has(p.id));
      const chips = info.map((x) => `<button type="button" class="fc-heir on ${x.ok ? (x.note ? "mid" : "ok") : "bad"}" data-unpick="${x.p.id}" data-t="${L.t}" title="누르면 후보에서 빼요 · ${esc(posLine(x.p))}" aria-pressed="true">✓ ${esc(x.p.name)}${x.p.cohort ? ` ${x.p.cohort}기` : ""}${x.note ? ` · ${x.note}` : ""}</button>`).join("")
        + more.slice(0, 6).map((p) => `<button type="button" class="fc-heir pick" data-pick="${p.id}" data-t="${L.t}" title="누르면 후보로 정해요 · ${esc(posLine(p))} · ${p.exp0}년째" aria-pressed="false">+ ${esc(p.name)}${p.cohort ? ` ${p.cohort}기` : ""}</button>`).join("");
      return `<div class="fc-lead lv-${lv}" data-lead="${L.t}" data-lv="${lv}">
        <div class="fc-lead-hd"><b>${name}</b><span>${who}</span></div>
        <div class="fc-lead-st"><span class="fc-badge ${lv}">${btxt}</span>${L.k != null ? `<small>${GAP_WHY[L.why] || L.why}</small>` : ""}</div>
        <label class="fc-lead-term"><span>임기</span>${until}</label>
        <div class="fc-heirs"><span class="fc-heirs-l">승계 후보 <small>${L.heirs.length}/2</small></span>
          <div class="fc-heir-chips">${chips || `<span class="small muted">조건 맞는 사람이 없어요</span>`}
          <button type="button" class="btn btn-ghost btn-sm" data-heir="${L.t}">다른 사람${more.length > 6 ? ` (+${more.length - 6})` : ""}</button></div>
          ${L.k != null ? `<small class="muted">${more.length ? "+ 이름은 조건 맞는 사람 · 누르면 바로 후보로 정해요" : ""}</small>` : ""}</div></div>`;
    }).join("");
  }
  // 예상 종료 · 승계 후보 고르기 (충원 계획 탭)
  function bindFcLeads(M) {
    $$("[data-until]").forEach((s) => s.addEventListener("change", async () => {
      const v = s.value === "" ? null : +s.value;
      const { error } = await sb.from("members").update({ title_until: v }).eq("id", s.dataset.until);
      if (error) return toast("저장하지 못했어요: " + error.message, 4000);
      const m = S.members.find((x) => x.id === s.dataset.until); if (m) m.title_until = v;
      toast(v == null ? "졸업까지 맡는 것으로 바꿨어요" : `${v}기까지 맡는 것으로 저장했어요`); renderForecast();
    }));
    $$("[data-heir]").forEach((b) => b.addEventListener("click", () => openFcHeirs(M, b.dataset.heir)));
    $$("[data-pick]").forEach((b) => b.addEventListener("click", async () => {
      const t = b.dataset.t, L = M.leads.find((x) => x.t === t);
      if (L.heirs.length >= 2) return toast("승계 후보는 직책마다 2명까지예요. 먼저 한 명을 빼 주세요");
      b.disabled = true;
      const { error } = await sb.from("forecast_heirs").insert({ role_title: t, member_id: b.dataset.pick, rank: L.heirs.length + 1, created_by: S.me.id });
      if (error) { b.disabled = false; return toast("저장하지 못했어요: " + error.message, 4000); }
      const p = M.ppl.find((x) => x.id === b.dataset.pick);
      toast(`${p ? p.name + "님을 " : ""}${TITLES[t]} 승계 후보로 정했어요`); renderForecast();
    }));
    $$("[data-unpick]").forEach((b) => b.addEventListener("click", async () => {
      const t = b.dataset.t; b.disabled = true;
      const { error } = await sb.from("forecast_heirs").delete().eq("role_title", t).eq("member_id", b.dataset.unpick);
      if (error) { b.disabled = false; return toast("저장하지 못했어요: " + error.message, 4000); }
      toast(`${TITLES[t]} 승계 후보에서 뺐어요`); renderForecast();
    }));
  }
  function openFcHeirs(M, t) {
    const L = M.leads.find((x) => x.t === t), k = L.k ?? 1;
    const cur = new Set(L.heirs.map((p) => p.id));
    const fit = new Set((L.cands || []).map((p) => p.id));
    const list = M.ppl.filter((p) => p !== L.holder && M.stateAt(p, 0) === "on")
      .sort((a, b) => (+cur.has(b.id) - +cur.has(a.id)) || (+fit.has(b.id) - +fit.has(a.id)) || (b.exp0 - a.exp0) || a.name.localeCompare(b.name, "ko"));
    const note = (p) => { const s = M.stateAt(p, k); return s === "grad" ? `${M.T0 + k}기에 졸업` : s !== "on" ? `${M.T0 + k}기에 ${EXIT_REASON[p.ex?.reason] || "이탈"}` : ""; };
    modal({
      step: L.holder ? `${TITLES[t]} · 지금 ${L.holder.name}` : TITLES[t], title: "승계 후보 지정",
      body: `<p class="small muted x-m0">이 직책을 이어받을 사람을 2명까지 골라요. ${L.k ? `${M.T0 + L.k}기부터 비어요. ` : ""}<b>조건 맞음</b>은 기준 설정의 후보 조건(${CAND_PART[L.c.part]} · ${L.c.years}년째 이상)을 채운 사람이에요.</p>
        <div class="fc-heir-pick" id="hpList">${list.map((p) => `<label class="checkrow"><input type="checkbox" value="${p.id}" ${cur.has(p.id) ? "checked" : ""}>
          <span><b>${esc(p.name)}${p.cohort ? ` · ${p.cohort}기` : ""}${fit.has(p.id) ? ` <span class="chip chip-ok">조건 맞음</span>` : ""}${note(p) ? ` <span class="chip chip-warn">${note(p)}</span>` : ""}</b>
          <small>${esc(posLine(p))} · ${p.exp0}년째${p.title ? ` · ${TITLES[p.title]}` : ""}</small></span></label>`).join("")}</div>`,
      onInput: (e) => {
        const on = $$("#hpList input:checked");
        if (on.length > 2 && e?.target?.matches?.("#hpList input")) { e.target.checked = false; toast("직책마다 2명까지 골라요"); }
      },
      confirmLabel: "저장",
      onConfirm: async (close) => {
        const ids = $$("#hpList input:checked").map((x) => x.value).slice(0, 2);
        const { error: e1 } = await sb.from("forecast_heirs").delete().eq("role_title", t);
        if (e1) throw new Error("저장하지 못했어요");
        if (ids.length) { const { error } = await sb.from("forecast_heirs").insert(ids.map((id, i) => ({ role_title: t, member_id: id, rank: i + 1, created_by: S.me.id }))); if (error) throw new Error("저장하지 못했어요: " + error.message); }
        close(); toast(ids.length ? `${TITLES[t]} 승계 후보 ${ids.length}명을 저장했어요` : `${TITLES[t]} 승계 후보를 비웠어요`); renderForecast();
      },
    });
  }

  function drawFcPlan(M) {
    const cfg = M.cfg, minR = M.run("min"), keepR = M.run("keep");
    const Y = minR.years.slice(1), KY = keepR.years.slice(1);
    const sum = (a) => a.reduce((s, x) => s + x, 0);
    const peak = Y.reduce((b, y) => (y.minT > (b?.minT || 0) ? y : b), null);
    const warns = M.leads.filter((L) => L.k && L.alert);
    const posN = (c) => (window.__allPositions || []).find((p) => p.code === c)?.name || c;
    // 막대: 진한 = 주 포지션, 연한 빗금 = 보조 포지션 (여유 인원 기준 길이)
    const bar = (y, c) => { const full = Math.max(cfg.room[c], y.have[c], 1);
      return `<span class="fc-bar" aria-hidden="true"><i class="m" style="width:${Math.round(100 * y.main[c] / full)}%"></i><i class="s" style="width:${Math.round(100 * y.sub[c] / full)}%"></i><i class="ln" style="left:${Math.round(100 * cfg.min[c] / full)}%"></i></span>`; };
    const subDep = (y, c) => !y.need[c] && y.sub[c] > 0 && y.main[c] < cfg.min[c] - 1e-9;
    $("#fcBody").innerHTML = `${fcNoCohort(M)}
      <div class="kpis">
        <div class="kpi x2-11"><span>${M.T0 + 1}기 충원 목표</span><b>${Y[0].minT === KY[0].add ? `${Y[0].minT}명` : `${Y[0].minT}~${KY[0].add}명`}</b><small>최소 운영 ${Y[0].minT} · 지금 규모 유지 ${KY[0].add}</small></div>
        <div class="kpi"><span>${M.H}년 누적 충원</span><b>${sum(Y.map((y) => y.minT)) === sum(KY.map((y) => y.add)) ? sum(Y.map((y) => y.minT)) : `${sum(Y.map((y) => y.minT))}~${sum(KY.map((y) => y.add))}`}명</b><small>${M.T0 + 1}~${M.T0 + M.H}기 합계</small></div>
        <div class="kpi"><span>가장 큰 공백</span><b>${peak ? `${peak.T}기` : "없음"}</b><small>${peak ? fcPos().filter((c) => peak.need[c]).map((c) => `${POS_SHORT[c]}${peak.need[c] > 1 ? " " + peak.need[c] : ""}`).join(" · ") : "최소 운영 인원이 계속 채워져요"}</small></div>
        <div class="kpi" style="${warns.length ? "border-color:#EBC3BF" : ""}"><span>리더십 승계 경고</span><b style="color:${warns.length ? "var(--bad)" : "inherit"}">${warns.length}건</b><small>${warns.length ? warns.map((L) => `${M.T0 + L.k}기 ${TITLES[L.t]}`).join(" · ") + " 후보 부족" : "비는 직책도 이어받을 후보가 있어요"}</small></div>
      </div>
      <section class="panel" style="padding:0;gap:0;overflow:hidden">
        <div style="display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px;padding:18px 20px 12px">
          <h2 class="x-m0">포지션별 충원 필요 <small>최소 운영 기준</small></h2>
          <span class="small muted">큰 숫자 = 그 기에 뽑을 인원 · 작은 글씨 = 충원 전 남는 인원(주·보조 모두 1명으로 셈) · 충원자는 ${+cfg.young + 1 - +cfg.recruitAge}기(${M.T0 + 1}기 충원)부터로 가정</span></div>
        <div class="x-ox"><table class="fc-table">
          <thead><tr><th class="l">포지션</th><th>지금 · ${M.T0}기<br><span>${termStartLabel(M.TN, 0)}~</span></th>${Y.map((y) => `<th>${y.T}기<br><span>${y.k}년 뒤 · ${termStartLabel(M.TN, y.k)}~</span></th>`).join("")}</tr></thead>
          <tbody>
            ${fcPos().map((c) => { const y0 = minR.years[0]; return `<tr><td class="l"><b>${esc(posN(c))}</b><small>최소 ${cfg.min[c]} · 여유 ${cfg.room[c]}</small></td>
              <td class="c now ${y0.have[c] < cfg.min[c] - 1e-9 ? "low" : ""}" data-now="${c}" title="${esc(posN(c))} 지금: 주 포지션 ${y0.main[c]}명 · 보조 ${y0.sub[c]}명"><b>${fmtN(y0.have[c])}</b><small>${y0.sub[c] ? `주 ${y0.main[c]} · 보조 ${y0.sub[c]}` : "명"}</small>${bar(y0, c)}</td>
              ${Y.map((y) => { const n = y.need[c], h = y.have[c], dep = subDep(y, c);
                return `<td class="c ${n >= 2 ? "bad" : n ? "warn" : dep ? "sub" : h < cfg.room[c] - 1e-9 ? "thin" : "ok"}" data-cell="${c}:${y.T}" title="${y.T}기 ${esc(posN(c))}: 충원 전 ${fmtN(h)}명 (주 ${y.main[c]} · 보조 ${y.sub[c]})${n ? ` · ${n}명 필요` : dep ? " · 주 포지션만으로는 최소보다 적어요" : h < cfg.room[c] - 1e-9 ? " · 여유 기준보다 적음" : ""}"><b>${n ? "+" + n : "–"}</b><small>충원 전 ${fmtN(h)}${y.sub[c] ? ` · 보조 ${y.sub[c]}` : ""}</small>${bar(y, c)}${dep ? `<small class="dep">보조로 채움</small>` : ""}</td>`; }).join("")}</tr>`; }).join("")}
            <tr class="sum" data-row="heads"><td class="l">섬기는 사람 <small>충원 전 · 사람 수</small></td><td>${minR.N0}명</td>${Y.map((y) => `<td>${y.heads}명</td>`).join("")}</tr>
            <tr class="sum key" data-row="min"><td class="l">최소 운영 충원</td><td>–</td>${Y.map((y) => `<td>${y.minT}명</td>`).join("")}</tr>
            <tr class="sum key" data-row="keep"><td class="l">지금 규모(${keepR.N0}명) 유지 충원</td><td>–</td>${KY.map((y) => `<td>${y.add}명</td>`).join("")}</tr>
            <tr class="mv"><td class="l">졸업</td><td>–</td>${M.moves.slice(1).map((x) => `<td title="${esc(x.grads.map((p) => p.name).join(", "))}">${x.grads.length || "–"}</td>`).join("")}</tr>
            <tr class="mv"><td class="l">이탈 가정 (${FC.sc === "opt" ? "낙관" : "비관"})</td><td>–</td>${M.moves.slice(1).map((x) => `<td title="${esc(x.outs.map((p) => `${p.name} ${EXIT_REASON[p.ex.reason] || p.ex.reason}`).join(", "))}">${x.outs.length || "–"}</td>`).join("")}</tr>
            <tr class="mv"><td class="l">복귀</td><td>–</td>${M.moves.slice(1).map((x) => `<td title="${esc(x.backs.map((p) => p.name).join(", "))}">${x.backs.length || "–"}</td>`).join("")}</tr>
          </tbody></table></div>
        <div class="lg" style="padding:12px 20px 16px"><span><i style="background:var(--bad-bg);border:1px solid #EBC3BF"></i>2명 이상 필요</span><span><i style="background:var(--warn-bg)"></i>1명 필요</span>
          <span><i style="background:repeating-linear-gradient(135deg,#FFF6E8 0 3px,#fff 3px 6px);border:1px solid #E9C98F"></i>보조로만 최소를 채움</span><span><i style="background:rgb(var(--c-fbf8fe));border:1px dashed var(--violet-soft)"></i>최소는 되지만 여유 기준보다 적음</span>
          <span><i class="x2-57"></i>주 포지션</span><span><i class="x2-58"></i>보조 포지션</span>
          <span>포지션 합계는 보조 포지션까지 세서 사람 수보다 커요 · 숫자에 마우스를 올리면 자세히 보여요</span></div>
      </section>
      <section class="panel"><h2>리더십 승계 <small>${FC.sc === "pess" ? "비관: 모든 직책이 1년마다 바뀐다고 가정 · " : ""}예상 종료는 직책마다 · 후보 조건은 기준 설정에서</small></h2>
        <div class="fc-leads">${fcLeadHTML(M)}</div></section>`;
    bindFcLeads(M);
  }

  function drawFcPyramid(M) {
    const cfg = M.cfg, k = Math.min(FC.t, M.H), T = M.T0 + k;
    const R = M.run(FC.plan), Y = R.years[k];
    const recs = R.recs.filter((r) => r.k <= k && r.cohort >= T + M.G);
    const last = T + M.G;
    const top = Math.max(+cfg.young + k, ...M.ppl.map((p) => p.cohort || 0), ...recs.map((r) => r.cohort));
    const grads = M.ppl.filter((p) => p.cohort != null && p.cohort < last);
    const pf = FC.pf !== "all" && fcPos().includes(FC.pf) ? FC.pf : null;
    let mN = 0, fN = 0, away = 0;
    const chip = (p) => {
      const s = M.stateAt(p, k);
      if (s === "on") { if (p.gender === "m") mN++; else if (p.gender === "f") fN++; } else away++;
      // 019.5: 직책은 이름표 + 테두리, 주 포지션은 굵게, 보조 포지션은 '+이름'으로 (직책이 포지션을 가리지 않음)
      const t = p.title ? TITLE_SHORT[p.title] : "";
      const st = s === "mil" ? "mil" : s === "gone" ? "gone" : "";
      const hl = !pf ? "" : p.main === pf ? "pf-main" : p.subs.includes(pf) ? "pf-sub" : "pf-off";
      const subs = p.subs.map((c) => POS_SHORT[c] || c).join("·");
      return `<span class="fc-p ${p.gender || "x"} ${st} ${t ? "role" : ""} ${hl}" data-p="${p.id}" tabindex="0" title="${esc(`${p.name} · ${posLine(p)}${p.title ? " · " + TITLES[p.title] : ""}${s === "mil" ? " · " + exitAwayLabel(EXIT_INFO[p.ex.reason]) : s === "gone" ? " · " + (EXIT_REASON[p.ex.reason] || p.ex.reason) : ""}`)}">`
        + `${t ? `<em class="rt">${t}</em>` : ""}<b>${s === "mil" ? esc(EXIT_INFO[p.ex.reason].away) : esc(POS_SHORT[p.main] || "—")}</b>${subs ? `<i>+${esc(subs)}</i>` : ""}</span>`;
    };
    const rows = [];
    for (let c = last; c <= top; c++) {
      const g = M.ppl.filter((p) => p.cohort === c), rc = recs.filter((r) => r.cohort === c);
      const left = g.filter((p) => p.gender === "m").map(chip).join(""), right = g.filter((p) => p.gender !== "m").map(chip).join("")
        + rc.map((r) => `<span class="fc-p new ${r.pos ? "" : "extra"} ${pf ? (r.pos === pf ? "pf-main" : "pf-off") : ""}" title="${r.k + M.T0}기에 충원${r.pos ? " · " + esc(positionName(r.pos)) : ""}"><b>${r.pos ? POS_SHORT[r.pos] : "추가"}</b><i>충원</i></span>`).join("");
      const yl = c - last;
      rows.push(`<div class="fc-row"><div class="fc-m">${left}</div>
        <div class="fc-mid ${yl === 0 ? "last" : ""} ${rc.length && !g.length ? "new" : ""}"><b>${c}<small>기</small></b><span>${yl === 0 ? "이번 기 마지막" : `${yl}년 남음`}${rc.length ? ` · 충원 ${rc.length}` : ""}</span></div>
        <div class="fc-f">${right}</div></div>`);
    }
    const none = M.ppl.filter((p) => p.cohort == null);
    if (none.length) rows.push(`<div class="fc-row"><div class="fc-m">${none.filter((p) => p.gender === "m").map(chip).join("")}</div>
      <div class="fc-mid nocoh"><b>기수 ?</b><span>졸업 계산 안 됨</span></div><div class="fc-f">${none.filter((p) => p.gender !== "m").map(chip).join("")}</div></div>`);
    const total = Y.heads + Y.add, d = total - R.N0;
    const yrs = Array.from({ length: M.H + 1 }, (_, i) => i);
    // 019.5: 포지션별 인원 (그 기 · 주 + 보조 + 충원 예정, 최소와 비교)
    const recN = (c) => (Y.recs || []).filter((r) => r.pos === c).length;
    const posStat = (c) => { const main = Y.main[c] + recN(c), sub = Y.sub[c], tot = main + sub, min = +cfg.min[c];
      const lv = tot < min - 1e-9 ? "bad" : main < min - 1e-9 ? "warn" : "ok";
      return { c, main, sub, tot, min, lv, txt: lv === "bad" ? `부족 ${fmtN(min - tot)}` : lv === "warn" ? "보조로 채움" : "충족" }; };
    const PS = fcPos().map(posStat);
    // 포지션별 인원 = 포지션 보기(필터) 겸용. 줄을 누르면 그 포지션만 강조, 다시 누르면 전체
    const posPanel = `<section class="panel fc-pos x2-59"><h2 class="x-14">포지션별 인원 <small>${pf ? `<button type="button" class="btn btn-ghost btn-sm" data-pf="all">전체 보기</button>` : `${T}기 · 누르면 강조`}</small></h2>
        <div class="x2-2" id="fcPf" role="group" aria-label="포지션 보기">
        ${PS.map((x) => { const full = Math.max(x.min, x.tot, 1) * 1.15;
          return `<button type="button" class="fc-pos-row ${pf === x.c ? "on" : ""}" data-pf="${x.c}" data-pos="${x.c}" aria-pressed="${pf === x.c}" title="${esc(POS_SHORT[x.c])} ${T}기: 주 ${fmtN(x.main)} · 보조 ${fmtN(x.sub)} / 최소 ${x.min} · ${x.txt}"><b>${esc(POS_SHORT[x.c] || x.c)}</b>
            <span class="fc-pos-mid"><span class="fc-bar" aria-hidden="true"><i class="m" style="width:${Math.round(100 * x.main / full)}%"></i><i class="s" style="width:${Math.round(100 * x.sub / full)}%"></i><i class="ln" style="left:${Math.round(100 * x.min / full)}%"></i></span>
            <small>주 ${fmtN(x.main)}${recN(x.c) ? `(충원 ${recN(x.c)})` : ""} · 보조 ${fmtN(x.sub)} · 최소 ${x.min}</small></span>
            <span class="fc-badge ${x.lv}">${x.txt}</span></button>`; }).join("")}</div>
        <div class="lg" style="font-size:11px;gap:10px"><span><i class="x2-57"></i>주</span><span><i class="x2-58"></i>보조</span><span><i style="background:var(--ink);width:2px"></i>최소</span></div></section>`;
    // 019.5 B안: 위는 한 줄(기 고르기 · 충원 반영), 아래는 3열(숫자·포지션 | 피라미드 | 리더십)
    $("#fcBody").innerHTML = `${fcNoCohort(M)}
      <section class="panel fc-ctl x2-11">
        <span class="fc-ctl-t x-h" id="fcAt">${T}기 · ${k ? k + "년 뒤" : "지금"} <span class="small muted x-b">${termStartLabel(M.TN, k, true)}월 시작</span></span>
        <div class="fc-years" role="group" aria-label="볼 기">${yrs.map((i) => `<button type="button" data-k="${i}" aria-pressed="${i === k}"><b>${M.T0 + i}기</b><span>${i ? i + "년 뒤" : "지금"}</span></button>`).join("")}</div>
        <div class="seg" id="fcPlan" role="group" aria-label="충원 반영"><span class="small muted x2-20">충원 반영</span>
          ${[["none", "안 함"], ["min", "최소 운영"], ["keep", "규모 유지"]].map(([v, l]) => `<button type="button" data-plan="${v}" aria-pressed="${FC.plan === v}">${l}</button>`).join("")}</div>
      </section>
      <div class="fc-3col">
        <aside class="fc-col-l">
          <section class="panel" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">
            <div class="fc-stat"><span>섬기는 인원</span><b>${total}명</b><small style="color:${d < 0 ? "var(--bad)" : "var(--muted)"}">${k ? (d === 0 ? "지금과 같음" : d > 0 ? `지금보다 +${d}` : `지금보다 ${d}`) : `${M.T0}기 기준`}</small></div>
            <div class="fc-stat"><span>자리 비움</span><b>${away}명</b><small>${esc([...exitAwayWords(), "이탈 가정"].join("·"))}</small></div>
            ${k && Y.add ? `<div class="fc-stat x2-46"><span>${T}기 충원</span><b>${Y.add}명</b><small>${fcPos().filter((c) => Y.need[c]).map((c) => `${POS_SHORT[c]} ${Y.need[c]}`).join(" · ")}${Y.add > Y.minT ? ` · 추가 ${Y.add - Y.minT}` : ""}</small></div>` : ""}
          </section>
          ${posPanel}
        </aside>
        <section class="panel fc-col-p" style="gap:6px;overflow-x:auto">
          <div class="fc-row head"><span style="text-align:right;color:#1F4E7A">남 ${mN}</span><span style="text-align:center">공동체 기수</span><span style="color:#7E2556">여 ${fN}</span></div>
          ${grads.length ? `<div class="fc-grad">졸업 · ${Math.min(...grads.map((p) => p.cohort))}${last - 1 > Math.min(...grads.map((p) => p.cohort)) ? `~${last - 1}` : ""}기 ${grads.length}명</div>` : ""}
          ${rows.join("")}
          <div class="lg" style="padding-top:12px;margin-top:6px;border-top:1px solid var(--tint)">
            <span><i style="background:#D9E8F7"></i>남</span><span><i style="background:#F6DCEA"></i>여</span>
            <span><b style="color:var(--ink)">싱어</b> 주 포지션</span><span><em class="lg-sub">+메인</em> 보조 포지션</span>
            <span><em class="lg-rt">팀장</em> 직책 (이름표 · 보라 테두리)</span>
            <span><i style="background:repeating-linear-gradient(135deg,rgb(var(--c-e6e1ee)) 0 3px,rgb(var(--c-f6f3f9)) 3px 6px);border:1px solid rgb(var(--c-cfc6dd))"></i>${esc(Object.values(EXIT_INFO).filter((x) => x.away).map(exitAwayLabel).join(" · ") || "자리 비움")}</span><span><i style="background:#fff;border:1px dashed rgb(var(--c-cfc6dd))"></i>이탈 가정</span>
            <span><i style="background:#fff;border:1.5px dashed var(--violet-mid)"></i>충원 예정 (성별 미정)</span>
            ${pf ? `<span>실선 테두리 = 주 ${esc(POS_SHORT[pf])} · 점선 테두리 = 보조 ${esc(POS_SHORT[pf])}</span>` : ""}</div>
        </section>
        <aside class="fc-col-r">
          <section class="panel x2-59"><h2 class="x-14">리더십 4자리 <small>급한 순${FC.sc === "pess" ? " · 비관 · 1년 임기" : ""}</small></h2><div class="fc-leads one">${fcLeadHTML(M, k)}</div></section>
        </aside>
      </div>`;
    const setK = (v) => { FC.t = +v; drawFcPyramid(M); };
    $$(".fc-years [data-k]").forEach((b) => b.addEventListener("click", () => setK(b.dataset.k)));
    $$("#fcPlan [data-plan]").forEach((b) => b.addEventListener("click", () => { FC.plan = b.dataset.plan; drawFcPyramid(M); }));
    $$(".fc-pos [data-pf]").forEach((b) => b.addEventListener("click", () => { FC.pf = b.dataset.pf === "all" || FC.pf === b.dataset.pf ? "all" : b.dataset.pf; drawFcPyramid(M); }));
  }

  function drawFcExits(M) {
    const T0 = M.T0, H = M.H;
    const list = (sc) => S.fcExits.filter((e) => e.scenario === sc).map((e) => ({ e, p: M.ppl.find((x) => x.id === e.member_id), m: S.members.find((x) => x.id === e.member_id) }));
    const terms = Array.from({ length: H }, (_, i) => T0 + 1 + i);
    const row = ({ e, m, p }) => {
      if (!m) return "";
      const gT = m.cohort ? m.cohort - M.G + 1 : null;   // 졸업으로 빠지는 기
      const late = gT && e.out_term >= gT;
      return `<div class="fc-ex" data-ex="${e.id}">
        <div class="who"><b>${esc(m.name)}${m.is_active ? "" : ` <span class="chip chip-gray">휴면</span>`}</b><span class="small muted">${esc((p?.pos || [m.main_position]).map((c) => POS_SHORT[c] || c).join("·"))} · ${m.cohort ? m.cohort + "기" : "기수 ?"}${m.gender ? " · " + GENDER[m.gender] : ""}${gT ? ` · ${gT}기에 졸업` : ""}</span></div>
        <select class="select" data-f="reason" aria-label="사유">${Object.entries({ ...EXIT_REASON, ...(EXIT_REASON[e.reason] ? {} : { [e.reason]: e.reason }) }).map(([v, l]) => `<option value="${v}" ${e.reason === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        <select class="select" data-f="out_term" aria-label="빠지는 기">${[...new Set([...terms, e.out_term])].sort((a, b) => a - b).map((t) => `<option value="${t}" ${+e.out_term === t ? "selected" : ""}>${t}기부터 없음</option>`).join("")}</select>
        <select class="select" data-f="back_term" aria-label="돌아오는 기"><option value="">안 돌아옴</option>${[...new Set([...terms.filter((t) => t > e.out_term), ...(e.back_term ? [e.back_term] : [])])].sort((a, b) => a - b).map((t) => `<option value="${t}" ${+e.back_term === t ? "selected" : ""}>${t}기에 복귀</option>`).join("")}</select>
        <span class="row" style="gap:4px;flex-wrap:nowrap"><button type="button" class="btn btn-ghost btn-sm" data-move="${e.scenario === "opt" ? "pess" : "opt"}">${e.scenario === "opt" ? "비관으로" : "낙관으로"}</button>
          <button type="button" class="lu-x" data-del aria-label="${esc(m.name)} 가정 빼기"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></span>
        ${late ? `<span class="fc-ex-note">${gT}기에 졸업이라 이 가정은 결과에 영향이 없어요</span>` : e.note ? `<span class="fc-ex-note muted">${esc(e.note)}</span>` : ""}</div>`;
    };
    const opt = list("opt"), pess = list("pess");
    const sec = (sc, title, sub, rows, border) => `<section class="panel" style="${border}"><h2>${title} <small>${sub}</small></h2>
      ${rows.length ? `<div class="fc-ex head"><span>멤버</span><span>사유</span><span>빠지는 기</span><span>돌아오는 기</span><span></span></div>${rows.map(row).join("")}` : `<span class="small muted">아직 없어요.</span>`}
      <button type="button" class="btn btn-soft btn-sm x-ss" data-add="${sc}">+ 멤버 골라서 추가</button></section>`;
    $("#fcBody").innerHTML = `<div class="note-box"><b>비관 = 낙관 + 비관에 추가한 사람</b> · 졸업은 기수로 자동 계산하니 따로 넣지 않아도 돼요. 졸업 전에 빠질 것 같은 사람만 골라 주세요. 리더십만 볼 수 있어요.</div>
      ${sec("opt", "낙관", `거의 확실한 이탈 · ${opt.length}명`, opt, "")}
      ${sec("pess", "비관에 추가", `가능성 있는 이탈 · ${pess.length}명`, pess, "border-color:#EBC3BF")}`;
    $$(".fc-ex[data-ex] select").forEach((s) => s.addEventListener("change", async () => {
      const id = +s.closest("[data-ex]").dataset.ex, e = S.fcExits.find((x) => x.id === id);
      const patch = /** @type {any} */ ({ [s.dataset.f]: s.value === "" ? null : s.dataset.f === "reason" ? s.value : +s.value });
      if (s.dataset.f === "out_term" && e.back_term && e.back_term <= patch.out_term) patch.back_term = null;
      const { error } = await sb.from("forecast_exits").update(patch).eq("id", id);
      if (error) return toast("저장하지 못했어요", 3500);
      toast("저장했어요"); renderForecast();
    }));
    $$(".fc-ex [data-move]").forEach((b) => b.addEventListener("click", async () => {
      const id = +b.closest("[data-ex]").dataset.ex;
      const { error } = await sb.from("forecast_exits").update({ scenario: b.dataset.move }).eq("id", id);
      if (error) return toast("옮기지 못했어요", 3500);
      toast(b.dataset.move === "pess" ? "비관으로 옮겼어요" : "낙관으로 옮겼어요"); renderForecast();
    }));
    $$(".fc-ex [data-del]").forEach((b) => b.addEventListener("click", async () => {
      const id = +b.closest("[data-ex]").dataset.ex;
      const { error } = await sb.from("forecast_exits").delete().eq("id", id);
      if (error) return toast("빼지 못했어요", 3500);
      toast("가정에서 뺐어요"); renderForecast();
    }));
    $$("[data-add]").forEach((b) => b.addEventListener("click", () => openFcExit(M, b.dataset.add)));
  }

  function openFcExit(M, sc) {
    const used = new Set(S.fcExits.map((e) => e.member_id));
    const ms = S.members.filter((m) => m.is_active && !used.has(m.id) && (m.cohort == null || m.cohort >= M.T0 + 1 + M.G)).sort((a, b) => a.name.localeCompare(b.name, "ko"));
    const terms = Array.from({ length: M.H }, (_, i) => M.T0 + 1 + i);
    let reason = Object.keys(EXIT_REASON)[0];
    modal({
      step: sc === "opt" ? "낙관 · 거의 확실한 이탈" : "비관에 추가 · 가능성 있는 이탈", title: "이탈 가정 추가",
      body: `${ms.length ? "" : `<p class="notice warn x-m0">고를 수 있는 멤버가 없어요. 이미 가정에 넣었거나 ${M.T0 + 1}기 전에 졸업하는 사람은 빠져요.</p>`}
        <label class="field">멤버<select class="select" id="fxWho"><option value="">고르기</option>${ms.map((m) => `<option value="${m.id}">${esc(m.name)} · ${esc(POS_SHORT[m.main_position] || "")}${m.cohort ? " · " + m.cohort + "기" : ""}</option>`).join("")}</select></label>
        <div class="field"><span>사유</span><div class="seg" id="fxWhy">${Object.entries(EXIT_REASON).map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === reason}">${l}</button>`).join("")}</div></div>
        <div class="grid2">
          <label class="field">빠지는 기<select class="select" id="fxOut">${terms.map((t) => `<option value="${t}">${t}기부터 없음</option>`).join("")}</select></label>
          <label class="field">돌아오는 기 <span class="hint">· 군입대처럼 돌아오면</span><select class="select" id="fxBack"><option value="">안 돌아옴</option></select></label></div>
        <label class="field">메모 (선택)<input type="text" id="fxNote" maxlength="100" placeholder="예: 내년 3월 입대 예정"></label>`,
      onInput: (e) => {
        const b = e?.target?.closest?.("#fxWhy button");
        if (b && e.type === "click") { reason = b.dataset.v; $$("#fxWhy button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }
        if (!e || e.target?.id === "fxOut" || (b && e.type === "click")) {
          const out = +$("#fxOut").value, cur = $("#fxBack").value;
          const opts = terms.filter((t) => t > out);
          $("#fxBack").innerHTML = `<option value="">안 돌아옴</option>${opts.map((t) => `<option value="${t}">${t}기에 복귀</option>`).join("")}`;
          const want = cur && opts.includes(+cur) ? cur : EXIT_INFO[reason]?.back && !cur && b ? String(out + EXIT_INFO[reason].back <= terms[terms.length - 1] ? out + EXIT_INFO[reason].back : "") : cur;
          $("#fxBack").value = opts.includes(+want) ? want : "";
        }
      },
      confirmLabel: "추가",
      onConfirm: async (close) => {
        const who = $("#fxWho").value;
        if (!who) throw new Error("멤버를 골라 주세요.");
        const back = $("#fxBack").value;
        const { error } = await sb.from("forecast_exits").insert({ member_id: who, scenario: sc, reason, out_term: +$("#fxOut").value, back_term: back ? +back : null, note: $("#fxNote").value.trim() || null, created_by: S.me.id });
        if (error) throw new Error(/duplicate|unique/i.test(error.message) ? "이미 가정에 넣은 사람이에요." : "저장하지 못했어요");
        close(); toast("이탈 가정에 넣었어요"); renderForecast();
      },
    });
  }

  function drawFcSettings(cfg, after = renderForecast) {   // 4.2.7.1 설정 › 사람에서 그려요 (인원 전망 '기준 설정' 탭은 여기로)
    const posN = (c) => (window.__allPositions || []).find((p) => p.code === c)?.name || c;
    const num = (id, v, min, max, w = 76) => `<input type="number" class="input fc-num" id="${id}" value="${v}" min="${min}" max="${max}" style="width:${w}px">`;
    $("#fcBody").innerHTML = `<section class="panel"><h2>기수 · 졸업 <small>기 시작 월이 지나면 다음 기로 자동으로 넘어가요</small></h2>
        <div class="fc-set">
          <label class="field">지금 명단의 기<span class="x-row x-ac x-g6">${num("fsTerm", termNow(cfg).term, 1, 200)}기</span><span class="hint">멤버 목록이 몇 기 명단인지</span></label>
          <label class="field">기 시작 월<select class="select" id="fsMonth">${Array.from({ length: 12 }, (_, i) => i + 1).map((mo) => `<option value="${mo}" ${termNow(cfg).month === mo ? "selected" : ""}>${mo}월</option>`).join("")}</select><span class="hint" id="fsMonthTxt"></span></label>
          <label class="field">마지막 기수<span class="x-row x-ac x-g6">기 + ${num("fsGrad", cfg.grad, 0, 60)}</span><span class="hint" id="fsGradTxt"></span></label>
          <label class="field">가장 어린 기수 (지금)<span class="x-row x-ac x-g6">${num("fsYoung", cfg.young, 1, 200)}기</span><span class="hint">공동체에 새로 들어오는 기수 · 해마다 1씩 늘려 셈</span></label>
          <label class="field">충원자 기수<select class="select" id="fsAge">${[0, 1, 2, 3, 4].map((i) => `<option value="${i}" ${+cfg.recruitAge === i ? "selected" : ""}>${i ? `가장 어린 기수보다 ${i}기 위` : "가장 어린 기수"}</option>`).join("")}</select><span class="hint">어린 기수일수록 오래 섬겨서 다음 충원이 줄어요</span></label>
          <label class="field">전망 기간<select class="select" id="fsH">${[3, 5, 8].map((h) => `<option value="${h}" ${+cfg.horizon === h ? "selected" : ""}>${h}년</option>`).join("")}</select></label>
        </div></section>
      <section class="panel"><h2>포지션별 인원 기준 <small>한 사람이 한 달에 2번 이하로 섬기는 정도</small></h2>
        <div class="x-ox"><table class="fc-table set"><thead><tr><th class="l">포지션</th><th>${WK.name} 자리</th><th>최소</th><th>여유</th></tr></thead>
          <tbody>${fcPos().map((c) => `<tr><td class="l"><b>${esc(posN(c))}</b></td><td>${(() => { const p = (window.__allPositions || []).find((x) => x.code === c); return p ? (p.max_count > baseOf(p) ? `${baseOf(p)} <span class="small muted">(최대 ${p.max_count})</span>` : baseOf(p)) : "–"; })()}</td>
            <td>${num("fsMin_" + c, cfg.min[c], 0, 30, 70)}</td><td>${num("fsRoom_" + c, cfg.room[c], 0, 30, 70)}</td></tr>`).join("")}</tbody></table></div>
        <span class="small muted">최소보다 적으면 그 기에 뽑을 인원으로 잡혀요. 최소는 되지만 여유보다 적으면 표에 연하게 표시돼요.</span></section>
      <section class="panel"><h2>직책 후보 조건 <small>그 직책이 비는 기에 지정 후보가 없고, 조건을 채운 사람도 1명 이하면 경고</small></h2>
        <div class="fc-cand">${TITLE_ORDER.map((t) => `<div><b>${TITLES[t]}</b>
          <select class="select" id="fsPart_${t}" aria-label="${TITLES[t]} 후보 포지션">${Object.entries(CAND_PART).map(([v, l]) => `<option value="${v}" ${cfg.cand[t].part === v ? "selected" : ""}>${l}</option>`).join("")}</select>
          <select class="select" id="fsYears_${t}" aria-label="${TITLES[t]} 섬긴 기간">${[1, 2, 3, 4].map((y) => `<option value="${y}" ${+cfg.cand[t].years === y ? "selected" : ""}>${y}년째 이상</option>`).join("")}</select></div>`).join("")}</div>
        <span class="small muted">함께한 날(멤버 정보)로 햇수를 세요. 다음 기에도 남아 있는 사람만 후보로 봐요. 직책별 예상 종료와 승계 후보는 충원 계획 탭 아래에서 정해요.</span></section>
      <div class="row x-je"><button type="button" class="btn btn-ghost" id="fsReset">기본값으로</button><button type="button" class="btn btn-primary" id="fsSave">저장</button></div>`;
    const gradTxt = () => { const t = +$("#fsTerm").value || 0, g = +$("#fsGrad").value || 0; $("#fsGradTxt").textContent = `${t}기에는 ${t + g}기까지, ${t + 1}기에는 ${t + 1 + g}기까지 남아요`; };
    ["#fsTerm", "#fsGrad"].forEach((s) => $(s).addEventListener("input", gradTxt)); gradTxt();
    // 019: 기 시작 월 — 지금 기가 시작된 해는 그대로 두고 달만 바꿈. 해마다 이 달에 다음 기로 넘어가요
    const TN = termNow(cfg);
    const startOf = () => { const mo = +$("#fsMonth").value; return `${TN.startY}-${String(mo).padStart(2, "0")}`; };
    const monthTxt = () => { const mo = +$("#fsMonth").value, t = +$("#fsTerm").value || 0; $("#fsMonthTxt").textContent = `${t}기 ${TN.startY}.${mo}월 시작 · ${TN.startY + 1}.${mo}월에 ${t + 1}기로 넘어가요`; };
    ["#fsMonth", "#fsTerm"].forEach((s) => $(s).addEventListener("input", monthTxt)); $("#fsMonth").addEventListener("change", monthTxt); monthTxt();
    const save = async (val) => {
      const { error } = await sb.from("team_settings").update({ forecast: val }).eq("id", 1);
      if (error) return toast("저장하지 못했어요", 3500);
      S.settings = await loadSettings(true); toast(val ? "기준을 저장했어요" : "기본값으로 되돌렸어요"); after();
    };
    $("#fsReset").onclick = () => save(null);
    $("#fsSave").onclick = () => {
      const n = (id, lo, hi) => { const v = +$(id).value; if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(); return v; };
      try {
        const val = { term: n("#fsTerm", 1, 200), termMonth: +$("#fsMonth").value, termStart: startOf(), grad: n("#fsGrad", 0, 60), young: n("#fsYoung", 1, 200), recruitAge: +$("#fsAge").value, horizon: +$("#fsH").value,
          min: Object.fromEntries(fcPos().map((c) => [c, n("#fsMin_" + c, 0, 30)])), room: Object.fromEntries(fcPos().map((c) => [c, n("#fsRoom_" + c, 0, 30)])),
          cand: Object.fromEntries(TITLE_ORDER.map((t) => [t, { part: $("#fsPart_" + t).value, years: +$("#fsYears_" + t).value }])) };
        if (fcPos().some((c) => val.room[c] < val.min[c])) return toast("여유는 최소보다 크거나 같아야 해요", 3500);
        if (val.young < val.term + val.grad) return toast("가장 어린 기수가 마지막 기수보다 작아요. 숫자를 확인해 주세요", 4000);
        save(val);
      } catch { toast("숫자를 확인해 주세요", 3000); }
    };
  }
  // 사람
  AD.setCat({ key: "people", name: "사람", at: 50, product: "people" });
  AD.card("fcCard", { cat: "people", at: 10, name: "기수 · 졸업 · 인원 기준 · 직책 후보 조건", html: () => `<div class="x-col x-g16" id="fcBody"></div>`, bind: (c) => drawFcSettings(fcCfg(), c.after) });
  swOf("people", 20, "people.gift", SW_TEXT["people.gift"], peopleImpact, { adv: true });
  swOf("people", 30, "people.nurture", SW_TEXT["people.nurture"], peopleImpact, { adv: true });
  AD.on("settings", applyLists);   // 설정을 다시 읽으면 이탈 사유 표를 새로
  // ---- 사람: 모집 · 수습 · 생일
  AD.dash({ product: "people", at: 60, todo: (d, item) => {
    const pend = S.apps.filter((a) => cardTodo(a).pending).length;
    return { todos: pend ? [item("", `모집·수습 안내 ${pend}건`, "", "#pipeline")] : [] };
  } });
  AD.dash({ product: "people",
    team: (d) => {   // 4.2.2 생일은 사람 제품
      const today = d.today;
      const bs = S.members.filter((m) => m.is_active && m.birth_date).map((m) => ({ m, ...nextBirthday(m.birth_date, today) })).filter((x) => x.days <= 14).sort((a, b) => a.days - b.days);
      return bs.length ? `<div class="bdays"><b class="small">다가오는 생일 · 2주</b>${bs.map((x) => `<a href="#member/${x.m.id}"><span class="chip chip-bday">${x.days ? "D-" + x.days : "오늘"}</span><b>${esc(x.m.name)}</b><span class="small muted">${md(x.date)} (${["주일", "월", "화", "수", "목", "금", "토"][dowOf(x.date)]})</span>
              ${giftOn() ? `<span class="small ${x.m.gift_join ? "" : "muted"}" style="margin-left:auto">${x.m.gift_join === true ? "선물 대상" : x.m.gift_join === false ? "정산 미참여" : "정산 미정"}</span>` : ""}</a>`).join("")}</div>` : "";
    },
    trainee: (d, m) => {
      const a = S.apps.find((x) => x.user_id === m.id);
      return a ? `<a class="small" href="#app/${a.id}" style="font-weight:600;text-decoration:none">${traineeLabel(m)}</a>` : "";
    } });


  // ================================================================ 4.3.1 바탕에 등록 (표 읽기)
  // 사람: 지원 · 안내 기록 · 면접 · 수습
  AD.table("apps", () => sb.from("applications").select("*").order("created_at", { ascending: false }), { product: "people", critical: true });
  AD.table("logs", () => sb.from("message_log").select("*").order("sent_at"), { product: "people", critical: true });
  AD.table("evals", () => sb.from("interview_evaluations").select("*"), { product: "people", critical: true });
  AD.table("items", () => sb.from("eval_items").select("*").order("sort_order"), { product: "people", critical: true });
  AD.table("postpones", () => sb.from("trainee_postpones").select("*").order("from_week"), { product: "people", critical: true });
  AD.table("postings", () => sb.from("postings").select("*").order("sort_order"), { product: "people", hint: "migration_052를 실행했는지 확인해 주세요." });   // 4.3.3.1 공고
  AD.table("pstages", () => sb.from("posting_stages").select("*").order("sort_order"), { product: "people", hint: "migration_052를 실행했는지 확인해 주세요." });
  AD.table("sitems", () => sb.from("stage_eval_items").select("*").order("sort_order"), { product: "people", hint: "migration_053을 실행했는지 확인해 주세요." });   // 4.3.3.2 단계 평가표
  AD.table("pquestions", () => sb.from("posting_questions").select("*").order("sort_order"), { product: "people", hint: "migration_052를 실행했는지 확인해 주세요." });
  AD.keep("FC", FC, ["tab", "sc", "plan", "t", "pf"]);
  AD.keep("PB", PB, ["posting", "tab"]);
  AD.traineeWeeksOf = (a) => planOf(a).weeks;   // 4.3.3.3 admin.js tstate · traineeLabel이 써요
  // 사람: 새 지원서가 들어오면 바로 알려요
  AD.on("start", () => {
    if (!PRODUCTS.on("people")) return;
    sb.channel("new-applications")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "applications" }, async (payload) => {
        S.newIds.add(payload.new.id);
        toast(`새 지원서: ${payload.new.name}님`, 4000);
        await loadAll();
        if (["", "#pipeline", "#dashboard"].includes(location.hash)) route(); else updateTodoCount();
      })
      .subscribe();
  });
  // 4.3.4 멤버 화면 (AD.memberExt) — 수습 칩 · 지원·수습 기록 단추 = 사람, 양육 등급 = people.nurture, 생일선물 정산 = people.gift
  AD.memberExt({ product: "people",
    listChip: { at: 30, html: (m) => m.status === "trainee" && `<span class="chip chip-mid">${traineeLabel(m)}</span>` },
    chip: { at: 30, html: (m) => (m.status === "trainee" ? `<span class="chip chip-mid">${traineeLabel(m)}</span>` : "") },
    act: { at: 60, html: (m) => (m.application_id ? `<a class="btn btn-ghost btn-sm" href="#app/${m.application_id}">지원·수습 기록</a>` : "") },
  });
  AD.memberExt({ product: "people.nurture",
    listLoad: () => loadNurture().catch(() => null),
    listChip: { at: 50, html: (m) => ngChip(ngOf(m.id)) },
    listNote: () => (S.nurture?.map.size ? " '양육 A~E'는 연동한 양육 플랫폼의 출석 등급이에요(리더십만 보여요)." : ""),
    listFoot: (f) => (f === "all" || f === "active" || f === "trainee" ? nurtureBox() : ""),
    listBind: (ctx, redraw) => bindNurture(redraw),
    load: () => loadNurture().catch(() => null),
    kpi: (m) => {
      if (!S.nurture?.on) return "";
      const g = ngOf(m.id);
      return `<div class="kpi ng-kpi"><span>양육 출석 등급</span>${g ? `<b class="ng-g ng-${g.grade}">${g.grade}</b><small>${g.prev_grade && g.prev_grade !== g.grade ? `${md(kstDay(g.changed_at))}에 ${g.prev_grade} → ${g.grade}` : `${md(kstDay(g.synced_at))} 가져옴`}</small>` : `<b class="muted">–</b><small>${S.nurture.sync ? "양육 명단에서 못 찾았어요" : "아직 가져오지 않았어요"}</small>`}</div>`;
    },
  });
  AD.memberExt({ product: "people.gift",   // 4.2.14 끄면 칸을 숨기고 값은 그대로 (정보 수정 저장 때도 원래 값)
    info: [{ at: 65, html: (m) => `<div><dt>생일선물 정산</dt><dd>${m.gift_join === true ? "참여" : m.gift_join === false ? "미참여" : `<span class="muted">미정</span>`}</dd></div>` }],
    edit: { slot: "top",
      html: (m) => `<div class="field"><span class="lrow">생일선물 정산 <span class="hint">· 참여한 사람만 생일 선물을 받아요. 바꿀 땐 본인이 리더십에게 말해요</span></span>
          <div class="seg" id="eGift"><button type="button" data-v="true" aria-pressed="${m.gift_join === true}">참여</button><button type="button" data-v="false" aria-pressed="${m.gift_join === false}">미참여</button></div></div>`,
      input: (e) => { const fb = e.target?.closest?.("#eGift button"); if (fb && e.type === "click") $$("#eGift button").forEach((x) => x.setAttribute("aria-pressed", String(x === fb && x.getAttribute("aria-pressed") !== "true"))); },
      after: (m, a) => { const gv = $("#eGift [aria-pressed=true]")?.dataset.v; a.gift_join = gv === undefined ? null : gv === "true"; },
    },
    add: { at: 20, html: (st, segBtns) => `          <div class="field"><span>생일선물 정산</span>${segBtns("aGift", [["true", "참여"], ["false", "미참여"]], st.gift ?? null)}</div>
`,
      click: (box, vv, st) => { if (box === "aGift") st.gift = vv === null ? null : vv === "true"; }, val: (st) => ({ gift_join: st.gift ?? null }) },
    bulk: { at: 85, head: "생일선물 정산(참여/미참여)", ex: ["참여", "미참여"], w: 18, key: "gift", col: ["생일선물", "정산"],
      guide: { at: 65, row: ["생일선물 정산", "참여 / 미참여 (참여합니다 · 참여하지 않습니다도 돼요). 비우면 미정"] },
      parse: (gf) => (!gf ? null : /^(참여|참여합니다|o|y|예)$/i.test(gf) ? true : /^(미참여|불참|참여하지않습니다|참여안함|x|n|아니오)$/i.test(gf) ? false : "?"),
      errAt: 100, err: "생일선물 정산은 참여/미참여", field: "gift_join", th: "정산", td: (row) => (row.gift_join === true ? "참여" : row.gift_join === false ? "미참여" : "–") },
  });
  // 사람
  AD.menu("people", "pipeline", "모집·수습", { at: 20, todo: () => S.apps.filter((a) => cardTodo(a).pending).length,
    sub: () => { const n = S.apps.filter((a) => cardTodo(a).pending).length; return n ? `안내 ${n}건` : "지원 · 면접 · 수습"; } });
  AD.menu("people", "forecast", "인원 전망", { at: 30, sub: () => "충원 계획 · 인구 구조" });
  AD.page("pipeline", renderPipeline);
  AD.page("app", renderDetail, { nav: "pipeline", id: true });
  AD.page("postings", renderPostings, { nav: "pipeline" });
  AD.page("posting", renderPosting, { nav: "pipeline", id: true });
  AD.page("forecast", renderForecast);

  // 4.6.2 업무 도우미 (글은 help/tasks.json)
  AD.task({ id: "task.recruit", product: "people" });
})();
