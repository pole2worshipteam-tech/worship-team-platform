# 4.3.3.8.3 시험 — 팀원 콘티 '재생목록 열기' (run13 데이터 · 가짜 supabase)
#   python3 dev/tests/v42/run24.py <새 코드> <이전 코드>
#   재생목록이 있으면: 악보 받기 아래 줄 · 주소 · 새 창 · 크기(32 · 12 · 500) · 밑줄 없음 / 없으면 줄 없음 · 화면 이전과 같음 / 카톡 문구에 재생목록 줄
import asyncio, os, sys, json
NEW, OLD = sys.argv[1], sys.argv[2]
src = open(os.path.join(NEW, "dev/tests/v42/run13.py"), encoding="utf-8").read()
src = src[:src.rindex("async def main")]
sys.argv = [sys.argv[0], NEW, OLD, "/tmp/v43383"]
G = {"__name__": "v43383"}; exec(src, G)
serve, async_playwright, CHROME, fixture, opened, pxdiff, check = (G[k] for k in ["serve", "async_playwright", "CHROME", "fixture", "opened", "pxdiff", "check"])
PL = "PLabcdefghijklmnop"
async def main():
    serve(OLD, 8891); serve(NEW, 8892)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        errs = []
        fx, S = fixture()
        with_pl = fx + "window.FIX.tables.setlists = [{ id: 9, status: 'published', playlist_id: '%s' }];" % PL
        no_pl = fx + "window.FIX.tables.setlists = [{ id: 9, status: 'published', playlist_id: null }];"
        for w in (390, 1280):
            files = []
            for port in (8891, 8892):
                ctx, pg = await opened(b, port, "me.html#worship", w, no_pl, errs); await pg.wait_for_timeout(800)
                f = f"/tmp/v43383/no_{port}_{w}.png"; await pg.screenshot(path=f, full_page=True); files.append(f); await ctx.close()
            check(pxdiff(*files) == 0, f"@{w} 재생목록이 없으면 화면 이전과 같음 ({pxdiff(*files)})")
            ctx, pg = await opened(b, 8892, "me.html#worship", w, with_pl, errs); await pg.wait_for_timeout(900)
            a = await pg.query_selector(".cvw-pl a")
            check(bool(a), f"@{w} 재생목록 줄 있음")
            if a:
                href, tgt = await a.get_attribute("href"), await a.get_attribute("target")
                check(href == f"https://www.youtube.com/playlist?list={PL}" and tgt == "_blank", f"@{w} 주소 · 새 창 {href} {tgt}")
                h, fs, fw, td = await a.evaluate("el => { const r = el.getBoundingClientRect(), c = getComputedStyle(el); return [Math.round(r.height), c.fontSize, c.fontWeight, c.textDecorationLine] }")
                check(h == 32 and fs == "12px" and fw == "500" and td == "none", f"@{w} 크기 {h} · {fs} · {fw} · 밑줄 {td} = 32 · 12px · 500 · none")
                order = await pg.evaluate("[...document.querySelectorAll('.cvw-conti .cvw-act')].map((x) => x.className.includes('cvw-pl') ? 'pl' : x.className.includes('cvw-xp') ? 'xp' : 'other')")
                check(order[:2] == ["xp", "pl"], f"@{w} 악보 받기 바로 아래 {order}")
                await pg.screenshot(path=f"/tmp/v43383/pl_{w}.png", full_page=True)
            await ctx.close()
        ctx, pg = await opened(b, 8892, "me.html#worship", 390, fx, errs)
        t = await pg.evaluate("CONTI.contiText(%s, [], '%s')" % (json.dumps(S[0], ensure_ascii=False), PL))
        check(f"재생목록: https://www.youtube.com/playlist?list={PL}" in t, "카톡 문구에 재생목록 줄")
        await ctx.close()
        check(not errs, f"페이지 오류 없음 {errs[:3]}")
        await b.close()
    print(f"\n결과: ok {G['ok']} · BAD {G['bad']}"); sys.exit(1 if G["bad"] else 0)
asyncio.run(main())
