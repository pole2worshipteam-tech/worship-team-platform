# 4.3.3.1 시험 — 공고 · 신청서 질문 · 이미 지원한 연락처 · 취소 코드 (가짜 supabase) — 4.2.2 시험(run2.py) 틀을 불러 써요
#   python3 dev/tests/v42/run20.py <새 코드> <이전 코드(4.3.3)> [출력 폴더]
#   1) 공고 하나(우리 팀 '지금 모집'): 지원서가 이전 코드와 픽셀 · 글자 같음 — 맨 아래 새 줄('지원을 취소하려면')만 달라요
#   2) 공고 둘: 고르기 화면 · 고른 공고의 단계 줄 · 포지션 · 포지션별 질문 · 새 질문 종류 · 넣는 값(공고 · 답 · 취소 코드)
#   3) ?p=주소 이름 → 그 공고 바로 · 같은 연락처 오류 → '이미 지원한 연락처' 화면 · 지원 취소(맞음 · 틀림)
#   4) 관리: 공고 목록 · 공고 설정 세 탭 · 질문 고치기 창 · 보드 공고 고르기 · 지원서 삭제 단추 (페이지 오류 없음)
#   5) 크기 규칙: 새 단추 · 입력칸 높이 · 글자 크기 · 굵기 (390 · 1280)
import asyncio, os, sys, json, copy
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4331"
src = open(os.path.join(NEW, "dev/tests/v42/run2.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G2 = {"__name__": "v422base"}; exec(src, G2)
serve, open_with, fix_js, fixture, async_playwright, CHROME = (G2[k] for k in ["serve", "open_with", "fix_js", "fixture", "async_playwright", "CHROME"])
default_posting = fix_js.__globals__["default_posting"]
ALL = ["worship", "ops", "people", "comm"]
GG = {"ok": 0, "bad": 0}
def check(name, cond, info=""):
    GG["ok" if cond else "bad"] += 1
    print(("  ok  " if cond else "  BAD ") + name + ("" if cond else f"  {info}"))

def two_postings():
    t = default_posting(fixture())
    t["positions"][1]["is_recruiting"] = True
    band = next(p["code"] for p in t["positions"] if p.get("kind") == "band")
    t["postings"].append({"id": "p-band", "title": "21기 밴드", "status": "open", "positions": [band], "intro": None, "agree_note": None, "privacy_items": None,
                          "slug": "band", "sort_order": 10, "created_at": "2026-12-01T01:00:00Z", "cohort": 21, "opens_on": None, "closes_on": "2026-12-20"})
    t["posting_stages"] += [{"id": f"pb{i}", "posting_id": "p-band", "sort_order": i * 10, "kind": k, "name": n, "config": c, "hidden_at": None}
                            for i, (k, n, c) in enumerate([("doc", "서류 접수", {}), ("eval", "실기", {}), ("eval", "면접", {}), ("trainee", "수습", {"weeks": 6}), ("final", "정식 전환", {})], 1)]
    t["posting_questions"] += [
        {"id": "qb1", "posting_id": "p-band", "sort_order": 10, "kind": "many", "label": "쓰는 장비", "help": "실기 때 가져올 것", "options": [{"v": "1", "t": "개인 악기"}, {"v": "2", "t": "이펙터"}, {"v": "3", "t": "빌려야 해요"}], "required": True, "positions": [band], "field": None, "hidden_at": None},
        {"id": "qb2", "posting_id": "p-band", "sort_order": 20, "kind": "short", "label": "연주 경력", "help": None, "options": [], "required": False, "positions": None, "field": None, "hidden_at": None},
        {"id": "qb3", "posting_id": "p-band", "sort_order": 30, "kind": "long", "label": "지원 동기", "help": None, "options": [], "required": False, "positions": None, "field": "motivation", "hidden_at": None},
        {"id": "qb9", "posting_id": "p-band", "sort_order": 40, "kind": "short", "label": "숨긴 질문", "help": None, "options": [], "required": True, "positions": None, "field": None, "hidden_at": "2026-12-01T00:00:00Z"}]
    # 4.3.3.2 평가 단계: 실기(점수 1~5 · 평가자 = 나) · 면접(등급 · 평가자 = 다른 리더)
    admins = [m["id"] for m in t["members"] if m.get("role") == "admin"]
    other = next((x for x in admins if x != "u-lead"), admins[0])
    for st in t["posting_stages"]:
        if st["id"] == "pb2": st["config"] = {"evaluators": ["u-lead"], "scale": {"type": "score", "min": 1, "max": 5}, "rules": {"weak": {"max": 2, "count": 2}, "pass": {"avg": 4}}, "schedule": True}
        if st["id"] == "pb3": st["config"] = {"evaluators": [other], "scale": {"type": "grade", "grades": [{"k": "ok", "name": "충분", "pts": 3}, {"k": "mid", "name": "보완 필요", "pts": 2}, {"k": "weak", "name": "미흡", "pts": 1}]}, "rules": {"weak": {"k": "weak", "count": 1}}, "schedule": True}
    t["stage_eval_items"] = [{"stage_id": "pb2", "code": "tone", "area": "연주", "label": "톤", "sort_order": 10, "hidden_at": None},
                             {"stage_id": "pb2", "code": "feel", "area": "연주", "label": "그루브", "sort_order": 20, "hidden_at": None},
                             {"stage_id": "pb3", "code": "heart", "area": "태도", "label": "섬김의 마음", "sort_order": 10, "hidden_at": None},
                             {"stage_id": "ps2", "code": "listen", "area": "태도", "label": "듣는 자세", "sort_order": 10, "hidden_at": None}]
    t["interview_evaluations"] = [{"application_id": "ab1", "interviewer_id": "u-lead", "stage_id": "pb2", "scores": {"tone": "2", "feel": "1"}, "note": "리듬 보완"}]
    t["applications"] = t.get("applications", []) + [{"id": "ab1", "name": "밴드지원", "email": "b1@x.test", "phone": "010-0000-0009", "stage": "interview", "stage_id": "pb2", "created_at": "2026-11-21T03:00:00Z",
                          "applied_position": band, "gender": "m", "posting_id": "p-band", "answers": {"qb1": ["1", "2"], "qb2": "5년"}, "pledge_title": "서약서", "pledge_content": "함께 섬겨요", "pledged_at": "2026-11-21T03:00:00Z"}]
    t.setdefault("applications", [])
    t["applications"] += [{"id": "a1", "name": "새지원", "email": "a1@x.test", "phone": "010-0000-0001", "stage": "applied", "created_at": "2026-11-20T03:00:00Z", "applied_position": t["postings"][0]["positions"][0],
                           "gender": "f", "posting_id": "p-now", "answers": {}, "pledge_title": "서약서", "pledge_content": "함께 섬겨요", "pledged_at": "2026-11-20T03:00:00Z"}]
    return t, band

async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8965); serve(NEW, 8966)
    from PIL import Image, ImageChops
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print("1) 공고 하나 (우리 팀) — 지원서 픽셀 · 글자")
        shots, texts = {}, {}
        for port in (8965, 8966):
            e = []
            ctx, pg = await open_with(b, port, "apply.html", 390, fix_js(fixture()), e, ALL)
            await pg.wait_for_timeout(1200)
            texts[port] = await pg.evaluate("document.body.innerText"); await pg.screenshot(path=f"{OUT}/one_{port}.png", full_page=True)
            check(f"페이지 오류 없음 {port}", not e, e[:2]); await ctx.close()
        A, B = Image.open(f"{OUT}/one_8965.png").convert("RGB"), Image.open(f"{OUT}/one_8966.png").convert("RGB")
        if "지원을 취소하려면" in texts[8965]:   # 이전 코드가 4.3.3.1 뒤면 똑같아야 해요
            check("지원서 픽셀 0 (이전 코드도 4.3.3.1 뒤)", A.size == B.size and ImageChops.difference(A, B).getbbox() is None, (A.size, B.size))
            check("지원서 글자 같음", texts[8965] == texts[8966])
        else:
            h = A.size[1] - 120
            check("맨 아래 새 줄 위는 픽셀 0", ImageChops.difference(A.crop((0, 0, 390, h)), B.crop((0, 0, 390, h))).getbbox() is None)
            check("글자: '지원을 취소하려면'만 더해짐", texts[8966].replace("\n\n지원을 취소하려면", "") == texts[8965], [texts[8965][-80:], texts[8966][-80:]])
            check("높이 차이는 새 줄만큼", 0 < B.size[1] - A.size[1] <= 48, (A.size, B.size))

        print("2) 공고 둘 — 고르기 · 고른 공고 신청서 · 넣는 값")
        t, band = two_postings()
        e = []
        ctx, pg = await open_with(b, 8966, "apply.html", 390, fix_js(t), e, ALL)
        await pg.wait_for_timeout(1000)
        cards = await pg.evaluate("[...document.querySelectorAll('#pickList [data-p]')].map((x) => x.innerText)")
        check("고르기 화면에 공고 2개", len(cards) == 2 and not await pg.evaluate("document.getElementById('pick').classList.contains('hidden')"), cards)
        check("밴드 공고 카드: 마감 · 단계", "12/20 마감" in cards[1] and "서류 → 실기 → 면접 → 수습 6주 → 정식" in cards[1], cards[1:])
        await pg.screenshot(path=f"{OUT}/pick.png", full_page=True)
        await pg.click("#pickList [data-p='p-band']"); await pg.wait_for_timeout(500)
        steps = await pg.evaluate("[...document.querySelectorAll('#applySteps li')].map((x) => x.innerText.trim())")
        check("단계 줄 = 밴드 공고", steps == ["지원", "실기", "면접", "수습 6주", "정식 전환"], steps)
        check("소개: 5단계", "5단계" in await pg.inner_text("#applyIntro"))
        check("공고 이름 보임", (await pg.inner_text("#applyPosting")) == "21기 밴드")
        pos = await pg.evaluate("[...document.querySelectorAll('#positions input')].map((x) => x.value)")
        check("포지션 = 밴드 공고 것만", pos == [band], pos)
        check("자격 칸 없음(꼭 동의 질문 없음) · 제출 단추 열림", not await pg.evaluate("!!document.querySelector('[data-agree]')") and not await pg.evaluate("document.getElementById('submit').disabled"))
        check("숨긴 질문 안 보임", "숨긴 질문" not in await pg.inner_text("#qs"))
        hid = await pg.evaluate("document.querySelector('[data-q=qb1]').classList.contains('hidden')")
        check("포지션 고르기 전 '쓰는 장비' 숨김", hid)
        await pg.fill("#name", "홍길동"); await pg.fill("#phone", "01012345678"); await pg.fill("#email", "Hong@X.test")
        await pg.click(f"#positions label:has(input[value='{band}'])"); await pg.wait_for_timeout(100)
        check("포지션 고른 뒤 '쓰는 장비' 보임", not await pg.evaluate("document.querySelector('[data-q=qb1]').classList.contains('hidden')"))
        await pg.check("#pledgeAgree"); await pg.check("#privacyAgree")
        await pg.click("#submit"); await pg.wait_for_timeout(300)
        err = await pg.inner_text("#error")
        check("필수 '쓰는 장비' 빠지면 알려 줌", "쓰는 장비" in err, err)
        await pg.click("[data-q=qb1] label:has-text('이펙터')"); await pg.fill("[data-q=qb2] input", "3년"); await pg.fill("[data-q=qb3] textarea", "함께하고 싶어요")
        await pg.click("#submit"); await pg.wait_for_timeout(500)
        ins = await pg.evaluate("CALLS.filter((c) => c.table === 'applications' && c.op === 'insert').map((c) => c.payload)")
        v = ins[-1] if ins else {}
        check("넣는 값: 공고 · 포지션 · 이메일 소문자", v.get("posting_id") == "p-band" and v.get("applied_position") == band and v.get("email") == "hong@x.test", v)
        check("넣는 값: 답(새 질문) · 기본 칸(지원 동기)", v.get("answers") == {"qb1": ["2"], "qb2": "3년"} and v.get("motivation") == "함께하고 싶어요", v.get("answers"))
        check("넣는 값: 취소 코드 6자리 · 자격 칸은 안 보냄", len(str(v.get("cancel_code", ""))) == 6 and str(v.get("cancel_code", "")).isdigit() and "q_practice" not in v, v)
        done = await pg.evaluate("[!document.getElementById('done').classList.contains('hidden'), document.getElementById('doneCode').textContent]")
        check("완료 화면에 같은 취소 코드", done[0] and done[1] == v.get("cancel_code"), done)
        saved = await pg.evaluate("localStorage.getItem('apply.cancel')")
        check("기기에 코드 기억", saved and json.loads(saved).get("code") == v.get("cancel_code"), saved)
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("3) 주소로 바로 · 같은 연락처 · 지원 취소")
        e = []
        ctx, pg = await open_with(b, 8966, "apply.html?p=band", 390, fix_js(t), e, ALL)
        await pg.wait_for_timeout(900)
        check("?p=band → 밴드 신청서 바로", not await pg.evaluate("document.getElementById('form').classList.contains('hidden')") and (await pg.inner_text("#applyPosting")) == "21기 밴드")
        await ctx.close()
        t2 = copy.deepcopy(t); t2["postings"] = t2["postings"][:1]
        dupfix = fix_js(t2) + " window.FIX.insertError = { applications: '이미 지원한 연락처예요: 20기 싱어' }; window.FIX.rpc.cancel_application = { ok: true, posting: '20기 싱어' };"
        e = []
        ctx, pg = await open_with(b, 8966, "apply.html", 390, dupfix, e, ALL)
        await pg.wait_for_timeout(900)
        for q in ["qPractice", "qSunday", "qGroup"]: pass
        await pg.evaluate("document.querySelectorAll('[data-agree]').forEach((x) => { x.checked = true; x.dispatchEvent(new Event('change')); })")
        await pg.fill("#name", "가나"); await pg.fill("#phone", "01011112222"); await pg.fill("#email", "a@x.test")
        await pg.fill("#cohort", "39"); await pg.fill("#birth", "2000-01-01"); await pg.fill("#group", "새빛순"); await pg.click("[data-q] label:has-text('여')")
        await pg.click("#positions label >> nth=0"); await pg.check("#pledgeAgree"); await pg.check("#privacyAgree")
        await pg.click("#submit"); await pg.wait_for_timeout(500)
        dup = await pg.evaluate("[!document.getElementById('dup').classList.contains('hidden'), document.getElementById('dupText').innerText]")
        check("같은 연락처 → '이미 지원한 연락처' 화면 · 공고 이름 · 가린 번호", dup[0] and "20기 싱어" in dup[1] and "010-••••-2222" in dup[1], dup)
        await pg.screenshot(path=f"{OUT}/dup.png", full_page=True)
        await pg.click("#dupBack"); await pg.wait_for_timeout(200)
        check("돌아가면 쓰던 답 그대로", (await pg.input_value("#name")) == "가나" and (await pg.input_value("#group")) == "새빛순")
        await pg.click("#toCancel"); await pg.wait_for_timeout(200)
        check("취소 화면: 연락처 채워짐", (await pg.input_value("#cPhone")) == "010-1111-2222", await pg.input_value("#cPhone"))
        await pg.fill("#cCode", "12345"); await pg.click("#cGo"); await pg.wait_for_timeout(200)
        check("코드 6자리 아니면 알려 줌", "6자리" in await pg.inner_text("#cancelMsg"))
        await pg.fill("#cCode", "123456"); await pg.click("#cGo"); await pg.wait_for_timeout(200)
        check("한 번 더 누르라고 함(바로 안 지움)", "한 번 더" in await pg.inner_text("#cGo") and not await pg.evaluate("CALLS.some((c) => c.name === 'cancel_application')"))
        await pg.click("#cGo"); await pg.wait_for_timeout(400)
        call = await pg.evaluate("CALLS.filter((c) => c.name === 'cancel_application').map((c) => c.args)")
        check("취소 부름: 연락처 · 코드", call == [{"p_phone": "010-1111-2222", "p_code": "123456"}], call)
        check("취소 완료 문구", "지원을 취소하고 지원서를 지웠어요" in await pg.inner_text("#cancelMsg"))
        await pg.screenshot(path=f"{OUT}/cancel.png", full_page=True)
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()
        bad = fix_js(t2) + " window.FIX.rpc.cancel_application = { ok: false, error: '연락처나 취소 코드가 맞지 않아요.' };"
        ctx, pg = await open_with(b, 8966, "apply.html#cancel", 390, bad, [], ALL)
        await pg.wait_for_timeout(800)
        check("#cancel 주소 → 취소 화면", not await pg.evaluate("document.getElementById('cancel').classList.contains('hidden')"))
        await pg.fill("#cPhone", "01011112222"); await pg.fill("#cCode", "000000"); await pg.click("#cGo"); await pg.click("#cGo"); await pg.wait_for_timeout(300)
        check("틀린 코드 → 서버 문구", "맞지 않아요" in await pg.inner_text("#cancelMsg"))
        await ctx.close()

        print("4) 관리 화면")
        for w in (1280, 390):
            for path in ["admin.html#postings", "admin.html#posting/p-now", "admin.html#posting/p-band", "admin.html#pipeline", "admin.html#app/a1"]:
                e = []
                ctx, pg = await open_with(b, 8966, path, w, fix_js(t), e, ALL)
                await pg.wait_for_timeout(1300)
                body = await pg.inner_text("#content")
                if path.endswith("#postings"):
                    check(f"[{w}] 공고 목록 2개 · 단추", body.count("지원자 보기") == 2 and "+ 새 공고" in body, body[:120])
                if path.endswith("p-band") or path.endswith("p-now"):
                    for tab in ["basic", "stages", "form"]:
                        await pg.click(f".tabs [data-tab={tab}]"); await pg.wait_for_timeout(300)
                    body = await pg.inner_text("#content")
                    if path.endswith("p-band"):
                        check(f"[{w}] 신청서 탭: 질문 3개 · 숨긴 질문 1개", "질문 3개" in body.replace("3개 · 이", "질문 3개 · 이") and "숨긴 질문 1개" in body, body[:200])
                        await pg.click("[data-edit=qb1]"); await pg.wait_for_timeout(300)
                        m = await pg.evaluate("document.querySelector('#modalRoot')?.innerText || ''")
                        check(f"[{w}] 질문 고치기 창: 옵션 · 포지션", "옵션" in m and "어떤 포지션" in m, m[:100])
                        if w == 390: await pg.screenshot(path=f"{OUT}/qedit_{w}.png")
                        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
                        await pg.screenshot(path=f"{OUT}/form_{w}.png", full_page=True)
                        await pg.click(".tabs [data-tab=basic]"); await pg.wait_for_timeout(300)
                        tops = await pg.evaluate("['#pbTitle', '#pbCohort', '#pbOpen', '#pbClose'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top))")
                        if w == 1280: check(f"[{w}] 기본 탭 입력칸 줄 맞음 (이름 · 기수 / 접수 시작 · 마감)", tops[0] == tops[1] and tops[2] == tops[3], tops)
                        await pg.screenshot(path=f"{OUT}/basic_{w}.png", full_page=True)
                if path.endswith("#pipeline"):
                    segs = await pg.evaluate("[...document.querySelectorAll('#postingPick button')].map((x) => x.innerText)")
                    check(f"[{w}] 보드 공고 고르기", segs == ["전체", "지금 모집", "21기 밴드"], segs)
                    await pg.click("#postingPick [data-p='p-band']"); await pg.wait_for_timeout(300)
                    n = await pg.evaluate("document.querySelectorAll('.board .kcard').length")
                    check(f"[{w}] 밴드 공고를 고르면 그 공고 지원자만 (1명)", n == 1, n)
                    await pg.screenshot(path=f"{OUT}/board_{w}.png")
                if path.endswith("#app/a1"):
                    await pg.click(".tabs [data-tab=app]"); await pg.wait_for_timeout(300)
                    check(f"[{w}] 지원서 탭에 '지원서 삭제'", await pg.evaluate("!!document.getElementById('appDelete')"))
                check(f"[{w}] {path} 페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("6) 평가 단계 (4.3.3.2)")
        for w in (1280, 390):
            e = []
            ctx, pg = await open_with(b, 8966, "admin.html#pipeline", w, fix_js(t), e, ALL)
            await pg.wait_for_timeout(1200)
            await pg.click("#postingPick [data-p='p-band']"); await pg.wait_for_timeout(300)
            heads = await pg.evaluate("[...document.querySelectorAll('.board .col h2')].map((x) => x.innerText)")
            check(f"[{w}] 밴드 공고 보드 칸 = 그 공고 단계", heads == ["접수", "실기", "면접", "수습 6주", "정식 전환"], heads)
            card = await pg.evaluate("document.querySelector('.col[data-col=pb2] .kcard')?.innerText || ''")
            check(f"[{w}] 실기 칸에 카드 · 일정 미정 · ② 안내 차례 · 다음 = 면접으로 이동", "밴드지원" in card and "실기 일정 미정" in card and "② " in card and "면접으로 이동" in card, card)
            await pg.click(".col[data-col=pb2] .kcard .next"); await pg.wait_for_timeout(300)
            m = await pg.evaluate("document.querySelector('#modalRoot')?.innerText || ''")
            check(f"[{w}] 다음 → '실기 → 면접' 창 (일시 · 장소)", "실기 → 면접" in m and "면접 일시" in m, m[:80])
            await pg.click("#mOk"); await pg.wait_for_timeout(400)
            call = await pg.evaluate("CALLS.filter((c) => c.name === 'move_eval_stage').map((c) => c.args)")
            check(f"[{w}] move_eval_stage(지원서, 면접 단계)", call and call[-1]["p_id"] == "ab1" and call[-1]["p_stage_id"] == "pb3", call)
            check(f"[{w}] 보드 페이지 오류 없음", not e, e[:2]); await ctx.close()
            e = []
            ctx, pg = await open_with(b, 8966, "admin.html#app/ab1", w, fix_js(t), e, ALL)
            await pg.wait_for_timeout(1200)
            tabs = await pg.evaluate("[...document.querySelectorAll('.tabs [data-tab]')].map((x) => x.innerText)")
            check(f"[{w}] 상세 탭 = 실기 평가표 · 면접 평가표 · 지원서 · 안내 기록", tabs == ["실기 평가표", "면접 평가표", "지원서", "안내 기록"], tabs)
            stg = await pg.evaluate("[...document.querySelectorAll('.stages li')].map((x) => x.innerText)")
            check(f"[{w}] 단계 줄 = 공고 단계 (실기 진행 중)", stg == ["지원 완료", "실기", "면접", "수습", "정식 전환"], stg)
            v = await pg.inner_text(".verdict")
            check(f"[{w}] 참고 표시: '2점 이하' 2개 — 검토 · 판정 기준 두 줄", "'2점 이하' 2개" in v and "평균 4 이상이면 합격 기준 넘음" in v and "내 평가 2 / 2" in v, v)
            btns = await pg.evaluate("[...document.querySelectorAll('.seg[data-item=tone] button')].map((x) => x.innerText)")
            check(f"[{w}] 점수 척도 단추 1~5", btns == ["1", "2", "3", "4", "5"], btns)
            await pg.click(".seg[data-item=tone] button[data-v='5']"); await pg.wait_for_timeout(300)
            up = await pg.evaluate("CALLS.filter((c) => c.table === 'interview_evaluations' && c.op === 'upsert').map((c) => c.payload)")
            check(f"[{w}] 저장: 단계 · 점수", up and up[-1].get("stage_id") == "pb2" and up[-1]["scores"] == {"tone": "5", "feel": "1"}, up[-1:] )
            if w == 1280: await pg.screenshot(path=f"{OUT}/eval_{w}.png", full_page=True)
            await pg.click(".tabs [data-tab='eval:pb3']"); await pg.wait_for_timeout(300)
            v2 = await pg.inner_text("#tabBody")
            check(f"[{w}] 면접 평가표: 평가자가 아니면 읽기만", "평가자가 아니라서 읽기만 해요" in v2 and not await pg.evaluate("!!document.querySelector('.seg[data-item]')"), v2[:80])
            check(f"[{w}] 상세 페이지 오류 없음", not e, e[:2]); await ctx.close()
            e = []
            ctx, pg = await open_with(b, 8966, "admin.html#posting/p-band", w, fix_js(t), e, ALL)
            await pg.wait_for_timeout(1200)
            await pg.click(".tabs [data-tab=stages]"); await pg.wait_for_timeout(300)
            li = await pg.inner_text("#tabBody")
            check(f"[{w}] 전형 탭: 실기 2항목 · 1 – 5점 · 면접 평가자", "2항목 · 1 – 5점" in li and "1항목 · 충분 / 보완 필요 / 미흡" in li, li[:300])
            await pg.click("[data-sedit=pb2]"); await pg.wait_for_timeout(300)
            ed = await pg.inner_text("#stEditor")
            check(f"[{w}] 단계 설정: 평가자 · 평가표 · 척도 · 참고 표시", all(x in ed for x in ["평가자", "평가표", "척도", "참고 표시", "검토 필요", "합격 기준 넘음"]) and await pg.input_value("[data-il='1']") == "그루브", ed[:120])
            dis = await pg.evaluate("[...document.querySelectorAll('#seType button')].map((x) => x.disabled)")
            check(f"[{w}] 쓴 평가가 있으면 척도 종류 고정", dis == [True, False], dis)
            await pg.fill("[data-il='0']", "톤 · 소리"); await pg.click("#seSave"); await pg.wait_for_timeout(400)
            m = await pg.evaluate("document.querySelector('#modalRoot')?.innerText || ''")
            await pg.click("#mOk") if m else None; await pg.wait_for_timeout(300)
            up = await pg.evaluate("CALLS.filter((c) => c.table === 'stage_eval_items' && c.op === 'upsert').map((c) => c.payload)")
            check(f"[{w}] 단계 저장: 항목 이름 바뀜", up and up[-1][0]["label"] == "톤 · 소리", up[-1:])
            if w == 390: await pg.click(".tabs [data-tab=stages]"); await pg.wait_for_timeout(200); await pg.click("[data-sedit=pb2]"); await pg.wait_for_timeout(300); await pg.screenshot(path=f"{OUT}/stage_{w}.png", full_page=True)
            check(f"[{w}] 공고 설정 페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("5) 크기 규칙")
        SPEC = {".btn-sm": (32, 12, 500), ".btn:not(.btn-sm):not(.btn-block)": (36, 14, 500), ".seg button": (36, 12, None), ".segbar button": (32, 14, 500), ".input:not(textarea)": (34, 14, 400), ".select": (34, 14, 400)}
        for w in (390, 1280):
            for path, sels in [("admin.html#posting/p-band", [".btn-sm", ".btn:not(.btn-sm):not(.btn-block)", ".seg button", ".input:not(textarea)"]), ("admin.html#posting/p-band@stage", [".btn-sm", ".btn:not(.btn-sm):not(.btn-block)", ".seg button", ".segbar button", ".input:not(textarea)"]), ("admin.html#app/ab1", [".seg button"]), ("admin.html#pipeline", [".segbar button", ".btn-sm"]), ("apply.html#cancel", [".btn:not(.btn-sm):not(.btn-block)"])]:
                stage = path.endswith("@stage"); path = path.replace("@stage", "")
                ctx, pg = await open_with(b, 8966, path, w, fix_js(t), [], ALL)
                await pg.wait_for_timeout(1200)
                if stage: await pg.click(".tabs [data-tab=stages]"); await pg.wait_for_timeout(200); await pg.click("[data-sedit=pb2]"); await pg.wait_for_timeout(300)
                for sel in sels:
                    m = await pg.evaluate(f"""[...document.querySelectorAll('#content {sel}, main {sel}')].filter((x) => x.offsetParent).map((x) => {{ const r = x.getBoundingClientRect(), c = getComputedStyle(x); return [Math.round(r.height), parseFloat(c.fontSize), +c.fontWeight]; }})""")
                    hh, fs, fw = SPEC[sel]
                    okm = [x for x in m if x[0] == hh and x[1] == fs and (fw is None or x[2] == fw)]
                    check(f"[{w}] {path.split('#')[-1]} {sel} {hh} · {fs}{'' if fw is None else ' · ' + str(fw)} ({len(m)}개)", m and len(okm) == len(m), sorted(set(map(tuple, m))))
                await ctx.close()
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}")

asyncio.run(main())
