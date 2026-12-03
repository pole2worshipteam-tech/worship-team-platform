// v42.1 바꾸기 전 영향 미리 보기 — 규칙을 바꾸면 저장 전에 '무엇이 달라지나'를 숫자 · 날짜로 (읽기만, DB는 안 바꿔요)
//  · 쓰는 곳: 설정 › 예배 순서(정기 특별순서 · 진행곡 쓰는 때) · 설정 › 정기 활동(요일 · 주기 · 대상 · 응답 · 배치 조건 · 빼기)
//    v42.2 모듈 끄기 확인 창도 같은 틀(IMPACT.html + admin.js impactConfirm)을 써요
//  · 범위: 오늘 ~ 다음 달 끝 (날짜 · 배치 조건) · 이미 받은 응답은 오늘 이후 전부
//  · 덩어리(block) = { title, lines: [html] } — 아무 덩어리도 없으면 확인 창 없이 바로 저장
(function () {
  const JO = { 을: ["을", "를"], 이: ["이", "가"], 은: ["은", "는"], 과: ["과", "와"], 으로: ["으로", "로"] };
  const josa = (w, jo) => {
    const ch = w.charCodeAt(w.length - 1) - 0xac00, jong = ch >= 0 && ch <= 11171 ? ch % 28 : (/[0-9a-z]$/i.test(w) ? 1 : 0);
    const [a, b] = JO[jo];
    return w + (jo === "으로" ? (jong && jong !== 8 ? a : b) : jong ? a : b);
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const mds = (ds, cap = 8) => (ds.length ? ds.slice(0, cap).map(md).join(" · ") + (ds.length > cap ? ` 외 ${ds.length - cap}` : "") : "없음");
  const monthsOf = (ds) => [...new Set(ds.map((d) => +d.slice(5, 7)))].map((m) => `${m}월`).join(" · ");

  const I = { josa };
  // 오늘 ~ 다음 달 끝, 그 사이 예배일
  I.range = (today = todayISO()) => {
    const to = addDays(addMonths(monthOf(today), 2), -1), weeks = [];
    for (let d = nextWorship(today); d <= to; d = addDays(d, 7)) weeks.push(d);
    return { from: today, to, weeks };
  };

  // ---------------------------------------------------------------- 정기 활동
  //  r = { code, name, base, offset_days, rule, target, asks_response, serve_required } (active만)
  //  주 줄(sat) = 예배 전날 · 활동 날짜 = 예배 + offset (ACT.date와 같은 규칙)
  const aHits = (r, w) => (r.base ? true : !!PROCK.hits(r.rule || { type: "weekly" }, w));
  const aDate = (r, w) => addDays(w, r.offset_days ?? 0);
  const aDates = (r, R) => R.weeks.filter((w) => aHits(r, w)).map((w) => aDate(r, w)).filter((d) => d >= R.from);
  const asks = (r) => !!r && !r.base && !!r.asks_response;
  const needs = (r, w) => asks(r) && !!r.serve_required && aHits(r, w);
  // 그 응답(날짜)이 응답 칸에 보이는지 — 날짜가 그 활동 날짜에 맞고, 주기가 맞는 주
  const shown = (r, d) => {
    if (!asks(r)) return false;
    const w = addDays(d, -(r.offset_days ?? 0));
    return dowOf(w) === WK.dow && aHits(r, w);
  };
  // data = { avail: [{member_id, date, kind}], svcs: [{service_date, status, ministry_id}] }
  I.acts = (before, after, data = {}, R = I.range()) => {
    const out = [], avail = (data.avail || []).filter((a) => a.date >= R.from);
    const pub = new Set((data.svcs || []).filter((s) => !s.ministry_id && s.status === "published").map((s) => s.service_date));
    const codes = [...new Set([...before.map((r) => r.code), ...after.map((r) => r.code)])];
    for (const c of codes) {
      const b = before.find((r) => r.code === c) || null, a = after.find((r) => r.code === c) || null;
      const name = (a || b).name || "새 활동", L = [];
      const verb = !b ? "더하면" : !a ? "빼면" : "바꾸면";
      // ① 날짜 (새 활동은 카드에 '다음 …'이 이미 보여서 뺌)
      const db = b ? aDates(b, R) : [], da = a ? aDates(a, R) : [];
      if (b && !same(db, da)) L.push(`날짜 ${mds(db)} → <b>${mds(da)}</b>`);
      // ② 이미 받은 응답 중 숨겨지는 것
      if (b && asks(b)) {
        const hid = avail.filter((x) => x.kind === c && shown(b, x.date) && !(a && shown(a, x.date)));
        if (hid.length) {
          const ds = [...new Set(hid.map((x) => x.date))].sort(), ppl = new Set(hid.map((x) => x.member_id)).size;
          L.push(`이미 받은 ${monthsOf(ds)} 응답 <b>${hid.length}개</b>(${ppl}명)가 숨겨져요 (${mds(ds)}) — 지우지 않아서 되돌리면 다시 보여요`);
        }
      }
      // 응답 칸이 새로 생김 — 이미 응답한 사람은 그 칸이 비어 있어요
      if (asks(a) && !asks(b) && da.length) {
        const ms = new Set(da.map((d) => d.slice(0, 7)));
        const did = new Set(avail.filter((x) => x.kind === "sunday" && ms.has(x.date.slice(0, 7))).map((x) => x.member_id)).size;
        L.push(`섬김 응답에 칸이 생겨요 (${monthsOf(da)})${did ? ` — 이미 응답한 <b>${did}명</b>은 이 칸이 비어 있어요` : ""}`);
      }
      // ④ 배치 조건이 바뀌는 주
      const lost = R.weeks.filter((w) => b && needs(b, w) && !(a && needs(a, w))), got = R.weeks.filter((w) => a && needs(a, w) && !(b && needs(b, w)));
      const pubOf = (ws) => ws.filter((w) => pub.has(w));
      if (lost.length) L.push(`배치 조건: ${mds(lost)} 주는 ${esc(josa(name, "이"))} 가능하지 않아도 배치돼요`);
      if (got.length) L.push(`배치 조건: ${mds(got)} 주는 ${esc(josa(name, "이"))} 가능해야 배치돼요`);
      const pw = pubOf([...lost, ...got]).sort();
      if (pw.length) L.push(`그중 ${mds(pw)}은 배치가 이미 공유됐어요 — 배치는 그대로, 후보 경고만 달라져요`);
      // ⑤ 통계 · 기록
      if (b && a && b.base && b.offset_days !== a.offset_days) {
        L.push("응답 · 출석 기록은 그 주에 붙어 있어서 그대로예요 — 보이는 날짜만 바뀌어요");
        if (c === "meeting") L.push("불참 미리 알리기 마감도 새 날짜를 따라가요");
      }
      if (b && a && !b.base) {
        const ch = !same(b.rule, a.rule) || b.offset_days !== a.offset_days;
        if (b.target !== a.target) L.push(`출석 대상 '${b.target === "all" ? "팀원 전체" : "그 주 섬기는 사람"}' → <b>'${a.target === "all" ? "팀원 전체" : "그 주 섬기는 사람"}'</b> — ${da.length ? md(da[0]) + "부터 " : ""}출석률 분모가 바뀌어요`);
        if (ch || b.target !== a.target) L.push("지난 출석 기록 · 통계는 그대로예요");
      }
      if (b && !a) L.push("출석 기록이 있으면 지우지 않고 숨겨요 — 출석 · 통계 화면에서 빠져요");
      if (L.length) out.push({ title: `${josa(name, "을")} ${verb}`, lines: L });
    }
    return out;
  };

  // ---------------------------------------------------------------- 정기 특별순서 · 진행곡 쓰는 때
  //  st = { occs: [{code, name, rule}], kinds: [{code, name, rule, occasion}] }
  //  data = { svcs: [{id, service_date, status, ministry_id, occasions, entrance_on}], sets: [{service_id, status}] }
  const oHit = (o, d) => !!PROCK.hits(o.rule, d);
  const effOcc = (st, s) => st.occs.filter((o) => { const v = s.occasions?.[o.code]; return typeof v === "boolean" ? v : oHit(o, s.service_date); }).map((o) => o.code);
  const kOn = (k, occ, s) => (k.rule === "occasion" ? occ.includes(k.occasion) : k.rule === "toggle" ? !!s.entrance_on : true);
  I.occs = (before, after, data = {}, R = I.range()) => {
    const out = [], today = R.from;
    const svcs = (data.svcs || []).filter((s) => !s.ministry_id);
    const setPub = new Set((data.sets || []).filter((x) => x.status === "published").map((x) => x.service_id));
    const shared = (s) => s.status === "published" || setPub.has(s.id);
    const oName = (c) => (after.occs.find((o) => o.code === c) || before.occs.find((o) => o.code === c))?.name || c;
    const kName = (c) => (after.kinds.find((k) => k.code === c) || before.kinds.find((k) => k.code === c))?.name || c;
    // ① 주기 날짜 (예배마다 넣기 · 빼기와 상관없이 규칙만)
    const codes = [...new Set([...before.occs.map((o) => o.code), ...after.occs.map((o) => o.code)])];
    for (const c of codes) {
      const b = before.occs.find((o) => o.code === c), a = after.occs.find((o) => o.code === c);
      if (!b) continue;   // 새 특별순서는 카드에 '다음 …'이 이미 보여요 — 공유된 예배에 생기는 건 아래에서
      const db = R.weeks.filter((w) => oHit(b, w)), da = a ? R.weeks.filter((w) => oHit(a, w)) : [];
      if (!same(db, da) || !a) out.push({ title: `${josa(b.name, "을")} ${a ? "바꾸면" : "빼면"}`, lines: [`날짜 ${mds(db)} → <b>${mds(da)}</b>`] });
    }
    // ③ 공유된 예배(배치 · 콘티) 중 달라지는 것 · 넣기/빼기 해 둔 예배 · 지난 예배
    const diffOf = (s) => {
      const ob = effOcc(before, s), oa = effOcc(after, s);
      const kb = before.kinds.filter((k) => kOn(k, ob, s)).map((k) => k.code), ka = after.kinds.filter((k) => kOn(k, oa, s)).map((k) => k.code);
      const p = [];
      oa.filter((x) => !ob.includes(x)).forEach((x) => p.push(`${esc(oName(x))} 생김`));
      ob.filter((x) => !oa.includes(x)).forEach((x) => p.push(`${esc(oName(x))} 빠짐`));
      const kg = ka.filter((x) => !kb.includes(x) && before.kinds.some((k) => k.code === x)), kl = kb.filter((x) => !ka.includes(x) && after.kinds.some((k) => k.code === x));
      if (kg.length) p.push(`${esc(kg.map(kName).join(" · "))} 칸 생김`);
      if (kl.length) p.push(`${esc(kl.map(kName).join(" · "))} 칸 빠짐`);
      return { p, occ: !same(ob, oa) };
    };
    const fut = svcs.filter((s) => s.service_date >= today && s.service_date <= R.to && shared(s)).sort((x, y) => x.service_date.localeCompare(y.service_date));
    const L = [];
    fut.forEach((s) => { const d = diffOf(s); if (d.p.length) L.push(`<b>${md(s.service_date)}</b> ${d.p.join(" · ")}${d.occ ? " — 목표 RT도 바뀌어요" : ""}`); });
    // 넣기 · 빼기 해 둔 예배: 규칙이 바뀌어도 그대로
    const kept = svcs.filter((s) => s.service_date >= today && s.service_date <= R.to && s.occasions && Object.keys(s.occasions).some((c) => {
      const b = before.occs.find((o) => o.code === c), a = after.occs.find((o) => o.code === c);
      return b && a && oHit(b, s.service_date) !== oHit(a, s.service_date);
    })).map((s) => s.service_date).sort();
    if (kept.length) L.push(`${mds(kept)}은 콘티에서 직접 넣기 · 빼기 해 둬서 그대로예요`);
    const past = svcs.filter((s) => s.service_date < today && diffOf(s).occ).map((s) => s.service_date).sort().reverse();
    if (past.length) L.push(`지난 예배 <b>${past.length}개</b>도 새 주기로 보여요 (${mds(past, 4)}) — 곡 · 기록은 그대로`);
    if (L.length) out.push({ title: "이미 공유된 예배", lines: L });
    return out;
  };

  // ---------------------------------------------------------------- 확인 창 내용
  //  blocks 위에 lead(한 줄), 아래에 날짜가 바뀌면 ⑥ 알림 한 줄
  I.html = (blocks, { lead = "", foot = true } = {}) => {
    const dated = blocks.some((b) => b.lines.some((l) => l.startsWith("날짜 ")));
    return `<div class="x-col x-g12" style="max-height:min(60vh,440px);overflow-y:auto">
      ${lead ? `<p class="small muted x-m0">${lead}</p>` : ""}
      ${blocks.map((b) => `<div class="x-col x-g4"><b class="small">${esc(b.title)}</b>
        <ul class="small x-m0" style="padding-left:18px;line-height:1.7">${b.lines.map((l) => `<li>${l}</li>`).join("")}</ul></div>`).join("")}
      ${foot && dated ? `<p class="small muted x-m0">이미 보낸 알림 · 열려 있는 시간 투표 속 날짜는 바뀌지 않아요.</p>` : ""}</div>`;
  };
  window.IMPACT = I;
})();
