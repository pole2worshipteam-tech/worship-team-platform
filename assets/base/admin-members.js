// =====================================================================
//  바탕 · 멤버 화면 (4.3.4 admin.js에서 뗌) — 멤버 목록 · 상세 · 정보 수정 · 개별 · 엑셀 등록 · 휴면 · 삭제 · 탈퇴 + 보내기 창(openSend)
//  admin-notify 다음, admin.js · 제품 파일보다 먼저 불러와요
//  제품 것(섬김 통계 · 출석 · 숙련도 · 객원 = 팀 운영, 수습 · 양육 등급 · 생일선물 정산 · 지원 기록 = 사람)은 제품이 AD.memberExt로 붙여요
// =====================================================================
(function () {
  const AD = /** @type {ADBox} */ (window.AD = window.AD || /** @type {any} */ ({}));
  const { api, conflictBox, firstLogin, isObs, isOwner, leaderChip, loadAll, lockedFor, memberName, memberPanels, modal, modalGone, nav, OBS, ownerOf, removeReasons, route, S, saveRpc, TITLE_ORDER, TITLES, warnHours } = AD;

  async function recentSends(ctx) {
    if (!ctx) return [];
    const { data } = await sb.from("notifications").select("id, created_at, created_by, recipients, pushed, notification_inbox(member_id)")
      .eq("ctx_key", ctx).order("created_at", { ascending: false }).limit(5);
    return data || [];
  }
  const sentLine = (n) => `${fmtDateTime(n.created_at)} · ${esc(n.created_by ? memberName(n.created_by) : "자동")} · 푸시 ${n.pushed}명 / 알림함 ${n.recipients}명`;
  async function openSend(o) {
    const groups = o.groups.filter((g) => g.people.length);
    if (!groups.length) return toast("보낼 사람이 없어요");
    const sel = new Set(groups.map((g) => g.id));
    const [{ data: subs }, recent] = await Promise.all([sb.from("push_subscriptions").select("member_id"), recentSends(o.ctx)]);
    const canPush = new Set((subs || []).map((s) => s.member_id));
    const H = warnHours(), since = Date.now() - H * 3600e3;
    const touched = (o.edited = { title: false, body: false, text: false });
    const people = () => { const seen = new Map(); groups.filter((g) => sel.has(g.id)).forEach((g) => g.people.forEach((m) => seen.set(m.id, m))); return [...seen.values()]; };
    const split = () => { const ps = people(); return { ps, yes: ps.filter((m) => canPush.has(m.id)), no: ps.filter((m) => !canPush.has(m.id)) }; };
    const kakaoNames = () => { const { ps, yes, no } = split(); return yes.length && no.length ? no : ps; };
    const first = o.push([...sel]);
    modal({ title: o.title, wide: true, cancelLabel: "닫기", confirmLabel: "푸시 보내기",
      body: `${groups.length > 1 ? `<div class="row" id="sGroups">${groups.map((g) => `<label class="pillchk"><input type="checkbox" data-g="${g.id}" checked> ${esc(g.label)} ${g.people.length}명</label>`).join("")}</div>` : ""}
        <div class="sendwho" id="sWho"></div>
        <div id="sWarn"></div>
        <section class="sendbox"><div class="sendhd"><b>푸시 알림</b><span class="small muted" id="sPushN"></span></div>
          <label class="field">제목<input type="text" id="sT" maxlength="80" value="${esc(first.title)}"></label>
          <label class="field">내용<textarea id="sB" maxlength="500" style="min-height:64px">${esc(first.body)}</textarea></label>
          <div class="phone-pv"><img src="assets/icon-192.png" alt=""><span><small>${esc(BRAND.name)} · 지금</small><b id="sPT"></b><span class="pb" id="sPB"></span></span></div>
          <span class="small muted">알림을 누르면 팀원 화면의 해당 페이지가 열려요. 알림을 꺼 둔 사람도 앱 안 알림함에는 남아요.</span></section>
        <section class="sendbox"><div class="sendhd"><b>카톡 문구</b><button type="button" class="btn btn-soft btn-sm" id="sCopy">문구 복사</button></div>
          <span class="small muted" id="sCopyHint"></span>
          <textarea class="input" id="sText" style="min-height:130px">${esc(o.text([...sel], kakaoNames()))}</textarea></section>
        ${recent.length ? `<details class="sendlog"${recent.some((n) => Date.parse(n.created_at) > since) ? " open" : ""}><summary>보낸 기록 ${recent.length}건</summary>
          <ul>${recent.map((n) => `<li>${sentLine(n)}</li>`).join("")}</ul></details>` : ""}`,
      onInput: (e) => {
        if (e?.target?.dataset?.g) {
          e.target.checked ? sel.add(e.target.dataset.g) : sel.delete(e.target.dataset.g);
          const nx = o.push([...sel]);
          if (!touched.title) $("#sT").value = nx.title;
          if (!touched.body) $("#sB").value = nx.body;
        }
        if (e?.type === "input" && ["sT", "sB", "sText"].includes(e.target.id)) touched[{ sT: "title", sB: "body", sText: "text" }[e.target.id]] = true;
        const { ps, yes, no } = split();
        if (!touched.text) $("#sText").value = o.text([...sel], kakaoNames());
        $("#sWho").innerHTML = `<b>대상 ${ps.length}명</b><span>푸시 받을 수 있는 ${yes.length}명 · 못 받는 ${no.length}명</span>
          <div class="ppl">${ps.map((m) => `<span class="${canPush.has(m.id) ? "on" : ""}" title="${canPush.has(m.id) ? "알림 켠 기기 있음" : "알림 켠 기기 없음"}">${esc(m.name)}</span>`).join("")}</div>`;
        const again = recent.filter((n) => Date.parse(n.created_at) > since)
          .map((n) => ({ n, hit: ps.filter((m) => (n.notification_inbox || []).some((x) => x.member_id === m.id)) })).filter((x) => x.hit.length);
        $("#sWarn").innerHTML = H && again.length ? `<div class="notice warn x-m0">${again.map(({ n, hit }) =>
          `${fmtDateTime(n.created_at)}에 ${esc(n.created_by ? memberName(n.created_by) : "자동")}님이 이미 보냈어요. 지금 대상 중 ${hit.length}명(${hit.slice(0, 4).map((m) => esc(m.name)).join(", ")}${hit.length > 4 ? " 외" : ""})이 ${H}시간 안에 받았어요.`).join("<br>")}</div>` : "";
        $("#sPushN").textContent = yes.length ? `${yes.length}명 휴대폰으로 · ${ps.length}명 알림함에` : `알림 켠 사람이 없어서 알림함에만 남아요`;
        $("#sCopyHint").textContent = yes.length && no.length ? `푸시를 못 받는 ${no.length}명(${no.slice(0, 5).map((m) => m.name).join(", ")}${no.length > 5 ? " 외" : ""})에게 카톡으로 보낼 때 써요.` : yes.length ? "모두 푸시를 받을 수 있어요. 단체방에 함께 올릴 때 써요." : "아직 아무도 알림을 켜지 않았어요. 카톡으로 보내 주세요.";
        $("#sPT").textContent = $("#sT").value || " "; $("#sPB").textContent = $("#sB").value;
        const ok = $("#mOk"); if (ok) { ok.textContent = `${again.length && H ? "그래도 " : ""}푸시 보내기 · ${ps.length}명`; ok.disabled = !ps.length; ok.classList.toggle("btn-bad", !!(again.length && H)); }
      },
      onConfirm: async (close) => {
        const { ps } = split();
        if (!$("#sT").value.trim()) throw new Error("알림 제목을 적어 주세요");
        const r = await api("/api/notify", { kind: "message", title: $("#sT").value, body: $("#sB").value, member_ids: ps.map((m) => m.id), url: (typeof o.url === "function" ? o.url([...sel]) : o.url) || "/me.html#respond", ctx_key: o.ctx, label: o.label });
        close();
        toast(r.noPushReady ? `알림함 ${r.recipients}명에게 남겼어요 (푸시 키 설정 필요)` : `보냈어요 · 푸시 ${r.pushed}명 / 알림함 ${r.recipients}명`, 4000);
        o.after?.();
      } });
    $("#sCopy").onclick = async () => toast((await copyText($("#sText").value)) ? "카톡 문구를 복사했어요" : "복사하지 못했어요. 문구를 길게 눌러 복사해 주세요");
  }
  const dlText = (d) => d ? fmtDate(d, { month: "long", day: "numeric", weekday: "short" }) + "까지" : "";
  const namesNim = (list) => list.map((m) => m.name + "님").join(", ");

  const msgBox = (text) => `<div class="msg" id="mMsg">${esc(text)}</div>
    <p class="small muted x-m0">남은 [대괄호] 부분을 채워서 보내 주세요. 보낸 기록이 남아요.</p>`;
  const partOf = (code) => ({ leader: "leader", vocal: "vocal", band: "band" }[(window.__allPositions || []).find((p) => p.code === code)?.kind] || "band");
  const PART_LABEL = { leader: "인도자", vocal: "싱어", band: "밴드" };
  const extrasOf = (mid) => S.extras.filter((e) => e.member_id === mid).map((e) => e.position_code);
  const posText = (m) => [m.main_position, ...extrasOf(m.id)].map(positionName).join(" + ");
  const sinceOf = (m) => m.served_since || m.joined_at;
  const durText = (iso) => {
    const [y1, m1] = iso.split("-").map(Number), [y2, m2] = todayISO().split("-").map(Number);
    const months = (y2 - y1) * 12 + (m2 - m1);
    return months < 1 ? "이번 달" : months < 12 ? `${months}개월` : `${Math.floor(months / 12)}년${months % 12 ? ` ${months % 12}개월` : ""}`;
  };
  // ---------------------------------------------------------------- 4.3.4 제품이 멤버 화면에 붙이는 것
  //  AD.memberExt({ product, … }) — 켜진 제품 것만 써요. 같은 자리 안에서는 at 순서 (바탕 것도 at이 있어요)
  //   목록   filter: { key, at, label: () => 글, render: (head) => 화면 }   ← '첫 로그인 전' 다음 · '탈퇴 기록' 앞
  //          listLoad(ctx) · listChip: { at, html: (m, ctx) } · cols: { head: (ctx) => 칸들, cell: (m, ctx) => 칸들 }
  //          listWords(ctx) '정보 수정' 뒤에 붙는 말 · listNote(ctx) 설명 뒤 문장 · listFoot(f, ctx) · listBind(ctx, redraw)
  //   상세   load(m, ctx) · chip: { at, html } (이름 옆) · chip2(m, ctx) (이름 옆 둘째 줄) · info: [{ at, html: (m, ctx) }] (기본 정보 칸)
  //          kpi(m, ctx) (숫자 칸) · body(m, ctx) (숫자 칸과 리더십 메모 사이) · act: { at, html: (m) } (오른쪽 단추)
  //   수정   edit: { slot: "top" | "pos", html(m, st), base(m, b), input(e, st), pos(st), after(m, a, st), conflict(c, b) }
  //   등록   add: { at, html(st), click(box, v, st), val(v, st) } · 엑셀 bulk: { at, head, ex: [두 예시], w, key, col: [칸 이름…], guide: { at, row },
  //                 parse(raw) → 값 | "?", errAt, err, field, th, td(row) }
  const memberExts = [];
  const memberExt = (o) => { memberExts.push(o); };
  const mx = () => memberExts.filter((x) => PRODUCTS.on(x.product));
  const byAt = (a, b) => (a.at ?? 50) - (b.at ?? 50);
  // 바탕 칩 + 제품 칩을 at 순서로
  const chipsOf = (base, key, m, ctx) => base.concat(mx().filter((x) => x[key]).map((x) => ({ at: x[key].at, html: () => x[key].html(m, ctx) }))).sort(byAt).map((x) => x.html()).filter(Boolean).join("");

  async function renderMembers() {
    const f = S.memberFilter;
    const today = todayISO();
    const cnt = (fn) => S.members.filter(fn).length;
    const X = mx();
    const filters = X.filter((x) => x.filter).map((x) => x.filter).sort(byAt);
    const head = `<div class="page-head"><h1 class="page-title">멤버</h1>
        <div class="seg" id="mFilter">
          <button type="button" data-f="all" aria-pressed="${f === "all"}">활동 ${cnt((m) => m.is_active)}</button>
          <button type="button" data-f="active" aria-pressed="${f === "active"}">정식 ${cnt((m) => m.is_active && m.status === "active")}</button>
          <button type="button" data-f="trainee" aria-pressed="${f === "trainee"}">수습 ${cnt((m) => m.is_active && m.status === "trainee")}</button>
          ${cnt((m) => m.is_active && isObs(m)) || f === "obs" ? `<button type="button" data-f="obs" aria-pressed="${f === "obs"}">예배MC·교역자 ${cnt((m) => m.is_active && isObs(m))}</button>` : ""}
          <button type="button" data-f="off" aria-pressed="${f === "off"}">휴면·종료 ${cnt((m) => !m.is_active)}</button>
          ${cnt(firstLogin) || f === "first" ? `<button type="button" data-f="first" aria-pressed="${f === "first"}">첫 로그인 전 ${cnt(firstLogin)}</button>` : ""}
          ${filters.map((x) => `<button type="button" data-f="${x.key}" aria-pressed="${f === x.key}">${x.label()}</button>
          `).join("")}<button type="button" data-f="alumni" aria-pressed="${f === "alumni"}">탈퇴 기록 ${(S.alumni || []).length}</button></div></div>`;
    const fx = filters.find((x) => x.key === f);
    if (fx) return void fx.render(head);
    if (f === "alumni") {
      $("#content").innerHTML = `${head}<p class="lead">탈퇴할 때 재가입 확인용으로 이름·포지션·활동 기간·사유만 남겨요. 연락처 등 나머지 정보는 지워졌어요.</p>
        <div class="loglist">${(S.alumni || []).map((x) => `<div style="grid-template-columns:140px 120px minmax(0,1fr)">
          <b>${esc(x.name)}</b><span class="muted">${esc(positionName(x.main_position))}</span>
          <span class="muted">${x.joined_at ? fmtDate(x.joined_at, { year: "numeric", month: "numeric", day: "numeric" }) + " ~ " : ""}${fmtDate(x.left_at, { year: "numeric", month: "numeric", day: "numeric" })}${x.reason ? " · " + esc(x.reason) : ""}</span></div>`).join("")
          || `<div><span class="muted">아직 탈퇴 기록이 없어요</span></div>`}</div>`;
      return bindMemberHead();
    }
    const ctx = { today, f };
    await Promise.all(X.filter((x) => x.listLoad).map((x) => x.listLoad(ctx)));
    const cols = X.filter((x) => x.cols);
    const q = (S.memberQuery || "").trim();
    const list = S.members.filter((m) => f === "all" ? m.is_active : f === "trainee" ? m.is_active && m.status === "trainee"
      : f === "active" ? m.is_active && m.status === "active" : f === "obs" ? m.is_active && isObs(m) : f === "first" ? firstLogin(m) : !m.is_active).filter((m) => !q || KO.match(m.name, q));
    const rowHTML = (m) => {
      const badges = chipsOf([{ at: 10, html: () => leaderChip(m) }, { at: 20, html: () => firstLogin(m) && `<span class="chip chip-first">첫 로그인 전</span>` },
        { at: 40, html: () => !m.is_active && `<span class="chip chip-gray">휴면</span>` }], "listChip", m, ctx);
      const pick = S.memberSelect;
      const tag = pick ? `label class="mrow pickrow ${S.picked.has(m.id) ? "on" : ""}"` : `a class="mrow" href="#member/${m.id}"`;
      const box = pick ? `<input type="checkbox" data-pick="${m.id}" ${S.picked.has(m.id) ? "checked" : ""} ${m.id === S.me.id ? `disabled title="본인 계정은 고를 수 없어요"` : m.is_owner ? `disabled title="최상위 리더십 계정은 고를 수 없어요"` : ""} aria-label="${esc(m.name)} 고르기">` : "";
      return `<${tag}><span class="nm">${box}${esc(m.name)} ${badges}</span><span class="sub">${m.cohort ? `<b class="coh">${m.cohort}기</b> · ` : ""}${isObs(m) ? "배치는 어느 자리든" : esc(posText(m))}</span>
        ${cols.map((x) => x.cols.cell(m, ctx)).join("")}<span class="arrow">${pick ? "" : "›"}</span></${pick ? "label" : "a"}>`;
    };
    const byName = (a, b) => a.name.localeCompare(b.name, "ko");
    let body;
    if (S.memberGroup === "name") body = list.slice().sort(byName).map(rowHTML).join("");
    else if (S.memberGroup === "cohort") body = [...new Set(list.map((m) => m.cohort ?? null))].sort((a, b) => (a ?? 999) - (b ?? 999)).map((c) => {
      const g = list.filter((m) => (m.cohort ?? null) === c).sort(byName);
      return `<div class="group-label">${c ? c + "기" : "기수 미입력"} · ${g.length}명</div>${g.map(rowHTML).join("")}`;
    }).join("");
    else body = ["leader", "vocal", "band"].map((part) => {
      const g = list.filter((m) => !isObs(m) && partOf(m.main_position) === part).sort((a, b) => (m2o(a) - m2o(b)) || byName(a, b));
      return g.length ? `<div class="group-label">${PART_LABEL[part]} · ${g.length}명</div>${g.map(rowHTML).join("")}` : "";
    }).join("") + (() => {
      const g = list.filter(isObs).sort((a, b) => a.status.localeCompare(b.status) || byName(a, b));
      return g.length ? `<div class="group-label">예배MC · 교역자 · ${g.length}명</div>${g.map(rowHTML).join("")}` : "";
    })();
    function m2o(m) { return posOrder()[m.main_position] ?? 99; }
    const words = X.map((x) => x.listWords?.(ctx) || "").join("");

    $("#content").innerHTML = `${head}
      <div class="mtools">
        <div class="row"><input class="search" id="mSearch" type="search" placeholder="이름 검색" value="${esc(q)}" aria-label="이름 검색">
          <button type="button" class="btn btn-ghost btn-sm" id="mPickMode" aria-pressed="${!!S.memberSelect}">${S.memberSelect ? "고르기 끝" : "여러 명 고르기"}</button>
          <button type="button" class="btn btn-soft btn-sm" id="mAddOne">+ 개별 등록</button>
          <button type="button" class="btn btn-ghost btn-sm" id="mBulkAdd">엑셀로 일괄 등록</button></div>
        <div class="seg" id="mGroup"><span class="small muted x2-20">묶어 보기</span>
          <button type="button" data-g="part" aria-pressed="${!["name", "cohort"].includes(S.memberGroup)}">파트별</button><button type="button" data-g="cohort" aria-pressed="${S.memberGroup === "cohort"}">기수별</button><button type="button" data-g="name" aria-pressed="${S.memberGroup === "name"}">이름순</button></div>
      </div>
      <div class="mtable${cols.length ? "" : " plain"}">
        <div class="mrow head"><span>이름</span><span>포지션</span>${cols.map((x) => x.cols.head(ctx)).join("")}<span></span></div>
        ${body || `<div class="empty x2-34">해당하는 멤버가 없어요.</div>`}
      </div>
      ${f === "first" ? `<section class="card bordered" style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:14px 18px">
          <span style="flex:1 1 320px;display:flex;flex-direction:column;gap:2px"><b>아직 임시 비밀번호를 쓰고 있어요</b>
            <span class="small muted">첫 로그인 때 비밀번호를 바꾸면 이 목록에서 빠져요. 로그인 전이라 푸시는 못 받으니 카톡으로 챙겨 주세요.</span></span>
          <button type="button" class="btn btn-soft btn-sm" id="firstCopy" ${list.length ? "" : "disabled"}>카톡 안내 문구 복사 · ${list.length}명</button></section>` : ""}
      <p class="small muted x-m0">${words ? `줄을 누르면 상세 화면에서 정보 수정${words}을 볼 수 있어요.` : "줄을 누르면 상세 화면에서 정보를 보고 고칠 수 있어요."}${X.map((x) => x.listNote?.(ctx) || "").join("")}</p>
      ${X.map((x) => x.listFoot?.(f, ctx) || "").join("")}
      ${S.memberSelect ? `<div class="selbar" id="selBar"></div>` : ""}`;
    bindMemberHead();
    bindMemberBulk(list);
    X.forEach((x) => x.listBind?.(ctx, () => renderMembers()));
    $("#firstCopy")?.addEventListener("click", async () => {
      const text = `[찬양팀] ${namesNim(list)}\n아직 찬양팀 플랫폼에 처음 로그인을 안 하셨어요. 임시 비밀번호로 로그인해서 비밀번호를 바꿔 주세요. 바꾸기 전에는 다른 사람도 같은 비밀번호로 들어갈 수 있어요.\n\n${location.origin}/login.html\n비밀번호를 잊었으면 리더에게 말해 주세요.`;
      toast((await copyText(text)) ? `${list.length}명에게 보낼 문구를 복사했어요` : "복사하지 못했어요");
    });
    $("#mGroup").onclick = (e) => { const b = e.target.closest("button"); if (b) { S.memberGroup = b.dataset.g; renderMembers(); } };
    $("#mSearch").oninput = (e) => {
      S.memberQuery = e.target.value;
      const rm = /** @type {any} */ (renderMembers); clearTimeout(rm.t); rm.t = setTimeout(async () => { await renderMembers(); const i = $("#mSearch"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250);
    };
  }
  // ---------------------------------------------------------------- 여러 명 고르기 · 휴면 · 삭제 · 일괄 등록 (014)
  S.picked = new Set();
  function bindMemberBulk(list) {
    $("#mPickMode").onclick = () => { S.memberSelect = !S.memberSelect; S.picked.clear(); renderMembers(); };
    $("#mBulkAdd").onclick = () => openBulkAdd();
    $("#mAddOne").onclick = () => openMemberAdd();
    if (!S.memberSelect) return;
    const pickable = list.filter((m) => m.id !== S.me.id && !m.is_owner);
    const bar = () => {
      const ms = S.members.filter((m) => S.picked.has(m.id));
      const anyOn = ms.some((m) => m.is_active), anyOff = ms.some((m) => !m.is_active);
      $("#selBar").innerHTML = `<b>${ms.length}명 골랐어요</b>
        <button type="button" class="btn btn-ghost btn-sm" id="selAll">${pickable.every((m) => S.picked.has(m.id)) && pickable.length ? "모두 해제" : `보이는 ${pickable.length}명 모두`}</button>
        <span class="x-f1"></span>
        ${anyOn ? `<button type="button" class="btn btn-ghost btn-sm" id="selOff">휴면으로</button>` : ""}
        ${anyOff ? `<button type="button" class="btn btn-ghost btn-sm" id="selOn">활동으로</button>` : ""}
        <button type="button" class="btn btn-danger btn-sm" id="selDel" ${ms.length ? "" : "disabled"}>삭제</button>`;
      $("#selAll").onclick = () => { const all = pickable.every((m) => S.picked.has(m.id)); pickable.forEach((m) => all ? S.picked.delete(m.id) : S.picked.add(m.id)); renderMembers(); };
      $("#selOff")?.addEventListener("click", () => setActive(ms.filter((m) => m.is_active), false));
      $("#selOn")?.addEventListener("click", () => setActive(ms.filter((m) => !m.is_active), true));
      $("#selDel").onclick = () => openBulkDelete(ms);
    };
    $$("[data-pick]").forEach((c) => c.addEventListener("change", () => {
      c.checked ? S.picked.add(c.dataset.pick) : S.picked.delete(c.dataset.pick);
      c.closest(".pickrow")?.classList.toggle("on", c.checked); bar();
    }));
    bar();
  }
  // 휴면: 로그인·응답·출석·배치 추천에서 빠지고, 지난 기록·통계는 그대로. 언제든 활동으로 되돌릴 수 있어요
  function setActive(ms, on) {
    if (!ms.length) return;
    modal({ title: `${ms.length}명 ${on ? "활동으로 전환" : "휴면으로 전환"}`,
      body: `<p class="x-m0">${ms.map((m) => esc(m.name)).join(", ")}</p>
        <p class="small muted x-m0">${on ? "다시 로그인하고 응답·배치 대상에 들어가요." : "로그인할 수 없고 섬김 응답·출석·배치 추천 대상에서 빠져요. 지난 출석·섬김 기록과 통계는 그대로 남고, 언제든 활동으로 되돌릴 수 있어요."}</p>`,
      confirmLabel: on ? "활동으로" : "휴면으로",
      onConfirm: async (close) => {
        const { error } = await sb.from("members").update({ is_active: on }).in("id", ms.map((m) => m.id));
        if (error) throw new Error("바꾸지 못했습니다: " + error.message);
        await loadAll(); S.picked.clear(); close(); toast(`${ms.length}명을 ${on ? "활동" : "휴면"}으로 바꿨어요`); renderMembers();
      } });
  }
  function openBulkDelete(ms) {
    modal({ title: `${ms.length}명 삭제`, danger: true, confirmLabel: `${ms.length}명 삭제`,
      body: `<p class="notice warn x-m0">정식 운영 전 정리용이에요. 계정·연락처·지원서·응답·출석 기록이 모두 지워지고 되돌릴 수 없어요. 탈퇴 기록도 남지 않아요.<br>운영 중에는 삭제 대신 <b>휴면</b>(기록 유지)이나 상세 화면의 <b>탈퇴 처리</b>를 써 주세요.</p>
        <p style="margin:0;font-size:13px">${ms.map((m) => esc(m.name)).join(", ")}</p>
        <label class="field">확인을 위해 <b>삭제</b>라고 적어 주세요<input type="text" id="delConfirm" autocomplete="off"></label>`,
      onInput: () => { const ok = $("#mOk"); if (ok) ok.disabled = $("#delConfirm").value.trim() !== "삭제"; },
      onConfirm: async (close) => {
        if ($("#delConfirm").value.trim() !== "삭제") throw new Error("'삭제'라고 적어 주세요");
        $("#mOk").textContent = "지우는 중…";
        const r = await api("/api/members-bulk", { action: "delete", ids: ms.map((m) => m.id), confirm: "삭제" });
        await loadAll(); S.picked.clear(); close();
        toast(`${r.removed}명을 삭제했어요${r.failed.length ? ` · 실패 ${r.failed.join(", ")}` : ""}`, 4000); renderMembers();
      } });
  }

  // 엑셀 도구 (SheetJS) — 일괄 등록할 때만 불러옴
  let xlsxP = null;
  const loadXLSX = () => xlsxP || (xlsxP = new Promise((ok, no) => {
    if (window.XLSX) return ok(window.XLSX);
    const sc = document.createElement("script");
    sc.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
    sc.onload = () => (window.XLSX ? ok(window.XLSX) : no(new Error("엑셀 도구를 불러오지 못했어요")));
    sc.onerror = () => { xlsxP = null; no(new Error("엑셀 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요")); };
    document.head.appendChild(sc);
  }));
  // 엑셀 칸 — 바탕 칸 + 제품 칸(bulk: 생일선물 정산 = 사람 · 숙련도 = 팀 운영)을 at 순서로
  const BULK_BASE = [
    { at: 10, head: "이름", ex: ["홍길동(예시)", "김예시(예시)"], w: 12 }, { at: 20, head: "이메일(아이디)", ex: ["gildong@example.com", "yesi@example.com"], w: 26 },
    { at: 30, head: "연락처", ex: ["010-1234-5678", "010-2345-6789"], w: 16 }, { at: 40, head: "성별(남/여)", ex: ["남", "여"], w: 10 }, { at: 50, head: "기수", ex: ["39기", "41기"], w: 8 },
    { at: 60, head: "생년월일", ex: ["2003. 2. 4", "2005-11-20"], w: 14 }, { at: 70, head: "주 포지션", ex: ["싱어", "메인건반"], w: 12 }, { at: 80, head: "추가 포지션", ex: ["", "세컨건반, 싱어"], w: 18 },
    { at: 100, head: "순모임", ex: ["1순", ""], w: 10 }, { at: 110, head: "구분(정식/수습)", ex: ["정식", "정식"], w: 14 },
  ];
  const bulkExts = () => mx().filter((x) => x.bulk).map((x) => x.bulk).sort(byAt);
  const bulkCols = () => BULK_BASE.concat(bulkExts()).sort(byAt);
  async function downloadTemplate() {
    const X = await loadXLSX();
    const ps = window.__allPositions || [];
    const cols = bulkCols();
    const ws = X.utils.aoa_to_sheet([cols.map((c) => c.head), cols.map((c) => c.ex[0]), cols.map((c) => c.ex[1])]);
    ws["!cols"] = cols.map((c) => ({ wch: c.w }));
    const guide = X.utils.aoa_to_sheet([["항목", "적는 법"], ...[{ at: 10, row: ["이름 · 이메일 · 주 포지션", "꼭 적어 주세요. 이메일이 로그인 아이디가 돼요"] },
      { at: 20, row: ["포지션", ps.map((p) => p.name).join(", ") + " (줄여서 " + Object.values(POS_SHORT).join(", ") + "도 돼요)"] },
      { at: 30, row: ["추가 포지션", "여러 개면 쉼표로 (예: 세컨건반, 싱어)"] }, { at: 40, row: ["성별", "남 / 여 (배치 성비에 써요)"] },
      { at: 50, row: ["기수", "숫자만 또는 39기"] }, { at: 60, row: ["생년월일", "양력 · 2003. 2. 4 / 2003-02-04 / 20030204 모두 돼요"] },
      { at: 70, row: ["구글 폼 응답", "20기 찬양팀 신청서 응답 시트를 그대로 올려도 돼요. 같은 이메일로 여러 번 냈으면 마지막 응답만 써요"] },
      { at: 80, row: ["구분", "정식 / 수습 — 비우면 정식"] }, { at: 90, row: ["예시 줄", "이름에 (예시)가 들어간 줄은 등록하지 않아요. 지우고 써도 돼요"] },
      ...bulkExts().map((x) => x.guide)].sort(byAt).map((x) => x.row)]);
    guide["!cols"] = [{ wch: 24 }, { wch: 80 }];
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, "팀원"); X.utils.book_append_sheet(wb, guide, "적는 법");
    X.writeFile(wb, `${BRAND.short}_멤버_일괄등록_양식.xlsx`);
  }
  // 엑셀 한 장 → [{ line, raw, row, errors }]
  function parseBulk(X, buf) {
    const wb = X.read(buf, { type: "array" });
    let aoa = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: true });
    const hnorm = (c) => String(c).replace(/\s/g, "").replace(/^\d+[.)]/, "");
    const hi = aoa.findIndex((r) => r.some((c) => hnorm(c) === "이름"));
    if (hi < 0) throw new Error("첫 줄에 '이름' 칸이 있는 양식으로 올려 주세요");
    const head = aoa[hi].map(hnorm);
    const col = (...keys) => { for (const k of keys) { const i = head.indexOf(k); if (i >= 0) return i; } return head.findIndex((h) => keys.some((k) => h.startsWith(k))); };
    const C = { name: col("이름"), email: col("이메일", "아이디"), phone: col("연락처", "전화", "휴대폰"), gender: col("성별"), main: col("주포지션", "주섬김", "포지션"),
      extra: col("추가포지션", "추가"), group: col("순모임이름", "순모임명", "소속순모임"), status: col("구분", "상태"),
      cohort: col("기수"), birth: col("생년월일", "생일"), ts: col("타임스탬프", "Timestamp") };
    const BX = bulkExts();
    BX.forEach((x) => { C[x.key] = col(...x.col); });
    if (C.group < 0) { const gi = head.findIndex((h) => h === "순모임"); C.group = gi; }
    if (C.name < 0 || C.email < 0 || C.main < 0) throw new Error("이름 · 이메일 · 주 포지션 칸이 필요해요. 양식을 내려받아 써 주세요");
    const ps = window.__allPositions || [];
    // 구글 폼 응답: 같은 이메일로 여러 번 냈으면 마지막(아래쪽) 응답만 씀
    if (C.ts >= 0) {
      const last = new Map();
      aoa.slice(hi + 1).forEach((r, i) => { const e = String(r[C.email] ?? "").trim().toLowerCase(); if (e) last.set(e, i); });
      aoa = aoa.slice(0, hi + 1).concat(aoa.slice(hi + 1).map((r, i) => { const e = String(r[C.email] ?? "").trim().toLowerCase(); return e && last.get(e) !== i ? [] : r; }));
    }
    const norm = (v) => String(v ?? "").replace(/\s/g, "");
    const POSMAP = {};
    ps.forEach((p) => { POSMAP[norm(p.name)] = p.code; POSMAP[p.code] = p.code; if (POS_SHORT[p.code]) POSMAP[POS_SHORT[p.code]] = p.code; });
    // 흔히 쓰는 다른 이름 — 그 포지션이 있을 때만 (4.4.6: 포지션을 더하고 숨길 수 있어서)
    for (const [k, v] of Object.entries({ "인도자": "leader", "보컬": "singer", "건반": "key_main", "메인건반": "key_main", "세컨": "key_second", "일렉": "e_guitar", "기타": "e_guitar", "베이스": "bass", "드럼": "drum" }))
      if (ps.some((p) => p.code === v)) POSMAP[k] = v;
    const have = new Set(S.members.map((m) => String(m.email || "").toLowerCase()));
    const seen = new Map();
    const out = [];
    aoa.slice(hi + 1).forEach((r, i) => {
      const get = (k) => (C[k] >= 0 ? r[C[k]] ?? "" : "");
      const name = String(get("name")).trim();
      if (!name && !String(get("email")).trim()) return;
      if (name.includes("예시")) return;
      const errors = [];
      const email = String(get("email")).trim().toLowerCase();
      let phone = get("phone"); if (typeof phone === "number") phone = "0" + phone; phone = String(phone).trim();
      const g = norm(get("gender")), gender = /^(남|남자|m|male)$/i.test(g) ? "m" : /^(여|여자|f|female)$/i.test(g) ? "f" : g ? "?" : null;
      const main = POSMAP[norm(get("main"))];
      const extraRaw = String(get("extra")).split(/[,，/·]/).map(norm).filter(Boolean);
      const extra = extraRaw.map((x) => POSMAP[x]);
      const st = norm(get("status")), status = st === "수습" ? "trainee" : !st || st === "정식" ? "active" : "?";
      const ch = norm(get("cohort")), cohort = !ch ? null : /^\d{1,3}기?$/.test(ch) && +ch.replace("기", "") <= 200 ? +ch.replace("기", "") : "?";
      const birth = parseBirth(get("birth"));
      const xv = BX.map((x) => ({ x, v: x.parse(norm(get(x.key))) }));   // 제품 칸 (꺼진 제품 칸은 있어도 읽지 않아요)
      if (!name) errors.push("이름 없음");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push(email ? "이메일 형식" : "이메일 없음");
      else if (have.has(email)) errors.push("이미 등록된 이메일");
      else if (seen.has(email) && C.ts < 0) errors.push(`${seen.get(email)}번 줄과 이메일 중복`);
      if (!main) errors.push(get("main") ? `포지션 '${get("main")}'?` : "주 포지션 없음");
      extra.forEach((c, k) => { if (!c) errors.push(`추가 포지션 '${extraRaw[k]}'?`); });
      if (gender === "?") errors.push("성별은 남/여");
      const xerr = (early) => xv.forEach(({ x, v }) => { if (v === "?" && (x.errAt < 60) === early) errors.push(x.err); });
      xerr(true);
      if (status === "?") errors.push("구분은 정식/수습");
      if (cohort === "?") errors.push(`기수 '${get("cohort")}'?`);
      if (birth === "?") errors.push(`생년월일 '${get("birth")}'?`);
      xerr(false);
      if (email && !seen.has(email)) seen.set(email, hi + i + 2);
      out.push({ line: hi + i + 2, errors, row: { name, email, phone, gender: gender === "?" ? null : gender, main_position: main, extra_positions: extra.filter(Boolean),
        small_group: String(get("group")).trim(), status: status === "?" ? "active" : status,
        cohort: cohort === "?" ? null : cohort, birth_date: birth === "?" ? null : birth, ...Object.fromEntries(xv.map(({ x, v }) => [x.field, v === "?" ? null : v])) } });
    });
    return out;
  }
  // 생년월일: "2003. 2. 4" · "2003-02-04" · "2003/2/4" · "20030204" · 엑셀 날짜 숫자. 비면 null, 못 읽으면 "?"
  function parseBirth(v) {
    if (v === "" || v === null || v === undefined) return null;
    let y, m, d;
    if (typeof v === "number" && v > 10000 && v < 80000) {   // 엑셀 날짜(1900 기준 일 수)
      const t = new Date(Date.UTC(1899, 11, 30) + v * 864e5); y = t.getUTCFullYear(); m = t.getUTCMonth() + 1; d = t.getUTCDate();
    } else {
      const s2 = String(v).trim().replace(/\s/g, "");
      let r = s2.match(/^(\d{4})[.\-/년](\d{1,2})[.\-/월](\d{1,2})[.일]?$/) || s2.match(/^(\d{4})(\d{2})(\d{2})$/);
      if (!r) return "?";
      [, y, m, d] = r.map(Number);
    }
    const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const t = new Date(iso + "T00:00:00Z");
    if (isNaN(+t) || t.getUTCDate() !== d || iso < "1940-01-01" || iso > "2020-12-31") return "?";
    return iso;
  }
  // 함께 쓰는 임시 비밀번호 검사 — 서버(_lib.js sharedPasswordProblem)와 같은 규칙
  const WEAK_PW = ["12345678", "123456789", "1234567890", "password", "password1", "qwerty12", "qwer1234", "abcd1234", "a1234567", "pole21234", "pole2pole2", "worship1"];
  function pwProblem(pw, emails = []) {
    if (pw.length < 8) return "8자 이상으로 정해 주세요";
    if (pw.length > 40) return "40자 이하로 정해 주세요";
    if (/\s/.test(pw)) return "띄어쓰기 없이 정해 주세요";
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return "영문과 숫자를 섞어 주세요";
    const low = pw.toLowerCase();
    if (WEAK_PW.includes(low) || /^(.)\1+$/.test(pw)) return "너무 쉬운 비밀번호예요";
    if (/(0123|1234|2345|3456|4567|5678|6789|abcd|qwer)/.test(low) && low.replace(/[^a-z]/g, "").length <= 4) return "너무 쉬운 비밀번호예요";
    if (emails.map((e) => String(e || "").split("@")[0].toLowerCase()).some((u) => u.length >= 3 && low.includes(u))) return "이메일 아이디가 들어간 비밀번호는 쓸 수 없어요";
    return null;
  }
  function openBulkAdd() {
    let parsed = null;
    let pwMode = "same";
    const pwState = () => {
      if (pwMode !== "same") return { ok: true };
      const v = $("#bkPw")?.value || "";
      const why = v ? pwProblem(v, (parsed || []).filter((x) => !x.errors.length).map((x) => x.row.email)) : "함께 쓸 임시 비밀번호를 정해 주세요";
      return { ok: !why, why, v };
    };
    const drawPw = () => {
      const s = pwState(), el = $("#bkPwMsg"); if (!el) return;
      el.className = `small ${s.ok ? "bk-ok" : $("#bkPw").value ? "bk-err" : "muted"}`;
      el.textContent = pwMode !== "same" ? "" : s.ok ? "쓸 수 있어요" : $("#bkPw").value ? s.why : "8자 이상 · 영문과 숫자를 섞어서";
      const ok = parsed ? parsed.filter((x) => !x.errors.length) : [];
      const b = $("#mOk"); if (b) b.disabled = !ok.length || !s.ok;
    };
    const draw = () => {
      const ok = parsed ? parsed.filter((x) => !x.errors.length) : [];
      const bad = parsed ? parsed.filter((x) => x.errors.length) : [];
      $("#bkPrev").innerHTML = !parsed ? "" : !parsed.length ? `<div class="empty">등록할 줄이 없어요.</div>` : `
        <div class="row"><span class="chip chip-ok">등록할 수 있어요 ${ok.length}명</span>${bad.length ? `<span class="chip chip-warn">고칠 곳 있음 ${bad.length}명 · 등록하지 않아요</span>` : ""}</div>
        <div class="evaltable" style="max-height:340px;overflow:auto"><table class="bk-table"><thead><tr><th>줄</th><th>이름</th><th>이메일(아이디)</th><th>포지션</th><th>성별</th><th>기수</th><th>생년월일</th>${bulkExts().map((x) => `<th>${x.th}</th>`).join("")}<th>구분</th><th>확인</th></tr></thead>
          <tbody>${parsed.map((x) => `<tr class="${x.errors.length ? "bad" : ""}"><td>${x.line}</td><td><b>${esc(x.row.name)}</b></td><td>${esc(x.row.email)}</td>
            <td>${esc([x.row.main_position && positionName(x.row.main_position), ...x.row.extra_positions.map(positionName)].filter(Boolean).join(", "))}</td>
            <td>${x.row.gender ? GENDER[x.row.gender] : "–"}</td><td>${x.row.cohort ? x.row.cohort + "기" : "–"}</td><td>${x.row.birth_date ? birthLabel(x.row.birth_date) : "–"}</td>
            ${bulkExts().map((b) => `<td>${b.td(x.row)}</td>`).join("")}<td>${x.row.status === "trainee" ? "수습" : "정식"}</td>
            <td>${x.errors.length ? `<span class="bk-err">${esc(x.errors.join(" · "))}</span>` : `<span class="bk-ok">OK</span>`}</td></tr>`).join("")}</tbody></table></div>
        ${bad.length ? `<p class="small muted x-m0">빨간 줄은 엑셀에서 고쳐 다시 올리거나, 나머지만 먼저 등록하고 따로 추가해도 돼요.</p>` : ""}`;
      const b = $("#mOk"); if (b) b.textContent = ok.length ? `${ok.length}명 등록` : "등록";
      drawPw();
    };
    modal({ title: "엑셀로 멤버 일괄 등록", wide: true, confirmLabel: "등록",
      body: `<ol class="bk-steps"><li>양식을 내려받아 한 줄에 한 명씩 채워 주세요. <button type="button" class="btn btn-soft btn-sm" id="bkTpl">양식 내려받기</button><br><span class="small muted">구글 폼 응답 시트(파일 › 다운로드 › .xlsx 또는 .csv)를 그대로 올려도 돼요. 같은 이메일로 여러 번 냈으면 마지막 응답만 써요.</span></li>
          <li>채운 파일(.xlsx · .csv)을 올리면 등록 전에 미리 보여 줘요. <label class="btn btn-ghost btn-sm">파일 고르기<input type="file" id="bkFile" accept=".xlsx,.xls,.csv" hidden></label><span class="small muted" id="bkName"></span></li>
          <li>임시 비밀번호를 정해요. 첫 로그인 때 각자 바꿔야 해요.
            <div class="bk-pw" id="bkPwBox">
              <label class="radio1 on"><input type="radio" name="bkPwMode" value="same" checked><span><b>모두 같은 비밀번호</b><small>단체방에 한 번에 안내하기 쉬워요</small></span></label>
              <div class="bk-pw-in" id="bkPwIn"><input type="text" class="input" id="bkPw" maxlength="40" autocomplete="off" spellcheck="false" placeholder="영문+숫자 8자 이상" aria-label="함께 쓸 임시 비밀번호"><span id="bkPwMsg" class="small"></span>
                <span class="small muted">모두 같은 비밀번호를 쓰는 동안에는 다른 사람 계정으로도 들어갈 수 있어요. 등록한 뒤 바로 안내하고, 멤버 › <b>첫 로그인 전</b>에서 아직 안 바꾼 사람을 챙겨 주세요.</span></div>
              <label class="radio1"><input type="radio" name="bkPwMode" value="each"><span><b>사람마다 다르게</b><small>목록을 받아 개인 카톡으로 하나씩 전해요</small></span></label>
            </div></li></ol>
        <div class="x-col x-g10" id="bkPrev"></div>`,
      onInput: (e) => {
        const r = e?.target?.closest?.("[name=bkPwMode]");
        if (r) {
          pwMode = r.value;
          $$("#bkPwBox .radio1").forEach((l) => l.classList.toggle("on", l.querySelector("input").checked));
          $("#bkPwIn").classList.toggle("hidden", pwMode !== "same");
        }
        if (e?.target?.id === "bkPw" || r) drawPw();
      },
      onConfirm: async (close) => {
        const rows = (parsed || []).filter((x) => !x.errors.length).map((x) => x.row);
        if (!rows.length) throw new Error("등록할 사람이 없어요");
        const s = pwState();
        if (!s.ok) throw new Error(s.why);
        $("#mOk").textContent = `등록하는 중… (${rows.length}명)`;
        const r = await api("/api/members-bulk", { action: "add", rows, ...(pwMode === "same" ? { password: s.v } : {}) });
        if (pwMode === "same") rememberSharedPw(s.v);
        await loadAll(); close(); await modalGone(); renderMembers();
        showTempPasswords(r.results, r.shared);
      } });
    draw();
    $("#bkTpl").onclick = async () => { try { await downloadTemplate(); } catch (e) { toast(e.message, 4000); } };
    $("#bkFile").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      $("#bkName").textContent = f.name;
      try { const X = await loadXLSX(); parsed = parseBulk(X, await f.arrayBuffer()); }
      catch (err) { parsed = null; toast(err.message, 4500); }
      draw();
    };
  }
  // ---------------------------------------------------------------- 멤버 개별 등록 (019)
  //  엑셀 양식과 같은 항목을 화면에서 바로 입력 · 서버는 일괄 등록(members-bulk add)을 한 명으로 씀
  //  임시 비밀번호: 이 기기에서 마지막으로 쓴 공통 임시 비밀번호를 미리 채움(바꿀 수 있음) · 또는 자동으로 만들기
  const SHARED_PW_KEY = BRAND.key("sharedTempPw");
  const rememberSharedPw = (v) => { try { localStorage.setItem(SHARED_PW_KEY, v); } catch {} };
  const lastSharedPw = () => { try { return localStorage.getItem(SHARED_PW_KEY) || ""; } catch { return ""; } };
  function openMemberAdd() {
    const ps = window.__allPositions || [];
    const last = lastSharedPw();
    let pwMode = "same", gender = null, status = "active", confirmDup = null;
    const AX = mx().filter((x) => x.add).map((x) => x.add).sort(byAt), ast = {};   // 4.3.4 제품 칸 (숙련도 = 팀 운영 · 생일선물 정산 = 사람)
    const segBtns = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join("")}</div>`;
    const val = () => {
      const g = (id) => ($("#" + id)?.value || "").trim();
      const main = g("aMain");
      return { name: g("aName"), email: g("aEmail").toLowerCase(), phone: g("aPhone"), gender, cohort: g("aCohort") ? +g("aCohort").replace(/\D/g, "") : null,
        birth_date: g("aBirth") || null, main_position: main, extra_positions: $$("#aExtra input:checked").map((x) => x.value).filter((c) => c !== main),
        small_group: g("aGroup"), status, ...Object.assign({}, ...AX.map((x) => x.val(ast))) };
    };
    const problems = (v) => {
      const out = [];
      if (!v.name) out.push("이름을 적어 주세요");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) out.push(v.email ? "이메일 형식을 확인해 주세요" : "이메일(아이디)을 적어 주세요");
      else if (S.members.some((m) => String(m.email || "").toLowerCase() === v.email)) out.push("이미 등록된 이메일이에요");
      if (!v.main_position && !OBS[v.status]) out.push("주 포지션을 골라 주세요");
      if (v.phone && !/^[0-9\-]{9,13}$/.test(v.phone)) out.push("연락처는 010-0000-0000 형식으로");
      if (v.cohort !== null && !(v.cohort >= 1 && v.cohort <= 200)) out.push("기수를 숫자로 적어 주세요");
      if (v.birth_date && (v.birth_date < "1940-01-01" || v.birth_date > "2020-12-31")) out.push("생년월일을 확인해 주세요");
      if (pwMode === "same") { const why = pwProblem($("#aPw").value, [v.email]); if (why) out.push("임시 비밀번호: " + why); }
      return out;
    };
    // 같은 이름 · 같은 연락처 · 탈퇴 기록 (재등록일 수 있어서 막지는 않고 확인만)
    const dupOf = (v) => {
      const digits = (x) => String(x || "").replace(/\D/g, "");
      const ms = S.members.filter((m) => (v.name && m.name === v.name) || (digits(v.phone).length >= 9 && digits(m.phone) === digits(v.phone)));
      const al = (S.alumni || []).filter((x) => v.name && x.name === v.name);
      return [...ms.map((m) => `${m.name}${m.is_active ? "" : " (휴면)"} · ${m.name === v.name ? "같은 이름" : "같은 연락처"}`), ...al.map((x) => `${x.name} · 탈퇴 기록 (${fmtDate(x.left_at, { year: "numeric", month: "numeric" })})`)];
    };
    const draw = () => {
      const v = val(), pr = problems(v), dup = dupOf(v);
      $("#aMsg").innerHTML = dup.length ? `<div class="notice warn x-m0">이미 비슷한 사람이 있어요: ${dup.map(esc).join(", ")}<br><span class="small">탈퇴 후 다시 등록하는 경우라면 그대로 등록해도 돼요.</span></div>` : "";
      const b = $("#mOk"); if (b) { b.disabled = pr.length > 0; b.textContent = dup.length && confirmDup !== JSON.stringify(dup) ? "확인하고 등록" : "등록"; }
      $("#aHint").textContent = pr[0] || "";
      $$("#aExtra label").forEach((l) => { const off = l.querySelector("input").value === v.main_position; l.classList.toggle("hidden", off); if (off) l.querySelector("input").checked = false; });
    };
    modal({ title: "멤버 개별 등록", wide: true, confirmLabel: "등록",
      body: `<p class="small muted x-m0">엑셀 양식과 같은 항목이에요. <b>*</b> 표시만 꼭 적으면 되고, 나머지는 나중에 멤버 › 정보 수정에서 채워도 돼요.</p>
        <div class="grid2">
          <label class="field">이름 *<input type="text" id="aName" maxlength="30" autocomplete="off"></label>
          <label class="field">이메일(아이디) *<input type="email" id="aEmail" autocomplete="off" placeholder="name@example.com"></label>
          <label class="field">연락처<input type="tel" id="aPhone" inputmode="numeric" placeholder="010-0000-0000"></label>
          <div class="field"><span>성별</span>${segBtns("aGender", [["m", "남"], ["f", "여"]], gender)}</div>
          <label class="field">기수<span class="x-row x-ac x-g6"><input class="x2-35" type="text" id="aCohort" inputmode="numeric" maxlength="3" placeholder="예: 41">기</span></label>
          <label class="field">생년월일 (양력)<input type="date" id="aBirth" min="1940-01-01" max="2020-12-31"></label>
          <label class="field">주 포지션 *<select class="select" id="aMain"><option value="">고르기</option>${ps.map((p) => `<option value="${p.code}">${esc(p.name)}</option>`).join("")}</select></label>
          <label class="field">순모임<input type="text" id="aGroup" maxlength="30" placeholder="예: 3순"></label>
        </div>
        <div class="field"><span>추가 포지션 <span class="hint">· 여러 개 고를 수 있어요</span></span><div class="pick-people" id="aExtra" style="max-height:none">${ps.map((p) => `<label><input type="checkbox" value="${p.code}">${esc(p.name)}</label>`).join("")}</div></div>
        <div class="grid2">
