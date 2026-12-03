# 4.3.3.3 시험 — 수습 단계 설정: 주 수 · 한 주의 시작 · 주차 · 기록 칸 · 안내 문구 연결 (가짜 supabase) — 4.3.3.1 시험(run20.py) 틀을 불러 써요
#   python3 dev/tests/v42/run21.py <새 코드> <이전 코드(4.3.3.2)> [출력 폴더]
#   1) 6주 공고(밴드): 보드 카드 주차 막대 6칸 · 3주차 문구 차례 · 상세 수습 기록 6주 · 리더 안내 · 출석에서 가져온 칸 · 새 기록 칸 저장
#   2) 공고 설정 › 전형 › 수습: 요약 · 설정 열기 · 주 수 늘리기 · 칸 종류 · 기록 칸 더하기 · 저장 값 · 진행 중 수습생 영향 창
#   3) 수습 없는 공고(서류 → 정식): '정식 전환' 단추 · 계정 만들기(direct) · '+ 수습 단계'
#   4) 수습생 홈: 6주 · 제목 같은 주 묶기 · 이번 주 일정(연습 · 예배 날 줄)
#   5) 크기 규칙: 수습 설정 칸 단추 · 입력칸 (390 · 1280)
import asyncio, os, sys, json, copy, datetime
from zoneinfo import ZoneInfo
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4333"
src = open(os.path.join(NEW, "dev/tests/v42/run20.py"), encoding="utf-8").read()
src = src[:src.rindex("async def main():")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v4331base"}; exec(src, G)
serve, open_with, fix_js, async_playwright, CHROME, two_postings, ALL = (G[k] for k in ["serve", "open_with", "fix_js", "async_playwright", "CHROME", "two_postings", "ALL"])
GG = {"ok": 0, "bad": 0}
def check(name, cond, info=""):
    GG["ok" if cond else "bad"] += 1
    print(("  ok  " if cond else "  BAD ") + name + ("" if cond else f"  {info}"))
TODAY = datetime.datetime.now(ZoneInfo("Asia/Seoul")).date()
def sat_before(d):   # 지난 토요일(오늘 포함)
    return d - datetime.timedelta(days=(d.weekday() - 5) % 7)

BAND_TR = {"weeks": 6, "week_start": "practice", "remind": True,
           "items": [{"week": 1, "title": "참관", "desc": "지켜봐요", "plan": "", "leader_note": "", "template_code": ""},
                     {"week": 2, "title": "참관", "desc": "지켜봐요", "plan": "", "leader_note": "", "template_code": ""},
                     {"week": 3, "title": "부담 적은 투입", "desc": "축도 · 봉헌송 연습", "plan": "", "leader_note": "싱어 리더 옆자리", "template_code": "5"},
                     {"week": 4, "title": "실전 연습", "desc": "", "plan": "", "leader_note": "", "template_code": ""},
                     {"week": 5, "title": "주일 라인업 한 번", "desc": "", "plan": "", "leader_note": "", "template_code": "6"},
                     {"week": 6, "title": "전환 면담", "desc": "", "plan": "", "leader_note": "", "template_code": ""}],
           "fields": [{"key": "sat_attended", "label": "토요 연습", "kind": "attend", "source": "practice"},
                      {"key": "sun_attended", "label": "주일 참관", "kind": "check"},
                      {"key": "leader_id", "label": "나눔 리더", "kind": "person"},
                      {"key": "f_share", "label": "나눔 3줄", "kind": "memo"}],
           "service_row": {"title": "오전 9시 세팅 참관", "sub": "예배 후 나눔"}}

def fx():
    t, band = two_postings()
    for st in t["posting_stages"]:
        if st["id"] == "pb4": st["config"] = copy.deepcopy(BAND_TR)
    start = sat_before(TODAY) - datetime.timedelta(days=14)   # 이번 주 = 3주차
    tr = {"id": "u-tr", "name": "수습밴드", "email": "tr@x.com", "role": "member", "status": "trainee", "is_active": True, "main_position": band, "must_change_password": False}
    t["members"].append(tr)
    t["applications"].append({"id": "ab2", "name": "수습밴드", "email": "tr@x.com", "phone": "010-0000-0010", "stage": "trainee", "stage_id": "pb4", "created_at": "2026-11-01T03:00:00Z",
                              "applied_position": band, "gender": "m", "posting_id": "p-band", "answers": {}, "trainee_start": start.isoformat(), "user_id": "u-tr",
                              "pledge_title": "서약서", "pledge_content": "함께", "pledged_at": "2026-11-01T03:00:00Z"})
    t["trainee_weeks"] = [{"application_id": "ab2", "week": 1, "leader_id": "u-lead", "sat_attended": None, "sun_attended": True, "note": None, "values": {"f_share": "첫 주 잘 적응"}, "updated_by": "u-lead", "updated_at": "2026-11-20T03:00:00Z"}]
    t.setdefault("team_meetings", []).append({"id": "tmw1", "meeting_date": start.isoformat(), "meeting_status": "yes"})
    t.setdefault("attendance", []).append({"meeting_id": "tmw1", "member_id": "u-tr", "kind": "practice", "status": "late", "team_meetings": {"meeting_date": start.isoformat()}})
    t["message_templates"] = [{"code": "5", "title": "⑤ 3주차 실전 투입 예고", "timing": "3주차 시작 전", "sensitive": False, "sort_order": 7, "body": "안녕하세요, [이름]님."},
                              {"code": "6", "title": "⑥ 인터뷰 일정 안내", "timing": "5주차 시작 전", "sensitive": False, "sort_order": 8, "body": "안녕하세요, [이름]님."},
                              {"code": "7", "title": "⑦ 전환 통보·환영", "timing": "전환", "sensitive": False, "sort_order": 9, "body": "[이름]님 환영해요"}]
    # 수습 없는 공고 (서류 → 정식)
    t["postings"].append({"id": "p-solo", "title": "객원 등록", "status": "open", "positions": [band], "intro": None, "agree_note": None, "privacy_items": None,
                          "slug": "solo", "sort_order": 20, "created_at": "2026-12-01T02:00:00Z", "cohort": None, "opens_on": None, "closes_on": None})
    t["posting_stages"] += [{"id": "pso1", "posting_id": "p-solo", "sort_order": 10, "kind": "doc", "name": "서류 접수", "config": {}, "hidden_at": None},
                            {"id": "pso2", "posting_id": "p-solo", "sort_order": 20, "kind": "final", "name": "정식 전환", "config": {}, "hidden_at": None}]
    t["applications"].append({"id": "as1", "name": "바로정식", "email": "s1@x.test", "phone": "010-0000-0020", "stage": "applied", "stage_id": "pso1", "created_at": "2026-11-28T03:00:00Z",
                              "applied_position": band, "gender": "f", "posting_id": "p-solo", "answers": {}, "pledge_title": "서약서", "pledge_content": "함께", "pledged_at": "2026-11-28T03:00:00Z"})
    return t, band, start

async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(NEW, 8986)
    t, band, start = fx()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print("1) 6주 공고 — 보드 · 상세 수습 기록")
        for w in (1280, 390):
            e = []
            ctx, pg = await open_with(b, 8986, "admin.html#pipeline", w, fix_js(t), e, ALL)
            await pg.wait_for_timeout(1200)
            await pg.click("#postingPick [data-p='p-band']"); await pg.wait_for_timeout(300)
            heads = await pg.evaluate("[...document.querySelectorAll('.board .col h2')].map((x) => x.innerText)")
            check(f"[{w}] 밴드 보드 칸 = 수습 6주", "수습 6주" in heads, heads)
            card = await pg.evaluate("document.querySelector('.kcard[data-id=ab2]')?.innerText || ''")
            bars = await pg.evaluate("document.querySelectorAll('.kcard[data-id=ab2] .weeks span').length")
            now = await pg.evaluate("[...document.querySelectorAll('.kcard[data-id=ab2] .weeks span')].findIndex((x) => x.classList.contains('now')) + 1")
            check(f"[{w}] 수습 카드: 주차 막대 6칸 · 3주차", bars == 6 and now == 3 and "수습 3주차" in card, (bars, now, card))
            check(f"[{w}] 3주차에 연결한 ⑤ 문구가 차례", "⑤ 3주차 실전 투입 예고 보내기" in card, card)
            check(f"[{w}] 보드 페이지 오류 없음", not e, e[:2]); await ctx.close()

            e = []
            ctx, pg = await open_with(b, 8986, "admin.html#app/ab2", w, fix_js(t), e, ALL)
            await pg.wait_for_timeout(1300)
            stg = await pg.evaluate("[...document.querySelectorAll('.stages li')].map((x) => x.innerText)")
            check(f"[{w}] 단계 줄: 수습 3주차", "수습 3주차" in stg, stg)
            rows = await pg.evaluate("document.querySelectorAll('.weekrow').length")
            check(f"[{w}] 수습 기록 6주", rows == 6, rows)
            r1 = await pg.inner_text(".weekrow[data-week='1']")
            check(f"[{w}] 1주: 출석에서 가져온 '지각' · 주일 참관 체크 · 나눔 3줄 값", "지각" in r1 and "주일 참관" in r1 and await pg.input_value(".weekrow[data-week='1'] textarea[data-field=f_share]") == "첫 주 잘 적응", r1[:200])
            r3 = await pg.inner_text(".weekrow[data-week='3']")
            check(f"[{w}] 3주: 리더 안내 보임 · 지금 주", "싱어 리더 옆자리" in r3 and await pg.evaluate("document.querySelector('.weekrow[data-week=\"3\"]').classList.contains('now')"), r3[:120])
            check(f"[{w}] 출석에서 가져온 칸은 단추가 없음", not await pg.evaluate("!!document.querySelector('.weekrow .seg[data-field=sat_attended]')"))
            if w == 1280: await pg.screenshot(path=f"{OUT}/weeks_{w}.png", full_page=True)
            await pg.click(".weekrow[data-week='3'] .seg[data-field=sun_attended] [data-v=true]")
            await pg.select_option(".weekrow[data-week='3'] select[data-field=leader_id]", "u-lead")
            await pg.fill(".weekrow[data-week='3'] textarea[data-field=f_share]", "  화음 연습  ")
            await pg.click(".weekrow[data-week='3'] [data-save]"); await pg.wait_for_timeout(400)
            call = await pg.evaluate("CALLS.filter((c) => c.name === 'save_trainee_week').map((c) => c.args)")
            check(f"[{w}] 저장: save_trainee_week(지원서 · 3주 · 칸 key로)", call and call[-1]["p_week"] == 3 and call[-1]["p_after"] == {"sun_attended": True, "leader_id": "u-lead", "f_share": "화음 연습"}
                  and call[-1]["p_before"] == {"sun_attended": None, "leader_id": None, "f_share": None}, call[-1:])
            dec = await pg.evaluate("document.querySelector('.decision')?.innerText || ''")
            check(f"[{w}] 결정 칸: 수습 6주를 마치고 결정", "수습 6주를 마치고 결정" in dec, dec)
            check(f"[{w}] 상세 페이지 오류 없음", not e, e[:2]); await ctx.close()

        # 동시 수정 — 서버가 PT409를 돌려주면 칸 이름으로 알려 줌
        conflict = fix_js(t) + " window.FIX.rpc.save_trainee_week = { error: { code: 'PT409', message: '먼저', details: JSON.stringify([{ field: 'f_share', label: 'f_share', now: '다른 리더 글' }]) } };"
        e = []
        ctx, pg = await open_with(b, 8986, "admin.html#app/ab2", 1280, conflict, e, ALL)
        await pg.wait_for_timeout(1300)
        await pg.fill(".weekrow[data-week='2'] textarea[data-field=f_share]", "내 글"); await pg.click(".weekrow[data-week='2'] [data-save]"); await pg.wait_for_timeout(400)
        cb = await pg.evaluate("document.querySelector('.weekrow[data-week=\"2\"] [data-wconflict]').innerText")
        check("동시 수정: '나눔 3줄 · 지금 다른 리더 글'", "나눔 3줄" in cb and "다른 리더 글" in cb, cb)
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("2) 공고 설정 › 전형 › 수습")
        for w in (1280, 390):
            e = []
            ctx, pg = await open_with(b, 8986, "admin.html#posting/p-band", w, fix_js(t), e, ALL)
            await pg.wait_for_timeout(1200)
            await pg.click(".tabs [data-tab=stages]"); await pg.wait_for_timeout(300)
            li = await pg.inner_text("#tabBody")
            check(f"[{w}] 전형 탭: 수습 6주 · 기록 칸 4개 · 문구 2개", "6주 · 기록 칸 4개 · 문구 2개" in li, li[:400])
            check(f"[{w}] 수습이 있으면 '+ 수습 단계' 없음", not await pg.evaluate("!!document.getElementById('stAddTr')"))
            await pg.click("[data-sedit=pb4]"); await pg.wait_for_timeout(300)
            ed = await pg.inner_text("#stEditor")
            check(f"[{w}] 수습 설정: 주 수 · 한 주의 시작 · 주차 · 기록 칸 · 알림", all(x in ed for x in ["주 수", "한 주의 시작", "주차", "주마다 남길 기록 칸", "주마다 기록 알림 보내요", "진행 중인 수습생 1명"]) and "6주" in await pg.inner_text("#trN"), ed[:200])
            check(f"[{w}] 주차 줄 6개 · 3주 문구 = ⑤", await pg.evaluate("document.querySelectorAll('[data-wk]').length") == 6 and await pg.input_value("[data-wk='3'] [data-k=template_code]") == "5")
            dis = await pg.evaluate("[...document.querySelectorAll('[data-fkind=\"2\"] button')].map((x) => x.disabled)")
            check(f"[{w}] 표 칸(나눔 리더)은 사람 고르기만", dis == [True, True, False, True], dis)
            if w == 390: await pg.screenshot(path=f"{OUT}/editor_{w}.png", full_page=True)
            await pg.click("#trPlus"); await pg.wait_for_timeout(150)
            check(f"[{w}] + 누르면 7주 · 주차 줄 7개", (await pg.inner_text("#trN")) == "7주" and await pg.evaluate("document.querySelectorAll('[data-wk]').length") == 7)
            await pg.fill("[data-wk='7'] [data-k=title]", "정식 전환 준비")
            await pg.click("[data-fkind='3'] [data-v=check]"); await pg.wait_for_timeout(100)
            await pg.click("#trAddF"); await pg.wait_for_timeout(100)
            await pg.fill("[data-fi='4'] [data-k=label]", "기도제목")
            await pg.click("[data-wdown='0']"); await pg.wait_for_timeout(100)
            check(f"[{w}] 주차 ↓: 1주 ↔ 2주 내용 바꿈 (입력칸 값 유지)", await pg.input_value("[data-wk='2'] [data-k=title]") == "참관" and await pg.input_value("[data-wk='7'] [data-k=title]") == "정식 전환 준비")
            await pg.click("#trSave"); await pg.wait_for_timeout(300)
            m = await pg.evaluate("document.querySelector('#modalRoot')?.innerText || ''")
            check(f"[{w}] 진행 중 수습생 영향 창: 주 수 늘림", "6주 → 7주" in m and "1명" in m, m[:200])
            await pg.click("#mOk"); await pg.wait_for_timeout(400)
            up = await pg.evaluate("CALLS.filter((c) => c.table === 'posting_stages' && c.op === 'update').map((c) => c.payload)")
            cfg = (up[-1] if up else {}).get("config", {})
            f = cfg.get("fields", [])
            check(f"[{w}] 저장 값: 7주 · 7주 제목 · 기록 칸 5개", cfg.get("weeks") == 7 and len(cfg.get("items", [])) == 7 and cfg["items"][6]["title"] == "정식 전환 준비" and len(f) == 5, cfg)
            check(f"[{w}] 메모 → 체크로 바꾼 새 칸은 key를 새로 (예전 값은 숨김)", f and f[3]["kind"] == "check" and f[3]["key"] != "f_share" and f[3]["key"].startswith("f_"), f[3:4])
            check(f"[{w}] 더한 칸: 기도제목 · 메모", f[4]["label"] == "기도제목" and f[4]["kind"] == "memo", f[4:])
            check(f"[{w}] 출석 칸은 source · 예배 날 줄 그대로", f[0].get("source") == "practice" and cfg.get("service_row") == BAND_TR["service_row"], (f[0], cfg.get("service_row")))
            check(f"[{w}] 공고 설정 페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("3) 수습 없는 공고 (서류 → 정식)")
        e = []
        ctx, pg = await open_with(b, 8986, "admin.html#pipeline", 1280, fix_js(t), e, ALL)
        await pg.wait_for_timeout(1200)
        await pg.click("#postingPick [data-p='p-solo']"); await pg.wait_for_timeout(300)
        heads = await pg.evaluate("[...document.querySelectorAll('.board .col h2')].map((x) => x.innerText)")
        check("보드 칸 = 접수 · 정식 전환", heads == ["접수", "정식 전환"], heads)
        nx = await pg.evaluate("document.querySelector('.kcard[data-id=as1] .next')?.innerText || ''")
        check("다음 단추 = 정식 전환", nx == "정식 전환", nx)
        await pg.click(".kcard[data-id=as1] .next"); await pg.wait_for_timeout(500)
        m = await pg.evaluate("document.querySelector('#modalRoot')?.innerText || ''")
        check("창: 접수 → 정식 전환 · 계정", "접수 → 정식 전환" in m and "계정" in m, m[:120])
        reqs = []
        pg.on("request", lambda r: reqs.append((r.url, r.post_data)) if "/api/" in r.url else None)
        await pg.click("#mOk"); await pg.wait_for_timeout(600)
        body = [json.loads(d) for u, d in reqs if "start-trainee" in u and d]
        check("계정 만들기: direct", body and body[-1].get("direct") is True and body[-1].get("applicationId") == "as1", body)
        check("보드 페이지 오류 없음", not e, e[:2]); await ctx.close()
        e = []
        ctx, pg = await open_with(b, 8986, "admin.html#posting/p-solo", 1280, fix_js(t), e, ALL)
        await pg.wait_for_timeout(1200)
        await pg.click(".tabs [data-tab=stages]"); await pg.wait_for_timeout(300)
        check("수습이 없으면 '+ 수습 단계'", await pg.evaluate("!!document.getElementById('stAddTr')"))
        await pg.click("#stAddTr"); await pg.wait_for_timeout(400)
        ins = await pg.evaluate("CALLS.filter((c) => c.table === 'posting_stages' && c.op === 'insert').map((c) => c.payload)")
        check("수습 단계 넣기: 서류와 정식 사이 · 4주", ins and ins[-1]["kind"] == "trainee" and ins[-1]["sort_order"] == 15 and ins[-1]["config"] == {"weeks": 4}, ins[-1:])
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("4) 수습생 홈")
        plan = {k: BAND_TR[k] for k in ["weeks", "week_start", "service_row"]}
        plan["items"] = [{k: x[k] for k in ["week", "title", "desc", "plan"]} for x in BAND_TR["items"]]
        mfix = fix_js(t, uid="u-tr") + " window.FIX.rpc.my_trainee_plan = %s; window.FIX.rpc.my_trainee_postpones = [];" % json.dumps(plan, ensure_ascii=False)
        e = []
        ctx, pg = await open_with(b, 8986, "me.html#home", 390, mfix, e, ALL)
        await pg.wait_for_timeout(1500)
        home = await pg.inner_text("#view-home")
        check("hero: 3주차 / 6주 · 제목 · 설명", "3주차 / 6주" in home and "부담 적은 투입" in home and "축도 · 봉헌송 연습" in home, home[:200])
        check("주차 막대 6칸 · 3칸 켬", await pg.evaluate("[document.querySelectorAll('.weekbar span').length, document.querySelectorAll('.weekbar span.on').length]") == [6, 3])
        check("과정: 수습 6주 과정 · 1~2주 묶음 · 6주 전환 면담", "수습 6주 과정" in home and "1~2주" in home and "전환 면담" in home, home)
        check("이번 주 일정: 연습 줄(설명) · 예배 날 줄", "팀 연습" in home and "오전 9시 세팅 참관" in home and "예배 후 나눔" in home, home)
        await pg.screenshot(path=f"{OUT}/home.png", full_page=True)
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()
        nofix = fix_js(t, uid="u-tr") + " window.FIX.rpc.my_trainee_plan = null; window.FIX.rpc.my_trainee_postpones = [];"
        e = []
        ctx, pg = await open_with(b, 8986, "me.html#home", 390, nofix, e, ALL)
        await pg.wait_for_timeout(1500)
        home = await pg.inner_text("#view-home")
        check("설정이 없으면(054 전) 5주 · 중립 제목", "3주차 / 5주" in home and "3주차" in home and "수습 5주 과정" in home, home[:200])
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("5) 크기 규칙")
        SPEC = {".btn-sm": (32, 12, 500), ".btn:not(.btn-sm):not(.btn-block)": (36, 14, 500), ".seg button": (36, 12, None), ".input:not(textarea)": (34, 14, 400), ".select": (34, 14, 400)}
        for w in (390, 1280):
            ctx, pg = await open_with(b, 8986, "admin.html#posting/p-band", w, fix_js(t), [], ALL)
            await pg.wait_for_timeout(1200)
            await pg.click(".tabs [data-tab=stages]"); await pg.wait_for_timeout(200); await pg.click("[data-sedit=pb4]"); await pg.wait_for_timeout(300)
            for sel in SPEC:
                m = await pg.evaluate(f"""[...document.querySelectorAll('#stEditor {sel}')].filter((x) => x.offsetParent).map((x) => {{ const r = x.getBoundingClientRect(), c = getComputedStyle(x); return [Math.round(r.height), parseFloat(c.fontSize), +c.fontWeight]; }})""")
                hh, fs, fw = SPEC[sel]
                okm = [x for x in m if x[0] == hh and x[1] == fs and (fw is None or x[2] == fw)]
                check(f"[{w}] 수습 설정 {sel} {hh} · {fs}{'' if fw is None else ' · ' + str(fw)} ({len(m)}개)", m and len(okm) == len(m), sorted(set(map(tuple, m))))
            await ctx.close()
            ctx, pg = await open_with(b, 8986, "admin.html#app/ab2", w, fix_js(t), [], ALL)
            await pg.wait_for_timeout(1300)
            for sel in [".seg button", ".select", ".btn-sm"]:
                m = await pg.evaluate(f"""[...document.querySelectorAll('#tabBody {sel}')].filter((x) => x.offsetParent).map((x) => {{ const r = x.getBoundingClientRect(), c = getComputedStyle(x); return [Math.round(r.height), parseFloat(c.fontSize), +c.fontWeight]; }})""")
                hh, fs, fw = SPEC[sel]
                okm = [x for x in m if x[0] == hh and x[1] == fs and (fw is None or x[2] == fw)]
                check(f"[{w}] 수습 기록 {sel} {hh} · {fs} ({len(m)}개)", m and len(okm) == len(m), sorted(set(map(tuple, m))))
            await ctx.close()
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}")

asyncio.run(main())
