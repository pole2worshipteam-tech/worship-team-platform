# 4.3.6.1 빈 값 시험 — install.sql로 새로 설치한 DB(설정을 하나도 안 바꿈)에 진짜로 붙여서 화면을 돌려요
#   sudo python3 dev/tests/v42/run32.py <코드> [출력 폴더]
#   필요한 것: PostgREST 실행 파일(PGRST=/home/claude/pgrst/postgrest — GitHub 공식 배포판 v12) · supabase-js UMD(SBJS=…/supabase-js/dist/umd/supabase.js)
#   · DB: dev/install/shim.sql(Supabase 흉내) + supabase/install.sql + 리더 한 명(SETUP.md 4) — auth.uid()는 PostgREST 12에 맞게(request.jwt.claims)
#   · 화면 ↔ DB: 진짜 supabase-js → http://sb.test/rest/v1 → PostgREST(로컬) — RLS · 함수 · 권한이 진짜로 돌아요
#     로그인은 세션을 미리 넣어요(JWT를 직접 만듦). 서버 함수(/api/*) · 파일 저장소 · Realtime은 흉내(이 시험 밖)
#   · config.js는 공개판 예시(config.example.js) 그대로 — '○○ 찬양팀'
#   보는 것: 관리 · 팀원 화면 전부 열기 — 페이지 오류 없음 · DB 요청 실패(4xx · 5xx) 없음 · 빈 안내가 나옴
#            그리고 처음 할 일(멤버 등록 · 콘티 · 출석 · 공지)을 화면으로 해서 DB에 들어갔는지
import asyncio, shlex, base64, hashlib, hmac, json, os, re, subprocess, sys, tempfile, time, functools, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright

NEW = os.path.abspath(sys.argv[1]); OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/v4361"; os.makedirs(OUT, exist_ok=True)
PGRST = os.environ.get("PGRST", "/home/claude/pgrst/postgrest")
SBJS = os.environ.get("SBJS", "/home/claude/pgrst/node_modules/@supabase/supabase-js/dist/umd/supabase.js")
CHROME = os.popen("ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome | head -1").read().strip()
SECRET = "test-secret-test-secret-test-secret-123"
DB, PG_PORT, WEB_PORT = "ev32", 3002, 8932
LEAD, M1 = "00000000-0000-0000-0000-0000000000a1", "00000000-0000-0000-0000-0000000000b1"
ok = bad = 0
def check(c, m):
    global ok, bad
    if c: ok += 1; print("  ok ", m)
    else: bad += 1; print("  BAD", m)

def b64(x): return base64.urlsafe_b64encode(x).rstrip(b"=").decode()
def jwt(claims):
    h = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()); p = b64(json.dumps(claims).encode())
    return f"{h}.{p}.{b64(hmac.new(SECRET.encode(), f'{h}.{p}'.encode(), hashlib.sha256).digest())}"
EXP = int(time.time()) + 6 * 3600
ANON = jwt({"role": "anon", "exp": EXP})
def user_token(uid, email): return jwt({"role": "authenticated", "sub": uid, "email": email, "aud": "authenticated", "exp": EXP})

TESTAUTH = f"""
create or replace function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), 'anon') $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{{}}')::jsonb $$;
do $$ begin if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator login password 'x' noinherit; end if; end $$;
grant anon, authenticated, service_role to authenticator;
grant usage on schema public to anon, authenticated, service_role;
insert into auth.users(id, email) values ('{LEAD}', 'lead@x.com'), ('{M1}', 'm1@x.com');
insert into public.members (id, name, email, role, main_position, must_change_password) values ('{M1}', '팀원', 'm1@x.com', 'member', 'singer', false);   -- 3) 출석 · 콘티에 쓸 팀원 한 명 (멤버 등록은 서버 함수라 이 시험 밖)
insert into public.members (id, name, email, role, main_position, must_change_password) values ('{LEAD}', '리더', 'lead@x.com', 'admin', 'leader', false);   -- 처음 비밀번호 바꾸기는 지난 것으로
"""

def sh(cmd): r = subprocess.run(cmd, shell=True, capture_output=True, text=True); return r.returncode, r.stdout + r.stderr
def psql(sql): return sh("su postgres -c " + shlex.quote(f"psql -At -d {DB} -c {shlex.quote(sql)}"))[1].strip()

def setup_db():
    t = tempfile.mkdtemp(); os.chmod(t, 0o755)
    for n, src in [("shim.sql", os.path.join(NEW, "dev/install/shim.sql")), ("install.sql", os.path.join(NEW, "supabase/install.sql"))]:
        open(os.path.join(t, n), "w").write(open(src, encoding="utf-8").read())
    open(os.path.join(t, "auth.sql"), "w").write(TESTAUTH)
    for f in os.listdir(t): os.chmod(os.path.join(t, f), 0o644)
    rc, o = sh(f"su postgres -c \"dropdb --force --if-exists {DB}; createdb {DB} && psql -q -v ON_ERROR_STOP=1 -d {DB} -f {t}/shim.sql -c 'create publication supabase_realtime' -f {t}/install.sql -f {t}/auth.sql\"")
    check(rc == 0, "install.sql로 새 DB · 리더 한 명" + ("" if rc == 0 else f": {o[-300:]}"))
    conf = os.path.join(t, "pgrst.conf")
    open(conf, "w").write(f'db-uri = "postgres://authenticator:x@127.0.0.1:5432/{DB}"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "{SECRET}"\nserver-port = {PG_PORT}\n')
    p = subprocess.Popen([PGRST, conf], stdout=open(os.path.join(OUT, "pgrst.log"), "w"), stderr=subprocess.STDOUT)
    time.sleep(2.5)
    return p