${AX.map((x) => x.html(ast, segBtns)).join("")}
          <div class="field"><span>구분</span>${segBtns("aStatus", [["active", "정식"], ["trainee", "수습"], ...(isOwner() ? [["mc", "예배MC"], ["pastor", "교역자"]] : [])], status)}</div>
        </div>
        <div class="field"><span>임시 비밀번호 <span class="hint">· 첫 로그인 때 바꿔요</span></span>
          <div class="bk-pw x2-36" id="aPwBox">
            <label class="radio1 on"><input type="radio" name="aPwMode" value="same" checked><span><b>공통 임시 비밀번호</b><small>${last ? "이 기기에서 일괄 등록 때 쓴 비밀번호를 채워 뒀어요. 바꿔도 돼요" : "단체방에 안내한 공통 비밀번호가 있으면 그걸 적어 주세요"}</small></span></label>
            <div class="bk-pw-in" id="aPwIn"><input type="text" class="input" id="aPw" maxlength="40" autocomplete="off" spellcheck="false" value="${esc(last)}" placeholder="영문+숫자 8자 이상" aria-label="임시 비밀번호"></div>
            <label class="radio1"><input type="radio" name="aPwMode" value="each"><span><b>자동으로 만들기</b><small>이 사람만 쓰는 비밀번호를 만들어 개인 카톡으로 전해요</small></span></label>
          </div></div>
        <p class="small muted hidden x-m0" id="aObsNote">예배MC · 교역자는 리더십 권한(알림 · 정보 보기)을 받아요. 주 포지션은 비워도 되고, 섬김 응답 · 출석 · 자동 추천에서는 빠져요. 배치표에는 어느 자리든 넣을 수 있어요.</p>
        <div id="aMsg"></div><span class="small bk-err" id="aHint"></span>`,
      onInput: (e) => {
        const seg = e?.target?.closest?.(".seg button");
        if (seg && e.type === "click") {
          const box = seg.closest(".seg"), on = seg.getAttribute("aria-pressed") !== "true";
          const vv = on ? seg.dataset.v : null;
          if (box.id === "aStatus") {
            status = vv || "active"; $$("#aStatus button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === status)));
            $("#aObsNote").classList.toggle("hidden", !OBS[status]);
          }
          else {
            if (box.id === "aGender") gender = vv;
            AX.forEach((x) => x.click?.(box.id, vv, ast));
            $$("#" + box.id + " button").forEach((x) => x.setAttribute("aria-pressed", String(on && x === seg)));
          }
        }
        const r = e?.target?.closest?.("[name=aPwMode]");
        if (r) { pwMode = r.value; $$("#aPwBox .radio1").forEach((l) => l.classList.toggle("on", l.querySelector("input").checked)); $("#aPwIn").classList.toggle("hidden", pwMode !== "same"); }
        if (e?.target?.id === "aPhone") { const d = e.target.value.replace(/\D/g, "").slice(0, 11); e.target.value = d.length < 4 ? d : d.length < 8 ? `${d.slice(0, 3)}-${d.slice(3)}` : `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`; }
        draw();
      },
      onConfirm: async (close) => {
        const v = val(), pr = problems(v);
        if (pr.length) throw new Error(pr[0]);
        const dup = dupOf(v), key = JSON.stringify(dup);
        if (dup.length && confirmDup !== key) { confirmDup = key; draw(); $("#aMsg .notice")?.classList.add("deep-hit"); throw new Error("비슷한 사람이 있어요. 확인했으면 한 번 더 눌러 주세요"); }
        $("#mOk").textContent = "등록하는 중…";
        const pw = pwMode === "same" ? $("#aPw").value : null;
        const r = await api("/api/members-bulk", { action: "add", rows: [v], ...(pw ? { password: pw } : {}) });
        const res = r.results[0];
        if (!res?.ok) throw new Error(res?.error || "등록하지 못했어요");
        if (pw) rememberSharedPw(pw);
        await loadAll(); close(); await modalGone(); renderMembers();   // 앞 창의 뒤로가기 기록을 걷어 낸 뒤 새 창
        modal({ title: `${res.name}님을 등록했어요`, cancelLabel: "닫기", confirmLabel: "안내 문구 복사",
          body: `<p class="small muted x-m0">${pw ? "공통 임시 비밀번호로 만들었어요." : "이 창을 닫으면 임시 비밀번호를 다시 볼 수 없어요."} 첫 로그인 때 비밀번호를 바꾸게 돼요.</p>
            <div class="msg" id="mMsg">${esc(accountMsg(res))}</div>`,
          onConfirm: async () => toast((await copyText(accountMsg(res))) ? `${res.name}님 안내 문구를 복사했어요` : "복사하지 못했어요") });
      } });
    draw();
  }
  const accountMsg = (r) => `[찬양팀] ${r.name}님, 찬양팀 플랫폼 계정이 만들어졌어요.\n· 주소: ${location.origin}/login.html\n· 아이디: ${r.email}\n· 임시 비밀번호: ${r.tempPassword}\n첫 로그인 때 비밀번호를 바꿔 주세요. 로그인한 뒤 '홈 화면에 추가'하면 알림도 받을 수 있어요.`;
  // 같은 비밀번호로 등록했을 때 단체방에 올릴 안내 (아이디는 각자 이메일)
  const groupAccountMsg = (pw) => `[찬양팀] 찬양팀 플랫폼 계정이 만들어졌어요.\n· 주소: ${location.origin}/login.html\n· 아이디: 각자 리더에게 알려 준 이메일\n· 임시 비밀번호: ${pw}\n\n오늘 안에 로그인해서 비밀번호를 꼭 바꿔 주세요. 바꾸기 전에는 다른 사람도 같은 비밀번호로 들어갈 수 있어요.\n로그인한 뒤 '홈 화면에 추가'하면 알림도 받을 수 있어요.`;
  function showTempPasswords(results, shared = false) {
    const ok = results.filter((x) => x.ok), bad = results.filter((x) => !x.ok);
    const pw = shared && ok[0]?.tempPassword;
    modal({ title: `${ok.length}명 등록했어요`, wide: true, cancelLabel: "닫기", confirmLabel: ok.length ? (pw ? "단체방 안내 문구 복사" : "목록 내려받기 (엑셀)") : "",
      body: `${ok.length && pw ? `<div class="bk-shared"><span class="small muted">모두 같은 임시 비밀번호</span><span class="temp-pw">${esc(pw)}</span>
          <span class="small">아이디는 각자의 이메일이에요. 단체방에 안내 문구를 올리고, 멤버 › <b>첫 로그인 전</b>에서 아직 비밀번호를 안 바꾼 사람을 챙겨 주세요.</span></div>
        <div class="msg" id="mMsg">${esc(groupAccountMsg(pw))}</div>
        <div class="evaltable" style="max-height:260px;overflow:auto"><table class="bk-table"><thead><tr><th>이름</th><th>아이디</th><th></th></tr></thead>
          <tbody>${ok.map((x, i) => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.email)}</td>
            <td><button type="button" class="btn btn-ghost btn-sm" data-acopy="${i}">개인 문구 복사</button></td></tr>`).join("")}</tbody></table></div>`
      : ok.length ? `<p class="notice warn x-m0">임시 비밀번호는 이 창을 닫으면 다시 볼 수 없어요. 목록을 내려받거나 사람마다 문구를 복사해 개인 카톡으로 보내 주세요. 다 전한 뒤에는 내려받은 파일을 지워 주세요.</p>
        <div class="evaltable" style="max-height:360px;overflow:auto"><table class="bk-table"><thead><tr><th>이름</th><th>아이디</th><th>임시 비밀번호</th><th></th></tr></thead>
          <tbody>${ok.map((x, i) => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.email)}</td><td class="temp-pw x2-12">${esc(x.tempPassword)}</td>
            <td><button type="button" class="btn btn-ghost btn-sm" data-acopy="${i}">문구 복사</button></td></tr>`).join("")}</tbody></table></div>` : ""}
        ${bad.length ? `<div class="notice error x-m0">등록하지 못한 ${bad.length}명: ${bad.map((x) => `${esc(x.name || x.email)} (${esc(x.error)})`).join(", ")}</div>` : ""}`,
      onConfirm: pw ? async () => toast((await copyText(groupAccountMsg(pw))) ? "단체방 안내 문구를 복사했어요" : "복사하지 못했어요")
      : ok.length ? async () => {
        const X = await loadXLSX();
        const ws = X.utils.aoa_to_sheet([["이름", "아이디(이메일)", "임시 비밀번호", "보낼 문구"], ...ok.map((x) => [x.name, x.email, x.tempPassword, accountMsg(x)])]);
        ws["!cols"] = [{ wch: 12 }, { wch: 28 }, { wch: 16 }, { wch: 90 }];
        const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, "임시 비밀번호");
        X.writeFile(wb, `${BRAND.short}_임시비밀번호_${todayISO()}.xlsx`);
      } : null });
    $$("[data-acopy]").forEach((b) => b.addEventListener("click", async () => toast((await copyText(accountMsg(ok[+b.dataset.acopy]))) ? `${ok[+b.dataset.acopy].name}님 안내 문구를 복사했어요` : "복사하지 못했어요")));
  }

  function bindMemberHead() {
    $("#mFilter").onclick = (e) => { const b = e.target.closest("button"); if (b) { S.memberFilter = b.dataset.f; renderMembers(); } };
  }
  async function renderMemberDetail(id) {
    const m = S.members.find((x) => x.id === id);
    if (!m) { $("#content").innerHTML = `<div class="empty">멤버를 찾을 수 없어요. <a href="#members">멤버로</a></div>`; return; }
    const X = mx(), ctx = { today: todayISO() };
    const [note] = await Promise.all([
      sb.from("member_notes").select("*").eq("member_id", id).maybeSingle(),
      ...X.filter((x) => x.load).map((x) => x.load(m, ctx)),
    ]);
    const info = [
      { at: 10, html: () => `<div><dt>연락처</dt><dd>${esc(m.phone) || "—"}</dd></div>` },
      { at: 20, html: () => `<div><dt>이메일 (로그인)</dt><dd>${esc(m.email) || "—"}</dd></div>` },
      { at: 30, html: () => `<div><dt>순모임</dt><dd>${esc(m.small_group) || "—"}</dd></div>` },
      { at: 40, html: () => `<div><dt>성별</dt><dd>${m.gender ? GENDER[m.gender] : `<span class="x2-13">미입력</span>`}</dd></div>` },
      { at: 50, html: () => `<div><dt>기수</dt><dd>${m.cohort ? m.cohort + "기" : "—"}</dd></div>` },
      { at: 60, html: () => `<div><dt>생년월일 · 리더십만</dt><dd>${m.birth_date ? `${birthLabel(m.birth_date)}${(() => { const nb = nextBirthday(m.birth_date); return nb.days === 0 ? ` <span class="chip chip-bday">오늘 생일</span>` : nb.days <= 14 ? ` <span class="chip chip-bday">생일 D-${nb.days}</span>` : ""; })()}` : "—"}</dd></div>` },
      { at: 70, html: () => `<div><dt>함께한 날</dt><dd>${fmtDate(sinceOf(m), { year: "numeric", month: "long", day: "numeric" })} · ${durText(sinceOf(m))}</dd></div>` },
    ].concat(X.flatMap((x) => (x.info || []).map((i) => ({ at: i.at, html: () => i.html(m, ctx) })))).sort(byAt).map((x) => x.html()).filter(Boolean).join("\n            ");
    const acts = [
      { at: 10, html: () => `<button type="button" class="btn btn-primary btn-sm" data-act="edit">정보 수정</button>` },
      { at: 20, html: () => m.id !== S.me.id && !m.is_owner ? `<button type="button" class="btn btn-ghost btn-sm" data-act="active">${m.is_active ? "휴면으로 전환" : "활동으로 전환"}</button>` : "" },
      { at: 30, html: () => m.id !== S.me.id && isOwner() && !m.is_owner && m.status !== "trainee" ? `<button type="button" class="btn btn-ghost btn-sm" data-act="kind">구분 바꾸기</button>` : "" },
      { at: 40, html: () => m.id !== S.me.id && isOwner() && m.status === "active" ? `<button type="button" class="btn btn-ghost btn-sm" data-act="role">${m.role === "admin" ? "리더십 해제" : "리더십으로 지정"}</button>` : "" },
      { at: 50, html: () => lockedFor(m) ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-act="reset">비밀번호 초기화</button>` },
      { at: 70, html: () => m.id !== S.me.id && !m.is_owner ? `<button type="button" class="btn btn-danger btn-sm" data-act="remove">탈퇴 처리</button>` : "" },
      { at: 80, html: () => lockedFor(m) ? `<span class="lockline">최상위 리더십 계정은 본인만 휴면·탈퇴·비밀번호·이메일을 바꿀 수 있어요</span>`
        : m.id !== S.me.id && !isOwner() && m.status === "active" ? `<span class="lockline">리더십 지정·해제는 최상위 리더십(${esc(ownerOf()?.name || "—")})만 할 수 있어요</span>` : "" },
    ].concat(X.filter((x) => x.act).map((x) => ({ at: x.act.at, html: () => x.act.html(m) }))).sort(byAt).map((x) => x.html()).filter(Boolean).join("\n          ");
    const kpis = X.map((x) => x.kpi?.(m, ctx) || "").filter(Boolean).join("\n        ");

    $("#content").innerHTML = `
      <a href="#members" class="back x-ss">멤버로 돌아가기</a>
      <section class="phead">
        <div>
          <h1>${esc(m.name)} <span class="chip ${m.is_active ? "chip-ok" : "chip-gray"}">${m.is_active ? "활동" : "휴면·종료"}</span>
            ${chipsOf([{ at: 10, html: () => leaderChip(m) }, { at: 20, html: () => firstLogin(m) ? `<span class="chip chip-first">첫 로그인 전</span>` : "" }], "chip", m, ctx)}
            ${X.map((x) => x.chip2?.(m, ctx) || "").join("")}</h1>
          <span class="muted">${isObs(m) ? `${OBS[m.status]} · 리더십 권한으로 알림 · 정보를 받아요 · 배치는 어느 자리든 할 수 있어요` : `${esc(positionName(m.main_position))} · ${extrasOf(id).length ? "추가 " + extrasOf(id).map(positionName).join(", ") : "추가 포지션 없음"}`}</span>
          <dl>${info}</dl>
        </div>
        <div class="acts">
          ${acts}
        </div>
      </section>
${kpis ? `
      <div class="kpis">
        ${kpis}
      </div>
