# 4.5.2.1 빌더 '대상자 · 기기' + 데모 예시 곡 · 콘티 시험
#   python3 dev/tests/v45/run39.py [출력 폴더]      (먼저 cd dev/demo && npm i)
#   1) 처음: 리더십 · PC (미리보기가 칸 전체)
#   2) 기기만 바꾸기: 리더십 + 태블릿(768) · 리더십 + 휴대폰(390) — 앱 창 폭이 그 값 · 보던 화면 그대로
#   3) 대상자를 바꾸면 기기가 따라감(팀원 → 휴대폰) · 팀원 + 태블릿 = 768
#   4) 칸이 768보다 좁으면 줄여 보여요(앱 창 폭은 768 그대로) · 안내 줄에 %
#   5) 다시 열어도 대상자 · 기기 그대로
#   6) 예시 곡 · 콘티: 곡 8개 · 테스트 주일마다 콘티 · 찬양 › 콘티 · 곡 · 기록 화면이 비지 않음
#   7) 크기 규칙: 기기 단추 = 세그먼트(32 · 14 · 500)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from demo_env import serve, open_ctx, CHROME
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/v4521"
BAD = []; OK = [0]
def check(c, m):
    if c: OK[0] += 1; print("ok  ", m)
    else: BAD.append(m); print("BAD ", m)

async def frame_ready(pg, want_path=None, t=60000):
    await pg.wait_for_function("""(want) => { const f = document.getElementById('frame'); try { const w = f.contentWindow; if (!w || w.document.readyState !== 'complete') return false;
        if (want && !w.location.pathname.endsWith(want)) return false; return !!(w.document.querySelector('#adRailAreas [data-area]') || w.document.querySelector('#adItems') || w.document.querySelector('#tabbar button')); } catch (e) { return false; } }""", arg=want_path, timeout=t)
    await pg.wait_for_timeout(1800)
async def F(pg, js): return await pg.evaluate(f"(() => {{ const w = document.getElementById('frame').contentWindow; return ({js}); }})()")
async def geo(pg):
    return await pg.evaluate("""(() => { const f = document.getElementById('frame'), r = f.getBoundingClientRect(), w = f.contentWindow;
      return { inner: w.innerWidth, shown: Math.round(r.width), scale: +document.getElementById('fit').dataset.scale, note: document.getElementById('barNote').textContent,
               path: w.location.pathname.split('/').pop(), hash: w.location.hash,
               view: [...document.querySelectorAll('#viewSeg [aria-pressed=true]')].map((b) => b.dataset.view)[0],
               dev: [...document.querySelectorAll('#devSeg [aria-pressed=true]')].map((b) => b.dataset.dev)[0] }; })()""")

