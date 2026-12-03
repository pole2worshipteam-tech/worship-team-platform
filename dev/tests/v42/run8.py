# 4.2.7.1 시험 — 흩어진 설정 모으기 (가짜 supabase)
#   python3 dev/tests/v42/run8.py <새 코드> <이전 코드(4.2.7)> [출력 폴더]
#   1) 전부 켬(우리 팀): 설정 · 콘티를 뺀 화면은 이전 코드와 픽셀 · 글자 0 (인원 전망 · 공지 · 알림 · 섬김 일정 화면도 그대로)
#   2) 항목 그대로: 옛 자리(설정 4.2.7 · 콘티 기본값 · 인원 전망 기준 설정 탭 · 알림 설정 탭 · 섬김 일정 기본 시간 창) = 새 자리 합 (의도한 빠짐 · 더함만)
#   3) 원래 자리 탭 · 단추 → 설정 (인원 전망 '기준 설정' · 알림 '알림 설정' · 섬김 일정 '기본 시간 설정') · 저장 뒤 같은 분류에 남음
#   4) 재생목록: 주소 → ID · 같으면 안 보냄 · 바꾸기/비우기 확인 창 → set_video_playlist · 모양 틀리면 막음
#   5) 크기 규칙: 설정 › 찬양 · 사람 · 알림 · 콘티 (390 · 1280)
import asyncio, os, re, sys, json
from collections import Counter
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4271"
src = open(os.path.join(NEW, "dev/tests/v42/run6.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G6 = {"__name__": "v426base"}; exec(src, G6)
check, fix_js, serve, async_playwright, CHROME, PAGES, compare, fixture0, open_with, txt, calls, MEASURE, RULE, GG = (G6[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "PAGES", "compare", "fixture", "open_with", "txt", "calls", "MEASURE", "RULE", "GG"])
PL = "PLxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
def fixture():
    t = fixture0(); t["team_settings"][0].update({"worship_dow": 0, "worship_name": "주일"})
    t["video_sync"] = [{"id": 1, "playlist": PL, "page_token": None, "pending": False, "full_done": True, "last_run": "2026-11-23T05:00:00+09:00", "last_day": "2026-11-23",
                        "last_result": {"seen": 120, "added": 1}}]
    return t
ITEMS = r"""(sel) => { const out = []; document.querySelectorAll(sel).forEach((c) => {
  c.querySelectorAll('h2').forEach((h) => out.push('h2:' + h.firstChild.textContent.trim()));
  c.querySelectorAll('.warnset b').forEach((h) => out.push('h2:' + h.textContent.trim()));
  c.querySelectorAll('button, a.btn, input, select, textarea').forEach((e) => { if (e.closest('.page-tabs')) return;
    out.push((e.tagName === 'A' ? 'a' : e.tagName.toLowerCase()) + ':' + (e.id || e.getAttribute('aria-label') || e.dataset.nk || e.dataset.up && 'up' || e.dataset.down && 'down' || (e.innerText || '').trim().slice(0, 20))); }); });
  return out; }"""
async def grab(b, P, path, w, e, sel="#content", click=None):
    ctx, pg = await open_with(b, P, path, w, fix_js(fixture()), e, None)
    if click: await pg.click(click); await pg.wait_for_timeout(1200)
    v = await pg.evaluate(ITEMS, sel); await ctx.close(); return v
async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8963); serve(NEW, 8964)
    keep = [x for x in PAGES if x[0] not in ("admin.html#settings", "admin.html#conti")]; PAGES[:] = keep
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print("1) 전부 켬 — 설정 · 콘티를 뺀 화면은 이전 코드와 같은지")
        await compare(b, "전부 켬", fixture(), fixture())
        e = []; P = 8964

        print("2) 항목 그대로")
        for w in [1280, 390]:
            old = []
            for c in ["team", "worship", "people", "notify"]: old += await grab(b, 8963, f"admin.html#settings/{c}", w, e)
            old += await grab(b, 8963, "admin.html#conti", w, e, "#caSet")
            old += await grab(b, 8963, "admin.html#forecast", w, e, "#fcBody", "[data-fct=settings]")
            old += await grab(b, 8963, "admin.html#notify", w, e, "#nBody", "[data-ntab=settings]")
            old += await grab(b, 8963, "admin.html#schedule", w, e, "#modalRoot", "#scDefaults")
            new = []
            for c in ["team", "worship", "people", "notify"]: new += await grab(b, P, f"admin.html#settings/{c}", w, e)
            new += await grab(b, P, "admin.html#conti", w, e, "#caSet")
            O, N = Counter(old), Counter(new)
            gone, added = O - N, N - O
            want_gone = Counter({"button:콘티에서 바꾸기": 1, "button:인원 전망에서 바꾸기": 1, "button:알림 설정 열기": 1, "h2:인원 전망 기준": 1, "h2:알림 설정": 1,
                                 "h2:기본값": 0})
            # 섬김 일정 '기본 시간' 창(dA~dD · 저장 · 닫기)은 설정 › 팀 기본 시간과 같은 값 → 창이 없어짐
            modal_gone = {k for k in gone if re.match(r"input:d[A-D]$", k) or k in ("button:mOk", "button:저장", "button:mX", "button:취소", "button:닫기", "button:mCancel")}
            rest_gone = Counter({k: v for k, v in gone.items() if k not in modal_gone})
            check(rest_gone == +want_gone, f"@{w} 빠진 것: 바로가기 카드 3개 + 기본 시간 창뿐 {dict(rest_gone)} · 창 {sorted(modal_gone)}")
            check(len([k for k in modal_gone if k.startswith("input:d")]) == 4, f"@{w}   기본 시간 창 입력칸 4개 (설정 › 팀 sA~sD와 같은 값)")
            want_add = Counter({"h2:예배 영상 재생목록": 1, "input:ytList": 1, "button:ytSave": 1, "a:설정에서 바꾸기": 1})
            check(added == want_add, f"@{w} 새로 생긴 것: 재생목록 카드 · 콘티 화면 바로가기뿐 {dict(added)}")
            check(len(old) > 80, f"@{w} (비교한 항목 {len(old)}개)")

        print("3) 원래 자리 → 설정")
        for path, click, want in [("admin.html#forecast", "[data-fct=settings]", "#settings/people"), ("admin.html#notify", "[data-ntab=settings]", "#settings/notify"),
                                  ("admin.html#schedule", "#scDefaults", "#settings/team"), ("admin.html#conti", "#caSet a.btn", "#settings/worship")]:
            ctx, pg = await open_with(b, P, path, 1280, fix_js(fixture()), e, None)
            await pg.click(click); await pg.wait_for_timeout(1500)
            h = await pg.evaluate("location.hash")
            check(h == want and not await pg.query_selector("#modalRoot .modal, #modalRoot [role=dialog]"), f"{path} {click} → {h}")
            await pg.go_back(); await pg.wait_for_timeout(1200)
            check(await pg.evaluate("location.hash") == "#" + path.split("#")[1], f"  뒤로가기 → {path.split('#')[1]}")
            await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#conti", 1280, fix_js(fixture()), e, None)
        t = await txt(pg, "#caSet")
        check("주일 콘티 마감 수요일 22:00" in t and "사역 콘티 마감 예배 3일 전" in t and "목표 RT" in t, f"콘티: 기본값 요약 {t[:120]!r}")
        await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#settings/worship", 1280, fix_js(fixture()), e, None)
        await pg.evaluate("window.CALLS.length = 0"); await pg.fill("#caFirst", "18"); await pg.click("#caSave"); await pg.wait_for_timeout(1200)
        up = await calls(pg, "team_settings")
        check(len(up) == 1 and up[0]["payload"]["conti"]["rt_first"] == 1080 and await pg.evaluate("location.hash") == "#settings/worship", f"콘티 기본값 저장 · 설정 › 찬양에 남음 {[u['payload'] for u in up]}")
        await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#settings/people", 1280, fix_js(fixture()), e, None)
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#fsSave"); await pg.wait_for_timeout(1200)
        up = await calls(pg, "team_settings")
        check(len(up) == 1 and "forecast" in up[0]["payload"] and await pg.evaluate("location.hash") == "#settings/people" and await pg.query_selector("#fsSave"), "인원 전망 기준 저장 · 설정 › 사람에 남음")
        await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#settings/notify", 1280, fix_js(fixture()), e, None)
        ks = await pg.evaluate("[...document.querySelectorAll('.nlist [data-nk]')].map((x) => x.dataset.nk)")
        check(len(ks) == 24, f"설정 › 알림: 알림 24개 {len(ks)}")
        await pg.click("[data-nk=notice]"); await pg.wait_for_timeout(600)
        check(await pg.evaluate("location.hash") == "#settings/notify" and "공지" in await txt(pg, "#nBody"), "  알림 고르기 → 같은 화면")
        await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#notify", 1280, fix_js(fixture()), e, ["worship", "ops"])
        sel = await pg.evaluate("document.querySelector('[role=tab][aria-selected=true]')?.dataset.ntab")
        check(sel == "log", f"소통 끔: 알림 화면은 보낸 기록부터 {sel}")
        await ctx.close()

        print("4) 재생목록")
        ctx, pg = await open_with(b, P, "admin.html#settings/worship", 1280, fix_js(fixture()), e, None)
        check("다 읽었어요" in await txt(pg, "#ytCard") and "영상 120개" in await txt(pg, "#ytCard"), "상태 줄")
        rpc = lambda: pg.evaluate("window.CALLS.filter((c) => c.kind === 'rpc' && c.name === 'set_video_playlist')")
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#ytSave"); await pg.wait_for_timeout(500)
        check(not await rpc(), "같은 재생목록 → 안 보냄")
        await pg.fill("#ytList", "abc"); await pg.click("#ytSave"); await pg.wait_for_timeout(500)
        check(not await rpc() and not await pg.query_selector("#mOk"), "모양 틀리면 막음")
        await pg.fill("#ytList", "https://www.youtube.com/playlist?list=PLabcdefghij_KLMNOP-123&si=x"); await pg.click("#ytSave"); await pg.wait_for_timeout(500)
        check(await pg.query_selector("#mOk") and not await rpc(), "주소 → 확인 창 (아직 안 보냄)")
        await pg.click("#mOk"); await pg.wait_for_timeout(1000)
        r = await rpc()
        check(len(r) == 1 and r[0]["args"] == {"p_playlist": "PLabcdefghij_KLMNOP-123"} and await pg.evaluate("location.hash") == "#settings/worship", f"바꾸기 → set_video_playlist(ID) {r}")
        await pg.fill("#ytList", ""); await pg.click("#ytSave"); await pg.wait_for_timeout(500)
        check("비우기" in await txt(pg, "#modalRoot"), "비우기 → 확인 창")
        await ctx.close()

        print("5) 크기 규칙")
        report = []
        for w in [390, 1280]:
            for path in ["admin.html#settings", "admin.html#settings/team", "admin.html#settings/worship", "admin.html#settings/people", "admin.html#settings/notify", "admin.html#conti"]:
                ctx, pg = await open_with(b, P, path, w, fix_js(fixture()), e, None)
                rows = await pg.evaluate(MEASURE)
                bad = []
                for r in rows:
                    if r["k"] in RULE:
                        hh, fs, fw = RULE[r["k"]]
                        if r["h"] != hh or r["fs"] != fs or r["fw"] not in fw or (r["k"] == "chip" and r["fw"] == "600" and r["pressed"] != "true"): bad.append(r)
                    if r["k"] == "checkbox": bad.append(r)
                    if r["k"] == "lux" and r["h"] + 2 * abs(r["hit"]) < 32: bad.append(r)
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