def serve():
    class H(SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = ThreadingHTTPServer(("127.0.0.1", WEB_PORT), functools.partial(H, directory=NEW))
    threading.Thread(target=s.serve_forever, daemon=True).start()

CONFIG = open(os.path.join(NEW, "assets/config.example.js"), encoding="utf-8").read().replace("https://xxxx.supabase.co", "http://sb.test").replace("공개 anon 키", ANON)

async def page(b, path, uid, email, w=1280, errs=None, fails=None, api=None):
    ctx = await b.new_context(viewport={"width": w, "height": 900}, reduced_motion="reduce")
    sess = {"access_token": user_token(uid, email), "refresh_token": "r", "token_type": "bearer", "expires_in": 21600, "expires_at": EXP,
            "user": {"id": uid, "email": email, "aud": "authenticated", "role": "authenticated", "app_metadata": {}, "user_metadata": {}}}
    await ctx.add_init_script(f"try {{ localStorage.setItem('sb-sb-auth-token', {json.dumps(json.dumps(sess))}); }} catch {{}}")
    #  업데이트 소식 창: 4.4.1부터 소식보다 나중에 들어온 사람(새로 설치한 팀)에게는 안 떠요 — 1)에서 확인
    await ctx.route(re.compile(r"https?://(?!127\.0\.0\.1|sb\.test).*"), lambda r: r.fulfill(body="", status=200))
    await ctx.route(re.compile(r".*supabase-js@2.*"), lambda r: r.fulfill(path=SBJS, content_type="text/javascript"))
    await ctx.route(re.compile(r".*/assets/config\.js.*"), lambda r: r.fulfill(body=CONFIG, content_type="text/javascript"))
    async def rest(route):
        req = route.request
        u = req.url.replace("http://sb.test/rest/v1", f"http://127.0.0.1:{PG_PORT}")
        try:
            resp = await route.fetch(url=u)
            if resp.status >= 400 and fails is not None: fails.append(f"{req.method} {req.url[21:120]} → {resp.status} {(await resp.text())[:160]}")
            await route.fulfill(response=resp)
        except Exception as e:
            if fails is not None: fails.append(f"{req.method} {req.url[21:100]} → {e}")
            await route.abort()
    await ctx.route(re.compile(r"http://sb\.test/rest/v1/.*"), rest)
    await ctx.route(re.compile(r"http://sb\.test/auth/v1/user.*"), lambda r: r.fulfill(body=json.dumps(sess["user"]), content_type="application/json"))
    await ctx.route(re.compile(r"http://sb\.test/auth/v1/.*"), lambda r: r.fulfill(body="{}", status=200, content_type="application/json"))
    await ctx.route(re.compile(r"http://sb\.test/storage/v1/.*"), lambda r: r.fulfill(body=json.dumps({"Key": "x", "signedURL": "/x"}), content_type="application/json"))
    async def apih(route):
        if api is not None: api.append({"url": route.request.url, "body": route.request.post_data})
        await route.fulfill(body=json.dumps({"ok": True, "recipients": 0, "pushed": 0}), content_type="application/json")
    await ctx.route(re.compile(r".*/api/.*"), apih)
    pg = await ctx.new_page()
    if errs is not None: pg.on("pageerror", lambda e: errs.append(f"{path}: {str(e)[:200]}"))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(f"http://127.0.0.1:{WEB_PORT}/{path}")
    await pg.wait_for_timeout(2500)
    return ctx, pg

ADMIN = ["dashboard", "members", "settings", "settings/team", "settings/member", "settings/worship", "settings/ops", "settings/people", "settings/comm", "settings/notify",
         "settings/data", "templates", "audit", "backup", "pipeline", "forecast", "schedule", "respond", "lineup", "attendance", "conti", "songs", "history", "notify", "sharing"]
MEMBER = ["home", "worship", "respond", "lineup", "pray", "info", "alerts", "serve"]

async def main():
    p = setup_db()
    serve()
    try:
        async with async_playwright() as pw:
            b = await pw.chromium.launch(executable_path=CHROME)
            print("1) 관리 화면 전부 (리더 · 설정 그대로)")
            for w in (1280, 390):
                for v in ADMIN:
                    errs, fails = [], []
                    ctx, pg = await page(b, f"admin.html#{v}", LEAD, "lead@x.com", w, errs, fails)
                    t = await pg.evaluate("document.querySelector('#content')?.innerText || ''")
                    if v == "dashboard":
                        await pg.wait_for_timeout(1500)
                        check(not await pg.query_selector(".nw-sheet"), f"@{w} 새로 설치한 팀의 첫 리더에게 '새로 바뀐 것' 창이 안 떠요")
                    check(not errs and not fails and len(t.strip()) > 0, f"@{w} #{v}" + ("" if not errs and not fails else f" 오류 {errs[:2]} 요청 실패 {fails[:3]}") + ("" if t.strip() else " 빈 화면"))
                    if w == 1280: await pg.screenshot(path=os.path.join(OUT, f"admin-{v.replace('/', '_')}.png"), full_page=True)
                    await ctx.close()
            print("2) 팀원 화면 전부 (리더가 팀원 화면으로)")
            for w in (390, 1280):
                for v in MEMBER:
                    errs, fails = [], []
                    ctx, pg = await page(b, f"me.html#{v}", LEAD, "lead@x.com", w, errs, fails)
                    check(not errs and not fails, f"@{w} #{v}" + ("" if not errs and not fails else f" 오류 {errs[:2]} 요청 실패 {fails[:3]}"))
                    if w == 390: await pg.screenshot(path=os.path.join(OUT, f"me-{v}.png"), full_page=True)
                    await ctx.close()
            print("3) 처음 할 일 — 화면으로 하고 DB에 들어갔는지")
            global CONFIG
            full = CONFIG
            CONFIG = full.replace('PRODUCTS: ["worship", "ops", "people", "comm"]', 'PRODUCTS: ["worship"]')   # 찬양 단독: 예배마다 인도자를 콘티에서 정해요(4.2.9)
            errs, fails = [], []
            ctx, pg = await page(b, "admin.html#conti", LEAD, "lead@x.com", 1280, errs, fails)
            await pg.click("[data-ca=lead]"); await pg.wait_for_timeout(500)
            await pg.select_option("#ldSel", LEAD); await pg.click("#mOk"); await pg.wait_for_timeout(1500)
            row = psql("select s.status || ' ' || a.position_code || ' ' || a.member_id from services s join assignments a on a.service_id = s.id")
            check(row == f"published leader {LEAD}", f"찬양 단독: 콘티 › 인도자 정하기 → 예배 · 인도 배치 · 공개 ({row})")
            r = await pg.evaluate("""async () => {
              const s = (await sb.from('services').select('id').limit(1).single()).data;
              const a = await sb.rpc('add_song', { p_title: '첫 곡' });
              const v = await sb.rpc('save_setlist', { p_service: s.id, p_data: { target_sec: null, pages: null, items: [{ song_id: a.data, key: 'G', medley: false, join_prev: false, medley_id: null, diff_key: false, refs: [], duration_sec: null, duration_src: null, memo: null, sheet_id: null, bpm: null, meter: null }] }, p_publish: true, p_base: null });
              const one = await sb.rpc('conti_one', { p_service: s.id });
              return { add: a.error?.message || a.data, save: v.error?.message || v.data, one: one.error?.message || { status: one.data?.setlist?.status, n: one.data?.setlist?.items?.length, target: one.data?.target_sec ?? one.data?.target } };
            }""")
            check(isinstance(r["add"], int) and isinstance(r["save"], dict) and r["one"].get("status") == "published" and r["one"].get("n") == 1, f"곡 더하기 · 콘티 올리기 · 콘티 읽기 (설정 그대로) {r}")
            await pg.evaluate("location.reload()"); await pg.wait_for_timeout(2500)
            t = await pg.evaluate("document.querySelector('#content').innerText")
            check("첫 곡" in t or "1곡" in t, "콘티 화면에 올린 콘티")
            check(not errs and not fails, f"오류 · 요청 실패 없음 {errs[:2]} {fails[:3]}")
            await ctx.close()
            errs, fails = [], []
            ctx, pg = await page(b, "me.html#worship", M1, "m1@x.com", 390, errs, fails)
            t = await pg.evaluate("document.querySelector('#view-worship')?.innerText || ''")
            check("첫 곡" in t, f"팀원 찬양 탭에 올린 콘티 (RLS로 팀원이 읽음)")
            check(not errs and not fails, f"팀원: 오류 · 요청 실패 없음 {errs[:2]} {fails[:3]}")
            await ctx.close()
            CONFIG = full
            errs, fails = [], []
            ctx, pg = await page(b, "admin.html#attendance", LEAD, "lead@x.com", 1280, errs, fails)
            n0 = int(psql("select count(*) from attendance") or 0)
            btn = await pg.query_selector(".att-row .seg button[data-v=present]:not([disabled])")
            if btn: await btn.click(); await pg.wait_for_timeout(1200)
            n1 = int(psql("select count(*) from attendance") or 0)
            check(btn is not None and n1 == n0 + 1, f"출석: 한 사람 출석 → attendance 한 줄 ({n0} → {n1})")
            check(not errs and not fails, f"오류 · 요청 실패 없음 {errs[:2]} {fails[:3]}")
            await pg.screenshot(path=os.path.join(OUT, "flow-attendance.png"))
            await ctx.close()
            await b.close()
    finally:
        p.terminate()
    print(f"\n결과: ok {ok} · BAD {bad}"); sys.exit(1 if bad else 0)
asyncio.run(main())
