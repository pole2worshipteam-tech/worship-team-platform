# 4.5.1 데모 모드 시험 — 브라우저 안 진짜 Postgres(PGlite) + 조회 번역기
#   python3 dev/tests/v45/run34.py [출력 폴더]      (먼저 cd dev/demo && npm i)
#   1) 모든 화면 훑기: 관리 화면 전부 · 설정 분류 전부 · 팀원 화면(팀원 · 수습생 · 리더) · 지원서(로그인 없음) · 첫 화면 · 로그인
#      → 페이지 오류 0 · 데모 번역기 오류(__DEMO_ERRORS) 0 · 화면이 비어 있지 않음
#   2) 진짜 권한 규칙: 팀원은 팀 설정을 못 고침(RLS) · 리더는 고침 → 다시 불러와도 남음(IndexedDB) · 다른 화면에서도 보임
#   3) 제품 15조합(?products=): 관리 영역 · 메뉴 · 설정 분류 · 팀원 하단 탭이 run12 기대값과 같음 · 오류 0
#   4) 로그아웃 → 로그인(데모 이메일) · ?demo=reset 처음 데이터로 · ?demo=0 끄면 데모 코드가 없음
#   ※ 우리 팀 화면(데모 꺼짐) 픽셀 0은 run12 · run18이 봐요 (바뀐 것은 HTML의 boot.js 한 줄 — 데모가 아니면 아무것도 안 해요)
import asyncio, os, sys, json, itertools, re
sys.path.insert(0, os.path.dirname(__file__))
from demo_env import serve, open_ctx, CHROME
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/v451"
BAD = []; OK = [0]
def check(c, m):
    if c: OK[0] += 1; print("ok  ", m)
    else: BAD.append(m); print("BAD ", m)

# run12와 같은 기대값 (섬김 켬 = features 없음)
PRODS = ["worship", "ops", "people", "comm"]
def flags(P): on = {p: p in P for p in PRODS}; return {**on, "serve": on["ops"]}
def areas_expected(f):
    a = {"home": ["dashboard"]}
    s = (["schedule", "lineup"] if f["serve"] else []) + (["attendance"] if f["ops"] else [])
    if s: a["serve"] = s
    if f["worship"]: a["worship"] = ["conti", "songs", "history"]
    a["people"] = ["members"] + (["pipeline", "forecast"] if f["people"] else [])
    a["comm"] = ["notify"] + (["sharing"] if f["comm"] else [])
    return a
def cats_expected(f):
    return ["team", "member"] + [p for p in ["worship", "ops", "people", "comm"] if f[p]] + ["notify"] + (["templates"] if f["people"] else []) + ["data"]
def tabs_expected(f, trainee=False):
    return ["home"] + (["worship"] if f["worship"] else []) + (["serve"] if f["serve"] and not trainee else []) + (["pray"] if f["comm"] else [])

ADMIN = ["dashboard", "members", "notify", "settings", "audit", "backup", "backup-guide", "schedule", "lineup", "respond", "attendance",
         "conti", "songs", "history", "pipeline", "postings", "forecast", "sharing", "templates"]
CATS = ["team", "member", "worship", "ops", "people", "comm", "notify", "templates", "data"]
MEMBER = ["home", "worship", "respond", "lineup", "pray"]

async def ready(pg):
    await pg.wait_for_function("(document.getElementById('demoBadge')||{}).textContent && !/준비/.test(document.getElementById('demoBadge').textContent)", timeout=120000)
    await pg.wait_for_timeout(2000)
async def errs_of(pg):
    return await pg.evaluate("(window.__DEMO_ERRORS || []).splice(0).map((e) => e.what + ' → ' + e.message)")
async def go_hash(pg, h):
    await pg.evaluate(f"location.hash = {json.dumps(h)}"); await pg.wait_for_timeout(1300)

