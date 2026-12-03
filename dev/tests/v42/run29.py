# 4.3.4.4 시험 — 섬김이 링크 화면(share.html)의 레퍼런스 여러 개
#   python3 dev/tests/v42/run29.py <새 코드> <이전 코드> [출력 폴더]
#   데이터는 share29.mjs가 api/conti.js(가짜 db)로 만든 그대로 (/tmp/share29.json)
#   · 레퍼런스가 둘 이상인 줄 = ▶ + 개수 단추 · 누르면 줄 아래 목록(이름 · 대표 · 시작) 펼침/닫힘 · 목록을 누르면 앱 안 재생(data-play)
#   · 하나인 줄 = 예전처럼 ▶ 링크 · 없으면 빈칸 · 메들리 뒤 곡 줄은 빈칸 · 예배를 바꾸면 닫힘 · 크기: ▶ 36 (곡 줄 ▶ 그대로 — 2026-12-01 결정)
import asyncio, os, sys, json, re, subprocess
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4344"
src = open(os.path.join(NEW, "dev/tests/v42/run12.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v4212base"}; exec(src, G)
check, fix_js, serve, async_playwright, CHROME, fixture, GG = (G[k] for k in ["check", "fix_js", "serve", "async_playwright", "CHROME", "fixture", "GG"])
FAKE = G["open_with"].__globals__["FAKE"]
os.makedirs(OUT, exist_ok=True)
J = os.path.join(OUT, "share29.json")
subprocess.run(["node", "--experimental-test-module-mocks", os.path.join(NEW, "dev/tests/v42/share29.mjs")], check=True, env={**os.environ, "SHARE29_OUT": J}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
DATA = json.load(open(J))
# 예배 둘 (바꾸면 닫히는지)
s2 = json.loads(json.dumps(DATA["services"][0])); s2["id"] = "s2"; s2["date"] = "2099-01-03"
DATA["services"].append(s2)
LIVE = {"active": False, "candidates": [], "now": None, "next": None, "seq": 0, "ver": None}

async def open_share(b, w, errs):
    ctx = await b.new_context(viewport={"width": w, "height": 900}, reduced_motion="reduce")
    await ctx.add_init_script(fix_js(fixture(None), "u-lead"))
    await ctx.route(re.compile(r"https?://(?!127\.0\.0\.1).*"), lambda r: r.fulfill(body="", status=200))
    await ctx.route(re.compile(r".*supabase-js@2.*"), lambda r: r.fulfill(body=FAKE, content_type="text/javascript"))
    async def api(route):
        a = json.loads(route.request.post_data or "{}").get("action")
        await route.fulfill(body=json.dumps(DATA if a == "share" else LIVE), content_type="application/json")
    await ctx.route(re.compile(r".*/api/conti.*"), api)
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    await pg.goto(f"http://127.0.0.1:8984/share.html?t={'t' * 24}"); await pg.wait_for_timeout(2000)
    return ctx, pg

ROWS = """[...document.querySelectorAll('.shv-conti .cv-srow')].map((r) => { const a = r.querySelector('.cv-yt');
  return [r.querySelector('b').textContent, !a ? 'none' : a.matches('[data-sh-refs]') ? 'n' + a.querySelector('i').textContent : 'one:' + a.dataset.play]; })"""
LIST = "[...document.querySelectorAll('.shv-refs button')].map((x) => [x.querySelector('b').textContent, x.querySelector('small').textContent, x.dataset.play, x.dataset.ps])"
SIZE = "(s) => [...document.querySelectorAll(s)].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })"

async def main():
    serve(NEW, 8984)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        e = []
        for w in (390, 1280):
            ctx, pg = await open_share(b, w, e)
            rows = await pg.evaluate(ROWS)
            check(rows == [["혼자곡", "n2"], ["메들리앞", "n2"], ["메들리뒤", "none"], ["예전메들리", "one:OOOOOOOOOO1"], ["예전메들리뒤", "none"], ["영상없음", "none"]],
                  f"@{w} 줄마다 ▶: 여러 개 = 개수 · 하나 = 링크 · 뒤 곡 · 없음 = 빈칸 {rows}")
            sz = await pg.evaluate(f"({SIZE})('.shv-conti .cv-yt')")
            check(set(map(tuple, sz)) == {(36, 36)}, f"@{w}   ▶ 크기 36 그대로 {set(map(tuple, sz))}")
            await pg.click("[data-sh-refs='1']"); await pg.wait_for_timeout(300)
            li = await pg.evaluate(LIST)
            check(li == [["메들리앞", "대표 · 0:10부터", "BBBBBBBBBB1", "10"], ["메들리뒤 · 편곡", "처음부터", "BBBBBBBBBB2", "0"]], f"@{w} 메들리 펼침: 곡 이름 · 영상 이름 · 대표 · 시작 {li}")
            check(await pg.evaluate("document.querySelector('[data-sh-refs=\"1\"]').getAttribute('aria-expanded')") == "true", f"@{w}   펼친 단추 aria-expanded")
            hs = await pg.evaluate("[...document.querySelectorAll('.shv-refs button')].map((x) => [Math.round(x.getBoundingClientRect().height), getComputedStyle(x.querySelector('b')).fontSize])")
            check(all(h >= 40 for h, _ in hs), f"@{w}   목록 줄 높이 40 이상 (서랍 줄처럼) {hs}")
            await pg.click("[data-sh-refs='0']"); await pg.wait_for_timeout(300)
            li = await pg.evaluate(LIST)
            check(li == [["원곡", "대표 · 처음부터", "AAAAAAAAAA1", "0"], ["라이브", "0:30부터", "AAAAAAAAAA2", "30"]], f"@{w} 다른 줄을 누르면 그 줄만 (혼자 곡은 곡 이름 없이) {li}")
            await pg.click("[data-sh-refs='0']"); await pg.wait_for_timeout(300)
            check(await pg.evaluate("document.querySelectorAll('.shv-refs').length") == 0, f"@{w} 다시 누르면 닫힘")
            await pg.click("[data-sh-refs='1']"); await pg.wait_for_timeout(300)
            await pg.click(".shv-refs button:nth-child(2)"); await pg.wait_for_timeout(500)
            lab = await pg.evaluate("document.querySelector('.ytp[role=dialog]')?.getAttribute('aria-label') || ''")
            check("편곡" in lab, f"@{w} 목록을 누르면 앱 안에서 그 영상 재생 '{lab}'")
            await pg.screenshot(path=os.path.join(OUT, f"share-play-{w}.png"))
            await pg.evaluate("document.querySelector('.ytp [data-ytp=x], .ytp-back')?.click()"); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
            await pg.screenshot(path=os.path.join(OUT, f"share-{w}.png"), full_page=True)
            nx = await pg.query_selector("[data-sv='s2']")
            if nx:
                await nx.click(); await pg.wait_for_timeout(500)
                check(await pg.evaluate("document.querySelectorAll('.shv-refs').length") == 0, f"@{w} 예배를 바꾸면 닫힘")
            await ctx.close()
        check(not e, f"페이지 오류 없음 {e}")
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)

asyncio.run(main())