` : ""}${X.map((x) => x.body?.(m, ctx) || "").join("")}
      <section class="panel">
        <h2>리더십 메모 <small>리더십끼리만 봐요 · 본인에게는 안 보여요</small></h2>
        ${note.data ? `<div class="note-box x2-32">${esc(note.data.note)}</div><span class="small muted">${esc(memberName(note.data.updated_by))} · ${fmtDate(note.data.updated_at)} 저장</span>`
          : `<span class="small muted">아직 메모가 없어요. '정보 수정'에서 남길 수 있어요.</span>`}
      </section>${memberPanels.map((p) => (p.on(m) ? p.html(m) : "")).join("")}`;
    memberPanels.forEach((p) => p.on(m) && p.draw(m));   // 4.3.2 제품이 멤버 상세 아래에 붙이는 칸 (다짐 · 면담 = 소통)
    X.forEach((x) => x.draw?.(m, ctx));

    $(".phead .acts").onclick = (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act; if (!act) return;
      if (act === "edit") return openMemberEdit(m, note.data?.note || "");
      memberAction(m, act);
    };
  }
  const posKind = (c) => (window.__allPositions || []).find((p) => p.code === c)?.kind;

  async function memberAction(m, act) {
    if (act === "kind") {   // 021: 정식 ↔ 예배MC ↔ 교역자 (최상위 리더십만)
      let to = m.status;
      const ps = await loadPositions();
      const draw = () => {
        $$("#kSeg button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === to)));
        $("#kPos").classList.toggle("hidden", !(to === "active" && isObs(m)));
        $("#kNote").innerHTML = to === m.status ? "" : OBS[to]
          ? `${OBS[to]}은 리더십 권한을 받아요(관리자 화면 · 알림 · 정보). 섬김 응답 · 출석 · 자동 추천 · 인원 전망에서는 빠지고, 배치표에는 어느 자리든 직접 넣을 수 있어요.${m.role_title ? " 직책은 해제돼요." : ""}`
          : "정식 팀원이 되면 섬김 응답 · 출석 대상이 되고, 리더십 권한은 해제돼요. 필요하면 다시 리더십으로 지정해 주세요.";
        $("#mOk").disabled = to === m.status;
      };
      modal({ title: `${m.name}님 구분 바꾸기`, confirmLabel: "바꾸기",
        body: `<div class="seg" id="kSeg">${[["active", "정식"], ["mc", "예배MC"], ["pastor", "교역자"]].map(([k, l]) => `<button type="button" data-v="${k}">${l}</button>`).join("")}</div>
          <label class="field hidden" id="kPos">주 포지션 *<select class="select" id="kMain"><option value="">고르기</option>${ps.map((p) => `<option value="${p.code}" ${p.code === m.main_position ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>
          <p class="small muted x-m0" id="kNote"></p>`,
        onInput: (e) => { const b = e?.target?.closest?.("#kSeg button"); if (b && e.type === "click") to = b.dataset.v; draw(); },
        onConfirm: async (close) => {
          const patch = { status: to };
          if (to === "active") {
            patch.role = "member";
            if (isObs(m)) { if (!$("#kMain").value) throw new Error("주 포지션을 골라 주세요"); patch.main_position = $("#kMain").value; }
          }
          const { error } = await sb.from("members").update(patch).eq("id", m.id);
          if (error) throw new Error(/최상위/.test(error.message) ? error.message : "바꾸지 못했어요");
          Object.assign(m, patch, OBS[to] ? { role: "admin", role_title: null, title_until: null } : {});
          close(); toast(`${m.name}님 → ${OBS[to] || "정식"}`); route();
        } });
      return;
    }
    if (act === "role") {
      const on = m.role !== "admin";
      return modal({ title: on ? `${m.name}님을 리더십으로 지정` : `${m.name}님 리더십 해제`,
        body: `<p class="x-m0">${on ? "관리자 화면에 들어올 수 있고, 지원서·평가표·멤버 정보·리더십 메모를 볼 수 있어요." : "관리자 화면에 들어올 수 없게 돼요. 지금까지 남긴 평가·기록은 그대로 남아요."}</p>`,
        confirmLabel: on ? "리더십으로 지정" : "리더십 해제", danger: !on,
        onConfirm: async (close) => {
          const { error } = await sb.from("members").update({ role: on ? "admin" : "member" }).eq("id", m.id);
          if (error) throw new Error(error.message);
          m.role = on ? "admin" : "member"; close();
          toast(on ? `${m.name}님 리더십 지정` : `${m.name}님 리더십 해제`); route();
        } });
    }
    if (act === "active") {
      const patch = { is_active: !m.is_active };
      const { error } = await sb.from("members").update(patch).eq("id", m.id);
      if (error) return toast(/최상위/.test(error.message) ? error.message : "바꾸지 못했습니다", 4000);
      Object.assign(m, patch);
      toast(act === "active" ? (m.is_active ? `${m.name}님 활동으로 전환` : `${m.name}님 휴면으로 전환`) : (m.role === "admin" ? `${m.name}님 리더십 지정` : `${m.name}님 리더십 해제`));
      return route();
    }
    if (act === "remove") return openRemove(m);
    if (act === "reset") {
      modal({
        title: `${m.name}님 비밀번호 초기화`, body: `<p class="x-m0">새 임시 비밀번호를 발급해요. 지금 쓰는 비밀번호로는 더 이상 로그인할 수 없어요.</p>`,
        confirmLabel: "초기화",
        onConfirm: async (close) => {
          const r = await api("/api/reset-password", { memberId: m.id });
          close();
          const text = `[찬양팀] ${r.name}님, 새 로그인 정보입니다.\n\n주소: ${location.origin}/login.html\n아이디: ${r.email}\n임시 비밀번호: ${r.tempPassword}\n\n로그인 후 비밀번호를 바꿔 주세요.`;
          modal({ title: `${m.name}님 임시 비밀번호`, cancelLabel: "닫기", confirmLabel: "문구 복사",
            body: `<p class="x-m0">임시 비밀번호 <span class="temp-pw">${esc(r.tempPassword)}</span></p><p class="small muted x-m0">지금 한 번만 보여요.</p>${msgBox(text)}`,
            onConfirm: async () => toast((await copyText(text)) ? "복사했어요" : "복사하지 못했어요") });
        },
      });
    }
  }

  // ---------------------------------------------------------------- 정보 수정
  function openMemberEdit(m, noteText) {
    const ps = window.__allPositions || [];
    const ex = extrasOf(m.id);
    const obs = isObs(m);   // 021: 예배MC · 교역자는 포지션 · 숙련도 · 직책 칸이 없음
    const E = mx().filter((x) => x.edit).map((x) => x.edit);
    // 020: 창을 연 때의 값 — 저장할 때 함께 보내서 내가 바꾼 칸만 저장 (다른 리더가 그 사이 고친 칸은 덮어쓰지 않음)
    const PROF = ["name", "phone", "small_group", "served_since", "main_position", "gender", "cohort", "birth_date", "gift_join", "role_title"];
    const base = { ...Object.fromEntries(PROF.map((k) => [k, m[k] ?? null])), extras: ex.slice(), note: noteText || null };
    const curPos = () => {
      const main = $("#eMain [aria-pressed=true]")?.dataset.v || m.main_position;
      return [main, ...$$("#eExtra input:checked").map((x) => x.value).filter((c) => c !== main)];
    };
    const st = { m, obs, curPos };   // 4.3.4 제품 칸(edit)이 같이 쓰는 상태
    E.forEach((x) => x.base?.(m, base, st));
    const slot = (k) => E.filter((x) => (x.slot || "top") === k).map((x) => x.html(m, st)).join("");
    const posChanged = () => E.forEach((x) => x.pos?.(st));
    modal({
      step: "멤버 정보", title: `${m.name} 정보 수정`,
      body: `<div class="x2-6" id="eConflict"></div><div class="grid2">
          <label class="field"><span class="lrow">이름</span><input type="text" id="eName" maxlength="30" value="${esc(m.name)}"></label>
          <label class="field"><span class="lrow">연락처</span><input type="tel" id="ePhone" maxlength="13" value="${esc(m.phone || "")}" placeholder="010-0000-0000"></label>
          <label class="field"><span class="lrow">순모임</span><input type="text" id="eGroup" maxlength="30" value="${esc(m.small_group || "")}" placeholder="예: OOO순"></label>
          <label class="field"><span class="lrow">함께한 날 <span class="hint">· 실제 찬양팀 합류일</span></span><input type="date" id="eSince" value="${sinceOf(m) || ""}"></label>
          <label class="field"><span class="lrow">기수</span><span class="x-row x-ac x-g6"><input type="text" id="eCohort" inputmode="numeric" maxlength="3" value="${m.cohort ?? ""}" placeholder="예: 39" style="min-width:0">기</span></label>
          <label class="field"><span class="lrow">생년월일 <span class="hint">· 양력 · 리더십만 봐요</span></span><input type="date" id="eBirth" min="1940-01-01" max="2020-12-31" value="${m.birth_date || ""}"></label>
        </div>
        ${slot("top")}
        ${obs ? "" : `<label class="field"><span class="lrow">리더십 직책 <span class="hint">· 인원 전망의 승계 계산에 써요. 다른 사람이 맡고 있으면 그 사람 직책은 비워져요</span></span>
          <select class="select" id="eTitle"><option value="">없음</option>${TITLE_ORDER.map((t) => { const h = S.members.find((x) => x.role_title === t && x.id !== m.id);
            return `<option value="${t}" ${m.role_title === t ? "selected" : ""}>${TITLES[t]}${h ? ` (지금 ${esc(h.name)})` : ""}</option>`; }).join("")}</select></label>`}
        <div class="field"><span class="lrow">성별 <span class="hint">· 배치 추천에서 싱어 성비에 써요</span></span>
          <div class="seg" id="eGender"><button type="button" data-v="m" aria-pressed="${m.gender === "m"}">남</button><button type="button" data-v="f" aria-pressed="${m.gender === "f"}">여</button></div></div>
        <label class="field">이메일 (로그인 아이디)<input type="email" id="eEmail" value="${esc(m.email || "")}" ${lockedFor(m) ? "disabled" : ""}>
          <span class="hint">${lockedFor(m) ? "최상위 리더십 계정의 이메일은 본인만 바꿀 수 있어요." : "바꾸면 다음 로그인부터 새 이메일로 로그인해요. 본인에게 꼭 알려 주세요."}</span></label>
        ${obs ? `<p class="small muted x-m0">${OBS[m.status]}은 주 포지션 · 추가 포지션${E.some((x) => x.slot === "pos") ? " · 숙련도" : ""} 없이 배치표 어느 자리든 넣을 수 있어요.</p>` : `<div class="field"><span>주 포지션</span>
          <div class="seg" id="eMain">${ps.map((p) => `<button type="button" data-v="${p.code}" aria-pressed="${p.code === m.main_position}">${esc(p.name)}</button>`).join("")}</div>
          <span class="hint">이미 짜인 배치표는 그대로 남아요. 다음 배치부터 새 포지션 후보로 보여요.</span></div>
        <div class="field"><span>추가 포지션</span><div id="eExtra" style="display:flex;flex-wrap:wrap;gap:6px 14px">${ps.map((p) =>
          `<label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:13px" data-for="${p.code}" class="${p.code === m.main_position ? "hidden" : ""}"><input type="checkbox" value="${p.code}" ${ex.includes(p.code) ? "checked" : ""} style="width:18px;height:18px;accent-color:var(--violet)">${esc(p.name)}</label>`).join("")}</div></div>${slot("pos")}`}
        <label class="field">리더십 메모 <span class="hint">리더십끼리만 봐요. 본인에게는 안 보여요.</span><textarea class="x2-19" id="eNote" maxlength="1000">${esc(noteText)}</textarea></label>`,
      onInput: (e) => {
        if (!e) { if (!st.drawn) { st.drawn = true; posChanged(); } return; }
        const b = e.target?.closest?.("#eMain button");
        if (b && e.type === "click") {
          $$("#eMain button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
          $$("#eExtra label").forEach((l) => { l.classList.toggle("hidden", l.dataset.for === b.dataset.v); if (l.dataset.for === b.dataset.v) l.querySelector("input").checked = false; });
          posChanged();
        }
        if (e.target?.closest?.("#eExtra input") && e.type === "input") posChanged();
        const gb = e.target?.closest?.("#eGender button");
        if (gb && e.type === "click") $$("#eGender button").forEach((x) => x.setAttribute("aria-pressed", String(x === gb && x.getAttribute("aria-pressed") !== "true")));
        E.forEach((x) => x.input?.(e, st));
      },
      confirmLabel: "저장",
      onConfirm: async (close) => {
        const name = $("#eName").value.trim(), phone = $("#ePhone").value.trim() || null, email = $("#eEmail").value.trim().toLowerCase();
        const main = obs ? m.main_position : $("#eMain [aria-pressed=true]").dataset.v;
        if (!name) throw new Error("이름을 입력해 주세요.");
        if (phone && !/^[0-9\-]{9,13}$/.test(phone)) throw new Error("연락처를 010-0000-0000 형식으로 입력해 주세요.");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("이메일 주소를 다시 확인해 주세요.");
        const coh = $("#eCohort").value.replace(/\D/g, ""), birth = $("#eBirth").value || null;
        if (coh && +coh > 200) throw new Error("기수를 확인해 주세요.");
        if (birth && (birth < "1940-01-01" || birth > "2020-12-31")) throw new Error("생년월일을 확인해 주세요.");
        const want = obs ? ex.slice() : $$("#eExtra input:checked").map((x) => x.value).filter((c) => c !== main);
        st.main = main; st.want = want;
        const after = { name, phone, small_group: $("#eGroup").value.trim() || null, served_since: $("#eSince").value || null, main_position: main,
          gender: $("#eGender [aria-pressed=true]")?.dataset.v || null, cohort: coh ? +coh : null, birth_date: birth, gift_join: m.gift_join ?? null,   // 제품 칸이 없으면 원래 값 그대로 (생일선물 정산 = 사람)
          role_title: obs ? null : $("#eTitle").value || null, extras: want, note: $("#eNote").value.trim() || null };
        E.forEach((x) => x.after?.(m, after, st));
        // 한 번에 저장 (직책 옮기기 · 추가 포지션 · 숙련도 · 메모까지) — 다른 리더가 먼저 고친 칸이 있으면 아무것도 저장하지 않음
        const r = await saveRpc("save_member", { p_id: m.id, p_before: base, p_after: after });
        if (r.conflict) {
          for (const c of r.conflict) {   // 다음 저장은 지금 값을 기준으로 → 한 번 더 누르면 내가 적은 값으로
            if (!E.some((x) => x.conflict?.(c, base))) base[c.field] = c.now;
          }
          $("#eConflict").innerHTML = conflictBox(r.conflict, "확인했으면 저장을 한 번 더 누르세요. 위 칸들도 내가 적은 값으로 바꿔요. 다른 칸은 아직 저장되지 않았어요.");
          $("#mOk").textContent = "내 값으로 저장";
          $(".modal")?.scrollTo({ top: 0 }); $(".modal-back")?.scrollTo({ top: 0 });
          return;
        }
        // 로그인 이메일 (서버에서 계정과 함께 변경)
        if (email !== (m.email || "").toLowerCase()) await api("/api/update-email", { memberId: m.id, email });
        await loadAll(); close(); toast("저장했어요"); route();
      },
    });
  }

  function openRemove(m) {
    modal({
      step: "탈퇴 처리", title: `${m.name}님 탈퇴 처리`,
      body: `<div class="field"><span>사유</span><div class="seg" id="rmWhy">${removeReasons().map((r, i) => `<button type="button" data-v="${r}" aria-pressed="${i === 0}">${r}</button>`).join("")}</div></div>
        <label class="field">메모 (선택)<input type="text" id="rmNote" maxlength="100" placeholder="예: 2026년 가을 파송"></label>
        <div class="grid2 x-13">
          <div class="card" style="background:var(--bg);padding:12px 14px"><b>남는 것</b><ul class="x-ul x-lh">
            <li>탈퇴 기록: 이름·포지션·활동 기간·사유 (재가입 확인용)</li><li>지난 배치표의 이름</li></ul></div>
          <div class="card" style="background:var(--bad-bg);padding:12px 14px"><b>지워지는 것</b><ul class="x-ul x-lh">
            <li>로그인 계정, 연락처·이메일</li><li>지원서·서약, 평가표, 수습 기록</li><li>섬김 응답, 출석, 리더십 메모·숙련도</li></ul></div>
        </div>
        <p class="notice warn x-m0">되돌릴 수 없어요. 잠시 쉬는 경우라면 탈퇴 대신 '휴면으로 전환'을 써 주세요.</p>
        <label class="field">확인을 위해 이름을 입력해 주세요<input type="text" id="rmName" placeholder="${esc(m.name)}" autocomplete="off"></label>`,
      onInput: (e) => {
        if (e?.target?.closest?.("#rmWhy button")) $$("#rmWhy button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.target.closest("button"))));
        $("#mOk").disabled = $("#rmName").value.trim() !== m.name;
      },
      confirmLabel: "탈퇴 처리", danger: true,
      onConfirm: async (close) => {
        const why = $("#rmWhy [aria-pressed=true]").dataset.v, note = $("#rmNote").value.trim();
        await api("/api/remove-member", { memberId: m.id, reason: note ? `${why} · ${note}` : why, confirmName: $("#rmName").value.trim() });
        await loadAll(); close(); toast(`${m.name}님을 탈퇴 처리했어요`); nav("members");
      },
    });
    $("#mOk").disabled = true;
  }
  const posOrder = () => Object.fromEntries((window.__allPositions || []).map((p) => [p.code, p.sort_order]));
  const byPos = (a, b) => (posOrder()[a.main_position] ?? 99) - (posOrder()[b.main_position] ?? 99) || a.name.localeCompare(b.name, "ko");
  // ================================================================ 바탕에 등록 (주소 · 고친 데이터 알림)
  AD.live(["members", "member"], ["members", "member_extra_positions", "member_notes"]);
  AD.page("members", renderMembers);
  AD.page("member", renderMemberDetail, { nav: "members", id: true });

  // 다른 파일이 쓰는 것
  Object.assign(AD, { memberExt, posOrder, openSend, dlText, namesNim, extrasOf, byPos, posKind, partOf, PART_LABEL, msgBox, sinceOf, renderMembers });
})();