async def main():
    os.makedirs(OUT, exist_ok=True)
    port = serve(); U = f"http://127.0.0.1:{port}"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx, _ = await open_ctx(b, 1440, 900)
        pg = await ctx.new_page(); perr = []
        pg.on("pageerror", lambda e: perr.append(str(e)[:200]))

        print("1) 처음")
        await pg.goto(f"{U}/builder/"); await frame_ready(pg, "admin.html", 120000)
        g = await geo(pg); stw = await pg.evaluate("document.getElementById('stage').clientWidth - 32")
        check(g["view"] == "admin" and g["dev"] == "pc" and abs(g["shown"] - stw) <= 2 and "PC" in g["note"], f"리더십 · PC · 칸 전체 {g} (칸 {stw})")

        print("2) 기기만 바꾸기")
        await pg.evaluate("location.hash"); await F(pg, "(w.location.hash = '#members', 0)"); await pg.wait_for_timeout(800)
        await pg.click("#devSeg [data-dev=tablet]"); await frame_ready(pg, "admin.html")
        g = await geo(pg)
        check(g["inner"] == 768 and g["scale"] == 1 and g["view"] == "admin" and g["hash"] == "#members" and "태블릿 768px" in g["note"], f"리더십 + 태블릿 {g}")
        await pg.screenshot(path=f"{OUT}/admin-tablet.png")
        await pg.click("#devSeg [data-dev=phone]"); await frame_ready(pg, "admin.html")
        g = await geo(pg)
        tab = await F(pg, "w.matchMedia('(max-width: 760px)').matches")
        check(g["inner"] == 390 and g["hash"] == "#members" and tab is True, f"리더십 + 휴대폰 (좁은 화면 규칙 켜짐 {tab}) {g}")
        await pg.screenshot(path=f"{OUT}/admin-phone.png")

        print("3) 대상자를 바꾸면 기기가 따라감")
        await pg.click("#viewSeg [data-view=member]"); await frame_ready(pg, "me.html")
        g = await geo(pg); check(g["dev"] == "phone" and g["inner"] == 390 and "김하늘" in g["note"], f"팀원 → 휴대폰 {g}")
        await pg.click("#devSeg [data-dev=tablet]"); await frame_ready(pg, "me.html")
        g = await geo(pg); check(g["dev"] == "tablet" and g["inner"] == 768 and g["path"] == "me.html", f"팀원 + 태블릿 {g}")
        await pg.screenshot(path=f"{OUT}/member-tablet.png")
        await pg.click("#viewSeg [data-view=admin]"); await frame_ready(pg, "admin.html")
        g = await geo(pg); check(g["dev"] == "pc", f"리더십으로 돌아오면 PC {g}")

        print("4) 좁은 칸")
        await pg.click("#devSeg [data-dev=tablet]"); await frame_ready(pg, "admin.html")
        await pg.set_viewport_size({"width": 1000, "height": 800}); await pg.wait_for_timeout(600)
        g = await geo(pg)
        check(g["inner"] == 768 and g["scale"] < 1 and abs(g["shown"] - 768 * g["scale"]) <= 5 and "%로 줄여" in g["note"], f"좁으면 줄여 보임 {g}")
        await pg.screenshot(path=f"{OUT}/tablet-scaled.png")
        await pg.set_viewport_size({"width": 1440, "height": 900}); await pg.wait_for_timeout(600)
        g = await geo(pg); check(g["scale"] == 1 and "%" not in g["note"], f"넓히면 원래 크기 {g}")

        print("5) 다시 열기")
        await pg.reload(); await frame_ready(pg, "admin.html", 120000)
        g = await geo(pg); check(g["view"] == "admin" and g["dev"] == "tablet" and g["inner"] == 768, f"다시 열어도 그대로 {g}")
        await pg.click("#devSeg [data-dev=pc]"); await frame_ready(pg, "admin.html")

        print("6) 예시 곡 · 콘티")
        r = await pg.evaluate("""(async () => { const s = window.__BUILDER.demo.service;
          const so = (await s.from('songs').select('title')).data || [], sl = (await s.from('setlists').select('service_date, status, setlist_items(song_id)')).data || [];
          const sv = (await s.from('services').select('service_date, assignments(id)').is('ministry_id', null)).data || [];
          return { songs: so.filter((x) => x.title.endsWith('(T)')).length, sets: sl.length, items: sl.map((x) => x.setlist_items.length), pub: sl.every((x) => x.status === 'published'),
                   lineups: sv.filter((x) => x.assignments.length).length }; })()""")
        check(r["songs"] == 8 and r["sets"] == r["lineups"] and r["sets"] >= 4 and all(n == 4 for n in r["items"]) and r["pub"], f"곡 · 콘티 {r}")
        fr = pg.frame_locator("#frame")
        for h, word in (("conti", "4곡 · 20:00"), ("songs", "은혜의 강(T)"), ("history", "(T)")):
            await F(pg, f"(w.location.hash = '#{h}', 0)"); await pg.wait_for_timeout(2500)
            txt = await F(pg, "w.document.querySelector('main, #adMain, body').innerText")
            hit = any(x in txt for x in word.split("|"))
            check(hit and "아직 기록이 없어요" not in txt, f"찬양 › {h} 화면에 예시 곡")
            await pg.screenshot(path=f"{OUT}/worship-{h}.png")
        await pg.click("#viewSeg [data-view=member]"); await frame_ready(pg, "me.html")
        await F(pg, "(w.location.hash = '#worship', 0)"); await pg.wait_for_timeout(2500)
        txt = await F(pg, "w.document.body.innerText")
        check("(T)" in txt and any(x in txt for x in ["새 아침의 노래", "주님의 길", "은혜의 강", "함께 걷는 길", "빛 되신 주", "감사의 고백", "평안의 노래", "소망의 날"]), "팀원 찬양 탭에 콘티 곡")
        await pg.screenshot(path=f"{OUT}/member-worship.png")
        await pg.click("#viewSeg [data-view=admin]"); await frame_ready(pg, "admin.html")

        print("7) 크기 규칙")
        for wd in (1440, 390):
            await pg.set_viewport_size({"width": wd, "height": 900}); await pg.wait_for_timeout(500)
            m = await pg.evaluate("""[...document.querySelectorAll('#devSeg button, #viewSeg button')].map((x) => { const r = x.getBoundingClientRect(), c = getComputedStyle(x); return [Math.round(r.height), c.fontSize, c.fontWeight]; })""")
            check(len(m) == 6 and all(x == [32, "14px", "500"] for x in m), f"대상자 · 기기 단추 @{wd} {m}")
        errs = await pg.evaluate("(window.__DEMO_ERRORS || []).map((e) => e.what + ' → ' + e.message)")
        check(not perr and not errs, f"오류 없음 {perr} {errs}")
        await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    for m in BAD: print("  BAD", m)
asyncio.run(main())
