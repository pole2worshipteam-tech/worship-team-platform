# 4.5.1.1 앱 빌더 시험 — builder/ (프리셋 · 제품 · 이름 · 색 → 실제 앱 미리보기)
#   python3 dev/tests/v45/run35.py [출력 폴더]      (먼저 cd dev/demo && npm i)
#   1) 빌더가 열리고 미리보기(리더십 대시보드)가 뜸 · 데모 DB는 빌더 창 하나(iframe은 같이 씀) · 오류 0
#   2) 프리셋 4개: 미리보기 메뉴 · 설정 분류가 run12 기대값 · 제품 안 스위치 처음 값(찬양 운영 = 백업찬양 · 영상 끔, 통합 = 생일선물 · 양육 끔)
#      팀 운영 프리셋은 찬양 운영 다음에 골라도 섬김이 켜짐(자동 섬김 끔 되돌림)
#   3) 제품 하나 더하기 → '직접 구성' · 마지막 제품은 못 뺌 · 팀원 · 수습생 화면 탭
#   4) 이름 · 색 → 미리보기 창 제목 · 색 토큰 · 보던 화면(#settings/team) 그대로
#   5) 미리보기에서 스위치를 끄면 왼쪽 목록이 따라감 · 빌더를 다시 열어도 고른 값 · DB가 남음 · 처음 데이터로
#   6) 크기 규칙: 빌더 단추 · 칩 · 입력칸 (1280 · 390)
import asyncio, os, sys, json, re
sys.path.insert(0, os.path.dirname(__file__))
from demo_env import serve, open_ctx, CHROME
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/v4511"
BAD = []; OK = [0]
def check(c, m):
    if c: OK[0] += 1; print("ok  ", m)
    else: BAD.append(m); print("BAD ", m)
PRODS = ["worship", "ops", "people", "comm"]
def areas_expected(P, serve=True):
    f = {p: p in P for p in PRODS}; s = f["ops"] and serve
    a = {"home": ["dashboard"]}
    x = (["schedule", "lineup"] if s else []) + (["attendance"] if f["ops"] else [])
    if x: a["serve"] = x
    if f["worship"]: a["worship"] = ["conti", "songs", "history"]
    a["people"] = ["members"] + (["pipeline", "forecast"] if f["people"] else [])
    a["comm"] = ["notify"] + (["sharing"] if f["comm"] else [])
    return a

async def frame_ready(pg, want_path=None, t=60000):
    # iframe이 새로 불러와지고 리더/팀원 화면이 그려질 때까지
    await pg.wait_for_function("""(want) => { const f = document.getElementById('frame'); try { const w = f.contentWindow; if (!w || w.document.readyState !== 'complete') return false;
        if (want && !w.location.pathname.endsWith(want)) return false; return !!(w.document.querySelector('#adRailAreas [data-area]') || w.document.querySelector('#tabbar button')); } catch (e) { return false; } }""", arg=want_path, timeout=t)
    await pg.wait_for_timeout(1800)
async def F(pg, js): return await pg.evaluate(f"(() => {{ const w = document.getElementById('frame').contentWindow; return ({js}); }})()")
async def menus(pg):
    fr = pg.frame_locator("#frame"); out = {}
    areas = await F(pg, "[...w.document.querySelectorAll('#adRailAreas [data-area]')].map((x) => x.dataset.area)")
    for a in areas:
        await fr.locator(f"#adRailAreas [data-area={a}]").click(); await pg.wait_for_timeout(200)
        out[a] = await F(pg, "[...w.document.querySelectorAll('#adItems [data-nav]')].map((x) => x.dataset.nav)")
    return out
async def errs(pg): return await pg.evaluate("(window.__DEMO_ERRORS || []).splice(0).map((e) => e.what + ' → ' + e.message)")

