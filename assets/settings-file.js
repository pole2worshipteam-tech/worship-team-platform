// 4.5.1.3 설정 파일 (형식 worship-team-settings · 판 1) — 앱 빌더 · 설정 › 데이터가 같이 써요
//   SETTINGS_FILE.build(sb, meta) → 파일 객체 · .download(obj) · .read(file) → 객체(형식 확인) · .summary(obj) → [[이름, 개수]]
//   넣는 것: 팀 설정 · 포지션 · 직책 · 정기 활동 · 특별순서 · 예배 순서 종류 · 알림 설정 · 안내 문구 · 평가 항목 · 서약서(쓰는 판) · 공고(전형 · 질문 · 단계 평가표)
//   빼는 것: 사람 · 지원서 · 기록 · 곡 · 악보 · 재생목록 · 비밀 값 — 가져오기는 supabase import_settings (migration_063, 새 설치에서만)
(function () {
  const FORMAT = "worship-team-settings", VERSION = 1;
  const TABLES = [
    { key: "team_settings", name: "팀 설정", one: true },
    { key: "positions", name: "포지션", order: "sort_order" },
    { key: "role_titles", name: "직책", order: "sort_order" },
    { key: "activity_types", name: "정기 활동", order: "sort_order" },
    { key: "occasions", name: "특별순서", order: "sort_order" },
    { key: "proc_kinds", name: "예배 순서 종류", order: "sort_order" },
    { key: "notify_settings", name: "알림 설정", order: "kind" },
    { key: "message_templates", name: "안내 문구", order: "sort_order" },
    { key: "eval_items", name: "평가 항목", order: "sort_order" },
    { key: "pledge_versions", name: "서약서", where: (q) => q.eq("is_active", true) },
    { key: "postings", name: "공고", order: "sort_order" },
    { key: "posting_stages", name: "전형 단계", order: "sort_order" },
    { key: "posting_questions", name: "신청서 질문", order: "sort_order" },
    { key: "stage_eval_items", name: "단계 평가표", order: "sort_order" },
  ];
  const DROP = ["created_at", "updated_at"];
  const clean = (key, r) => {
    const o = { ...r };
    DROP.forEach((k) => delete o[k]);
    if (key === "team_settings") delete o.id;
    if (key === "pledge_versions") delete o.id;
    if (key === "postings") o.copied_from = null;   // 다른 공고를 가리키면 넣는 순서가 꼬여요
    if (key === "team_settings" && o.features) { const f = { ...o.features }; Object.keys(f).filter((k) => k.endsWith("_auto")).forEach((k) => { delete f[k]; delete f[k.slice(0, -5)]; }); o.features = f; }   // 자동으로 끈 섬김은 그 사이트 사정
    return o;
  };
  async function build(sb, meta = {}) {
    const tables = {};
    for (const t of TABLES) {
      let q = sb.from(t.key).select("*");
      if (t.where) q = t.where(q);
      if (t.order) q = q.order(t.order);
      const { data, error } = t.one ? await q.eq("id", 1).maybeSingle() : await q;
      if (error) throw new Error(`${t.name}을 읽지 못했어요: ${error.message}`);
      tables[t.key] = t.one ? (data ? clean(t.key, data) : null) : (data || []).map((r) => clean(t.key, r));
    }
    return { format: FORMAT, version: VERSION, exported_at: new Date().toISOString(), ...meta, tables };
  }
  function summary(obj) {
    const t = obj?.tables || {};
    return TABLES.filter((x) => t[x.key] != null).map((x) => /** @type {[string, number]} */ ([x.name, x.one ? 1 : (t[x.key] || []).length]));
  }
  function check(obj) {
    if (!obj || obj.format !== FORMAT) throw new Error("설정 파일이 아니에요");
    if (+obj.version !== VERSION) throw new Error(`이 사이트가 모르는 설정 파일 판이에요 (판 ${obj.version})`);
    if (!obj.tables || typeof obj.tables !== "object") throw new Error("설정 파일에 표가 없어요");
    return obj;
  }
  async function read(file) {
    let obj; try { obj = JSON.parse(await file.text()); } catch { throw new Error("JSON 파일을 읽지 못했어요"); }
    return check(obj);
  }
  function download(obj, name = "team-settings.json") { save(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }), name); }
  function save(blob, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }
  window.SETTINGS_FILE = { FORMAT, VERSION, TABLES, build, summary, check, read, download, save };
})();
