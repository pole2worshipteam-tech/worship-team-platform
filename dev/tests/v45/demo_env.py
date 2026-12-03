# 4.5.1 데모 시험 공통 — 저장소를 로컬 서버로 · PGlite(CDN 주소)는 dev/demo/node_modules 파일로 대신 · 다른 바깥 주소는 빈 응답(다른 시험과 같게)
import os, re, sys, subprocess, threading, http.server, functools
R = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
PG = os.path.join(R, "dev/demo/node_modules/@electric-sql/pglite/dist/")
CHROME = os.popen("ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome | head -1").read().strip()
if not os.path.isdir(PG): sys.exit("먼저: cd dev/demo && npm i  (PGlite 시험용)")
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve(root=R, port=0):
    h = functools.partial(Quiet, directory=root)
    s = http.server.ThreadingHTTPServer(("127.0.0.1", port), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s.server_address[1]
async def _pgl(route):
    p = PG + route.request.url.split("/dist/", 1)[1].split("?")[0]
    ct = "application/wasm" if p.endswith(".wasm") else "text/javascript" if p.endswith(".js") else "application/octet-stream"
    with open(p, "rb") as f: await route.fulfill(body=f.read(), content_type=ct, headers={"Access-Control-Allow-Origin": "*"})
async def open_ctx(b, w, h=900, real_config=False):
    # 우리 config.js는 DEMO: false(팀원 사이트) → 시험은 공개판처럼 config.example.js를 config.js로 줘요
    ctx = await b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce")
    if not real_config:
        ex = open(os.path.join(R, "assets/config.example.js"), encoding="utf-8").read()
        await ctx.route(re.compile(r".*/assets/config\.js.*"), lambda r: r.fulfill(body=ex, content_type="text/javascript"))
    await ctx.route(re.compile(r"https?://(?!127\.0\.0\.1)(?!cdn\.jsdelivr\.net/npm/@electric-sql/pglite@).*"), lambda r: r.fulfill(body="", status=200))
    await ctx.route(re.compile(r".*cdn\.jsdelivr\.net/npm/@electric-sql/pglite@.*"), _pgl)
    return ctx, []
