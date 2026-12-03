# 4.2.13 시험 — 소통 안 스위치: 기도제목(comm.pray) · 다짐(comm.pledge) (가짜 supabase)
#   python3 dev/tests/v42/run14.py <새 코드> <이전 코드> [출력 폴더]
#   run12 틀(run6 → run2 → run1)을 불러 써요. 제품은 전부 켬.
#   칸: 전부 켬 · 기도제목만 끔 · 다짐만 끔 · 둘 다 끔 · 모든 스위치 끔(섬김 · 기도제목 · 다짐) — '하나만 끔'과 '전부 끔' (ROADMAP)
#   칸마다 — 관리(1280): 소통 메뉴 · #sharing 열림/막힘 · 나눔 관리 탭 · 멤버 화면 '다짐 · 면담' · 알림 설정 종류 · 설정 › 소통 스위치 상태
#            팀원(390): 정식 팀원 하단 탭 · 나눔 화면(기도제목 | 내 다짐) · 홈 '이번 주 기도제목' · 홈 '내 다짐' 카드 / 수습 하단 탭
#   그리고: 끄기 · 켜기 확인 창(impactConfirm) 문구 · 저장 payload · 새 칩 크기(390 · 1280)
import asyncio, os, sys, json
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4213"
src = open(os.path.join(NEW, "dev/tests/v42/run12.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v4212base"}; exec(src, G)
check, fix_js, serve, async_playwright, CHROME, open_with, txt, menus, fixture, nkinds, GG, PRODS = (G[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "open_with", "txt", "menus", "fixture", "nkinds", "GG", "PRODS"])
NK_COM_PRAY = ["prayer_new", "prayer_remind", "prayer_urgent"]

CASES = [("전부 켬", {}),
         ("기도제목 끔", {"comm.pray": False}),
         ("다짐 끔", {"comm.pledge": False}),
         ("둘 다 끔", {"comm.pray": False, "comm.pledge": False}),
         ("모든 스위치 끔", {"ops.serve": False, "comm.pray": False, "comm.pledge": False})]

def fx(feat):
    t = fixture(feat)
    t["members"][-1]["status"] = "trainee"   # 수습 한 명 (다짐은 정식 팀원만이라 수습 탭을 따로 봐요)
    act = [m for m in t["members"] if m.get("status") == "active" and m.get("is_active", True)]
    tr = [m for m in t["members"] if m.get("status") == "trainee"]
    me = next((m for m in act if m["id"] == "u-lead"), act[0])
    t["pledges"] = [{"id": 1, "member_id": me["id"], "body": "콘티가 올라오면 이틀 안에 곡을 다 듣기", "created_at": "2026-11-20T10:00:00Z", "updated_at": "2026-11-20T10:00:00Z", "ended_at": None}]
    t["pledge_talks"] = [{"id": 1, "member_id": me["id"], "talk_date": "2026-11-21", "kind": "quarter", "body": "면담", "author_id": me["id"], "created_at": "2026-11-21T10:00:00Z"}]
    return t, me["id"], (tr[0]["id"] if tr else None)

async def case(b, name, feat, bad):
    pray, pledge = feat.get("comm.pray", True), feat.get("comm.pledge", True)
    F, uid, tid = fx(feat); e = []
    # ---------- 관리
    ctx, pg = await open_with(b, 8964, "admin.html#dashboard", 1280, fix_js(F, uid), e, PRODS)
    await pg.click("#adRailAreas [data-area=comm]"); await pg.wait_for_timeout(250)
    comm = await pg.evaluate("[...document.querySelectorAll('#adItems [data-nav]')].map((x) => x.dataset.nav)")
    want = ["notify"] + (["sharing"] if pray or pledge else [])
    if comm != want: bad.append(f"[{name}] 소통 메뉴 {comm} ≠ {want}")
    await pg.evaluate("location.hash = '#sharing'"); await pg.wait_for_timeout(900)
    c = await txt(pg, "#content"); dash = "이번 주 할 일" in c
    if (pray or pledge) == dash: bad.append(f"[{name}] #sharing {'막혀야 하는데 열림' if dash is False else '열려야 하는데 대시보드'}")
    if pray or pledge:
        ntab = await pg.evaluate("document.querySelectorAll('[data-shtab]').length")
        if ntab != (2 if pray and pledge else 0): bad.append(f"[{name}] 나눔 관리 탭 {ntab}개")
        board = "정식 팀원의 지금 다짐" in c
        if board != (not pray): bad.append(f"[{name}] 나눔 관리 첫 화면이 {'다짐' if board else '기도'}")
    await pg.evaluate(f"location.hash = '#member/{uid}'"); await pg.wait_for_timeout(1200)
    pl = bool(await pg.query_selector("#plBox"))
    if pl != pledge: bad.append(f"[{name}] 멤버 화면 다짐 · 면담 {pl}")
    await pg.evaluate("location.hash = '#settings/comm'"); await pg.wait_for_timeout(800)
    st = await pg.evaluate("Object.fromEntries([...document.querySelectorAll('[data-feat]')].map((x) => [x.dataset.feat, x.querySelector('[data-v=on]').getAttribute('aria-pressed') === 'true']))")
    if st != {"comm.pray": pray, "comm.pledge": pledge}: bad.append(f"[{name}] 설정 › 소통 스위치 {st}")
    await ctx.close()
    ctx, pg = await open_with(b, 8964, "admin.html#notify", 1280, fix_js(F, uid), e, PRODS)
    await pg.click("button:has-text('알림 설정')"); await pg.wait_for_timeout(700)
    ks = await nkinds(pg)
    for k in NK_COM_PRAY:
        if (k in ks) != pray: bad.append(f"[{name}] 알림 설정 {k} {'있음' if k in ks else '없음'}")
    if "notice" not in ks: bad.append(f"[{name}] 알림 설정에 공지가 없음")
    if feat.get("ops.serve") is False and "open" in ks: bad.append(f"[{name}] 섬김 끔인데 알림 설정에 월말 응답")
    await ctx.close()
    # ---------- 팀원 (정식)
    ctx, pg = await open_with(b, 8964, "me.html#home", 390, fix_js(F, uid), e, PRODS)
    tabs = await pg.evaluate("[...document.querySelectorAll('#tabbar [data-tab]')].map((x) => x.dataset.tab)")
    if ("pray" in tabs) != (pray or pledge): bad.append(f"[{name}] 정식 팀원 탭 {tabs}")
    home = await txt(pg, "#view-home")
    if ("이번 주 기도제목" in home) != pray: bad.append(f"[{name}] 홈 '이번 주 기도제목' {'있음' if '이번 주 기도제목' in home else '없음'}")
    pc = bool(await pg.query_selector("#pledgeCard"))
    if pc != pledge: bad.append(f"[{name}] 홈 '내 다짐' 카드 {pc}")
    await pg.evaluate("location.hash = '#pray'"); await pg.wait_for_timeout(900)
    vis = await pg.evaluate("!document.querySelector('#view-pray').classList.contains('hidden')")
    if vis != (pray or pledge): bad.append(f"[{name}] me #pray {'열림' if vis else '홈'}")
    if vis:
        nav = await pg.evaluate("!document.querySelector('#prayNav').classList.contains('hidden')")
        if nav != (pray and pledge): bad.append(f"[{name}] 나눔 위 '기도제목 | 내 다짐' {nav}")
        p = await txt(pg, "#view-pray"); isPl = "지금 다짐" in p
        if not pray and not isPl: bad.append(f"[{name}] 기도제목 끔인데 나눔이 내 다짐이 아님")
    await ctx.close()
    # ---------- 팀원 (수습)
    if tid:
        ctx, pg = await open_with(b, 8964, "me.html#home", 390, fix_js(F, tid), e, PRODS)
        tabs = await pg.evaluate("[...document.querySelectorAll('#tabbar [data-tab]')].map((x) => x.dataset.tab)")
        if ("pray" in tabs) != pray: bad.append(f"[{name}] 수습 탭 {tabs} (다짐은 정식 팀원만)")
        await ctx.close()
    if e: bad.append(f"[{name}] 페이지 오류 {e[:2]}")

async def flow(b):
    # 전부 켬에서 '다짐' 끄기 → 확인 창 문구 · 저장 payload, '기도제목' 끄기 확인 창 문구, 둘 다 끔에서 켜기 문구
    F, uid, _ = fx({}); e = []
    ctx, pg = await open_with(b, 8964, "admin.html#settings/comm", 1280, fix_js(F, uid), e, PRODS)
    await pg.evaluate("window.__up = []; const f = sb.from.bind(sb); sb.from = (t) => { const q = f(t); const u = q.update; if (u) q.update = (p) => { window.__up.push([t, p]); return u.call(q, p); }; return q; }")
    await pg.click("[data-feat='comm.pledge'] [data-v=off]"); await pg.wait_for_timeout(700)
    body = await txt(pg, "body")
    check("다짐을 끌까요?" in body and "지금 다짐 1개 · 면담 기록 1개가 숨겨져요" in body and "기도제목만" in body, "다짐 끄기 확인 창: 숨겨지는 것(다짐 1 · 면담 1) · 나눔엔 기도제목만")
    ok = await pg.query_selector("#mOk") or await pg.query_selector(".modal .btn-danger, .modal .btn-primary")
    await ok.click(); await pg.wait_for_timeout(900)
    up = await pg.evaluate("window.__up")
    check(any(t == "team_settings" and p.get("features", {}).get("comm.pledge") is False and p["features"].get("comm.pray") is not False for t, p in up), f"저장: team_settings.features['comm.pledge'] = false (기도제목은 그대로) {up}")
    await ctx.close()
    ctx, pg = await open_with(b, 8964, "admin.html#settings/comm", 1280, fix_js(F, uid), e, PRODS)
    await pg.click("[data-feat='comm.pray'] [data-v=off]"); await pg.wait_for_timeout(700)
    body = await txt(pg, "body")
    check("기도제목을 끌까요?" in body and "기도제목 올라옴" in body and "내 다짐만" in body, "기도제목 끄기 확인 창: 알림 3가지 · 나눔엔 내 다짐만")
    await ctx.close()
    F2, uid, _ = fx({"comm.pray": False, "comm.pledge": False})
    ctx, pg = await open_with(b, 8964, "admin.html#settings/comm", 1280, fix_js(F2, uid), e, PRODS)
    await pg.click("[data-feat='comm.pray'] [data-v=on]"); await pg.wait_for_timeout(700)
    body = await txt(pg, "body")
    check("기도제목을 다시 쓸까요?" in body, "켜기 확인 창")
    await ctx.close()
    check(not e, f"흐름 페이지 오류 없음 {e[:2]}")

async def sizes(b):
    F, uid, _ = fx({"comm.pledge": False}); e = []
    for w in (390, 1280):
        ctx, pg = await open_with(b, 8964, "admin.html#settings/comm", w, fix_js(F, uid), e, PRODS)
        r = await pg.evaluate("[...document.querySelectorAll('[data-feat] button')].map((x) => { const c = getComputedStyle(x); return [x.closest('[data-feat]').dataset.feat + ':' + x.dataset.v, Math.round(x.getBoundingClientRect().height), c.fontSize, c.fontWeight, x.getAttribute('aria-pressed')]; })")
        good = all(h == 36 and fs == "12px" and fw == ("600" if pr == "true" else "500") for _, h, fs, fw, pr in r) and len(r) == 4
        check(good, f"설정 › 소통 칩 크기 @{w}: {r}")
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
            check(not bad, f"{name}: " + ("메뉴 · 나눔 관리 · 멤버 다짐 · 알림 · 설정 · 팀원 탭 · 홈 맞음" if not bad else " | ".join(bad)[:900]))
        print("2) 끄기 · 켜기 확인 창 · 저장")
        await flow(b)
        print("3) 크기 규칙")
        await sizes(b)
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