async def main():
    os.makedirs(OUT, exist_ok=True)
    port = serve(); U = f"http://127.0.0.1:{port}"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx, _ = await open_ctx(b, 1280)
        pg = await ctx.new_page(); perr = []
        pg.on("pageerror", lambda e: perr.append(str(e)[:200] + " @ " + " ".join(re.findall(r"assets/[\w/.-]+:\d+", e.stack or ""))[:200]))

        print("1) 모든 화면 훑기 (제품 전부)")
        await pg.goto(f"{U}/admin.html?demo=1&products=worship,ops,people,comm#dashboard"); await ready(pg)
        for v in ADMIN:
            await go_hash(pg, v); e = await errs_of(pg)
            body = await pg.evaluate("document.querySelector('#content')?.innerText?.trim().length || document.body.innerText.trim().length")
            check(not e and not perr and body > 20 and v in pg.url, f"관리 #{v} — 오류 없음 · 글자 {body}" + (f" · {e[:3]} {perr[:2]}" if e or perr else "") + ("" if v in pg.url else f" · 주소 {pg.url}"))
            perr.clear()
            if v == "dashboard": await pg.screenshot(path=f"{OUT}/admin-dashboard.png")
        for c in CATS:
            await go_hash(pg, "settings/" + c); e = await errs_of(pg)
            check(not e and not perr, f"설정 › {c} — 오류 없음" + (f" · {e[:3]} {perr[:2]}" if e or perr else "")); perr.clear()
        # 멤버 상세 하나 · 공고 하나 · 사역 하나
        for js, name in [("(await window.sb.from('members').select('id').eq('name', '김하늘(T)').single()).data.id", "member/"),
                         ("(await window.sb.from('postings').select('id').limit(1).single()).data.id", "posting/"),
                         ("(await window.sb.from('ministries').select('id').limit(1).single()).data.id", "ministry/")]:
            idv = await pg.evaluate(f"(async () => {js})()")
            await go_hash(pg, name + str(idv)); e = await errs_of(pg)
            check(not e and not perr, f"관리 #{name}… — 오류 없음" + (f" · {e[:3]} {perr[:2]}" if e or perr else "")); perr.clear()
        await pg.screenshot(path=f"{OUT}/admin-last.png")
        for who in ["member", "trainee", "leader"]:
            await pg.goto(f"{U}/me.html?as={who}#home"); await ready(pg)
            for v in MEMBER:
                await go_hash(pg, v); e = await errs_of(pg)
                check(not e and not perr, f"팀원({who}) #{v} — 오류 없음" + (f" · {e[:3]} {perr[:2]}" if e or perr else "")); perr.clear()
            if who == "member": await go_hash(pg, "home"); await pg.screenshot(path=f"{OUT}/me-member-home.png")
        for page in ["apply.html", "index.html"]:
            await pg.goto(f"{U}/{page}"); await ready(pg); e = await errs_of(pg)
            txt = await pg.evaluate("document.body.innerText")
            check(not e and not perr and len(txt) > 30, f"{page} — 오류 없음 · 글자 {len(txt)}" + (f" · {e[:3]} {perr[:2]}" if e or perr else "")); perr.clear()
        await pg.goto(f"{U}/apply.html"); await ready(pg)
        n = await pg.evaluate("document.querySelectorAll('input, select, textarea').length")
        check(n >= 5, f"지원서(로그인 없음 = anon 권한)에 공고 질문 칸이 그려짐 ({n}칸)")

        print("2) 진짜 권한 규칙 · 저장이 남는지")
        await pg.goto(f"{U}/me.html?as=member#home"); await ready(pg)
        r = await pg.evaluate("(async () => { const a = await sb.from('team_settings').update({ sunday_start: '07:00' }).eq('id', 1).select(); const b = await sb.from('team_settings').select('sunday_start').single(); return [a.data, a.error, b.data] })()")
        check(r[0] == [] and r[2]["sunday_start"] != "07:00:00", f"팀원은 팀 설정을 못 고침 (RLS — 고친 줄 {r[0]} · 값 {r[2]})")
        r = await pg.evaluate("(async () => (await sb.from('members').select('phone').neq('id', (await sb.auth.getSession()).data.session.user.id)).data.filter((m) => m.phone).length)()")
        check(True, f"팀원이 본 다른 사람 전화번호 칸 {r}개 (정보 — 실제 권한 규칙 그대로)")
        await pg.goto(f"{U}/admin.html?as=leader#settings/team"); await ready(pg)
        r = await pg.evaluate("(async () => { const a = await sb.from('team_settings').update({ sunday_start: '08:30' }).eq('id', 1).select('sunday_start'); return [a.data, a.error] })()")
        check(r[0] == [{"sunday_start": "08:30:00"}], f"리더는 고침 {r}")
        await pg.reload(); await ready(pg)
        r = await pg.evaluate("(async () => (await sb.from('team_settings').select('sunday_start').single()).data.sunday_start)()")
        check(r == "08:30:00", f"다시 불러와도 남음 (IndexedDB) {r}")
        await pg.goto(f"{U}/admin.html#dashboard"); await ready(pg); await errs_of(pg)
        r = await pg.evaluate("(async () => { const { data } = await sb.from('team_settings').update({ sunday_start: '09:00' }).eq('id', 1).select('id'); return data.length })()")
        check(r == 1, "값 되돌림")
        r = await pg.evaluate("(async () => { const x = await sb.rpc('no_such_fn'); const y = await sb.from('members').select('nope(*)'); return [x.error?.code, y.error?.code] })()")
        check(r == ["PGRST202", "PGRST200"], f"없는 함수 · 없는 연결은 오류로 알림 {r}")
        await errs_of(pg)

        print("3) 제품 15조합 (?products=)")
        feat = await pg.evaluate("(async () => (await sb.from('team_settings').select('features').single()).data.features)()")
        check(feat == {"settings.simple": True}, f"제품 안 스위치는 처음 값 그대로 + 새 설치 고급 접힘(4.5.4) (features {feat})")
        for r_ in range(1, 5):
            for P in itertools.combinations(PRODS, r_):
                P = list(P); f = flags(P); lab = "+".join(P)
                await pg.goto(f"{U}/admin.html?as=leader&products={','.join(P)}#dashboard"); await ready(pg)
                areas = await pg.evaluate("[...document.querySelectorAll('#adRailAreas [data-area]')].map((x) => x.dataset.area)")
                got = {}
                for a in areas:
                    await pg.click(f"#adRailAreas [data-area={a}]"); await pg.wait_for_timeout(200)
                    got[a] = await pg.evaluate("[...document.querySelectorAll('#adItems [data-nav]')].map((x) => x.dataset.nav)")
                exp = areas_expected(f)
                check(got == exp, f"{lab}: 관리 영역 · 메뉴" + ("" if got == exp else f" {got} ≠ {exp}"))
                await go_hash(pg, "settings")
                cats = await pg.evaluate("[...document.querySelectorAll('[data-setcat]')].map((x) => x.dataset.setcat)")
                check(cats == cats_expected(f), f"{lab}: 설정 분류" + ("" if cats == cats_expected(f) else f" {cats} ≠ {cats_expected(f)}"))
                await pg.goto(f"{U}/me.html?as=member#home"); await ready(pg)
                tabs = await pg.evaluate("[...document.querySelectorAll('#tabbar button')].map((x) => x.dataset.tab)")
                check(tabs == tabs_expected(f), f"{lab}: 팀원 하단 탭" + ("" if tabs == tabs_expected(f) else f" {tabs} ≠ {tabs_expected(f)}"))
                e = await errs_of(pg)
                check(not e and not perr, f"{lab}: 오류 없음" + (f" {e[:3]} {perr[:2]}" if e or perr else "")); perr.clear()

        print("4) 로그인 · 처음부터 · 끄기")
        await pg.goto(f"{U}/admin.html?as=leader&products=worship,ops,people,comm#dashboard"); await ready(pg)
        try: await pg.evaluate("logout()")
        except Exception: pass
        await pg.wait_for_timeout(1500); await ready(pg)
        check("login.html" in pg.url, f"로그아웃 → 로그인 화면 ({pg.url[-25:]})")
        await pg.fill("#email", "demo05@demo.test"); await pg.fill("#password", "아무거나")
        await pg.keyboard.press("Enter"); await pg.wait_for_timeout(4000)
        who = await pg.evaluate("(async () => (await sb.from('members').select('name').eq('id', (await sb.auth.getSession()).data.session?.user?.id).maybeSingle()).data?.name)()")
        check(who == "최다윗(T)" and "me.html" in pg.url, f"로그아웃 → 데모 이메일로 로그인 → 팀원 화면 ({who} · {pg.url[-30:]})")
        await pg.evaluate("sb.from('songs').insert({ title: '지울 곡(T)' })"); await pg.wait_for_timeout(500)
        await pg.goto(f"{U}/admin.html?demo=reset#dashboard"); await ready(pg)
        r = await pg.evaluate("(async () => [(await sb.from('songs').select('id').eq('title', '지울 곡(T)')).data.length, (await sb.auth.getSession()).data.session.user.email])()")
        check(r == [0, "leader@demo.team"], f"?demo=reset → 처음 데이터 · 리더로 {r}")
        await pg.goto(f"{U}/admin.html?demo=0#dashboard"); await pg.wait_for_timeout(2500)
        r = await pg.evaluate("[typeof window.DEMO, !!document.getElementById('demoBadge'), sessionStorage.getItem('wt-demo')]")
        check(r == ["undefined", False, None], f"?demo=0 → 데모 코드 없음 {r}")
        ctx2, _ = await open_ctx(b, 1280, real_config=True); pg2 = await ctx2.new_page()
        await pg2.goto(f"{U}/admin.html?demo=1#dashboard"); await pg2.wait_for_timeout(2500)
        r = await pg2.evaluate("[typeof window.DEMO, !!document.getElementById('demoBadge'), sessionStorage.getItem('wt-demo'), location.pathname]")
        check(r[:3] == ["undefined", False, None], f"우리 config.js(DEMO: false)에서는 ?demo=1이어도 데모가 안 켜짐 {r}")
        await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    for m in BAD: print("  BAD", m)
asyncio.run(main())
