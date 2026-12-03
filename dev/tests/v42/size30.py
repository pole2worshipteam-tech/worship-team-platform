# 4.3.4.5 크기 규칙 점검 — 찬양 · 팀 운영 · 소통 화면의 단추 · 입력칸을 휴대폰(390) · 넓은 화면(1280)에서 재서 표와 다른 것을 적어요
#   python3 dev/tests/v42/size30.py <코드> [출력 json]
#   표(CLAUDE.md 크기 규칙): 주 행동 36·14·500 · 줄 안 단추 32·12·500 · 칩 36·12·500(600) · 세그먼트 32/34·14·500 · 키 단추 32·14·500(600)
#                          상태 단추 28·12·500 · 글자 단추 12·500 · 입력칸 34·14·400 · 아이콘 단추 40/44
#   예외: 악보 보기(.cv-viewer) · 필기 막대 · 백업찬양 진행 큰 단추(.bk-go .bk-codein .bk-tile .bk-prow) · 메트로놈 · 페달 · 곡 줄 ▶(.u-icr 36)
import asyncio, os, sys, json
NEW = sys.argv[1]
OUTF = sys.argv[2] if len(sys.argv) > 2 else "/tmp/size30.json"
src = open(os.path.join(NEW, "dev/tests/v42/run18.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, NEW, "/tmp/size30"]
G = {"__name__": "size30"}; exec(src, G)
serve, async_playwright, CHROME, fixture, G6 = (G[k] for k in ["serve", "async_playwright", "CHROME", "fixture", "G6"])
open_with, fix_js = G6["open_with"], G6["fix_js"]
if os.environ.get("FIX13"):   # 콘티 · 곡이 있는 데이터(run13)로 찬양 화면을 더 깊게
    s13 = open(os.path.join(NEW, "dev/tests/v42/run13.py"), encoding="utf-8").read(); s13 = s13[:s13.rindex("asyncio.run(main())")]
    sys.argv = [sys.argv[0], NEW, NEW, "/tmp/size30"]; G13 = {"__name__": "s13"}; exec(s13, G13)
    fix_js = lambda _t: G13["fixture"](multi=True)[0]
    PAGES_ONLY = {"worship": ["admin.html#conti", "me.html#worship"]}
elif os.environ.get("ONLY"): PAGES_ONLY = {"sel": os.environ["ONLY"].split(",")}
else: PAGES_ONLY = None

PAGES = {
    "worship": ["admin.html#conti", "admin.html#songs", "admin.html#history", "admin.html#settings/worship", "admin.html#sharing", "me.html#worship"],
    "ops": ["admin.html#schedule", "admin.html#respond", "admin.html#ministry/7", "admin.html#lineup", "admin.html#attendance", "admin.html#settings/ops",
            "me.html#respond", "me.html#lineup", "me.html#serve", "me.html#practice/1"],
    "comm": ["admin.html#notify", "admin.html#settings/comm", "admin.html#settings/notify", "me.html#pray", "me.html#alerts", "me.html#home"],
}
MEASURE = r"""() => {
  const EXC = '.cv-viewer, .bk-go, .bk-codein, .bk-tile, .bk-prow, .metro, .pedal, [class*="metro"], [class*="pedal"], .bottomnav, .tabbar, nav.bn, .u-icr';
  const out = [];
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  for (const e of document.querySelectorAll('button, a.btn, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), select, textarea')) {
    if (!vis(e) || e.closest(EXC)) continue;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    out.push({ tag: e.tagName.toLowerCase(), type: e.type || '', cls: (e.className && e.className.baseVal === undefined ? e.className : '') || '', id: e.id || '',
      par: (e.parentElement?.className || '').toString().slice(0, 40), txt: (e.innerText || e.placeholder || e.getAttribute('aria-label') || '').trim().slice(0, 24),
      h: Math.round(r.height * 10) / 10, w: Math.round(r.width), fs: parseFloat(s.fontSize), fw: +s.fontWeight });
  }
  return out;
}"""

def kind_ok(x):
    h, fs, fw = x["h"], x["fs"], x["fw"]
    if x["tag"] in ("input", "select"): return (h, fs, fw) == (34, 14, 400)
    if x["tag"] == "textarea": return fs == 14 and fw == 400
    c = " " + x["cls"] + " "
    if " linkbtn " in c: return fs == 12 and fw == 500
    ok = [(36, 14, 500), (32, 12, 500), (36, 12, 500), (36, 12, 600), (32, 14, 500), (34, 14, 500), (32, 14, 600), (28, 12, 500)]
    if (h, fs, fw) in ok: return True
    if h in (40, 44) and not x["txt"]: return True   # 아이콘 단추
    return False

SHELL = ".ad-rail, .ad-tabin, .ad-mtop, .ad-phd, .tabbar, .m-top, header"
LIST_BTN = r"""(shell) => [...document.querySelectorAll('button, a.btn')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest(shell) && !e.disabled; })
  .map((e, i) => i)"""
CLICK_N = r"""([shell, n]) => { const xs = [...document.querySelectorAll('button, a.btn')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest(shell) && !e.disabled; });
  const e = xs[n]; if (!e) return null; const t = (e.innerText || e.getAttribute('aria-label') || e.title || '').trim().slice(0, 30); window.__before = new Set(document.querySelectorAll('button, a.btn, input, select, textarea')); e.click(); return t; }"""
MEASURE_NEW = MEASURE.replace("for (const e of document.querySelectorAll('button, a.btn, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), select, textarea')) {",
  "for (const e of document.querySelectorAll('button, a.btn, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), select, textarea')) { if (window.__before && window.__before.has(e)) continue;")

async def deep(b, port, path, w):
    found = {}
    ctx, pg = await open_with(b, port, path, w, fix_js(fixture()), [], None)
    await pg.wait_for_timeout(700)
    n = len(await pg.evaluate(LIST_BTN, SHELL)); await ctx.close()
    for i in range(min(n, 60)):
        ctx, pg = await open_with(b, port, path, w, fix_js(fixture()), [], None)
        pg.on("dialog", lambda d: asyncio.ensure_future(d.dismiss()))
        await pg.wait_for_timeout(600)
        try:
            t = await pg.evaluate(CLICK_N, [SHELL, i])
            await pg.wait_for_timeout(500)
            xs = await pg.evaluate(MEASURE_NEW) if t is not None else []
        except Exception as ex:
            xs, t = [], f"(오류 {ex.__class__.__name__})"
        await ctx.close()
        for x in xs:
            if not kind_ok(x): found.setdefault((x["tag"], x["cls"][:40], x["h"], x["fs"], x["fw"], x["txt"][:20]), set()).add(t)
    return found

async def main():
    if os.environ.get("DEEP"):
        serve(NEW, 8992); out = {}
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME)
            for prod, pages in (PAGES_ONLY or PAGES).items():
                for path in pages:
                    for w in [int(x) for x in os.environ["DEEP"].split(",")]:
                        f = await deep(b, 8992, path, w)
                        print(f"{prod:8} {path:30} @{w:<4} 눌러서 새로 나온 것 중 표와 다름 {len(f)}", flush=True)
                        for k, v in f.items(): print("     ", k, "←", sorted(v)[:3], flush=True)
                        out[f"{path} @{w}"] = [[list(k), sorted(v)] for k, v in f.items()]
            await b.close()
        json.dump(out, open(OUTF, "w"), ensure_ascii=False, indent=1); return
    serve(NEW, 8991)
    res = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        for prod, pages in PAGES.items():
            for path in pages:
                for w in (390, 1280):
                    e = []
                    ctx, pg = await open_with(b, 8991, path, w, fix_js(fixture()), e, None)
                    await pg.wait_for_timeout(700)
                    xs = await pg.evaluate(MEASURE)
                    await ctx.close()
                    bad = [x for x in xs if not kind_ok(x)]
                    res[f"{path} @{w}"] = {"prod": prod, "n": len(xs), "bad": bad}
                    print(f"{prod:8} {path:30} @{w:<4} 잰 것 {len(xs):3} · 표와 다름 {len(bad)}")
        await b.close()
    json.dump(res, open(OUTF, "w"), ensure_ascii=False, indent=1)
asyncio.run(main())
