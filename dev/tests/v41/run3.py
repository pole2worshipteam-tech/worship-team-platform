# v41.3 시험 — 정기 활동 더하기 (가짜 supabase) — v41.2 시험(run2.py) 틀을 불러 써요
#   python3 dev/tests/v41/run3.py <새 코드> <이전 코드(v41.2)> [출력 폴더]
#   1) 새 활동이 없을 때: 이전 코드와 화면 픽셀 · 글자 비교 0 (설정 화면 빼고)
#   2) 새 활동(수요 기도회 · 팀원 전체 · 열림 확인 / 격주 셀 · 그 주 섬김): 출석 주간 · 월간 · 통계 · 멤버 상세 · 팀원 홈 · 저장 동작
#   3) 설정 › 정기 활동: 더하기 · 고치기 · 빼기(기록 있으면 숨김)
import asyncio, os, re, sys, json
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v413"
src = open(os.path.join(NEW, "dev/tests/v41/run2.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v412base"}; exec(src, G)
check, tables, fix_js, open_page, serve, shoot, Image, ImageChops, async_playwright, CHROME, ACTS, PAGES = (G[k] for k in
    ["check", "tables", "fix_js", "open_page", "serve", "shoot", "Image", "ImageChops", "async_playwright", "CHROME", "ACTS", "PAGES"])
G["OUT"] = OUT
BASEF = {"start_time": None, "end_time": None}
WED = {"code": "a_wed", "name": "수요 기도회", "short": "기도회", "offset_days": -4, "start_time": "20:00:00", "end_time": "21:30:00", "rule": {"type": "weekly"}, "target": "all",
       "has_status": True, "asks_response": False, "serve_required": False, "streak": False, "self_report": False, "time_vote": False, "sort_order": 10, "active": True}
CELL = dict(WED, code="a_cell", name="격주 셀", short="셀", offset_days=-2, start_time="19:00:00", end_time=None, rule={"type": "every", "n": 2, "from": "2026-11-15"}, target="lineup", has_status=False, sort_order=11)
def gen_tables():
    t = tables(True, [dict(a, **BASEF) for a in ACTS] + [WED, CELL])
    for m in t["team_meetings"]: m.setdefault("activity_days", [])
    tm4 = [m for m in t["team_meetings"] if m["meeting_date"] == "2026-11-14"][0]
    tm4["attendance"].append({"meeting_id": tm4["id"], "member_id": "u3", "kind": "a_wed", "status": "absent", "reason_tag": "직장", "reason": None})
    tm4["attendance"].append({"meeting_id": tm4["id"], "member_id": "u2", "kind": "a_wed", "status": "present"})
    t["attendance"] += [a for a in tm4["attendance"] if a["kind"] == "a_wed"]
    tm4["activity_days"] = [{"meeting_id": tm4["id"], "kind": "a_wed", "start_time": None, "end_time": None, "cancelled": False, "status": "yes"}]
    return t
async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8961); serve(NEW, 8962)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        e1, e2 = [], []
        old, t_old = await shoot(b, 8961, "old", fix_js(tables(True)), e1)
        new, t_new = await shoot(b, 8962, "new", fix_js(tables(True, [dict(a, **BASEF) for a in ACTS])), e2)
        print("1) 새 활동 없음 — 이전 코드와 같은지")
        for (path, w), x, y in zip(PAGES, old, new):
            A, C = Image.open(x).convert("RGB"), Image.open(y).convert("RGB")
            if path.endswith("#settings"): continue
            if A.size != C.size: check(False, f"{path} @{w}: 크기 다름 {A.size} → {C.size}"); continue
            D = ImageChops.difference(A, C); n = sum(1 for v in D.convert("L").getdata() if v)
            check(n == 0, f"{path} @{w}: 달라진 픽셀 {n}" + (f" 영역 {D.getbbox()}" if n else ""))
        check(not e1 and not e2, f"페이지 오류 없음 {e1 + e2}")
        diff = [p for p, _ in PAGES if not p.endswith("#settings") and t_old[p] != t_new[p]]
        check(not diff, f"글자 같음 {diff}")

        print("2) 새 활동")
        e3 = []; fx = fix_js(gen_tables())
        ctx, pg = await open_page(b, 8962, "admin.html#attendance", 1280, fx, e3)
        # 오늘 날짜와 상관없이 11/14 주로 (기록이 있는 주)
        if await pg.locator("[data-sat='2026-11-14']").count(): await pg.click("[data-sat='2026-11-14']"); await pg.wait_for_timeout(400)
        body = await pg.evaluate("document.querySelector('#content').innerText")
        check("11/11(수) · 20:00–21:30 · 팀원 전체 5명" in body, "주간 체크: 수요 기도회 칸 (날짜 · 시간 · 대상)")
        check("격주 셀" in body, "격주 셀: 기준 예배(11/15) 주에 있음")
        sec = pg.locator("section[aria-label='수요 기도회']")
        check(await sec.locator("[data-gstat] [aria-pressed=true]").inner_text() == "있음", "열림 확인 = 있음 (기록한 주)")
        await pg.evaluate("window.CALLS.length = 0")
        await sec.locator("[data-allin]").click(); await pg.wait_for_timeout(400)
        calls = await pg.evaluate("window.CALLS")
        att = [c for c in calls if c.get("table") == "attendance" and c["op"] == "upsert"]
        day = [c for c in calls if c.get("table") == "activity_days" and c["op"] == "upsert"]
        check(att and {r["member_id"] for r in att[0]["payload"]} == {"u-lead", "u4", "u5"} and all(r["kind"] == "a_wed" for r in att[0]["payload"]), f"남은 사람 모두 출석 (팀원 전체 대상) {att and [r['member_id'] for r in att[0]['payload']]}")
        check(not day, "이미 있음이면 열림 칸은 그대로")
        await pg.evaluate("window.CALLS.length = 0")
        await pg.locator("section[aria-label='수요 기도회'] [data-gcancel]").click(); await pg.wait_for_timeout(300)
        await pg.click("#mOk"); await pg.wait_for_timeout(400)
        day = [c for c in await pg.evaluate("window.CALLS") if c.get("table") == "activity_days" and c["op"] == "upsert"]
        check(day and day[0]["payload"]["cancelled"] is True, "이번 주 취소 (출석이 있으면 확인 창)")
        check("이번 주는 수요 기도회가 없어요 (취소)" in await pg.evaluate("document.querySelector('#content').innerText"), "취소 칸 글자 · 조사 '가'")
        await pg.locator("[data-gcancel='a_wed']").click(); await pg.wait_for_timeout(300)
        await pg.locator("[data-gtime='a_wed']").click(); await pg.wait_for_timeout(200)
        await pg.fill("#gtA", "19:30"); await pg.fill("#gtZ", "21:00"); await pg.evaluate("window.CALLS.length = 0"); await pg.click("#mOk"); await pg.wait_for_timeout(400)
        day = [c for c in await pg.evaluate("window.CALLS") if c.get("table") == "activity_days" and c["op"] == "upsert"]
        check(day and day[0]["payload"]["start_time"] == "19:30" and day[0]["payload"]["end_time"] == "21:00", "이번 주 시간 바꾸기")
        check("19:30–21:00" in await pg.evaluate("document.querySelector(\"section[aria-label='수요 기도회']\").innerText"), "바꾼 시간이 칸에")
        # 격주 셀: 11/22 주(+1주) 없음 · 11/29 주(+2주) 있음
        await pg.click("[data-sat='2026-11-21']"); await pg.wait_for_timeout(300)
        check("격주 셀" not in await pg.evaluate("document.querySelector('#content').innerText"), "11/21 주에는 격주 셀 없음")
        await pg.click("[data-sat='2026-11-28']"); await pg.wait_for_timeout(300)
        check("격주 셀" in await pg.evaluate("document.querySelector('#content').innerText"), "11/28 주에는 격주 셀")
        # 월간
        await pg.click("[data-atab=month]"); await pg.wait_for_timeout(500)
        mo = await pg.evaluate("document.querySelector('#content').innerText")
        check("기도회" in mo and "셀" in mo, "월간 보기: 새 활동 칸 · 거르기 단추")
        await ctx.close()
        ctx, pg = await open_page(b, 8962, "admin.html#attendance", 1280, fx, e3)
        await pg.click("[data-atab=stats]"); await pg.wait_for_timeout(600)
        await pg.click("#sKind [data-k='a_wed']"); await pg.wait_for_timeout(600)
        st = await pg.evaluate("document.querySelector('#content').innerText")
        check("수요 기도회 출석률" in st and "50%" in st, f"통계: 수요 기도회 출석률 50% (출석 1 · 결석 1)")
        await ctx.close()
        ctx, pg = await open_page(b, 8962, "admin.html#member/u3", 1280, fx, e3)
        mt = await pg.evaluate("document.querySelector('#content').innerText")
        check("수요 기도회" in mt, "멤버 상세: 수요 기도회 줄")
        await ctx.close()
        ctx, pg = await open_page(b, 8962, "me.html#home", 390, fix_js(gen_tables(), "u3"), e3)
        hm_ = await pg.evaluate("document.querySelector('#weekCard .u-tl')?.innerText || ''")
        check("수요 기도회" in hm_ and "20:00–21:30" in hm_.replace("\n", " ") or ("수요 기도회" in hm_), f"팀원 홈 타임라인: 수요 기도회")
        order = [x for x in re.findall(r"수요 기도회|팀모임|토요 연습", hm_)]
        check(order[:1] == ["수요 기도회"], f"날짜 순서 (수요일이 먼저) {order}")
        await ctx.close()
        check(not e3, f"페이지 오류 없음 {e3}")

        print("3) 설정 › 정기 활동")
        e4 = []; t4 = gen_tables()
        ctx, pg = await open_page(b, 8962, "admin.html#settings", 1280, fix_js(t4), e4)
        await pg.click("[data-actadd]"); i = await pg.locator("#actBody [data-act$=':name']").count() - 1
        await pg.fill(f"[data-act='{i}:name']", "주일 저녁 찬양"); await pg.select_option(f"[data-act='{i}:offset_days']", "0")
        await pg.fill(f"[data-act='{i}:start_time']", "18:00"); await pg.fill(f"[data-act='{i}:end_time']", "19:00")
        await pg.select_option(f"[data-act='{i}:target']", "all"); await pg.select_option(f"[data-act='{i}:rtype']", "monthly")
        await pg.click(f"[data-actwk='{i}:-1']"); await pg.click(f"[data-actwk='{i}:1']")
        await pg.click("[data-actdel='4']")   # 격주 셀 빼기 (기록 없음 → 지움)
        await pg.click("[data-actdel='3']")   # 수요 기도회 빼기 (기록 있음 → 숨김)
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#actSave"); await pg.wait_for_timeout(600)
        if await pg.locator("#mOk").count(): await pg.click("#mOk"); await pg.wait_for_timeout(600)   # v42.1: 영향 미리 보기 확인 창
        calls = await pg.evaluate("window.CALLS")
        up = [c for c in calls if c.get("table") == "activity_types" and c["op"] == "upsert"]
        hide = [c for c in calls if c.get("table") == "activity_types" and c["op"] == "update"]
        dele = [c for c in calls if c.get("table") == "activity_types" and c["op"] == "delete"]
        if up:
            g = up[0]["payload"][0]
            check(g["name"] == "주일 저녁 찬양" and g["offset_days"] == 0 and g["start_time"] == "18:00" and g["target"] == "all" and g["rule"] == {"type": "monthly", "weeks": [-1]} and re.match(r"^a_[a-z0-9]+$", g["code"]), f"새 활동 저장 {g}")
        else: check(False, "upsert 없음")
        check(len(hide) == 1 and hide[0]["payload"] == {"active": False}, "기록 있는 활동(수요 기도회)은 숨김")
        check(len(dele) == 1, "기록 없는 활동(격주 셀)은 지움")
        await ctx.close()
        check(not e4, f"페이지 오류 없음 {e4}")
        await b.close()
    GG = G["G"]; print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
