# 4.6.3 소개 페이지 짧은 영상 — 로컬 시험 스택(install.sql + PostgREST + 진짜 supabase-js)에서 두 창을 나란히 띄워 찍어요
#   sudo python3 dev/pages/record.py <코드> [--only backup|notice]   → landing/video/<id>.mp4 · .webm · .jpg(첫 장면 사진)
#   필요한 것(세션마다 · run32와 같음): /home/claude/pgrst 에 PostgREST v12 · npm i @supabase/supabase-js@2 pretendard@1.3.9
#   · 두 창 = 한 화면(스튜디오 localhost) 안 iframe 두 개 — 리더 창은 a.localhost, 팀원 창은 b.localhost(주소가 달라서 로그인이 따로)
#   · Realtime은 이 파일이 흉내: 리더 창의 backup_update가 지나가면 팀원 창 웹소켓에 'backup_live 바뀜'을 보내요(진짜 Supabase처럼 바로)
#   · /api/notify 공지는 서버 deliver()처럼 notifications · notification_inbox에 줄을 넣어요(푸시는 안 보냄)
#   · 누른 곳은 동그라미로 보여요(글 표시는 없음 — 사용자 결정) · 화면 데이터는 (T) 테스트 이름 · 지어낸 곡
import asyncio, base64, hashlib, hmac, json, os, re, shlex, shutil, subprocess, sys, tempfile, time, functools, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
CODE = os.path.abspath(ARGS[0] if ARGS else ".")
ONLY = next((sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == "--only"), None)
OUT = os.path.join(CODE, "landing", "video")
TMP = "/tmp/rec"; os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
PGR = os.environ.get("PGR", "/home/claude/pgrst")
PGRST, SBJS = os.path.join(PGR, "postgrest"), os.path.join(PGR, "node_modules/@supabase/supabase-js/dist/umd/supabase.js")
FONT = os.path.join(PGR, "node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2")
CHROME_ARGS = ["--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights", "--font-render-hinting=none"]
CHROME = os.popen("ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome | head -1").read().strip()
SECRET = "test-secret-test-secret-test-secret-123"
DB, PG_PORT, WEB_PORT = "rec463", 3003, 8963
LEAD, M1 = "00000000-0000-0000-0000-0000000000a1", "00000000-0000-0000-0000-0000000000b1"
OTHERS = [("00000000-0000-0000-0000-0000000000b%d" % i, n, p) for i, (n, p) in enumerate(
    [("이소망(T)", "singer"), ("한믿음(T)", "key_main"), ("강온유(T)", "bass"), ("임소금(T)", "drum")], start=2)]

def b64(x): return base64.urlsafe_b64encode(x).rstrip(b"=").decode()
def jwt(claims):
    h = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()); p = b64(json.dumps(claims).encode())
    return f"{h}.{p}.{b64(hmac.new(SECRET.encode(), f'{h}.{p}'.encode(), hashlib.sha256).digest())}"
EXP = int(time.time()) + 6 * 3600
ANON = jwt({"role": "anon", "exp": EXP})
def sess(uid, email):
    return {"access_token": jwt({"role": "authenticated", "sub": uid, "email": email, "aud": "authenticated", "exp": EXP}), "refresh_token": "r",
            "token_type": "bearer", "expires_in": 21600, "expires_at": EXP,
            "user": {"id": uid, "email": email, "aud": "authenticated", "role": "authenticated", "app_metadata": {}, "user_metadata": {}}}
SESS = {"a.localhost": sess(LEAD, "lead@demo.test"), "b.localhost": sess(M1, "m1@demo.test")}
def sub_of(auth):
    try: return json.loads(base64.urlsafe_b64decode(auth.split(".")[1] + "==")).get("sub")
    except Exception: return None

def sh(cmd): r = subprocess.run(cmd, shell=True, capture_output=True, text=True); return r.returncode, r.stdout + r.stderr
def psql(sql):
    f = tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False); f.write(sql); f.close(); os.chmod(f.name, 0o644)
    rc, o = sh(f"su postgres -c 'psql -At -v ON_ERROR_STOP=1 -d {DB} -f {f.name}'")
    if rc: raise RuntimeError(o[-600:])
    return o.strip()

