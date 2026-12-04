# 4.6.1 관리 화면 검색 시험 (데모)
#   python3 dev/tests/v46/run43.py [출력 폴더]      (먼저 cd dev/demo && npm i)
import asyncio, os, sys, json
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "v45"))
from demo_env import serve, open_ctx, CHROME
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/v461"
BAD = []; OK = [0]
def check(c, m):
    if c: OK[0] += 1; print("ok  ", m)
    else: BAD.append(m); print("BAD ", m)
READY = "(document.getElementById('demoBadge')||{}).textContent && !/준비/.test(document.getElementById('demoBadge').textContent)"
RES = "[...document.querySelectorAll('.sr-it')].map((b) => [b.querySelector('.sr-tag').textContent, b.querySelector('b').textContent])"
async def typ(pg, q):
    await pg.fill("#srQ", q); await pg.wait_for_timeout(500)
    return await pg.evaluate(RES)

async def main():
    os.makedirs(OUT, exist_ok=True)
    port = serve(); U = f"http://127.0.0.1:{port}"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        perr = []
        ctx, _ = await open_ctx(b, 1280, 900); ctx.set_default_timeout(60000)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: perr.append(str(e)[:200]))
        await pg.goto(f"{U}/admin.html?demo=reset#dashboard"); await pg.wait_for_function(READY, timeout=120000); await pg.wait_for_timeout(3000)

        print("1) 열기 · 자주 하는 일")
        await pg.keyboard.press("/"); await pg.wait_for_timeout(600)
        check(await pg.evaluate("document.activeElement.id") == "srQ", "'/'로 열리고 입력칸에 커서")
        R = await pg.evaluate(RES)
        check(len(R) >= 4 and all(t == "업무" for t, _ in R if t != "안내") and R[0] == ["안내", "이 화면 둘러보기"], f"빈 칸 = 둘러보기(4.6.2) + 자주 하는 일 {R[:3]}")
        await pg.screenshot(path=f"{OUT}/open-1280.png")

        print("2) 찾기")
        R = await typ(pg, "콘티")
        check(any(t == "화면" and "콘티" in n for t, n in R), f"'콘티' → 콘티 화면 {R[:4]}")
        R2 = await typ(pg, "ㅋㅌ")
        check(any("콘티" in n for _, n in R2), f"초성 'ㅋㅌ' {R2[:3]}")
        names = await pg.evaluate("AD.S.members.filter((m) => m.is_active).map((m) => m.name)")
        nm = names[0]
        R = await typ(pg, nm[:2])
        check(any(t == "멤버" and n == nm for t, n in R), f"멤버 이름 '{nm[:2]}' → {nm}")
        song = await pg.evaluate("(async () => (await sb.from('songs').select('title').limit(1)).data[0].title)()")
        R = await typ(pg, song[:3])
        check(any(t == "곡" and n == song for t, n in R), f"곡 '{song[:3]}' → {song}")
        R = await typ(pg, "없는말zzqq")
        check(R == [] and "맞는 것이 없어요" in await pg.text_content("#srList"), f"없으면 안내 {R[:3]} {await pg.evaluate('document.querySelector(\"#srQ\").value')}")
        await pg.screenshot(path=f"{OUT}/song-1280.png")

        print("3) 그 자리로")
        await typ(pg, "설치 점검"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(2500)
        h = await pg.evaluate("location.hash")
        hit = await pg.evaluate("!!document.querySelector('#checkCard.deep-hit')")
        check(h == "#settings/data+" and hit and not await pg.query_selector("#srBack"), f"설정 카드 → 펼친 분류 · 카드 강조 · 창 닫힘 {h} {hit}")
        await pg.keyboard.press("Control+K"); await pg.wait_for_timeout(400)
        await typ(pg, "예배 순서"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(2500)
        h = await pg.evaluate("location.hash")
        check(h.startswith("#settings/worship+"), f"고급 카드(예배 순서)도 펼친 채로 {h}")
        await pg.keyboard.press("/"); await pg.wait_for_timeout(300)
        await typ(pg, nm); await pg.keyboard.press("ArrowDown"); await pg.keyboard.press("ArrowUp")
        R = await pg.evaluate(RES); i = [n for _, n in R].index(nm)
        await pg.click(f"#srIt{i}"); await pg.wait_for_timeout(1500)
        h = await pg.evaluate("location.hash")
        mid = await pg.evaluate(f"AD.S.members.find((m) => m.name === {json.dumps(nm)}).id")
        check(h == f"#member/{mid}", f"멤버 → 상세 {h}")
        await pg.keyboard.press("/"); await pg.wait_for_timeout(300)
        R = await typ(pg, song); i = [i for i, (t, n) in enumerate(R) if t == "곡" and n == song][0]
        await pg.click(f"#srIt{i}"); await pg.wait_for_timeout(2500)
        got = await pg.evaluate("[...document.querySelectorAll('[role=dialog], .cv-layer, .sheet, .drawer')].filter((e) => e.offsetParent || getComputedStyle(e).position === 'fixed').map((e) => e.className + ':' + e.textContent.slice(0, 40))")
        check(any(song in g for g in got), f"곡 → 곡 상세 {got[:2]}")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(600)

        print("4) 닫기")
        await pg.evaluate("location.hash = '#dashboard'"); await pg.wait_for_timeout(1200)
        await pg.click(".ad-phd [data-search-open]"); await pg.wait_for_timeout(300)
        check(await pg.query_selector("#srBack") is not None, "메뉴 칸 돋보기로 열기")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        check(await pg.query_selector("#srBack") is None and await pg.evaluate("document.activeElement.matches('[data-search-open]')"), "Esc → 닫고 돋보기로 포커스")
        await pg.click(".ad-phd [data-search-open]"); await pg.wait_for_timeout(300)
        await pg.mouse.click(20, 880); await pg.wait_for_timeout(300)
        check(await pg.query_selector("#srBack") is None, "바깥 누르면 닫힘")
        await pg.click("a[data-nav]"); await pg.wait_for_timeout(800)

        print("5) 꺼진 제품 · 휴대폰 · 크기")
        await pg.goto(f"{U}/admin.html?demo=1&products=worship#dashboard"); await pg.wait_for_timeout(5000)
        await pg.keyboard.press("/"); await pg.wait_for_timeout(300)
        R = await typ(pg, "배치표")
        check(not any("배치" in n and t in ("화면", "설정") for t, n in R), f"팀 운영이 꺼지면 배치표 항목 없음 {R}")
        R = await typ(pg, "콘티")
        check(any("콘티" in n for _, n in R), "찬양 것은 그대로")
        for w in (1280, 390):
            await pg.keyboard.press("Escape")
            await pg.set_viewport_size({"width": w, "height": 900}); await pg.wait_for_timeout(500)
            opener = ".ad-phd [data-search-open]" if w > 760 else "#adMtop [data-search-open]"
            ib = await pg.evaluate(f"(() => {{ const a = document.querySelector('{opener}'), n = a.parentElement.querySelector('.ad-ib:not([data-search-open])'); const h = (e) => Math.round(e.getBoundingClientRect().height); return [h(a), h(n)]; }})()")
            await pg.click(opener); await pg.wait_for_timeout(500)
            m = await pg.evaluate("""(() => { const g = (s) => { const e = document.querySelector(s), c = getComputedStyle(e); return [Math.round(e.getBoundingClientRect().height), c.fontSize, c.fontWeight]; };
              return { close: g('#srClose'), input: g('#srQ'), row: Math.round(document.querySelector('.sr-it')?.getBoundingClientRect().height || 0), over: document.documentElement.scrollWidth > innerWidth }; })()""")
            check(ib[0] == ib[1] and ib[0] >= 32 and m["close"] == [32, "12px", "500"] and m["input"] == [34, "14px", "400"] and m["row"] >= 44 and not m["over"], f"{w} 돋보기 = 옆 아이콘 단추 · 닫기 32/12/500 · 입력 34/14/400 · 줄 44 이상 {ib} {m}")
            await pg.screenshot(path=f"{OUT}/size-{w}.png")
        check(not perr, f"페이지 오류 없음 {perr[:3]}")
        await ctx.close(); await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    for x in BAD: print("  -", x)
    sys.exit(1 if BAD else 0)
asyncio.run(main())
