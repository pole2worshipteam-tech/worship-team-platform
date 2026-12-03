// =====================================================================
//  4.3.1 바탕 · 설정 틀 — 분류(AD.setCat) · 카드(AD.card) · 제품 안 스위치 공통 틀(AD.sw, 예전 COMM_SW · commHTML · bindComm)
//  바탕 카드: 최상위 리더십 · 정기 예배 · 기본 시간 · 포지션 · 고르기 목록
// =====================================================================
(function () {
  const AD = (window.AD = window.AD || {});
  const { S, adDraw, admins, api, baseOf, emit, filterAreas, impactConfirm, isOwner, loadAll, modal, ownerOf, removeReasons, route, setTitles, streakLimit } = AD;

  // ---------------------------------------------------------------- 고르기 목록 (038)
  //  직책(role_titles 표) · 결석 사유 칩 · 탈퇴 사유 · 이탈 사유(team_settings) — 한 번에 저장
  function bindLists() {
    const L = {
      titles: (S.titles || []).map((t) => ({ code: t.code, name: t.name, short: t.short || "" })),
      tags: REASON_TAGS.slice(), removes: removeReasons().slice(),
      exits: (S.settings.exit_reasons || DEFAULT_LISTS.exit_reasons).map((x) => ({ ...x })),
    };
    const MAX = { titles: 8, tags: 12, removes: 12, exits: 10 };
    const newCode = (p) => `${p}_${Date.now().toString(36)}${Math.floor(Math.random() * 36).toString(36)}`;
    const btns = (k, i, n, label) => `<button type="button" class="btn btn-ghost btn-sm" data-lup="${k}:${i}" ${i ? "" : "disabled"} aria-label="${esc(label)} 위로">↑</button>`
      + `<button type="button" class="btn btn-ghost btn-sm" data-ldown="${k}:${i}" ${i < n - 1 ? "" : "disabled"} aria-label="${esc(label)} 아래로">↓</button>`
      + `<button type="button" class="lu-x" data-ldel="${k}:${i}" aria-label="${esc(label)} 빼기"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    const inp = (k, i, f, v, max, w, ph = "", label = "") => `<input type="text" class="input" data-lin="${k}:${i}:${f}" value="${esc(v ?? "")}" maxlength="${max}" placeholder="${esc(ph)}" style="width:${w}" aria-label="${esc(label)}">`;
    const box = (k, title, hint, rows) => `<div class="x-col x-g8"><div><b class="x-14">${title}</b><br><span class="small muted">${hint}</span></div>
      ${rows.join("")}<button type="button" class="btn btn-ghost btn-sm x-ss" data-ladd="${k}" ${L[k].length >= MAX[k] ? "disabled" : ""}>+ 추가</button></div>`;
    const row = (cells) => `<div class="x-row x-ac x-g6 x-wrap">${cells}</div>`;
    const draw = () => {
      $("#listBody").innerHTML = [
        box("titles", "리더십 직책", "직책마다 한 명 · 짧게는 인원 전망 이름표", L.titles.map((t, i) => row(inp("titles", i, "name", t.name, 12, "120px", "이름", "직책 이름") + inp("titles", i, "short", t.short, 4, "64px", "짧게", "직책 짧은 이름") + btns("titles", i, L.titles.length, t.name || "직책")))),
        box("tags", "결석 · 불참 사유 칩", `${ACT.n("meeting")} · 연습 결석, 섬김 응답 미정 · 불가 (직접 입력은 늘 따로 있어요)`, L.tags.map((t, i) => row(inp("tags", i, "", t, 20, "180px", "사유", "사유 칩") + btns("tags", i, L.tags.length, t || "사유")))),
        box("removes", "탈퇴 사유", "탈퇴 처리 창에서 골라요 · 메모는 따로", L.removes.map((t, i) => row(inp("removes", i, "", t, 20, "180px", "사유", "탈퇴 사유") + btns("removes", i, L.removes.length, t || "사유")))),
        box("exits", "이탈 사유 <span class=\"small muted\">· 인원 전망</span>", "돌아오는 사유는 '몇 기 뒤'를 정하면 이탈 가정에 복귀 기가 미리 채워지고, 그동안 칸에 짧은 말(예: 복무)로 보여요",
          L.exits.map((x, i) => row(inp("exits", i, "label", x.label, 12, "110px", "이름", "이탈 사유 이름")
            + `<select class="select x-wa" data-lin="exits:${i}:back" aria-label="${esc(x.label || "이탈 사유")} 돌아오는 때"><option value="">안 돌아옴</option>${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${+x.back === n ? "selected" : ""}>${n}기 뒤</option>`).join("")}</select>`
            + (x.back ? inp("exits", i, "away", x.away, 4, "64px", "예: 복무", "자리 비운 동안 짧은 말") : "")
            + btns("exits", i, L.exits.length, x.label || "이탈 사유")))),
      ].join("");
    };
    draw();
    const card = $("#listCard");
    card.addEventListener("input", (e) => {
      const t = e.target.closest("[data-lin]"); if (!t) return;
      const [k, i, f] = t.dataset.lin.split(":");
      if (!f) L[k][+i] = t.value;
      else if (f === "back") { L[k][+i].back = t.value ? +t.value : null; if (!t.value) L[k][+i].away = null; draw(); }
      else { if (f === "away") delete L[k][+i].away_label; L[k][+i][f] = t.value; }
    });
    card.addEventListener("click", (e) => {
      const b = e.target.closest("[data-lup],[data-ldown],[data-ldel],[data-ladd]"); if (!b) return;
      if (b.dataset.ladd) { const k = b.dataset.ladd;
        L[k].push(k === "titles" ? { code: newCode("t"), name: "", short: "" } : k === "exits" ? { code: newCode("r"), label: "" } : ""); draw();
        $$(`#listBody [data-lin^="${k}:${L[k].length - 1}:"]`)[0]?.focus(); return; }
      const [k, i] = (b.dataset.lup || b.dataset.ldown || b.dataset.ldel).split(":"), n = +i;
      if (b.dataset.lup) [L[k][n - 1], L[k][n]] = [L[k][n], L[k][n - 1]];
      else if (b.dataset.ldown) [L[k][n + 1], L[k][n]] = [L[k][n], L[k][n + 1]];
      else {
        if (L[k].length <= 1 && k !== "titles") return toast("하나는 남겨 두어야 해요");
        if (k === "titles") { const h = S.members.find((m) => m.role_title === L.titles[n].code);
          if (h) return toast(`${h.name}님이 맡고 있는 직책이에요. 멤버 정보에서 먼저 직책을 비워 주세요`, 4000); }
        L[k].splice(n, 1);
      }
      draw();
    });
    const exitLabel = (c) => (S.settings.exit_reasons || DEFAULT_LISTS.exit_reasons).find((x) => x.code === c)?.label || c;
    $("#lSave").onclick = async () => {
      const clean = (a) => a.map((x) => String(x).trim());
      const tags = clean(L.tags), removes = clean(L.removes);
      const titles = L.titles.map((t, i) => ({ code: t.code, name: t.name.trim(), short: t.short.trim() || null, sort_order: i + 1 }));
      const exits = L.exits.map((x) => { const o = { code: x.code, label: String(x.label || "").trim() };
        if (x.back) { o.back = +x.back; const a = String(x.away || "").trim(); if (a) o.away = a; if (a && x.away_label) o.away_label = x.away_label; }
        return o; });
      const dup = (a) => new Set(a).size < a.length;
      if ([tags, removes].some((a) => a.some((x) => !x)) || titles.some((t) => !t.name) || exits.some((x) => !x.label)) return toast("빈 칸이 있어요. 채우거나 빼 주세요", 3500);
      if (dup(tags) || dup(removes) || dup(titles.map((t) => t.name)) || dup(exits.map((x) => x.label))) return toast("같은 목록 안에 겹치는 이름이 있어요", 3500);
      // 뺀 이탈 사유를 쓰는 이탈 가정이 있으면 막음
      const gone = (S.settings.exit_reasons || []).map((x) => x.code).filter((c) => !exits.some((x) => x.code === c));
      if (gone.length) {
        const { data: used } = await sb.from("forecast_exits").select("reason").in("reason", gone);
        if (used?.length) return toast(`인원 전망 이탈 가정에 쓰는 사유(${[...new Set(used.map((u) => exitLabel(u.reason)))].join(", ")})는 뺄 수 없어요. 그 가정의 사유를 먼저 바꿔 주세요`, 5000);
      }
      $("#lSave").disabled = true;
      try {
        const delT = (S.titles || []).filter((t) => !titles.some((x) => x.code === t.code)).map((t) => t.code);
        if (delT.length) { const { error } = await sb.from("role_titles").delete().in("code", delT);
          if (error) throw new Error(error.code === "23503" ? "맡은 사람이 있는 직책은 뺄 수 없어요" : error.message); }
        if (titles.length) { const { error } = await sb.from("role_titles").upsert(titles); if (error) throw new Error(error.message); }
        const { error } = await sb.from("team_settings").update({ reason_tags: tags, remove_reasons: removes, exit_reasons: exits, streak_limit: +$("#lStreak").value }).eq("id", 1);
        if (error) throw new Error(error.message);
        const { data: tr } = await sb.from("role_titles").select("*").order("sort_order");
        setTitles(tr || titles); S.settings = await loadSettings(true); emit("settings");
        toast("목록을 저장했어요");
      } catch (e) { toast("저장하지 못했어요: " + e.message, 4500); }
      finally { $("#lSave").disabled = false; }
    };
  }

  // 4.2.7 정기 예배 요일 · 이름 — 정기 활동 카드에서 떼어 설정 › 팀으로 (migration_045 뒤). 요일은 처음 설정할 때만 (기록이 생기면 DB가 잠가요)
  function bindWorshipDay() {
    const btn = $("#wkSave");
    btn.onclick = async () => {
      const dow = +$("#wkDow").value, name = $("#wkName").value.trim();
      if (!/^[가-힣]{1,5}일$/.test(name)) return toast("예배일 이름은 '…일'로 끝나게 적어 주세요 (주일 · 수요일)", 3500);
      if (dow === WK.dow && name === WK.name) return toast("바뀐 게 없어요");
      btn.disabled = true;
      try {
        const { error } = await sb.from("team_settings").update({ worship_name: name, ...(dow !== WK.dow ? { worship_dow: dow } : {}) }).eq("id", 1);
        if (error) throw new Error(/바꿀 수 없어요/.test(error.message) ? "이미 예배 · 출석 기록이 있어서 예배 요일은 바꿀 수 없어요" : error.message);
        S.settings = await loadSettings(true); emit("settings");
        toast("정기 예배를 저장했어요 · 화면을 새로 그려요"); route();
      } catch (e) { toast("저장하지 못했어요: " + e.message, 4000); }
      finally { btn.disabled = false; }
    };
  }

  // ---------------------------------------------------------------- 4.2.7 설정 = 분류 목록(#settings) → 상세(#settings/<분류>)
  //  안드로이드 설정처럼 첫 화면은 분류, 누르면 그 분류 카드만. 꺼진 제품의 분류는 통째로 숨겨요
  //  4.2.7.1: 콘티 기본값 · 인원 전망 기준 · 알림 설정 · 재생목록도 여기로 (원래 자리 탭 · 단추는 누르면 여기로 와요)
  //  4.3.1 분류 · 카드는 등록해요. 바탕 분류(팀 · 멤버 · 알림 · 안내 문구 · 데이터)와 바탕 카드는 바탕에서, 제품 분류 · 카드는 제품 코드가
  //   AD.setCat({ key, name, at: 목록 순서, product: 꺼지면 분류째 숨김, href: 누르면 다른 화면, desc: 목록 설명(없으면 카드 이름들), extra: async () => 목록 줄 오른쪽 표시 })
  //   AD.card(id, { cat, at: 분류 안 순서, adv: 고급이면 true(4.5.4), name: 목록 설명에 쓰는 이름, on: () => 보일지, prep: async (c) => 그리기 전에 읽기, html: (c) => 카드, bind: (c) => 단추 잇기 })
  //     c = { set: S.settings, after: 이 분류를 다시 그리기, …prep이 넣은 값 }
  const CATS = [], CARDS = [];
  const setCat = (c) => { CATS.push({ at: 50, ...c }); };
  const card = (id, o) => { CARDS.push({ id, at: 50, ...o }); };
  const byAt = (a, b) => a.at - b.at;
  const SET_CATS = () => CATS.slice().sort(byAt).filter((c) => PRODUCTS.on(c.product))
    .map((c) => ({ ...c, cards: CARDS.filter((k) => k.cat === c.key).sort(byAt) }));
  const setCardOn = (k) => !k.on || k.on();
  // 4.5.4 기본 · 고급 — 카드에 adv: true면 분류 아래 '고급 설정 N개'에 접혀요. 펼침은 기기마다 기억(localStorage wt-adv { 분류: true/false })
  //  처음 값: team_settings.features["settings.simple"] = true(새 설치 · 빌더 — install.sql 처음 값)면 접힘, 없으면(이미 쓰는 사이트) 펼침
  //  공고 화면(전형 · 신청서 탭)도 같은 기억을 씀 — 키 "posting"
  const ADV_KEY = "wt-adv";
  const advMem = () => { try { return JSON.parse(localStorage.getItem(ADV_KEY) || "{}") || {}; } catch { return {}; } };
  const advOpen = (key) => { const m = advMem(); return key in m ? !!m[key] : !(S.settings?.features || {})["settings.simple"]; };
  const advSet = (key, open) => { const m = advMem(); m[key] = !!open; try { localStorage.setItem(ADV_KEY, JSON.stringify(m)); } catch {} };
  // 접기 줄: 단추(줄 안 단추 .btn.btn-sm) + 한 줄 설명. 누르면 onToggle(펼칠지)
  const advRow = (key, n, what = "처음에는 몰라도 되는 설정이에요") => { const o = advOpen(key);
    return `<div class="x-row x-wrap x-g8 set-adv" style="align-items:center" data-adv="${key}"><button type="button" class="btn btn-ghost btn-sm" aria-expanded="${o}">${o ? "고급 설정 접기" : `고급 설정 ${n}개`}</button><span class="small muted">${what}</span></div>`; };
  const advBind = (root, key, again) => { const b = root.querySelector(`[data-adv="${key}"] button`); if (b) b.onclick = () => { advSet(key, !advOpen(key)); again(); }; };
  const SET_CHEV = `<svg class="set-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;
  async function renderSettingsList(cats) {
    const row = (c) => {
      const what = c.desc || c.cards.filter(setCardOn).map((k) => k.name).join(" · ");
      return `<a class="set-cat" href="#${c.href || "settings/" + c.key}" data-setcat="${c.key}"><span class="set-ct"><b>${c.name}</b><small>${esc(what)}</small></span><span class="set-cx"></span>${SET_CHEV}</a>`;
    };
    $("#content").innerHTML = `<div class="page-head"><h1 class="page-title">설정</h1></div>
      <nav class="set-cats" aria-label="설정 분류">${cats.map(row).join("")}</nav>`;
    // 분류 줄 오른쪽 표시 (데이터: 백업에 문제가 있을 때만)
    for (const c of cats) if (c.extra) try { const h = await c.extra(), el = $(`[data-setcat="${c.key}"] .set-cx`); if (el && h) el.innerHTML = h; } catch (e) { console.error(e); }
  }
  async function renderSettings(catKey) {
    if (catKey && catKey.endsWith("+")) { catKey = catKey.slice(0, -1); advSet(catKey, true); }   // 4.5.4 '#settings/<분류>+' = 고급을 펼쳐서 열기(고급 카드로 가는 바로가기 · 주소는 그대로 둠 — 라우터 기록과 어긋나지 않게)
    const cats = SET_CATS(), cat = cats.find((c) => c.key === catKey && !c.href);
    if (!cat) return renderSettingsList(cats);
    $("#content").innerHTML = `<a href="#settings" class="back x-ss">‹ 설정</a><div class="page-head"><h1 class="page-title">${cat.name}</h1></div>${UI.skel(2, 3)}`;
    const all = cat.cards.filter(setCardOn), adv = all.filter((k) => k.adv), open = advOpen(catKey);
    const shown = all.filter((k) => !k.adv).concat(open ? adv : []);   // 4.5.4 기본 카드 다음에 고급 카드
    const c = { set: S.settings, after: () => renderSettings(catKey) };
    for (const k of shown) if (k.prep) await k.prep(c);
    $("#content").innerHTML = `<a href="#settings" class="back x-ss">‹ 설정</a>
      <div class="page-head"><h1 class="page-title">${cat.name}</h1></div>
      ${shown.filter((k) => !k.adv).map((k) => k.html(c)).join("")}
      ${adv.length ? advRow(catKey, adv.length) : ""}
      ${open ? adv.map((k) => k.html(c)).join("") : ""}`;
    for (const k of shown) k.bind?.(c);
    advBind($("#content"), catKey, c.after);
  }

  // ---------------------------------------------------------------- 제품 안 스위치 공통 틀 (4.2.13 ~ 4.2.16 · 4.3.1 이름 SW)
  //  '써요 · 안 써요' 칩 카드 + 끌 때 영향 미리 보기(impactConfirm) + team_settings.features 저장. 끄면 화면에서 숨기고 데이터는 그대로
  //   AD.sw(key, { cat, at, id, name, desc, tail: 카드 끝 문장, list: 목록 설명 이름(없으면 name), on: () => 카드가 보일지, impact: async (off) => 확인 창 내용, saved: () => 저장 뒤 할 일 })
  const SW = {};
  function sw(key, o) {
    SW[key] = o;
    card(o.id, { cat: o.cat, at: o.at, adv: o.adv, name: o.list || o.name, on: o.on, html: () => swHTML(key), bind: (c) => bindSw($(`[data-feat="${key}"]`), c.after) });
  }
  function swHTML(key) {
    const c = SW[key], on = PRODUCTS.on(key), mig = "features" in (S.settings || {});
    return `<section class="card bordered x-col x-g12" id="${c.id}"><h2 class="x-h">${c.name}</h2>
        <p class="small muted x-m0">${c.desc} ${c.tail ?? "안 쓰면 화면에서 숨기고 데이터는 지우지 않아요."}</p>
        <div class="seg x-ss" role="group" aria-label="${c.name}" data-feat="${key}"><button type="button" data-v="on" aria-pressed="${on}">켜기</button><button type="button" data-v="off" aria-pressed="${!on}" ${!mig ? "disabled" : ""}>끄기</button></div>
        ${!mig ? `<p class="small muted x-m0">migration_048을 실행하면 바꿀 수 있어요.</p>` : ""}</section>`;
  }
  const headCount = async (q) => { try { const { count, error } = await q; return error ? null : count; } catch { return null; } };
  // 받침이 있으면 '을', 없으면 '를' (악보집 코드를 · 백업찬양을)
  const eul = (w) => { const c = String(w || "").charCodeAt(String(w || "").length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? "을" : "를"; };
  function bindSw(el, after) {
    const key = el.dataset.feat;
    el.onclick = async (e) => {
      const b = e.target.closest("button[data-v]"); if (!b || b.disabled) return;
      const off = b.dataset.v === "off";
      if (off === !PRODUCTS.on(key)) return;
      const blocks = await SW[key].impact(off);
      impactConfirm(blocks, async () => {
        const f = { ...(S.settings.features || {}), [key]: !off }; delete f[key + "_auto"];   // 4.5.1 직접 고르면 자동 표시는 없앰
        const { error } = await sb.from("team_settings").update({ features: f }).eq("id", 1);
        if (error) return toast("저장하지 못했어요: " + (/features/.test(error.message) ? "migration_048을 먼저 실행해 주세요" : error.message), 4000);
        S.settings = await loadSettings(true); emit("settings"); filterAreas(); adDraw();
        SW[key].saved?.();
        toast(`${SW[key].name}${eul(SW[key].name)} ${off ? "껐어요" : "다시 켰어요"}`, 3500); after();
      }, { confirmLabel: off ? "끄기" : "켜기", danger: off });
    };
  }

  // ---------------------------------------------------------------- 바탕 분류 · 카드
  setCat({ key: "team", name: "팀", at: 10 });
  setCat({ key: "member", name: "멤버", at: 20 });
  setCat({ key: "notify", name: "알림", at: 70 });
  card("ownerCard", { cat: "team", at: 10, name: "최상위 리더십",
    html: (c) => { const owner = ownerOf(); return `
      <section class="card bordered x-col x-g12" id="ownerCard">
        <h2 class="x-h">최상위 리더십</h2>
        <div class="owner-row"><span class="chip chip-owner">최상위 리더십</span><b>${esc(owner?.name || "아직 없음")}</b>
          <span class="small muted x2-9">리더십 지정·해제와 초기화는 이 사람만 할 수 있어요. 이 계정은 본인만 휴면·탈퇴·비밀번호·이메일을 바꿀 수 있어요.</span>
          ${isOwner() ? `<button type="button" class="btn btn-ghost btn-sm" id="ownerGive">넘기기</button>` : ""}</div>
        ${!owner ? `<p class="notice warn x-m0">최상위 리더십이 정해져 있지 않아요. Supabase SQL Editor에서 <code>update members set is_owner = true where email = '이메일';</code>로 정해 주세요.</p>` : ""}
      </section>
