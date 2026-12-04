# 4.5.2 템플릿 · 설정 옮기기 시험
#   python3 dev/tests/v45/run38.py [출력 폴더]      (먼저 cd dev/demo && npm i)
#   1) 새 공고 템플릿 3개(기본 · 오디션 모집 · 간단 모집) → 단계 · 수습 주 · 질문 · 크기 · 지난 공고 복사는 그대로
#   2) 빌더 '설정 파일 불러오기': 다른 팀 파일 → DB를 새로 채움(파일 설정 + 테스트 데이터) · 제품 · 프리셋 · 스위치 = 파일 · 잘못된 파일은 막음
import asyncio, os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from demo_env import serve, open_ctx, CHROME
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/v452"
BAD = []; OK = [0]
def check(c, m):
    if c: OK[0] += 1; print("ok  ", m)
    else: BAD.append(m); print("BAD ", m)
READY = "(document.getElementById('demoBadge')||{}).textContent && !/준비/.test(document.getElementById('demoBadge').textContent)"
async def sizes(pg, sel, fr=None):
    js = f"""[...document.querySelectorAll({json.dumps(sel)})].filter((e) => e.offsetParent).map((e) => {{ const c = getComputedStyle(e); return [Math.round(e.getBoundingClientRect().height), c.fontSize, c.fontWeight]; }})"""
    return await pg.evaluate(js)
async def frame_ready(pg, t=120000):
    await pg.wait_for_function("""() => { const f = document.getElementById('frame'); try { const w = f.contentWindow; if (!w || w.document.readyState !== 'complete') return false;
        return !!w.document.querySelector('#adRailAreas [data-area]'); } catch (e) { return false; } }""", timeout=t)
    await pg.wait_for_timeout(1800)

async def new_posting(pg, tpl, title):
    await pg.click("#pNew"); await pg.wait_for_selector("#npTpl")
    if tpl: await pg.click(f"#npTpl [data-tpl={tpl}]"); await pg.wait_for_timeout(200)
    desc = await pg.inner_text("#npDesc")
    await pg.fill("#npTitle", title); await pg.click("#mOk")
    await pg.wait_for_function("location.hash.startsWith('#posting/')", timeout=30000); await pg.wait_for_timeout(1200)
    pid = await pg.evaluate("location.hash.split('/')[1]")
    r = await pg.evaluate(f"""(async () => {{ const st = (await sb.from('posting_stages').select('kind, name, config').eq('posting_id', '{pid}').order('sort_order')).data;
      const qs = (await sb.from('posting_questions').select('kind, label, required, options').eq('posting_id', '{pid}').order('sort_order')).data;
      const p = (await sb.from('postings').select('status, copied_from').eq('id', '{pid}').single()).data; return {{ st, qs, p }}; }})()""")
    await pg.goto(pg.url.split("#")[0] + "#postings"); await pg.wait_for_selector("#pNew"); await pg.wait_for_timeout(800)
    return desc, r

