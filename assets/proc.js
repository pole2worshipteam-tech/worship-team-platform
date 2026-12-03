// v40: 예배 진행곡 종류 · 기본 예배 순서 — 화면 쪽 한 곳 (conti.js · backup.js · share.js가 같이 써요)
//  · 값은 DB: proc_kinds(code · name · tag · rule · sort_order · active) · team_settings.flow_default
//    rule: always(늘) · occasion(정기 특별순서 때만 — proc_kinds.occasion, 예: 성찬 찬양) · toggle(예배마다 켜고 끔 — services.entrance_on, 예: 등단송)
//  · v41.1: 정기 특별순서 occasions(code · name · rule 주기) — 그 예배에 있는지는 서버가 svc.occasions(code 목록)로 보내요
//    (예전 서버 값: svc.communion = 특별순서가 하나라도 있음)
//  · 팀원 · 관리 화면은 common.js loadSettings가, 섬김이 링크는 share.js가 서버에서 받은 값으로 PROCK.set(...)을 불러요
//  · PROC · ORDER · FLOW_DEF는 같은 객체를 비우고 다시 채워요 (먼저 받아 둔 쪽도 새 값을 봐요)
(function () {
  // 설정이 없을 때 (migration_039 전 · 공개판 새 설치) — 중립 값
  const DEFAULT_KINDS = [
    { code: "offering", name: "봉헌송", tag: "봉헌", rule: "always", sort_order: 1, active: true },
    { code: "benediction", name: "축도송", tag: "축도", rule: "always", sort_order: 2, active: true },
  ];
  const GROUPS = ["conti", "applied", "backup"];   // 순서에 늘 들어가는 묶음 (이름은 화면에서)
  // 4.2.16 묶음 스위치 — 꺼진 묶음은 예배 순서(flowNorm)에서 빠져요. 기본 순서(FLOW_DEF · flow_default)에는 자리를 그대로 남겨요(다시 켜면 그 자리)
  const GROUP_SW = { applied: "worship.applied", backup: "worship.backup" };
  const groupOn = (k) => !GROUP_SW[k] || window.PRODUCTS?.on?.(GROUP_SW[k]) !== false;
  const P = {
    rows: [],
    PROC: {},        // code → [이름, 짧게]
    ORDER: [],       // 진행곡 순서 (sort_order)
    FLOW_DEF: [],    // 기본 예배 순서: conti · applied · backup · 진행곡 code
    GROUPS,
    groupOn,
    DEFAULT_KINDS,
    OCC: [],         // 정기 특별순서 [{code, name, rule}]
    set(kinds, flow, occ) {
      if (occ !== undefined) P.OCC.splice(0, P.OCC.length, ...(occ || []).filter((o) => o.active !== false).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)));
      const rows = (kinds && kinds.length ? kinds : DEFAULT_KINDS).filter((k) => k.active !== false)
        .slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || String(a.code).localeCompare(String(b.code)));
      P.rows = rows;
      for (const k of Object.keys(P.PROC)) delete P.PROC[k];
      rows.forEach((r) => { P.PROC[r.code] = [r.name, r.tag || r.name]; });
      P.ORDER.splice(0, P.ORDER.length, ...rows.map((r) => r.code));
      const valid = new Set([...GROUPS, ...P.ORDER]);
      const base = (flow && flow.length ? flow : [...GROUPS, ...P.ORDER]).filter((k, i, a) => valid.has(k) && a.indexOf(k) === i);
      // 목록엔 있는데 순서에 없는 것은 뒤에 (묶음은 앞쪽 규칙대로, 진행곡은 맨 뒤)
      [...GROUPS, ...P.ORDER].forEach((k) => { if (!base.includes(k)) base.push(k); });
      P.FLOW_DEF.splice(0, P.FLOW_DEF.length, ...base);
      return P;
    },
    rule: (k) => { const r = P.rows.find((x) => x.code === k)?.rule || "always"; return r === "communion" ? "occasion" : r; },
    occOf: (k) => P.rows.find((x) => x.code === k)?.occasion || (P.rows.find((x) => x.code === k)?.rule === "communion" ? "communion" : null),
    occName: (c) => P.OCC.find((o) => o.code === c)?.name || (c === "communion" ? "성찬식" : c),
    // 그 예배의 특별순서 code 목록 (예전 서버 값이면 communion 하나로)
    occs: (svc) => (Array.isArray(svc?.occasions) ? svc.occasions : svc?.communion ? [P.OCC[0]?.code || "communion"] : []),
    // '성찬식 주일' 같은 글자 — 특별순서가 없으면 ""
    occText: (svc) => { const n = P.occs(svc).map(P.occName); return n.length ? `${n.join(" · ")} ${window.WK?.name || "주일"}` : ""; },
    name: (k) => P.PROC[k]?.[0] || k,
    tag: (k) => P.PROC[k]?.[1] || k,
    // 이 예배에 쓰는지 (svc.communion · svc.entrance는 서버가 정해 보냄)
    on: (k, svc) => { const r = P.rule(k); return r === "occasion" ? P.occs(svc).includes(P.occOf(k)) : r === "toggle" ? !!svc?.entrance : true; },
    // 예배마다 켜고 끄는 종류 (등단송) — 첫 번째
    toggleKind: () => P.rows.find((r) => r.rule === "toggle")?.code || null,
    // 특별순서가 기본으로 들어갈 자리: 기본 순서 맨 끝 칸 앞 (○○ = 축도송 앞)
    extraAnchor: () => P.FLOW_DEF[P.FLOW_DEF.length - 1] || null,
    // 029 규칙: 저장한 순서에서 모르는 것 빼고, 빠진 기본 칸은 앞 칸 뒤에 끼우고, 특별순서는 anchor 앞에
    flowNorm(stored, extraIds) {
      const D = P.FLOW_DEF, ids = new Set((extraIds || []).map(Number));
      const f = (stored || []).filter((k, i, a) => a.indexOf(k) === i && (D.includes(k) || (/^x:\d+$/.test(k) && ids.has(+k.slice(2)))));
      D.forEach((k, i) => {
        if (f.includes(k)) return;
        let at = 0; for (let j = i - 1; j >= 0; j--) { const p = f.indexOf(D[j]); if (p >= 0) { at = p + 1; break; } }
        f.splice(at, 0, k);
      });
      const an = P.extraAnchor();
      [...ids].forEach((id) => { if (!f.includes(`x:${id}`)) { const b = an && !GROUPS.includes(an) ? f.indexOf(an) : -1; f.splice(b >= 0 ? b : f.length, 0, `x:${id}`); } });
      return f.filter(groupOn);   // 4.2.16 꺼진 묶음(적용찬양 · 백업찬양)은 빼요
    },
  };
  // 주기 규칙 (SQL rule_hits와 같은 규칙) — d = 예배 날짜 'YYYY-MM-DD'
  P.hits = (r, d) => {
    if (!r) return false;
    const day = +d.slice(8, 10), mon = +d.slice(5, 7), ms = (x) => Date.parse(x + "T00:00:00Z");
    if (r.type === "weekly") return true;
    if (r.type === "every") { const diff = Math.round((ms(d) - ms(r.from)) / 864e5); if (diff % 7) return false; const w = diff / 7; return ((w % r.n) + r.n) % r.n === 0; }
    if (r.type === "monthly") {
      if (Array.isArray(r.months) && !r.months.includes(mon)) return false;
      const nth = Math.floor((day - 1) / 7) + 1, last = +new Date(ms(d) + 7 * 864e5).toISOString().slice(5, 7) !== mon;
      return r.weeks.includes(nth) || (r.weeks.includes(-1) && last);
    }
    if (r.type === "dates") return (r.dates || []).includes(d);
    return false;
  };
  // 사람이 읽는 주기
  P.ruleText = (r) => {
    if (!r) return "";
    if (r.type === "weekly") return "매주";
    if (r.type === "every") return `${r.n}주마다 (${+r.from.slice(5, 7)}/${+r.from.slice(8, 10)}부터)`;
    if (r.type === "monthly") { const w = r.weeks.map((x) => (x === -1 ? "마지막" : ["첫째", "둘째", "셋째", "넷째", "다섯째"][x - 1])).join(" · ");
      return `${Array.isArray(r.months) && r.months.length < 12 ? r.months.join(" · ") + "월 " : "매월 "}${w} 주`; }
    if (r.type === "dates") return `${(r.dates || []).length}번 (날짜 지정)`;
    return "";
  };
  P.set(null, null);
  window.PROCK = P;
})();