# ---------------------------------------------------------------- 데이터 (중립 · (T))
def uid(c): return "00000000-0000-0000-0000-0000000000%02d" % (1 + [x[0] for x in SONGS].index(c))   # 저장소 경로는 uuid 이름만(paths_ok)
SONGS = [("g11", "새 아침의 노래(T)", "g"), ("a12", "주님의 길(T)", "a"), ("d13", "은혜의 강(T)", "d"), ("f21", "평안의 노래(T)", "f"), ("g22", "소망의 날(T)", "g")]
SEED = f"""
create or replace function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), 'anon') $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{{}}')::jsonb $$;
do $$ begin if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator login password 'x' noinherit; end if; end $$;
grant anon, authenticated, service_role to authenticator;
grant usage on schema public to anon, authenticated, service_role;
insert into auth.users(id, email) values ('{LEAD}', 'lead@demo.test'), ('{M1}', 'm1@demo.test') {''.join(f", ('{i}', 'm{i[-1]}@demo.test')" for i, _, _ in OTHERS)};
insert into public.members (id, name, email, role, main_position, must_change_password, gender) values
  ('{LEAD}', '정사랑(T)', 'lead@demo.test', 'admin', 'leader', false, 'm'),
  ('{M1}', '김하늘(T)', 'm1@demo.test', 'member', 'singer', false, 'f')
  {''.join(f", ('{i}', '{n}', 'm{i[-1]}@demo.test', 'member', '{p}', false, null)" for i, n, p in OTHERS)};
insert into public.push_subscriptions (endpoint, member_id, p256dh, auth) select 'https://push.example/' || id, id, 'k', 'a' from public.members where id <> '{M1}' and id <> '{LEAD}';
insert into public.backup_songs (code, title, key, topic, images, created_by) values
  {", ".join(f"('{c}', '{t}', '{k}', {c[1]}, array['backup/{uid(c)}.png'], '{LEAD}')" for c, t, k in SONGS)};
"""

def sheets():
    """곡마다 악보 모양 그림 한 장 (지어낸 곡 · 오선만 · 음표는 흉내)"""
    from PIL import Image, ImageDraw, ImageFont
    import random
    fb = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"; fr = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
    d = os.path.join(TMP, "sheets"); os.makedirs(d, exist_ok=True)
    for n, (c, t, k) in enumerate(SONGS):
        rnd = random.Random(n + 7)
        im = Image.new("RGB", (1240, 1754), "white"); g = ImageDraw.Draw(im)
        g.text((620, 110), t.replace("(T)", ""), fill="#111", font=ImageFont.truetype(fb, 64), anchor="mm")
        g.text((620, 185), f"Key {k.upper()} · 4/4", fill="#555", font=ImageFont.truetype(fr, 30), anchor="mm")
        y = 330
        for row in range(7):
            for i in range(5): g.line((90, y + i * 18, 1150, y + i * 18), fill="#222", width=2)
            g.line((90, y, 90, y + 72), fill="#222", width=3)
            for bar in range(1, 5): g.line((90 + bar * 265, y, 90 + bar * 265, y + 72), fill="#222", width=2)
            chords = ["G", "D", "Em", "C", "Am", "D/F#", "Bm", "C2"]
            for bar in range(4):
                g.text((110 + bar * 265, y - 92), rnd.choice(chords), fill="#111", font=ImageFont.truetype(fb, 30))
                for q in range(4):
                    x = 130 + bar * 265 + q * 58; ny = y + rnd.randint(2, 8) * 9
                    g.ellipse((x - 12, ny - 9, x + 12, ny + 9), fill="#111"); g.line((x + 11, ny, x + 11, ny - 60), fill="#111", width=3)
            g.text((92, y + 96), "가사 자리 · 지어낸 곡이에요" if row == 0 else "", fill="#777", font=ImageFont.truetype(fr, 26))
            y += 205
        im.save(os.path.join(d, f"{uid(c)}.png"))
    return d

