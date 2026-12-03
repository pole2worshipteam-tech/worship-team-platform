# 4.2.15 시험 — 팀 운영 안 '사역' 스위치(ops.ministry) + 대시보드 토요 연습 시간 버그 (가짜 supabase)
#   python3 dev/tests/v42/run16.py <새 코드> <이전 코드> [출력 폴더]
#   run12 틀(run6 → run2 → run1)을 불러 써요. 제품은 전부 켬. 가짜 DB는 연결된 표 · 날짜 거르기를 흉내 내지 않아서
#   '꺼지면 사역 표를 아예 읽지 않는지(CALLS)'와 '입구가 사라지는지'로 봐요.
#   1) 칸: 전부 켬 · 사역만 끔 · 섬김 끔(사역도 꺼진 것으로) · 모든 스위치 끔
#      관리: 설정 › 팀 운영 사역 카드 · #ministry/7 · 섬김 일정 '+ 사역 추가' · 메뉴 아래 글 · 알림 설정 종류 · 사역 표 읽기(섬김 일정 · 응답 · 배치표 · 대시보드)
#      팀원: 홈 · 섬김 응답에서 사역 표 읽기
#   2) 콘티 목록(관리 #conti, v40 틀): 사역 콘티 '수련회'가 켜면 보이고 끄면 빠짐
#   3) 대시보드 토요 연습 카드: 그날 바꾼 시간이 없으면 기본 시간 · 바꾼 시간이 있으면 그 시간 · 둘 다 없으면 '시간 미정' (이전 코드는 기본 시간이어도 '시간 미정')
#   4) 끄기 · 켜기 확인 창 · 저장 · 칩 크기
import asyncio, os, sys, json, datetime
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4215"
src = open(os.path.join(NEW, "dev/tests/v42/run12.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v4212base"}; exec(src, G)
check, fix_js, serve, async_playwright, CHROME, open_with, txt, fixture, nkinds, GG, PRODS = (G[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "open_with", "txt", "fixture", "nkinds", "GG", "PRODS"])
s40 = open(os.path.join(NEW, "dev/tests/v40/run.py"), encoding="utf-8").read(); s40 = s40[:s40.index("def share_payload")]
G40 = {"__name__": "v40base"}; exec(s40, G40)

TODAY = datetime.date.today()
SAT = TODAY + datetime.timedelta(days=(5 - TODAY.weekday()) % 7)   # 이번 토요일(오늘이 토요일이면 오늘) — admin.js upcomingSaturday
FUT = (TODAY + datetime.timedelta(days=10)).isoformat()
ALL_OFF = {"ops.serve": False, "ops.ministry": False, "comm.pray": False, "comm.pledge": False, "people.gift": False, "people.nurture": False}
CASES = [("전부 켬", {}), ("사역 끔", {"ops.ministry": False}), ("섬김 끔", {"ops.serve": False}), ("모든 스위치 끔", ALL_OFF)]

def fx(feat):
    t = fixture(feat)
    msvc = {"id": "ms1", "service_date": FUT, "label": None, "start_time": "19:00:00", "end_time": "21:00:00", "status": "draft", "sort_order": 1, "ministry_id": 7, "assignments": [],
            "ministries": {"id": 7, "name": "겨울 수련회", "ministry_practices": [], "poll_open": False, "poll_deadline": None}}
    t.setdefault("services", []).append(msvc)
    t["ministries"] = [{"id": 7, "name": "겨울 수련회", "response_mode": "separate", "response_open": True, "response_deadline": None, "practice_mode": "poll", "poll_open": False,
                        "poll_deadline": None, "target_mode": "all", "services": [dict(msvc)], "ministry_practices": [], "ministry_targets": [], "ministry_poll": []}]
    return t

def mcalls(js): return f"window.CALLS.filter((c) => c.kind === 'table' && c.table === 'ministries').length"

async def case(b, name, feat, bad):
    serve_on = feat.get("ops.serve", True); mini = serve_on and feat.get("ops.ministry", True)
    F = fx(feat); e = []
    ctx, pg = await open_with(b, 8964, "admin.html#settings/ops", 1280, fix_js(F), e, PRODS)
    card = bool(await pg.query_selector("#minCard"))
    if card != serve_on: bad.append(f"[{name}] 설정 › 팀 운영 사역 카드 {card} (섬김 {serve_on})")
    if card:
        on = await pg.evaluate("document.querySelector('[data-feat=\"ops.ministry\"] [data-v=on]').getAttribute('aria-pressed') === 'true'")
        if on != mini: bad.append(f"[{name}] 사역 칩 상태 {on}")
    # 메뉴 아래 글
    if serve_on:
        await pg.click("#adRailAreas [data-area=serve]"); await pg.wait_for_timeout(250)
        sub = await pg.evaluate("document.querySelector('#adItems a[data-nav=schedule] small')?.textContent || ''")
        if ("사역" in sub) != mini: bad.append(f"[{name}] 섬김 일정 메뉴 글 {sub!r}")
    # 섬김 일정 · 사역 화면
    await pg.evaluate("window.CALLS.length = 0; location.hash = '#schedule'"); await pg.wait_for_timeout(1100)
    if serve_on:
        add = bool(await pg.query_selector("#scAdd"))
        if add != mini: bad.append(f"[{name}] 섬김 일정 '+ 사역 추가' {add}")
        c = await txt(pg, "#content")
        if ("겨울 수련회" in c) != mini: bad.append(f"[{name}] 섬김 일정 사역 줄 {'있음' if '겨울 수련회' in c else '없음'}")
    n = await pg.evaluate(mcalls(""))
    if not mini and n: bad.append(f"[{name}] 섬김 일정이 사역 표를 {n}번 읽음")
    for v in ["respond", "lineup", "dashboard"]:
        await pg.evaluate(f"window.CALLS.length = 0; location.hash = '#{v}'"); await pg.wait_for_timeout(1000)
        n = await pg.evaluate(mcalls(""))
        if not mini and n: bad.append(f"[{name}] #{v}가 사역 표를 {n}번 읽음")
    await pg.evaluate("location.hash = '#ministry/7'"); await pg.wait_for_timeout(900)
    dash = "이번 주 할 일" in await txt(pg, "#content")
    if dash == mini: bad.append(f"[{name}] #ministry/7 {'막혀야 하는데 열림' if not dash else '열려야 하는데 대시보드'}")
    await ctx.close()
    # 알림 설정
    ctx, pg = await open_with(b, 8964, "admin.html#notify", 1280, fix_js(F), e, PRODS)
    await pg.click("button:has-text('알림 설정')"); await pg.wait_for_timeout(600)
    ks = await nkinds(pg)
    for k in ["minopen", "poll", "practice"]:
        if (k in ks) != mini: bad.append(f"[{name}] 알림 설정 {k} {'있음' if k in ks else '없음'}")
    for k in ["open", "lineup"]:
        if (k in ks) != serve_on: bad.append(f"[{name}] 알림 설정 {k} {'있음' if k in ks else '없음'} (섬김 {serve_on})")
    await ctx.close()
    # 팀원 홈 · 섬김 응답
    ctx, pg = await open_with(b, 8964, "me.html#home", 390, fix_js(F), e, PRODS)
    n1 = await pg.evaluate(mcalls(""))
    await pg.evaluate("window.CALLS.length = 0; location.hash = '#respond'"); await pg.wait_for_timeout(900)
    n2 = await pg.evaluate(mcalls(""))
    if not mini and (n1 or n2): bad.append(f"[{name}] 팀원 화면이 사역 표를 읽음 (홈 {n1} · 응답 {n2})")
    if mini and not n1: bad.append(f"[{name}] 팀원 홈이 사역 표를 안 읽음(시험 확인)")
    await ctx.close()
    if e: bad.append(f"[{name}] 페이지 오류 {e[:2]}")

async def conti(b):
    for name, feat, want in [("켬", {}, True), ("사역 끔", {"ops.ministry": False}, False)]:
        t, rpc, S = G40["fixture"](True); t["team_settings"][0]["features"] = feat; e = []
        ctx, pg = await open_with(b, 8964, "admin.html#conti", 1280, G40["fix_js"](t, rpc, S), e, PRODS)
        await pg.wait_for_timeout(1500)
        sids = await pg.evaluate("[...new Set([...document.querySelectorAll('[data-sid]')].map((x) => x.dataset.sid))]")
        check(("s2" in sids) == want and "s1" in sids and not e, f"관리 콘티 목록 · 사역 {name}: 사역 예배 s2 {'보임' if 's2' in sids else '빠짐'} · 주일 s1 {'보임' if 's1' in sids else '빠짐'} {sids}{' · 오류 ' + str(e[:1]) if e else ''}")
        await ctx.close()

async def practice_card(b, port, label):
    out = {}
    for k, st, row in [("기본 시간", "11:00:00", None), ("바꾼 시간", "11:00:00", "13:30:00"), ("둘 다 없음", None, None)]:
        F = fx({}); F["team_settings"][0].update({"sat_practice_start": st, "sat_practice_end": "14:00:00" if st else None})
        F["team_meetings"] = [m for m in F["team_meetings"] if m["meeting_date"] != SAT.isoformat()] + [{**F["team_meetings"][-1], "id": 999, "meeting_date": SAT.isoformat(), "practice_start": row, "practice_end": "16:00:00" if row else None, "practice_cancelled": False, "attendance": []}]
        e = []
        ctx, pg = await open_with(b, port, "admin.html#dashboard", 1280, fix_js(F), e, PRODS)
        await pg.wait_for_timeout(900)
        out[k] = await pg.evaluate("[...document.querySelectorAll('#content *')].filter((x) => x.children.length === 0 && /^(\\d\\d:\\d\\d|시간 미정)$/.test(x.textContent.trim())).map((x) => x.textContent.trim())")
        await ctx.close()
    return out

async def flow(b):
    F = fx({}); e = []
    ctx, pg = await open_with(b, 8964, "admin.html#settings/ops", 1280, fix_js(F), e, PRODS)
    await pg.evaluate("window.__up = []; const f = sb.from.bind(sb); sb.from = (t) => { const q = f(t); const u = q.update; if (u) q.update = (p) => { window.__up.push([t, p]); return u.call(q, p); }; return q; }")
    await pg.click("[data-feat='ops.ministry'] [data-v=off]"); await pg.wait_for_timeout(700)
    body = await txt(pg, "body")
    check("사역을 끌까요?" in body and "다가오는 사역 1개(겨울 수련회)" in body and "사역 응답 열림" in body and "월말 응답 · 배치표는 그대로" in body, "사역 끄기 확인 창: 다가오는 사역 1개 · 알림 · 주일은 그대로")
    await (await pg.query_selector("#mOk")).click(); await pg.wait_for_timeout(900)
    up = await pg.evaluate("window.__up")
    check(any(t == "team_settings" and p.get("features", {}).get("ops.ministry") is False and p["features"].get("ops.serve") is not False for t, p in up), f"저장: features['ops.ministry'] = false (섬김 그대로) {up}")
    await ctx.close()
    F2 = fx({"ops.ministry": False})
    ctx, pg = await open_with(b, 8964, "admin.html#settings/ops", 1280, fix_js(F2), e, PRODS)
    await pg.click("[data-feat='ops.ministry'] [data-v=on]"); await pg.wait_for_timeout(700)
    check("사역을 다시 쓸까요?" in await txt(pg, "body"), "사역 켜기 확인 창")
    await ctx.close()
    for w in (390, 1280):
        ctx, pg = await open_with(b, 8964, "admin.html#settings/ops", w, fix_js(F2), e, PRODS)
        r = await pg.evaluate("[...document.querySelectorAll('[data-feat] button')].map((x) => { const c = getComputedStyle(x); return [x.dataset.v, Math.round(x.getBoundingClientRect().height), c.fontSize, c.fontWeight, x.getAttribute('aria-pressed')]; })")
        check(len(r) == 2 and all(h == 36 and fs == "12px" and fw == ("600" if pr == "true" else "500") for _, h, fs, fw, pr in r), f"설정 › 팀 운영 사역 칩 크기 @{w}: {r}")
        await ctx.close()
    check(not e, f"흐름 페이지 오류 없음 {e[:2]}")

async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8963); serve(NEW, 8964)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print("1) 사역 스위치 칸 (제품 전부 켬)")
        for name, feat in CASES:
            bad = []
            try: await case(b, name, feat, bad)
            except Exception as ex: bad.append(f"[{name}] 시험 중 멈춤: {str(ex)[:200]}")
            check(not bad, f"{name}: " + ("설정 · 섬김 일정 · 사역 화면 · 메뉴 · 알림 · 사역 표 읽기(관리 · 팀원) 맞음" if not bad else " | ".join(bad)[:900]))
        print("2) 콘티 목록")
        await conti(b)
        print(f"3) 대시보드 토요 연습 카드 ({SAT})")
        new = await practice_card(b, 8964, "새"); old = await practice_card(b, 8963, "이전")
        check(new["기본 시간"] == ["11:00"], f"기본 시간만 있으면 11:00: {new['기본 시간']} (이전 코드 {old['기본 시간']})")
        check(new["바꾼 시간"] == ["13:30"], f"그날 바꾼 시간이 있으면 13:30: {new['바꾼 시간']} (이전 {old['바꾼 시간']})")
        check(new["둘 다 없음"] == ["시간 미정"], f"둘 다 없으면 '시간 미정': {new['둘 다 없음']}")
        check(old["기본 시간"] == ["시간 미정"], f"이전 코드는 기본 시간이어도 '시간 미정'(버그 다시 보기): {old['기본 시간']}")
        print("4) 끄기 · 켜기 확인 창 · 저장 · 크기 규칙")
        await flow(b)
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
