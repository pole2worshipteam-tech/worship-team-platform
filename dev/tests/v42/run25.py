# 4.3.4 시험 — 팀 운영 옮기기(products/ops/) · 멤버 화면 바탕(base/admin-members.js + AD.memberExt) · 팀원 홈 틀 바탕(base/member-home.js)
#   python3 dev/tests/v42/run25.py <새 코드> <이전 코드> [출력 폴더]
#   run18(화면 86개 픽셀)이 보지 않는 것:
#   1) 우리 팀 설정(전부 켬): 이전 코드와 같은지 — 창 안(정보 수정 · 개별 등록 · 엑셀 등록 · 객원 추가) HTML · 글자,
#      숙련도 · 정산을 누른 뒤 화면, 저장 때 보내는 값(save_member · members-bulk), 여러 명 고르기 · 객원 칸 · 휴면 칸
#   2) 팀 운영 끔: 멤버 목록(숫자 칸 없음 · 객원 칸 없음 · 좁은 칸 틀) · 상세(숫자 칸 · 섬김 통계 · 출석 없음, 숙련도 줄 없음) · 정보 수정(숙련도 없음 · 저장 값에 skills 없음) · 등록(숙련도 없음)
#   3) 사람 끔: 수습 칩 · '지원·수습 기록' 단추 없음 · 정산 칸 없음
#   4) 팀원 홈: 찬양만(이번 주 칸 없음) · 팀 운영만(콘티 줄 없음) · 할 일 순서(섬김 응답 → 투표)
import asyncio, os, sys, json
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v434"
src = open(os.path.join(NEW, "dev/tests/v42/run12.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v4212base"}; exec(src, G)
check, fix_js, serve, async_playwright, CHROME, open_with, txt, fixture, GG, PRODS = (G[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "open_with", "txt", "fixture", "GG", "PRODS"])

def fx():
    t = fixture(None)
    for i, m in enumerate(t["members"]): m["gift_join"] = [True, False, True, None, True][i % 5]
    t["guests"] = [{"id": "g1", "name": "객원하나", "phone": "010-9999-0000", "note": "다른 공동체 드러머", "positions": ["drum"], "is_active": True},
                   {"id": "g2", "name": "객원둘", "phone": None, "note": None, "positions": ["bass", "e_guitar"], "is_active": False}]
    t["member_skills"] = [{"member_id": "u3", "position_code": t["members"][2].get("main_position") or "singer", "level": 3}]
    return t

SPY = """window.__rpc = []; const __r = sb.rpc.bind(sb); sb.rpc = (f, a) => { window.__rpc.push([f, JSON.parse(JSON.stringify(a || {}))]); return __r(f, a); };"""
import re
#  태그 사이 빈칸만 다른 것(제품 칸을 끼우는 자리)은 같다고 봐요 — 화면은 run18 픽셀 비교가 봐요
def norm(h): return re.sub(r">\s+<", "><", h or "").strip()
async def modal_html(pg): return norm(await pg.evaluate("document.querySelector('#modalRoot')?.innerHTML || ''"))
async def content(pg): return norm(await pg.evaluate("document.querySelector('#content').innerHTML"))

async def steps(b, port, F, prods, e):
    """같은 동작을 해서 비교할 것들을 모아요 (이전 · 새 코드 둘 다)"""
    R = {}; posts = []
    ctx, pg = await open_with(b, port, "admin.html#member/u3", 1280, fix_js(F), e, prods)
    pg.on("request", lambda r: posts.append([r.url.split("/api/")[1], r.post_data]) if "/api/" in r.url and r.method == "POST" else None)
    await pg.evaluate(SPY); await pg.wait_for_timeout(500)
    R["detail"] = await content(pg)
    await pg.click(".phead .acts [data-act=edit]"); await pg.wait_for_timeout(700)
    R["edit"] = await modal_html(pg)
    # 숙련도 · 정산 · 포지션을 바꿔 보기
    sk = await pg.query_selector("#eSkills [data-skill] button[data-v='1']")
    if sk: await sk.click(); await pg.wait_for_timeout(200)
    g = await pg.query_selector("#eGift button[data-v='false']")
    if g: await g.click(); await pg.wait_for_timeout(200)
    mp = await pg.query_selector("#eMain button[aria-pressed=false]")
    if mp: await mp.click(); await pg.wait_for_timeout(300)
    ex = await pg.query_selector("#eExtra label:not(.hidden) input")
    if ex: await ex.check(); await pg.wait_for_timeout(300)
    R["edit2"] = await modal_html(pg)
    await pg.click("#mOk"); await pg.wait_for_timeout(900)
    R["save"] = [a for f, a in await pg.evaluate("window.__rpc") if f == "save_member"]
    await ctx.close()
    # 목록 · 개별 등록 · 엑셀 등록 · 여러 명 고르기 · 객원 · 휴면
    ctx, pg = await open_with(b, port, "admin.html#members", 1280, fix_js(F), e, prods)
    pg.on("request", lambda r: posts.append([r.url.split("/api/")[1], r.post_data]) if "/api/" in r.url and r.method == "POST" else None)
    await pg.wait_for_timeout(500)
    R["list"] = await content(pg)
    await pg.click("#mAddOne"); await pg.wait_for_timeout(500)
    R["add"] = await modal_html(pg)
    await pg.fill("#aName", "새사람"); await pg.fill("#aEmail", "new@x.test"); await pg.select_option("#aMain", index=1)
    for sel in ["#aSkill button[data-v='3']", "#aGift button[data-v='true']", "#aGender button[data-v='f']"]:
        x = await pg.query_selector(sel)
        if x: await x.click(); await pg.wait_for_timeout(150)
    await pg.fill("#aPw", "abc12345xyz"); await pg.wait_for_timeout(200)
    R["add2"] = await modal_html(pg)
    await pg.click("#mOk"); await pg.wait_for_timeout(900)
    await pg.evaluate("document.querySelector('#modalRoot .modal-back, #modalRoot')?.click?.()"); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)
    await pg.evaluate("location.hash = '#members'"); await pg.wait_for_timeout(600)
    if await pg.query_selector("#mBulkAdd"):
        await pg.click("#mBulkAdd"); await pg.wait_for_timeout(500)
        R["bulk"] = await modal_html(pg)
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)
    await pg.click("#mPickMode"); await pg.wait_for_timeout(500)
    R["pick"] = await content(pg)
    await pg.click("#mPickMode"); await pg.wait_for_timeout(400)
    for f in ["guests", "off", "alumni", "trainee", "active"]:
        x = await pg.query_selector(f"#mFilter [data-f={f}]")
        if not x: R["filter-" + f] = None; continue
        await x.click(); await pg.wait_for_timeout(500)
        R["filter-" + f] = await content(pg)
        if f == "guests":
            await pg.click("[data-gedit=g1]"); await pg.wait_for_timeout(400)
            R["guest-edit"] = await modal_html(pg)
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
    for g in ["cohort", "name"]:
        await pg.click(f"#mGroup [data-g={g}]"); await pg.wait_for_timeout(400)
        R["group-" + g] = await content(pg)
    R["posts"] = [[p[0], json.loads(p[1] or "null")] for p in posts if p[0].startswith("members-bulk")]   # 칸 순서는 상관없어요 (dict로 비교)
    await ctx.close()
    return R

