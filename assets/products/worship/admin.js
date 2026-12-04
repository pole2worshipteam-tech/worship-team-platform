// =====================================================================
//  찬양 — 관리 화면 (4.3.5 assets/admin.js에서 옮김)
//  콘티 · 곡(메들리 · 진행곡) · 기록 화면 입구 · 설정 › 찬양(스위치 · 백업찬양 주제 · 예배 순서 · 콘티 기본값 · 예배 영상 재생목록) · 대시보드 콘티 칸
//  화면 그리기는 같은 폴더의 conti.js · backup.js · ink.js · history.js (window.CONTI · BACKUP · INK · HISTORY)
//  맨 아래 '바탕에 등록' 묶음이 메뉴 · 주소 · 대시보드 · 설정 카드를 바탕에 알려요
// =====================================================================
(function () {
  const AD = /** @type {ADBox} */ (window.AD = window.AD || /** @type {any} */ ({}));
  const { api, eul, extrasOf, headCount, impactConfirm, isObs, modal, NOTIFY_NAME, S, setNavSub, swOf } = AD;


  // ---------------------------------------------------------------- 예배 순서 (039) — 진행곡 종류(proc_kinds) · 기본 순서(team_settings.flow_default)
  function bindProcs() {
    const GN = { conti: "본 콘티", applied: "적용찬양", backup: "백업찬양" };
    const dowOf = (iso) => new Date(iso + "T00:00:00Z").getUTCDay();
    const all = S.settings.proc_kinds_all;   // null = 표가 없음(migration 전)
    // null = 표가 없음(migration_040 전) — 진행곡에 예전 값 'communion'이 남아 있어도 migration 전으로 봐요
    const oAll = (all || []).some((k) => k.rule === "communion") ? null : S.settings.occasions_all;
    // v41.1: 정기 특별순서 — 주기 규칙 {type, …}
    const O = (oAll || [{ code: "communion", name: PROCK.occName("communion"), rule: { type: "monthly", weeks: [1] } }]).filter((o) => o.active !== false).map((o) => ({ code: o.code, name: o.name, rule: JSON.parse(JSON.stringify(o.rule)) }));
    const K = (all || PROCK.rows).filter((k) => k.active !== false).map((k) => ({ code: k.code, name: k.name, tag: k.tag || "", rule: k.rule === "communion" ? "occasion" : k.rule || "always", occasion: k.occasion || (k.rule === "communion" ? "communion" : null) }));
    const O0 = JSON.parse(JSON.stringify(O)), K0 = JSON.parse(JSON.stringify(K));   // v42.1 바꾸기 전 (영향 미리 보기)
    const ruleOpts = () => [["always", "늘"], ...O.map((o) => [`occ:${o.code}`, `${o.name || "특별순서"} ${WK.name}에만`]), ["toggle", "예배마다 켜고 끔"]];
    const ruleVal = (k) => (k.rule === "occasion" ? `occ:${k.occasion}` : k.rule);
    const upcoming = (r) => { const out = []; for (let d = nextWorship(), i = 0; i < 104 && out.length < 4; i++, d = addDays(d, 7)) if (PROCK.hits(r, d)) out.push(md(d)); return out; };
    const ruleBox = (o, i) => {
      const r = o.rule, t = r.type;
      const sel = `<select class="select x-wa" data-oc="${i}:type" aria-label="${esc(o.name || "특별순서")} 주기">${[["monthly", "매월 몇째 주"], ["every", "N주마다"], ["weekly", "매주"], ["dates", "날짜 지정"]].map(([v, l]) => `<option value="${v}" ${t === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;
      const wk = t === "monthly" ? `<span class="x-row x-g4 x-wrap">${[1, 2, 3, 4, 5, -1].map((w) => `<button type="button" class="btn btn-ghost btn-sm" data-oc-wk="${i}:${w}" aria-pressed="${r.weeks.includes(w)}" style="${r.weeks.includes(w) ? "background:var(--violet);color:#fff" : ""}">${w === -1 ? "마지막" : ["첫째", "둘째", "셋째", "넷째", "다섯째"][w - 1]}</button>`).join("")}</span>
          <input type="text" class="input" data-oc="${i}:months" value="${esc((r.months || []).join(", "))}" placeholder="달 (비우면 매월 · 예: 3, 6, 9, 12)" style="width:220px" aria-label="달">` : "";
      const ev = t === "every" ? `<select class="select x-wa" data-oc="${i}:n">${[2, 3, 4, 5, 6, 8].map((n) => `<option value="${n}" ${+r.n === n ? "selected" : ""}>${n}주마다</option>`).join("")}</select>
          <label class="x-row x-ac x-g4 small">기준 예배<input type="date" class="input x-wa" data-oc="${i}:from" value="${esc(r.from || "")}"></label>` : "";
      const dt = t === "dates" ? `<input type="text" class="input" data-oc="${i}:dates" value="${esc((r.dates || []).join(", "))}" placeholder="2026-12-25, 2027-04-05" style="width:260px" aria-label="날짜">` : "";
      const nx = upcoming(r);
      return `<div class="x-col x-g6" style="padding:10px 12px;border:1px solid var(--line);border-radius:12px">
        <div class="x-row x-ac x-g6 x-wrap"><input type="text" class="input" data-oc="${i}:name" value="${esc(o.name)}" maxlength="12" placeholder="이름 (예: 성찬식)" style="width:140px" aria-label="특별순서 이름">${sel}
          <button type="button" class="lu-x" data-oc-del="${i}" aria-label="${esc(o.name || "특별순서")} 빼기"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
        ${wk || ev || dt ? `<div class="x-row x-ac x-g6 x-wrap">${wk}${ev}${dt}</div>` : ""}
        <span class="small muted" data-oc-next="${i}">${esc(PROCK.ruleText(r))}${nx.length ? ` · 다음 ${nx.join(", ")}` : " · 앞으로 2년 안에 없어요"}</span></div>`;
    };
    let F = PROCK.FLOW_DEF.slice();
    const newCode = () => `k_${Date.now().toString(36)}${Math.floor(Math.random() * 36).toString(36)}`;
    // 4.2.16 꺼진 묶음(적용찬양 · 백업찬양)은 목록에서만 숨기고 F에는 제자리로 남겨 저장해요 — 위아래는 보이는 칸끼리 바꿔요
    const FV = () => F.filter(PROCK.groupOn);
    const swF = (a, b) => { const V = FV(), x = F.indexOf(V[a]), y = F.indexOf(V[b]); if (x >= 0 && y >= 0) [F[x], F[y]] = [F[y], F[x]]; };
    const syncFlow = () => { const codes = K.map((k) => k.code); F = F.filter((x) => PROCK.GROUPS.includes(x) || codes.includes(x)); codes.forEach((c) => { if (!F.includes(c)) F.push(c); }); };
    const mv = (attr, i, n, label) => `<button type="button" class="btn btn-ghost btn-sm" data-${attr}-up="${i}" ${i ? "" : "disabled"} aria-label="${esc(label)} 위로">↑</button>`
      + `<button type="button" class="btn btn-ghost btn-sm" data-${attr}-down="${i}" ${i < n - 1 ? "" : "disabled"} aria-label="${esc(label)} 아래로">↓</button>`;
    const draw = () => {
      syncFlow();
      const nm = (x) => GN[x] || K.find((k) => k.code === x)?.name || x;
      $("#procBody").innerHTML = `<div class="x-col x-g8" style="flex:1 1 470px;min-width:0"><div><b class="x-14">예배 진행곡 종류</b><br><span class="small muted">짧게는 악보 보기 · 순서 칸 이름표</span></div>
          ${K.map((k, i) => `<div class="x-row x-ac x-g6 x-wrap">
            <input type="text" class="input" data-pk="${i}:name" value="${esc(k.name)}" maxlength="12" placeholder="이름" style="width:116px" aria-label="진행곡 종류 이름">
            <input type="text" class="input" data-pk="${i}:tag" value="${esc(k.tag)}" maxlength="4" placeholder="짧게" style="width:64px" aria-label="짧은 이름">
            <select class="select x-wa" data-pk="${i}:rule" aria-label="${esc(k.name || "진행곡")} 쓰는 때">${ruleOpts().map(([v, l]) => `<option value="${v}" ${ruleVal(k) === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
            ${mv("pk", i, K.length, k.name || "진행곡")}<button type="button" class="lu-x" data-pk-del="${i}" aria-label="${esc(k.name || "진행곡")} 빼기"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`).join("")}
          <button type="button" class="btn btn-ghost btn-sm x-ss" data-pk-add ${K.length >= 12 ? "disabled" : ""}>+ 추가</button>
          <span class="small muted">'예배마다 켜고 끔'(예: 등단송)은 사역은 켜진 채, ${WK.name}은 꺼진 채로 시작해요.</span>
          <div style="margin-top:10px"><b class="x-14">정기 특별순서</b><br><span class="small muted">성찬식처럼 주기마다 돌아오는 순서 · ${WK.name} 예배에만 · 그 ${WK.name}엔 '○○ ${WK.name}에만' 진행곡이 보이고 목표 RT가 '특별순서 ${WK.name}' 값으로 · 콘티에서 예배마다 넣기 · 빼기</span></div>
          ${oAll ? O.map(ruleBox).join("") + `<button type="button" class="btn btn-ghost btn-sm x-ss" data-oc-add ${O.length >= 8 ? "disabled" : ""}>+ 특별순서 추가</button>` : `<span class="small muted">migration_040을 실행하면 여기서 정해요.</span>`}</div>
        <div class="x-col x-g8" style="flex:1 1 260px;min-width:0"><div><b class="x-14">기본 순서</b><br><span class="small muted">새 예배는 이 순서로 보여요 · 쓰지 않는 칸(성찬식 아닌 ${WK.name} 등)은 저절로 빠져요</span></div>
          ${FV().map((x, i, V) => `<div class="x-row x-ac x-g6"><span class="small muted" style="width:20px;text-align:right">${i + 1}</span><span style="flex:1;min-width:0"><b>${esc(nm(x))}</b>${GN[x] ? ` <span class="small muted">묶음</span>` : ""}</span>${mv("fl", i, V.length, nm(x))}</div>`).join("")}</div>`;
    };
    draw();
    const card = $("#procCard");
    card.addEventListener("input", (e) => {
      const oc = e.target.closest("[data-oc]");
      if (oc) {
        const [i, f] = oc.dataset.oc.split(":"), o = O[+i];
        if (f === "name") { o.name = oc.value; return; }
        if (f === "type") { const t = oc.value;
          o.rule = t === "monthly" ? { type: t, weeks: [1] } : t === "every" ? { type: t, n: 2, from: nextWorship() } : t === "dates" ? { type: t, dates: [] } : { type: t }; return draw(); }
        if (f === "months") { const m = oc.value.split(/[,\s]+/).map(Number).filter((x) => x >= 1 && x <= 12); if (m.length && m.length < 12) o.rule.months = [...new Set(m)].sort((a, b) => a - b); else delete o.rule.months; }
        if (f === "n") o.rule.n = +oc.value;
        if (f === "from") o.rule.from = oc.value;
        if (f === "dates") o.rule.dates = [...new Set(oc.value.split(/[,\s]+/).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)))].sort();
        const nx = upcoming(o.rule), el = card.querySelector(`[data-oc-next="${i}"]`);
        if (el) el.textContent = `${PROCK.ruleText(o.rule)}${nx.length ? ` · 다음 ${nx.join(", ")}` : " · 앞으로 2년 안에 없어요"}`;
        return;
      }
      const t = e.target.closest("[data-pk]"); if (!t) return;
      const [i, f] = t.dataset.pk.split(":");
      if (f === "rule") { const v = t.value; K[+i].rule = v.startsWith("occ:") ? "occasion" : v; K[+i].occasion = v.startsWith("occ:") ? v.slice(4) : null; }
      else K[+i][f] = t.value;
    });
    card.addEventListener("click", (e) => {
      const ob = e.target.closest("[data-oc-add],[data-oc-del],[data-oc-wk]");
      if (ob) {
        if (ob.dataset.ocAdd !== undefined) O.push({ code: `o_${Date.now().toString(36)}${Math.floor(Math.random() * 36).toString(36)}`, name: "", rule: { type: "monthly", weeks: [1] } });
        else if (ob.dataset.ocDel) { const o = O[+ob.dataset.ocDel]; O.splice(+ob.dataset.ocDel, 1); K.forEach((k) => { if (k.rule === "occasion" && k.occasion === o.code) { k.rule = "always"; k.occasion = null; } }); }
        else { const [i, w] = ob.dataset.ocWk.split(":").map(Number), ws = O[i].rule.weeks; const j = ws.indexOf(w); if (j >= 0) { if (ws.length > 1) ws.splice(j, 1); } else ws.push(w); ws.sort((a, b) => +(a === -1) - +(b === -1) || a - b); }
        return draw();
      }
      const b = e.target.closest("[data-pk-up],[data-pk-down],[data-pk-del],[data-pk-add],[data-fl-up],[data-fl-down]"); if (!b) return;
      const sw = (a, i, j) => { [a[i], a[j]] = [a[j], a[i]]; };
      if (b.dataset.pkAdd !== undefined) { K.push({ code: newCode(), name: "", tag: "", rule: "always" }); draw(); $$(`#procBody [data-pk="${K.length - 1}:name"]`)[0]?.focus(); return; }
      if (b.dataset.pkUp) sw(K, +b.dataset.pkUp, +b.dataset.pkUp - 1);
      else if (b.dataset.pkDown) sw(K, +b.dataset.pkDown, +b.dataset.pkDown + 1);
      else if (b.dataset.pkDel) { if (K.length <= 1) return toast("하나는 남겨 두어야 해요"); K.splice(+b.dataset.pkDel, 1); }
      else if (b.dataset.flUp) swF(+b.dataset.flUp, +b.dataset.flUp - 1);
      else if (b.dataset.flDown) swF(+b.dataset.flDown, +b.dataset.flDown + 1);
      draw();
    });
    $("#pkSave").onclick = async () => {
      if (!all) return toast("migration_039를 먼저 실행해 주세요", 4000);
      // migration_040 전(특별순서 표 없음)이면 예전 값 'communion'으로 저장
      const rows = K.map((k, i) => ({ code: k.code, name: k.name.trim(), tag: k.tag.trim() || null, rule: !oAll && k.rule === "occasion" ? "communion" : k.rule, sort_order: i + 1, active: true,
        ...(oAll ? { occasion: k.rule === "occasion" ? k.occasion : null } : {}) }));
      if (rows.some((k) => !k.name)) return toast("빈 이름이 있어요. 채우거나 빼 주세요", 3500);
      const occs = O.map((o, i) => ({ code: o.code, name: o.name.trim(), rule: o.rule, sort_order: i + 1, active: true }));
      if (occs.some((o) => !o.name)) return toast("특별순서 이름을 채우거나 빼 주세요", 3500);
      if (new Set(occs.map((o) => o.name)).size < occs.length) return toast("특별순서 이름이 겹쳐요", 3500);
      if (occs.some((o) => (o.rule.type === "dates" && !o.rule.dates.length) || (o.rule.type === "every" && !/^\d{4}-\d{2}-\d{2}$/.test(o.rule.from || "")))) return toast("특별순서 주기를 채워 주세요 (날짜 · 기준 예배)", 3500);
      if (new Set(rows.map((k) => k.name)).size < rows.length) return toast("진행곡 종류 이름이 겹쳐요", 3500);
      syncFlow();
      // v42.1 저장 전 영향 미리 보기 (정기 특별순서 · 진행곡 쓰는 때)
      let blocks = [];
      if (oAll) {
        $("#pkSave").disabled = true;
        try {
          const R = IMPACT.range(), { data: svcs } = await sb.from("services").select("*").lte("service_date", R.to);
          const ids = (svcs || []).filter((x) => x.service_date >= R.from && x.service_date <= R.to).map((x) => x.id);
          const { data: sets } = ids.length ? await sb.from("setlists").select("service_id, status").in("service_id", ids) : { data: [] };
          const st = (occ, kinds) => ({ occs: occ.map((o) => ({ code: o.code, name: o.name, rule: o.rule })), kinds: kinds.map((k) => ({ code: k.code, name: k.name, rule: k.rule, occasion: k.occasion })) });
          blocks = IMPACT.occs(st(O0, K0), st(occs, K.map((k) => ({ ...k, name: k.name.trim() }))), { svcs: (svcs || []).filter((x) => x.service_date <= R.to), sets: sets || [] }, R);
        } catch (e) { console.error(e); }
        $("#pkSave").disabled = false;
      }
      impactConfirm(blocks, save);
    };
    const save = async () => {
      const rows = K.map((k, i) => ({ code: k.code, name: k.name.trim(), tag: k.tag.trim() || null, rule: !oAll && k.rule === "occasion" ? "communion" : k.rule, sort_order: i + 1, active: true,
        ...(oAll ? { occasion: k.rule === "occasion" ? k.occasion : null } : {}) }));
      const occs = O.map((o, i) => ({ code: o.code, name: o.name.trim(), rule: o.rule, sort_order: i + 1, active: true }));
      $("#pkSave").disabled = true;
      try {
        // 뺀 종류: 올린 곡 기록이 있으면 숨기고(안 씀), 없으면 지워요
        const gone = all.filter((k) => k.active !== false && !rows.some((r) => r.code === k.code)).map((k) => k.code);
        if (gone.length) {
          const { data: used } = await sb.from("worship_proc").select("kind").in("kind", gone);
          const keep = [...new Set((used || []).map((u) => u.kind))], del = gone.filter((c) => !keep.includes(c));
          if (keep.length) { const { error } = await sb.from("proc_kinds").update({ active: false }).in("code", keep); if (error) throw new Error(error.message); }
          if (del.length) { const { error } = await sb.from("proc_kinds").delete().in("code", del); if (error) throw new Error(error.message); }
        }
        if (oAll && occs.length) { const { error } = await sb.from("occasions").upsert(occs); if (error) throw new Error(error.message); }
        const { error: e1 } = await sb.from("proc_kinds").upsert(rows); if (e1) throw new Error(e1.message);
        const goneO = oAll ? oAll.filter((o) => !occs.some((x) => x.code === o.code)).map((o) => o.code) : [];
        if (goneO.length) { const { error } = await sb.from("occasions").delete().in("code", goneO); if (error) throw new Error(error.message); }
        const { error: e2 } = await sb.from("team_settings").update({ flow_default: F }).eq("id", 1); if (e2) throw new Error(e2.message);
        S.settings = await loadSettings(true); AD.emit("settings");
        O0.splice(0, O0.length, ...JSON.parse(JSON.stringify(O))); K0.splice(0, K0.length, ...JSON.parse(JSON.stringify(K)));   // 다음 저장은 지금 값과 비교
        toast("예배 순서를 저장했어요");
      } catch (e) { toast("저장하지 못했어요: " + e.message, 4500); }
      finally { $("#pkSave").disabled = false; }
    };
  }
  // 4.2.7.1 예배 영상 재생목록 (video_sync.playlist · 바꾸기는 set_video_playlist — migration_047)
  const ytId = (v) => { v = String(v || "").trim(); const m = v.match(/[?&]list=([A-Za-z0-9_-]+)/); return m ? m[1] : v; };
  function ytHTML(r) {
    const st = r?.data, err = r?.error;
    const res = st?.last_result || {};
    const state = !st ? "" : !st.playlist ? "비어 있어서 확인하지 않아요" : st.pending ? (st.full_done ? "새 영상을 읽는 중이에요" : "처음 전체 맞추기를 하는 중이에요 (정시마다 이어서)") : "다 읽었어요";
    return `<section class="card bordered x-col x-g12" id="ytCard"><h2 class="x-h">예배 영상 재생목록</h2>
        <p class="small muted x-m0">매일 새벽 5시에 이 YouTube 재생목록을 확인해서 새 영상을 그 주 예배 콘티에 붙여요(찬양 › 기록 › 예배 영상 연결). 재생목록 주소나 ID를 넣어요. 비우면 확인하지 않아요.</p>
        ${err || !st ? `<p class="notice warn x-m0">재생목록 상태를 읽지 못했어요. migration_031을 실행했는지 확인해 주세요.</p>` : `
        <div class="row"><input type="text" class="input" id="ytList" value="${esc(st.playlist || "")}" placeholder="https://www.youtube.com/playlist?list=…" style="flex:1;min-width:0;max-width:460px" aria-label="재생목록 주소 또는 ID">
          <button type="button" class="btn btn-primary btn-sm" id="ytSave">저장</button></div>
        <span class="small muted">${state}${st.last_run ? ` · 마지막 확인 ${fmtDateTime(st.last_run)}${res.seen != null ? ` (영상 ${res.seen}개 · 새로 ${res.added || 0}개)` : ""}` : ""}</span>`}</section>`;
  }
  function bindYt(r, after) {
    const btn = $("#ytSave"); if (!btn) return;
    btn.onclick = () => {
      const v = ytId($("#ytList").value), cur = r.data.playlist || "";
      if (v && !/^[A-Za-z0-9_-]{10,64}$/.test(v)) return toast("재생목록 주소나 ID를 확인해 주세요 (…list=PL… 부분)", 3500);
      if (v === cur) return toast("바뀐 게 없어요");
      const save = async (close) => {
        const { error } = await sb.rpc("set_video_playlist", { p_playlist: v });
        if (error) throw new Error(/function|schema cache/i.test(error.message) ? "migration_047을 먼저 실행해 주세요" : error.message);
        close?.(); toast(v ? "재생목록을 저장했어요 · 다음 정시부터 처음부터 읽어요" : "재생목록을 비웠어요 · 이제 확인하지 않아요", 4000); after();
      };
      modal({ title: v ? "재생목록 바꾸기" : "재생목록 비우기", confirmLabel: v ? "바꾸기" : "비우기",
        body: `<p class="x-m0">${v ? "다음 정시부터 새 재생목록을 처음부터 읽어서 콘티에 붙여요." : "새벽 확인을 멈춰요."} 이미 연결된 영상 · 곡 시간은 그대로 남아요.</p>`,
        onConfirm: save });
    };
  }
  async function worshipImpact(key, off) {   // 4.2.16 찬양 안 스위치
    const c = WSW[key], nm = `${c.name}${eul(c.name)}`, L = [];
    const N = (k) => NOTIFY_NAME[k];
    if (key === "worship.backup") {
      if (!off) return [{ title: `${nm} 다시 쓸까요?`, lines: ["찬양 탭 '백업찬양' 칸 · 악보 보기와 예배 순서의 백업찬양 칸 · 기도회(함께 넘기기)가 다시 보여요", "관리 찬양 › 곡에 악보집 칸이 다시 보여요",
        `알림 '${N("backup_pick")}' · '${N("backup_edit")}'이 다시 켜져요 (알림마다 켜고 끈 설정은 그대로)`, "악보집 · 직접 더한 곡 · 후보는 그대로예요"] }];
      const [book, cust, live] = await Promise.all([
        headCount(sb.from("backup_songs").select("id", { count: "exact", head: true }).not("book_id", "is", null).eq("hidden", false)),
        headCount(sb.from("backup_songs").select("id", { count: "exact", head: true }).is("book_id", null).eq("hidden", false)),
        sb.rpc("backup_state_live").then((r) => r.data, () => null),
      ]);
      if (live?.active) L.push("<b>지금 기도회가 진행 중이에요.</b> 끄면 팀원 화면의 진행 화면이 닫혀요");
      if (book || cust) L.push(`${[book ? `악보집 곡 <b>${book}곡</b>` : "", cust ? `직접 더한 곡 <b>${cust}곡</b>` : ""].filter(Boolean).join(" · ")}은 지우지 않고 숨겨요`);
      L.push("찬양 탭 '백업찬양' 칸 · 진행 중 띠 · 악보 보기의 백업찬양 칸 · 기도회(함께 넘기기)가 빠져요");
      L.push("예배 순서에서 백업찬양 칸이 빠져요. 설정 › 예배 순서의 자리는 남겨 두어서 다시 켜면 그 자리로 와요");
      L.push("관리 찬양 › 곡의 악보집 칸이 빠져요 (예배 진행곡은 그대로)");
      L.push(`알림 '${N("backup_pick")}' · '${N("backup_edit")}'이 안 가고, 섬김이 링크에서도 빠져요`);
      if (PRODUCTS.on("worship.code")) L.push("악보집 코드도 같이 꺼진 것으로 봐요");
    } else if (key === "worship.code") {
      if (!off) return [{ title: `${nm} 다시 쓸까요?`, lines: ["찾기 · 예약 칸이 다시 '코드'가 되고, 키 · 주제 고르기 칩이 다시 보여요", "다음에 악보집을 올리면 쪽마다 첫 줄의 코드를 읽어요", "직접 더한 곡은 다시 키 · 주제로 다음 코드를 추천해요"] }];
      const book = await headCount(sb.from("backup_songs").select("id", { count: "exact", head: true }).not("book_id", "is", null).eq("hidden", false));
      if (book) L.push(`지금 악보집 곡 <b>${book}곡</b>은 지금 코드 그대로 남아요. 번호는 다음에 악보집을 올릴 때부터 붙어요`);
      L.push("다음에 악보집을 올리면 쪽마다 첫 줄을 곡 이름으로 읽고 번호(1, 2, 3 …)를 차례로 붙여요");
      L.push("찾기 · 예약 칸이 '번호'가 되고, 키 · 주제 고르기 칩이 빠져요");
      L.push("직접 더한 곡은 x1, x2 …로 붙어서 악보집 번호와 겹치지 않아요");
    } else if (key === "worship.applied") {
      if (!off) return [{ title: `${nm} 다시 쓸까요?`, lines: ["콘티 카드 · 악보 보기 · 예배 순서 · 섬김이 링크에 적용찬양이 다시 보여요", "기도회가 다시 적용찬양부터 시작해요", "기록 › 적용찬양 탭 · 관리 콘티의 '적용찬양' 단추가 다시 보여요",
        `알림 '${N("applied_up")}'이 다시 켜져요`, "올렸던 적용찬양은 그대로예요"] }];
      const n = await headCount(sb.from("applied_songs").select("id", { count: "exact", head: true }));
      if (n) L.push(`지금까지 올린 적용찬양 <b>${n}곡</b>은 지우지 않고 숨겨요`);
      L.push("콘티 카드 · 악보 보기 · 섬김이 링크에서 적용찬양이 빠져요");
      L.push("예배 순서에서 적용찬양 칸이 빠져요. 설정 › 예배 순서의 자리는 남겨 두어서 다시 켜면 그 자리로 와요");
      if (PRODUCTS.on("worship.backup")) L.push("기도회는 백업찬양부터 시작해요");
      L.push("기록 › 적용찬양 탭 · 관리 콘티의 '적용찬양' 단추가 빠져요");
      L.push(`알림 '${N("applied_up")}'이 안 가요`);
    } else {
      if (!off) return [{ title: `${nm} 다시 쓸까요?`, lines: ["재생목록 주소가 있으면 다음 새벽 5시부터 다시 확인해요", "기록 탭의 ▶ 예배 영상 · ▶ 우리 연주 · 곡 시간 '중간값'이 다시 보여요", "연결해 둔 영상은 그대로예요"] }];
      const n = await headCount(sb.from("worship_videos").select("id", { count: "exact", head: true }));
      if (n) L.push(`읽어 둔 예배 영상 <b>${n}개</b>는 지우지 않고 숨겨요`);
      L.push("매일 새벽 5시 재생목록 확인이 멈춰요. 재생목록 주소는 지우지 않아요");
      L.push("기록 탭의 ▶ 예배 영상 · ▶ 우리 연주 · 리더십 '예배 영상 연결' 목록이 빠져요");
      L.push("콘티 쓰기의 곡 시간 '중간값' 칩이 빠져요. 곡 시간은 팀 기준 → 레퍼대로 순서로 정해져요 (이미 저장된 콘티 시간은 그대로)");
    }
    L.push("지우지 않아서 다시 켜면 그대로 보여요");
    return [{ title: `${nm} 끌까요?`, lines: L }];
  }

  // ---------------------------------------------------------------- 찬양 › 콘티 (022)
  // 4.2.9 찬양 단독: 배치 없이 예배마다 인도자 지정 (섬김을 껐거나 팀 운영이 없을 때 콘티 › 다가오는 예배)
  //  예배(services)가 없으면 만들고, 인도(leader) 배치 한 줄로 저장한 뒤 공개 → 콘티 권한 · 콘티 안내 · 독촉 · 팀원 찬양 탭이 그대로 따라가요
  CONTI.pickLeader = (svc, after) => {
    const cur = (svc.lineup || []).filter((x) => x.pos === "leader" && x.member_id).map((x) => x.member_id);
    const can = (m) => m.main_position === "leader" || extrasOf(m.id).includes("leader");
    const ppl = S.members.filter((m) => m.is_active && !isObs(m)).sort((a, b) => (can(b) - can(a)) || a.name.localeCompare(b.name, "ko"));
    const opt = (m) => `<option value="${m.id}" ${cur[0] === m.id ? "selected" : ""}>${esc(m.name)}${can(m) ? "" : " (인도 포지션 아님)"}</option>`;
    const day = `${md(svc.date)} ${WK.name}`;
    modal({ step: "인도자", title: `${day} 인도자`, confirmLabel: "저장",
      body: `<label class="field"><span>인도자</span><select class="select" id="ldSel"><option value="">정하지 않음</option>${ppl.map(opt).join("")}</select></label>
        <p class="small muted x-m0">정하면 이 예배가 팀원에게 공개되고, 인도자가 콘티를 쓸 수 있어요. 콘티 안내 · 독촉 알림도 이 사람에게 가요(설정 › 알림).${cur.length > 1 ? ` 지금 인도자가 ${cur.length}명이에요 — 저장하면 한 명으로 바뀌어요.` : ""}</p>`,
      onConfirm: async (close) => {
        const id = $("#ldSel").value;
        if ((id || "") === (cur[0] || "") && cur.length <= 1) { close(); return toast("바뀐 게 없어요"); }
        try {
          let sid = svc.blank ? null : svc.id;
          if (!sid) {
            if (!id) { close(); return; }
            const { data, error } = await sb.from("services").insert({ service_date: svc.date }).select("id").single();
            if (error) throw error; sid = data.id;
          }
          { const { error } = await sb.from("assignments").delete().eq("service_id", sid).eq("position_code", "leader"); if (error) throw error; }
          if (id) {
            const { error } = await sb.from("assignments").insert({ service_id: sid, position_code: "leader", slot: 1, member_id: id, recommended: false });
            if (error) throw error;
            if (!svc.published) { const { error: e2 } = await sb.from("services").update({ status: "published", published_at: new Date().toISOString() }).eq("id", sid); if (e2) throw e2; }
          }
          close(); toast(id ? `${day} 인도자를 ${S.members.find((m) => m.id === id)?.name}(으)로 정했어요` : `${day} 인도자를 비웠어요`, 3500); after?.();
        } catch (e) { toast("저장하지 못했어요: " + (e.message || e), 4000); }
      } });
  };
  async function renderConti() {
    $("#content").innerHTML = `<div class="page-head"><h1 class="page-title">콘티</h1></div>
      <p class="lead">예배마다 인도자 · 밴드 마스터가 콘티를 쓰고 올려요. 리더십은 모든 예배의 콘티를 쓰고 고칠 수 있어요. 올리면 ${PRODUCTS.on("ops.serve") ? "그 예배 섬김자" : "팀원"}에게 알림이 가고, ${WK.name} 콘티는 기록에 쌓여요.</p>
      <div class="x-col x-g16" id="caRoot"></div>`;
    await CONTI.mountAdmin($("#caRoot"));
  }

  // ---------------------------------------------------------------- 찬양 › 기록 (021)
  async function renderHistory() {
    $("#content").innerHTML = `<div class="page-head"><h1 class="page-title">기록</h1></div>
      <p class="lead" id="hxLead">카카오톡 콘티방 기록(2022.3~)을 정리한 통계예요. 팀원도 찬양 탭에서 같은 화면을 봐요.</p><div id="hxRoot"></div>`;
    await HISTORY.mount($("#hxRoot"), { admin: true });
    // 4.5.2.1 가져온 옛 기록이 없는 팀(새 설치 · 데모)은 올린 콘티 통계로
    if (HISTORY.imported === false && $("#hxLead")) $("#hxLead").textContent = "올린 콘티를 정리한 통계예요. 팀원도 찬양 탭에서 같은 화면을 봐요.";
  }

  // ---------------------------------------------------------------- 찬양 › 곡 (021)
  const SG = { q: "", sort: "n", lim: 60 };
  async function renderSongs() {
    const [sr, D, shr] = await Promise.all([sb.from("songs").select("id, title, main_key, memo, team_sec, team_bpm, team_meter").order("title"), HISTORY.load().catch(() => null), sb.from("sheet_versions").select("song_id")]);
    const shN = {}; (shr.data || []).forEach((r) => (shN[r.song_id] = (shN[r.song_id] || 0) + 1));
    if (sr.error) { $("#content").innerHTML = `<div class="empty">곡 목록을 불러오지 못했어요. migration_020을 실행했는지 확인해 주세요.</div>`; return console.error(sr.error); }
    const stat = new Map((D?.songs || []).map((x) => [x.id, x]));
    const all = (sr.data || []).map((x) => ({ ...x, st: stat.get(x.id) || { count: 0, last: "", keys: "", link: "" } }));
    $("#content").innerHTML = `<div class="page-head"><h1 class="page-title">곡</h1>
        <div class="row"><button type="button" class="btn btn-ghost btn-sm" id="songYt">영상 길이 채우기</button><button type="button" class="btn btn-primary btn-sm" id="songAdd">곡 추가</button></div></div>
      <p class="lead">콘티에 쓰는 곡 목록이에요. 곡 이름을 누르면 악보 · 레퍼런스 · 부른 기록을 봐요. 곡 시간(팀 기준)은 콘티 RT 계산에 써요. 콘티에서 시간을 직접 고치면 그 값이 팀 기준이 돼요.</p>
      <div class="x2-6" id="songPlus"></div>
      <div class="x2-6" id="songMedley"></div>
      <div class="x2-6" id="songExtra"></div>
      <section class="panel">
        <div class="hx-fr"><input type="search" class="hx-search" id="songQ" placeholder="곡 이름 찾기 · 초성도 (ㅁㅇㅇㅇㅂ)" aria-label="곡 이름 찾기" value="${esc(SG.q)}">
          <div class="hx-seg" id="songSort">${[["n", "많이 부른 순"], ["last", "최근 순"], ["name", "가나다 순"]].map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${SG.sort === k}">${l}</button>`).join("")}</div></div>
        <div class="small muted" id="songSum"></div>
        <div class="song-wrap"><table class="hx-lead song-table"><thead><tr><th>곡</th><th>대표 키</th><th class="n">부른 횟수</th><th>마지막</th><th class="n">곡 시간</th><th class="n">악보</th><th class="wide">쓴 키</th><th class="wide">메모</th><th></th></tr></thead><tbody id="songBody"></tbody></table></div>
        <button type="button" class="hx-more" id="songMore">더 보기</button>
      </section>`;
    renderMedleys(all);
    // 023: 백업찬양 악보집 · 예배 진행곡
    if (window.BACKUP) BACKUP.mountAdmin($("#songExtra"));
    const draw = () => {
      const q = SG.q.toLowerCase().replace(/\s/g, "");
      let rows = all.filter((x) => !q || KO.match(x.title, q));
      const cmp = { n: (a, b) => b.st.count - a.st.count, last: (a, b) => (b.st.last || "").localeCompare(a.st.last || ""), name: () => 0 }[SG.sort];
      rows.sort((a, b) => cmp(a, b) || a.title.localeCompare(b.title, "ko"));
      $("#songSum").textContent = `${rows.length}곡${q ? ` · '${SG.q}'` : ""} · 전체 ${all.length}곡`;
      $("#songBody").innerHTML = rows.slice(0, SG.lim).map((x) => `<tr data-id="${x.id}">
          <td><button type="button" class="linkbtn song-name" data-detail="${x.id}">${esc(x.title)}</button>${x.st.link ? ` <a class="hx-yt" href="https://youtu.be/${esc(x.st.link)}" target="_blank" rel="noopener">▶</a>` : ""}</td>
          <td>${x.main_key ? `<span class="chip chip-violet">${esc(x.main_key)}</span>` : `<span class="muted small">—</span>`}</td>
          <td class="n">${x.st.count}</td><td class="small">${x.st.last ? x.st.last.slice(2).replace(/-/g, ".") : "—"}</td>
          <td class="n small">${x.team_sec ? `${Math.floor(x.team_sec / 60)}:${String(x.team_sec % 60).padStart(2, "0")}` : "—"}</td><td class="n small">${shN[x.id] || "—"}</td>
          <td class="wide small muted">${esc(x.st.keys || "")}</td><td class="wide small">${esc(x.memo || "")}</td>
          <td><button type="button" class="btn btn-ghost btn-sm" data-edit="${x.id}">수정</button></td></tr>`).join("")
        || `<tr><td colspan="9" class="muted">찾는 곡이 없어요.</td></tr>`;
      $("#songMore").hidden = rows.length <= SG.lim;
    };
    draw();
    $("#songQ").addEventListener("input", (e) => { SG.q = e.target.value; SG.lim = 60; draw(); });
    $("#songSort").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; SG.sort = b.dataset.v; $$("#songSort button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); draw(); });
    $("#songMore").addEventListener("click", () => { SG.lim += 100; draw(); });
    $("#songBody").addEventListener("click", (e) => {
      const b = e.target.closest("[data-edit]"); if (b) return songEdit(all.find((x) => x.id === +b.dataset.edit));
      const d = e.target.closest("[data-detail]"); if (d) CONTI.songDetail(+d.dataset.detail);
    });
    $("#songYt").addEventListener("click", async (e) => {
      const btn = e.currentTarget; btn.disabled = true; btn.textContent = "가져오는 중…";
      try { const r = await api("/api/conti", { action: "yt-fill" });
        toast(r.fetched ? `레퍼런스 영상 ${r.total}개 중 ${r.fetched}개의 길이를 가져왔어요${r.left ? ` · 남은 ${r.left}개는 한 번 더 눌러 주세요` : ""}` : `레퍼런스 영상 ${r.total}개의 길이를 이미 다 알고 있어요`, 5000); }
      catch (err) { toast(err.message, 6000); }
      btn.disabled = false; btn.textContent = "영상 길이 채우기";
    });
    $("#songAdd").addEventListener("click", () => songEdit(null));
    function songEdit(x) {
      modal({ title: x ? "곡 수정" : "곡 추가", confirmLabel: "저장",
        body: `<label class="field">곡 이름 *<input type="text" id="sgTitle" maxlength="80" value="${esc(x?.title || "")}" autocomplete="off"></label>
          <label class="field">대표 키 <span class="hint">· 비우면 가장 많이 부른 키로 보여요</span><input type="text" id="sgKey" maxlength="12" value="${esc(x?.main_key || "")}" placeholder="예: G" autocomplete="off"></label>
          <label class="field">곡 시간 (팀 기준) <span class="hint">· 4:30처럼 · 비우면 레퍼런스 영상 길이로 셈</span><input type="text" id="sgSec" maxlength="5" inputmode="numeric" value="${x?.team_sec ? `${Math.floor(x.team_sec / 60)}:${String(x.team_sec % 60).padStart(2, "0")}` : ""}" placeholder="예: 4:30" autocomplete="off"></label>
          <div class="row x2-26"><label class="field x-f1">BPM (팀 기준) <span class="hint">· 콘티에 넣으면 자동으로 채워져요</span><input type="text" id="sgBpm" maxlength="3" inputmode="numeric" value="${x?.team_bpm || ""}" placeholder="예: 72" autocomplete="off"></label>
            <label class="field x2-27">박자<select class="select" id="sgMeter">${["4/4", "3/4", "6/8", "1/4"].map((m) => `<option ${(x?.team_meter || "4/4") === m ? "selected" : ""}>${m}</option>`).join("")}</select></label></div>
          <label class="field">메모<textarea id="sgMemo" maxlength="300" rows="3" placeholder="예: 후렴 두 번 반복">${esc(x?.memo || "")}</textarea></label>
          ${x && x.st.count ? `<p class="small muted x-m0">콘티 ${x.st.count}번에 쓰인 곡이에요. 이름을 바꾸면 지난 기록에도 바뀐 이름으로 보여요.</p>` : ""}
          <span class="small bk-err" id="sgErr"></span>`,
        onConfirm: async (close) => {
          const v = { title: $("#sgTitle").value.trim(), main_key: $("#sgKey").value.trim() || null, memo: $("#sgMemo").value.trim() || null };
          if (!v.title) { $("#sgErr").textContent = "곡 이름을 적어 주세요"; return; }
          const tv = $("#sgSec").value.trim(), tm = tv.match(/^(\d{1,2}):([0-5]\d)$/);
          if (tv && !tm) { $("#sgErr").textContent = "곡 시간은 4:30처럼 적어 주세요"; return; }
          v.team_sec = tm ? +tm[1] * 60 + +tm[2] : null;
          const bv = $("#sgBpm").value.trim();
          if (bv && !(/^\d{2,3}$/.test(bv) && +bv >= 20 && +bv <= 320)) { $("#sgErr").textContent = "BPM은 20~320 사이 숫자로 적어 주세요"; return; }
          v.team_bpm = bv ? +bv : null; v.team_meter = bv ? $("#sgMeter").value : null;
          const r = x ? await sb.from("songs").update(v).eq("id", x.id) : await sb.from("songs").insert(/** @type {any} */ (v));
          if (r.error) { $("#sgErr").textContent = r.error.code === "23505" ? "같은 이름의 곡이 이미 있어요 (띄어쓰기 · 대소문자는 같게 봐요)" : "저장하지 못했어요"; return; }
          close(); HISTORY.reset(); toast(x ? "곡을 고쳤어요" : "곡을 추가했어요"); renderSongs();
        } });
    }
  }

  // =================================================================== 026: 메들리 · '+' 곡 정리 (찬양 › 곡)
  const MD = { q: "" };
  async function renderMedleys(allSongs) {
    const box = $("#songMedley"), plusBox = $("#songPlus"); if (!box) return;
    const [ml, pc] = await Promise.all([sb.rpc("medley_list"), sb.rpc("plus_song_candidates")]);
    if (ml.error) { box.innerHTML = `<section class="panel"><h2>메들리</h2><p class="small muted">메들리를 불러오지 못했어요. migration_025를 실행했는지 확인해 주세요.</p></section>`; return; }
    const list = ml.data || [], cands = (pc.data || []).filter((c) => !c.medley);
    const mm = (n) => (n ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` : "—");
    const songOpts = `<datalist id="mdSongs">${allSongs.map((x) => `<option value="${esc(x.title)}">`).join("")}</datalist>`;
    const byNorm = new Map(allSongs.map((x) => [x.title.toLowerCase().replace(/\s/g, ""), x]));
    const partHint = (t) => { const m = byNorm.get(String(t || "").toLowerCase().replace(/\s/g, "")); return m ? `<span class="chip chip-ok">있는 곡 · ${m.st?.count || 0}번</span>` : t.trim() ? `<span class="chip chip-gray">새 곡으로 만들어요</span>` : ""; };
    // '+' 곡 정리
    plusBox.innerHTML = cands.length ? `<section class="panel" id="plusCard"><h2>'+' 곡 정리 <small>${cands.length}곡 · 이름에 '+'가 있는 곡을 메들리로</small></h2>
        <p class="small muted x-m0">곡은 따로 두고(통계는 곡마다), 합친 악보 · 레퍼런스 · 곡 시간은 <b>메들리</b>로 옮겨요. 이 곡을 부른 기록은 곡마다 한 줄씩(한 번호 아래 이어서) 바뀌고, 원래 곡은 지워져요. 나눈 이름이 라이브러리 곡 이름과 같으면 그 곡으로, 아니면 새 곡으로 만들어요.</p>
        ${cands.map((c) => `<div class="plus-row" data-plus="${c.id}"><div class="plus-h"><b>${esc(c.title)}</b><span class="small muted">${c.used}번 부름${c.last ? ` · 마지막 ${c.last.slice(2).replace(/-/g, ".")}` : ""} · 악보 ${c.sheets} · 레퍼런스 ${c.refs}${c.team_sec ? ` · ${mm(c.team_sec)}` : ""}</span></div>
          <div class="plus-parts">${(c.parts || []).map((p, k) => `<label class="plus-part"><span class="n">${k + 1}</span><input class="input" list="mdSongs" data-pp="${k}" value="${esc(p.match?.title || p.title)}" aria-label="${k + 1}번째 곡"><span class="ph">${partHint(p.match?.title || p.title)}</span></label>`).join("")}</div>
          <div class="row"><button type="button" class="btn btn-primary btn-sm" data-plus-go>메들리로 정리</button><span class="small muted">메들리 이름: '${esc(c.title)}'</span></div></div>`).join("")}${songOpts}</section>` : "";
    // 메들리 목록
    const draw = () => {
      const rows = list.filter((m) => !MD.q || KO.match(m.title, MD.q) || m.songs.some((x) => KO.match(x.title, MD.q)));
      box.innerHTML = `<section class="panel" id="medleyCard"><div class="row x-sb"><h2>메들리 <small>${list.length}개 · 콘티에서 곡 찾기로 한 번에 넣어요</small></h2><button type="button" class="btn btn-soft btn-sm" data-md="new">+ 메들리 만들기</button></div>
        <div class="hx-fr"><input type="search" class="hx-search" id="mdQ" placeholder="메들리 · 곡 이름 찾기 (초성도)" value="${esc(MD.q)}" aria-label="메들리 찾기"></div>
        <div class="song-wrap"><table class="hx-lead song-table"><thead><tr><th>메들리</th><th>곡 · 키</th><th class="n">부른 횟수</th><th>마지막</th><th class="n">시간</th><th class="n">악보</th><th></th></tr></thead><tbody>
        ${rows.map((m) => `<tr data-md-id="${m.id}"><td><button type="button" class="linkbtn song-name" data-md="detail">${esc(m.title)}</button>${m.ref_yt ? ` <a class="hx-yt" href="https://youtu.be/${esc(m.ref_yt)}${m.ref_start ? `?t=${m.ref_start}` : ""}" target="_blank" rel="noopener">▶</a>` : ""}${m.from_song ? ` <span class="chip chip-gray">'+' 곡에서</span>` : ""}</td>
            <td class="small">${m.songs.map((x) => `${esc(x.title)}${x.key ? ` <b>${esc(x.key)}</b>` : ""}`).join(" + ")}</td><td class="n">${m.used || 0}</td><td class="small">${m.last ? m.last.slice(2).replace(/-/g, ".") : "—"}</td>
            <td class="n small">${mm(m.team_sec)}</td><td class="n small">${m.sheets || "—"}</td>
            <td class="ca-acts"><button type="button" class="btn btn-ghost btn-sm" data-md="edit">수정</button><button type="button" class="btn btn-ghost btn-sm" data-md="del">삭제</button></td></tr>`).join("")
          || `<tr><td colspan="7" class="muted">${list.length ? "찾는 메들리가 없어요." : "아직 메들리가 없어요. 콘티에서 '앞 곡에 이어서'로 묶고 '메들리로 저장'하거나 여기서 만들어요."}</td></tr>`}</tbody></table></div>${cands.length ? "" : songOpts}</section>`;
    };
    draw();
    box.oninput = (e) => { if (e.target.id === "mdQ") { MD.q = e.target.value; const pos = e.target.selectionStart; draw(); const i = $("#mdQ"); i.focus(); i.setSelectionRange(pos, pos); } };
    plusBox.oninput = (e) => { const inp = e.target.closest("[data-pp]"); if (inp) inp.parentElement.querySelector(".ph").innerHTML = partHint(inp.value); };
    plusBox.onclick = async (e) => {
      const go = e.target.closest("[data-plus-go]"); if (!go) return;
      const row = go.closest("[data-plus]"), c = cands.find((x) => x.id === +row.dataset.plus);
      const parts = [...row.querySelectorAll("[data-pp]")].map((i) => i.value.trim()).filter(Boolean);
      if (parts.length < 2) return toast("곡을 2곡 이상 적어 주세요");
      const body = parts.map((t) => { const m = byNorm.get(t.toLowerCase().replace(/\s/g, "")); return m ? { song_id: m.id } : { title: t }; });
      modal({ title: `'${c.title}' 메들리로 정리`, confirmLabel: "정리하기",
        body: `<p class="x-m0">${parts.map((t, k) => `${k + 1}. <b>${esc(t)}</b> ${body[k].song_id ? "(있는 곡)" : "(새 곡)"}`).join("<br>")}</p>
          <ul class="small" style="margin:0;padding-left:18px"><li>메들리 '${esc(c.title)}'를 만들고 악보 ${c.sheets}개 · 레퍼런스 · 곡 시간을 옮겨요</li><li>부른 기록 ${c.used}번은 곡마다 한 줄씩 바뀌어 곡별 통계에 들어가요</li><li>원래 곡 '${esc(c.title)}'은 지워요 (되돌리기 어려워요)</li></ul>`,
        onConfirm: async (close) => {
          const { data, error } = await sb.rpc("convert_plus_song", { p_song: c.id, p_parts: body });
          if (error) throw new Error(error.message || "정리하지 못했어요");
          close(); HISTORY.reset(); toast(`'${data.title}'를 메들리로 정리했어요 · 콘티 ${data.contis}개의 기록을 곡마다 나눴어요`, 4500); renderSongs();
        } });
    };
    box.onclick = async (e) => {
      const b = e.target.closest("[data-md]"); if (!b) return;
      const m = list.find((x) => x.id === +b.closest("[data-md-id]")?.dataset.mdId);
      if (b.dataset.md === "detail") return CONTI.medleyDetail(m.id);
      if (b.dataset.md === "del") {
        modal({ title: `메들리 '${m.title}' 삭제`, confirmLabel: "삭제", danger: true,
          body: `<p class="x-m0">메들리만 지워요. 곡 · 부른 기록은 그대로 남고, 메들리 악보 ${m.sheets || 0}개는 첫 곡 악보로 돌아가요.</p>`,
          onConfirm: async (close) => { const { error } = await sb.rpc("delete_medley", { p_id: m.id }); if (error) throw new Error(error.message); close(); toast("메들리를 지웠어요"); renderSongs(); } });
        return;
      }
      if (b.dataset.md === "edit" || b.dataset.md === "new") return medleyEdit(m || null);
    };
    function medleyEdit(m) {
      const rows = m ? m.songs.map((x) => ({ title: x.title, key: x.key || "" })) : [{ title: "", key: "" }, { title: "", key: "" }];
      const ref = m?.ref_yt ? `https://youtu.be/${m.ref_yt}${m.ref_start ? `?t=${m.ref_start}` : ""}` : "";
      const songRows = () => rows.map((r, k) => `<div class="row md-srow" data-k="${k}"><span class="small" style="width:18px;font-weight:600">${k + 1}</span><input class="input" list="mdSongs" data-mf="title" value="${esc(r.title)}" placeholder="곡 이름" style="flex:1"><input class="input x2-51" data-mf="key" value="${esc(r.key)}" placeholder="키" maxlength="12">${rows.length > 2 ? `<button type="button" class="btn btn-ghost btn-sm" data-mf="rm">빼기</button>` : ""}</div>`).join("");
      modal({ title: m ? "메들리 수정" : "메들리 만들기", confirmLabel: "저장", wide: true,
        body: `<label class="field">메들리 이름 <span class="hint">· 비우면 '곡 + 곡'</span><input class="input" id="mdTitle" maxlength="120" value="${esc(m?.title || "")}"></label>
          <div class="field">곡 · 키 <span class="hint">· 라이브러리에 있는 곡 이름으로 (없으면 저장하지 않아요)</span><div class="x-col x-g6" id="mdRows">${songRows()}</div>
            <button type="button" class="btn btn-ghost btn-sm x-ss" data-mf="add">+ 곡 추가</button></div>
          <label class="field">레퍼런스 영상<input class="input" id="mdRef" value="${esc(ref)}" placeholder="유튜브 주소"></label>
          <label class="field">메들리 전체 시간 <span class="hint">· 4:30처럼 · 콘티 예상 RT에 이 시간 하나로</span><input class="input" id="mdSec" value="${m?.team_sec ? mm(m.team_sec) : ""}" inputmode="numeric" maxlength="5"></label>
          ${songOpts}<span class="small bk-err" id="mdErr"></span>`,
        onInput: (e) => {
          if (!e) return;
          const t = e.target, row = t.closest?.(".md-srow");
          if (e.type === "input" && row) rows[+row.dataset.k][t.dataset.mf] = t.value;
          if (e.type === "click" && t.dataset?.mf === "add" && rows.length < 8) { rows.push({ title: "", key: "" }); $("#mdRows").innerHTML = songRows(); }
          if (e.type === "click" && t.dataset?.mf === "rm" && row) { rows.splice(+row.dataset.k, 1); $("#mdRows").innerHTML = songRows(); }
        },
        onConfirm: async (close) => {
          const err = (t) => { $("#mdErr").textContent = t; };
          const songs = [];
          for (const r of rows) { if (!r.title.trim()) continue; const so = byNorm.get(r.title.toLowerCase().replace(/\s/g, "")); if (!so) return err(`'${r.title}'은 곡 라이브러리에 없어요. 먼저 곡을 추가해 주세요.`); songs.push({ song_id: so.id, key: r.key.trim() || null }); }
          if (songs.length < 2) return err("곡을 2곡 이상 넣어 주세요");
          const rv = $("#mdRef").value.trim(), yt = rv.match(/(?:youtu\.be\/|v=|shorts\/|live\/)([A-Za-z0-9_-]{11})/)?.[1] || null;
          if (rv && !yt) return err("유튜브 주소를 확인해 주세요");
          const tv = $("#mdSec").value.trim(), tm = tv.match(/^(\d{1,2}):([0-5]\d)$/);
          if (tv && !tm) return err("시간은 4:30처럼 적어 주세요");
          const { error } = await sb.rpc("save_medley", { p_id: m?.id || null, p_service: null, p_data: { title: $("#mdTitle").value.trim(), songs, ref_yt: yt, ref_start: yt ? +(rv.match(/[?&]t=(\d+)/)?.[1] || 0) : null, team_sec: tm ? +tm[1] * 60 + +tm[2] : null } });
          if (error) return err(error.message || "저장하지 못했어요");
          close(); toast(m ? "메들리를 고쳤어요" : "메들리를 만들었어요"); renderSongs();
        } });
    }
  }


  // 4.2.13 ~ 4.2.16 제품 안 스위치 글 (4.3.1: 틀은 바탕 AD.sw — 여기는 제품마다 설명만)
  const WSW = {   // 4.3.5 찬양 스위치 글 (사람 것은 SW_TEXT)
    // 4.2.16 찬양 안 스위치
    "worship.backup": { id: "bkOnCard", name: "백업찬양", desc: "인도자가 악보집에서 후보를 골라 두고, 기도회 때 넘기면 팀원 모두의 악보가 같이 넘어가요(함께 넘기기)." },
    "worship.code": { id: "codeOnCard", name: "악보집 코드", desc: "악보집 쪽마다 첫 줄의 코드(키 · 주제 · 번호, 예: g40)로 곡을 찾고 예약해요. 안 쓰면 쪽마다 첫 줄을 곡 이름으로 읽고 번호(1, 2, 3 …)를 차례로 붙여요.", tail: "지금 악보집 곡의 코드는 그대로 남아요." },
    "worship.applied": { id: "apOnCard", name: "적용찬양", desc: "예배마다 교역자가 정해 준 곡을 사진으로 올려 콘티 다음에 이어 봐요. 기도회도 적용찬양부터 시작해요." },
    "worship.video": { id: "vidOnCard", name: "예배 영상 연결", desc: "YouTube 재생목록의 예배 영상을 매일 새벽 그 주 콘티에 붙이고, 영상에서 잰 곡 시간(중간값)을 곡 시간 기준으로 써요." },
  };
  // 찬양
  AD.setCat({ key: "worship", name: "찬양", at: 30, product: "worship" });
  swOf("worship", 10, "worship.backup", WSW["worship.backup"], worshipImpact, { saved: () => window.HISTORY?.reset?.() });   // 4.2.16 기록(영상 · 적용찬양)을 다시 읽게
  swOf("worship", 20, "worship.code", WSW["worship.code"], worshipImpact, { adv: true, on: () => PRODUCTS.on("worship.backup"), saved: () => window.HISTORY?.reset?.() });   // 악보집 코드는 백업찬양을 쓸 때만
  // 4.3.4.2 백업찬양 주제 (코드 둘째 자리 숫자 1 ~ 9의 이름) — 악보집이 없을 때 · 새 악보집의 처음 값. 공개판 기본은 비어 있음
  AD.card("bkTopicCard", { adv: true, cat: "worship", at: 25, name: "백업찬양 주제", on: () => PRODUCTS.on("worship.backup") && PRODUCTS.on("worship.code"),
    prep: async (c) => {
      const [ts, bk] = await Promise.all([sb.from("team_settings").select("conti").eq("id", 1).maybeSingle(), sb.from("backup_books").select("label, topics").eq("active", true).maybeSingle()]);
      c.conti = ts.data?.conti || {}; c.book = bk.data || null;
    },
    html: (c) => {
      const T = c.conti.backup_topics || {}, BT = c.book?.topics || {};
      return `
      <section class="card bordered x-col x-g12" id="bkTopicCard">
        <h2 class="x-h">백업찬양 주제</h2>
        <p class="small muted x-m0">코드 둘째 자리 숫자(예: g<b>4</b>0의 4)의 이름이에요. 악보집 없이 곡을 직접 더할 때 쓰고, 새 악보집을 올릴 때 처음 값으로 채워요. 비운 번호는 안 써요.</p>
        ${c.book ? `<p class="small muted x-m0">지금 악보집(${esc(c.book.label)})은 올릴 때 정한 주제를 써요${Object.keys(BT).length ? ` — ${Object.entries(BT).map(([k, v]) => `${esc(k)} ${esc(v)}`).join(" · ")}` : ""}</p>` : ""}
        <div class="bi-topics">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => `<label><b>${k}</b><input class="input" data-bkt="${k}" value="${esc(T[k] || "")}" maxlength="20" aria-label="주제 ${k}"></label>`).join("")}</div>
        <button type="button" class="btn btn-primary btn-sm x-ss" id="bktSave">저장</button>
      </section>
`; },
    bind: (c) => {
      $("#bktSave").onclick = async () => {
        const T = {}; $$("#bkTopicCard [data-bkt]").forEach((x) => { const v = x.value.trim(); if (v) T[x.dataset.bkt] = v; });
        const { data: ts } = await sb.from("team_settings").select("conti").eq("id", 1).maybeSingle();
        const { error } = await sb.from("team_settings").update({ conti: { .../** @type {any} */ (ts?.conti || {}), backup_topics: T } }).eq("id", 1);
        if (error) return toast("저장하지 못했어요");
        await window.loadSettings?.(true); toast("백업찬양 주제를 저장했어요"); c.after?.();
      };
    } });
  swOf("worship", 30, "worship.applied", WSW["worship.applied"], worshipImpact, { saved: () => window.HISTORY?.reset?.() });
  AD.card("procCard", { adv: true, cat: "worship", at: 40, name: "예배 순서",
    html: (c) => { return `
      <section class="card bordered x-col x-g14" id="procCard">
        <h2 class="x-h">예배 순서</h2>
        <p class="small muted x-m0">예배 진행곡 종류와 기본 순서예요. 곡은 찬양 › 진행곡에서 올려요. 예배마다 순서는 콘티의 '순서 · 특별순서'에서 따로 바꿀 수 있어요(바꾸지 않은 예배는 이 기본 순서). 특별순서는 기본 순서 맨 끝 칸 앞에 들어가요.</p>
        <div id="procBody" style="display:flex;flex-wrap:wrap;gap:22px 32px;align-items:flex-start"></div>
        <button type="button" class="btn btn-primary btn-sm x-ss" id="pkSave">저장</button>
      </section>
`; },
    bind: (c) => {
    bindProcs();
    }, });
  AD.card("contiCard", { adv: true, cat: "worship", at: 50, name: "콘티 기본값", html: () => `<div id="contiSetBox">${UI.skel(1, 2)}</div>`,   // 4.2.7.1 원래 화면의 그리는 함수를 그대로 씀 (상자만 여기)
    bind: (c) => CONTI.mountDefaults($("#contiSetBox"), { after: c.after }) });
  swOf("worship", 60, "worship.video", WSW["worship.video"], worshipImpact, { adv: true, saved: () => window.HISTORY?.reset?.() });
  AD.card("ytCard", { adv: true, cat: "worship", at: 70, name: "예배 영상 재생목록", on: () => PRODUCTS.on("worship.video"),   // 4.2.16 재생목록 주소는 예배 영상 연결을 쓸 때만 (주소는 지우지 않아요)
    prep: async (c) => { c.yt = await sb.from("video_sync").select("*").eq("id", 1).maybeSingle(); }, html: (c) => ytHTML(c.yt), bind: (c) => bindYt(c.yt, c.after) });
  // ---- 찬양
  AD.dash({ product: "worship", on: () => !PRODUCTS.on("ops.serve"), at: 20, todo: (d, item) => {   // 4.2.9 찬양 단독: 다가오는 예배 인도자를 아직 안 정했으면 할 일
    const todos = [];
    d.suns.forEach((sun) => {
      const s = d.services.find((x) => x.service_date === sun && !x.ministry_id);
      if (!s || s.status !== "published" || !(s.assignments || []).some((a) => a.position_code === "leader")) todos.push(item("", `${md(sun)} ${WK.name} 인도자 정하기`, "콘티를 쓸 사람", "#conti", ""));
    });
    return { todos };
  } });
  AD.dash({ product: "worship", at: 20,
    load2: async (d) => { d.conti = null; if (d.svc) { try { d.conti = await CONTI.loadOne(d.svc.id); } catch {} } },
    step: (d, stp) => {
      const { svc, sun, conti } = d;
      const sl = conti?.setlist, leaders = (conti?.lineup || []).filter((x) => x.pos === "leader").map((x) => x.name);
      const at = sl?.published_at || sl?.updated_at;
      const ct = !svc ? ["예배 없음", "", "", "#conti", ""]
        : sl?.status === "published" ? ["올라옴", `${at ? md(at.slice(0, 10)) + " " + at.slice(11, 16) + " · " : ""}${leaders.length ? `인도 ${leaders.join(", ")} · ` : ""}${(sl.items || []).length}곡${sl.changes ? " · 수정됨" : ""}`, "ok", "#conti", ""]
        : sl ? ["임시 저장만", `${leaders.length ? `인도 ${leaders.join(", ")}` : "아직 안 올라옴"}${conti?.deadline ? ` · 마감 ${md(conti.deadline.slice(0, 10))}` : ""}`, "wait", "#conti", ""]
        : ["아직", `${leaders.length ? `인도 ${leaders.join(", ")}` : "인도자 미정"}${conti?.deadline ? ` · 마감 ${md(conti.deadline.slice(0, 10))}` : ""}`, "wait", "#conti", ""];
      setNavSub("conti", `${md(sun)} ${ct[0]}`);
      return stp("콘티", ct);
    } });
  // 찬양
  AD.menu("worship", "conti", "콘티", { at: 10, sub: () => "이번 주 · 지난 콘티" });
  AD.menu("worship", "songs", "곡", { at: 20, sub: () => "곡 · 메들리 · 진행곡" });
  AD.menu("worship", "history", "기록", { at: 30, sub: () => "통계 · 곡 · 콘티" });
  AD.page("conti", renderConti);
  AD.live(["conti"], CONTI.LIVE_TABLES.concat(["assignments"]));   // 4.3.5.2 콘티 줄의 인도자 = 배치 'leader'
  AD.live(["songs"], ["songs", "song_refs", "song_aliases", "medleys", "medley_songs", "sheet_versions", "proc_kinds"]);
  AD.page("songs", renderSongs);
  AD.page("history", renderHistory);

  // 4.6.2 업무 도우미 · 둘러보기 (글은 help/tasks.json)
  AD.task({ id: "task.first-conti", product: "worship", done: async () => ((await sb.from("setlists").select("id", { count: "exact", head: true }).eq("status", "published")).count || 0) > 0 });
  AD.task({ id: "task.conti-playlist", product: "worship" });
  AD.task({ id: "task.drive-copy", product: "worship" });
  AD.tour("conti", [
    { sel: "#content .page-head", text: "콘티 관리예요. 다가오는 예배마다 콘티를 쓰고 올려요." },
    { sel: "#content [role=tablist], #content .segbar, #content .tabs", text: "다가오는 예배 · 지난 예배 · 섬김이 링크를 여기서 바꿔요." },
    { sel: "#content .cw-row, #content .svc-row, #content .card", text: "예배를 누르면 콘티 쓰기가 열려요. 올리면 그 예배에 서는 팀원에게 알림이 가요." },
  ]);
})();
