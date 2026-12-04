# 4.2.12 조합 시험 — 제품 4개(찬양 · 팀 운영 · 사람 · 소통) 15조합 × 섬김(ops.serve) 켬/끔 = 30칸 (가짜 supabase)
#   python3 dev/tests/v42/run12.py <새 코드> <이전 코드> [출력 폴더]
#   앱 코드는 바꾸지 않아요. 제품 안 스위치(4.2.11)를 하나 넣을 때마다 돌려서 '다른 조합이 안 깨졌는지' 봐요.
#   칸마다 보는 것 (기대값은 이 파일 맨 위 표 — 코드 표를 읽지 않고 따로 적어 둠):
#     관리: 페이지 오류 없음 · 왼쪽 영역 · 영역별 메뉴 · 꺼진 화면 주소(#view)는 대시보드로 / 켜진 화면은 열림
#           대시보드(생일 칸 · 섬김 응답 · 배치표) · 설정 분류 목록 · 분류 화면(숨겨진 것은 목록으로) · 알림 설정 종류
#     팀원: 하단 탭 · 꺼진 탭 주소는 홈으로 / 켜진 탭은 열림 · 홈 비어 있지 않음
#   그리고 '우리 팀 설정(전부 켬 · features 없음)'은 이전 코드와 화면 픽셀 · 글자 0 (run1 compare)
#   조합 결과(메뉴 · 탭 · 알림 종류 …)는 출력 폴더 matrix.json에 저장 — BASE=<이전 matrix.json> 을 주면 바뀐 칸만 알려 줘요(참고용, 실패 아님)
#   동시에 4칸씩 돌아요 (CONC=n 으로 바꿈). 오늘 날짜를 따라가는 화면이 있어서 픽셀 비교는 날짜 확인 필요
import asyncio, os, sys, json, itertools
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4212"
src = open(os.path.join(NEW, "dev/tests/v42/run6.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G6 = {"__name__": "v426base"}; exec(src, G6)
check, fix_js, serve, async_playwright, CHROME, compare, fixture0, open_with, txt, menus, GG = (G6[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "compare", "fixture", "open_with", "txt", "menus", "GG"])
ALL24, nkinds = G6["ALL24"], G6["nkinds"]
PRODS = ["worship", "ops", "people", "comm"]
KNOWN_NOTIFY_SERVE = False   # 4.2.13에서 고침 (NKINDS → nkinds())

# ---------- 기대값 표 (코드와 따로 적음) ----------
# 관리 화면 주소 → 켜지는 조건. 'base' = 바탕(늘 켬)
ADMIN_VIEWS = [("dashboard", "base"), ("members", "base"), ("member/u3", "base"), ("notify", "base"), ("settings", "base"), ("templates", "people"), ("audit", "base"), ("backup", "base"),
               ("schedule", "serve"), ("lineup", "serve"), ("respond", "serve"), ("ministry/1", "serve"), ("attendance", "ops"),
               ("conti", "worship"), ("songs", "worship"), ("history", "worship"), ("pipeline", "people"), ("forecast", "people"), ("sharing", "comm")]
MEMBER_VIEWS = [("home", "base"), ("worship", "worship"), ("pray", "comm"), ("respond", "serve"), ("lineup", "serve")]   # 하단 '섬김' 탭은 #serve가 아니라 respond · lineup으로 가요
NK_SERVE = ["open", "minopen", "poll", "lineup", "practice"]; NK_OPS = ["sat_vote", "sat_decide"]
NK_PEO = ["apply", "trainee", "birthday_soon", "birthday_today"]; NK_COM = ["notice", "prayer_new", "prayer_remind", "prayer_urgent"]
NK_WOR = ["conti_open", "conti_remind", "conti_up", "conti_edit", "applied_up", "backup_pick", "backup_edit", "proc"]
def flags(P, serve):
    on = {p: p in P for p in PRODS}
    return {"base": True, "worship": on["worship"], "ops": on["ops"], "people": on["people"], "comm": on["comm"], "serve": on["ops"] and serve}
def nk_expected(f):
    s = set(NK_SERVE) if f["serve"] else set()
    s |= set(NK_OPS) if f["ops"] else set()
    s |= set(NK_PEO) if f["people"] else set()
    s |= set(NK_COM) if f["comm"] else set()
    s |= set(NK_WOR) if f["worship"] else set()
    if f["serve"] or f["comm"]: s.add("remind")
    return [k for k in ALL24 if k in s]
def areas_expected(f):
    a = {"home": ["dashboard"]}
    serve_items = (["schedule", "lineup"] if f["serve"] else []) + (["attendance"] if f["ops"] else [])
    if serve_items: a["serve"] = serve_items
    if f["worship"]: a["worship"] = ["conti", "songs", "history"]
    a["people"] = ["members"] + (["pipeline", "forecast"] if f["people"] else [])
    a["comm"] = ["notify"] + (["sharing"] if f["comm"] else [])
    return a
def cats_expected(f):
    return ["team", "member"] + (["worship"] if f["worship"] else []) + (["ops"] if f["ops"] else []) + (["people"] if f["people"] else []) + (["comm"] if f["comm"] else []) + ["notify"] + (["templates"] if f["people"] else []) + ["data"]   # 4.2.13 소통 분류 · 4.3.5.3 안내 문구 · 서약서 = 사람
def tabs_expected(f):
    return ["home"] + (["worship"] if f["worship"] else []) + (["serve"] if f["serve"] else []) + (["pray"] if f["comm"] else [])

def fixture(feat):
    t = fixture0(); t["team_settings"][0].update({"worship_dow": 0, "worship_name": "주일"})
    t["video_sync"] = [{"id": 1, "playlist": "PLxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "pending": False, "full_done": True}]
    if feat is not None: t["team_settings"][0]["features"] = feat
    return t
def combos():
    out = []
    for r in range(1, 5):
        for P in itertools.combinations(PRODS, r):
            for serve in (True, False): out.append((list(P), serve))
    return out
def label(P, serve): return "+".join(P) + (" · 섬김 켬" if serve else " · 섬김 끔")

async def admin_obs(b, port, P, serve, e, bad):
    f = flags(P, serve); lab = label(P, serve); obs = {}
    F = fixture({} if serve else {"ops.serve": False})
    ctx, pg = await open_with(b, port, "admin.html#dashboard", 1280, fix_js(F), e, P)
    # 영역 · 메뉴
    areas = await menus(pg); got = {}
    for a in areas:
        await pg.click(f"#adRailAreas [data-area={a}]"); await pg.wait_for_timeout(250)
        got[a] = await pg.evaluate("[...document.querySelectorAll('#adItems [data-nav]')].map((x) => x.dataset.nav)")
        if a == "serve": obs["serveLabel"] = await txt(pg, "#adAreaTitle")
    obs["areas"] = got
    want = areas_expected(f)
    if got != want: bad.append(f"[{lab}] 메뉴 {got} ≠ {want}")
    if "serveLabel" in obs and obs["serveLabel"] != ("섬김" if f["serve"] else "모임"): bad.append(f"[{lab}] 영역 이름 {obs['serveLabel']!r}")
    # 대시보드
    await pg.evaluate("location.hash = '#dashboard'"); await pg.wait_for_timeout(1200)
    d = await txt(pg, "#content"); obs["dashLen"] = len(d)
    if "이번 주 할 일" not in d: bad.append(f"[{lab}] 대시보드가 안 열림")
    if ("다가오는 생일" in d) != f["people"]: bad.append(f"[{lab}] 대시보드 생일 칸 {'있음' if '다가오는 생일' in d else '없음'} (사람 {f['people']})")
    if not f["serve"] and ("섬김 응답" in d or "배치표" in d): bad.append(f"[{lab}] 섬김 끔인데 대시보드에 섬김 응답 · 배치표")
    # 주소
    shown = {}
    for v, need in ADMIN_VIEWS:
        await pg.evaluate(f"location.hash = '#{v}'"); await pg.wait_for_timeout(450)
        c = await txt(pg, "#content"); dash = "이번 주 할 일" in c
        shown[v] = not dash
        if v == "dashboard": shown[v] = dash
        elif f[need] == dash: bad.append(f"[{lab}] #{v} {'열려야 하는데 대시보드' if f[need] else '막혀야 하는데 열림'}")
    obs["views"] = shown
    # 설정 분류
    await pg.evaluate("location.hash = '#settings'"); await pg.wait_for_timeout(900)
    cats = await pg.evaluate("[...document.querySelectorAll('[data-setcat]')].map((x) => x.dataset.setcat)"); obs["cats"] = cats
    if cats != cats_expected(f): bad.append(f"[{lab}] 설정 분류 {cats} ≠ {cats_expected(f)}")
    cards = {}
    for c in ["team", "member", "worship", "ops", "people", "comm", "notify", "data"]:
        await pg.evaluate(f"location.hash = '#settings/{c}'"); await pg.wait_for_timeout(600)
        n = await pg.evaluate("document.querySelectorAll('#content .card, #content .panel').length"); inlist = bool(await pg.query_selector("[data-setcat]"))
        cards[c] = "list" if inlist else n
        if c in cats and (inlist or not n): bad.append(f"[{lab}] 설정 › {c} 화면이 안 열림")
        if c not in cats and not inlist: bad.append(f"[{lab}] 숨겨진 설정 › {c}가 열림")
        if c == "ops" and c in cats:
            rec = bool(await pg.query_selector("#recCard"))
            if rec != f["serve"]: bad.append(f"[{lab}] 설정 › 팀 운영 배치 추천 기준 {rec} (섬김 {f['serve']})")
    obs["settingCards"] = cards
    await ctx.close()
    # 알림 설정 종류
    ctx, pg = await open_with(b, port, "admin.html#notify", 1280, fix_js(F), e, P)
    await pg.click("button:has-text('알림 설정')"); await pg.wait_for_timeout(700)
    ks = await nkinds(pg); obs["notify"] = ks
    diff = sorted(set(ks) ^ set(nk_expected(f)))
    # 알려진 문제(4.2.8~): NKINDS가 admin.js 맨 위에서 한 번 계산돼서 features(섬김 끔)를 아직 못 읽어요 — 팀 운영을 켜고 섬김만 끈 칸에서 알림 설정 목록이 줄지 않음.
    # 고치면 아래가 '고쳐졌어요'로 실패해요 → KNOWN_NOTIFY_SERVE를 False로
    known = KNOWN_NOTIFY_SERVE and f["ops"] and not f["serve"]
    if known:
        want_wrong = [k for k in nk_expected(dict(f, serve=True))]
        if ks == want_wrong: obs["notifyKnown"] = True
        else: bad.append(f"[{lab}] 알림 종류가 달라졌어요 {diff} — 알려진 문제가 고쳐졌다면 KNOWN_NOTIFY_SERVE=False")
    elif ks != nk_expected(f): bad.append(f"[{lab}] 알림 종류 {len(ks)}개 차이 {diff}")
    await ctx.close()
    return obs

async def member_obs(b, port, P, serve, e, bad):
    f = flags(P, serve); lab = label(P, serve); obs = {}
    F = fixture({} if serve else {"ops.serve": False})
    ctx, pg = await open_with(b, port, "me.html#home", 390, fix_js(F), e, P)
    tabs = await pg.evaluate("[...document.querySelectorAll('#tabbar [data-tab]')].map((x) => x.dataset.tab)"); obs["tabs"] = tabs
    if tabs != tabs_expected(f): bad.append(f"[{lab}] 팀원 탭 {tabs} ≠ {tabs_expected(f)}")
    home = await txt(pg, "#view-home"); obs["homeLen"] = len(home)
    if len(home) < 20: bad.append(f"[{lab}] 팀원 홈이 비어 있음")
    shown = {}
    for v, need in MEMBER_VIEWS:
        await pg.evaluate(f"location.hash = '#{v}'"); await pg.wait_for_timeout(500)
        vis = await pg.evaluate(f"(() => {{ const x = document.querySelector('#view-{v}'); return !!x && !x.classList.contains('hidden'); }})()")
        homeVis = await pg.evaluate("!document.querySelector('#view-home').classList.contains('hidden')")
        shown[v] = vis
        if v == "home": continue
        if f[need] and not vis: bad.append(f"[{lab}] me #{v} 열려야 하는데 안 열림")
        if not f[need] and (vis or not homeVis): bad.append(f"[{lab}] me #{v} 막혀야 하는데 {'열림' if vis else '홈이 아님'}")
    obs["views"] = shown
    await ctx.close()
    return obs

async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8963); serve(NEW, 8964)
    conc = int(os.environ.get("CONC", "6")); sem = asyncio.Semaphore(conc)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print("1) 우리 팀 설정(전부 켬 · features 없음) — 이전 코드와 같은지")
        # 의도한 차이: 설정 분류 목록 글이 바뀌어요 → 픽셀 비교에서 빼고, 목록이 '이전 + 바뀐 줄'인지 따로 봐요 (INTENDED=0이면 그대로 비교)
        #  버전마다 고치기 — SET_ROWS_NEW: 새로 생긴 줄 [키, 글, 앞에 올 키] · SET_ROWS_CHANGED: 글이 바뀐 줄 {키: 새 글}
        #  4.2.13: 소통 줄 생김 · 4.2.14: 사람 줄에 스위치 2개 · 4.2.15: 팀 운영 줄에 사역 · 4.2.16: 찬양 줄에 스위치 4개
        SET_ROWS_NEW = []
        SET_ROWS_CHANGED = {"worship": "찬양 백업찬양 · 악보집 코드 · 백업찬양 주제 · 적용찬양 · 예배 순서 · 콘티 기본값 · 예배 영상 연결 · 예배 영상 재생목록", "data": "데이터 설치 점검 · 백업 · 변경 기록 · 설정 파일 · 테스트 데이터 · 초기화 백업 기록 없음"}   # 4.2.16 · 4.3.4.2 백업찬양 주제 · 4.5.1.3 설정 파일 · 4.5.3.1 설치 점검
        #  PAGE_TEXT_CHANGES: 글자 몇 개만 바뀌는 화면 {(주소, 폭): [(이전 글, 새 글)]} — 픽셀 비교에서 빼고, 이전 글을 바꿔 넣은 것과 새 글이 줄마다 같은지 봐요
        #  4.2.15: 대시보드 토요 연습 카드가 기본 시간을 보여요('시간 미정' → '11:00'). login.html은 로그인된 상태라 대시보드로 넘어가요
        PAGE_TEXT_CHANGES = {}   # 4.2.16 없음 (4.2.15: 대시보드 · login '시간 미정' → '11:00')
        PG = G6["PAGES"]; intended = os.environ.get("INTENDED", "1") == "1" and ("admin.html#settings", 1280) in PG
        if intended:
            PG.remove(("admin.html#settings", 1280))
            for k in PAGE_TEXT_CHANGES: PG.remove(k) if k in PG else None
        await compare(b, "전부 켬 · features 없음", fixture(None), fixture(None))
        if intended:
            for (path, w), subs in PAGE_TEXT_CHANGES.items():
                PG.append((path, w)); tx = {}
                for port, k in ((8963, "old"), (8964, "new")):
                    ctx, pg = await open_with(b, port, path, w, fix_js(fixture(None)), [], PRODS)
                    await pg.wait_for_timeout(1500); tx[k] = await txt(pg, "body"); await ctx.close()
                o = tx["old"]
                for x, y in subs: o = o.replace(x, y)
                check(o == tx["new"] and o != tx["old"], f"{path} @{w}: 글자는 의도한 것만 바뀜 {subs}" + ("" if o == tx["new"] else f" — 다른 차이 {[l for l in tx['new'].splitlines() if l not in o.splitlines()][:3]}"))
        if intended:
            PG.append(("admin.html#settings", 1280)); got = {}
            for port, k in ((8963, "old"), (8964, "new")):
                ctx, pg = await open_with(b, port, "admin.html#settings", 1280, fix_js(fixture(None)), [], PRODS)
                await pg.wait_for_timeout(900)
                got[k] = await pg.evaluate("[...document.querySelectorAll('[data-setcat]')].map((x) => [x.dataset.setcat, x.innerText.replace(/\\s+/g, ' ').trim()])")
                await ctx.close()
            want = [[k, SET_ROWS_CHANGED.get(k, t)] for k, t in got["old"]]
            for k, t, before in SET_ROWS_NEW: want.insert([x[0] for x in want].index(before), [k, t])
            check(got["new"] == want, f"설정 분류 목록 = 이전 + 의도한 줄만 바뀜 {list(SET_ROWS_CHANGED) + [x[0] for x in SET_ROWS_NEW]}" + ("" if got["new"] == want else f": {got['new']} ≠ {want}"))
        print(f"2) 조합 {len(combos())}칸 (제품 15조합 × 섬김 켬/끔)")
        res = {}; errs = {}
        async def one(P, serve):
            async with sem:
                e = []; bad = []; lab = label(P, serve)
                try:
                    a = await admin_obs(b, 8964, P, serve, e, bad); m = await member_obs(b, 8964, P, serve, e, bad)
                except Exception as ex:
                    bad.append(f"[{lab}] 시험 중 멈춤: {str(ex)[:160]}"); a = m = {}
                if e: bad.append(f"[{lab}] 페이지 오류 {e[:2]}")
                res[lab] = {"admin": a, "member": m}; errs[lab] = bad
        await asyncio.gather(*[one(P, s) for P, s in combos()])
        for P, s in combos():
            lab = label(P, s); bad = errs[lab]
            check(not bad, f"{lab}: " + ("메뉴 · 주소 · 설정 · 알림 · 팀원 탭 맞음" if not bad else " | ".join(bad)[:700]))
        json.dump(res, open(os.path.join(OUT, "matrix.json"), "w"), ensure_ascii=False, indent=1, sort_keys=True)
        base = os.environ.get("BASE")
        if base and os.path.exists(base):
            old = json.load(open(base)); diff = [k for k in res if old.get(k) != res[k]]
            print(f"\n이전 matrix.json과 달라진 칸 {len(diff)}개" + ("" if not diff else ": " + ", ".join(diff)))
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}  (matrix.json → {OUT})"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
