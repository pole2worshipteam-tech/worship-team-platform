# 4.5.2.2 소개 페이지 + 자동 화면 사진 시험
#   python3 dev/tests/v45/run40.py [출력 폴더]      (먼저 cd dev/demo && npm i)
#   1) dev/pages/build.sh로 사이트를 모음: 맨 앞 = 소개 페이지 · 앱 index = start.html · builder/ · landing/shots.json
#   2) dev/pages/shoot.py --local: shots.json의 사진이 모두 생김(크기 · 비지 않음)
#   3) 소개 페이지: 사진이 모두 보임 · 빌더 열기 → builder/ · 구역 바로가기 · 한 화면 한 구역(1440×900) · 기능 누르면 화면이 바뀜 · 오류 0
#   4) 사진이 없으면 그 자리를 숨김(직접 연 파일 · 사진 찍기 실패)
#   5) 빌더를 써 본 브라우저면 위에 '빌더 ›' · 빌더의 '‹ 소개'는 맨 앞으로
#   6) 크기 규칙: 단추 36 · 14 · 500 / 32 · 12 · 500 (1440 · 390)
import asyncio, os, sys, json, subprocess, shutil
sys.path.insert(0, os.path.dirname(__file__))
from demo_env import serve, CHROME, R
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/v4522"
SITE = os.path.join(OUT, "site")
BAD = []; OK = [0]
def check(c, m):
    if c: OK[0] += 1; print("ok  ", m)
    else: BAD.append(m); print("BAD ", m)