def setup_db():
    t = tempfile.mkdtemp(); os.chmod(t, 0o755)
    for n, src in [("shim.sql", "dev/install/shim.sql"), ("install.sql", "supabase/install.sql")]:
        shutil.copy(os.path.join(CODE, src), os.path.join(t, n)); os.chmod(os.path.join(t, n), 0o644)
    rc, o = sh(f"su postgres -c \"dropdb --force --if-exists {DB}; createdb {DB} && psql -q -v ON_ERROR_STOP=1 -d {DB} -f {t}/shim.sql -c 'create publication supabase_realtime' -f {t}/install.sql\"")
    if rc: raise RuntimeError(o[-600:])
    psql(SEED)
    conf = os.path.join(t, "pgrst.conf")
    open(conf, "w").write(f'db-uri = "postgres://authenticator:x@127.0.0.1:5432/{DB}"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "{SECRET}"\nserver-port = {PG_PORT}\n')
    p = subprocess.Popen([PGRST, conf], stdout=open(os.path.join(TMP, "pgrst.log"), "w"), stderr=subprocess.STDOUT)
    time.sleep(2.5)
    return p

def serve():
    class H(SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = ThreadingHTTPServer(("0.0.0.0", WEB_PORT), functools.partial(H, directory=CODE))
    threading.Thread(target=s.serve_forever, daemon=True).start()

CONFIG = open(os.path.join(CODE, "assets/config.example.js"), encoding="utf-8").read().replace("https://xxxx.supabase.co", "http://sb.test").replace("공개 anon 키", ANON)
FONTCSS = f"@font-face {{ font-family: 'Pretendard Variable'; font-weight: 45 920; font-display: block; src: url('http://localhost:{WEB_PORT}/__font.woff2') format('woff2'); }}"

# ---------------------------------------------------------------- 스튜디오(두 창을 나란히)
STUDIO = """<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin: 0; height: 100%; background: #f4f4f1; overflow: hidden; }
  .st { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: GAPpx; }
  .dev { position: relative; background: #fff; overflow: hidden; flex: none; }
  .dev iframe { border: 0; transform-origin: 0 0; display: block; background: #fff; }
  .tab { border: 12px solid #1c1c1e; border-radius: 30px; box-shadow: 0 28px 56px -24px rgba(0,0,0,.28); }
  .ph { border: 9px solid #1c1c1e; border-radius: 34px; box-shadow: 0 28px 56px -20px rgba(0,0,0,.32); }
  .pc { border: 1px solid #d9d9d4; border-radius: 12px; box-shadow: 0 28px 56px -24px rgba(0,0,0,.22); }
  .pc .bar { display: flex; gap: 6px; padding: 10px 12px; border-bottom: 1px solid #e7e7e3; background: #f4f4f1; }
  .pc .bar i { width: 9px; height: 9px; border-radius: 50%; background: #d9d9d4; }
  .tap { position: fixed; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; background: rgba(30, 30, 30, .22); border: 2px solid rgba(30, 30, 30, .55);
         pointer-events: none; z-index: 9; animation: tap .7s ease-out forwards; }
  @keyframes tap { 0% { transform: scale(.4); opacity: 0; } 20% { transform: scale(1); opacity: 1; } 100% { transform: scale(1.5); opacity: 0; } }
</style></head><body><div class="st">FRAMES</div>
<script>window.tap = (x, y) => { const d = document.createElement('div'); d.className = 'tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.append(d); setTimeout(() => d.remove(), 800); };</script>
</body></html>"""
def dev(kind, id_, url, w, h, s):
    inner = f'<iframe id="{id_}" src="{url}" width="{w}" height="{h}"></iframe>'   # 크기를 줄이지 않음(CSS 축소는 누르는 자리가 어긋나요) — 줄이기는 ffmpeg에서
    if kind == "pc": return f'<div class="dev pc" style="width:{round(w * s)}px"><div class="bar"><i></i><i></i><i></i></div><div style="width:{round(w * s)}px;height:{round(h * s)}px;overflow:hidden">{inner}</div></div>'
    return f'<div class="dev {kind}" style="width:{round(w * s)}px;height:{round(h * s)}px">{inner}</div>'

LDR = f"http://a.localhost:{WEB_PORT}"; MEM = f"http://b.localhost:{WEB_PORT}"   # 같은 사이트 · 다른 주소: 로그인은 따로, 글자는 선명하게(한 프로세스)
SCENES = {
    #  백업찬양: 인도자(태블릿 · 세로) + 팀원(휴대폰)
    "backup": {"vw": 1340, "vh": 1120, "gap": 72,
               "frames": [("tab", "L", f"{LDR}/me.html#worship", 768, 1024, 1), ("ph", "M", f"{MEM}/me.html#worship", 390, 844, 1)]},
    #  공지: 리더(PC) + 팀원(휴대폰)
    "notice": {"vw": 1640, "vh": 940, "gap": 48,
               "frames": [("pc", "L", f"{LDR}/admin.html#notify", 1120, 780, 1), ("ph", "M", f"{MEM}/me.html#home", 390, 844, 1)]},
}

# ---------------------------------------------------------------- 흉내: Realtime(웹소켓) · /api · 저장소
class RT:
    def __init__(self): self.socks = []   # (ws, vsn, topic, join_ref, [binding ids])
    def handler(self, vsn):
        async def on(ws):
            st = {"ws": ws, "vsn": vsn, "joins": []}
            self.socks.append(st)
            def send(join_ref, ref, topic, event, payload):
                ws.send(json.dumps([join_ref, ref, topic, event, payload]) if vsn.startswith("2") else json.dumps({"join_ref": join_ref, "ref": ref, "topic": topic, "event": event, "payload": payload}))
            st["send"] = send
            def msg(m):
                try: d = json.loads(m)
                except Exception: return
                if isinstance(d, list): join_ref, ref, topic, event, payload = d
                else: join_ref, ref, topic, event, payload = d.get("join_ref"), d.get("ref"), d.get("topic"), d.get("event"), d.get("payload") or {}
                if event == "phx_join":
                    pcs = ((payload or {}).get("config") or {}).get("postgres_changes") or []
                    ids = [{**pc, "id": 1000 + len(st["joins"]) * 10 + i} for i, pc in enumerate(pcs)]
                    st["joins"].append({"topic": topic, "join_ref": join_ref, "pcs": ids})
                    send(join_ref, ref, topic, "phx_reply", {"status": "ok", "response": {"postgres_changes": ids}})
                    send(join_ref, None, topic, "system", {"channel": topic.replace("realtime:", ""), "extension": "postgres_changes", "message": "Subscribed to PostgreSQL", "status": "ok"})
                elif event in ("heartbeat", "access_token", "phx_leave"):
                    send(join_ref, ref, topic, "phx_reply", {"status": "ok", "response": {}})
            ws.on_message(msg)
        return on
    def changed(self, table, record):
        for st in self.socks:
            for j in st["joins"]:
                ids = [pc["id"] for pc in j["pcs"] if pc.get("table") in (table, "*")]
                if ids:
                    try:
                        st["send"](None, None, j["topic"], "postgres_changes", {"ids": ids, "data": {"schema": "public", "table": table, "type": "UPDATE",
                                   "commit_timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ"), "record": record, "old_record": {}, "columns": [], "errors": None}})
                    except Exception: pass

