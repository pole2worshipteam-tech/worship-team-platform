# 4.5.3 설치 따라가기 시험 — builder/install.html (+ 빌더 '설치 시작' · config.example.js가 /api/config를 부르는지)
#   python3 dev/tests/v45/run41.py [출력 폴더]
#   Supabase · Vercel 사이트는 playwright route로 흉내 내요(진짜 계정 없이)
#   1) 열기: 단계 11개 · 필수 8 · 빌더에서 고른 제품 · 이름 · 진행 0
#   2) 만든 값: VAPID 공개/비밀 키가 한 쌍(P-256) · CRON_SECRET · 백업 암호 · 다시 열어도 같음
#   3) Supabase 확인: 주소 모양 · service_role 키를 넣으면 막음 · 맞으면 완료
#   4) SQL 확인: 표 없음 → 안내 / 있으면 완료 · install.sql 복사(약 600KB)
#   5) 첫 관리자 SQL(따옴표 막기) · 회원가입 막힘 확인
#   6) Vercel: 환경 변수 6개 · APP_CONFIG = 빌더 값 · 모두 복사 · 사이트 점검(/api/health) 잘된 것 / 빠진 것
#   7) 예약 알림 SQL = 사이트 주소 + CRON_SECRET · 백업 바로가기
#   8) 새 사이트(공개판 config.js 그대로) + APP_CONFIG → /api/config가 값을 채움 · 로그인 화면 이름
#   9) 이 브라우저에서 삭제 → 값이 새로 · 진행 0
#   10) 크기 규칙(1280 · 390) · 오류 0
import asyncio, os, sys, json, re, base64, subprocess
sys.path.insert(0, os.path.dirname(__file__))
from demo_env import serve, CHROME, R
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/v453"
SITE = os.path.join(OUT, "site")
BAD = []; OK = [0]
def check(c, m):
    if c: OK[0] += 1; print("ok  ", m)
    else: BAD.append(m); print("BAD ", m)
SB = "https://abcdefghijklmnopqrst.supabase.co"
WEB = "https://my-team.vercel.app"
def jwt(role): return "eyJhbGciOiJIUzI1NiJ9." + base64.urlsafe_b64encode(json.dumps({"role": role}).encode()).decode().rstrip("=") + ".sig"
ANON = jwt("anon")
def b64d(s): return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

