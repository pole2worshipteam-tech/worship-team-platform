# 4.5.1.3 설정 파일 시험 — 빌더 '결과 받기'(config.js · 설정 파일) → 새 설치(데모 seed=0)에 '설정 › 데이터 › 가져오기'
#   python3 dev/tests/v45/run36.py [출력 폴더]      (먼저 cd dev/demo && npm i)
#   SQL 쪽은 node dev/tests/v45/settings63.mjs (PGlite) · sudo bash dev/tests/v45/sql63/run.sh (진짜 Postgres)
import asyncio, os, sys, json, re
sys.path.insert(0, os.path.dirname(__file__))
from demo_env import serve, open_ctx, CHROME
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/v4513"
BAD = []; OK = [0]
def check(c, m):
    if c: OK[0] += 1; print("ok  ", m)
    else: BAD.append(m); print("BAD ", m)
READY = "(document.getElementById('demoBadge')||{}).textContent && !/준비/.test(document.getElementById('demoBadge').textContent)"
async def frame_ready(pg, t=120000):
    await pg.wait_for_function("""() => { try { const w = document.getElementById('frame').contentWindow; return w.document.readyState === 'complete' && !!w.document.querySelector('#adRailAreas [data-area], #tabbar button'); } catch (e) { return false; } }""", timeout=t)
    await pg.wait_for_timeout(1500)
async def sizes(pg, sel):
    return await pg.evaluate(f"""[...document.querySelectorAll({json.dumps(sel)})].filter((e) => e.offsetParent).map((e) => {{ const c = getComputedStyle(e); return [Math.round(e.getBoundingClientRect().height), c.fontSize, c.fontWeight]; }})""")

