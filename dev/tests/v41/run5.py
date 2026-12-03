# v41.5 시험 — 기본 연습 · 팀모임 요일 (가짜 supabase) — v41.4 시험(run4.py) 틀을 불러 써요
#   python3 dev/tests/v41/run5.py <새 코드> <이전 코드(v41.4)> [출력 폴더]
#   1) 요일 그대로(토 · 토): 이전 코드와 화면 16개 픽셀 · 글자 비교 0 (기본 / 새 활동 있음)
#   2) 연습 = 예배 3일 전(목), 팀모임 = 예배 당일(일): 응답 · 응답 현황 · 출석 주간 · 섬김 일정 · 팀원 홈 · 배치 날짜 · 요일 글자
#   3) 설정 › 정기 활동: 기본 연습 요일 저장 · 리허설은 고르는 칸 없음
import asyncio, os, re, sys, json
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v415"
src = open(os.path.join(NEW, "dev/tests/v41/run4.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G4 = {"__name__": "v414base"}; exec(src, G4)
G = G4["G"]; check, fix_js, open_page, serve, async_playwright, CHROME, ACTS, PAGES, tbl, compare, WED, CELL = (G4[k] for k in
    ["check", "fix_js", "open_page", "serve", "async_playwright", "CHROME", "ACTS", "PAGES", "tbl", "compare", "WED", "CELL"])
PAGES.append(("admin.html#lineup", 1280)) if ("admin.html#lineup", 1280) not in PAGES else None
MOVED = [dict(a, offset_days={"practice": -3, "meeting": 0}.get(a["code"], a["offset_days"])) for a in ACTS]
def moved(acts=[]):
    ACTS[:] = MOVED; t = tbl(acts); ACTS[:] = BASE; return t
BASE = [dict(a) for a in ACTS]
async def text(pg, sel="#content"): return await pg.evaluate(f"document.querySelector({json.dumps(sel)})?.innerText || ''")
async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8963); serve(NEW, 8964)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print("1) 요일 그대로 — 이전 코드와 같은지")
        await compare(b, "기본", tbl([]), tbl([]))
        await compare(b, "새 활동", tbl([WED, CELL]), tbl([WED, CELL]))

        print("2) 연습 = 목요일 · 팀모임 = 주일")
        e = []
        ctx, pg = await open_page(b, 8964, "me.html#respond", 390, fix_js(moved(), "u3"), e)
        v = await text(pg, "#view-respond")
        check("12월 3일 (목) 11:00" in v and "12월 5일 (토)" not in v, "팀원 응답: 연습 칸 날짜 = 목요일")
        await ctx.close()
        ctx, pg = await open_page(b, 8964, "admin.html#respond", 1280, fix_js(moved()), e)
        head = await pg.evaluate("[...document.querySelectorAll('.resp-table thead th')].map((x) => x.innerText.replace(/\\n/g, ' '))")
        check(head[2:4] == ["12/3 목 연습", "12/6 주일"], f"응답 현황 머리: '12/3 목 연습' {head[2:4]}")
        await ctx.close()
        ctx, pg = await open_page(b, 8964, "admin.html#attendance", 1280, fix_js(moved()), e)
        t = await text(pg)
        check("11/19 – 11/22" in t, "출석 주 탭: 연습(목) – 주일")
        check("11월 22일 (일) 팀모임" in t, "팀모임 칸 날짜 = 주일")
        await ctx.close()
        ctx, pg = await open_page(b, 8964, "admin.html#schedule", 1280, fix_js(moved()), e)
        t = await text(pg)
        check(re.search(r"12/3 \(목\)\s*토요 연습", t) is not None or "12/3 (목)" in t, "섬김 일정: 연습 날짜 = 목요일")
        await ctx.close()
        ctx, pg = await open_page(b, 8964, "admin.html#lineup", 1280, fix_js(moved()), e)
        await pg.click("[data-part='status']"); await pg.wait_for_timeout(600)
        t = await text(pg)
        check("토요 연습 12/3" in t, "배치표 예배 머리: '토요 연습 12/3'")
        await ctx.close()
        ctx, pg = await open_page(b, 8964, "me.html#home", 390, fix_js(moved(), "u3"), e)
        t = await text(pg, "#weekCard")
        check("일 11/22" in t and "팀모임" in t and "연습 후" not in t, f"팀원 홈: 팀모임 = 일 11/22, '연습 후' 없음")
        await ctx.close()
        ctx, pg = await open_page(b, 8964, "admin.html#member/u3", 1280, fix_js(moved()), e)
        check("목 연습" in await text(pg), "멤버 상세 줄 이름 '목 연습'")
        await ctx.close()
        check(not e, f"페이지 오류 없음 {e}")

        print("3) 설정")
        e = []
        ctx, pg = await open_page(b, 8964, "admin.html#settings", 1280, fix_js(tbl([])), e)
        check(await pg.locator("[data-act='2:offset_days']").count() == 0 and await pg.locator("[data-act='0:offset_days']").count() == 1, "연습 · 팀모임만 요일 고르기 (리허설 없음)")
        await pg.select_option("[data-act='0:offset_days']", "-3"); await pg.wait_for_timeout(100)
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#actSave"); await pg.wait_for_timeout(600)
        if await pg.locator("#mOk").count(): await pg.click("#mOk"); await pg.wait_for_timeout(600)   # v42.1: 영향 미리 보기 확인 창
        up = [c for c in await pg.evaluate("window.CALLS") if c.get("table") == "activity_types" and c["op"] == "update"]
        check(len(up) == 1 and up[0]["payload"].get("offset_days") == -3, f"연습 요일 저장 {up and up[0]['payload']}")
        await ctx.close()
        check(not e, f"페이지 오류 없음 {e}")
        await b.close()
    GG = G["G"]; print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
