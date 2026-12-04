# 4.5.2.2 소개 페이지 화면 사진 — 모은 사이트(dev/pages/build.sh)를 열고 landing/shots.json에 적힌 데모 화면을 찍어요
#   python3 dev/pages/shoot.py <사이트 폴더> [--local]
#   GitHub Actions(빌더 사이트)에서 배포 직전에 돌아요 → <사이트>/landing/shots/<id>.png
#   --local: 이 저장소 시험 환경용 — PGlite를 dev/demo/node_modules에서 · config.js를 config.example.js로 줘요(우리 config.js는 DEMO: false라서)
#   바깥 주소(유튜브 등)는 빈 응답 · 앱 글꼴(Pretendard)만 받아요 — 사진마다 같은 모습이 나오게
import asyncio, json, os, re, sys, functools, threading, http.server
from playwright.async_api import async_playwright

SITE = os.path.abspath(sys.argv[1]); LOCAL = "--local" in sys.argv
R = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
CFG = json.load(open(os.path.join(SITE, "landing/shots.json"), encoding="utf-8"))
OUT = os.path.join(SITE, "landing/shots"); os.makedirs(OUT, exist_ok=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=SITE))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s.server_address[1]

PG = os.path.join(R, "dev/demo/node_modules/@electric-sql/pglite/dist/")
async def _pgl(route):
    p = PG + route.request.url.split("/dist/", 1)[1].split("?")[0]
    ct = "application/wasm" if p.endswith(".wasm") else "text/javascript" if p.endswith(".js") else "application/octet-stream"
    with open(p, "rb") as f: await route.fulfill(body=f.read(), content_type=ct, headers={"Access-Control-Allow-Origin": "*"})

READY = """() => { try { if (document.readyState !== 'complete') return false;
  return !!(document.querySelector('#adRailAreas [data-area]') || document.querySelector('#tabbar button')); } catch (e) { return false; } }"""
HIDE = "<style>#demoBadge, .toast, #adToast, .ad-toast { display: none !important; } *, *::before, *::after { caret-color: transparent !important; }</style>"

async def main():
    port = serve(); U = f"http://127.0.0.1:{port}"
    bad = []
    async with async_playwright() as p:
        exe = os.popen("ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1").read().strip() if LOCAL else None
        b = await p.chromium.launch(**({"executable_path": exe} if exe else {}))
        for dk, dv in CFG["devices"].items():
            shots = [s for s in CFG["shots"] if s["device"] == dk]
            if not shots: continue
            ctx = await b.new_context(viewport={"width": dv["w"], "height": dv["h"]}, device_scale_factor=dv.get("scale", 1), reduced_motion="reduce",
                                      locale="ko-KR", timezone_id="Asia/Seoul", is_mobile=dk == "phone" or bool(dv.get("touch")), has_touch=dk == "phone" or bool(dv.get("touch")))   # 4.5.5 태블릿(touch)도
            # 앱 글꼴(Pretendard, jsDelivr)은 받아요 — 팀원이 보는 화면과 같게. --local은 이 환경이 jsDelivr에 못 가서 시스템 글꼴로
            keep = r"(?!cdn\.jsdelivr\.net/npm/@electric-sql/pglite@)" + ("" if LOCAL else r"(?!cdn\.jsdelivr\.net/gh/orioncactus/pretendard@)")
            await ctx.route(re.compile(r"https?://(?!127\.0\.0\.1)" + keep + r".*"), lambda r: r.fulfill(body="", status=200))
            if LOCAL:
                ex = open(os.path.join(R, "assets/config.example.js"), encoding="utf-8").read()
                await ctx.route(re.compile(r".*/assets/config\.js.*"), lambda r: r.fulfill(body=ex, content_type="text/javascript"))
                await ctx.route(re.compile(r".*cdn\.jsdelivr\.net/npm/@electric-sql/pglite@.*"), _pgl)
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
            for s in shots:
                url = f"{U}/{s['page']}?demo=1&as={s['as']}#{s['hash']}"
                try:
                    await pg.goto(url); await pg.wait_for_function(READY, timeout=180000)
                    await pg.add_style_tag(content=HIDE[7:-8])
                    await pg.evaluate("document.fonts.ready.then(() => 0)")
                    await pg.wait_for_timeout(3000)
                    await pg.evaluate("window.scrollTo(0, 0)")
                    path = os.path.join(OUT, s["id"] + ".png")
                    await pg.screenshot(path=path)
                    print("ok  ", s["id"], os.path.getsize(path) // 1024, "KB")
                except Exception as e:
                    bad.append(s["id"]); print("BAD ", s["id"], str(e)[:200])
            demo_errs = await pg.evaluate("(window.__DEMO_ERRORS || []).map((e) => e.what + ' → ' + e.message)")
            if errs or demo_errs: print("오류", dk, errs, demo_errs)
            await ctx.close()
        await b.close()
    print(f"사진 {len(CFG['shots']) - len(bad)} · 실패 {len(bad)}")
    sys.exit(1 if bad else 0)
asyncio.run(main())
