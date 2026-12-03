// =====================================================================
//  사람 · 지원서 화면 (4.3.3.1 apply.html) — 공고 고르기 · 공고 신청서 · 이미 지원한 연락처 · 취소 코드 · 지원 취소
//  공고(postings) · 전형 단계(posting_stages) · 질문(posting_questions)을 읽어서 그려요 (migration_052)
//  주소: apply.html?p=<공고 주소 이름> → 그 공고 바로 · #cancel → 지원 취소
// =====================================================================
(function () {
  const el = (id) => document.getElementById(id);
  const VIEWS = ["form", "pick", "dup", "cancel", "done", "closed"];
  const show = (id) => { VIEWS.forEach((v) => el(v).classList.toggle("hidden", v !== id)); window.scrollTo(0, 0); };
  const CODE_KEY = "apply.cancel";
  let posts = [], P = null, QS = [], POS = [], STAGES = [];

  // ---------------------------------------------------------------- 머리 (단계 줄)
  const stageLabel = (s) => s.kind === "doc" ? "지원" : s.kind === "trainee" ? `수습 ${s.config?.weeks || 4}주` : s.kind === "final" ? "정식 전환" : s.name;
  const stagesOf = (pid) => STAGES.filter((s) => s.posting_id === pid && !s.hidden_at).sort((a, b) => a.sort_order - b.sort_order);
  function drawHead() {
    const ss = P ? stagesOf(P.id) : [];
    el("applyIntro").classList.toggle("hidden", !P); el("applySteps").classList.toggle("hidden", !P);
    el("applyIntro").textContent = P ? `지원부터 정식 팀원까지 ${ss.length}단계로 함께합니다.${P.intro ? " " + P.intro : ""}` : "";
    el("applySteps").style.gridTemplateColumns = `repeat(${Math.max(ss.length, 1)}, minmax(0,1fr))`;
    el("applySteps").innerHTML = ss.map((s, i) => i === 0
      ? `<li style="display: flex; flex-direction: column; gap: 6px; color: #fff; font-weight: 700"><span style="height: 4px; border-radius: 999px; background: #fff"></span>${esc(stageLabel(s))}</li>`
      : `<li style="display: flex; flex-direction: column; gap: 6px"><span style="height: 4px; border-radius: 999px; background: rgba(255,255,255,.28)"></span>${esc(stageLabel(s))}</li>`).join("");
    const many = posts.length > 1;
    el("applyPosting").textContent = P && many ? P.title : "";
    el("applyPosting").classList.toggle("hidden", !(P && many));
    el("toPick").classList.toggle("hidden", !many);
  }

  // ---------------------------------------------------------------- 공고 고르기
  function drawPick() {
    P = null; drawHead();
    el("pickHint").textContent = `지금 받는 공고가 ${posts.length}개예요. 고르면 그 공고의 신청서로 가요.`;
    el("pickList").innerHTML = posts.map((p) => {
      const names = p.positions.map((c) => POS.find((x) => x.code === c)?.name || c).join(" · ");
      const chain = stagesOf(p.id).map((s) => s.kind === "trainee" ? stageLabel(s) : s.kind === "doc" ? "서류" : s.kind === "final" ? "정식" : s.name).join(" → ");
      return `<button type="button" class="card" data-p="${esc(p.id)}" style="display: flex; flex-direction: column; gap: 6px; text-align: left; font: inherit; color: inherit; cursor: pointer">
        <span style="display: flex; align-items: center; gap: 8px; width: 100%"><b style="font-size: 16px">${esc(p.title)}</b>${p.closes_on ? `<span class="chip chip-violet" style="margin-left: auto">${esc(md(p.closes_on))} 마감</span>` : ""}</span>
        <span class="small muted">포지션 ${esc(names)}</span>
        <span class="small">${esc(chain)}</span>
      </button>`;
    }).join("");
    show("pick");
  }
  el("pickList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-p]"); if (!b) return;
    openPosting(posts.find((p) => p.id === b.dataset.p));
  });

  // ---------------------------------------------------------------- 신청서
  const visible = (q, pos) => !q.positions?.length || (pos && q.positions.includes(pos));
  const curPos = () => document.querySelector("input[name=pos]:checked")?.value;
  const hint = (q) => q.help ? `<span class="hint">${esc(q.help)}</span>` : "";
  function qHTML(q) {
    const at = `data-q="${esc(q.id)}"`;
    const f = q.field;
    if (f === "cohort") return `<label class="field" ${at}>${esc(q.label)}<span style="display:flex;align-items:center;gap:6px"><input type="text" id="cohort" inputmode="numeric" maxlength="3" placeholder="예: 39" style="min-width:0">기</span></label>`;
    if (f === "birth_date") return `<label class="field" ${at}>${esc(q.label)}<input type="date" id="birth" min="1940-01-01" max="2020-12-31"></label>`;
    if (f === "small_group") return `<label class="field" ${at}>${esc(q.label)}<input type="text" id="group" maxlength="30" placeholder="예: OOO순"></label>`;
    if (f === "gender") return `<div class="field" ${at}><span>${esc(q.label)}</span>
          <div class="choice-grid" role="radiogroup" aria-label="${esc(q.label)}" style="grid-template-columns: repeat(2, minmax(0, 1fr))">
            ${q.options.map((o) => `<label><input type="radio" name="gender" value="${esc(o.v)}">${esc(o.t)}</label>`).join("")}</div></div>`;
    if (q.kind === "short") return `<label class="field" ${at}>${esc(q.label)}${hint(q)}<input type="text" maxlength="200"></label>`;
    if (q.kind === "number") return `<label class="field" ${at}>${esc(q.label)}${hint(q)}<input type="text" inputmode="numeric" maxlength="9"></label>`;
    if (q.kind === "date") return `<label class="field" ${at}>${esc(q.label)}${hint(q)}<input type="date"></label>`;
    if (q.kind === "one" || q.kind === "many") {
      const cols = q.options.length <= 2 ? 2 : 3;
      return `<div class="field" ${at}><span>${esc(q.label)}</span>${hint(q)}
          <div class="choice-grid" role="${q.kind === "one" ? "radiogroup" : "group"}" aria-label="${esc(q.label)}" style="grid-template-columns: repeat(${cols}, minmax(0, 1fr))">
            ${q.options.map((o) => `<label><input type="${q.kind === "one" ? "radio" : "checkbox"}" name="q_${esc(q.id)}" value="${esc(o.v)}">${esc(o.t)}</label>`).join("")}</div></div>`;
    }
    if (q.kind === "long") return `<label class="field" style="font-size: 15px; font-weight: 800" ${at}>${esc(q.label)}${hint(q)}<textarea ${f ? `id="${f === "motivation" ? "motivation" : "goal"}"` : ""} maxlength="1000"></textarea></label>`;
    return "";
  }
  function drawForm() {
    const agree = QS.filter((q) => q.kind === "agree"), long = QS.filter((q) => q.kind === "long"), basic = QS.filter((q) => q.kind !== "agree" && q.kind !== "long");
    // 기수 · 생년월일은 나란히 (둘 다 있을 때)
    const bi = basic.map(qHTML); const ic = basic.findIndex((q) => q.field === "cohort");
    if (ic >= 0 && basic[ic + 1]?.field === "birth_date") bi.splice(ic, 2, `<div class="grid2" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:12px">
          ${bi[ic]}
          ${bi[ic + 1]}</div>`);
    const pos = POS.filter((p) => P.positions.includes(p.code));
    el("qs").innerHTML = `${agree.length ? `
      <section class="card" style="display: flex; flex-direction: column; gap: 12px">
        <div>
          <h2 class="card-title" style="font-weight: 800">지원 자격 확인</h2>
          <p class="muted small" style="margin: 4px 0 0">${esc(P.agree_note || "모두 확인해야 지원할 수 있어요.")}</p>
        </div>
        ${agree.map((q) => `<label class="checkrow" data-q="${esc(q.id)}"><input type="checkbox" data-agree="${q.required ? 1 : 0}"><span><b>${esc(q.label)}</b>${q.help ? `<small>${esc(q.help)}</small>` : ""}</span></label>`).join("\n        ")}
      </section>` : ""}

      <section class="card" style="display: flex; flex-direction: column; gap: 14px">
        <h2 class="card-title" style="font-weight: 800">기본 정보</h2>
        <label class="field">이름<input type="text" id="name" maxlength="30" autocomplete="name"></label>
        <label class="field">연락처<input type="tel" id="phone" inputmode="numeric" placeholder="010-0000-0000" autocomplete="tel"></label>
        <label class="field">이메일<span class="hint">수습을 시작하면 이 이메일로 로그인해요</span><input type="email" id="email" autocomplete="email" placeholder="name@example.com"></label>
        ${bi.join("\n        ")}
      </section>

      <section class="card" style="display: flex; flex-direction: column; gap: 12px">
        <div>
          <h2 class="card-title" style="font-weight: 800">지원 포지션</h2>
          <p class="muted small" style="margin: 4px 0 0">지금 모집 중인 포지션이에요</p>
        </div>
        <div class="choice-grid" id="positions" role="radiogroup" aria-label="지원 포지션">${pos.map((p) => `<label><input type="radio" name="pos" value="${esc(p.code)}">${esc(p.name)}</label>`).join("")}</div>
      </section>
${long.length ? `
      <section class="card" style="display: flex; flex-direction: column; gap: 14px">
        ${long.map(qHTML).join("\n        ")}
      </section>` : ""}`;
    el("privacyItems").textContent = P.privacy_items || ["이름", "연락처", "이메일", "포지션", ...QS.filter((q) => q.kind !== "agree").map((q) => q.label)].join(", ");
    bindForm(); syncVisible(); updateButton();
  }
  function syncVisible() {
    const pos = curPos();
    QS.forEach((q) => el("qs").querySelector(`[data-q="${CSS.escape(q.id)}"]`)?.classList.toggle("hidden", !visible(q, pos)));
  }
  function updateButton() {
    const req = [...el("qs").querySelectorAll("[data-agree='1']")].filter((x) => !x.closest("[data-q]").classList.contains("hidden"));   // 이 포지션에 보이는 것만
    const ok = req.every((x) => x.checked), b = el("submit");
    b.disabled = !ok;
    b.textContent = ok ? "지원서 제출" : "지원 자격을 모두 확인해 주세요";
  }
  function bindForm() {
    el("qs").querySelectorAll("[data-agree]").forEach((x) => x.addEventListener("change", updateButton));
    el("positions").addEventListener("change", () => { syncVisible(); updateButton(); });
    el("phone").addEventListener("input", (e) => {
      const d = e.target.value.replace(/\D/g, "").slice(0, 11);
      e.target.value = d.length < 4 ? d : d.length < 8 ? `${d.slice(0, 3)}-${d.slice(3)}`
        : `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
    });
  }

  function showError(msg) {
    el("error").textContent = msg;
    el("error").classList.remove("hidden");
    el("error").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  // 질문 값 읽기 (원래 칸에 이어진 질문은 원래 칸 이름으로)
  function valueOf(q) {
    const box = el("qs").querySelector(`[data-q="${CSS.escape(q.id)}"]`); if (!box) return null;
    if (q.kind === "agree") return box.querySelector("input").checked;
    if (q.kind === "one") return box.querySelector("input:checked")?.value || null;
    if (q.kind === "many") { const v = [...box.querySelectorAll("input:checked")].map((x) => x.value); return v.length ? v : null; }
    const x = box.querySelector("input, textarea"); const t = x.value.trim();
    if (q.field === "cohort") return t.replace(/\D/g, "") ? +t.replace(/\D/g, "") : null;
    if (q.kind === "number") return t.replace(/[^\d.-]/g, "") ? +t.replace(/[^\d.-]/g, "") : null;
    return t || null;
  }
  const FIELD_MSG = { small_group: "소속 순모임을 입력해 주세요.", gender: "성별을 골라 주세요.", cohort: "기수를 숫자로 적어 주세요. (예: 39)", birth_date: "생년월일을 골라 주세요." };

  el("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    el("error").classList.add("hidden");
    const pos = curPos();
    const v = { name: el("name").value.trim(), phone: el("phone").value.trim(), email: el("email").value.trim().toLowerCase() };
    if (!v.name) return showError("이름을 입력해 주세요.");
    if (!/^[0-9\-]{9,13}$/.test(v.phone)) return showError("연락처를 010-0000-0000 형식으로 입력해 주세요.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) return showError("이메일 주소를 다시 확인해 주세요.");
    const answers = {};
    for (const q of QS) {
      if (!visible(q, pos)) continue;
      const val = valueOf(q);
      if (q.field === "cohort" && val != null && val > 200) return showError(FIELD_MSG.cohort);
      if (q.field === "birth_date" && val && (val < "1940-01-01" || val > "2020-12-31")) return showError(FIELD_MSG.birth_date);
      if (q.required && q.kind !== "agree" && (val == null || val === "")) return showError(FIELD_MSG[q.field] || `'${q.label}'에 답해 주세요.`);
      if (q.field) v[q.field] = val; else if (val != null) answers[q.id] = val;
    }
    if (!pos) return showError("지원 포지션을 골라 주세요.");
    if (!el("pledgeAgree").checked) return showError("서약서에 서약해 주세요.");
    if (!el("privacyAgree").checked) return showError("개인정보 수집·이용에 동의해 주세요.");

    el("submit").disabled = true; el("submit").textContent = "보내는 중…";
    const appId = crypto.randomUUID ? crypto.randomUUID() : undefined;
    const code = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
    const { error } = await sb.from("applications").insert({
      ...(appId ? { id: appId } : {}), ...v, applied_position: pos, posting_id: P.id, answers: /** @type {any} */ (answers), cancel_code: code, privacy_agreed: true,
    });
    // 리더십에게 새 지원서 알림 (실패해도 지원은 완료)
    if (!error && appId) fetch("/api/apply-notify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: appId }) }).catch(() => {});
    if (error) {
      updateButton();
      const m = String(error.message || "");
      if (/이미 지원한 연락처/.test(m)) {
        el("dupText").innerHTML = `${esc(v.phone.replace(/^(\d{3})-?\d{3,4}-?(\d{4})$/, "$1-••••-$2"))}으로 <b>${esc(m.split(":").slice(1).join(":").trim() || "다른 공고")}</b>에 지원한 기록이 있어요. 지금 열린 공고는 하나만 지원할 수 있어요.`;
        el("cPhone").value = v.phone;
        return show("dup");
      }
      return showError(/모집|공고/.test(m) ? "방금 모집이 마감된 포지션이에요. 새로고침 후 다시 골라 주세요."
        : /필수 질문|꼭 동의/.test(m) ? m.replace(/^.*?(필수|꼭)/, "$1")
        : "보내지 못했습니다. 입력 내용을 확인하고 다시 시도해 주세요.");
    }
    try { localStorage.setItem(CODE_KEY, JSON.stringify({ phone: v.phone, code, posting: P.title })); } catch {}
    el("doneCode").textContent = code;
    show("done");
  });

  // ---------------------------------------------------------------- 지원 취소
  let armed = false;
  function openCancel() {
    try { const s = JSON.parse(localStorage.getItem(CODE_KEY) || "null"); if (s) { el("cPhone").value ||= s.phone; el("cCode").value ||= s.code; } } catch {}
    armed = false; el("cGo").textContent = "지원 취소하고 지원서 지우기"; el("cancelMsg").classList.add("hidden");
    show("cancel");
  }
  el("cGo").addEventListener("click", async () => {
    const msg = (t, ok) => { el("cancelMsg").textContent = t; el("cancelMsg").className = `notice ${ok ? "" : "error"}`; };
    if (!/^\d{6}$/.test(el("cCode").value.trim())) return msg("6자리 취소 코드를 넣어 주세요.");
    if (!armed) { armed = true; el("cGo").textContent = "한 번 더 누르면 지원서가 지워져요"; return; }
    el("cGo").disabled = true;
    const { data, error } = await sb.rpc("cancel_application", { p_phone: el("cPhone").value.trim(), p_code: el("cCode").value.trim() });
    el("cGo").disabled = false; armed = false; el("cGo").textContent = "지원 취소하고 지원서 지우기";
    if (error || !data?.ok) return msg(data?.error || (typeof error === "string" ? error : "") || "취소하지 못했어요. 잠시 후 다시 해 주세요.");
    try { localStorage.removeItem(CODE_KEY); } catch {}
    msg(`${data.posting ? data.posting + " " : ""}지원을 취소하고 지원서를 지웠어요. 이제 다른 공고에 지원할 수 있어요.`, true);
  });
  el("toCancel").addEventListener("click", openCancel);
  el("dupCancel").addEventListener("click", openCancel);
  el("dupBack").addEventListener("click", () => show("form"));
  el("cBack").addEventListener("click", () => (P ? show("form") : posts.length > 1 ? drawPick() : show(posts.length ? "form" : "closed")));
  el("toPick").addEventListener("click", drawPick);

  // ---------------------------------------------------------------- 시작
  async function openPosting(p) {
    P = p;
    const { data: qs } = await sb.from("posting_questions").select("*").eq("posting_id", p.id).order("sort_order");
    QS = (qs || []).filter((q) => !q.hidden_at).sort((a, b) => a.sort_order - b.sort_order);
    drawHead(); drawForm(); show("form");
  }
  (async function init() {
    try {
      if (!PRODUCTS.on("people")) return show("closed");   // 4.2.2 모집은 사람 제품
      const [{ data: ps, error }, { data: st }, all] = await Promise.all([
        sb.from("postings").select("*").eq("status", "open").order("sort_order"),
        sb.from("posting_stages").select("*").order("sort_order"),
        loadPositions(),
      ]);
      if (error) throw error;
      POS = all; STAGES = st || [];
      posts = (ps || []).filter((p) => p.status === "open" && p.positions?.length).sort((a, b) => (a.sort_order - b.sort_order) || String(a.created_at).localeCompare(String(b.created_at)));
      const slug = new URLSearchParams(location.search).get("p");
      const want = posts.find((p) => p.slug === slug || p.id === slug);
      const { data: pledge } = await sb.from("pledge_versions").select("title, content").eq("is_active", true).maybeSingle();
      if (pledge) { el("pledgeTitle").textContent = pledge.title; el("pledge").textContent = pledge.content; }
      else el("pledge").textContent = "등록된 서약서가 없습니다. 리더에게 문의해 주세요.";
      if (location.hash === "#cancel") return openCancel();
      if (!posts.length) return show("closed");
      if (want || posts.length === 1) return openPosting(want || posts[0]);
      drawPick();
    } catch {
      show("form"); el("qs").innerHTML = "";
      showError("지원서를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.");
    }
  })();
})();
