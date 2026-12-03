# 4.3.3.7 시험 — 기도제목 중보기도방 공유: 새 단추 · 칩 크기(390 · 1280) · 폼 기본값 · 올릴 때 share 값 · 문구 복사
#   python3 dev/tests/v42/run23.py <새 코드> <이전 코드>   (run19 데이터 · 화면 비교는 run19가 해요)
import asyncio, os, sys, json
NEW = sys.argv[1]
src = open(os.path.join(NEW, "dev/tests/v42/run19.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, sys.argv[2], "/tmp/v4337"]
G = {"__name__": "v4337"}; exec(src, G)
check, fix_js, serve, async_playwright, CHROME, open_with, fx, rpc, PRODS = (G[k] for k in ["check", "fix_js", "serve", "async_playwright", "CHROME", "open_with", "fx", "rpc", "PRODS"])
GG = G["GG"]
SZ = 'el => { const r = el.getBoundingClientRect(), c = getComputedStyle(el); return [Math.round(r.height), c.fontSize, c.fontWeight] }'
async def main():
    serve(NEW, 8965)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch()
        t = fx(); uid = "u-lead"
        for w in (390, 1280):
            e = []
            ctx, pg = await open_with(b, 8965, "me.html#pray", w, fix_js(t, uid) + rpc(uid), e, PRODS)
            await pg.wait_for_timeout(1500)
            ls = await pg.query_selector_all(".pc-share .linkbtn")
            check(len(ls) == 1, f"@{w} 내 기도제목에만 공유 바꾸기 ({len(ls)}개)")
            for el in ls:
                h, fs, fw = await el.evaluate(SZ)
                check(fs == "12px" and fw == "500", f"@{w} 공유 글자 단추 글자 {fs} · {fw} = 12px · 500")
            await pg.click("#pNew"); await pg.wait_for_timeout(500)
            for el in await pg.query_selector_all("#pForm [data-share] button"):
                h, fs, fw = await el.evaluate(SZ); pr = await el.get_attribute("aria-pressed")
                check(h == 36 and fs == "12px" and fw == ("600" if pr == "true" else "500"), f"@{w} 폼 공유 칩 {h} · {fs} · {fw} (눌림 {pr})")
            pr = [await x.get_attribute("aria-pressed") for x in await pg.query_selector_all("#pForm [data-share] button")]
            check(pr == ["true", "false"], f"@{w} 폼 기본 = 공유해도 돼요 {pr}")
            await pg.click("#pForm [data-share] [data-v='0']"); await pg.fill("#pForm [data-body]", "시험 기도")
            await pg.evaluate("""() => { window.__ins = null; const f = window.sb.from.bind(window.sb); window.sb.from = (t) => { const q = f(t); if (t === 'prayers') { const i = q.insert.bind(q); q.insert = (rows) => { window.__ins = rows; return i(rows); }; } return q; }; }""")
            await pg.click("#pSubmit"); await pg.wait_for_timeout(800)
            ins = await pg.evaluate("window.__ins")
            check(bool(ins) and ins[0].get("share") is False, f"@{w} 올릴 때 share = 고른 값(false) {ins}")
            check(not e, f"@{w} 팀원 페이지 오류 없음 {e}")
            await ctx.close()
            # 관리
            e = []
            t2 = fx(); rows = json.loads(rpc(uid).split("Object.assign(window.FIX.rpc, ")[1][:-2])["prayer_rows"]
            for i, r in enumerate(rows): r["share"] = i != 1; r["anon"] = i == 2
            extra = "Object.assign(window.FIX.rpc, %s);" % json.dumps({"prayer_rows": rows}, ensure_ascii=False)
            ctx, pg = await open_with(b, 8965, "admin.html#sharing", w, fix_js(t2, uid) + rpc(uid) + extra, e, PRODS)
            await pg.wait_for_timeout(1500)
            for el in await pg.query_selector_all("[data-sh=share] button"):
                h, fs, fw = await el.evaluate(SZ); pr = await el.get_attribute("aria-pressed")
                check(h == 36 and fs == "12px" and fw == ("600" if pr == "true" else "500"), f"@{w} 관리 중보기도방 칩 {h} · {fs} · {fw}")
            h, fs, fw = await (await pg.query_selector("#shRoom")).evaluate(SZ)
            check(h == 32 and fs == "12px" and fw == "500", f"@{w} 중보기도방 문구 복사 단추 {h} · {fs} · {fw} = 32 · 12px · 500")
            await pg.evaluate("() => { window.__copy = null; window.copyText = async (s) => { window.__copy = s; return true; }; }")
            await pg.click("#shRoom"); await pg.wait_for_timeout(300)
            txt = await pg.evaluate("window.__copy") or ""
            names = [r["body"] for r in rows]
            check(names[0] in txt and names[1] not in txt and names[2] in txt and "• 익명" in txt and "주간" in txt.splitlines()[0], f"@{w} 문구 = 공유함만 · 익명은 '익명' · 주간 제목\n{txt}")
            await pg.click("[data-sh=share] [data-v=off]"); await pg.wait_for_timeout(800)
            n = len(await pg.query_selector_all(".sh-row"))
            check(n == 1, f"@{w} '공유 안 함' 거르기 = 1개 ({n})")
            check(not e, f"@{w} 관리 페이지 오류 없음 {e}")
            await ctx.close()
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