def notice_api(body, uid):
    """api/notify.js 공지(kind: notice, 받는 사람 전체)를 서버 deliver()처럼 — 알림함 줄까지"""
    t, b = str(body.get("title", "")).strip(), str(body.get("body", "")).strip()
    q = lambda s: "'" + s.replace("'", "''") + "'"
    n = psql(f"""insert into notifications (kind, title, body, url, target_label, recipients, created_by)
                 select 'notice', {q(t)}, {q(b)}, '/me.html#alerts', '전체 ' || count(*) || '명', count(*), '{uid}' from members where is_active and status = 'active' returning id;""").splitlines()[0]
    psql(f"update notifications set url = '/me.html#alerts/{n}' where id = {n};")
    psql(f"insert into notification_inbox (notification_id, member_id, title, body) select {n}, id, {q(t)}, {q(b)} from members where is_active and status = 'active';")
    pushed = int(psql(f"update notifications set pushed = (select count(distinct member_id) from push_subscriptions) where id = {n} returning pushed;").splitlines()[0])   # 푸시는 알림 켠 사람 수만큼 보낸 것으로(실제로 보내지는 않음)
    return {"id": int(n), "recipients": int(psql("select count(*) from members where is_active and status = 'active'")), "pushed": pushed}

async def context(b, scene, rt, sheetdir):
    S = SCENES[scene]
    ctx = await b.new_context(viewport={"width": S["vw"], "height": S["vh"]}, device_scale_factor=1, reduced_motion="reduce", locale="ko-KR", timezone_id="Asia/Seoul")
    await ctx.add_init_script(f"""try {{ const S = {json.dumps({k: json.dumps(v) for k, v in SESS.items()})}; const s = S[location.hostname];
      if (s && location.pathname !== '/__studio.html') localStorage.setItem('sb-sb-auth-token', s);
      // 처음 여는 화면 둘러보기(4.6.2)는 영상에 안 나오게 — 이미 본 것으로
      const gi = Storage.prototype.getItem; Storage.prototype.getItem = function (k) {{ return k.endsWith('.guide.tour') ? '{{"dashboard":1,"members":1,"settings":1,"conti":1,"notify":1}}' : gi.call(this, k); }};
      // 리더 PC 창: 이 브라우저 알림 줄은 빼요(시험 브라우저는 푸시를 못 받아서 '차단'으로 보여요) · 팀원 창은 '꺼짐'(알림함에는 쌓임)
      if (location.hostname === 'a.localhost') delete window.PushManager;
    }} catch {{}}""")
    await ctx.grant_permissions(["notifications"])
    await ctx.route(re.compile(r"https?://(?!127\.0\.0\.1|(?:[a-z]+\.)?localhost|sb\.test).*"), lambda r: r.fulfill(body="", status=200))
    await ctx.route(re.compile(r".*pretendard.*\.css.*"), lambda r: r.fulfill(body=FONTCSS, content_type="text/css", headers={"access-control-allow-origin": "*"}))
    await ctx.route(re.compile(r".*/__font\.woff2"), lambda r: r.fulfill(path=FONT, content_type="font/woff2", headers={"access-control-allow-origin": "*"}))
    await ctx.route(re.compile(r".*supabase-js@2.*"), lambda r: r.fulfill(path=SBJS, content_type="text/javascript"))
    await ctx.route(re.compile(r".*/assets/config\.js.*"), lambda r: r.fulfill(body=CONFIG, content_type="text/javascript"))
    await ctx.route(re.compile(r".*/__studio\.html"), lambda r: r.fulfill(body=STUDIO.replace("GAP", str(S["gap"])).replace("FRAMES", "".join(dev(*f) for f in S["frames"])), content_type="text/html"))
    async def rest(route):
        req = route.request
        try:
            resp = await route.fetch(url=req.url.replace("http://sb.test/rest/v1", f"http://127.0.0.1:{PG_PORT}"))
            if resp.status >= 400: print("  요청 실패", req.method, req.url[21:110], resp.status, (await resp.text())[:160])
            await route.fulfill(response=resp)
            if "/rpc/backup_update" in req.url and resp.status < 300: rt.changed("backup_live", {"id": 1})
        except Exception as e:
            print("  요청 오류", req.url[21:100], e); await route.abort()
    await ctx.route(re.compile(r"http://sb\.test/rest/v1/.*"), rest)
    async def auth(route):
        tok = (route.request.headers.get("authorization") or "").replace("Bearer ", "")
        u = next((s["user"] for s in SESS.values() if s["access_token"] == tok), SESS["a.localhost"]["user"])
        await route.fulfill(body=json.dumps(u), content_type="application/json")
    await ctx.route(re.compile(r"http://sb\.test/auth/v1/user.*"), auth)
    await ctx.route(re.compile(r"http://sb\.test/auth/v1/.*"), lambda r: r.fulfill(body="{}", status=200, content_type="application/json"))
    async def storage(route):
        m = re.search(r"/object/(?:authenticated/|sign/|public/)?sheets/(.+?)(?:\?|$)", route.request.url)
        f = os.path.join(sheetdir, os.path.basename(m.group(1))) if m else None
        if f and os.path.exists(f): await route.fulfill(path=f, content_type="image/png")
        else: await route.fulfill(body=json.dumps({"Key": "x", "signedURL": "/x"}), content_type="application/json")
    await ctx.route(re.compile(r"http://sb\.test/storage/v1/.*"), storage)
    async def api(route):
        req = route.request; out = {"ok": True, "recipients": 0, "pushed": 0}
        try:
            body = json.loads(req.post_data or "{}")
            if "/api/notify" in req.url and body.get("kind") == "notice": out = notice_api(body, sub_of(req.headers.get("authorization", "")) or LEAD)
        except Exception as e: print("  api 흉내 오류", e)
        await route.fulfill(body=json.dumps(out), content_type="application/json")
    await ctx.route(re.compile(r".*/api/.*"), api)
    for vsn in ("1.0.0", "2.0.0"):
        await ctx.route_web_socket(re.compile(r"wss?://sb\.test/realtime/v1/websocket\?.*vsn=" + re.escape(vsn) + ".*"), rt.handler(vsn))
    return ctx

