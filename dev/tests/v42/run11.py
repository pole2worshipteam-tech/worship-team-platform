# 4.2.10 시험 — 다짐 · 면담 기록 + 설정 분류 목록 넓은 화면 (가짜 supabase)
#   python3 dev/tests/v42/run11.py <새 코드> <이전 코드(4.2.9.1)> [출력 폴더]
#   1) 우리 팀: 바뀌는 화면(나눔 · 멤버 상세 · 나눔 관리 · 설정 목록)을 뺀 화면은 이전 코드와 픽셀 · 글자 0
#      홈은 다짐이 없으면 그대로(픽셀 0) — 다짐이 있으면 '이번 주' 바로 아래 카드
#   2) 팀원: 나눔 '기도제목 | 내 다짐' · 처음 쓰기(pledge_new) · 고치기(update) · 새 다짐 · 지난 다짐 · 홈 카드 고치기 → 고치기 칸
#      수습 · 예배MC는 내 다짐 탭 없음 · 소통 끔이면 없음
#   3) 리더십: 멤버 상세 다짐 · 면담(남기기 · 종류 칩 · 지우기 확인) · 나눔 관리 › 다짐(n / 전체 · 거르기 · 아직 안 씀)
#   4) 설정 분류 목록: 1920에서 폭을 다 씀(3칸) · 1280 2칸 · 390 1칸
#   5) 크기 규칙
import asyncio, os, re, sys, json
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4210"
src = open(os.path.join(NEW, "dev/tests/v42/run6.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G6 = {"__name__": "v426base"}; exec(src, G6)
check, fix_js, serve, async_playwright, CHROME, PAGES, compare, fixture0, open_with, txt, calls, MEASURE, RULE, GG = (G6[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "PAGES", "compare", "fixture", "open_with", "txt", "calls", "MEASURE", "RULE", "GG"])
P1 = "콘티가 올라오면 이틀 안에 곡을 다 듣고, 토요 연습에는 예배하러 온다는 마음으로 갈게요."
def fixture(pledges=False, talks=False):
    t = fixture0(); t["team_settings"][0].update({"worship_dow": 0, "worship_name": "주일"})
    t["video_sync"] = [{"id": 1, "playlist": "PLxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "pending": False, "full_done": True}]
    if pledges:
        t["pledges"] = [
            {"id": "p1", "member_id": "u-lead", "body": P1, "created_at": "2026-11-28T15:00:00+09:00", "updated_at": "2026-11-28T15:00:00+09:00", "ended_at": None},
            {"id": "p0", "member_id": "u-lead", "body": "섬김 응답은 마감 하루 전까지 꼭 내기", "created_at": "2026-09-06T12:00:00+09:00", "updated_at": "2026-09-06T12:00:00+09:00", "ended_at": "2026-11-28T15:00:00+09:00"},
            {"id": "p3", "member_id": "u3", "body": "콘티가 올라오면 이틀 안에 BPM을 맞춰 보고 연습에 올게요.", "created_at": "2026-11-28T15:10:00+09:00", "updated_at": "2026-11-30T10:00:00+09:00", "ended_at": None},
            {"id": "p2", "member_id": "u2", "body": "주일 아침 10분 일찍 와서 싱어끼리 먼저 기도로 준비할게요.", "created_at": "2026-11-28T15:05:00+09:00", "updated_at": "2026-11-28T15:05:00+09:00", "ended_at": None},
        ]
    if talks:
        t["pledge_talks"] = [{"id": "t1", "member_id": "u3", "talk_date": "2026-12-27", "kind": "quarter", "body": "BPM은 잘 지킴. 다음엔 연습 전 10분 기도", "author_id": "u-lead", "created_at": "2026-12-27T20:00:00+09:00"}]
    return t
# 새 나눔 위 탭 줄(숨김)의 이름 '나눔'이 aria 이름 목록에 하나 더 잡혀요(섬김 · 찬양 줄과 같은 꼴) → 그것만 빼고 비교
_shoot = compare.__globals__["shoot"]
async def shoot2(b, port, tag, fix, errs):
    files, texts = await _shoot(b, port, tag, fix, errs)
    if port == 8964: texts = {k: v.replace("\n 섬김\n 나눔\n 찬양", "\n 섬김\n 찬양") for k, v in texts.items()}
    return files, texts
compare.__globals__["shoot"] = shoot2
CH = ("me.html#pray", "admin.html#member/u3", "admin.html#sharing", "admin.html#settings")
async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8963); serve(NEW, 8964)
    PAGES[:] = [x for x in PAGES if x[0] not in CH] + [("admin.html#settings/team", 1280), ("admin.html#settings/notify", 1280), ("admin.html#member/u2", 1280)]
    PAGES[:] = [x for x in PAGES if x[0] != "admin.html#member/u2"]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print("1) 우리 팀 — 바뀌는 화면 말고는 이전 코드와 같은지 (다짐 없음)")
        await compare(b, "다짐 없음", fixture(), fixture())
        e = []; P = 8964

        print("2) 팀원")
        ctx, pg = await open_with(b, P, "me.html#home", 390, fix_js(fixture()), e, None)
        check(not await pg.query_selector("#pledgeCard"), "다짐이 없으면 홈 카드 없음 (MT 전)")
        await pg.evaluate("location.hash = '#pray'"); await pg.wait_for_timeout(1200)
        nav = await pg.evaluate("[...document.querySelectorAll('#prayNav [data-pv]')].map((b) => [b.innerText, b.getAttribute('aria-pressed')])")
        check(nav == [["기도제목", "true"], ["내 다짐", "false"]] and not await pg.evaluate("document.querySelector('#prayNav').classList.contains('hidden')"), f"나눔 위 '기도제목 | 내 다짐' {nav}")
        await pg.click("#prayNav [data-pv=pledge]"); await pg.wait_for_timeout(1200)
        t = await txt(pg, "#view-pray")
        check("아직 다짐이 없어요" in t and "나와 리더십만 봐요" in t, f"내 다짐: 처음 {t[:80]!r}")
        await pg.click("[data-pl=new]"); await pg.wait_for_timeout(600)
        check("다짐 쓰기" in await txt(pg, "#plForm") and "지난 다짐" not in await txt(pg, "#plForm"), "  쓰기 칸 (처음이라 '지난 다짐으로' 안내 없음)")
        await pg.fill("#plBody", "  " + P1 + "  "); await pg.wait_for_timeout(100)
        check(await txt(pg, "#plCount") == f"{len(P1) + 4} / 500", f"  글자 수 {await txt(pg, '#plCount')}")
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#plSave"); await pg.wait_for_timeout(800)
        r = await pg.evaluate("window.CALLS.filter((c) => c.kind === 'rpc' && c.name === 'pledge_new')")
        check(len(r) == 1 and r[0]["args"] == {"p_body": P1}, f"  저장 → pledge_new(앞뒤 빈칸 뺌) {r}")
        await ctx.close()
        ctx, pg = await open_with(b, P, "me.html#home", 390, fix_js(fixture(pledges=True)), e, None)
        kids = await pg.evaluate("[...document.querySelector('#view-home .u-stag').children].map((x) => x.id || x.className)")
        check(kids[:2] == ["u-hd", "pledgeCard"], f"홈: '이번 주' 바로 아래 내 다짐 {kids[:3]}")
        t = await txt(pg, "#pledgeCard")
        check(P1 in t and "11/28 씀" in t.replace("11. 28.", "11/28") or P1 in t, f"  카드 내용 {t[:60]!r}")
        check("나와 리더십만 봐요" in t, "  '나와 리더십만 봐요'")
        await pg.screenshot(path=os.path.join(OUT, "me_home.png"), full_page=True)
        await pg.click("[data-pl-home=edit]"); await pg.wait_for_timeout(1500)
        check(await pg.evaluate("location.hash") == "#pray" and "다짐 고치기" in await txt(pg, "#plForm") and await pg.input_value("#plBody") == P1, "  홈 '고치기' → 나눔 › 내 다짐 고치기 칸")
        await pg.fill("#plBody", P1 + " 가사도 묵상할게요.")
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#plSave"); await pg.wait_for_timeout(800)
        up = [c for c in await calls(pg, "pledges") if c.get("op") == "update"]
        check(len(up) == 1 and up[0]["payload"] == {"body": P1 + " 가사도 묵상할게요."} and not await pg.evaluate("window.CALLS.some((c) => c.kind === 'rpc' && c.name === 'pledge_new')"), f"  고치기 → 지금 다짐 내용만 update {up}")
        await pg.wait_for_timeout(600)
        t = await txt(pg, "#view-pray")
        check("지금 다짐" in t and "지난 다짐" in t and "9/6 ~ 11/28" in t.replace("9. 6.", "9/6"), f"  지금 다짐 · 지난 다짐(기간) {t[:200]!r}")
        await pg.click("[data-pl=new]"); await pg.wait_for_timeout(600)
        check("새 다짐 쓰기" in await txt(pg, "#plForm") and "지난 다짐'으로 옮겨져요" in await txt(pg, "#plForm") and await pg.input_value("#plBody") == "", "  새 다짐 쓰기: 빈 칸 · '지난 다짐으로' 안내")
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#plSave"); await pg.wait_for_timeout(500)
        check(not await pg.evaluate("window.CALLS.some((c) => c.kind === 'rpc')"), "  빈 다짐은 안 보냄")
        await pg.fill("#plBody", "주일 10분 일찍 와서 기도"); await pg.click("#plSave"); await pg.wait_for_timeout(800)
        r = await pg.evaluate("window.CALLS.filter((c) => c.kind === 'rpc' && c.name === 'pledge_new').map((c) => c.args)")
        check(r == [{"p_body": "주일 10분 일찍 와서 기도"}], f"  새 다짐 → pledge_new {r}")
        await pg.screenshot(path=os.path.join(OUT, "me_pledge.png"), full_page=True)
        await pg.click("#prayNav [data-pv=pray]"); await pg.wait_for_timeout(1200)
        check("이번 주 기도제목" in await txt(pg, "#view-pray"), "  '기도제목'으로 돌아가기")
        await ctx.close()
        F = fixture(pledges=True)
        for uid, st, label in [("u3", "trainee", "수습"), ("u3", "mc", "예배MC")]:
            fx = fixture(pledges=True); [m.update({"status": st}) for m in fx["members"] if m["id"] == uid]
            ctx, pg = await open_with(b, P, "me.html#pray", 390, fix_js(fx, uid), e, None)
            check(await pg.evaluate("document.querySelector('#prayNav').classList.contains('hidden')") and not await pg.query_selector("#pledgeCard"), f"{label}: 내 다짐 탭 없음")
            await ctx.close()
        ctx, pg = await open_with(b, P, "me.html#home", 390, fix_js(F), e, ["worship", "ops", "people"])
        check(not await pg.query_selector("#pledgeCard"), "소통 끔: 홈 카드 없음")
        await ctx.close()

        print("3) 리더십")
        ctx, pg = await open_with(b, P, "admin.html#member/u3", 1280, fix_js(fixture(pledges=True, talks=True)), e, None)
        await pg.wait_for_timeout(800)
        t = await txt(pg, "#plBox")
        check("BPM을 맞춰 보고" in t and "고침" in t and "본인과 리더십만" in t, f"멤버 상세: 지금 다짐 · 고친 날 {t[:120]!r}")
        check("분기 체크인" in t and "BPM은 잘 지킴" in t and "김리더" in t and "리더십끼리만" in t, "  면담 기록 (종류 · 쓴 사람)")
        await pg.click("#tkNew"); await pg.wait_for_timeout(600)
        kinds = await pg.evaluate("[...document.querySelectorAll('#tkKind [data-k]')].map((b) => [b.innerText, b.getAttribute('aria-pressed')])")
        check(kinds == [["분기 체크인", "true"], ["반기 원온원", "false"], ["그 밖에", "false"]], f"  남기기: 종류 칩 3개 (분기 체크인 먼저) {kinds}")
        await pg.click("#tkKind [data-k=half]"); await pg.fill("#tkDate", "2026-12-30"); await pg.fill("#tkBody", "  원온원 — 세부팀 이야기  ")
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#tkSave"); await pg.wait_for_timeout(800)
        ins = [c for c in await calls(pg, "pledge_talks") if c.get("op") == "insert"]
        check(len(ins) == 1 and ins[0]["payload"] == {"member_id": "u3", "talk_date": "2026-12-30", "kind": "half", "body": "원온원 — 세부팀 이야기"}, f"  저장 {ins}")
        await pg.click("[data-tk-del=t1]"); await pg.wait_for_timeout(500)
        check("되돌릴 수 없어요" in await txt(pg, "#modalRoot"), "  지우기 → 확인 창")
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("#mOk"); await pg.wait_for_timeout(800)
        dl = [c for c in await calls(pg, "pledge_talks") if c.get("op") == "delete"]
        check(len(dl) == 1, f"  확인 → delete {dl}")
        await pg.evaluate("document.querySelector('.pl-past')?.setAttribute('open', '')")
        await pg.screenshot(path=os.path.join(OUT, "member_detail.png"), full_page=True)
        await ctx.close()
        fx = fixture(pledges=True); [m.update({"status": "trainee"}) for m in fx["members"] if m["id"] == "u3"]
        ctx, pg = await open_with(b, P, "admin.html#member/u3", 1280, fix_js(fx), e, None)
        check(not await pg.query_selector("#plBox"), "수습 멤버 상세: 다짐 · 면담 없음")
        await ctx.close()
        ctx, pg = await open_with(b, P, "admin.html#sharing", 1280, fix_js(fixture(pledges=True)), e, None)
        tabs = await pg.evaluate("[...document.querySelectorAll('[data-shtab]')].map((b) => b.innerText)")
        check(tabs == ["기도", "다짐"], f"나눔 관리 탭 {tabs}")
        await pg.click("[data-shtab=pledge]"); await pg.wait_for_timeout(1200)
        t = await txt(pg, "#plBoard")
        check("3 / 5명이 썼어요" in t, f"모두의 다짐: 3 / 5명 {t[:60]!r}")
        names = await pg.evaluate("[...document.querySelectorAll('#plBoard .pl-hist a')].map((a) => a.innerText)")
        check(names == ["박드럼", "김싱어", "김리더"], f"  최근 쓴 순 {names}")
        check(await pg.evaluate("[...document.querySelectorAll('#plNot a')].map((a) => a.innerText)") == ["이베이스", "최건반"], "  아직 안 쓴 사람 2명")
        await pg.click("[data-plb=vocal]"); await pg.wait_for_timeout(500)
        check(await pg.evaluate("[...document.querySelectorAll('#plBoard .pl-hist a')].map((a) => a.innerText)") == ["김싱어"], "  싱어만")
        await pg.click("[data-plb=band]"); await pg.wait_for_timeout(500)
        check(await pg.evaluate("[...document.querySelectorAll('#plBoard .pl-hist a')].map((a) => a.innerText)") == ["박드럼"] and await pg.evaluate("[...document.querySelectorAll('#plNot a')].map((a) => a.innerText)") == ["이베이스", "최건반"], "  밴드만 (안 쓴 사람도 밴드)")
        await pg.click("[data-plb=none]"); await pg.wait_for_timeout(500)
        check(not await pg.query_selector("#plBoard .pl-hist") and len(await pg.query_selector_all("#plNot a")) == 2, "  아직 안 씀만")
        await pg.click("[data-plb=all]"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=os.path.join(OUT, "sharing_pledge.png"), full_page=True)
        await pg.click("#plBoard .pl-hist a"); await pg.wait_for_timeout(1500)
        check(await pg.evaluate("location.hash") == "#member/u3", "  이름 → 멤버 상세")
        await pg.go_back(); await pg.wait_for_timeout(1200)
        check(await pg.query_selector("#plBoard"), "  뒤로가기 → 다짐 탭 그대로")
        await ctx.close()

        print("4) 설정 분류 목록 넓은 화면")
        for w, cols in [(1920, 3), (1280, 2), (390, 1)]:
            ctx, pg = await open_with(b, P, "admin.html#settings", w, fix_js(fixture()), e, None)
            g = await pg.evaluate("(() => { const c = document.querySelector('.set-cats'), p = document.querySelector('#content .page-head'); return { w: Math.round(c.getBoundingClientRect().width), pw: Math.round(p.getBoundingClientRect().width), cols: getComputedStyle(c).gridTemplateColumns.split(' ').length }; })()")
            check(g["w"] == g["pw"] and g["cols"] == cols, f"{w}: 목록 폭 = 화면 폭 {g['w']}/{g['pw']} · {g['cols']}칸 (기대 {cols})")
            if w == 1920: await pg.screenshot(path=os.path.join(OUT, "settings_1920.png"))
            await ctx.close()

        print("5) 크기 규칙")
        report = []
        for w in [390, 1280]:
            for path, fx, act in [("me.html#pray", fixture(pledges=True), "pledge"), ("me.html#pray", fixture(), "pledge-form"), ("me.html#home", fixture(pledges=True), None),
                                  ("admin.html#member/u3", fixture(pledges=True, talks=True), "talk"), ("admin.html#sharing", fixture(pledges=True), "board")]:
                ctx, pg = await open_with(b, P, path, w, fix_js(fx), e, None)
                if act in ("pledge", "pledge-form"): await pg.click("#prayNav [data-pv=pledge]"); await pg.wait_for_timeout(1000)
                if act == "pledge-form": await pg.click("[data-pl=new]"); await pg.wait_for_timeout(500)
                if act == "talk": await pg.wait_for_timeout(800); await pg.click("#tkNew"); await pg.wait_for_timeout(500)
                if act == "board": await pg.click("[data-shtab=pledge]"); await pg.wait_for_timeout(1000)
                sel = {"pledge": "#prayNav button, #view-pray button", "pledge-form": "#prayNav button, #view-pray button, #view-pray textarea", None: "#pledgeCard button",
                       "talk": "#plBox button, #plBox input, #plBox textarea, #plBox summary", "board": "[data-shtab], #plBoard button, #plNot a"}[act]
                rows = await pg.evaluate(f"[...document.querySelectorAll('{sel}')].map((x) => {{ const s = getComputedStyle(x), r = x.getBoundingClientRect(); return [x.id || (x.dataset.shtab ? 'tab:' + x.dataset.shtab : '') || x.dataset.pv || x.dataset.k || x.dataset.plb || x.dataset.pl || x.dataset.plHome || (x.innerText || '').trim().slice(0, 10), x.className.slice(0, 24), Math.round(r.height), s.fontSize, s.fontWeight, x.getAttribute('aria-pressed')]; }})")
                report.append(f"{w} {path} {act}: " + " | ".join(f"{r[0]}·{r[2]}·{r[3]}·{r[4]}" for r in rows))
                bad = []
                for nm, cl, h, fs, fw, pr in rows:
                    if nm.startswith("tab:"): ok = h == 40 and fs == "14px"   # 나눔 관리 위 탭 = 기존 .tabs (기도 탭과 같음)
                    elif "btn-sm" in cl: ok = (h, fs, fw) == (32, "12px", "500")
                    elif cl.startswith("btn"): ok = (h, fs, fw) == (36, "14px", "500")
                    elif nm in ("pray", "pledge"): ok = h == 32 and fs == "14px" and fw in ("500", "600")   # 세그먼트
                    elif nm in ("quarter", "half", "etc", "all", "vocal", "band", "none"): ok = h == 36 and fs == "12px" and fw == ("600" if pr == "true" else "500")   # 칩
                    elif nm in ("tkDate",): ok = (h, fs, fw) == (34, "14px", "400")
                    elif "linkbtn" in cl or nm == "edit": ok = fs == "12px" and fw == "500" and h >= 32   # 글자 단추: 누르는 범위 32 이상
                    else: ok = True
                    if not ok: bad.append([nm, cl, h, fs, fw])
                check(not bad, f"{w} {path} {act}: {len(rows)}개 규칙대로 {bad[:4]}")
                await ctx.close()
        open(os.path.join(OUT, "sizes.txt"), "w").write("\n".join(report))
        check(not e, f"페이지 오류 없음 {e}")
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
