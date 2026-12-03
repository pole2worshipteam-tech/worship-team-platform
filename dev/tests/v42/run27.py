# 4.3.4.2 시험 — 백업찬양 주제 목록을 설정으로 (team_settings.conti.backup_topics)
#   python3 dev/tests/v42/run27.py <새 코드> <이전 코드> [출력 폴더]
#   1) 설정 › 찬양 '백업찬양 주제' 카드: 백업찬양 · 코드를 쓸 때만 · 칸 9개 · 저장 = conti에 합쳐서(목표 RT 등 그대로) · 크기(입력칸 34 · 줄 안 단추 32)
#   2) 콘티 기본값 저장이 백업찬양 주제를 지우지 않음
#   3) 팀원 백업찬양: 악보집 주제가 있으면 그것 · 없으면 설정 주제 · 둘 다 없고 직접 더한 곡도 없으면 주제 칩 줄 없음 · 곡이 없을 때 안내 글
import asyncio, os, sys, json
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4342"
src = open(os.path.join(NEW, "dev/tests/v42/run12.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v4212base"}; exec(src, G)
check, fix_js, serve, async_playwright, CHROME, open_with, txt, fixture, GG, PRODS = (G[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "open_with", "txt", "fixture", "GG", "PRODS"])

def fx(feat=None, book_topics=None, team_topics=None, songs="book"):
    t = fixture(feat)
    t["team_settings"][0]["conti"] = {"rt_first": 1300, "rt_other": 1500, **({"backup_topics": team_topics} if team_topics is not None else {})}
    t["backup_books"] = [] if book_topics is None else [{"id": 1, "label": "Ver.T", "path": "book/x.pdf", "pages": 10, "topics": book_topics, "active": True, "size_bytes": 1, "created_at": "2026-11-01T00:00:00Z"}]
    rows = []
    if songs in ("book", "both") and book_topics is not None:
        rows += [{"id": 11, "book_id": 1, "code": "g40", "title": "은혜", "key": "g", "topic": 4, "page": 3, "pages": 1, "images": None, "norm": "은혜", "hidden": False}]
    if songs in ("direct", "both"):
        rows += [{"id": 21, "book_id": None, "code": "x1", "title": "직접곡", "key": None, "topic": None, "page": None, "pages": None, "images": ["backup/x.jpg"], "norm": "직접곡", "hidden": False}]
    t["backup_songs"] = rows; t["backup_bpm"] = []
    return t
def js(t, lead=True):
    return fix_js(t, "u-lead") + (";window.FIX.rpc = window.FIX.rpc || {};"
        f"window.FIX.rpc.backup_state_live = {{ active: false, can_lead: {str(lead).lower()}, candidates: [], pub_candidates: [], confirmed: false }};")
UPD = "window.CALLS.filter((c) => c.kind === 'table' && c.table === 'team_settings' && c.op === 'update').map((c) => c.payload)"
SIZE = "(s) => [...document.querySelectorAll(s)].map((b) => { const r = b.getBoundingClientRect(), c = getComputedStyle(b); return [Math.round(r.height), c.fontSize, c.fontWeight]; })"

async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(NEW, 8964)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        e = []
        print("1) 설정 › 찬양 '백업찬양 주제'")
        for w in (1280, 390):
            ctx, pg = await open_with(b, 8964, "admin.html#settings/worship", w, js(fx(None, {"1": "결단", "4": "임재"}, {"2": "감사"})), e, PRODS)
            await pg.wait_for_timeout(1200)
            n = await pg.evaluate("document.querySelectorAll('#bkTopicCard [data-bkt]').length")
            vals = await pg.evaluate("[...document.querySelectorAll('#bkTopicCard [data-bkt]')].map((x) => x.value)")
            check(n == 9 and vals[1] == "감사" and not vals[0], f"@{w} 칸 9개 · 설정 값이 채워짐 {vals}")
            t = await txt(pg, "#bkTopicCard")
            check("Ver.T" in t and "1 결단" in t and "4 임재" in t, f"@{w}   지금 악보집 주제를 알려 줌")
            ins = await pg.evaluate(f"({SIZE})('#bkTopicCard [data-bkt]')"); bt = await pg.evaluate(f"({SIZE})('#bktSave')")
            check(set(map(tuple, ins)) == {(34, "14px", "400")} and bt == [[32, "12px", "500"]], f"@{w}   크기: 입력칸 {set(map(tuple, ins))} · 저장 {bt}")
            if w == 1280:
                await pg.fill("#bkTopicCard [data-bkt='1']", "찬양"); await pg.fill("#bkTopicCard [data-bkt='2']", " "); await pg.fill("#bkTopicCard [data-bkt='9']", "감사 고백")
                await pg.evaluate("window.CALLS.length = 0"); await pg.click("#bktSave"); await pg.wait_for_timeout(700)
                up = await pg.evaluate(UPD)
                check(up and up[-1]["conti"] == {"rt_first": 1300, "rt_other": 1500, "backup_topics": {"1": "찬양", "9": "감사 고백"}}, f"   저장 = 목표 RT는 그대로 · 비운 번호는 빠짐 {up}")
            await ctx.close()
        for lab, feat in [("코드 끔", {"worship.code": False}), ("백업찬양 끔", {"worship.backup": False})]:
            ctx, pg = await open_with(b, 8964, "admin.html#settings/worship", 1280, js(fx(feat, {}, None)), e, PRODS)
            await pg.wait_for_timeout(1000)
            check(not await pg.query_selector("#bkTopicCard"), f"[{lab}] 카드 없음")
            await ctx.close()
        ctx, pg = await open_with(b, 8964, "admin.html#settings/worship", 1280, js(fx(None, None, {"3": "위로"})), e, PRODS)
        await pg.wait_for_timeout(1200)
        check("지금 악보집" not in await txt(pg, "#bkTopicCard"), "악보집이 없으면 악보집 주제 줄 없음")
        print("2) 콘티 기본값 저장")
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#caSave"); await pg.wait_for_timeout(700)
        up = await pg.evaluate(UPD)
        check(up and up[-1]["conti"].get("backup_topics") == {"3": "위로"} and "deadline_dow" in up[-1]["conti"], f"콘티 기본값을 저장해도 백업찬양 주제는 그대로 {up}")
        await ctx.close()

        print("3) 팀원 백업찬양")
        async def chips(t):
            ctx, pg = await open_with(b, 8964, "me.html#worship/backup", 390, js(t), e, PRODS)
            await pg.wait_for_timeout(1400)
            c = await pg.evaluate("document.querySelector('.bk-tchips') ? [...document.querySelectorAll('.bk-tchips button')].map((x) => x.textContent) : null")
            em = await txt(pg, "#wsBackup")
            await pg.click("[data-bk=add]"); await pg.wait_for_timeout(400)
            opt = await pg.evaluate("[...document.querySelectorAll('#bkATp option')].map((o) => o.textContent)")
            await ctx.close(); return c, em, opt
        c, em, opt = await chips(fx(None, {"1": "결단", "4": "임재"}, {"2": "감사"}))
        check(c == ["전체", "결단", "임재"] and opt == ["모름", "1 결단", "4 임재"], f"악보집 주제가 있으면 악보집 것 {c} · 더하기 {opt}")
        c, em, opt = await chips(fx(None, {}, {"2": "감사", "5": "중보"}))
        check(c == ["전체", "감사", "중보"] and opt == ["모름", "2 감사", "5 중보"], f"악보집 주제가 비어 있으면 설정 주제 {c} · {opt}")
        c, em, opt = await chips(fx(None, None, {"2": "감사"}, songs="direct"))
        check(c == ["전체", "감사", "직접 더한 곡"], f"악보집이 없고 직접 더한 곡만 → 설정 주제 + 직접 더한 곡 {c}")
        c, em, opt = await chips(fx(None, None, None, songs="direct"))
        check(c == ["전체", "직접 더한 곡"] and opt == ["모름"], f"주제가 하나도 없으면 직접 더한 곡 칩만 · 더하기 주제는 '모름'만 {c} · {opt}")
        c, em, opt = await chips(fx(None, {}, None, songs="book"))
        check(c is None, f"주제도 직접 더한 곡도 없으면 주제 칩 줄 없음 {c}")
        c, em, opt = await chips(fx(None, None, None, songs="none"))
        check("이미지로 곡 더하기'로 곡을 더하면" in em and "악보집을 올리거나" in em, f"곡이 없을 때 안내 {em[-90:]!r}")
        check(not e, f"페이지 오류 없음 {e}")
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)

asyncio.run(main())