# ---------------------------------------------------------------- 찍기 (CDP 화면 흐름 → 장면마다 시각 · ffmpeg)
class Rec:
    def __init__(self, page, name):
        self.page, self.name, self.frames, self.t0 = page, name, [], None
        self.dir = os.path.join(TMP, name); shutil.rmtree(self.dir, ignore_errors=True); os.makedirs(self.dir)
    async def start(self):
        self.cdp = await self.page.context.new_cdp_session(self.page)
        async def frame(e):
            ts = e["metadata"]["timestamp"]
            if self.t0 is None: self.t0 = ts
            f = os.path.join(self.dir, f"{len(self.frames):05d}.jpg"); open(f, "wb").write(base64.b64decode(e["data"]))
            self.frames.append((ts - self.t0, f))
            try: await self.cdp.send("Page.screencastFrameAck", {"sessionId": e["sessionId"]})
            except Exception: pass
        self.cdp.on("Page.screencastFrame", lambda e: asyncio.ensure_future(frame(e)))
        self.wall = time.time()
        await self.cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 92, "everyNthFrame": 1})
    async def stop(self, total):
        await self.page.wait_for_timeout(300)
        await self.cdp.send("Page.stopScreencast")
        await asyncio.sleep(0.4)
        lst = os.path.join(self.dir, "list.txt")
        with open(lst, "w") as f:
            for i, (t, p) in enumerate(self.frames):
                nxt = self.frames[i + 1][0] if i + 1 < len(self.frames) else total
                f.write(f"file '{p}'\nduration {max(0.001, min(nxt, total) - t):.3f}\n")
            f.write(f"file '{self.frames[-1][1]}'\n")
        mp4, jpg = os.path.join(OUT, f"{self.name}.mp4"), os.path.join(OUT, f"{self.name}.jpg")
        r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-vf", "fps=30,scale=w='min(1400,iw)':h=-2:flags=lanczos,format=yuv420p",
                            "-t", f"{total:.2f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-movflags", "+faststart", "-an", mp4], capture_output=True, text=True)
        if r.returncode: raise RuntimeError(r.stderr)
        #  webm(VP9)도 — H.264를 못 트는 브라우저(오픈소스 Chromium 등)는 이것으로
        webm = mp4[:-4] + ".webm"
        r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", mp4, "-c:v", "libvpx-vp9", "-crf", "38", "-b:v", "0", "-deadline", "good", "-cpu-used", "4", "-row-mt", "1", "-an", webm], capture_output=True, text=True)
        if r.returncode: raise RuntimeError(r.stderr)
        #  첫 장면 사진(poster): 결과가 보이는 장면 — 움직임 줄이기를 켠 사람은 이 사진만 봐요
        sh(f"ffmpeg -y -loglevel error -ss {POSTER.get(self.name, 0):.2f} -i {mp4} -vframes 1 -q:v 3 {jpg}")
        print(f"  → {mp4} ({os.path.getsize(mp4) // 1024}KB · webm {os.path.getsize(webm) // 1024}KB · {total:.1f}초 · 장면 {len(self.frames)})")

