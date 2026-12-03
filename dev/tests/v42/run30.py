# 4.3.4.5 크기 맞추기 시험 — 고친 단추 · 입력칸을 실제 화면 CSS로 재요 (휴대폰 390 · 넓은 화면 1280)
#   python3 dev/tests/v42/run30.py <새 코드> [이전 코드는 안 씀]
#   화면 전체 점검은 size30.py(눌러서 나오는 서랍 · 창까지): DEEP=390,1280 python3 dev/tests/v42/size30.py <코드>
import asyncio, os, sys
NEW = sys.argv[1]
src = open(os.path.join(NEW, "dev/tests/v42/run18.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, NEW, "/tmp/run30"]
G = {"__name__": "run30"}; exec(src, G)
serve, async_playwright, CHROME, fixture, G6 = (G[k] for k in ["serve", "async_playwright", "CHROME", "fixture", "G6"])
open_with, fix_js = G6["open_with"], G6["fix_js"]
ok = bad = 0
def check(c, m):
    global ok, bad
    if c: ok += 1; print("  ok ", m)
    else: bad += 1; print("  BAD", m)

PROBE = r"""() => {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:360px;background:#fff;z-index:99999;padding:20px';
  box.innerHTML = `<div class="reason"><div class="chips"><button type="button" id="p1" aria-pressed="false">직장</button><button type="button" id="p2" aria-pressed="true">건강</button></div>
      <div class="x-row x-wrap x-g6"><input type="text" id="p3" style="flex:1 1 180px"><button type="button" class="btn btn-primary btn-sm" id="p4">저장</button></div></div>
    <p style="margin:20px 0"><span>싱어 · <button type="button" class="rs" id="p5">결석: 건강</button></span></p>
    <p style="margin:20px 0"><button type="button" class="u-lnk" id="p6">모두</button></p>
    <div class="xp-sheet"><div class="u-seg xp-seg"><button type="button" id="p7">PDF</button><button type="button">이미지</button></div></div>
    <span class="fo-mv"><button type="button" id="p8">↑</button></span>
    <div class="modal cp-modal"><div class="modal-head"><b>카톡으로 복사</b><button type="button" class="ce-x" id="p9">x</button></div></div>
    <div class="prerep-form"><div class="chips2"><button type="button" id="p10">직장</button></div></div>`;
  document.body.appendChild(box);
  const m = (id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(), s = getComputedStyle(e);
    const hit = (dy) => document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2 + dy) === e;
    let span = 0; for (let d = -30; d <= 30; d++) if (hit(d)) span++;
    return { h: Math.round(r.height * 10) / 10, fs: parseFloat(s.fontSize), fw: +s.fontWeight, hit: span }; };
  return new Promise((ok) => setTimeout(() => { const out = {}; for (let i = 1; i <= 10; i++) out['p' + i] = m('p' + i); ok(out); }, 700));   // 창이 열리는 움직임(크기 0.98 → 1)이 끝난 뒤
}"""

async def main():
    serve(NEW, 8993)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        for w in (390, 1280):
            print(f"@{w}")
            ctx, pg = await open_with(b, 8993, "admin.html#attendance", w, fix_js(fixture()), [], None)
            await pg.wait_for_timeout(800)
            r = await pg.evaluate(PROBE); await ctx.close()
            def eq(k, h, fs, fw, name): x = r[k]; check((x["h"], x["fs"], x["fw"]) == (h, fs, fw), f"{name} {h} · {fs} · {fw} — {x}")
            eq("p1", 36, 12, 500, "출석 결석 사유 칩")
            eq("p2", 36, 12, 600, "결석 사유 칩(고른 것)")
            eq("p3", 34, 14, 400, "결석 사유 직접 입력칸")
            eq("p4", 32, 12, 500, "결석 사유 저장(줄 안 단추)")
            check(r["p5"]["fs"] == 12 and r["p5"]["fw"] == 500 and r["p5"]["hit"] >= 32, f"'결석: 사유' 글자 단추 12 · 500 · 누르는 범위 32 이상 — {r['p5']}")
            check(r["p6"]["fs"] == 12 and r["p6"]["fw"] == 500 and r["p6"]["hit"] >= 32, f"악보 받기 '모두' 글자 단추 12 · 500 · 누르는 범위 32 이상 — {r['p6']}")
            check(r["p7"]["h"] in (32, 34) and r["p7"]["fs"] == 14 and r["p7"]["fw"] == 500, f"악보 받기 형식 세그먼트 32/34 · 14 · 500 — {r['p7']}")
            eq("p8", 32, 14, 500, "예배 순서 ↑↓ 키 단추")
            check(r["p9"]["h"] == 40, f"카톡으로 복사 닫기 아이콘 단추 40 — {r['p9']}")
            eq("p10", 36, 12, 500, "미리 알림 사유 칩")
        await b.close()
    print(f"결과: ok {ok} · BAD {bad}")
asyncio.run(main())
