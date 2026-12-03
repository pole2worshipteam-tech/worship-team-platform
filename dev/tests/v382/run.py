# v38.2 시험 — 색 토큰화 (실제 서버 없이, 가짜 supabase)
#   python3 dev/tests/v382/run.py <새 코드> <이전 코드> [출력 폴더]
#   1) 우리 config: 화면마다 전체 스크린샷을 이전 코드와 픽셀 단위로 비교 → 달라진 픽셀 0이어야 해요
#   2) 다른 브랜드 3가지(중립 · 초록 · 주황)로 같은 화면을 찍어 두고, 보라 기운이 남았는지 숫자로 봐요
import asyncio, os, re, sys, threading, functools, json
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.async_api import async_playwright
from PIL import Image, ImageChops

NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v382"
os.makedirs(OUT, exist_ok=True)
CHROME = os.popen("ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome | head -1").read().strip()
FIX = open(os.path.join(NEW, "dev/tests/v381/run.py"), encoding="utf-8").read().split('FIX = """')[1].split('"""')[0]
FAKE = open(os.path.join(NEW, "dev/tests/v31/fake-sb.js"), encoding="utf-8").read()
PAGES = [("index.html", 390), ("login.html", 390), ("apply.html", 390), ("share.html?t=abc", 390),
         ("me.html#home", 390), ("me.html#worship", 390), ("me.html#serve", 390), ("me.html#me", 390), ("me.html#home", 1280),
         ("admin.html#dashboard", 1280), ("admin.html#members", 1280), ("admin.html#schedule", 1280), ("admin.html#attendance", 1280),
         ("admin.html#conti", 1280), ("admin.html#history", 1280), ("admin.html#forecast", 1280), ("admin.html#notify", 1280),
         ("admin.html#settings", 1280), ("admin.html#dashboard", 390), ("dev/tests/v31/tabs.html", 390)]
BRANDS = {"neutral": "#18181B", "green": "#0F6B4F", "orange": "#C2410C"}

def serve(root, port):
    class H(SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = ThreadingHTTPServer(("127.0.0.1", port), functools.partial(H, directory=root))
    threading.Thread(target=s.serve_forever, daemon=True).start()

def cfg(color):
    return ('window.APP_CONFIG={SUPABASE_URL:"http://x",SUPABASE_ANON_KEY:"k",TEAM_NAME:"새빛교회 찬양팀",'
            f'BRAND:{{name:"새빛 찬양팀",short:"새빛",color:"{color}",storagePrefix:"saebit"}}}};')

async def shoot(b, port, tag, conf=None):
    files = []
    for i, (path, w) in enumerate(PAGES):
        ctx = await b.new_context(viewport={"width": w, "height": 900}, reduced_motion="reduce")
        await ctx.add_init_script(FIX)
        # 업데이트 안내 서랍은 가려요 (예전 · 새 코드 모두 같은 조건)
        await ctx.add_init_script("(() => { const g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return /news\\./.test(String(k)) ? '999' : g.call(this, k); }; })()")
        await ctx.route(re.compile(r".*supabase-js@2.*"), lambda r: r.fulfill(body=FAKE, content_type="text/javascript"))
        await ctx.route(re.compile(r".*(cdn\.jsdelivr|fonts\.|cdnjs|unpkg).*"), lambda r: r.fulfill(body="", status=200) if "supabase" not in r.request.url else r.fallback())
        if conf: await ctx.route(re.compile(r".*/assets/config\.js.*"), lambda r: r.fulfill(body=conf, content_type="text/javascript"))
        pg = await ctx.new_page()
        await pg.goto(f"http://127.0.0.1:{port}/{path}")
        await pg.wait_for_timeout(2200)
        await pg.add_style_tag(content="*{caret-color:transparent!important;animation:none!important;transition:none!important}")
        f = f"{OUT}/{tag}_{i:02d}.png"
        await pg.screenshot(path=f, full_page=True)
        files.append(f); await ctx.close()
    return files

def purple_px(f):   # 보라 기운이 도는 픽셀 수 (채도 있고 색상이 보라 쪽)
    im = Image.open(f).convert("RGB").resize((200, 200)); n = 0
    import colorsys
    for r, g, bb in im.getdata():
        H, L, S = colorsys.rgb_to_hls(r / 255, g / 255, bb / 255)
        if S > 0.15 and 0.68 < H < 0.85 and 0.08 < L < 0.97: n += 1
    return n

async def main():
    serve(OLD, 8831); serve(NEW, 8832)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        old = await shoot(b, 8831, "old")
        new = await shoot(b, 8832, "new")
        others = {k: await shoot(b, 8832, k, cfg(c)) for k, c in BRANDS.items()}
        await b.close()
    fails = []
    for (path, w), a, c in zip(PAGES, old, new):
        A, C = Image.open(a).convert("RGB"), Image.open(c).convert("RGB")
        if A.size != C.size: fails.append(f"{path} @{w}: 크기 다름 {A.size} → {C.size}"); continue
        D = ImageChops.difference(A, C); bbox = D.getbbox()
        # 글자 · 둥근 모서리 경계의 안티에일리어싱(채널 4 이하, 50픽셀 미만)은 같은 화면으로 봐요
        if bbox and (max(hi for _, hi in D.getextrema()) > 4 or sum(1 for v in D.convert("L").getdata() if v) >= 50):
            d = ImageChops.difference(A, C).convert("L").point(lambda v: 255 if v else 0)
            fails.append(f"{path} @{w}: 달라진 픽셀 {sum(1 for v in d.getdata() if v)}개, 영역 {bbox}")
    report = {k: [purple_px(f) for f in fs] for k, fs in others.items()}
    report["pole2"] = [purple_px(f) for f in new]
    print("보라 기운 픽셀(200×200으로 줄여 셈) — 화면별:")
    for k, v in report.items(): print(f"  {k:8s}", v)
    for k in BRANDS:
        if any(x > 40 for i, x in enumerate(report[k]) if "dev/" not in PAGES[i][0]): fails.append(f"[{k}] 보라 기운이 남은 화면: {[PAGES[i][0] for i, x in enumerate(report[k]) if x > 40]}")
    print("\n실패", len(fails)); [print(" -", f) for f in fails]
    sys.exit(1 if fails else 0)

asyncio.run(main())