async def tap(pg, frame_id, sel, wait=900):
    """그 창 안 요소를 누름 — 스튜디오 좌표로 동그라미를 그리고 그 자리를 마우스로 눌러요"""
    loc = pg.frame_locator(f"#{frame_id}").locator(sel).first
    await loc.wait_for(state="visible", timeout=8000)
    await loc.scroll_into_view_if_needed()
    bb = await loc.bounding_box()
    x, y = bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2
    await pg.evaluate(f"tap({x}, {y})")
    await pg.wait_for_timeout(160)
    await pg.mouse.click(x, y)
    await pg.wait_for_timeout(wait)

async def type_in(pg, frame_id, sel, text, delay=55):
    loc = pg.frame_locator(f"#{frame_id}").locator(sel).first
    await loc.click(); await loc.press_sequentially(text, delay=delay)

def fr(pg, id_): return pg.frame_locator(f"#{id_}")
async def shot(pg, name): await pg.screenshot(path=os.path.join(TMP, f"{name}.png"))

# ---------------------------------------------------------------- 장면
async def scene_backup(pg, rec):
    """인도자(태블릿)가 후보 3곡을 골라 기도회를 시작하고 곡을 넘기면 팀원(휴대폰) 악보가 같이 넘어가요"""
    L, M = fr(pg, "L"), fr(pg, "M")
    for f in (L, M): await f.locator("[data-ws=backup]").first.click()
    await pg.wait_for_timeout(1800)
    await rec.start(); await pg.wait_for_timeout(900)
    for sid in (3, 1, 5): await tap(pg, "L", f"[data-bk-song='{sid}']", 520)
    await tap(pg, "L", "[data-bk=start]", 1600)             # 확정 없이 시작 → 묻는 창은 스튜디오가 '예'
    await tap(pg, "M", "[data-bk=join]", 2000)              # 팀원: '기도회 진행 중' 참여 → 지금 곡 악보
    await tap(pg, "L", "[data-bkl=go]", 2300)               # 다음 곡 시작 → 팀원 악보가 바로 넘어감
    await tap(pg, "L", "[data-bk-tile='b:5']", 700)         # 다음 곡 고르기
    await tap(pg, "L", "[data-bkl=go]", 2000)