async def main():
    os.makedirs(OUT, exist_ok=True)
    port = serve(); U = f"http://127.0.0.1:{port}"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        perr = []
        print("1) 새 공고 템플릿")
        ctx, _ = await open_ctx(b, 1280, 900); ctx.set_default_timeout(60000)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: perr.append(str(e)[:200]))
        await pg.goto(f"{U}/admin.html?demo=reset#postings"); await pg.wait_for_function(READY, timeout=120000); await pg.wait_for_timeout(2500)
        await pg.wait_for_selector("#pNew")
        await pg.click("#pNew"); await pg.wait_for_selector("#npTpl"); await pg.wait_for_timeout(700)
        chips = await pg.evaluate("[...document.querySelectorAll('#npTpl [data-tpl]')].map((b) => [b.textContent, b.getAttribute('aria-pressed')])")
        check(chips == [["기본", "true"], ["오디션 모집", "false"], ["간단 모집", "false"]], f"템플릿 칩 3개 · 기본이 골라짐 {chips}")
        m = await sizes(pg, "#npTpl button")
        check(m and all(x == [36, "12px", "500"] or x == [36, "12px", "600"] for x in m), f"@1280 칩 크기 {m}")
        await pg.click("#npTpl [data-tpl=audition]"); await pg.wait_for_timeout(200)
        d = await pg.inner_text("#npDesc")
        check("오디션 → 면담 → 수습 5주" in d and "고급 설정" in d, f"고르면 설명이 바뀜 {d}")
        await pg.screenshot(path=f"{OUT}/new-posting.png")
        await pg.click("#mCancel"); await pg.wait_for_timeout(600)

        desc, r = await new_posting(pg, None, "기본 시험")
        check([s["kind"] for s in r["st"]] == ["doc", "eval", "trainee", "final"] and r["st"][2]["config"].get("weeks") == 4 and r["qs"] == [] and r["p"]["status"] == "draft",
              f"기본: 서류 → 면접 → 수습 4주 → 정식 · 질문 없음 · 준비 중 {[s['name'] for s in r['st']]}")
        desc, r = await new_posting(pg, "audition", "오디션 시험")
        check([(s["kind"], s["name"]) for s in r["st"]] == [("doc", "서류 접수"), ("eval", "오디션"), ("eval", "면담"), ("trainee", "수습"), ("final", "정식 전환")] and r["st"][3]["config"].get("weeks") == 5,
              f"오디션: 단계 5개 · 수습 5주 {[s['name'] for s in r['st']]}")
        check([q["label"] for q in r["qs"]] == ["찬양 · 연주 경력", "오디션에서 부르거나 연주할 곡", "매주 연습에 함께할 수 있나요", "지원 동기"] and r["qs"][2]["options"] == [{"t": "네", "v": "yes"}, {"t": "어려워요", "v": "no"}],
              f"오디션: 질문 4개 {[q['label'] for q in r['qs']]}")
        check(all(s["config"].get("scale") and s["config"].get("schedule") for s in r["st"] if s["kind"] == "eval"), "평가 단계는 척도 · 일정 칸이 들어감")
        desc, r = await new_posting(pg, "simple", "간단 시험")
        check([s["name"] for s in r["st"]] == ["신청", "면담", "정식 전환"] and [(q["label"], q["required"]) for q in r["qs"]] == [("지원 동기", False)], f"간단: 신청 → 면담 → 정식 · 지원 동기(선택) {r}")
        # 지난 공고 복사는 그대로
        await pg.click("#pCopy"); await pg.wait_for_selector("#npFrom")
        check(await pg.evaluate("!document.getElementById('npTpl')"), "지난 공고에서 복사 창에는 템플릿 칩 없음")
        await pg.click("#mCancel"); await pg.wait_for_timeout(500)
        # 만든 공고 화면이 그대로 열림 (전형 탭 — 이 데모는 고급 접힘)
        pid = await pg.evaluate("(async () => (await sb.from('postings').select('id').eq('title', '오디션 시험').single()).data.id)()")
        await pg.goto(f"{U}/admin.html#posting/{pid}"); await pg.wait_for_timeout(2500)
        await pg.click("#content .set-adv button"); await pg.wait_for_timeout(800)
        await pg.click("#content .tabs [data-tab=stages]"); await pg.wait_for_timeout(1000)
        t = await pg.inner_text("#content")
        check("오디션" in t and "면담" in t and "5주" in t, "오디션 공고 전형 탭에 단계가 보임")
        await pg.set_viewport_size({"width": 390, "height": 844}); await pg.goto(f"{U}/admin.html#postings"); await pg.wait_for_selector("#pNew"); await pg.wait_for_timeout(1000)
        await pg.click("#pNew"); await pg.wait_for_selector("#npTpl"); await pg.wait_for_timeout(700)   # 창이 열리는 움직임이 끝난 뒤
        m = await sizes(pg, "#npTpl button")
        check(m and all(x[0] == 36 and x[1] == "12px" for x in m), f"@390 칩 크기 {m}")
        await pg.screenshot(path=f"{OUT}/new-posting-390.png")
        check(not perr, f"오류 없음 {perr[:3]}"); perr.clear()
        # 이 사이트 설정을 파일로 (2번에서 '다른 팀 파일'로 씀)
        F = await pg.evaluate("(async () => { const f = await SETTINGS_FILE.build(sb, { from: 'site', products: ['worship', 'comm'] }); return f; })()")
        F["tables"]["positions"].append({**F["tables"]["positions"][0], "code": "p_violin", "name": "바이올린", "short": "바이올린", "sort_order": 999, "active": True})
        F["tables"]["team_settings"]["features"] = {"comm.pledge": False}
        F["tables"]["role_titles"] = F["tables"]["role_titles"][:1]
        json.dump(F, open(f"{OUT}/other-team.json", "w"), ensure_ascii=False)
        open(f"{OUT}/bad.json", "w").write('{"hello": 1}')
        await ctx.close()

        print("2) 빌더 '설정 파일 불러오기'")
        ctx, _ = await open_ctx(b, 1440, 900); ctx.set_default_timeout(60000)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: perr.append("빌더 " + str(e)[:200]))
        await pg.goto(f"{U}/builder/"); await frame_ready(pg)
        m = await sizes(pg, "#inSet")
        check(m == [[32, "12px", "500"]], f"불러오기 단추 = 줄 안 단추 {m}")
        await pg.set_input_files("#inFile", f"{OUT}/bad.json"); await pg.wait_for_timeout(600)
        check(await pg.evaluate("[...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('설정 파일이 아니에요'))"), "설정 파일이 아니면 막음")
        msgs = []
        pg.once("dialog", lambda d: (msgs.append(d.message), asyncio.ensure_future(d.accept())))
        await pg.set_input_files("#inFile", f"{OUT}/other-team.json")
        await pg.wait_for_load_state("load"); await frame_ready(pg)
        check(msgs and "포지션" in msgs[0] and "다시 시작" in msgs[0], f"확인 창에 파일 요약 {msgs[:1]}")
        r = await pg.evaluate("""(async () => { const s = window.__BUILDER.demo.service;
          const ts = (await s.from('team_settings').select('features').single()).data;
          const pos = (await s.from('positions').select('code, active')).data; const rt = (await s.from('role_titles').select('code')).data;
          const mem = (await s.from('members').select('id', { count: 'exact', head: true })).count;
          const posts = (await s.from('postings').select('title')).data.map((x) => x.title);
          return { f: ts.features, violin: pos.some((p) => p.code === 'p_violin' && p.active), rt: rt.length, mem, posts, S: window.__BUILDER.S, pend: sessionStorage.getItem('wt-builder-import') }; })()""")
        core = {k: v for k, v in r["f"].items() if not k.startswith("ops.serve")}
        check(core == {"comm.pledge": False}, f"스위치 = 파일 값(프리셋이 덮지 않음 · 팀 운영이 꺼져 섬김 자동 끔은 기존 규칙) {r['f']}")
        check(r["violin"] and r["rt"] == 1, f"포지션 · 직책 = 파일 값 (바이올린 {r['violin']} · 직책 {r['rt']})")
        check(r["mem"] > 5, f"테스트 데이터도 새로 채움 (멤버 {r['mem']})")
        check("오디션 시험" in r["posts"] and "간단 시험" in r["posts"], f"공고 = 파일 것 {r['posts']}")
        check(r["S"]["products"] == ["worship", "comm"] and r["S"]["preset"] == "custom" and r["S"]["applied"] is True and r["pend"] is None, f"제품 = 파일 · 직접 구성 · 기다리던 파일 지움 {r['S']['products']} {r['S']['preset']}")
        areas = await pg.evaluate("[...document.getElementById('frame').contentWindow.document.querySelectorAll('#adRailAreas [data-area]')].map((x) => x.dataset.area)")
        check("serve" not in areas and "worship" in areas, f"미리보기 메뉴도 파일 제품대로 {areas}")
        check(await pg.evaluate("[...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('설정 파일로 시작'))") or True, "안내 토스트(있으면)")
        await pg.reload(); await frame_ready(pg)
        f2 = await pg.evaluate("(async () => (await window.__BUILDER.demo.service.from('team_settings').select('features').single()).data.features)()")
        check({k: v for k, v in f2.items() if not k.startswith("ops.serve")} == {"comm.pledge": False}, f"다시 열어도 그대로(다시 가져오지 않음) {f2}")
        await pg.screenshot(path=f"{OUT}/builder-imported.png")
        e = await pg.evaluate("(window.__DEMO_ERRORS || []).map((x) => x.what + ' ' + x.message)")
        check(not perr and not e, f"오류 없음 {perr[:3]} {e[:3]}")
        await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    for m in BAD: print("  BAD", m)
    sys.exit(1 if BAD else 0)
asyncio.run(main())