`; },
    bind: (c) => {
    const owner = ownerOf();
    const heirs = S.members.filter((m) => m.is_active && m.status === "active" && m.id !== S.me.id).sort((a, b) => (a.role === "admin" ? 0 : 1) - (b.role === "admin" ? 0 : 1) || a.name.localeCompare(b.name, "ko"));
    $("#ownerGive")?.addEventListener("click", () => modal({
      title: "최상위 리더십 넘기기", danger: true, confirmLabel: "넘기기",
      body: `<p class="x-m0">넘기면 받는 사람이 최상위 리더십이 되고, 나는 일반 리더십이 돼요. 되돌리려면 받은 사람이 다시 넘겨 줘야 해요.</p>
        <label class="field">받는 사람<select class="select" id="ogTo"><option value="">고르기</option>${heirs.map((m) => `<option value="${m.id}">${esc(m.name)}${m.role === "admin" ? " · 리더십" : ""}</option>`).join("")}</select>
          <span class="hint">리더십이 아니면 리더십으로 함께 지정돼요.</span></label>
        <label class="field">내 비밀번호<input type="password" id="ogPw" autocomplete="current-password"><span class="hint">본인 확인을 위해 다시 입력해 주세요.</span></label>`,
      onInput: () => { const ok = $("#mOk"); if (ok) ok.disabled = !$("#ogTo").value || !$("#ogPw").value; },
      onConfirm: async (close) => {
        const r = await api("/api/members-bulk", { action: "transfer-owner", to: $("#ogTo").value, password: $("#ogPw").value });
        S.me.is_owner = false; await loadAll(); close();
        toast(`최상위 리더십을 ${r.name}님에게 넘겼어요`, 4000); c.after();
      } }));
    }, });
  card("wkCard", { cat: "team", at: 20, name: "정기 예배", on: () => "worship_dow" in (S.settings || {}),
    html: (c) => { return `
      <section class="card bordered x-col x-g14" id="wkCard">
        <h2 class="x-h">정기 예배</h2>
        <div class="x-row x-ac x-g8 x-wrap">
          <select class="select x-wa" id="wkDow" aria-label="예배 요일">${["일", "월", "화", "수", "목", "금", "토"].map((d, i) => `<option value="${i}" ${WK.dow === i ? "selected" : ""}>${d}요일</option>`).join("")}</select>
          <input type="text" class="input" id="wkName" value="${esc(WK.name)}" maxlength="6" style="width:96px" aria-label="예배일 이름"></div>
        <p class="small muted x-m0">예배일 이름은 '…일'로 (주일 · 수요일). 요일은 처음 설정할 때만 바꿀 수 있어요 — 예배 · 출석 기록이 생기면 잠겨요.</p>
        <button type="button" class="btn btn-primary btn-sm x-ss" id="wkSave">저장</button>
      </section>
