# v38.1 시험 (실제 서버 없이) — 브랜드 · 저장 키
#   python3 dev/tests/v381/run.py <새 코드 폴더> <이전 코드 폴더>
#   · 가짜 supabase(dev/tests/v31/fake-sb.js)로 화면 6개를 열어 제목 · 로고 · 앱 색 · 보이는 글자 · 브라우저 저장 키 · 오류를 모아요
#   · 이전 코드 = 기준. 새 코드는 (1) 우리 config  (2) BRAND 없는 예전 config  (3) 공개판 중립 config 세 가지로
import asyncio, json, os, re, sys, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.async_api import async_playwright

NEW, OLD = sys.argv[1], sys.argv[2]
FAKE = os.path.join(NEW, "dev/tests/v31/fake-sb.js")
CHROME = os.popen("ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome | head -1").read().strip()
PAGES = ["index.html", "login.html", "apply.html", "share.html?t=abc", "me.html#home", "me.html#worship", "admin.html#dashboard", "admin.html#settings"]

def serve(root, port):
    h = functools.partial(SimpleHTTPRequestHandler, directory=root)
    class H(SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(H, directory=root)
    s = ThreadingHTTPServer(("127.0.0.1", port), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()

FIX = """window.FIX = { user: { id: "u-lead", email: "lead@x.com" }, rpc: {}, tables: {
  members: [{ id: "u-lead", name: "테스트", email: "lead@x.com", role: "admin", status: "active", is_active: true, is_owner: true,
              main_position: "leader", must_change_password: false }],
  positions: [{ code: "leader", name: "인도자", kind: "leader", max_count: 1, sort_order: 1 }],
  team_settings: [{ id: 1 }] } };"""

NEUTRAL_CFG = """window.APP_CONFIG = { SUPABASE_URL: "http://x", SUPABASE_ANON_KEY: "k", TEAM_NAME: "새빛교회 찬양팀",
  BRAND: { name: "새빛 찬양팀", short: "새빛", color: "#18181B", storagePrefix: "saebit" } };"""

def strip_brand(js):   # 예전 config — BRAND 블록을 뺀 것
    return re.sub(r"\n\s*// v38\.1.*?\n\s*BRAND: \{.*?\n\s*\},", "", js, flags=re.S)

async def run(p, root, port, cfg=None):
    b = await p.chromium.launch(executable_path=CHROME)
    out = {}
    for path in PAGES:
        ctx = await b.new_context(viewport={"width": 1280, "height": 900})
        await ctx.add_init_script(FIX)
        fake = open(FAKE, encoding="utf-8").read()
        await ctx.route(re.compile(r".*supabase-js@2.*"), lambda r: r.fulfill(body=fake, content_type="text/javascript"))
        await ctx.route(re.compile(r".*(cdn\.jsdelivr|fonts\.|cdnjs|unpkg|googleapis).*"), lambda r: r.fulfill(body="", status=200) if "supabase" not in r.request.url else r.fallback())
        if cfg is not None:
            await ctx.route(re.compile(r".*/assets/config\.js.*"), lambda r: r.fulfill(body=cfg, content_type="text/javascript"))
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
        await pg.goto(f"http://127.0.0.1:{port}/{path}")
        await pg.wait_for_timeout(2500)
        info = await pg.evaluate("""() => ({
          title: document.title,
          appTitle: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content || null,
          theme: document.querySelector('meta[name="theme-color"]')?.content || null,
          logos: [...document.querySelectorAll('header img, .ad-logo img, a > img, img[data-brand-logo], .brand-text')].filter(e => /logo|brand/.test(e.outerHTML)).map(e => e.tagName === 'IMG' ? 'img:' + e.getAttribute('src') + '|' + e.alt : 'text:' + e.textContent),
          keys: Object.keys(localStorage).sort(),
          pole2Text: (document.body.innerText.match(/○○|○○/g) || []).length,
        })""")
        info["errs"] = errs
        out[path] = info
        await ctx.close()
    await b.close()
    return out

async def main():
    serve(OLD, 8811); serve(NEW, 8812)
    ours = open(os.path.join(NEW, "assets/config.js"), encoding="utf-8").read()
    async with async_playwright() as p:
        base = await run(p, OLD, 8811)
        new_ours = await run(p, NEW, 8812)
        new_old = await run(p, NEW, 8812, strip_brand(ours))
        new_neu = await run(p, NEW, 8812, NEUTRAL_CFG)
    fails = []
    def chk(c, msg):
        if not c: fails.append(msg)
    for path in PAGES:
        b0, a, o, n = base[path], new_ours[path], new_old[path], new_neu[path]
        for name, x in (("우리", a), ("예전config", o)):
            for k in ("title", "appTitle", "theme", "logos", "keys", "pole2Text"):
                chk(x[k] == b0[k], f"{path} [{name}] {k}: 전 {b0[k]} → 후 {x[k]}")
            chk(len(x["errs"]) <= len(b0["errs"]), f"{path} [{name}] 오류 늘어남: {x['errs']} (전 {b0['errs']})")
        chk("○○" not in n["title"] and "새빛" in n["title"], f"{path} [중립] 제목: {n['title']}")
        chk(n["appTitle"] in (None, "새빛 찬양팀", "예배 콘티"), f"{path} [중립] 앱 이름: {n['appTitle']}")
        chk(n["theme"] in (None, "#18181B"), f"{path} [중립] 앱 색: {n['theme']}")
        chk(all(l.startswith("text:새빛") for l in n["logos"]), f"{path} [중립] 로고: {n['logos']}")
        chk(all(k.startswith("saebit") or not k.startswith("pole2") for k in n["keys"]), f"{path} [중립] 저장 키: {n['keys']}")
        chk(n["pole2Text"] == 0, f"{path} [중립] 화면에 ○○/○○ 글자 {n['pole2Text']}개")
        chk(len(n["errs"]) <= len(b0["errs"]), f"{path} [중립] 오류 늘어남: {n['errs']}")
    print(json.dumps({"base": base, "neutral": new_neu}, ensure_ascii=False, indent=1)[:6000])
    print("\n실패", len(fails)); [print(" -", f) for f in fails]
    sys.exit(1 if fails else 0)

asyncio.run(main())