async def scene_notice(pg, rec):
    """리더(PC)가 공지를 보내면 팀원(휴대폰) 알림 종에 숫자가 뜨고, 알림함에서 열어 봐요"""
    L, M = fr(pg, "L"), fr(pg, "M")
    await rec.start(); await pg.wait_for_timeout(900)
    await tap(pg, "L", "#nTitle", 200); await type_in(pg, "L", "#nTitle", "이번 주 연습은 10시에 시작해요", 45)
    await pg.wait_for_timeout(300)
    await tap(pg, "L", "#nText", 200); await type_in(pg, "L", "#nText", "토요일 연습이 한 시간 당겨졌어요. 늦지 않게 와 주세요.", 28)
    await pg.wait_for_timeout(500)
    await tap(pg, "L", "#nSend", 1300)                       # 확인 창(받는 사람 · 미리 보기)
    await tap(pg, "L", "#mOk", 1500)                         # 보내기 → 알림함에 줄
    await M.locator("body").evaluate("() => document.dispatchEvent(new Event('visibilitychange'))")   # 팀원이 앱을 다시 봄 → 종에 숫자
    await pg.wait_for_timeout(1500)
    await tap(pg, "M", "#bell", 1600)                        # 알림함
    await pg.wait_for_timeout(2400)                          # 알림함 맨 위에 방금 공지
POSTER = {"backup": 9.0, "notice": 12.0}   # 초 — 두 창이 같이 바뀐 뒤
SCENE_FN = {"backup": scene_backup, "notice": scene_notice}

async def main():
    sd = sheets(); serve()
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
        for name in [ONLY] if ONLY else list(SCENES):
            print(f"■ {name}")
            p = setup_db(); rt = RT()
            try:
                ctx = await context(b, name, rt, sd)
                pg = await ctx.new_page()
                pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
                pg.on("pageerror", lambda e: print("  화면 오류", str(e)[:200]))
                await pg.goto(f"http://localhost:{WEB_PORT}/__studio.html")
                await pg.wait_for_timeout(3500)
                rec = Rec(pg, name)
                await SCENE_FN[name](pg, rec)
                await pg.wait_for_timeout(1200)   # 끝 장면을 조금 더
                total = time.time() - rec.wall
                await rec.stop(total)
                await ctx.close()
            finally:
                p.terminate(); p.wait()
        await b.close()

if __name__ == "__main__":
    asyncio.run(main())