`; },
    bind: (c) => {
    bindWorshipDay();
    }, });
  card("timeCard", { cat: "team", at: 30, name: "기본 시간",
    html: (c) => { const set = c.set; return `
      <section class="card bordered x-col x-g14" id="timeCard">
        <h2 class="x-h">기본 시간</h2>
${PRODUCTS.on("ops") ? `          <div class="field"><span>${ACT.n("practice")} <span class="hint">· 사전 모임 30분 포함</span></span><div class="row"><input type="time" id="sA" value="${hm(set.sat_practice_start)}" class="input x-wa"><span>–</span><input type="time" id="sB" value="${hm(set.sat_practice_end)}" class="input x-wa"></div></div>` : ""}
        <div class="field"><span>${WK.name} 섬김</span><div class="row"><input type="time" id="sC" value="${hm(set.sunday_start)}" class="input x-wa"><span>–</span><input type="time" id="sD" value="${hm(set.sunday_end)}" class="input x-wa"></div></div>
        <p class="small muted x-m0">날짜별로 바꾼 시간은 '섬김 일정'에서 그날 시간을 눌러 고쳐요.</p>
        <button type="button" class="btn btn-primary btn-sm x-ss" id="sTimeSave">저장</button>
      </section>
`; },
    bind: (c) => {
    const set = c.set;
    if ($("#sTimeSave")) $("#sTimeSave").onclick = async () => {
      const v = { sat_practice_start: $("#sA")?.value ?? hm(set.sat_practice_start), sat_practice_end: $("#sB")?.value ?? hm(set.sat_practice_end), sunday_start: $("#sC").value, sunday_end: $("#sD").value };
      if (!(v.sat_practice_end > v.sat_practice_start && v.sunday_end > v.sunday_start)) return toast("끝나는 시간이 시작보다 늦어야 해요");
      const { error } = await sb.from("team_settings").update(v).eq("id", 1);
      if (error) return toast("저장하지 못했습니다");
      S.settings = await loadSettings(true); toast("기본 시간을 저장했어요");
    };
    }, });
  card("posCard", { cat: "member", at: 10, name: "포지션",
    html: (c) => {
      const all = window.__posAll || window.__allPositions || [], on = all.filter((p) => p.active !== false), hasFlags = all.some((p) => "can_cue" in p);
      const chips = (id, key, label) => `<div class="x-col x-g6"><span class="small"><b>${label}</b></span>
        <div class="seg x-wrap" role="group" aria-label="${label}" id="${id}">${on.map((p) => `<button type="button" data-pc="${p.code}" aria-pressed="${!!p[key]}">${esc(p.short_name || p.name)}</button>`).join("")}</div></div>`;
      return `
      <section class="card bordered x-col x-g12" id="posCard">
        <h2 class="x-h">포지션</h2>
        <p class="small muted x-m0">자동 추천은 <b>기본</b> 인원까지 채우고, 비어 있으면 공석(X)으로 보여요. <b>최대</b> 인원까지는 그 주에 필요할 때 배치표에서 직접 더 넣어요(추가 자리). ${WK.name} · 사역 모두 같아요.</p>
        <div class="x-ox"><table class="fc-table set pos-set"><thead><tr><th class="l">이름</th><th class="l">짧게</th><th>기본</th><th>최대</th><th class="l">배치표</th>${hasFlags ? `<th></th>` : ""}</tr></thead>
          <tbody>${all.map((p) => { const off = p.active === false; return `<tr data-pos="${p.code}" ${off ? `data-off class="muted"` : ""}><td class="l"><input type="text" class="input" id="pN_${p.code}" value="${esc(p.name)}" maxlength="12" style="width:110px" aria-label="${esc(p.name)} 이름"></td>
            <td class="l"><input type="text" class="input" id="pS_${p.code}" value="${esc(p.short_name || "")}" maxlength="6" placeholder="${esc(p.name)}" style="width:76px" aria-label="${esc(p.name)} 짧은 이름"></td>
            <td><select class="select" id="pB_${p.code}" aria-label="${esc(p.name)} 기본 인원">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option ${n === baseOf(p) ? "selected" : ""}>${n}</option>`).join("")}</select></td>
            <td><select class="select" id="pM_${p.code}" aria-label="${esc(p.name)} 최대 인원">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option ${n === p.max_count ? "selected" : ""}>${n}</option>`).join("")}</select></td>
            <td class="l small muted" data-pos-txt></td>
            ${hasFlags ? `<td class="l">${p.kind === "leader" || p.code === "singer" ? "" : `<button type="button" class="linkbtn" data-pos-hide="${p.code}">${off ? "다시 써요" : "숨기기"}</button>`}</td>` : ""}</tr>`; }).join("")}</tbody></table></div>
        <p class="small muted x-m0"><b>짧게</b>는 배치표 · 기록 · 인원 전망처럼 칸이 좁은 곳에 써요. 비우면 이름 그대로.${hasFlags ? ` 숨긴 포지션은 고르는 곳에서 빠지고, 지난 기록에는 그대로 남아요.` : ""}</p>
        ${hasFlags ? `<div class="x-col x-g12">
          ${chips("pCue", "can_cue", "큐시트 올리기")}
          ${chips("pMetro", "can_metro", "메트로놈 함께 맞추기")}
          <p class="small muted x-m0">그 예배에 이 포지션으로 배치된 사람이 할 수 있어요. 큐시트는 리더십도, 메트로놈은 밴드 마스터도 늘 할 수 있어요.</p>
        </div>` : ""}
        <button type="button" class="btn btn-primary btn-sm x-ss" id="sPosSave">저장</button>
        ${hasFlags ? `<div class="x-col x-g8" id="pAddBox"><span class="small"><b>포지션 추가</b></span>
          <div class="x-row x-ac x-g8 x-wrap"><input type="text" class="input" id="pAddN" maxlength="12" placeholder="예: 바이올린" style="width:140px" aria-label="새 포지션 이름">
            <div class="seg" role="group" aria-label="새 포지션 종류" id="pAddK"><button type="button" data-v="band" aria-pressed="true">밴드</button><button type="button" data-v="vocal" aria-pressed="false">보컬</button></div>
            <button type="button" class="btn btn-sm" id="pAdd">추가</button></div></div>` : ""}
      </section>