async def main():
    os.makedirs(OUT, exist_ok=True)
    subprocess.run(["bash", os.path.join(R, "dev/pages/build.sh"), SITE], check=True)
    port = serve(SITE); U = f"http://127.0.0.1:{port}"
    ST = {"signup": False, "sql": False, "health": "good"}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={"width": 1280, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
        async def sb(route):
            u = route.request.url; h = route.request.headers
            if h.get("apikey") != ANON: return await route.fulfill(status=401, json={"message": "Invalid API key"})
            if "/auth/v1/settings" in u: return await route.fulfill(json={"disable_signup": ST["signup"], "external": {"email": True}}, headers={"Access-Control-Allow-Origin": "*"})
            if "/rest/v1/pledge_versions" in u:
                if ST["sql"]: return await route.fulfill(json=[{"id": 1}], headers={"Access-Control-Allow-Origin": "*"})
                return await route.fulfill(status=404, json={"code": "PGRST205"}, headers={"Access-Control-Allow-Origin": "*"})
            await route.fulfill(status=404, body="")
        await ctx.route(re.compile(r"https://abcdefghijklmnopqrst\.supabase\.co/.*"), sb)
        # 사이트: /api/health는 흉내 · /api/config는 진짜 api/_site_config.js를 node로 돌린 값 · 나머지는 모은 사이트 파일(공개판처럼 config.js = 예시)
        cfgjs = {}
        async def web(route):
            path = route.request.url.split(WEB, 1)[1].split("?")[0].split("#")[0] or "/"
            if path == "/api/health":
                g = ST["health"] == "good"
                return await route.fulfill(json={"app": "worship-team-platform", "ok": g, "config": {"app_config": True, "app_config_error": None, "app_config_secret": False, "supabase_url": True, "anon_key": True},
                    "server": {"service_key": g, "vapid": True, "vapid_subject": True, "cron_secret": True}, "products": ["worship", "comm"], "optional": {}, "db": "ok" if g else "skip", "admin": True if g else None},
                    headers={"Access-Control-Allow-Origin": "*"})
            if path == "/api/config": return await route.fulfill(body=cfgjs["js"], content_type="text/javascript")
            f = os.path.join(SITE, path.lstrip("/") or "index.html")
            if path == "/assets/config.js": f = os.path.join(R, "assets/config.example.js")
            if not os.path.isfile(f): return await route.fulfill(status=404, body="")
            ct = "text/html" if f.endswith(".html") else "text/javascript" if f.endswith(".js") else "text/css" if f.endswith(".css") else "application/octet-stream"
            await route.fulfill(body=open(f, "rb").read(), content_type=ct)
        await ctx.route(re.compile(r"https://my-team\.vercel\.app/.*"), web)
        await ctx.route(re.compile(r"https?://(?!127\.0\.0\.1)(?!abcdefghijklmnopqrst\.supabase\.co)(?!my-team\.vercel\.app).*"), lambda r: r.fulfill(body="", status=200))
        pg = await ctx.new_page(); perr = []
        pg.on("pageerror", lambda e: perr.append(str(e)[:200]))
        clip = lambda: pg.evaluate("navigator.clipboard.readText()")
        await pg.goto(f"{U}/builder/")
        await pg.evaluate("localStorage.setItem('wt-builder', JSON.stringify({ applied: true, preset: 'custom', products: ['worship', 'comm'], teamName: '새벽교회 찬양팀', name: '새벽 찬양팀', short: '새벽', color: '#0E7490', view: 'admin', hash: {} }))")

        print("0) 빌더 '설치 시작'")
        await pg.goto(f"{U}/builder/"); await pg.wait_for_selector("#toInstall", timeout=120000)
        check(await pg.get_attribute("#toInstall", "href") == "install.html", "빌더 5번 '설치 시작 ›' → install.html")

        print("1) 열기")
        await pg.goto(f"{U}/builder/install.html"); await pg.wait_for_selector("#s-end")
        r = await pg.evaluate("[document.querySelectorAll('.in-step').length, document.getElementById('navCount').textContent, document.querySelector('#s-ready').innerText]")
        check(r[0] == 11 and r[1] == "필수 0 / 8" and "찬양 · 소통" in r[2] and "새벽교회 찬양팀" in r[2] and "#0E7490" in r[2], f"단계 11 · 필수 0/8 · 빌더 값 {r[:2]}")
        await pg.screenshot(path=f"{OUT}/install-1280.png", full_page=True)

        print("2) 만든 값")
        S = await pg.evaluate("window.__INSTALL.S")
        pub, priv = b64d(S["vapid"]["pub"]), b64d(S["vapid"]["priv"])
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives import serialization
        k = ec.derive_private_key(int.from_bytes(priv, "big"), ec.SECP256R1())
        raw = k.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
        check(len(pub) == 65 and pub[0] == 4 and len(priv) == 32 and raw == pub, "VAPID 공개 · 비밀 키가 한 쌍 (web-push 모양)")
        check(len(S["cron"]) >= 30 and len(S["pass"]) >= 30 and S["cron"] != S["pass"], "CRON_SECRET · 백업 암호 만듦")
        await pg.reload(); await pg.wait_for_selector("#s-end")
        S2 = await pg.evaluate("window.__INSTALL.S")
        check(S2["vapid"] == S["vapid"] and S2["cron"] == S["cron"], "다시 열어도 같은 값")

        print("3) Supabase 확인")
        await pg.fill("[data-k=url]", "abc"); await pg.click("[data-check=supabase]"); await pg.wait_for_timeout(500)
        t = await pg.inner_text("[data-res=supabase]"); check("모양이 아니에요" in t, f"주소 모양 {t}")
        await pg.fill("[data-k=url]", SB + "/"); await pg.fill("[data-k=anon]", jwt("service_role")); await pg.click("[data-check=supabase]"); await pg.wait_for_timeout(500)
        t = await pg.inner_text("[data-res=supabase]"); check("service_role(비밀) 키" in t, f"service_role 키 막음 {t}")
        await pg.fill("[data-k=anon]", ANON); await pg.wait_for_timeout(700); await pg.click("[data-check=supabase]"); await pg.wait_for_timeout(600)
        r = await pg.evaluate("[document.querySelector('[data-res=supabase]').innerText, window.__INSTALL.S.done.supabase, document.getElementById('navCount').textContent]")
        check("연결됐어요" in r[0] and r[1] is True and r[2] == "필수 1 / 8", f"맞으면 완료 {r}")

        print("4) SQL")
        await pg.click("[data-check=sql]"); await pg.wait_for_timeout(500)
        t = await pg.inner_text("[data-res=sql]"); check("아직 표가 없어요" in t, f"표 없음 {t}")
        ST["sql"] = True; await pg.click("[data-check=sql]"); await pg.wait_for_timeout(500)
        t = await pg.inner_text("[data-res=sql]"); check("들어갔어요" in t and await pg.evaluate("window.__INSTALL.S.done.sql"), f"표 있음 → 완료 {t}")
        href = await pg.get_attribute("#s-sql a[href*='sql/new']", "href"); check(href == "https://supabase.com/dashboard/project/abcdefghijklmnopqrst/sql/new", f"SQL Editor 바로가기 {href}")
        await pg.click("#cpSql"); await pg.wait_for_timeout(800)
        c = await clip(); check(len(c) > 500000 and "CREATE TABLE public.members" in c, f"install.sql 복사 {len(c)}")

        print("5) 첫 관리자 · 회원가입")
        await pg.fill("[data-k=name]", "오'브라이언"); await pg.fill("[data-k=email]", "lead@example.com"); await pg.wait_for_timeout(800)
        sql = await pg.inner_text("#adminSql")
        check("'오''브라이언'" in sql and "lower('lead@example.com')" in sql and "is_owner" in sql and "on conflict (id)" in sql, "관리자 SQL · 따옴표 막기")
        await pg.click("[data-check=signup]"); await pg.wait_for_timeout(500)
        t = await pg.inner_text("[data-res=admin]"); check("아무나 가입" in t, f"가입 열림 {t}")
        ST["signup"] = True; await pg.click("[data-check=signup]"); await pg.wait_for_timeout(500)
        t = await pg.inner_text("[data-res=admin]"); check("막혀 있어요" in t, f"가입 막힘 {t}")

        print("6) Vercel")
        env = await pg.evaluate("window.__INSTALL.envRows()")
        names = [e[0] for e in env]
        ac = json.loads(env[0][1])
        check(names == ["APP_CONFIG", "SUPABASE_SERVICE_ROLE_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT", "CRON_SECRET"], f"환경 변수 6개 {names}")
        check(ac["SUPABASE_URL"] == SB and ac["SUPABASE_ANON_KEY"] == ANON and ac["PRODUCTS"] == ["worship", "comm"] and ac["BRAND"]["name"] == "새벽 찬양팀" and ac["TEAM_NAME"] == "새벽교회 찬양팀"
              and ac["CONTACT_EMAIL"] == "lead@example.com" and ac["DEMO"] is False and env[1][1] == "" and env[4][1] == "mailto:lead@example.com", f"APP_CONFIG = 빌더 · 설치 값 {ac}")
        await pg.click("#cpEnv"); await pg.wait_for_timeout(300); c = await clip()
        check(c.split("\n")[0].startswith("APP_CONFIG={") and "SUPABASE_SERVICE_ROLE_KEY=\n" in c and f"CRON_SECRET={S['cron']}" in c, "모두 복사(.env 모양)")
        await pg.click("#s-vercel [data-env='3'][data-part=v]"); await pg.wait_for_timeout(300)
        check(await clip() == S["vapid"]["priv"], "값 하나씩 복사")
        await pg.fill("[data-k=site]", "my-team.vercel.app/"); await pg.wait_for_timeout(700)
        ST["health"] = "bad"; await pg.click("#s-vercel [data-check=site]"); await pg.wait_for_timeout(700)
        t = await pg.inner_text("[data-res=vercel]")
        check("SUPABASE_SERVICE_ROLE_KEY가 없어요" in t and "서버 제품: 찬양" not in t and not await pg.evaluate("!!window.__INSTALL.S.done.vercel"), f"빠진 것 보임 {t[:120]}")
        ST["health"] = "good"; await pg.click("#s-vercel [data-check=site]"); await pg.wait_for_timeout(700)
        r = await pg.evaluate("[[...document.querySelectorAll('[data-res=vercel] li')].map((l) => l.className), window.__INSTALL.S.done.vercel]")
        check(r[0] and all(x == "ok" for x in r[0]) and r[1] is True, f"다 맞으면 완료 {r}")
        links = await pg.evaluate("[...document.querySelectorAll('#s-login a')].map((a) => a.getAttribute('href'))")
        check(f"{WEB}/login.html" in links and f"{WEB}/admin.html#settings/data+" in links, f"첫 로그인 바로가기 {links}")

        print("7) 예약 알림 · 백업")
        cron = await pg.inner_text("#cronSql")
        check(f"url := '{WEB}/api/cron'" in cron and f"'x-cron-key', '{S['cron']}'" in cron and "'team-notify'" in cron and "pole2-notify" in cron, "예약 알림 SQL")
        await pg.fill("[data-k=gh]", "my-team"); await pg.wait_for_timeout(800)
        links = await pg.evaluate("[...document.querySelectorAll('#s-backup a')].map((a) => a.getAttribute('href'))")
        check("https://github.com/my-team/worship-team-platform/settings/secrets/actions" in links, f"백업 Secrets 바로가기 {links}")
        t = await pg.inner_text("#s-backup"); check(S["pass"] in t and SB in t, "백업 값(암호 · 주소)")

        print("8) 새 사이트에서 APP_CONFIG")
        env_cfg = json.loads(env[0][1])
        js = subprocess.run(["node", "-e", "import('./api/_site_config.js').then((m) => { const r = { setHeader() {}, status() { return r; }, send(b) { process.stdout.write(b); } }; m.default({}, r); })"],
                            cwd=R, env={**os.environ, "APP_CONFIG": json.dumps(env_cfg)}, capture_output=True, text=True).stdout
        cfgjs["js"] = js
        p2 = await ctx.new_page(); e2 = []; p2.on("pageerror", lambda e: e2.append(str(e)[:200]))
        await p2.goto(f"{WEB}/login.html"); await p2.wait_for_timeout(1500)
        r = await p2.evaluate("[window.APP_CONFIG.SUPABASE_URL, window.APP_CONFIG.FROM_ENV, window.APP_CONFIG.BRAND.name, window.APP_CONFIG.PRODUCTS, document.title]")
        check(r[0] == SB and r[1] is True and r[2] == "새벽 찬양팀" and r[3] == ["worship", "comm"] and "새벽 찬양팀" in r[4], f"config.js(예시) + /api/config → 값 채움 · 제목 {r}")
        await p2.goto(f"{WEB}/login.html?demo=1"); await p2.wait_for_timeout(800)
        r = await p2.evaluate("[window.APP_CONFIG.FROM_ENV || false, [...document.scripts].some((s) => (s.src || '').includes('/api/config'))]")
        check(r == [False, False], f"데모(?demo=)에서는 /api/config를 안 부름 {r}")
        e2 = [e for e in e2 if not re.search(r"createClient|sb is not defined|pglite", e)]   # 시험에서 막은 CDN(supabase-js · PGlite) 탓은 빼요
        check(not e2, f"새 사이트 오류 없음 {e2}")
        await p2.close()

        print("9) 이 브라우저에서 삭제")
        pg.once("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.click("#wipe"); await pg.wait_for_timeout(800)
        S3 = await pg.evaluate("window.__INSTALL.S")
        r = await pg.evaluate("[localStorage.getItem('wt-install') === null || !JSON.parse(localStorage.getItem('wt-install')).url, document.getElementById('navCount').textContent]")
        check(S3["cron"] != S["cron"] and S3["vapid"]["priv"] != S["vapid"]["priv"] and S3["url"] == "" and r == [True, "필수 0 / 8"], f"값 새로 · 진행 0 {r}")

        print("10) 크기 규칙")
        for w in (1280, 390):
            await pg.set_viewport_size({"width": w, "height": 900}); await pg.wait_for_timeout(400)
            m = await pg.evaluate("""(() => { const one = (x) => { const r = x.getBoundingClientRect(), c = getComputedStyle(x); return [Math.round(r.height), c.fontSize, c.fontWeight]; };
              const q = (s) => [...document.querySelectorAll(s)].filter((x) => x.offsetParent);
              return { sm: [...new Set(q('.btn.btn-sm').map((x) => one(x).join('/')))], input: [...new Set(q('[data-k]').map((x) => one(x).join('/')))], link: [...new Set(q('.linkbtn').map((x) => one(x)[1] + '/' + one(x)[2]))] }; })()""")
            check(m["sm"] == ["32/12px/500"] and m["input"] == ["34/14px/400"] and m["link"] == ["12px/500"], f"크기 @{w} {m}")
            if w == 390: await pg.screenshot(path=f"{OUT}/install-390.png", full_page=True)
        check(not perr, f"오류 없음 {perr}")
        await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    for m in BAD: print("  BAD", m)
asyncio.run(main())