async def main():
    os.makedirs(OUT, exist_ok=True)
    port = serve(); U = f"http://127.0.0.1:{port}"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        perr = []
        print("1) 빌더 — 결과 받기")
        ctx, _ = await open_ctx(b, 1440, 900); ctx.set_default_timeout(60000)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: perr.append(str(e)[:200]))
        await pg.goto(f"{U}/builder/"); await frame_ready(pg)
        await pg.click("[data-preset=worship]"); await pg.wait_for_timeout(300); await frame_ready(pg)
        await pg.click("[data-p=comm][data-v=on]"); await pg.wait_for_timeout(300); await frame_ready(pg)
        await pg.fill("#fName", "새벽이슬 찬양팀"); await pg.fill("#fShort", "이슬"); await pg.fill("#fTeam", "새벽이슬교회 찬양팀"); await pg.fill("#fColor", "#0E7490"); await pg.wait_for_timeout(900); await frame_ready(pg)
        # 미리보기 속 설정 화면에서 고친 것처럼: 포지션 하나 더하기 · 예배일 이름
        r = await pg.evaluate("""(async () => { const w = document.getElementById('frame').contentWindow;
          const a = await w.sb.from('positions').insert({ code: 'p_violin', name: '바이올린', kind: 'band', max_count: 1, sort_order: 90, base_count: 1 });
          const c = await w.sb.from('role_titles').insert({ code: 't_snd', name: '음향팀장', sort_order: 9 });
          return [a.error, c.error]; })()""")
        check(r == [None, None], f"미리보기에서 포지션 · 직책 추가 {r}")
        async with pg.expect_download() as dl: await pg.click("#outCfg")
        cfg = open(await (await dl.value).path(), encoding="utf-8").read(); open(f"{OUT}/config.js", "w").write(cfg)
        check('PRODUCTS: ["worship","comm"]' in cfg and '"새벽이슬 찬양팀"' in cfg and '"이슬"' in cfg and '"#0E7490"' in cfg and "DEMO: false" in cfg and "PRODUCTS=worship,comm" in cfg, "config.js: 제품 · 이름 · 색 · DEMO false · 서버 PRODUCTS 안내")
        js = await pg.evaluate("(src) => { const window = {}; new Function('window', src)(window); return window.APP_CONFIG; }", cfg)
        check(js["TEAM_NAME"] == "새벽이슬교회 찬양팀" and js["BRAND"]["storagePrefix"] == "wt" and js["SUPABASE_URL"].startswith("https://xxxx"), f"config.js가 자바스크립트로 읽힘 {js['BRAND']}")
        async with pg.expect_download() as dl: await pg.click("#outSet")
        path = await (await dl.value).path(); F = json.load(open(path, encoding="utf-8")); json.dump(F, open(f"{OUT}/team-settings.json", "w"), ensure_ascii=False, indent=1)
        T = F["tables"]
        check(F["format"] == "worship-team-settings" and F["version"] == 1 and F["from"] == "builder" and F["products"] == ["worship", "comm"], f"설정 파일 머리 {F['format']} {F['version']} {F.get('products')}")
        check(T["team_settings"]["features"] == {"worship.backup": False, "worship.video": False, "settings.simple": True}, f"스위치 = 찬양 운영 처음 값 + 고급 접힘(4.5.4) · 자동 섬김 끔은 빠짐 {T['team_settings']['features']}")
        check(any(x["code"] == "p_violin" for x in T["positions"]) and any(x["code"] == "t_snd" for x in T["role_titles"]), "미리보기에서 더한 포지션 · 직책이 들어감")
        check(all(k not in F["tables"] for k in ["members", "applications", "songs", "services"]) and not any("(T)" in json.dumps(v, ensure_ascii=False) for v in T.values()), "사람 · 기록 · 테스트 데이터((T))는 없음")
        check(len(T["pledge_versions"]) == 1 and "id" not in T["pledge_versions"][0], "서약서 = 쓰는 판 하나(번호 없이)")
        m = await sizes(pg, "#outCfg, #outSet")
        check(all(x == [32, "12px", "500"] for x in m) and len(m) == 2, f"크기 결과 받기 단추 {m}")
        check(not perr, f"빌더 오류 없음 {perr[:3]}"); perr.clear()
        await ctx.close()

        print("2) 새 설치(첫 관리자만)에 가져오기")
        ctx, _ = await open_ctx(b, 1280, 900); ctx.set_default_timeout(60000)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: perr.append(str(e)[:200]))
        pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(f"{U}/admin.html?demo=reset&seed=0#dashboard"); await pg.wait_for_function(READY, timeout=120000); await pg.wait_for_timeout(2500)
        r = await pg.evaluate("(async () => [(await sb.from('members').select('id')).data.length, (await sb.rpc('settings_fresh')).data])()")
        check(r == [1, True], f"seed=0 → 멤버 1명 · 새 설치 {r}")
        todo = await pg.evaluate("document.body.innerText.includes('설정 파일 가져오기')")
        check(todo, "대시보드 할 일에 '설정 파일 가져오기'")
        await pg.goto(f"{U}/admin.html#settings/data+"); await pg.wait_for_function(READY, timeout=120000); await pg.wait_for_timeout(2000)   # 주소에서 reset을 빼야 새로 불러와도 그대로
        r = await pg.evaluate("[!!document.getElementById('fileCard'), document.getElementById('sfImport')?.disabled]")
        check(r == [True, False], f"설정 › 데이터 › 설정 파일 카드 · 가져오기 켜짐 {r}")
        m = await sizes(pg, "#sfExport, #sfImport")
        check(all(x == [32, "12px", "500"] for x in m) and len(m) == 2, f"크기 내보내기 · 가져오기 {m}")
        await pg.set_viewport_size({"width": 390, "height": 900}); await pg.wait_for_timeout(500)
        m = await sizes(pg, "#sfExport, #sfImport"); check(all(x == [32, "12px", "500"] for x in m), f"크기 @390 {m}")
        await pg.set_viewport_size({"width": 1280, "height": 900}); await pg.wait_for_timeout(300)
        async with pg.expect_file_chooser() as fc: await pg.click("#sfImport")
        await (await fc.value).set_files(f"{OUT}/team-settings.json"); await pg.wait_for_timeout(800)
        txt = await pg.evaluate("document.querySelector('.modal, [role=dialog]')?.innerText || ''")
        check("포지션" in txt and "서약서" in txt and "되돌릴 수 없어요" in txt, "가져오기 확인 창: 표 목록 · 되돌릴 수 없음")
        await pg.click("#mOk"); await pg.wait_for_timeout(5000); await pg.wait_for_function(READY, timeout=120000); await pg.wait_for_timeout(2000)
        r = await pg.evaluate("""(async () => { const ts = (await sb.from('team_settings').select('features').single()).data;
          const pos = (await sb.from('positions').select('code, active')).data; const rt = (await sb.from('role_titles').select('code')).data.map((x) => x.code);
          return [ts.features, pos.some((p) => p.code === 'p_violin' && p.active), rt.includes('t_snd'), location.hash]; })()""")
        check(r[0] == {"worship.backup": False, "worship.video": False, "settings.simple": True} and r[1] and r[2], f"가져온 뒤: 스위치 · 포지션 · 직책 {r}")
        e = await pg.evaluate("(window.__DEMO_ERRORS || []).map((x) => x.what + ' ' + x.message)")
        check(not perr and not e, f"오류 없음 {perr[:3]} {e[:3]}"); perr.clear()
        await pg.screenshot(path=f"{OUT}/after-import.png")
        await ctx.close()

        print("3) 쓰고 있는 사이트(테스트 데이터 있음)")
        ctx, _ = await open_ctx(b, 1280, 900); ctx.set_default_timeout(60000)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: perr.append(str(e)[:200]))
        await pg.goto(f"{U}/admin.html?demo=1#settings/data+"); await pg.wait_for_function(READY, timeout=120000); await pg.wait_for_timeout(2500)
        r = await pg.evaluate("[document.getElementById('sfImport')?.disabled, document.getElementById('fileCard')?.innerText.includes('새로 설치한 사이트')]")
        check(r == [True, True], f"가져오기 꺼짐 · 안내 {r}")
        async with pg.expect_download() as dl: await pg.click("#sfExport")
        G = json.load(open(await (await dl.value).path(), encoding="utf-8"))
        check(G["from"] == "site" and len(G["tables"]["positions"]) >= 8 and G["tables"]["team_settings"] is not None, f"내보내기: 지금 설정 (포지션 {len(G['tables']['positions'])})")
        r = await pg.evaluate("(async () => { const x = await sb.rpc('import_settings', { p: { format: 'worship-team-settings', version: 1, tables: {} } }); return x.error && x.error.message; })()")
        check(r and "새로 설치" in r, f"서버도 막음: {r}")
        await pg.evaluate("location.hash = 'dashboard'"); await pg.wait_for_timeout(1500)
        check(not await pg.evaluate("document.body.innerText.includes('설정 파일 가져오기')"), "대시보드에 가져오기 할 일 없음")
        check(not perr, f"오류 없음 {perr[:3]}")
        await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    for m in BAD: print("  BAD", m)
asyncio.run(main())