`; },
    bind: (c) => {
    // 019: 포지션별 기본 / 최대 인원
    const posTxt = () => $$("#posCard tr[data-pos]").forEach((tr) => {
      const c = tr.dataset.pos, b = +$("#pB_" + c).value, m = +$("#pM_" + c).value;
      tr.querySelector("[data-pos-txt]").textContent = tr.hasAttribute("data-off") ? "숨김" : b > m ? "기본이 최대보다 많아요" : b === 0 ? `선택 포지션 · 필요할 때 ${m}자리까지 직접` : m > b ? `${b}자리 + 추가 자리 ${m - b}` : `${b}자리`;
      tr.querySelector("[data-pos-txt]").style.color = b > m ? "var(--bad)" : "";
    });
    if ($("#posCard")) { $("#posCard").addEventListener("change", posTxt); posTxt(); }
    const reload = async () => { window.__allPositions = await loadPositions(true); adDraw(); };
    // 4.4.6 권한 칩 (여러 개 고르기)
    $$("#pCue button, #pMetro button").forEach((b) => (b.onclick = () => b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"))));
    $$("#pAddK button").forEach((b) => (b.onclick = () => $$("#pAddK button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)))));
    if ($("#sPosSave")) $("#sPosSave").onclick = async () => {
      const P = window.__posAll || window.__allPositions || [];
      const flag = (id, code, cur) => { const b = $(`#${id} button[data-pc="${code}"]`); return b ? b.getAttribute("aria-pressed") === "true" : !!cur; };
      const want = P.map((p) => ({ p, b: +$("#pB_" + p.code).value, m: +$("#pM_" + p.code).value,
        n: $("#pN_" + p.code).value.trim(), sh: $("#pS_" + p.code).value.trim() || null,
        cue: flag("pCue", p.code, p.can_cue), metro: flag("pMetro", p.code, p.can_metro) }));
      if (want.some((x) => x.b > x.m)) return toast("기본 인원은 최대 인원보다 많을 수 없어요", 3500);
      if (want.some((x) => !x.n)) return toast("포지션 이름을 비울 수 없어요", 3500);
      if (new Set(want.map((x) => x.n)).size < want.length) return toast("포지션 이름이 겹쳐요", 3500);
      const flagsChanged = (x) => "can_cue" in x.p && (x.cue !== !!x.p.can_cue || x.metro !== !!x.p.can_metro);
      const changed = want.filter((x) => x.b !== baseOf(x.p) || x.m !== x.p.max_count || x.n !== x.p.name || x.sh !== (x.p.short_name || null) || flagsChanged(x));
      if (!changed.length) return toast("바뀐 게 없어요");
      // 줄이는 최대 인원보다 뒷자리에 이미 배치된 예배(오늘 이후)가 있으면 막음
      const lower = changed.filter((x) => x.m < x.p.max_count);
      if (lower.length) {
        const { data: used } = await sb.from("assignments").select("position_code, slot, services!inner(service_date, label, ministry_id)").in("position_code", lower.map((x) => x.p.code)).gte("services.service_date", todayISO());
        const over = (used || []).filter((a) => a.slot > lower.find((x) => x.p.code === a.position_code).m);
        if (over.length) return toast(`${[...new Set(over.map((a) => `${md(a.services.service_date)} ${POS_SHORT[a.position_code] || a.position_code} ${a.slot}`))].slice(0, 4).join(", ")} 자리에 배치돼 있어요. 배치표에서 먼저 빼 주세요`, 5000);
      }
      for (const x of changed) {
        const named = x.n !== x.p.name || x.sh !== (x.p.short_name || null);
        const { error } = await sb.from("positions").update({ base_count: x.b, max_count: x.m, ...(named ? { name: x.n, short_name: x.sh } : {}), ...(flagsChanged(x) ? { can_cue: x.cue, can_metro: x.metro } : {}) }).eq("code", x.p.code);
        if (error) return toast("저장하지 못했어요: " + error.message, 4000);
      }
      window.__allPositions = await loadPositions(true);
      toast(`포지션을 저장했어요 · ${changed.map((x) => `${POS_SHORT[x.p.code] || x.p.name} ${x.b}/${x.m}`).join(", ")}`, 3500);
      if (changed.some(flagsChanged)) adDraw();
    };
    // 4.4.6 추가 · 숨기기 (지우지 않아요)
    if ($("#pAdd")) $("#pAdd").onclick = async () => {
      const P = window.__posAll || [], n = $("#pAddN").value.trim(), kind = $("#pAddK button[aria-pressed=true]")?.dataset.v || "band";
      if (!n) return toast("새 포지션 이름을 적어 주세요");
      if (P.some((p) => p.name === n || (p.short_name || "") === n)) return toast("같은 이름의 포지션이 있어요", 3500);
      const code = "p_" + Date.now().toString(36);
      const { error } = await sb.from("positions").insert({ code, name: n, short_name: n.length <= 6 ? null : n.slice(0, 6), kind, base_count: 1, max_count: 1, sort_order: Math.max(0, ...P.map((p) => p.sort_order || 0)) + 1, is_recruiting: true });
      if (error) return toast("더하지 못했어요: " + error.message, 4000);
      toast(`'${n}' 포지션을 더했어요 · 기본 1자리`); reload();
    };
    $$("[data-pos-hide]").forEach((b) => (b.onclick = async () => {
      const code = b.dataset.posHide, p = (window.__posAll || []).find((x) => x.code === code); if (!p) return;
      if (p.active === false) {
        const { error } = await sb.from("positions").update({ active: true }).eq("code", code);
        if (error) return toast("바꾸지 못했어요: " + error.message, 4000);
        toast(`'${p.name}'${eul(p.name)} 다시 써요`); return reload();
      }
      // 쓰는 곳이 있으면 숨기지 않아요: 활동 중인 팀원(주 · 추가 포지션) · 오늘 이후 배치
      const [{ data: m1 }, { data: m2 }, { data: as }] = await Promise.all([
        sb.from("members").select("name").eq("main_position", code).eq("is_active", true),
        sb.from("member_extra_positions").select("member_id, members!inner(name, is_active)").eq("position_code", code).eq("members.is_active", true),
        sb.from("assignments").select("id, services!inner(service_date)").eq("position_code", code).gte("services.service_date", todayISO()).limit(1),
      ]);
      const who = [...(m1 || []).map((x) => x.name), ...(m2 || []).map((x) => x.members?.name)].filter(Boolean);
      if (who.length) return toast(`${who.slice(0, 3).join(", ")}${who.length > 3 ? ` 외 ${who.length - 3}명` : ""}의 포지션이에요. 멤버 정보에서 먼저 바꿔 주세요`, 5000);
      if ((as || []).length) return toast("오늘 이후 배치표에 이 포지션이 있어요. 배치표에서 먼저 빼 주세요", 5000);
      const { error } = await sb.from("positions").update({ active: false }).eq("code", code);
      if (error) return toast("숨기지 못했어요: " + error.message, 4000);
      toast(`'${p.name}'${eul(p.name)} 숨겼어요 · 지난 기록은 그대로예요`); reload();
    }));
    }, });
  card("listCard", { cat: "member", at: 20, adv: true, name: "고르기 목록",
    html: (c) => { return `
      <section class="card bordered x-col x-g14" id="listCard">
        <h2 class="x-h">고르기 목록</h2>
        <p class="small muted x-m0">화면에서 고르는 목록이에요. 사유는 지난 기록에 적힌 글자 그대로 남아요(목록에서 빼도 지워지지 않아요).</p>
        <div id="listBody" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:22px 32px;align-items:start"></div>
        <div class="x-row x-ac x-g8 x-wrap"><span class="small x-b">${ACT.n("meeting")} 연속 결석 경고</span>
          <select class="select x-wa" id="lStreak" aria-label="${ACT.n("meeting")} 연속 결석 경고 기준">${Array.from({ length: 19 }, (_, i) => i + 2).map((n) => `<option value="${n}" ${n === streakLimit() ? "selected" : ""}>${n}회부터</option>`).join("")}</select>
          <span class="small muted">멤버 · 출석 · 대시보드에 빨간 표시</span></div>
        <button type="button" class="btn btn-primary btn-sm x-ss" id="lSave">저장</button>
      </section>
`; },
    bind: (c) => {
    bindLists();
    }, });

  //  swOf(분류, 순서, 키, 글, 확인 창 함수, 더 넣을 것) — 제품 파일이 스위치 글 표와 함께 AD.sw를 부르는 짧은 모양 (4.3.5.1 assets/admin.js에서)
  const swOf = (cat, at, key, o, impact, extra = {}) => sw(key, { cat, at, ...o, impact: (off) => impact(key, off), ...extra });
  Object.assign(AD, { setCat, card, sw, swOf, headCount, eul, advOpen, advSet, advRow, advBind });
  AD.page("settings", renderSettings, { arg: true });
})();
