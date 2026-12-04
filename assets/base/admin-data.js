// =====================================================================
//  4.3.1 바탕 · 설정 › 데이터 — 백업 · 복원 · 비밀값 안내 · 사고 대응 안내서 · 변경 기록 · 테스트 데이터 · 초기화
// =====================================================================
(function () {
  const AD = (window.AD = window.AD || {});
  const { admins, api, fieldText, isOwner, LEVEL, loadAll, memberName, modal, ownerOf, S, TITLES } = AD;


  // ---------------------------------------------------------------- 변경 기록 (020)
  //  audit_log: 바꾼 것은 바뀐 칸만, 지운 것은 줄 전체 → '되살리기'(지운 것) · '되돌리기'(바꾼 것)
  //  그 뒤에 또 바뀐 칸이 있으면 되돌리지 않아요 (서버 restore_audit이 막음)
  const sizeText = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(b / 1024)) + "KB");
  const AUD = { group: "all", q: "", limit: 100 };
  const AUD_TBL = {
    members: "멤버 정보", member_notes: "리더십 메모", member_skills: "숙련도", member_extra_positions: "추가 포지션",
    applications: "지원서", interview_evaluations: "면접 평가", trainee_weeks: "수습 기록", trainee_postpones: "수습 미루기",
    attendance: "출석", practice_attendance: "사역 연습 출석", get team_meetings() { return `${rowDayName()} · ${ACT.n("meeting")}`; },
    assignments: "배치", services: "예배 · 배치표", guests: "객원", ministries: "사역",
    positions: "포지션 인원", team_settings: "설정", songs: "곡", forecast_exits: "이탈 가정", forecast_heirs: "승계 후보", reset: "초기화",
    // 4.6.4 기록 표 넓히기
    role_titles: "직책", occasions: "특별순서", proc_kinds: "예배 순서 종류", activity_types: "정기 활동", notify_settings: "알림 설정", message_templates: "안내 문구",
  };
  const AUD_GROUP = {
    member: ["members", "member_notes", "member_skills", "member_extra_positions", "forecast_exits", "forecast_heirs"],
    att: ["attendance", "practice_attendance", "team_meetings"],
    lineup: ["assignments", "services", "guests"],
    app: ["applications", "interview_evaluations", "trainee_weeks", "trainee_postpones"],
    set: ["positions", "team_settings", "ministries", "reset", "songs", "role_titles", "occasions", "proc_kinds", "activity_types", "notify_settings", "message_templates"],
  };
  const AUD_GROUP_NAME = { all: "전체", member: "멤버", att: "출석", lineup: "배치", app: "지원 · 수습", set: "일정 · 설정", del: "지운 것" };
  const AUD_COL = {
    name: "이름", phone: "연락처", email: "이메일", small_group: "순모임", served_since: "함께한 날", main_position: "주 포지션", gender: "성별",
    cohort: "기수", birth_date: "생년월일", gift_join: "생일선물 정산", role_title: "직책", title_until: "직책 예상 종료", role: "리더십", is_active: "활동",
    is_owner: "최상위 리더십", note: "메모", level: "숙련도", reason_tag: "사유", reason: "사유", self_reported_at: "미리 알림", meeting_status: `${ACT.n("meeting")}`,
    admin_memo: "관리자 메모", stage: "단계", interview_result: "면접 결과", get sat_attended() { return `${ACT.dc("practice")} 연습`; }, get sun_attended() { return `${WK.name} 참관`; }, leader_id: "나눔 리더",
    position_code: "포지션", slot: "자리", is_singer_leader: "싱어 리더", is_band_master: "밴드 마스터", recommended: "추천", member_id: "사람",
    base_count: "기본 인원", max_count: "최대 인원", is_recruiting: "모집 중", rec_order: "추천 기준 순서", rec_basis: "골고루 기준", forecast: "인원 전망 기준",
    practice_start: "연습 시작", practice_end: "연습 끝", get sunday_start() { return `${WK.name} 시작`; }, get sunday_end() { return `${WK.name} 끝`; }, get sat_practice_start() { return `${ACT.n("practice")} 시작`; },
    get sat_practice_end() { return `${ACT.n("practice")} 끝`; }, resend_warn_hours: "다시 보내기 경고", scores: "평가", label: "이름", start_time: "시작", end_time: "끝",
    response_open: "응답 받기", poll_open: "연습 시간 취합", response_deadline: "응답 마감", poll_deadline: "취합 마감", positions: "포지션",
    short: "줄임말", sort_order: "순서", rule: "반복", active: "씀", enabled: "켜짐", body: "내용", schedule: "보내는 때", timing: "보내는 때", rt_sec: "목표 RT", tag: "표시", occasion: "특별순서",
    title: "곡 이름", main_key: "대표 키", memo: "메모", scenario: "시나리오", out_term: "빠지는 기", back_term: "돌아오는 기", former_name: "이름", guest_id: "객원", kind: "종류",
  };
  //  되돌릴 수 있는 것 — 서버 audit_undo_ok(064)와 같게 · 4.6.4 넣은 것 빼기(INSERT)도
  const AUD_UNDO_DEL = ["member_notes", "member_skills", "member_extra_positions", "interview_evaluations", "trainee_postpones", "attendance", "practice_attendance", "assignments", "forecast_exits", "forecast_heirs", "proc_kinds", "message_templates"];
  const AUD_UNDO_INS = ["member_notes", "member_skills", "member_extra_positions", "trainee_postpones", "attendance", "practice_attendance", "assignments", "forecast_exits", "forecast_heirs",
    "role_titles", "occasions", "proc_kinds", "activity_types", "message_templates", "notify_settings"];
  const audWhat = (x) => {
    const r = x.old_row || x.new_row || {};
    if (x.tbl === "attendance") return `${(ACT.rows.some((x) => x.code === r.kind) && ACT.n(r.kind)) || "출석"} ${ATT[r.status] || ""}${r.status === "absent" && (r.reason_tag || r.reason) ? " · " + [r.reason_tag, r.reason].filter(Boolean).join(" · ") : ""}`;
    if (x.tbl === "assignments") return `${positionName(r.position_code)} ${r.slot || ""}${r.is_singer_leader ? " · 싱어 리더" : ""}${r.is_band_master ? " · 밴마" : ""}`;
    if (x.tbl === "member_notes") return fieldText("note", r.note);
    if (x.tbl === "member_skills") return `${positionName(r.position_code)} ${LEVEL[r.level] || ""}`;
    if (x.tbl === "member_extra_positions") return positionName(r.position_code);
    if (x.tbl === "members" && x.op === "DELETE") return `${positionName(r.main_position)} · 탈퇴·삭제`;
    if (x.tbl === "forecast_heirs") return `${TITLES[r.role_title] || ""} 후보`;
    if (x.tbl === "trainee_postpones") return `${r.from_week}주차부터 ${r.weeks}주`;
    if (x.tbl === "services") return r.status === "published" ? "공개" : "비공개";
    if (x.tbl === "reset") return "데이터를 모두 비움";
    if (x.tbl === "songs") return r.title || "";
    if (["role_titles", "occasions", "proc_kinds", "activity_types", "message_templates"].includes(x.tbl)) return r.name || r.title || r.code || "";
    if (x.tbl === "notify_settings") return (AD.NOTIFY_NAME || {})[r.kind] || r.kind || "";
    return "";
  };
  const audChanges = (x) => (x.changed || []).filter((k) => !["updated_by", "hidden_by"].includes(k)).map((k) => {
    const o = x.old_row?.[k], n = x.new_row?.[k];
    const big = typeof o === "object" && o !== null || typeof n === "object" && n !== null;
    return `<span class="aud-ch"><b>${esc(AUD_COL[k] || k)}</b> ${big ? "바뀜" : `${esc(fieldText(k, o))} → ${esc(fieldText(k, n))}`}</span>`;
  }).join("");
  const audCanUndo = (x) => !x.restored_at && ((x.op === "DELETE" && AUD_UNDO_DEL.includes(x.tbl)) || (x.op === "INSERT" && AUD_UNDO_INS.includes(x.tbl)) || (x.op === "UPDATE" && x.tbl !== "reset"));

  // =================================================================== 026: 백업 · 복원 (설정 › 백업)
  const COUNT_LABEL = { members: "팀원", auth_users: "로그인 계정", applications: "지원서", services: "예배 일정", assignments: "배치", attendance: "출석",
    setlists: "콘티", setlist_items: "콘티 곡", songs: "곡", sheet_versions: "악보", prayers: "기도제목", notifications: "알림", storage_objects: "악보 파일" };
  function countTable(cols, cmp = true) {
    const keys = Object.keys(COUNT_LABEL).filter((k) => cols.some((c) => c.v && c.v[k] != null));
    if (!keys.length) return `<p class="small muted x-m0">개수 기록이 없어요 (v25까지의 백업).</p>`;
    const base = cols[0].v || {};
    return `<div class="song-wrap"><table class="hx-lead bk-count"><thead><tr><th>항목</th>${cols.map((c) => `<th class="n">${esc(c.label)}</th>`).join("")}${cmp && cols.length > 1 ? "<th></th>" : ""}</tr></thead><tbody>
      ${keys.map((k) => { const vals = cols.map((c) => c.v?.[k]); const same = vals.every((v) => v == null || v === vals[0]);
        return `<tr><td>${COUNT_LABEL[k]}</td>${vals.map((v) => `<td class="n">${v ?? "—"}</td>`).join("")}${cmp && cols.length > 1 ? `<td>${same ? `<span class="chip chip-ok">같음</span>` : `<span class="chip chip-warn">다름</span>`}</td>` : ""}</tr>`; }).join("")}</tbody></table></div>`;
  }
  async function renderBackup() {
    $("#content").innerHTML = `<div class="page-head"><h1 class="page-title">백업 · 복원</h1></div>${UI.skel(2, 3)}`;
    const { data: B, error } = await sb.rpc("backup_status");
    if (error || !B) { $("#content").innerHTML = `<div class="empty">백업 기록을 불러오지 못했어요. migration_025를 실행했는지 확인해 주세요.</div>`; return; }
    const last = B.backups[0], rs = B.restores[0];
    const age = last ? Math.floor((Date.now() - Date.parse(last.at)) / 864e5) : null;
    $("#content").innerHTML = `
      <a href="#settings/data" class="back x-ss">‹ 설정 › 데이터</a>
      <div class="page-head"><h1 class="page-title">백업 · 복원</h1><a class="btn btn-ghost btn-sm" href="#backup-guide">사고 대응 · 이관 안내서</a></div>
      <p class="lead">매주 일요일 새벽 3시 17분, GitHub이 <b>DB 전체 + 악보 파일</b>을 암호화해서 저장소 Actions에 보관해요. 새 백업이 잘 올라간 뒤에만 오래된 것을 지워서 <b>최근 4개</b>를 남겨요. Supabase가 통째로 날아가면 GitHub에서 <b>DB 복원</b>을 눌러 새 프로젝트에 되살려요.</p>
      <section class="card bordered x-col x-g12"><h2 class="x-h">최근 백업</h2>
        ${!last ? `<p class="notice warn x-m0">아직 백업 기록이 없어요. 안내서 '처음 설정'을 따라 GitHub Secrets를 넣고 Actions › DB 백업 › Run workflow를 눌러 주세요.</p>`
          : !last.ok ? `<p class="notice warn x-m0">마지막 백업이 실패했어요 (${fmtDateTime(last.at)}). GitHub 저장소 › Actions › DB 백업에서 빨간 실행을 눌러 이유를 확인해 주세요.</p>`
          : age > 8 ? `<p class="notice warn x-m0">마지막 백업이 ${age}일 전이에요. GitHub › Actions › DB 백업에서 예약 실행이 꺼져 있지 않은지 확인해 주세요.</p>` : ""}
        <div class="song-wrap"><table class="hx-lead"><thead><tr><th>날짜</th><th></th><th class="n">크기</th><th class="n">악보 파일</th><th class="wide">메모</th></tr></thead><tbody>
          ${B.backups.map((b) => `<tr><td>${fmtDateTime(b.at)}</td><td>${b.ok ? `<span class="chip chip-ok">성공</span>` : `<span class="chip chip-bad">실패</span>`}</td><td class="n small">${b.size_bytes ? sizeText(b.size_bytes) : "—"}</td><td class="n small">${b.files == null ? (b.ok ? "DB만" : "—") : b.files}</td><td class="wide small muted">${esc(b.artifact || "")}${b.note ? ` · ${esc(b.note)}` : ""}</td></tr>`).join("")
            || `<tr><td colspan="5" class="muted">기록 없음</td></tr>`}</tbody></table></div></section>
      <section class="card bordered x-col x-g12"><h2 class="x-h">결과 확인 표 <small class="muted" style="font-weight:600;font-size:12px">${rs ? `복원 ${fmtDateTime(rs.at)}${rs.source_at ? ` · ${fmtDateTime(rs.source_at)} 백업에서` : ""}` : "마지막 백업과 지금"}</small></h2>
        ${rs ? `<p class="small muted x-m0">${rs.ok ? "복원한 개수가 백업과 모두 같아요." : "백업과 다른 줄이 있어요 — GitHub › Actions › DB 복원 실행 기록의 오류를 확인하세요."}</p>${countTable([{ label: "백업", v: rs.counts?.backup }, { label: "복원", v: rs.counts?.restored }])}`
          : `<p class="small muted x-m0">복원한 적이 없어요. 아래는 마지막 백업 때와 지금의 개수예요 (그 뒤로 늘어난 건 정상이에요).</p>${countTable([{ label: "마지막 백업", v: last?.counts }, { label: "지금", v: B.now }], false)}`}</section>
      <section class="card bordered x-col x-g10"><h2 class="x-h">복원 버튼</h2>
        <ol class="small" style="margin:0;padding-left:20px;line-height:1.8"><li>Supabase에서 <b>새 프로젝트</b>를 만들어요 (지금 쓰는 프로젝트에는 덮어쓰지 않아요)</li>
          <li>GitHub 저장소 › Settings › Secrets에 새 프로젝트의 <code>RESTORE_DB_URL</code> · <code>RESTORE_SUPABASE_URL</code> · <code>RESTORE_SERVICE_ROLE_KEY</code></li>
          <li>Actions › <b>DB 복원</b> › Run workflow › 백업 날짜(비우면 가장 최근) · 확인 칸에 <code>RESTORE</code></li>
          <li>끝나면 실행 화면 아래 <b>결과 확인 표</b> · 새 사이트 설정 › 백업에도 같은 표가 떠요</li>
          <li>Vercel 환경변수 · <code>assets/config.js</code>를 새 프로젝트 것으로 바꾸고 다시 배포</li></ol>
        <a class="btn btn-soft btn-sm x-ss" href="#backup-guide">안내서에서 자세히</a></section>
      ${isOwner() ? `<section class="card bordered x-col x-g10" id="secCard"></section>` : ""}`;
    if (isOwner()) renderSecrets($("#secCard"));
  }
  // 최상위 리더십만: 이관 · 복원 때 필요한 비밀값 메모
  const SECRET_NAMES = [["BACKUP_PASSPHRASE", "백업 파일 암호 · GitHub Secrets", "잃어버리면 백업을 못 열어요. 여기에만 두지 말고 팀 계정 메모에도"],
    ["SUPABASE_DB_URL", "Session pooler 주소(비밀번호 포함) · GitHub Secrets", "DB 비밀번호를 바꾸면 같이 바꿔요"],
    ["SUPABASE_SERVICE_ROLE_KEY", "service_role 키 · Vercel 환경변수 · GitHub Secrets", "새 프로젝트로 옮기면 바뀌어요"],
    ["VAPID_PUBLIC_KEY", "푸시 알림 공개 키 · Vercel 환경변수", "이관할 때 그대로 옮겨야 팀원 알림이 이어져요"],
    ["VAPID_PRIVATE_KEY", "푸시 알림 비밀 키 · Vercel 환경변수", "이관할 때 그대로 옮겨야 팀원 알림이 이어져요"],
    ["VAPID_SUBJECT", "푸시 알림 연락처 · Vercel 환경변수", "예: mailto:팀 계정"],
    ["CRON_SECRET", "예약 알림 키 · Vercel 환경변수 · cron_012 · GitHub Secrets", "바꾸면 cron_012.sql도 다시 실행"],
    ["YOUTUBE_API_KEY", "영상 길이 가져오기 · Vercel 환경변수 (선택)", ""],
    ["DB_PASSWORD", "Supabase DB 비밀번호", "Project Settings › Database"]];
  async function renderSecrets(box) {
    const { data, error } = await sb.rpc("ops_secret_list");
    if (error) { box.innerHTML = `<h2 class="x-h">비밀값 메모</h2><p class="small muted x-m0">불러오지 못했어요 (migration_025).</p>`; return; }
    const have = new Map((data || []).map((x) => [x.name, x]));
    const show = new Set();
    const draw = () => {
      box.innerHTML = `<h2 class="x-h">비밀값 메모 <span class="chip chip-owner">최상위 리더십만</span></h2>
        <p class="small muted x-m0">이관 · 복원할 때 필요한 값을 적어 둬요. <b>최상위 리더십만</b> 보고 고쳐요(다른 리더 · 팀원은 못 봐요). 백업에도 암호화된 채로 들어가요. 백업 암호는 DB가 날아가면 같이 없어지니 <b>팀 계정 메모 등 바깥에도</b> 꼭 적어 두세요.</p>
        <div class="x-col x-g8">${SECRET_NAMES.map(([k, where, tip]) => { const v = have.get(k);
          return `<div class="sec-row" data-sec="${k}"><span class="sec-k"><b>${k}</b><small>${esc(where)}${tip ? ` · ${esc(tip)}` : ""}</small></span>
            <span class="sec-v">${v ? `<code>${show.has(k) ? esc(v.value) : "•".repeat(Math.min(16, v.value.length))}</code><small class="muted">${fmtDateTime(v.updated_at)}${v.by ? ` · ${esc(v.by)}` : ""}</small>` : `<span class="small muted">비어 있음</span>`}</span>
            <span class="row" style="gap:4px;flex:none">${v ? `<button type="button" class="btn btn-ghost btn-sm" data-sec-a="show">${show.has(k) ? "숨기기" : "보기"}</button><button type="button" class="btn btn-ghost btn-sm" data-sec-a="copy">복사</button>` : ""}<button type="button" class="btn btn-ghost btn-sm" data-sec-a="edit">${v ? "수정" : "적기"}</button></span></div>`; }).join("")}</div>`;
    };
    draw();
    box.onclick = async (e) => {
      const b = e.target.closest("[data-sec-a]"); if (!b) return;
      const k = b.closest("[data-sec]").dataset.sec, v = have.get(k);
      if (b.dataset.secA === "show") { show.has(k) ? show.delete(k) : show.add(k); return draw(); }
      if (b.dataset.secA === "copy") return toast((await copyText(v.value)) ? `${k}를 복사했어요` : "복사하지 못했어요");
      modal({ title: `${k} ${v ? "수정" : "적기"}`, confirmLabel: "저장",
        body: `<label class="field">값 <span class="hint">· 비우고 저장하면 지워요</span><textarea id="secV" rows="3" maxlength="4000" autocomplete="off" spellcheck="false">${esc(v?.value || "")}</textarea></label>`,
        onConfirm: async (close) => {
          const { error } = await sb.rpc("ops_secret_set", { p_name: k, p_value: $("#secV").value, p_note: null });
          if (error) throw new Error(error.message);
          close(); toast("저장했어요"); renderSecrets(box);
        } });
    };
  }
  async function renderGuide() {
    $("#content").innerHTML = `<a href="#backup" class="back x-ss">백업 · 복원으로 돌아가기</a>
      <div class="page-head"><h1 class="page-title">사고 대응 · 이관 안내서</h1></div>
      <article class="card bordered guide">${window.GUIDE_HTML || "안내서를 불러오지 못했어요. RESTORE-GUIDE.md를 보세요."}</article>`;
  }

  async function renderAudit() {
    $("#content").innerHTML = `
      <div class="page-head"><h1 class="page-title">변경 기록</h1></div>${UI.skel(2, 3)}`;
    // 026: 초성으로 찾으면 최근 기록을 받아 와서 이 기기에서 걸러요
    const cho = /[ㄱ-ㅎ]/.test(AUD.q);
    let q = sb.from("audit_log").select("*").order("id", { ascending: false }).limit(cho ? 2000 : AUD.limit + 1);
    if (AUD.group === "del") q = q.eq("op", "DELETE");
    else if (AUD.group !== "all") q = q.in("tbl", AUD_GROUP[AUD.group]);
    if (AUD.q.trim() && !cho) q = q.ilike("label", `%${AUD.q.trim().replace(/[%_]/g, "")}%`);
    let { data, error } = await q;
    if (error) { $("#content").innerHTML = `<div class="empty">변경 기록을 불러오지 못했어요. migration_019를 실행했는지 확인해 주세요.</div>`; return; }
    if (cho) data = (data || []).filter((x) => KO.match(x.label || "", AUD.q));
    const rows = (data || []).slice(0, AUD.limit), more = (data || []).length > AUD.limit;
    const day = (iso) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: BRAND.tz });
    let prevDay = "";
    $("#content").innerHTML = `
      <a href="#settings/data" class="back x-ss">‹ 설정 › 데이터</a>
      <div class="page-head"><h1 class="page-title">변경 기록</h1></div>
      <p class="lead">누가 언제 무엇을 바꿨는지 1년 동안 남아요. 지운 출석 · 배치 · 메모는 <b>되살리기</b>, 바꾼 칸과 새로 넣은 것은 <b>되돌리기</b>로 이전으로 돌릴 수 있어요. 잘못 지운 것은 <b>지운 것</b>에 모여 있어요. 탈퇴하거나 지운 사람의 기록은 개인정보 파기를 위해 함께 지워져요.</p>
      <section class="card bordered aud-tools">
        <div class="chips2" id="audGroup" role="group" aria-label="종류">${Object.entries(AUD_GROUP_NAME).map(([k, v]) => `<button type="button" data-g="${k}" aria-pressed="${AUD.group === k}">${v}</button>`).join("")}</div>
        <input type="search" class="search" id="audQ" placeholder="이름으로 찾기" value="${esc(AUD.q)}" aria-label="이름으로 찾기">
      </section>
      <section class="aud-list">${rows.map((x) => {
        const d = day(x.at), head = d !== prevDay ? `<h2 class="aud-day">${fmtDate(d, { month: "long", day: "numeric", weekday: "short" })}</h2>` : "";
        prevDay = d;
        const verb = { INSERT: "추가", UPDATE: "수정", DELETE: x.tbl === "reset" ? "" : "삭제" }[x.op];
        const what = audWhat(x);
        return `${head}<article class="aud-row ${x.op === "DELETE" ? "del" : ""}" data-aid="${x.id}">
          <span class="aud-time">${new Date(x.at).toLocaleTimeString("ko-KR", { timeZone: BRAND.tz, hour: "numeric", minute: "2-digit" })}</span>
          <div class="aud-main">
            <div class="aud-hd"><span class="chip ${x.op === "DELETE" ? "chip-warn" : x.op === "INSERT" ? "chip-ok" : "chip-violet"}">${esc(AUD_TBL[x.tbl] || x.tbl)}${verb ? " " + verb : ""}</span>
              <b>${esc(x.label || "")}</b>${what ? `<span class="aud-what">${esc(what)}</span>` : ""}</div>
            ${x.op === "UPDATE" ? `<div class="aud-chs">${audChanges(x)}</div>` : ""}
            <span class="small muted">${esc(x.actor_name || (x.actor ? "리더십" : "서버 · 자동"))}${x.restored_at ? ` · <b class="x2-38">${esc(memberName(x.restored_by))}님이 ${x.op === "DELETE" ? "되살림" : "되돌림"}</b>` : ""}</span>
          </div>
          ${audCanUndo(x) ? `<button type="button" class="btn btn-ghost btn-sm" data-undo-aid="${x.id}">${x.op === "DELETE" ? "되살리기" : "되돌리기"}</button>` : "<span></span>"}
        </article>`;
      }).join("") || `<div class="empty">${AUD.q || AUD.group !== "all" ? "조건에 맞는 기록이 없어요." : "아직 기록이 없어요."}</div>`}</section>
      ${more ? `<button type="button" class="btn btn-ghost x2-56" id="audMore">더 보기</button>` : ""}`;
    $("#audGroup").onclick = (e) => { const b = e.target.closest("[data-g]"); if (b) { AUD.group = b.dataset.g; AUD.limit = 100; renderAudit(); } };
    let t = null;
    $("#audQ").oninput = (e) => { clearTimeout(t); t = setTimeout(() => { AUD.q = e.target.value; AUD.limit = 100; renderAudit().then(() => { const i = $("#audQ"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 350); };
    $("#audMore")?.addEventListener("click", () => { AUD.limit += 100; renderAudit(); });
    $$("[data-undo-aid]").forEach((b) => b.addEventListener("click", () => {
      const x = rows.find((r) => String(r.id) === b.dataset.undoAid);
      const del = x.op === "DELETE";
      modal({
        title: del ? "되살리기" : "되돌리기", confirmLabel: del ? "되살리기" : "되돌리기",
        body: `<p class="x-m0"><b>${esc(x.label || "")}</b> · ${esc(AUD_TBL[x.tbl] || x.tbl)}${audWhat(x) ? " · " + esc(audWhat(x)) : ""}</p>
          ${del ? `<p class="small muted x-m0">지운 그대로 다시 넣어요. 같은 자리에 이미 다른 기록이 있으면 되살리지 않아요.</p>`
            : x.op === "INSERT" ? `<p class="small muted x-m0">새로 넣은 것을 빼요. 넣은 뒤에 또 바뀌었으면 빼지 않아요.</p>`
            : `<div class="aud-chs">${audChanges(x)}</div><p class="small muted x-m0">바뀐 칸을 화살표 왼쪽(이전 값)으로 돌려요. 그 뒤에 또 바뀐 칸이 있으면 돌리지 않아요.</p>`}`,
        onConfirm: async (close) => {
          const { error } = await sb.rpc("restore_audit", { p_id: x.id });
          if (error) throw new Error(error.message);
          close(); AD.undoMute?.(); toast(del ? "되살렸어요" : "되돌렸어요");
          await loadAll(); renderAudit();
        },
      });
    }));
  }

  // 다른 파일이 쓰는 것
  // ---------------------------------------------------------------- 4.3.1 설정 › 데이터 (분류 · 카드)
  // 020: 마지막 자동 백업 (설정 › 데이터 · 분류 목록의 데이터 줄)
  async function backupChip() {
    let { data: bks, error: bkErr } = await sb.from("backup_log").select("*").eq("kind", "backup").order("at", { ascending: false }).limit(1);
    if (bkErr) ({ data: bks } = await sb.from("backup_log").select("*").order("at", { ascending: false }).limit(1));   // migration_025 전
    const bk = bks?.[0], bkAge = bk ? Math.floor((Date.now() - Date.parse(bk.at)) / 864e5) : null;
    const bkChip = !bk ? `<span class="chip chip-warn">백업 기록 없음</span>`
      : !bk.ok ? `<span class="chip chip-bad">마지막 백업 실패 · ${fmtDate(bk.at, { month: "numeric", day: "numeric" })}</span>`
      : bkAge > 8 ? `<span class="chip chip-warn">마지막 백업 ${bkAge}일 전</span>`
      : `<span class="chip chip-ok">마지막 백업 ${fmtDateTime(bk.at)}${bk.size_bytes ? " · " + sizeText(bk.size_bytes) : ""}</span>`;
    return { bk, bkChip, warn: !bk || !bk.ok || bkAge > 8 };
  }
  AD.setCat({ key: "data", name: "데이터", at: 90, extra: async () => { const b = await backupChip(); return b.warn ? b.bkChip : ""; } });   // 목록 줄: 백업에 문제가 있을 때만
  AD.card("safeCard", { cat: "data", at: 10, name: "백업 · 변경 기록", prep: async (c) => Object.assign(c, await backupChip()),
    html: (c) => { const { bk, bkChip } = c; return `
      <section class="card bordered x-col x-g12" id="safeCard">
        <h2 class="x-h">백업 · 변경 기록</h2>
        <div class="owner-row">${bkChip}
          <span class="small muted x2-9">${bk ? "매주 일요일 새벽, GitHub이 데이터 전체와 악보 파일을 암호화해서 백업해요 (최근 4개 보관)." : "자동 백업이 아직 한 번도 돌지 않았어요. 업데이트 안내(UPDATE-020)의 '백업 설정'을 따라 GitHub에 설정해 주세요."}</span></div>
        <div class="owner-row"><b class="x-14">변경 기록</b>
          <span class="small muted x2-9">누가 언제 무엇을 바꿨는지 1년 동안 남아요. 실수로 지운 출석 · 배치 · 메모는 여기서 되살릴 수 있어요.</span>
          <a class="btn btn-ghost btn-sm" href="#audit">변경 기록 보기</a></div>
        <div class="owner-row"><b class="x-14">사고 대응</b>
          <span class="small muted x2-9">백업 목록 · 결과 확인 표 · 복원 버튼 쓰는 법 · 팀장 교체나 팀 계정으로 옮길 때(이관) 순서</span>
          <a class="btn btn-ghost btn-sm" href="#backup">백업 · 복원</a><a class="btn btn-ghost btn-sm" href="#backup-guide">사고 대응 · 이관 안내서</a></div>
      </section>
`; }, });
  // ---------------------------------------------------------------- 4.5.3.1 설치 점검 (설정 › 데이터 · 대시보드 할 일)
  //  /api/health(있음 / 없음만) + 예약 알림 · 구글 연결 기록(notify_sent health:* — api/cron.js가 남김) + 마지막 백업
  //  tone: ok · mid(아직 안 켬) · bad(고쳐야 함) · wait(확인 전). 서버가 없으면(로컬 · 데모 · 4.5.3 전) null → 카드에 안내만, 대시보드엔 아무것도
  const DEPLOY_URL = "https://github.com/pole2worshipteam-tech/worship-team-platform/blob/main/DEPLOY.md";
  const CRON_STALE_H = 3;
  let ckMemo = null;
  async function installCheck(fresh = false) {
    if (ckMemo && !fresh && Date.now() - ckMemo.t < 60e3) return ckMemo.v;
    let h = null;
    const W = /** @type {any} */ (window);
    if (W.__DEMO) h = W.__CK_TEST || null;   // 데모(빌더 미리보기)는 서버가 없어요 — /api를 부르면 '보내지 않아요' 알림이 떠서 부르지 않아요 (__CK_TEST = 시험용 health)
    else try { const r = await fetch("/api/health", { cache: "no-store" }); if (r.ok) h = await r.json(); } catch { h = null; }
    if (!h || h.app !== "worship-team-platform") return (ckMemo = { t: Date.now(), v: null }).v;
    const { data: marks } = await sb.from("notify_sent").select("key, sent_at, done").in("key", ["health:cron", "health:google"]);
    const mk = (k) => (marks || []).find((x) => x.key === k);
    const b = await backupChip(), cron = mk("health:cron"), gg = mk("health:google");
    const sv = h.server || {}, cf = h.config || {}, items = [];
    const it = (key, tone, name, short, fix, href) => items.push({ key, tone, name, short, fix, href });
    it("db", sv.service_key && h.db === "ok" ? "ok" : "bad", "서버 연결",
      !sv.service_key ? "서버 키 없음" : h.db === "ok" ? "연결됨" : h.db === "no_tables" ? "표 없음" : "연결 안 됨",
      !sv.service_key ? "Vercel 환경 변수에 SUPABASE_SERVICE_ROLE_KEY를 넣고 Redeploy해요. 없으면 계정 만들기 · 알림 보내기가 안 돼요."
        : h.db === "no_tables" ? "Supabase SQL Editor에서 install.sql을 실행했는지 확인해요." : h.db === "ok" ? "" : "Supabase 주소 · 서버 키가 같은 프로젝트 것인지 확인해요.");
    if (cf.app_config_error || cf.app_config_secret)
      it("cfg", "bad", "설치 설정", cf.app_config_secret ? "비밀 키 섞임" : "읽지 못함",
        cf.app_config_secret ? "Vercel 환경 변수 APP_CONFIG에 service_role 키가 들어 있어요. anon 키로 바꾸고 Redeploy해요." : "Vercel 환경 변수 APP_CONFIG가 올바른 JSON 한 줄인지 확인해요.");
    it("push", sv.vapid && sv.vapid_subject ? "ok" : "bad", "휴대폰 알림 키", sv.vapid && sv.vapid_subject ? "있음" : "없음",
      sv.vapid && sv.vapid_subject ? "" : "VAPID_PUBLIC_KEY · VAPID_PRIVATE_KEY · VAPID_SUBJECT를 Vercel에 넣고 Redeploy해요. 앱 빌더 › 설치 따라가기 › Vercel 단계에서 만들 수 있어요.");
    const cronH = cron ? (Date.now() - Date.parse(cron.sent_at)) / 36e5 : null;
    if (!sv.cron_secret) it("cron", "bad", "예약 알림", "CRON_SECRET 없음", "Vercel 환경 변수에 CRON_SECRET을 넣고 Redeploy한 뒤, 같은 키로 예약 알림 SQL을 다시 실행해요.");
    else if (!cron) it("cron", "mid", "예약 알림", "아직 안 돌았음", "Supabase SQL Editor에서 예약 알림 SQL(앱 빌더 › 설치 따라가기 › 예약 알림)을 실행해요. 매시 정각에 돌아요.");
    else if (cronH > CRON_STALE_H) it("cron", "bad", "예약 알림", `멈춤 · 마지막 ${fmtDateTime(cron.sent_at)}`, "Supabase › Integrations › Cron에서 실행 기록을 보고, SQL의 키가 Vercel CRON_SECRET과 같은지 확인해요.");
    else it("cron", "ok", "예약 알림", `마지막 ${fmtDateTime(cron.sent_at)}`, "");
    it("backup", !b.bk ? "mid" : b.warn ? "bad" : "ok", "자동 백업", !b.bk ? "기록 없음" : !b.bk.ok ? "마지막 백업 실패" : b.warn ? "오래됨" : `마지막 ${fmtDateTime(b.bk.at)}`,
      !b.bk ? "GitHub Secrets를 넣고 Actions › DB 백업을 켜요. 백업 · 복원 화면에 순서가 있어요." : b.warn ? "GitHub › Actions › DB 백업에서 실행 기록을 확인해요." : "", "#backup");
    if (h.optional?.playlist)
      it("google", !gg ? "wait" : gg.done ? "ok" : "bad", "구글 연결", !gg ? "확인 전" : gg.done ? `확인 ${fmtDateTime(gg.sent_at)}` : `끊김 · ${fmtDateTime(gg.sent_at)}`,
        !gg ? "매일 새벽 6시 예약 알림이 콘티 재생목록 연결을 확인해요." : gg.done ? "" : "유튜브 토큰을 다시 받아 GOOGLE_YOUTUBE_REFRESH_TOKEN을 바꾸고 Redeploy해요 (설치 안내 7).");
    return (ckMemo = { t: Date.now(), v: { items, bad: items.filter((x) => x.tone === "bad" || x.tone === "mid") } }).v;
  }
  const CK_CHIP = { ok: "chip-ok", mid: "chip-warn", bad: "chip-bad", wait: "chip-gray" };
  AD.card("checkCard", { cat: "data", at: 5, name: "설치 점검", prep: async (c) => { c.ck = await installCheck(); },
    html: (c) => { const ck = c.ck; return `
      <section class="card bordered x-col x-g12" id="checkCard">
        <div class="x-row x-wrap x-g8"><h2 class="x-h">설치 점검</h2>
          ${ck ? (ck.bad.length ? `<span class="chip chip-warn">확인할 것 ${ck.bad.length}</span>` : `<span class="chip chip-ok">모두 정상</span>`) : ""}
          <button type="button" class="btn btn-ghost btn-sm x-mla" id="ckAgain">다시 확인</button></div>
        ${!ck ? `<p class="small muted x-m0">${/** @type {any} */ (window).__DEMO ? "데모에서는 점검하지 않아요. 설치한 사이트에서 서버 연결 · 알림 키 · 예약 알림 · 백업을 확인해요." : "점검 정보를 불러오지 못했어요. 이 사이트의 서버(/api/health)가 응답하지 않아요 — 배포가 끝났는지 확인해 주세요."}</p>`
          : ck.items.map((x) => `<div class="owner-row" data-ck="${x.key}"><b class="x-14">${esc(x.name)}</b><span class="chip ${CK_CHIP[x.tone]}">${esc(x.short)}</span>
              ${x.fix ? `<span class="small muted x2-9">${esc(x.fix)}</span>` : ""}${x.href && x.tone !== "ok" ? `<a class="btn btn-ghost btn-sm" href="${x.href}">백업 · 복원</a>` : ""}</div>`).join("")}
        <p class="small muted x-m0">키 값은 보지 않고 있는지만 확인해요. Vercel 환경 변수를 바꾼 뒤에는 Redeploy해야 반영돼요. <a href="${DEPLOY_URL}" target="_blank" rel="noopener">설치 안내 ›</a></p>
      </section>`; },
    bind: (c) => { $("#ckAgain").onclick = () => { ckMemo = null; c.after(); }; }, });
  // 고칠 것이 있으면 대시보드 할 일에 (모두 정상이면 아무것도 안 보여요)
  AD.dash({ at: 2, load: async (d) => { d.ck = await installCheck(); },
    todo: (d, item) => ({ todos: (d.ck?.bad || []).map((x) => item(x.tone === "mid" ? "mid" : "", `설치 점검 · ${esc(x.name)}`, esc(x.short), "#settings/data")) }) });
  AD.card("demoCard", { adv: true, cat: "data", at: 20, name: "테스트 데이터",
    prep: async (c) => { c.st = { members: 0, applications: 0, password: "" }; try { c.st = await api("/api/demo", { action: "status" }); } catch (e) { toast(e.message); } },
    html: (c) => { const st = c.st, has = st.members + st.applications > 0; return `
      <section class="card bordered x-col x-g14" id="demoCard">
        <div class="x-row x-wrap x-ab x-sb x-g8">
          <h2 class="x-h">리더십 테스트 데이터</h2>
          <span class="chip ${has ? "chip-mid" : "chip-gray"}">${has ? `테스트 팀원 ${st.members}명 · 지원서 ${st.applications}건 있음` : "없음"}</span>
        </div>
        <p class="x-m0">실제 운영 전에 리더십이 기능을 눌러볼 수 있도록 가상의 팀원·지원자·응답·배치표를 만들어요.
          이름 끝에 <b>(T)</b>, 이메일은 <b>@demo.test</b>로 표시되고, <b>테스트 데이터 삭제</b>는 이 표시가 있는 데이터만 지워요.</p>
        <div class="grid2 x-13">
          <div class="card x2-14"><b>만들어지는 것</b><ul class="x-ul">
            <li>정식 팀원 11명 + 휴면 1명 (포지션·멀티 포지션·숙련도 포함)</li>
            <li>지원자: 접수 2 · 면접 1 · 수습 3주차 1 · 재가입 면담 1 · 종료 2 (그중 1건은 3개월 지난 일괄 삭제 대상)</li>
            <li>다음 달 섬김 응답 (열린 상태, 미응답자 포함)</li>
            <li>지난 4주 + 이번 달 남은 ${WK.name} 배치표 (공개 상태)</li>
            <li>지난 8주 출석 (연습·${ACT.n("meeting")}·${ACT.n("rehearsal")}, 결석 사유·연속 결석·지각 사례 포함)</li>
            <li>객원 1명 · 다음 달 사역 '원스텝(T)'(예배 1개)과 '수련회(T)'(예배 3개) — 연습 시간 취합 중, 몇 명 골라 둠</li></ul></div>
          <div class="card x2-14"><b>폰으로 로그인해 보기</b><ul class="x-ul">
            <li>팀원: <b>demo02@demo.test</b> (김하늘(T))</li>
            <li>수습생: <b>trainee1@demo.test</b> (노새벽(T))</li>
            <li>비밀번호: <b>${esc(st.password || "demotest!")}</b></li></ul></div>
        </div>
        <div class="x-row x-wrap x-g8">
          <button type="button" class="btn btn-primary" id="demoSeed" ${has ? "disabled" : ""}>테스트 데이터 만들기</button>
          <button type="button" class="btn btn-danger" id="demoClear" ${has ? "" : "disabled"}>테스트 데이터 삭제</button>
        </div>
        <p class="small muted x-m0">실제 운영을 시작하기 전에 꼭 지워 주세요. 테스트 중 리더십이 직접 만든 지원서·계정은 @demo.test 이메일을 쓰면 함께 지워져요.</p>
      </section>
`; },
    bind: (c) => {
    $("#demoSeed")?.addEventListener("click", () => modal({
      title: "테스트 데이터 만들기", body: `<p class="x-m0">계정을 여러 개 만드느라 10~20초 걸려요. 실제 팀원 데이터는 바뀌지 않아요.</p>`,
      confirmLabel: "만들기",
      onConfirm: async (close) => {
        $("#mOk").textContent = "만드는 중…";
        const r = await api("/api/demo", { action: "seed" });
        await loadAll(); close();
        toast(`테스트 팀원 ${r.members}명 · 지원자 ${r.applicants}명 · 배치 ${r.lineups}주를 만들었어요`, 4000);
        c.after();
      },
    }));
    $("#demoClear")?.addEventListener("click", () => modal({
      title: "테스트 데이터 삭제", body: `<p class="x-m0">(T) · @demo.test 표시가 있는 팀원·지원서·응답·배치·사역·객원을 모두 지워요. 되돌릴 수 없어요.</p>`,
      confirmLabel: "모두 삭제", danger: true,
      onConfirm: async (close) => {
        const r = await api("/api/demo", { action: "clear" });
        await loadAll(); close(); toast(`테스트 계정 ${r.removedMembers}개 · 지원서 ${r.removedApplications}건을 지웠어요`); c.after();
      },
    }));
    }, });
  // ---------------------------------------------------------------- 4.5.1.3 설정 파일 (assets/settings-file.js · migration_063)
  //  내보내기: 지금 설정을 파일로 · 가져오기: 새 설치(멤버 1명 · 지원서 0건)에서만 import_settings 한 번
  const freshNow = async () => { try { const r = await sb.rpc("settings_fresh"); return r.error ? null : r.data === true; } catch { return null; } };
  AD.card("fileCard", { adv: true, cat: "data", at: 15, name: "설정 파일",
    prep: async (c) => { c.fresh = await freshNow(); },
    html: (c) => `
      <section class="card bordered x-col x-g12" id="fileCard">
        <h2 class="x-h">설정 파일</h2>
        <p class="small muted x-m0">팀 설정 · 포지션 · 직책 · 정기 활동 · 특별순서 · 예배 순서 · 알림 설정 · 안내 문구 · 서약서 · 공고를 파일 하나로 주고받아요. 사람 · 기록 · 곡 · 악보는 들어가지 않아요.</p>
        <div class="x-row x-wrap x-g8"><button type="button" class="btn btn-ghost btn-sm" id="sfExport">내보내기</button><button type="button" class="btn btn-primary btn-sm" id="sfImport" ${c.fresh ? "" : "disabled"}>가져오기</button><input type="file" id="sfFile" accept=".json,application/json" hidden></div>
        <p class="small muted x-m0">${c.fresh === null ? "가져오기는 migration_063을 실행하면 쓸 수 있어요." : c.fresh ? "앱 빌더에서 받은 설정 파일을 가져오면 이 사이트 설정이 파일 내용으로 바뀌어요." : "가져오기는 새로 설치한 사이트(멤버 1명 · 지원서 0건)에서만 돼요. 쓰고 있는 사이트의 설정은 각 설정 화면에서 바꿔요."}</p>
      </section>`,
    bind: (c) => {
      $("#sfExport").onclick = async (e) => {
        const b = e.currentTarget; b.disabled = true;
        try { SETTINGS_FILE.download(await SETTINGS_FILE.build(sb, { from: "site", products: PRODUCTS.active() }), `settings-${todayISO()}.json`); toast("설정 파일을 받았어요"); }
        catch (err) { toast(err.message || "내보내지 못했어요", 4000); } finally { b.disabled = false; }
      };
      $("#sfImport").onclick = () => $("#sfFile").click();
      $("#sfFile").onchange = async (e) => {
        const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
        let obj; try { obj = await SETTINGS_FILE.read(f); } catch (err) { return toast(err.message, 4000); }
        const rows = SETTINGS_FILE.summary(obj).map(([n, k]) => `<li>${esc(n)} ${k}</li>`).join("");
        modal({ title: "설정 가져오기", confirmLabel: "가져오기", danger: true,
          body: `<p class="x-m0">이 사이트의 설정이 파일 내용으로 바뀌어요. 되돌릴 수 없어요.</p><ul class="x-ul x-13">${rows}</ul>
            <p class="small muted x-m0">파일에 없는 포지션은 숨기고, 공고 · 서약서는 파일 것으로 새로 넣어요. 제품 · 이름 · 색은 config.js에서 정해요.</p>`,
          onConfirm: async (close) => {
            const { error } = await sb.rpc("import_settings", { p: obj });
            if (error) return toast("가져오지 못했어요: " + error.message, 5000);
            close(); toast("설정을 가져왔어요 — 화면을 새로 불러와요", 3000); setTimeout(() => location.reload(), 1200);
          } });
      };
    }, });
  // 새 설치면 대시보드 할 일에 한 줄
  AD.dash({ at: 1, load: async (d) => { d.fresh = await freshNow(); },
    todo: (d, item) => (d.fresh ? { todos: [item("", "설정 파일 가져오기", "새 설치", "#settings/data+")] } : {}) });

  AD.card("resetCard", { adv: true, cat: "data", at: 30, name: "초기화",
    html: (c) => { const owner = ownerOf(); return `
      <section class="card bordered danger-zone" id="resetCard">
        <h2 class="x-h">초기화</h2>
        <p class="x-m0">정식 운영을 시작하기 전에 지금까지 쌓인 데이터를 한 번에 비워요. 되돌릴 수 없어요.</p>
        <div class="grid2 x-13">
          <div class="card" style="background:var(--bad-bg)"><b>지워요</b><ul class="x-ul">
            <li>관리자가 아닌 멤버 전원 (계정 포함)</li><li>섬김 일정 · 사역 · 응답 · 배치표 · 출석</li><li>객원 · 탈퇴 기록</li>
            <li>지원 · 면접 · 수습 기록</li><li>보낸 알림 · 공지 기록</li></ul></div>
          <div class="card x2-39"><b>남겨요</b><ul class="x-ul">
            <li>관리자(리더십) 계정과 정보 · 관리자 본인 지원서</li><li>기본 시간 · 추천 기준 · 알림 설정</li><li>안내 문구 · 서약서</li></ul></div>
        </div>
        ${isOwner() || !owner ? `<button type="button" class="btn btn-bad x-ss" id="resetAll">초기화</button>`
          : `<span class="lockline">초기화는 최상위 리더십(${esc(owner.name)})만 할 수 있어요</span>`}
      </section>
`; },
    bind: (c) => {
    $("#resetAll")?.addEventListener("click", () => modal({
      title: "초기화", danger: true, confirmLabel: "초기화",
      body: `<p class="notice warn x-m0">관리자 ${admins().length}명(${admins().map((m) => esc(m.name)).join(", ")})만 남기고 멤버 ${S.members.filter((m) => m.role !== "admin").length}명과 일정·응답·배치·출석·지원 기록을 모두 지워요. 되돌릴 수 없어요.</p>
        <label class="field">확인을 위해 <b>초기화</b>라고 적어 주세요<input type="text" id="rsConfirm" autocomplete="off"></label>`,
      onInput: () => { const ok = $("#mOk"); if (ok) ok.disabled = $("#rsConfirm").value.trim() !== "초기화"; },
      onConfirm: async (close) => {
        if ($("#rsConfirm").value.trim() !== "초기화") throw new Error("'초기화'라고 적어 주세요");
        $("#mOk").textContent = "비우는 중…";
        const r = await api("/api/members-bulk", { action: "reset", confirm: "초기화" });
        await loadAll(); close();
        toast(`초기화했어요 · 멤버 ${r.removedMembers}명 삭제, 관리자 ${r.keptAdmins}명 남김${r.failed ? ` · 계정 ${r.failed}개 실패` : ""}`, 5000); c.after();
      } }));
    }, });

  AD.page("audit", renderAudit, { nav: "settings" });
  AD.page("backup", renderBackup, { nav: "settings" });
  AD.page("backup-guide", renderGuide, { nav: "settings" });
  Object.assign(AD, {  });
})();
