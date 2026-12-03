# 4.2.6 시험 — 제품 4개(섬김 + 모임 → 팀 운영) · 알림 제품별 · 설정 화면 크기 규칙 (가짜 supabase)
#   python3 dev/tests/v42/run6.py <새 코드> <이전 코드(4.2.5)> [출력 폴더]
#   서버 쪽은 따로: node --experimental-test-module-mocks dev/tests/v42/cron6.mjs
#   1) 전부 켬(우리 팀): 이전 코드와 픽셀 비교 — 4.2.6 크기 맞추기(ui.css 맨 끝 블록)를 뺀 사본은 0, 넣으면 바뀐 화면은 입력칸 · 칩 글자만
#      (run2.py의 '모임만 끔' · '예전 config 5개'는 제품을 합쳐서 이제 맞지 않아요 — 이 파일이 대신 봐요)
#   2) 제품 이름: 예전 목록(serve · gather) = 팀 운영 · 4개 전부
#   3) 알림 설정 목록이 켠 제품 것만 · 고른 알림이 꺼지면 첫 알림 · 마감 임박 설명
#   4) 마감 임박 '보내요 · 안 보내요' 칩 → 저장 값
#   5) 설정 화면 단추 · 입력칸 크기 (휴대폰 390 · 넓은 화면 1280)
import asyncio, os, re, sys, json, shutil, subprocess
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v426"
src = open(os.path.join(NEW, "dev/tests/v42/run2.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G2 = {"__name__": "v422base"}; exec(src, G2)
check, fix_js, serve, async_playwright, CHROME, PAGES, compare, fixture, open_with, menus, items, txt = (G2[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "PAGES", "compare", "fixture", "open_with", "menus", "items", "txt"])
G1 = G2["G1"]; calls = G1["calls"]
GG = G2["G"]["G"]
ALL24 = ["open", "minopen", "poll", "remind", "lineup", "practice", "apply", "trainee", "notice", "prayer_new", "prayer_remind", "prayer_urgent", "birthday_soon", "birthday_today",
         "conti_open", "conti_remind", "conti_up", "conti_edit", "applied_up", "backup_pick", "backup_edit", "sat_vote", "sat_decide", "proc"]
OPS = ["open", "minopen", "poll", "remind", "lineup", "practice", "sat_vote", "sat_decide"]
WOR = ["conti_open", "conti_remind", "conti_up", "conti_edit", "applied_up", "backup_pick", "backup_edit", "proc"]
PEO = ["apply", "trainee", "birthday_soon", "birthday_today"]
COM = ["remind", "notice", "prayer_new", "prayer_remind", "prayer_urgent"]
async def nset(b, P, w, products, e, kind=None):
    ctx, pg = await open_with(b, P, "admin.html#notify", w, fix_js(fixture()), e, products)
    await pg.click("button:has-text('알림 설정')"); await pg.wait_for_timeout(800)
    if kind: await pg.click(f"[data-nk={kind}]"); await pg.wait_for_timeout(500)
    return ctx, pg
async def nkinds(pg): return await pg.evaluate("[...document.querySelectorAll('.nlist [data-nk]')].map((x) => x.dataset.nk)")
MEASURE = r"""() => [...document.querySelectorAll('#content button, #content a.btn, #content input, #content select, #content textarea')].filter((e) => {
    const r = e.getBoundingClientRect(); return r.width && r.height && e.type !== 'hidden'; }).map((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e);
    let k = null; const cl = e.classList, par = e.parentElement;
    if (e.matches('input:not([type=checkbox]):not([type=radio]), select')) k = 'input';
    else if (e.matches('textarea')) k = 'textarea';
    else if (e.matches('input[type=checkbox], input[type=radio]')) k = 'checkbox';
    else if (cl.contains('btn') && cl.contains('btn-sm')) k = 'sm';
    else if (cl.contains('btn')) k = 'btn';
    else if (par.matches('.seg, .chips2')) k = 'chip';
    else if (cl.contains('varbtn')) k = 'sm';
    else if (cl.contains('lu-x')) k = 'lux';
    return { k, h: Math.round(r.height * 10) / 10, fs: c.fontSize, fw: c.fontWeight, id: e.id, t: (e.innerText || e.value || '').trim().slice(0, 16), pressed: e.getAttribute('aria-pressed'),
      hit: cl.contains('lu-x') ? Math.round(parseFloat(getComputedStyle(e, '::before').inset || '0')) : 0 }; })"""
RULE = {"input": (34, "14px", ["400"]), "btn": (36, "14px", ["500"]), "sm": (32, "12px", ["500"]), "chip": (36, "12px", ["500", "600"])}
def strip_fix(src_dir, dst):
    shutil.rmtree(dst, ignore_errors=True); os.makedirs(dst)
    subprocess.run(f"cd {src_dir} && tar --exclude=node_modules --exclude=.git -cf - . | tar -x -C {dst}", shell=True, check=True)
    f = os.path.join(dst, "assets/ui.css"); s = open(f, encoding="utf-8").read()
    i = s.index("\n/* =====================================================================\n   4.2.6 크기")
    open(f, "w", encoding="utf-8").write(s[:i] + "\n")
async def main():
    os.makedirs(OUT, exist_ok=True)
    print("1) 전부 켬 — 크기 맞추기를 뺀 사본은 이전 코드와 같은지")
    NOFIX = "/tmp/v426_nofix"; strip_fix(NEW, NOFIX)
    serve(OLD, 8963); serve(NOFIX, 8964); serve(NEW, 8966)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        await compare(b, "전부 켬 · 크기 맞추기 뺌", fixture(), fixture())
        e = []; P = 8966

        print("2) 제품 이름")
        for prod, want, what in [(["worship", "serve", "gather", "people", "comm"], 4, "예전 5개 목록 = 4개 전부"), (["serve"], 1, "예전 'serve'만 = 팀 운영"),
                                 (["gather"], 1, "예전 'gather'만 = 팀 운영"), (None, 4, "목록 없음 = 전부")]:
            ctx, pg = await open_with(b, P, "admin.html#dashboard", 1280, fix_js(fixture()), e, prod)
            act = await pg.evaluate("PRODUCTS.active()")
            check(len(act) == want and (want == 4 or act == ["ops"]), f"{what} {act}")
            if prod and "serve" in prod and len(prod) == 1:
                check(await menus(pg) == ["home", "serve", "people", "comm"], f"  레일: 섬김 영역 있음 {await menus(pg)}")
                await pg.click("#adRailAreas [data-area=serve]"); await pg.wait_for_timeout(500)
                check(await items(pg) == ["섬김 일정", "배치표", "출석"], f"  섬김 영역: 일정 · 배치표 · 출석 {await items(pg)}")
            await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#attendance", 1280, fix_js(fixture()), e, ["worship", "people", "comm"])
        check("이번 주 할 일" in await txt(pg, "#content"), "팀 운영 끔: #attendance → 대시보드")
        check(await menus(pg) == ["home", "worship", "people", "comm"], f"  섬김 영역 통째로 없음 {await menus(pg)}")
        await ctx.close()

        print("3) 알림 설정 목록")
        for prod, want in [(None, ALL24), (["worship"], WOR), (["ops"], OPS), (["comm"], COM), (["people"], PEO), (["worship", "people"], WOR + PEO), (["serve", "gather"], OPS)]:
            ctx, pg = await nset(b, P, 1280, prod, e)
            got = await nkinds(pg)
            check(sorted(got) == sorted(want), f"{prod}: {len(want)}개 {'' if sorted(got) == sorted(want) else got}")
            if prod is None: check(got == ALL24, "  전부 켬: 순서 그대로")
            cur = await pg.evaluate("document.querySelector('.nlist [aria-current=true]')?.dataset.nk")
            check(cur == ("remind" if "remind" in want else got[0]), f"  고른 알림 {cur} (마감 임박이 없으면 첫 알림)")
            await ctx.close()
        ctx, pg = await nset(b, P, 1280, ["comm"], e, "remind")
        t = await txt(pg, ".whenbox")
        check("공지 투표 마감에" in t and "월말 응답" not in t, "소통만: 마감 임박 설명에 공지 투표만")
        await ctx.close()
        ctx, pg = await nset(b, P, 1280, ["ops"], e, "remind")
        t = await txt(pg, ".whenbox")
        check("연습 시간 취합 마감에" in t and "공지 투표" not in t, "팀 운영만: 공지 투표 빠짐")
        await ctx.close()

        print("4) 마감 임박 '보내요 · 안 보내요'")
        ctx, pg = await nset(b, P, 390, None, e, "remind")
        st = lambda: pg.evaluate("[0,1].map((i) => [document.querySelector(`[data-sc-on='${i}'] [aria-pressed=true]`).textContent, document.querySelector(`[data-sc-days='${i}']`).disabled])")
        check(await st() == [["보내요", False], ["보내요", False]], f"처음: 둘 다 보내요 {await st()}")
        await pg.click("[data-sc-on='1'] [data-v='0']"); await pg.wait_for_timeout(400)
        check(await st() == [["보내요", False], ["안 보내요", True]], f"두 번째 안 보내요 → 고르기 칸 흐려짐 {await st()}")
        check("저장 안 한 변경" in await txt(pg, ".panel"), "  저장 안 한 변경 표시")
        await pg.click("#nsSave"); await pg.wait_for_timeout(600)
        up = [c for c in await calls(pg, "notify_settings")]
        check(up and up[-1]["payload"]["schedule"] == [{"days": 1, "hour": 18}], f"  저장 값: 하나만 {up[-1]['payload']['schedule'] if up else up}")
        # 저장 뒤 화면은 가짜 db 값(둘 다)으로 다시 그려요. 남은 것은 앞 칸으로 모여요(체크박스 때와 같음)
        await pg.click("[data-sc-on='0'] [data-v='0']"); await pg.wait_for_timeout(400)
        check(await st() == [["보내요", False], ["안 보내요", True]], f"  첫 번째를 끄면 남은 하나가 첫 칸으로 {await st()}")
        await pg.click("[data-sc-on='0'] [data-v='0']"); await pg.wait_for_timeout(400)
        check(await st() == [["안 보내요", True], ["안 보내요", True]], f"  둘 다 안 보내요 {await st()}")
        await pg.click("#nsSave"); await pg.wait_for_timeout(500)
        check(len(await calls(pg, "notify_settings")) == len(up), "  둘 다 안 보내요 + 알림 켬 → 저장 막음(이전과 같음)")
        await ctx.close()

        print("5) 설정 화면 크기 규칙")
        report = []
        for w in [390, 1280]:
            for path, kind in [("admin.html#settings", None), ("admin.html#templates", None), ("admin.html#backup", None), ("admin.html#audit", None),
                               ("NSET", "remind"), ("NSET", "prayer_remind"), ("NSET", "birthday_soon"), ("NSET", "notice")]:
                if path == "NSET": ctx, pg = await nset(b, P, w, None, e, kind)
                else: ctx, pg = await open_with(b, P, path, w, fix_js(fixture()), e, None)
                rows = await pg.evaluate(MEASURE)
                where = f"{w} {path if path != 'NSET' else '알림 설정 ' + kind}"
                bad = []
                for r in rows:
                    if r["k"] in RULE:
                        h, fs, fw = RULE[r["k"]]
                        if r["h"] != h or r["fs"] != fs or r["fw"] not in fw or (r["k"] == "chip" and r["fw"] == "600" and r["pressed"] != "true"): bad.append(r)
                    if r["k"] == "textarea" and (r["fs"] != "14px" or r["fw"] != "400"): bad.append(r)
                    if r["k"] == "checkbox": bad.append(r)
                    if r["k"] == "lux" and r["h"] + 2 * abs(r["hit"]) < 32: bad.append(r)
                kinds = sorted(set(r["k"] for r in rows if r["k"]))
                report.append(f"{where}: " + " · ".join(f"{k} {sum(1 for r in rows if r['k'] == k)}" for k in kinds))
                check(not bad, f"{where}: 단추 · 입력칸 {len([r for r in rows if r['k']])}개 규칙대로 {bad[:3]}")
                await ctx.close()
        open(os.path.join(OUT, "sizes.txt"), "w").write("\n".join(report))
        check(not e, f"페이지 오류 없음 {e}")
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