async def main():
    os.makedirs(OUT, exist_ok=True)
    port = serve(); U = f"http://127.0.0.1:{port}"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx, _ = await open_ctx(b, 1440, 900)
        pg = await ctx.new_page(); perr = []
        pg.on("pageerror", lambda e: perr.append("빌더 " + str(e)[:200]))
        pg.on("frameattached", lambda fr: None)
        ctx.on("page", lambda x: None)
        def frame_err(e): perr.append("미리보기 " + str(e)[:200])
        pg.on("console", lambda m: m.type == "error" and "[데모]" in m.text and perr.append(m.text[:200]))

        print("1) 빌더 열기")
        await pg.goto(f"{U}/builder/"); await frame_ready(pg, "admin.html", 120000)
        await pg.screenshot(path=f"{OUT}/builder-all.png")
        check(await pg.evaluate("document.getElementById('wait').hidden"), "준비 안내가 사라짐")
        r = await F(pg, "[w.location.pathname.endsWith('admin.html'), !!w.__DEMO, typeof w.__DEMO_ERRORS, !!w.document.getElementById('demoBadge')]")
        check(r[0] and r[1] and not r[3], f"미리보기 = admin.html 데모 · 데모 표시는 숨김 {r}")
        n = await pg.evaluate("performance.getEntriesByType('resource').filter((x) => /pglite\\.wasm/.test(x.name)).length")
        n2 = await F(pg, "w.performance.getEntriesByType('resource').filter((x) => /pglite\\.wasm/.test(x.name)).length")
        check(n == 1 and n2 == 0, f"Postgres는 빌더 창에서 한 번만 받음 (빌더 {n} · 미리보기 {n2})")
        got = await menus(pg)
        check(got == areas_expected(PRODS), f"처음(통합 운영) 미리보기 메뉴 {got if got != areas_expected(PRODS) else ''}")
        fe = await pg.evaluate("(async () => (await window.__BUILDER.demo.service.from('team_settings').select('features').single()).data.features)()")
        check(fe == {"people.gift": False, "people.nurture": False, "settings.simple": True}, f"처음 열면 통합 운영 스위치 처음 값이 들어감 · 고급 접힘은 남음(4.5.4) {fe}")
        e = await errs(pg); check(not e and not perr, f"오류 없음 {e[:3]} {perr[:3]}"); perr.clear()

        print("2) 프리셋")
        for key, P, featx in [("worship", ["worship"], {"worship.backup": False, "worship.video": False}), ("ops", ["ops"], {}), ("all", PRODS, {"people.gift": False, "people.nurture": False})]:
            await pg.click(f"[data-preset={key}]"); await pg.wait_for_timeout(400); await frame_ready(pg, "admin.html")
            got = await menus(pg); exp = areas_expected(P)
            check(got == exp, f"프리셋 {key}: 미리보기 메뉴" + ("" if got == exp else f" {got} ≠ {exp}"))
            cfg = await F(pg, "w.APP_CONFIG.PRODUCTS")
            check(cfg == P, f"프리셋 {key}: 미리보기 APP_CONFIG.PRODUCTS {cfg}")
            fe = await pg.evaluate("(async () => (await window.__BUILDER.demo.service.from('team_settings').select('features').single()).data.features)()")
            core = {k: v for k, v in fe.items() if not k.startswith("ops.serve") and k != "settings.simple"}
            check(core == featx and fe.get("settings.simple") is True, f"프리셋 {key}: 제품 안 스위치 처음 값 {fe}")
            lst = await pg.evaluate("[...document.querySelectorAll('.bd-feat li')].map((x) => x.dataset.feat + ':' + x.querySelector('.st').textContent)")
            check(all((k + ":끔") in lst for k in featx), f"프리셋 {key}: 왼쪽 목록에 끈 기능 {lst}")
            await pg.screenshot(path=f"{OUT}/preset-{key}.png")
        e = await errs(pg); check(not e and not perr, f"오류 없음 {e[:3]} {perr[:3]}"); perr.clear()

        print("3) 제품 바꾸기 · 팀원 화면")
        await pg.click("[data-p=comm][data-v=on]"); await pg.wait_for_timeout(400); await frame_ready(pg)
        r = await pg.evaluate("[window.__BUILDER.S.preset, window.__BUILDER.S.products]")
        check(r == ["all", PRODS], f"이미 켠 제품을 다시 눌러도 그대로 {r}")
        await pg.click("[data-preset=worship]"); await pg.wait_for_timeout(400); await frame_ready(pg)
        await pg.click("[data-p=comm][data-v=on]"); await pg.wait_for_timeout(400); await frame_ready(pg)
        r = await pg.evaluate("[window.__BUILDER.S.preset, window.__BUILDER.S.products, document.querySelector('[data-preset=custom]').getAttribute('aria-pressed')]")
        check(r == ["custom", ["worship", "comm"], "true"], f"찬양 운영 + 소통 → 직접 구성 {r}")
        got = await menus(pg); check(got == areas_expected(["worship", "comm"]), f"찬양 + 소통 메뉴 {got}")
        await pg.click("[data-p=worship][data-v=off]"); await pg.wait_for_timeout(300)
        await pg.click("[data-p=comm][data-v=off]"); await pg.wait_for_timeout(500)
        r = await pg.evaluate("[window.__BUILDER.S.products, document.querySelector('.toast')?.textContent || '']")
        check(r[0] == ["comm"] and "하나는" in r[1], f"마지막 제품은 못 뺌 {r}")
        await pg.click("[data-preset=all]"); await pg.wait_for_timeout(400); await frame_ready(pg)
        await pg.click("#viewSeg [data-view=member]"); await frame_ready(pg, "me.html")
        tabs = await F(pg, "[...w.document.querySelectorAll('#tabbar button')].map((x) => x.dataset.tab)")
        w = await pg.evaluate("document.getElementById('frame').getBoundingClientRect().width")
        check(tabs == ["home", "worship", "serve", "pray"] and w <= 391, f"팀원 화면: 탭 {tabs} · 휴대폰 폭 {w}")
        who = await F(pg, "w.ME && w.ME.me && w.ME.me.name")
        check(who == "김하늘(T)", f"팀원 화면 = 김하늘(T) ({who})")
        await pg.screenshot(path=f"{OUT}/member.png")
        await pg.click("#viewSeg [data-view=trainee]"); await frame_ready(pg, "me.html")
        r = await F(pg, "[w.ME && w.ME.me && w.ME.me.status, [...w.document.querySelectorAll('#tabbar button')].map((x) => x.dataset.tab)]")
        check(r[0] == "trainee" and "serve" not in r[1], f"수습생 화면 {r}")
        await pg.click("#viewSeg [data-view=admin]"); await frame_ready(pg, "admin.html")

        print("4) 이름 · 색 · 보던 화면")
        await pg.click("[data-go='settings/team']"); await frame_ready(pg, "admin.html")
        await pg.fill("#fName", "새벽이슬 찬양팀"); await pg.fill("#fShort", "이슬"); await pg.fill("#fTeam", "새벽이슬교회 찬양팀")
        await pg.fill("#fColor", "#0E7490"); await pg.wait_for_timeout(1000); await frame_ready(pg, "admin.html")
        r = await F(pg, "[w.document.title, w.BRAND.name, w.BRAND.short, w.BRAND.color, w.location.hash, getComputedStyle(w.document.documentElement).getPropertyValue('--c-410a85').trim()]")
        check("새벽이슬 찬양팀" in r[0] and r[1] == "새벽이슬 찬양팀" and r[2] == "이슬" and r[3].upper() == "#0E7490", f"미리보기 이름 · 색 {r[:4]}")
        check(r[4] == "#settings/team", f"보던 화면 그대로 {r[4]}")
        check(r[5] not in ("65 10 133", ""), f"색 토큰이 바뀜 (--c-410a85 = {r[5]})")
        await pg.screenshot(path=f"{OUT}/brand.png")
        e = await errs(pg); check(not e and not perr, f"오류 없음 {e[:3]} {perr[:3]}"); perr.clear()

        print("5) 미리보기에서 고친 것 · 다시 열기 · 처음 데이터로")
        await F(pg, "w.sb.from('team_settings').update({ features: { 'people.gift': false, 'people.nurture': false, 'comm.pledge': false } }).eq('id', 1).then(() => 1)")
        await pg.wait_for_timeout(4000)
        lst = await pg.evaluate("[...document.querySelectorAll('.bd-feat li')].map((x) => x.dataset.feat + ':' + x.querySelector('.st').textContent)")
        check("comm.pledge:끔" in lst, f"미리보기에서 끈 다짐이 왼쪽 목록에 보임 {lst}")
        await pg.reload(); await frame_ready(pg, "admin.html", 120000)
        r = await pg.evaluate("[window.__BUILDER.S.name, window.__BUILDER.S.preset, document.getElementById('fName').value]")
        f2 = await pg.evaluate("(async () => (await window.__BUILDER.demo.service.from('team_settings').select('features').single()).data.features)()")
        check(r == ["새벽이슬 찬양팀", "all", "새벽이슬 찬양팀"] and f2.get("comm.pledge") is False, f"다시 열어도 고른 값 · DB 그대로 {r} {f2}")
        pg.once("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.click("#resetBtn"); await pg.wait_for_timeout(1500); await frame_ready(pg, "admin.html", 120000)
        f3 = await pg.evaluate("(async () => (await window.__BUILDER.demo.service.from('team_settings').select('features').single()).data.features)()")
        check(f3 == {"people.gift": False, "people.nurture": False, "settings.simple": True}, f"처음 데이터로 → 고른 프리셋(통합)의 스위치 처음 값 {f3}")
        r = await pg.evaluate("[window.__BUILDER.S.name, window.__BUILDER.S.preset]")
        check(r == ["새벽이슬 찬양팀", "all"], f"처음 데이터로 해도 고른 이름 · 프리셋은 그대로 {r}")

        print("6) 크기 규칙")
        for wd in (1280, 390):
            await pg.set_viewport_size({"width": wd, "height": 900}); await pg.wait_for_timeout(500)
            m = await pg.evaluate("""() => { const q = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent); const one = (e) => { const c = getComputedStyle(e); return [Math.round(e.getBoundingClientRect().height), c.fontSize, c.fontWeight]; };
              return { chip: q('#presetSeg button, [data-p]').map(one), bar: q('#viewSeg button').map(one), sm: q('#reloadBtn, #resetBtn, [data-go].btn').map(one), link: [], input: q('#fTeam, #fName, #fShort, #fColor').map(one) }; }""")
            uniq = {k: sorted(set(map(tuple, v))) for k, v in m.items()}
            ok = all(h == 36 and fs == "12px" and fw in ("500", "600") for h, fs, fw in uniq["chip"]) and all(h in (32, 34, 36) and fs in ("13px", "14px") for h, fs, fw in uniq["bar"]) \
                and all(h == 32 and fs == "12px" and fw == "500" for h, fs, fw in uniq["sm"]) and all(fs == "12px" and fw == "500" for h, fs, fw in uniq["link"]) \
                and all(h == 34 and fs == "14px" and fw == "400" for h, fs, fw in uniq["input"])
            check(ok, f"크기 @{wd}: {uniq}")
        await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    for m in BAD: print("  BAD", m)
asyncio.run(main())