async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8963); serve(NEW, 8964)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        e = []
        print("1) 우리 팀 설정(전부 켬) — 이전 코드와 같은지 (창 · 누른 뒤 · 저장 값)")
        F = fx()
        o = await steps(b, 8963, F, PRODS, e); n = await steps(b, 8964, F, PRODS, e)
        for k in o:
            same = o[k] == n.get(k)
            check(same, f"{k}: 같음{'' if same else ' — 다름 (' + OUT + '/' + k + '.old/.new)'}")
            if not same:
                open(os.path.join(OUT, k + ".old"), "w").write(json.dumps(o[k], ensure_ascii=False, indent=1) if not isinstance(o[k], str) else o[k])
                open(os.path.join(OUT, k + ".new"), "w").write(json.dumps(n.get(k), ensure_ascii=False, indent=1) if not isinstance(n.get(k), str) else n.get(k) or "")
        check(bool(o["save"]) and "skills" in o["save"][0]["p_after"], f"  저장 값에 숙련도가 있음 {o['save'][0]['p_after'].get('skills') if o['save'] else o['save']}")
        check(bool(o["posts"]), f"  개별 등록이 members-bulk를 부름 {len(o['posts'])}")

        print("2) 팀 운영 끔 — 멤버 화면에서 팀 운영 칸이 빠지는지")
        P = ["worship", "people", "comm"]
        e2 = []
        ctx, pg = await open_with(b, 8964, "admin.html#members", 1280, fix_js(F), e2, P)
        await pg.wait_for_timeout(600)
        heads = await pg.evaluate("[...document.querySelectorAll('.mrow.head span')].map((x) => x.textContent)")
        check(heads == ["이름", "포지션", ""], f"목록 머리: 이름 · 포지션만 {heads}")
        check(await pg.evaluate("document.querySelector('.mtable').classList.contains('plain')"), "  좁은 칸 틀(.mtable.plain)")
        cols = await pg.evaluate("getComputedStyle(document.querySelector('.mtable .mrow:not(.head)')).gridTemplateColumns.split(' ').length")
        check(cols == 3, f"  줄 칸 3개 {cols}")
        check(not await pg.query_selector("#mFilter [data-f=guests]"), "  객원 칸 없음")
        t = await txt(pg, "#content")
        check("섬김 통계" not in t and "지각은" not in t and "정보를 보고 고칠 수 있어요" in t, "  설명 글: 섬김 통계 · 지각 말 없음")
        check("연속 결석" not in t, "  연속 결석 칩 없음")
        await pg.evaluate("location.hash = '#member/u3'"); await pg.wait_for_timeout(1200)
        t = await txt(pg, "#content")
        gone = ["섬김 통계", "최근 12주", "섬김 · 최근 3개월", "숙련도", "섬김 응답"]   # (.two는 소통 다짐 상자도 써서 글자로 봐요)
        check(not [x for x in gone if x in t], f"상세: 섬김 통계 · 출석 · 숫자 칸 · 숙련도 줄 없음 {[x for x in gone if x in t]}")
        check("리더십 메모" in t and "정보 수정" in t, "  상세: 기본 정보 · 메모 · 단추는 그대로")
        calls_tm = await pg.evaluate("window.CALLS.filter((c) => c.kind === 'table' && ['team_meetings', 'availability_months', 'lineup_history'].includes(c.table)).length")
        check(calls_tm == 0, f"  팀 운영 표를 안 읽음 ({calls_tm})")
        await pg.evaluate(SPY)
        await pg.click(".phead .acts [data-act=edit]"); await pg.wait_for_timeout(600)
        check(not await pg.query_selector("#eSkills"), "정보 수정: 숙련도 칸 없음")
        check("숙련도" not in await txt(pg, "#modalRoot"), "  창 글자에 숙련도 없음")
        await pg.click("#mOk"); await pg.wait_for_timeout(900)
        sv = [a for f, a in await pg.evaluate("window.__rpc") if f == "save_member"]
        check(sv and "skills" not in sv[0]["p_after"] and "skills" not in sv[0]["p_before"], f"  저장 값에 skills 없음 (숙련도는 그대로 둬요) {sv[0]['p_after'].keys() if sv else sv}")
        await ctx.close()
        ctx, pg = await open_with(b, 8964, "admin.html#members", 1280, fix_js(F), e2, P)
        await pg.wait_for_timeout(500); await pg.click("#mAddOne"); await pg.wait_for_timeout(500)
        check(not await pg.query_selector("#aSkill") and await pg.query_selector("#aGift") and await pg.query_selector("#aStatus"), "개별 등록: 숙련도 없음 · 정산 · 구분은 있음")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        await pg.click("#mBulkAdd"); await pg.wait_for_timeout(500)
        check(bool(await pg.query_selector("#bkFile")), "엑셀 등록 창 열림")
        await ctx.close()
        check(not e2, f"팀 운영 끔: 페이지 오류 없음 {e2}")

        print("3) 사람 끔 — 수습 칩 · 지원 기록 단추 · 정산 칸 없음")
        P = ["worship", "ops", "comm"]; e3 = []
        F3 = fx()
        tr = next(m for m in F3["members"] if m["id"] == "u3"); tr["status"] = "trainee"; tr["application_id"] = "a9"
        ctx, pg = await open_with(b, 8964, "admin.html#members", 1280, fix_js(F3), e3, P)
        await pg.wait_for_timeout(600)
        t = await txt(pg, "#content")
        check("수습 " not in await pg.evaluate("[...document.querySelectorAll('.mrow .chip')].map((x) => x.textContent).join('|')"), "목록: 수습 칩 없음")
        check("이번 달 섬김" in t, "  팀 운영 칸은 그대로")
        await pg.evaluate("location.hash = '#member/u3'"); await pg.wait_for_timeout(1200)
        t = await txt(pg, "#content")
        check("지원·수습 기록" not in t and "생일선물 정산" not in t, "상세: 지원·수습 기록 · 정산 줄 없음")
        check("섬김 통계" in t and "숙련도 · 리더십만" in t, "  상세: 섬김 통계 · 숙련도는 그대로")
        await ctx.close()
        ctx, pg = await open_with(b, 8964, "admin.html#member/u3", 1280, fix_js(F3), e3, PRODS)
        await pg.wait_for_timeout(1200)
        t = await txt(pg, "#content")
        check("지원·수습 기록" in t and "수습" in await pg.evaluate("[...document.querySelectorAll('.phead h1 .chip')].map((x) => x.textContent).join('|')"), "  (사람 켬이면 수습 칩 · 지원 기록 단추가 있음)")
        await ctx.close()
        check(not e3, f"사람 끔: 페이지 오류 없음 {e3}")

        print("4) 팀원 홈")
        e4 = []
        for P, want_week, want_conti, lab in [(["worship"], False, False, "찬양만"), (["worship", "comm"], False, False, "찬양 + 소통"), (["ops"], True, False, "팀 운영만"),
                                               (["ops", "comm"], True, False, "팀 운영 + 소통"), (PRODS, True, None, "전부")]:
            ctx, pg = await open_with(b, 8964, "me.html#home", 390, fix_js(F), e4, P)
            await pg.wait_for_timeout(1500)
            wk = bool(await pg.query_selector("#weekCard")); wc = bool(await pg.query_selector("#weekConti"))
            hd = bool(await pg.query_selector("#view-home .u-hd"))
            check(hd, f"[{lab}] 홈 머리(이번 주) 있음")
            check(wk == want_week, f"[{lab}] 이번 주 칸 {'있음' if want_week else '없음'} ({wk})")
            if want_conti is not None: check(wc == want_conti, f"[{lab}] 콘티 줄 {'있음' if want_conti else '없음'} ({wc})")
            await ctx.close()
        check(not e4, f"팀원 홈: 페이지 오류 없음 {e4}")
        # 할 일 순서: 섬김 응답(10) → 투표(50)
        ctx, pg = await open_with(b, 8964, "me.html#home", 390, fix_js(F), e4, PRODS)
        await pg.wait_for_timeout(800)
        order = await pg.evaluate("""(async () => { ME.homeTodo(async () => [{ title: 'Z', sub: '', href: '#', btn: 'x' }], 50); ME.homeTodo(async () => [{ title: 'A', sub: '', href: '#', btn: 'x' }], 5);
          return (await ME.moreTodos()).map((t) => t.title); })()""")
        check(order[0] == "A" and order[-1] == "Z", f"할 일 순서가 at을 따라감 {order}")
        await ctx.close()
        check(not e, f"페이지 오류 없음 {e}")
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)

asyncio.run(main())