async def main():
    os.makedirs(OUT, exist_ok=True)
    print("1) 사이트 모으기")
    subprocess.run(["bash", os.path.join(R, "dev/pages/build.sh"), SITE], check=True)
    have = lambda p: os.path.exists(os.path.join(SITE, p))
    idx = open(os.path.join(SITE, "index.html"), encoding="utf-8").read()
    check("찬양팀을 위한" in idx and have("start.html") and have("builder/index.html") and have("landing/shots.json") and not have("landing/index.html")
          and have("api/demo.js") and not have("api/_lib.js") and have("supabase/install.sql") and have(".nojekyll"), "모은 파일")

    print("2) 화면 사진")
    shots = json.load(open(os.path.join(R, "landing/shots.json"), encoding="utf-8"))["shots"]
    r = subprocess.run([sys.executable, os.path.join(R, "dev/pages/shoot.py"), SITE, "--local"], capture_output=True, text=True, timeout=1500)
    print(r.stdout[-600:], r.stderr[-400:])
    sizes = {s["id"]: os.path.getsize(os.path.join(SITE, "landing/shots", s["id"] + ".png")) if have(f"landing/shots/{s['id']}.png") else 0 for s in shots}
    check(r.returncode == 0 and all(v > 30000 for v in sizes.values()), f"사진 {len(shots)}장 {sizes}")
    check("오류" not in r.stdout, "사진 찍는 동안 화면 오류 없음")

    port = serve(SITE); U = f"http://127.0.0.1:{port}"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        async def open_pg(w):
            ctx = await b.new_context(viewport={"width": w, "height": 900})
            await ctx.route("**/*", lambda rt: rt.continue_() if "127.0.0.1" in rt.request.url else rt.fulfill(body=""))
            pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            return ctx, pg, errs
        print("3) 소개 페이지")
        ctx, pg, errs = await open_pg(1440)
        await pg.goto(U + "/"); await pg.evaluate("document.querySelectorAll('img[loading=lazy]').forEach((i) => (i.loading = 'eager'))"); await pg.wait_for_timeout(1500)
        r = await pg.evaluate("""(() => { const im = [...document.querySelectorAll('.ld-shot img')];
          return { n: im.length, shown: im.filter((i) => i.naturalWidth && !i.closest('.ld-stage').hidden).length, srcs: im.map((i) => i.getAttribute('src').split('/').pop().replace('.png', '')),
                   start: [...document.querySelectorAll('a.btn-primary')].map((a) => a.getAttribute('href')), jump: [...document.querySelectorAll('.ld-nav a')].map((a) => a.getAttribute('href')),
                   back: document.getElementById('ldBack').hidden }; })()""")
        ids = sorted(s["id"] for s in shots)
        check(r["n"] == len(shots) and r["shown"] == len(shots) and sorted(r["srcs"]) == ids, f"사진 모두 보임 {r['shown']}/{r['n']}")
        check(set(r["start"]) == {"builder/"} and r["jump"] == ["#worship", "#ops", "#people", "#comm", "#start", "#faq"] and r["back"], f"시작하기 · 바로가기 · 처음엔 빌더 줄 없음 {r}")
        for h in ("#worship", "#ops", "#people", "#comm", "#start", "#faq"):
            check(await pg.evaluate(f"!!document.querySelector('{h}')"), f"구역 {h}")
        # 한 화면에 한 구역 (1440 × 900): 히어로가 첫 화면 안 · 다른 구역은 한두 화면 · 첫 화면에 다음 구역 제목이 안 보임
        r = await pg.evaluate("""(() => { const top = document.querySelector('.ld-top').offsetHeight, vh = innerHeight - top;
          return { vh, secs: [...document.querySelectorAll('main > section')].map((s) => [s.id || s.className.split(' ').pop(), Math.round(s.offsetHeight / vh * 100) / 100]),
                   peek: document.querySelector('#worship h2').getBoundingClientRect().top < innerHeight }; })()""")
        check(r["secs"][0][1] <= 1.01 and all(1 <= h <= 2.01 for _, h in r["secs"]) and not r["peek"], f"한 화면 한 구역 {r}")
        # 제품 구역 기능 누르기 → 오른쪽 화면이 바뀜 (저절로 넘어가지 않음)
        await pg.click("#worship .ld-feat:nth-child(3)"); await pg.wait_for_timeout(400)
        r = await pg.evaluate("[[...document.querySelectorAll('#worship .pics img.on')].map((i) => i.dataset.id), document.querySelector('#worship .ld-feat[aria-selected=true] b').textContent]")
        check(r == [["worship-history"], "기록 · 통계"], f"찬양 › 기록 누르면 기록 화면 {r}")
        await pg.click("#worship .ld-feat:nth-child(2)"); await pg.wait_for_timeout(400)
        r = await pg.evaluate("[document.querySelector('#worship .ld-stage').classList.contains('phone-on'), [...document.querySelectorAll('#worship .pics img.on')].map((i) => i.dataset.id)]")
        check(r == [True, ["worship-conti"]], f"휴대폰 기능은 휴대폰 화면을 앞으로 {r}")
        await pg.focus("#ops .ld-feat:nth-child(1)"); await pg.keyboard.press("ArrowDown"); await pg.keyboard.press("ArrowDown"); await pg.wait_for_timeout(300)
        r = await pg.evaluate("[document.activeElement.textContent.slice(0, 2), [...document.querySelectorAll('#ops .pics img.on')].map((i) => i.dataset.id)]")
        check(r == ["출석", ["ops-attendance"]], f"화살표 키로 고르기 {r}")
        await pg.evaluate("scrollTo(0, 0)")
        await pg.screenshot(path=f"{OUT}/landing-1440.png", full_page=True)
        await pg.screenshot(path=f"{OUT}/landing-1440-first.png")
        check(not errs, f"오류 없음 {errs}")

        print("4) 사진이 없으면 숨김")
        await ctx.route("**/landing/shots/*", lambda rt: rt.fulfill(status=404, body=""))
        await pg.reload(); await pg.evaluate("document.querySelectorAll('img[loading=lazy]').forEach((i) => (i.loading = 'eager'))"); await pg.wait_for_timeout(1500)
        n = await pg.evaluate("[...document.querySelectorAll('.ld-stage')].map((f) => f.hidden)")
        check(len(n) == 5 and all(n), f"사진 자리 숨김 {n}")
        await ctx.unroute("**/landing/shots/*")

        print("5) 빌더를 써 본 브라우저")
        await pg.evaluate("localStorage.setItem('wt-builder', JSON.stringify({ applied: true }))"); await pg.reload(); await pg.wait_for_timeout(500)
        r = await pg.evaluate("[document.getElementById('ldBack').hidden, document.querySelector('#ldBack a').getAttribute('href')]")
        check(r == [False, "builder/"], f"'빌더 ›' 줄 {r}")
        await pg.evaluate("localStorage.removeItem('wt-builder')")
        bj = open(os.path.join(SITE, "builder/builder.js"), encoding="utf-8").read()
        check('href="../" id="toIntro">‹ 소개</a>' in bj, "빌더 '‹ 소개' → 맨 앞")

        print("6) 크기 규칙")
        for w in (1440, 390):
            await pg.set_viewport_size({"width": w, "height": 900}); await pg.wait_for_timeout(400)
            m = await pg.evaluate("""[...document.querySelectorAll('.btn')].filter((x) => x.offsetParent).map((x) => { const r = x.getBoundingClientRect(), c = getComputedStyle(x);
              return [x.classList.contains('btn-sm') ? 'sm' : 'btn', Math.round(r.height), c.fontSize, c.fontWeight]; })""")
            okm = all((k == "sm" and h == 32 and f == "12px" and wt == "500") or (k == "btn" and h == 36 and f == "14px" and wt == "500") for k, h, f, wt in m)
            check(okm and m, f"단추 크기 @{w} {sorted(set(map(tuple, m)))}")
            if w == 390: await pg.screenshot(path=f"{OUT}/landing-390.png", full_page=True)
        await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    for m in BAD: print("  BAD", m)
asyncio.run(main())
