# 4.2.7 시험 — 설정 화면 정리: 분류 목록 → 상세 (가짜 supabase)
#   python3 dev/tests/v42/run7.py <새 코드> <이전 코드(4.2.6)> [출력 폴더]
#   1) 전부 켬(우리 팀): 설정 · 안내 문구 · 백업 · 변경 기록을 뺀 화면은 이전 코드와 픽셀 · 글자 0
#   2) 항목 그대로: 옛 설정 화면(+ 안내 문구 · 백업 · 변경 기록)의 제목 · 단추 · 입력칸 = 새 분류 화면들을 합친 것 (새로 생긴 것 · 빠진 것은 의도한 것만)
#   3) 분류 목록: 8개 · 꺼진 제품 분류 숨김 · 꺼진 분류 주소 → 목록 · 팀 운영 끄면 기본 시간에 연습 줄 없음(저장은 원래 값)
#   4) 정기 예배 저장(설정 › 팀) · 정기 활동 저장이 예배 요일을 안 건드림 · 바로가기(콘티 · 인원 전망 · 알림 설정) · 뒤로가기
#   5) 크기 규칙: 분류 목록 · 분류마다 (390 · 1280)
import asyncio, os, re, sys, json
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v427"
src = open(os.path.join(NEW, "dev/tests/v42/run6.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G6 = {"__name__": "v426base"}; exec(src, G6)
check, fix_js, serve, async_playwright, CHROME, PAGES, compare, fixture0, open_with, txt, calls, MEASURE, RULE, GG = (G6[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "PAGES", "compare", "fixture", "open_with", "txt", "calls", "MEASURE", "RULE", "GG"])
SETP = ("admin.html#settings", "admin.html#templates", "admin.html#backup", "admin.html#audit")
def fixture():
    t = fixture0(); t["team_settings"][0].update({"worship_dow": 0, "worship_name": "주일"}); return t
CATS = ["team", "member", "worship", "ops", "people", "notify", "templates", "data"]
# 화면 안 제목 · 단추 · 입력칸 (글자 · id · aria-label)
ITEMS = r"""() => { const c = document.querySelector('#content'); const out = [];
  c.querySelectorAll('h2').forEach((h) => out.push('h2:' + h.firstChild.textContent.trim()));
  c.querySelectorAll('button, a.btn, input, select, textarea').forEach((e) => { if (e.closest('.page-tabs')) return;
    out.push((e.tagName === 'A' ? 'a' : e.tagName.toLowerCase()) + ':' + (e.id || e.getAttribute('aria-label') || e.dataset.up && 'up' || e.dataset.down && 'down' || (e.innerText || '').trim().slice(0, 20))); });
  return out; }"""
async def items_at(b, P, path, w, e, prod=None):
    ctx, pg = await open_with(b, P, path, w, fix_js(fixture()), e, prod)
    v = await pg.evaluate(ITEMS); await ctx.close(); return v
async def main():
    os.makedirs(OUT, exist_ok=True)
    print("1) 전부 켬 — 설정 쪽을 뺀 화면은 이전 코드와 같은지")
    serve(OLD, 8963); serve(NEW, 8964)
    keep = [x for x in PAGES if x[0] not in SETP]; PAGES[:] = keep
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        await compare(b, "전부 켬", fixture(), fixture())
        e = []; P = 8964

        print("2) 항목 그대로 (옛 화면 = 새 분류 화면들을 합친 것)")
        for w in [1280, 390]:
            old = []
            for path in SETP: old += await items_at(b, 8963, path, w, e)
            new = []
            for c in CATS: new += await items_at(b, P, f"admin.html#settings/{c}", w, e)
            for path in SETP[1:]: new += await items_at(b, P, path, w, e)
            from collections import Counter
            O, N = Counter(old), Counter(new)
            gone, added = O - N, N - O
            # 의도한 것: 안내 문구 단추가 데이터 카드에서 빠지고 분류 줄이 됨 · 정기 예배 카드 + 저장 단추 · 바로가기 카드 3개
            want_gone = Counter({"a:안내 문구 · 서약서": 1})
            want_add = Counter({"h2:정기 예배": 1, "button:wkSave": 1, "h2:콘티 기본값": 1, "h2:인원 전망 기준": 1, "h2:알림 설정": 1,
                                "button:콘티에서 바꾸기": 1, "button:인원 전망에서 바꾸기": 1, "button:알림 설정 열기": 1})
            check(gone == want_gone, f"@{w} 빠진 것은 안내 문구 단추(분류 줄이 됨)만 {dict(gone)}")
            check(added == want_add, f"@{w} 새로 생긴 것은 정기 예배 카드 · 바로가기만 {dict(added)}")
            check(len(old) > 150, f"@{w} (비교한 항목 {len(old)}개)")

        print("3) 분류 목록")
        cats = lambda pg: pg.evaluate("[...document.querySelectorAll('.set-cat')].map((a) => a.dataset.setcat)")
        for prod, want in [(None, CATS), (["worship"], ["team", "member", "worship", "notify", "templates", "data"]),
                           (["ops"], ["team", "member", "ops", "notify", "templates", "data"]), (["people", "comm"], ["team", "member", "people", "notify", "templates", "data"])]:
            ctx, pg = await open_with(b, P, "admin.html#settings", 1280, fix_js(fixture()), e, prod)
            check(await cats(pg) == want, f"{prod or '전부'}: {await cats(pg)}")
            await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#settings", 390, fix_js(fixture()), e, None)
        t = await txt(pg, "#content")
        for line in ["최상위 리더십 · 정기 예배 · 기본 시간", "포지션 · 고르기 목록", "예배 순서 · 콘티 기본값", "정기 활동 · 배치 추천 기준", "인원 전망 기준", "알림 설정", "백업 · 변경 기록 · 테스트 데이터 · 초기화"]:
            check(line in t, f"  설명 줄 '{line}'")
        check("백업 기록 없음" in t, "  데이터 줄: 백업 기록이 없으면 표시")
        await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#settings/ops", 1280, fix_js(fixture()), e, ["worship", "people", "comm"])
        check(await cats(pg) == ["team", "member", "worship", "people", "notify", "templates", "data"], "팀 운영 끔: #settings/ops → 분류 목록")
        await pg.goto(f"http://127.0.0.1:{P}/admin.html#settings/team"); await pg.wait_for_timeout(1500)
        check(not await pg.query_selector("#sA") and await pg.query_selector("#sC"), "팀 운영 끔: 기본 시간에 연습 줄 없음 · 예배 줄은 있음")
        await pg.evaluate("window.CALLS.length = 0"); await pg.fill("#sC", "08:30"); await pg.click("#sTimeSave"); await pg.wait_for_timeout(600)
        up = await calls(pg, "team_settings")
        pl = up[0]["payload"] if up else {}
        check(pl.get("sunday_start") == "08:30" and pl.get("sat_practice_start") and pl.get("sat_practice_end"), f"  저장: 연습 시간은 원래 값 {pl}")
        await ctx.close()

        print("4) 정기 예배 · 바로가기 · 뒤로가기")
        ctx, pg = await open_with(b, P, "admin.html#settings/team", 1280, fix_js(fixture()), e, None)
        await pg.evaluate("window.CALLS.length = 0"); await pg.fill("#wkName", "수요"); await pg.click("#wkSave"); await pg.wait_for_timeout(500)
        check(not await calls(pg, "team_settings") and "…일" in await txt(pg, "body"), "정기 예배: 이름이 '…일'이 아니면 막음")
        await pg.fill("#wkName", "주일예배일"); await pg.click("#wkSave"); await pg.wait_for_timeout(800)
        up = await calls(pg, "team_settings")
        check(len(up) == 1 and up[0]["payload"] == {"worship_name": "주일예배일"}, f"정기 예배: 이름만 저장 (요일은 그대로면 안 보냄) {[u['payload'] for u in up]}")
        await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#settings/ops", 1280, fix_js(fixture()), e, None)
        check(not await pg.query_selector("#actCard #wkDow"), "정기 활동 카드에 예배 요일 칸 없음")
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#actSave"); await pg.wait_for_timeout(1200)
        up = await calls(pg, "team_settings")
        check(not any("worship_name" in (u.get("payload") or {}) or "worship_dow" in (u.get("payload") or {}) for u in up), f"정기 활동 저장: 예배 요일 · 이름을 안 건드림 {up}")
        await ctx.close()
        for cat, btn, want in [("people", "인원 전망에서 바꾸기", "#forecast"), ("notify", "알림 설정 열기", "#notify"), ("worship", "콘티에서 바꾸기", "#conti")]:
            ctx, pg = await open_with(b, P, f"admin.html#settings/{cat}", 1280, fix_js(fixture()), e, None)
            await pg.click(f"button:has-text('{btn}')"); await pg.wait_for_timeout(2000)
            h = await pg.evaluate("location.hash")
            sel = await pg.evaluate("document.querySelector('[role=tab][aria-selected=true]')?.innerText || ''")
            if want == "#forecast": ok = h == want and "기준 설정" in sel
            elif want == "#notify": ok = h == want and "알림 설정" in sel
            else: ok = h == want and await pg.evaluate("(() => { const r = document.querySelector('#caSet')?.getBoundingClientRect(); return !!r && r.top < innerHeight && r.bottom > 0; })()")
            check(ok, f"바로가기 {btn} → {h} {sel}")
            await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#dashboard", 390, fix_js(fixture()), e, None)
        await pg.evaluate("nav('settings')"); await pg.wait_for_timeout(1200)
        await pg.click("[data-setcat=member]"); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("location.hash") == "#settings/member" and "포지션" in await txt(pg, "#content h1") + await txt(pg, "#content"), "목록 → 멤버")
        await pg.go_back(); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("location.hash") == "#settings" and await pg.query_selector(".set-cats"), "뒤로가기 → 분류 목록")
        await pg.click("[data-setcat=data]"); await pg.wait_for_timeout(1200)
        await pg.click("a[href='#audit']"); await pg.wait_for_timeout(1500)
        await pg.go_back(); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("location.hash") == "#settings/data", "변경 기록에서 뒤로가기 → 설정 › 데이터")
        await pg.go_back(); await pg.wait_for_timeout(1000); await pg.go_back(); await pg.wait_for_timeout(1000)
        check(await pg.evaluate("location.hash") in ("#dashboard", ""), f"한 번 더 → 대시보드 {await pg.evaluate('location.hash')}")
        await pg.evaluate("nav('settings')"); await pg.wait_for_timeout(1000); await pg.click("[data-setcat=templates]"); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("location.hash") == "#templates" and await pg.query_selector("a.back[href='#settings']"), "안내 문구 · 서약서: 바로 그 화면 · '‹ 설정'")
        check(not await pg.query_selector(".page-tabs"), "  옛 설정 탭 줄 없음")
        await ctx.close()

        print("5) 크기 규칙")
        report = []
        for w in [390, 1280]:
            for path in ["admin.html#settings"] + [f"admin.html#settings/{c}" for c in CATS if c != "templates"] + ["admin.html#templates", "admin.html#backup", "admin.html#audit"]:
                ctx, pg = await open_with(b, P, path, w, fix_js(fixture()), e, None)
                rows = await pg.evaluate(MEASURE)
                bad = []
                for r in rows:
                    if r["k"] in RULE:
                        hh, fs, fw = RULE[r["k"]]
                        if r["h"] != hh or r["fs"] != fs or r["fw"] not in fw or (r["k"] == "chip" and r["fw"] == "600" and r["pressed"] != "true"): bad.append(r)
                    if r["k"] == "checkbox": bad.append(r)
                    if r["k"] == "lux" and r["h"] + 2 * abs(r["hit"]) < 32: bad.append(r)
                if path == "admin.html#settings":
                    hs = await pg.evaluate("[...document.querySelectorAll('.set-cat')].map((a) => Math.round(a.getBoundingClientRect().height))")
                    report.append(f"{w} 분류 줄 높이 {sorted(set(hs))}"); check(min(hs) >= 56, f"{w} 분류 줄 높이 56 이상 {sorted(set(hs))}")
                kinds = sorted(set(r["k"] for r in rows if r["k"]))
                report.append(f"{w} {path}: " + " · ".join(f"{k} {sum(1 for r in rows if r['k'] == k)}" for k in kinds))
                check(not bad, f"{w} {path}: 단추 · 입력칸 {len([r for r in rows if r['k']])}개 규칙대로 {bad[:3]}")
                if w == 390: await pg.screenshot(path=os.path.join(OUT, path.split("#")[1].replace("/", "_") + ".png"), full_page=True)
                await ctx.close()
        open(os.path.join(OUT, "sizes.txt"), "w").write("\n".join(report))
        check(not e, f"페이지 오류 없음 {e}")
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
