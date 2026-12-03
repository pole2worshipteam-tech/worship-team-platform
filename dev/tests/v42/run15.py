# 4.2.14 시험 — 사람 안 스위치: 생일선물 정산(people.gift) · 양육 연동(people.nurture) (가짜 supabase)
#   python3 dev/tests/v42/run15.py <새 코드> <이전 코드> [출력 폴더]
#   run14 틀과 같아요(run12 → run6 → run2 → run1). 제품은 전부 켬.
#   칸: 전부 켬 · 정산만 끔 · 양육만 끔 · 둘 다 끔 · 모든 스위치 끔(섬김 · 기도제목 · 다짐 · 정산 · 양육) — '하나만 끔'과 '전부 끔'
#   칸마다 — 관리(1280): 멤버 목록 양육 상자 · 멤버 상세(정산 줄 · 양육 등급) · 정보 수정(정산 칩 · 저장 값) · 멤버 추가(정산 칩)
#            대시보드(선물 대상 · 양육 출석 줄) · 알림 설정 생일 다가옴 {정산} 칸 · 설정 › 사람 스위치 상태
#            팀원(390): 내 정보 정산 줄
#   그리고: 끄기 · 켜기 확인 창 문구 · 저장 payload · 새 칩 크기(390 · 1280)
import asyncio, os, sys, json
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4214"
src = open(os.path.join(NEW, "dev/tests/v42/run12.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v4212base"}; exec(src, G)
check, fix_js, serve, async_playwright, CHROME, open_with, txt, fixture, GG, PRODS = (G[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "open_with", "txt", "fixture", "GG", "PRODS"])

ALL_OFF = {"ops.serve": False, "comm.pray": False, "comm.pledge": False, "people.gift": False, "people.nurture": False}
CASES = [("전부 켬", {}), ("정산 끔", {"people.gift": False}), ("양육 끔", {"people.nurture": False}),
         ("둘 다 끔", {"people.gift": False, "people.nurture": False}), ("모든 스위치 끔", ALL_OFF)]

def fx(feat):
    t = fixture(feat)
    for i, m in enumerate(t["members"]): m["gift_join"] = [True, False, True, None, True][i % 5]
    bd = t["members"][2]   # run2: 생일이 오늘 + 5일
    t["nurture_grades"] = [{"member_id": m["id"], "grade": g, "prev_grade": None, "changed_at": "2026-11-20T00:00:00Z", "synced_at": "2026-11-29T20:00:00Z"}
                           for m, g in zip(t["members"], ["A", "B", "D", "C", "A"])]
    t["nurture_sync"] = [{"id": 1, "synced_at": "2026-11-29T20:00:00Z", "ok": True, "matched": 5, "missing": [], "by_name": None}]
    return t, bd["id"]

async def case(b, name, feat, bad):
    gift, ng = feat.get("people.gift", True), feat.get("people.nurture", True)
    F, bid = fx(feat); e = []; uid = "u-lead"
    ctx, pg = await open_with(b, 8964, "admin.html#members", 1280, fix_js(F, uid), e, PRODS)
    await pg.wait_for_timeout(600)
    box = bool(await pg.query_selector(".ng-box"))
    if box != ng: bad.append(f"[{name}] 멤버 목록 양육 상자 {box}")
    # 멤버 상세
    await pg.evaluate(f"location.hash = '#member/{bid}'"); await pg.wait_for_timeout(1200)
    c = await txt(pg, "#content")
    if ("생일선물 정산" in c) != gift: bad.append(f"[{name}] 멤버 상세 정산 줄 {'있음' if '생일선물 정산' in c else '없음'}")
    k = bool(await pg.query_selector(".ng-kpi"))
    if k != ng: bad.append(f"[{name}] 멤버 상세 양육 등급 {k}")
    # 정보 수정 → 저장 값
    await pg.evaluate("window.__rpc = []; const r = sb.rpc.bind(sb); sb.rpc = (f, a) => { window.__rpc.push([f, a]); return r(f, a); }")
    await pg.click(".phead .acts [data-act=edit]"); await pg.wait_for_timeout(600)
    eg = bool(await pg.query_selector("#eGift"))
    if eg != gift: bad.append(f"[{name}] 정보 수정 정산 칩 {eg}")
    await pg.click("#mOk"); await pg.wait_for_timeout(900)
    sv = [a for f, a in await pg.evaluate("window.__rpc") if f == "save_member"]
    orig = next(m for m in F["members"] if m["id"] == bid)["gift_join"]
    if not sv: bad.append(f"[{name}] 정보 수정 저장이 안 불림")
    elif sv[0]["p_after"].get("gift_join") != orig: bad.append(f"[{name}] 정보 수정 저장 gift_join {sv[0]['p_after'].get('gift_join')} ≠ 원래 {orig}")
    await ctx.close()
    # 멤버 추가
    ctx, pg = await open_with(b, 8964, "admin.html#members", 1280, fix_js(F, uid), e, PRODS)
    await pg.wait_for_timeout(500); await pg.click("#mAddOne"); await pg.wait_for_timeout(500)
    ag = bool(await pg.query_selector("#aGift"))
    if ag != gift: bad.append(f"[{name}] 멤버 추가 정산 칩 {ag}")
    await ctx.close()
    # 대시보드
    ctx, pg = await open_with(b, 8964, "admin.html#dashboard", 1280, fix_js(F, uid), e, PRODS)
    await pg.wait_for_timeout(800); d = await txt(pg, "#content")
    if "다가오는 생일" not in d: bad.append(f"[{name}] 대시보드 생일 칸이 없음(시험 fixture 확인)")
    gl = any(x in d for x in ["선물 대상", "정산 미참여", "정산 미정"])
    if gl != gift: bad.append(f"[{name}] 대시보드 선물 표시 {gl}")
    nl = "양육 출석 D" in d
    if nl != ng: bad.append(f"[{name}] 대시보드 '양육 출석 D' 줄 {nl}")
    # 설정 › 사람
    await pg.evaluate("location.hash = '#settings/people'"); await pg.wait_for_timeout(800)
    st = await pg.evaluate("Object.fromEntries([...document.querySelectorAll('[data-feat]')].map((x) => [x.dataset.feat, x.querySelector('[data-v=on]').getAttribute('aria-pressed') === 'true']))")
    if st != {"people.gift": gift, "people.nurture": ng}: bad.append(f"[{name}] 설정 › 사람 스위치 {st}")
    if not await pg.query_selector("#fcBody"): bad.append(f"[{name}] 설정 › 사람 기수 카드가 없음")
    await ctx.close()
    # 알림 설정 › 생일 다가옴 {정산}
    ctx, pg = await open_with(b, 8964, "admin.html#notify", 1280, fix_js(F, uid), e, PRODS)
    await pg.click("button:has-text('알림 설정')"); await pg.wait_for_timeout(600)
    await pg.click("[data-nk=birthday_soon]"); await pg.wait_for_timeout(500)
    vs = await pg.evaluate("[...document.querySelectorAll('.varbtn')].map((x) => x.dataset.var)")
    if ("정산" in vs) != gift: bad.append(f"[{name}] 생일 알림 칸 {vs}")
    await ctx.close()
    # 팀원 내 정보
    ctx, pg = await open_with(b, 8964, "me.html#info", 390, fix_js(F, uid), e, PRODS)
    await pg.wait_for_timeout(600); i = await txt(pg, "#view-info")
    if ("생일선물 정산" in i) != gift: bad.append(f"[{name}] 내 정보 정산 {'있음' if '생일선물 정산' in i else '없음'}")
    if "기수·생년월일" not in i: bad.append(f"[{name}] 내 정보 안내 문구가 없음")
    await ctx.close()
    if e: bad.append(f"[{name}] 페이지 오류 {e[:2]}")

async def flow(b):
    F, _ = fx({}); e = []; uid = "u-lead"
    ctx, pg = await open_with(b, 8964, "admin.html#settings/people", 1280, fix_js(F, uid), e, PRODS)
    await pg.evaluate("window.__up = []; const f = sb.from.bind(sb); sb.from = (t) => { const q = f(t); const u = q.update; if (u) q.update = (p) => { window.__up.push([t, p]); return u.call(q, p); }; return q; }")
    await pg.click("[data-feat='people.gift'] [data-v=off]"); await pg.wait_for_timeout(700)
    body = await txt(pg, "body")
    check("생일선물 정산을 끌까요?" in body and "정산을 적어 둔 팀원" in body and "{정산}이 빈 칸" in body, "정산 끄기 확인 창: 적어 둔 사람 수 · 생일 알림 {정산}")
    await (await pg.query_selector("#mOk")).click(); await pg.wait_for_timeout(900)
    up = await pg.evaluate("window.__up")
    check(any(t == "team_settings" and p.get("features", {}).get("people.gift") is False for t, p in up), f"저장: features['people.gift'] = false {up}")
    await ctx.close()
    ctx, pg = await open_with(b, 8964, "admin.html#settings/people", 1280, fix_js(F, uid), e, PRODS)
    await pg.click("[data-feat='people.nurture'] [data-v=off]"); await pg.wait_for_timeout(700)
    body = await txt(pg, "body")
    check("양육 연동을 끌까요?" in body and "가져온 등급 5명" in body and "새벽 5시 가져오기" in body, "양육 끄기 확인 창: 가져온 등급 5명 · 새벽 가져오기 멈춤")
    await ctx.close()
    F2, _ = fx({"people.gift": False})
    ctx, pg = await open_with(b, 8964, "admin.html#settings/people", 1280, fix_js(F2, uid), e, PRODS)
    await pg.click("[data-feat='people.gift'] [data-v=on]"); await pg.wait_for_timeout(700)
    check("생일선물 정산을 다시 쓸까요?" in await txt(pg, "body"), "정산 켜기 확인 창")
    await ctx.close()
    check(not e, f"흐름 페이지 오류 없음 {e[:2]}")

async def sizes(b):
    F, _ = fx({"people.nurture": False}); e = []
    for w in (390, 1280):
        ctx, pg = await open_with(b, 8964, "admin.html#settings/people", w, fix_js(F, "u-lead"), e, PRODS)
        r = await pg.evaluate("[...document.querySelectorAll('[data-feat] button')].map((x) => { const c = getComputedStyle(x); return [x.closest('[data-feat]').dataset.feat + ':' + x.dataset.v, Math.round(x.getBoundingClientRect().height), c.fontSize, c.fontWeight, x.getAttribute('aria-pressed')]; })")
        good = len(r) == 4 and all(h == 36 and fs == "12px" and fw == ("600" if pr == "true" else "500") for _, h, fs, fw, pr in r)
        check(good, f"설정 › 사람 칩 크기 @{w}: {r}")
        await ctx.close()

async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8963); serve(NEW, 8964)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print("1) 스위치 칸 (제품 전부 켬)")
        for name, feat in CASES:
            bad = []
            try: await case(b, name, feat, bad)
            except Exception as ex: bad.append(f"[{name}] 시험 중 멈춤: {str(ex)[:200]}")
            check(not bad, f"{name}: " + ("멤버 목록 · 상세 · 수정 · 추가 · 대시보드 · 알림 칸 · 설정 · 내 정보 맞음" if not bad else " | ".join(bad)[:900]))
        print("2) 끄기 · 켜기 확인 창 · 저장")
        await flow(b)
        print("3) 크기 규칙")
        await sizes(b)
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
