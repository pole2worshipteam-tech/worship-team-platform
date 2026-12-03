# 4.2.2 시험 — 제품 등록 틀 (가짜 supabase) — 4.2.1 시험(run1.py) 틀을 불러 써요
#   python3 dev/tests/v42/run2.py <새 코드> <이전 코드(4.2.1)> [출력 폴더]
#   1) 제품 5개 전부 켬(우리 팀): 이전 코드와 화면 픽셀 · 글자 비교 0 (첫 화면 · 로그인 · 지원서 포함)
#   2) 소통 · 사람 끔: 관리 메뉴(모집·수습 · 인원 전망 · 나눔 관리 없음, '공지·알림' → '알림') · 주소로 들어와도 대시보드 · 알림 화면 탭 · 대시보드 생일
#      팀원 하단 탭 '나눔' 없음 · #pray → 홈 · 홈 기도제목 없음 · 첫 화면 · 로그인 지원 링크 없음 · 지원서 닫힘
#   3) 찬양 · 섬김 · 모임 끔: 메뉴 · 탭에서 빠짐 (영역이 비면 레일에서도)
#   4) PRODUCTS가 없는 예전 config.js = 전부 켬
import asyncio, os, re, sys, json
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v422"
src = open(os.path.join(NEW, "dev/tests/v42/run1.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G1 = {"__name__": "v421base"}; exec(src, G1)
G = G1["G"]; check, fix_js, open_page, serve, async_playwright, CHROME, PAGES, compare, sunday, tbl, occ_tbl = (G1[k] for k in
    ["check", "fix_js", "open_page", "serve", "async_playwright", "CHROME", "PAGES", "compare", "sunday", "tbl", "occ_tbl"])
FAKE = G["G"]["FAKE"]
PAGES += [("index.html", 390), ("login.html", 390), ("apply.html", 390), ("admin.html#notify", 1280), ("admin.html#sharing", 1280), ("me.html#pray", 390)]
def fixture():
    t = occ_tbl()
    import datetime as _dt; _d = _dt.date.today() + _dt.timedelta(days=5)   # 4.2.13 오늘을 따라가게 (고정 날짜는 지나면 생일 칸이 사라져요)
    t["members"][2]["birth_date"] = f"2000-{_d.month:02d}-{_d.day:02d}"   # 다가오는 생일 (2주 안)
    t["positions"][1]["is_recruiting"] = True
    t["pledge_versions"] = [{"title": "서약서", "content": "함께 섬겨요", "is_active": True}]
    return t
async def open_with(b, port, path, w, fix, errs, products):
    # config.js 뒤에 PRODUCTS를 덮어써요 (None = 줄을 지운 예전 config.js)
    ctx = await b.new_context(viewport={"width": w, "height": 900}, reduced_motion="reduce")
    await ctx.add_init_script(fix)
    await ctx.add_init_script("(() => { const g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return /news\\./.test(String(k)) ? '999' : g.call(this, k); }; })()")
    await ctx.route(re.compile(r"https?://(?!127\.0\.0\.1).*"), lambda r: r.fulfill(body="", status=200))
    await ctx.route(re.compile(r".*supabase-js@2.*"), lambda r: r.fulfill(body=FAKE, content_type="text/javascript"))
    await ctx.route(re.compile(r".*/api/.*"), lambda r: r.fulfill(body=json.dumps({"members": 0, "applications": 0, "password": "x"}), content_type="application/json"))
    cfg = open(os.path.join(NEW, "assets/config.js"), encoding="utf-8").read()
    cfg += ("\nwindow.APP_CONFIG.PRODUCTS = %s;" % json.dumps(products)) if products is not None else "\ndelete window.APP_CONFIG.PRODUCTS;"
    await ctx.route(re.compile(r".*/assets/config\.js.*"), lambda r: r.fulfill(body=cfg, content_type="text/javascript"))
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{path}: {str(e)[:200]}"))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(f"http://127.0.0.1:{port}/{path}"); await pg.wait_for_timeout(2000)
    return ctx, pg
async def txt(pg, sel="body"): return await pg.evaluate(f"document.querySelector({json.dumps(sel)})?.innerText || ''")
async def menus(pg): return await pg.evaluate("[...document.querySelectorAll('#adRailAreas [data-area]')].map((x) => x.dataset.area)")
async def items(pg): return await pg.evaluate("[...document.querySelectorAll('#adItems [data-nav]')].map((x) => x.innerText.split('\\n')[0].trim())")
async def tabs(pg): return await pg.evaluate("[...document.querySelectorAll('#tabbar button')].map((x) => x.dataset.tab)")
async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8963); serve(NEW, 8964)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print("1) 제품 전부 켬 — 이전 코드와 같은지")
        await compare(b, "전부 켬", fixture(), fixture())
        await compare(b, "기본", sunday(tbl([])), sunday(tbl([])))

        e = []; P = 8964; ALL = ["worship", "serve", "gather", "people", "comm"]
        print("2) 소통 · 사람 끔")
        off = ["worship", "serve", "gather"]
        ctx, pg = await open_with(b, P, "admin.html#dashboard", 1280, fix_js(fixture()), e, off)
        check(await menus(pg) == ["home", "serve", "worship", "people", "comm"], f"레일 영역 그대로 (사람 · 소통엔 멤버 · 알림이 남음) {await menus(pg)}")
        await pg.click("#adRailAreas [data-area=people]"); await pg.wait_for_timeout(600)
        check(await items(pg) == ["멤버"], f"사람 영역: 멤버만 {await items(pg)}")
        await pg.click("#adRailAreas [data-area=comm]"); await pg.wait_for_timeout(600)
        check(await items(pg) == ["알림"], f"소통 영역: '알림'만 {await items(pg)}")
        t = await txt(pg, "#content")
        check("공지 보내기" not in t and "투표" not in t.split("\n")[1:4].__str__() and "알림 설정" in t and "보낸 기록" in t, "알림 화면: 공지 보내기 · 투표 탭 없음")
        await ctx.close()
        for path in ["admin.html#sharing", "admin.html#forecast", "admin.html#pipeline"]:
            ctx, pg = await open_with(b, P, path, 1280, fix_js(fixture()), e, off)
            check("이번 주 할 일" in await txt(pg, "#content"), f"{path} → 대시보드")
            await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#dashboard", 1280, fix_js(fixture()), e, off)
        t = await txt(pg, "#content")
        check("다가오는 생일" not in t, "대시보드: 생일 칸 없음")
        await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#dashboard", 1280, fix_js(fixture()), e, ALL)
        check("다가오는 생일" in await txt(pg, "#content"), "(전부 켜면 생일 칸이 보임 — 시험 데이터 확인)")
        await ctx.close()
        ctx, pg = await open_with(b, P, "me.html#pray", 390, fix_js(fixture(), "u3"), e, off)
        check(await tabs(pg) == ["home", "worship", "serve"], f"팀원 탭: 나눔 없음 {await tabs(pg)}")
        check(await pg.evaluate("!document.querySelector('#view-home').classList.contains('hidden')"), "#pray → 홈")
        check("이번 주 기도제목" not in await txt(pg, "#view-home"), "홈: 기도제목 바로가기 없음")
        await ctx.close()
        ctx, pg = await open_with(b, P, "index.html", 390, fix_js(fixture()), e, off)
        check("찬양팀 지원하기" not in await txt(pg) and "팀원 로그인" in await txt(pg), "첫 화면: 지원하기 없음")
        await ctx.close()
        ctx, pg = await open_with(b, P, "login.html", 390, fix_js(fixture()), e, off)
        check("지원하기" not in await txt(pg), "로그인: 지원하기 링크 없음")
        await ctx.close()
        ctx, pg = await open_with(b, P, "apply.html", 390, fix_js(fixture()), e, off)
        check(await pg.evaluate("document.getElementById('form').classList.contains('hidden') && !document.getElementById('closed').classList.contains('hidden')"), "지원서: 닫힘")
        await ctx.close()
        ctx, pg = await open_with(b, P, "apply.html", 390, fix_js(fixture()), e, ALL)
        check(await pg.evaluate("!document.getElementById('form').classList.contains('hidden')"), "(전부 켜면 지원서 열림)")
        await ctx.close()

        print("3) 찬양 · 섬김 · 모임 끔")
        ctx, pg = await open_with(b, P, "admin.html#dashboard", 1280, fix_js(fixture()), e, ["people", "comm"])
        check(await menus(pg) == ["home", "people", "comm"], f"레일: 섬김 · 찬양 영역 없음 {await menus(pg)}")
        await ctx.close()
        for path in ["admin.html#conti", "admin.html#lineup", "admin.html#attendance"]:
            ctx, pg = await open_with(b, P, path, 1280, fix_js(fixture()), e, ["people", "comm"])
            check("이번 주 할 일" in await txt(pg, "#content"), f"{path} → 대시보드")
            await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#dashboard", 1280, fix_js(fixture()), e, ["worship", "people", "comm"])
        check(await menus(pg) == ["home", "worship", "people", "comm"], f"섬김 · 모임 끔: 섬김 영역(일정 · 배치표 · 출석) 통째로 없음 {await menus(pg)}")
        await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#dashboard", 1280, fix_js(fixture()), e, ["worship", "serve", "people", "comm"])
        await pg.click("#adRailAreas [data-area=serve]"); await pg.wait_for_timeout(500)
        check(await items(pg) == ["섬김 일정", "배치표"], f"모임만 끔: 출석 메뉴 없음 {await items(pg)}")
        await ctx.close()
        ctx, pg = await open_with(b, P, "me.html#worship", 390, fix_js(fixture(), "u3"), e, ["serve", "comm"])
        check(await tabs(pg) == ["home", "serve", "pray"], f"팀원 탭: 찬양 없음 {await tabs(pg)}")
        check(await pg.evaluate("!document.querySelector('#view-home').classList.contains('hidden')"), "#worship → 홈")
        await ctx.close()

        print("4) PRODUCTS 없는 예전 config.js")
        ctx, pg = await open_with(b, P, "admin.html#dashboard", 1280, fix_js(fixture()), e, None)
        check(await menus(pg) == ["home", "serve", "worship", "people", "comm"] and await pg.evaluate("PRODUCTS.active().length") == 5, "전부 켬")
        await ctx.close()
        check(not e, f"페이지 오류 없음 {e}")
        await b.close()
    GG = G["G"]; print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
