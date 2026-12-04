# 4.5.2.2 소개 페이지 + 자동 화면 사진 시험
#   python3 dev/tests/v45/run40.py [출력 폴더]      (먼저 cd dev/demo && npm i)
#   1) dev/pages/build.sh로 사이트를 모음: 맨 앞 = 소개 페이지 · 앱 index = start.html · builder/ · landing/shots.json
#   2) dev/pages/shoot.py --local: shots.json의 사진이 모두 생김(크기 · 비지 않음)
#   3) 소개 페이지: 사진이 모두 보임 · 빌더 열기 → builder/ · 구역 바로가기 · 한 화면 한 구역(1440×900) · 기능 누르면 화면이 바뀜 · 오류 0
#   4) 사진이 없으면 그 자리를 숨김(직접 연 파일 · 사진 찍기 실패)
#   5) 빌더를 써 본 브라우저면 위에 '빌더 ›' · 빌더의 '‹ 소개'는 맨 앞으로
#   6) 크기 규칙: 단추 36 · 14 · 500 / 32 · 12 · 500 (1440 · 390)
#   9) 4.5.5.1 문의: 문의처 · 받는 주소 없으면 메일 안내만 · 있으면 칸 · 크기 · 보내기 · 개인 메일 주소 없음
#   8) 4.6.3 짧은 영상: 고르면 영상 · 다른 기능이면 멈춤 · 움직임 줄이기 · 파일 없으면 사진
#   7) 4.5.5 브랜드 아보다 · 기능 펼치기(이럴 때 · 누가 · 빌더에서 이 화면 열기) · 태블릿 · 문장 부호 줄 바꿈(390 · 768 · 1280 · 1440) · 빌더 바로 열기
import asyncio, os, sys, json, subprocess, shutil, re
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
    check("섬기다" in idx and "아보다" in idx and have("help/worship.json") and have("start.html") and have("builder/index.html") and have("landing/shots.json") and not have("landing/index.html")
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
        check(set(r["start"]) == {"builder/"} and r["jump"] == ["#flow", "#worship", "#ops", "#people", "#comm", "#start", "#faq", "#contact"] and r["back"], f"시작하기 · 바로가기 · 처음엔 빌더 줄 없음 {r}")
        for h in ("#about", "#flow", "#worship", "#ops", "#people", "#comm", "#start", "#faq", "#contact", "#name"):
            check(await pg.evaluate(f"!!document.querySelector('{h}')"), f"구역 {h}")
        # 한 화면에 한 구역 (1440 × 900): 히어로가 첫 화면 안 · 다른 구역은 한두 화면 · 첫 화면에 다음 구역 제목이 안 보임
        r = await pg.evaluate("""(() => { const top = document.querySelector('.ld-top').offsetHeight, vh = innerHeight - top;
          return { vh, secs: [...document.querySelectorAll('main > section')].map((s) => [s.id || s.className.split(' ').pop(), Math.round(s.offsetHeight / vh * 100) / 100]),
                   peek: document.querySelector('#about h2').getBoundingClientRect().top < innerHeight }; })()""")
        check(r["secs"][0][1] <= 1.01 and all(1 <= h <= 2.01 for _, h in r["secs"]) and not r["peek"], f"한 화면 한 구역 {r}")
        # 제품 구역 기능 누르기 → 오른쪽 화면이 바뀜 (저절로 넘어가지 않음)
        await pg.click("#worship .ld-fi:nth-child(3) .ld-feat"); await pg.wait_for_timeout(400)
        r = await pg.evaluate("[[...document.querySelectorAll('#worship .pics img.on')].map((i) => i.dataset.id), document.querySelector('#worship .ld-feat[aria-selected=true] b').textContent]")
        check(r == [["worship-history"], "기록 · 통계"], f"찬양 › 기록 누르면 기록 화면 {r}")
        await pg.click("#worship .ld-fi:nth-child(2) .ld-feat"); await pg.wait_for_timeout(400)
        r = await pg.evaluate("[document.querySelector('#worship .ld-stage').classList.contains('phone-on'), document.querySelector('#worship .ld-tablet').offsetWidth > 0, document.querySelector('#worship .ld-frame').offsetWidth === 0]")
        check(r == [True, True, True], f"팀원 기능은 태블릿(PC 창 대신) + 휴대폰 {r}")
        await pg.focus("#ops .ld-fi:nth-child(1) .ld-feat"); await pg.keyboard.press("ArrowDown"); await pg.keyboard.press("ArrowDown"); await pg.wait_for_timeout(300)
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

        print("7) 4.5.5 브랜드 · 기능 펼치기 · 줄 바꿈 · 빌더 바로 열기")
        await pg.set_viewport_size({"width": 1440, "height": 900}); await pg.goto(U + "/"); await pg.wait_for_timeout(1200)
        t = await pg.title()
        check(t.startswith("아보다 (Avodah)") and "섬기다지치지 않도록" in (await pg.text_content("h1")), f"제목 · 히어로 {t}")
        vis = await pg.evaluate("document.body.innerText")
        check("—" not in vis and "–" not in vis, "보이는 글에 엔대시 · 엠대시 없음")
        check(all(x in vis for x in ["행정의 소모를 줄이고", "찬양팀의 목적은 예배입니다", "따로 놀던 일을 한 흐름으로", "아보다는 일이자 섬김이며 예배입니다", "고전 10:31"]), "소개 · 한 흐름 · 이름 이야기 · 맺음")
        r = await pg.evaluate("""(() => { const on = document.querySelector('#worship .ld-fi.on'); const m = on.querySelector('.ld-more');
          return [m.offsetHeight > 0, !m.querySelector('.when').hidden, m.querySelector('.when').textContent, m.querySelector('a').getAttribute('href'),
                  [...document.querySelectorAll('#worship .ld-fi:not(.on) .ld-more')].every((x) => x.offsetHeight === 0)]; })()""")
        check(r[0] and r[1] and "이럴 때" in r[2] and "써요" in r[2] and r[3] == "builder/?view=admin&dev=pc&go=conti" and r[4], f"고른 기능만 펼침 · 이럴 때(도움말) · 빌더 주소 {r}")
        hrefs = await pg.evaluate("[...document.querySelectorAll('.ld-more a, .ld-card a.linkbtn')].map((a) => a.getAttribute('href'))")
        check(len(hrefs) == 18 and all(h.startswith("builder/?view=") for h in hrefs), f"빌더에서 이 화면 열기 {len(hrefs)}개")
        m = await pg.evaluate("""[...document.querySelectorAll('.ld-more .linkbtn, .ld-card .linkbtn')].filter((x) => x.offsetParent).map((x) => { const c = getComputedStyle(x); return [c.fontSize, c.fontWeight]; })""")
        check(m and all(x == ["12px", "500"] for x in m), f"글자 단추 12 · 500 {m[:2]}")
        for w in (390, 768, 1280, 1440):
            await pg.set_viewport_size({"width": w, "height": 900}); await pg.wait_for_timeout(500)
            r = await pg.evaluate("""(() => { const bad = []; let n = 0;
              document.querySelectorAll('.ph').forEach((e) => { if (!e.offsetParent) return; n++;
                const lh = parseFloat(getComputedStyle(e).lineHeight) || 20, pw = e.parentElement.getBoundingClientRect().width, r = e.getBoundingClientRect();
                if (r.height > lh * 1.5 && r.width < pw - 2) bad.push(e.textContent.slice(0, 20)); });
              return { n, bad, over: document.documentElement.scrollWidth > innerWidth }; })()""")
            check(r["n"] > 50 and not r["bad"] and not r["over"], f"{w} 구가 둘로 갈린 곳 0 · 가로 넘침 없음 (구 {r['n']}) {r['bad'][:3]}")
            await pg.screenshot(path=f"{OUT}/landing-{w}-full.png", full_page=True)
        await pg.set_viewport_size({"width": 1440, "height": 900})
        await pg.goto(U + "/builder/?view=member&dev=tablet&go=worship"); await pg.wait_for_timeout(1500)
        r = await pg.evaluate("[location.search, JSON.parse(localStorage.getItem('wt-builder') || '{}'), document.querySelector('#devSeg [data-dev=tablet]')?.getAttribute('aria-pressed'), document.title]")
        st = r[1]
        check(r[0] == "" and st.get("view") == "member" and st.get("device") == "tablet" and st.get("hash", {}).get("member") == "worship" and r[2] == "true", f"빌더 바로 열기 (주소 지움 · 팀원 · 태블릿 · 찬양) {r[:3]}")
        check("아보다" in r[3] and await pg.query_selector(".bd-brand svg") is not None, f"빌더 머리 브랜드 {r[3]}")
        await pg.goto(U + "/builder/?view=../x&go=<b>"); await pg.wait_for_timeout(800)
        st = await pg.evaluate("JSON.parse(localStorage.getItem('wt-builder') || '{}')")
        check(st.get("view") == "member" and "<b>" not in json.dumps(st), "모르는 값은 무시")
        check(not errs, f"오류 없음 {errs[:3]}")

        print("8) 4.6.3 짧은 영상 (백업찬양 · 공지)")
        for n in ("backup", "notice"):
            sz = {x: os.path.getsize(os.path.join(SITE, f"landing/video/{n}.{x}")) if have(f"landing/video/{n}.{x}") else 0 for x in ("mp4", "webm", "jpg")}
            check(all(sz.values()) and sum(sz.values()) < 1_200_000, f"{n} 파일(mp4 · webm · 첫 장면) 모음 · 합 1.2MB 아래 {sz}")
        await pg.set_viewport_size({"width": 1440, "height": 900}); await pg.goto(U + "/"); await pg.wait_for_timeout(1200)
        r0 = await pg.evaluate("[...document.querySelectorAll('.ld-video video')].map((v) => [v.preload, v.paused, v.readyState])")
        check(all(x[0] == "none" and x[1] and x[2] == 0 for x in r0), f"처음에는 영상을 받지 않음(preload none) {r0}")
        for sec, n, i in (("worship", "backup", 4), ("comm", "notice", 1)):
            await pg.click(f"#{sec} .ld-fi:nth-child({i}) .ld-feat"); await pg.evaluate(f"document.querySelector('#{sec}').scrollIntoView()"); await pg.wait_for_timeout(2500)
            r = await pg.evaluate(f"""(() => {{ const st = document.querySelector('#{sec} .ld-stage'), box = st.querySelector('.ld-video[data-id={n}]'), v = box.querySelector('video');
              const vis = [...st.children].filter((c) => c.offsetHeight > 0).map((c) => c.className);
              return {{ on: st.classList.contains('vid-on'), vis, t: v.currentTime, src: v.currentSrc.split('/').pop(), loop: v.loop, muted: v.muted, w: Math.round(box.getBoundingClientRect().width) }}; }})()""")
            check(r["on"] and r["vis"] == ["ld-video on"] and r["t"] > 0.5 and r["loop"] and r["muted"] and r["w"] > 400, f"{sec} › 영상 기능을 고르면 창 틀 대신 영상이 돌아요(소리 없음 · 반복) {r}")
            await pg.screenshot(path=f"{OUT}/video-{n}.png")
            await pg.click(f"#{sec} .ld-fi:nth-child({1 if i > 1 else 2}) .ld-feat"); await pg.wait_for_timeout(500)
            r = await pg.evaluate(f"[document.querySelector('#{sec} .ld-stage').classList.contains('vid-on'), document.querySelector('#{sec} .ld-video video').paused, document.querySelector('#{sec} .pics img.on')?.dataset.id]")
            check(r[0] is False and r[1] and r[2], f"{sec} › 다른 기능을 고르면 영상이 멈추고 사진으로 {r}")
        #  움직임 줄이기: 저절로 안 틀고 첫 장면 사진 + 재생 단추
        c2 = await b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce"); p2 = await c2.new_page()
        await p2.goto(U + "/"); await p2.wait_for_timeout(800)
        await p2.click("#worship .ld-fi:nth-child(4) .ld-feat"); await p2.evaluate("document.querySelector('#worship').scrollIntoView()"); await p2.wait_for_timeout(1500)
        r = await p2.evaluate("(() => { const v = document.querySelector('.ld-video[data-id=backup] video'); return [v.paused, v.controls, v.poster.split('/').pop()]; })()")
        check(r[0] and r[1] and r[2] == "backup.jpg", f"움직임 줄이기면 저절로 안 틀고 재생 단추 {r}")
        await c2.close()
        #  영상 파일이 없으면 그 기능은 사진으로
        c3 = await b.new_context(viewport={"width": 1440, "height": 900}); p3 = await c3.new_page()
        await c3.route("**/landing/video/*.{mp4,webm}", lambda r: r.fulfill(status=404, body=""))
        await p3.goto(U + "/"); await p3.wait_for_timeout(800)
        await p3.click("#comm .ld-fi:nth-child(1) .ld-feat"); await p3.evaluate("document.querySelector('#comm').scrollIntoView()"); await p3.wait_for_timeout(1800)
        r = await p3.evaluate("[document.querySelector('#comm .ld-stage').classList.contains('vid-on'), document.querySelector('#comm .ld-frame').offsetHeight > 0, document.querySelector('.ld-video[data-id=notice]').dataset.bad]")
        check(r[0] is False and r[1] and r[2] == "1", f"영상 파일이 없으면 사진으로 {r}")
        await c3.close()
        check(not errs, f"오류 없음 {errs[:3]}")

        print("9) 4.5.5.1 문의")
        c4 = await b.new_context(viewport={"width": 1440, "height": 900}); p4 = await c4.new_page()
        real = re.search(r'id="ldContact" data-url="([^"]*)"', open(os.path.join(SITE, "index.html"), encoding="utf-8").read()).group(1)
        check(re.fullmatch(r"https://script\.google\.com/macros/s/[\w-]+/exec", real) is not None, f"받는 곳 주소가 들어 있음(Apps Script 웹 앱) {real[:60]}")
        async def no_url(route):
            resp = await route.fetch(); await route.fulfill(response=resp, body=re.sub(r'(id="ldContact" data-url=")[^"]*"', r'\1"', await resp.text()))
        await c4.route(re.compile(r".*/(index\.html)?$"), no_url)
        await p4.goto(U + "/"); await p4.wait_for_timeout(800)
        r = await p4.evaluate("""[!!document.querySelector('.ld-top a[href="#contact"]'), document.querySelector('#contact .ld-mail')?.getAttribute('href'), document.getElementById('ldContact').hidden, document.getElementById('ldCNone').hidden,
          document.querySelector('.ld-foot a[href^=mailto]')?.textContent, document.documentElement.outerHTML.includes('naver')]""")
        check(r[0] and r[1] == "mailto:pole2worshipteam@gmail.com" and r[2] is True and r[3] is False and "pole2worshipteam@gmail.com" in (r[4] or "") and r[5] is False,
              f"문의처 · 위쪽 링크 · 바닥 줄 · 받는 주소가 없으면 메일 안내만 · 개인 메일 주소 없음 {r}")
        await c4.close()
        FAKE = "https://script.google.com/macros/s/TESTID_123/exec"; got = []
        async def fake_idx(route):
            resp = await route.fetch(); body = re.sub(r'(id="ldContact" data-url=")[^"]*"', lambda m: m.group(1) + FAKE + '"', await resp.text())
            await route.fulfill(response=resp, body=body)
        async def fake_gas(route):
            got.append(route.request.post_data); await route.fulfill(body=json.dumps({"ok": True}), content_type="application/json", headers={"access-control-allow-origin": "*"})
        for w in (1440, 390):
            c5 = await b.new_context(viewport={"width": w, "height": 900}); p5 = await c5.new_page(); e5 = []; p5.on("pageerror", lambda e: e5.append(str(e)))
            await c5.route(re.compile(r".*/(index\.html)?$"), fake_idx); await c5.route(FAKE, fake_gas)
            await p5.goto(U + "/"); await p5.evaluate("document.querySelector('#contact').scrollIntoView()"); await p5.wait_for_timeout(800)
            vis = await p5.evaluate("[document.getElementById('ldContact').hidden, document.getElementById('ldCNone').hidden]")
            m = await p5.evaluate("""[...document.querySelectorAll('#ldContact input:not([name=website]), #ldContact button')].map((x) => { const r = x.getBoundingClientRect(), c = getComputedStyle(x); return [x.name || x.type, Math.round(r.height), c.fontSize, c.fontWeight]; })""")
            okm = all((n == "submit" and h == 36 and f == "14px" and wt == "500") or (n != "submit" and h == 34 and f == "14px" and wt == "400") for n, h, f, wt in m)
            check(vis == [False, True] and okm and len(m) == 4, f"@{w} 받는 주소가 있으면 칸이 보임 · 크기 입력칸 34 · 14 · 400 / 보내기 36 · 14 · 500 {m}")
            over = await p5.evaluate("document.documentElement.scrollWidth > innerWidth")
            check(not over, f"@{w} 가로 넘침 없음")
            if w == 1440:
                await p5.wait_for_timeout(2600)
                await p5.click("#ldContact button[type=submit]"); await p5.wait_for_timeout(300)
                r = await p5.evaluate("[document.querySelector('#ldContact .st').textContent, document.querySelector('#ldContact .st').classList.contains('err')]")
                check(r[1] and "이메일" in r[0] and not got, f"빈 칸이면 보내지 않고 안내 {r}")
                await p5.fill("#ldContact [name=name]", "시험"); await p5.fill("#ldContact [name=org]", "○○교회 찬양팀"); await p5.fill("#ldContact [name=email]", "a@b.co")
                await p5.fill("#ldContact [name=body]", "설치 중에 막혔어요"); await p5.click("#ldContact button[type=submit]"); await p5.wait_for_timeout(1200)
                d = json.loads(got[0]) if got else {}
                st = await p5.evaluate("[document.querySelector('#ldContact .st').textContent, document.querySelector('#ldContact [name=body]').value]")
                check(d.get("email") == "a@b.co" and d.get("org") == "○○교회 찬양팀" and d.get("body") == "설치 중에 막혔어요" and d.get("website") == "" and d.get("t", 0) > 3000 and "보냈어요" in st[0] and st[1] == "",
                      f"보내기 → 받는 곳에 이름 · 교회 · 메일 · 내용 · 숨은 칸 · 걸린 시간 · 보낸 뒤 비움 {d} {st}")
                await p5.screenshot(path=f"{OUT}/contact-1440.png")
            else: await p5.screenshot(path=f"{OUT}/contact-390.png")
            check(not e5, f"@{w} 오류 없음 {e5[:2]}")
            await c5.close()
        await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    for m in BAD: print("  BAD", m)
asyncio.run(main())
