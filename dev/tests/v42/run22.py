# 4.3.3.4 시험 — 평가 단계 결과 목록 · 들어올 때 문구 (가짜 supabase) — run20.py 틀을 불러 써요
#   python3 dev/tests/v42/run22.py <새 코드> <이전 코드(4.3.3.3)> [출력 폴더]
#   1) 기본(설정 없음): 실기 → 면접 결과 칩 '합격 · 조건부 합격' · 조건 칸 · 문구 없음 · move_eval_stage(결과 · 조건)
#   2) 접수 → 첫 평가 단계: 들어올 때 문구 기본 ② / '보내지 않음'이면 문구 없이
#   3) 결과를 바꾼 면접: 종료 사유 = 그 단계 '종료' 결과 + 중도 하차 (뺀 결과는 안 보임) · 결과 문구 · advance_application(새 key)
#   4) 면접 → 수습: '다음 단계로' 결과만 · 기본 문구 ④ · 결과 이름이 기록 · 상세에 보임
#   5) 단계 설정 › 결과: 기본 5줄 · 이름 · 그다음 · 문구 · + 결과 · 저장 값 · 고치지 않으면 results를 안 적음 · 쓴 결과 빼기 = 숨김
#   6) 크기 규칙: 결과 칸 단추 · 입력칸 · 고르기 칸 (390 · 1280)
import asyncio, os, sys, json, copy
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4334"
src = open(os.path.join(NEW, "dev/tests/v42/run20.py"), encoding="utf-8").read()
src = src[:src.rindex("async def main():")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v4331base"}; exec(src, G)
serve, open_with, fix_js, async_playwright, CHROME, two_postings, ALL = (G[k] for k in ["serve", "open_with", "fix_js", "async_playwright", "CHROME", "two_postings", "ALL"])
GG = {"ok": 0, "bad": 0}
def check(name, cond, info=""):
    GG["ok" if cond else "bad"] += 1
    print(("  ok  " if cond else "  BAD ") + name + ("" if cond else f"  {info}"))

PB3_RES = [{"key": "pass", "label": "합격", "tone": "ok", "then": "next", "template_code": "auto"},
           {"key": "r_next", "label": "다음 기수 우선", "tone": "gray", "then": "close", "template_code": "3-hold"},
           {"key": "hold", "label": "보류", "tone": "mid", "then": "close", "template_code": "auto", "hidden": True}]
def app(i, name, stage, sid, **kw):
    return {"id": i, "name": name, "email": f"{i}@x.test", "phone": f"010-0000-{abs(hash(i)) % 9000 + 1000}", "stage": stage, "stage_id": sid, "created_at": "2026-11-25T03:00:00Z",
            "applied_position": kw.pop("pos"), "gender": "m", "posting_id": "p-band", "answers": {}, "pledge_title": "서약서", "pledge_content": "함께", "pledged_at": "2026-11-25T03:00:00Z", **kw}
def fx():
    t, band = two_postings()
    for st in t["posting_stages"]:
        if st["id"] == "pb3": st["config"] = {**st["config"], "results": copy.deepcopy(PB3_RES)}
    t["applications"] += [app("ab0", "접수밴드", "applied", "pb1", pos=band), app("ab3", "면접밴드", "interview", "pb3", pos=band),
                          app("ab9", "끝난밴드", "closed", "pb3", pos=band, closed_reason="r_next", interview_result="r_next", closed_from="interview")]
    tpls = [("2", "② 면접 일정 안내", "면접 [면접 일시]"), ("3-hold", "③ 결과 (보류)", "[이름]님 보류"), ("4", "④ 수습 시작 안내", "[이름]님 [임시 비밀번호]"), ("6", "⑥ 인터뷰 일정 안내", "인터뷰"), ("7", "⑦ 전환 통보·환영", "환영")]
    t["message_templates"] = [{"code": c, "title": ti, "timing": ti, "sensitive": False, "sort_order": n, "body": b} for n, (c, ti, b) in enumerate(tpls)]
    return t, band

async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(NEW, 8987)
    t, band = fx()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        async def board(w=1280, fx_js=None):
            e = []
            ctx, pg = await open_with(b, 8987, "admin.html#pipeline", w, fx_js or fix_js(t), e, ALL)
            await pg.wait_for_timeout(1200)
            await pg.click("#postingPick [data-p='p-band']"); await pg.wait_for_timeout(300)
            return ctx, pg, e
        modal = lambda pg: pg.evaluate("document.querySelector('#modalRoot')?.innerText || ''")

        print("1) 기본 결과: 실기 → 면접")
        ctx, pg, e = await board()
        await pg.click(".kcard[data-id=ab1] .next"); await pg.wait_for_timeout(400)
        chips = await pg.evaluate("[...document.querySelectorAll('#res button')].map((x) => x.innerText)")
        check("결과 칩 = 합격 · 조건부 합격 (다음이 수습이 아니면 '수습 전환' 없이)", chips == ["합격", "조건부 합격"], chips)
        check("면접에 들어올 때 문구 기본 = 없음 (첫 평가 단계가 아님)", await pg.evaluate("document.getElementById('evMsg').classList.contains('hidden')") and (await pg.inner_text("#mOk")) == "면접으로 옮기기")
        await pg.click("#res [data-v=pass_cond]"); await pg.wait_for_timeout(100)
        check("조건부 → 조건 칸 보임", await pg.evaluate("!document.getElementById('condWrap').classList.contains('hidden')"))
        await pg.click("#mOk"); await pg.wait_for_timeout(300)
        check("조건 없이 누르면 안 옮겨요", not await pg.evaluate("CALLS.some((c) => c.name === 'move_eval_stage')"))
        await pg.fill("#cond", " 리듬 보완 "); await pg.click("#mOk"); await pg.wait_for_timeout(400)
        mv = await pg.evaluate("CALLS.filter((c) => c.name === 'move_eval_stage').map((c) => c.args)")
        check("move_eval_stage(결과 pass_cond · 조건)", mv and mv[-1]["p_stage_id"] == "pb3" and mv[-1]["p_result"] == "pass_cond" and mv[-1]["p_condition"] == "리듬 보완", mv)
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("2) 접수 → 첫 평가 단계 (들어올 때 문구)")
        ctx, pg, e = await board()
        await pg.click(".kcard[data-id=ab0] .next"); await pg.wait_for_timeout(400)
        m = await modal(pg)
        check("기본 = ② (첫 평가 단계)", "접수 → 실기" in m and "② 면접 일정 안내" in m and await pg.evaluate("!!document.getElementById('mMsg')") and (await pg.inner_text("#mOk")).startswith("문구 복사하고 실기"), m[:200])
        await ctx.close()
        t2 = copy.deepcopy(t)
        for st in t2["posting_stages"]:
            if st["id"] == "pb2": st["config"]["enter_template"] = ""
        ctx, pg, e = await board(fx_js=fix_js(t2))
        await pg.click(".kcard[data-id=ab0] .next"); await pg.wait_for_timeout(400)
        m = await modal(pg)
        check("'보내지 않음' = 문구 없이 옮기기", "보낼 문구가 없어요" in m and (await pg.inner_text("#mOk")) == "실기로 이동", m[:200])
        await pg.click("#mOk"); await pg.wait_for_timeout(400)
        logs = await pg.evaluate("CALLS.filter((c) => c.table === 'message_log' && c.op === 'insert').length")
        check("문구 기록 안 남김", logs == 0, logs)
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("3) 결과를 바꾼 면접 → 종료")
        e = []
        ctx, pg = await open_with(b, 8987, "admin.html#app/ab3", 1280, fix_js(t), e, ALL)
        await pg.wait_for_timeout(1300)
        await pg.evaluate("[...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '종료')?.click()"); await pg.wait_for_timeout(400)
        why = await pg.evaluate("[...document.querySelectorAll('#why button')].map((x) => x.innerText)")
        check("종료 사유 = 다음 기수 우선 · 중도 하차 (뺀 '보류'는 없음)", why == ["다음 기수 우선", "중도 하차"], why)
        m = await modal(pg)
        check("제목 = 면접 → 종료 · 결과 문구 ③ 보류", "면접 → 종료" in m and "면접밴드님 보류" in m, m[:200])
        await pg.click("#mOk"); await pg.wait_for_timeout(400)
        adv = await pg.evaluate("CALLS.filter((c) => c.name === 'advance_application').map((c) => c.args)")
        check("advance_application(closed · r_next)", adv and adv[-1]["p_to"] == "closed" and adv[-1]["p_reason"] == "r_next", adv)
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("4) 면접 → 수습 · 기록 이름")
        ctx, pg, e = await board()
        await pg.click(".kcard[data-id=ab3] .next"); await pg.wait_for_timeout(500)
        chips = await pg.evaluate("[...document.querySelectorAll('#res button')].map((x) => x.innerText)")
        m = await modal(pg)
        check("결과 칩 = '다음 단계로' 결과만 (합격)", chips == ["합격"], chips)
        check("결과 칸 이름 = 면접 결과 · 기본 문구 ④", "면접 결과" in m and "면접밴드님" in m, m[:300])
        check("조건 칸 숨김", await pg.evaluate("document.getElementById('condWrap').classList.contains('hidden')"))
        ended = await pg.evaluate("document.querySelector('.ended')?.innerText || ''")
        check("종료 목록: 끝난밴드 · 다음 기수 우선", "끝난밴드" in ended and "다음 기수 우선" in ended, ended)
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()
        e = []
        ctx, pg = await open_with(b, 8987, "admin.html#app/ab9", 1280, fix_js(t), e, ALL)
        await pg.wait_for_timeout(1300)
        stg = await pg.evaluate("[...document.querySelectorAll('.stages li')].map((x) => x.innerText).join(' | ')")
        check("상세 단계 줄: 종료 · 다음 기수 우선", "다음 기수 우선" in stg, stg)
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("5) 단계 설정 › 결과")
        for w in (1280, 390):
            e = []
            ctx, pg = await open_with(b, 8987, "admin.html#posting/p-band", w, fix_js(t), e, ALL)
            await pg.wait_for_timeout(1200)
            await pg.click(".tabs [data-tab=stages]"); await pg.wait_for_timeout(300)
            await pg.click("[data-sedit=pb2]"); await pg.wait_for_timeout(300)
            labels = await pg.evaluate("[...document.querySelectorAll('[data-rl]')].map((x) => x.value)")
            check(f"[{w}] 실기 결과 기본 5줄", labels == ["합격", "조건부 합격", "보류", "추후 재지원 권유", "미선발"], labels)
            opt = await pg.evaluate("document.querySelector('[data-rt=\"0\"]').selectedOptions[0].innerText + ' / ' + document.querySelector('[data-rc=\"0\"]').selectedOptions[0].innerText + ' / ' + document.querySelector('[data-rc=\"2\"]').selectedOptions[0].innerText + ' / ' + document.getElementById('seEnter').selectedOptions[0].innerText")
            check(f"[{w}] 그다음 · 기본 문구 이름 (합격 → 면접 · 보류 → ③ · 들어올 때 ②)", opt == "다음 단계로 (면접) / 기본 · 보내지 않음 / 기본 · ③ 결과 (보류) / 기본 · ② 면접 일정 안내", opt)
            if w == 390: await pg.screenshot(path=f"{OUT}/editor_{w}.png", full_page=True)
            await pg.click("#seSave"); await pg.wait_for_timeout(400)
            if await pg.evaluate("!!document.getElementById('mOk')"): await pg.click("#mOk"); await pg.wait_for_timeout(300)
            up = await pg.evaluate("CALLS.filter((c) => c.table === 'posting_stages' && c.op === 'update').map((c) => c.payload)")
            check(f"[{w}] 고치지 않고 저장 = results · enter_template 안 적음", up and "results" not in up[-1]["config"] and "enter_template" not in up[-1]["config"], up[-1:])
            if not await pg.evaluate("!!document.querySelector('[data-rl]')"): await pg.click("[data-sedit=pb2]"); await pg.wait_for_timeout(300)
            await pg.fill("[data-rl='0']", "통과")
            await pg.select_option("[data-rc='0']", "6")
            await pg.click("#seAddRes"); await pg.wait_for_timeout(100)
            await pg.fill("[data-rl='5']", "다음 기수 우선")
            await pg.select_option("[data-rt='5']", "close")
            await pg.click("[data-rdel='4']"); await pg.wait_for_timeout(100)
            await pg.select_option("#seEnter", "")
            await pg.click("[data-rup='4']"); await pg.wait_for_timeout(100)
            check(f"[{w}] ↑: 새 결과가 위로", (await pg.input_value("[data-rl='3']")) == "다음 기수 우선")
            await pg.click("[data-rdown='3']"); await pg.wait_for_timeout(100)
            await pg.click("#seSave"); await pg.wait_for_timeout(400)
            if await pg.evaluate("!!document.getElementById('mOk')"): await pg.click("#mOk"); await pg.wait_for_timeout(300)
            up = await pg.evaluate("CALLS.filter((c) => c.table === 'posting_stages' && c.op === 'update').map((c) => c.payload)")
            cfg = up[-1]["config"] if up else {}
            r = cfg.get("results", [])
            check(f"[{w}] 저장: 이름 · 문구 · 새 결과 · 순서 · 안 쓴 결과 빼기 · 들어올 때 안 보냄",
                  [x["label"] for x in r] == ["통과", "조건부 합격", "보류", "추후 재지원 권유", "다음 기수 우선"] and r[0]["template_code"] == "6" and r[4]["then"] == "close"
                  and r[4]["key"].startswith("r_") and cfg.get("enter_template") == "" and cfg.get("scale", {}).get("type") == "score", cfg)
            check(f"[{w}] 공고 설정 페이지 오류 없음", not e, e[:2]); await ctx.close()
        # 쓴 결과 빼기 = 숨김 (면접 · '다음 기수 우선'은 끝난밴드가 씀)
        e = []
        ctx, pg = await open_with(b, 8987, "admin.html#posting/p-band", 1280, fix_js(t), e, ALL)
        await pg.wait_for_timeout(1200)
        await pg.click(".tabs [data-tab=stages]"); await pg.wait_for_timeout(300); await pg.click("[data-sedit=pb3]"); await pg.wait_for_timeout(300)
        labels = await pg.evaluate("[...document.querySelectorAll('[data-rl]')].map((x) => x.value)")
        check("면접: 숨긴 결과는 안 보임", labels == ["합격", "다음 기수 우선"], labels)
        await pg.click("[data-rdel='1']"); await pg.wait_for_timeout(100)
        await pg.click("#seSave"); await pg.wait_for_timeout(400)
        m = await modal(pg)
        check("쓴 결과를 빼면 영향 창: 기록에 이름으로 남아요 · 1명", "다음 기수 우선" in m and "1명" in m, m[:200])
        await pg.click("#mOk"); await pg.wait_for_timeout(400)
        up = await pg.evaluate("CALLS.filter((c) => c.table === 'posting_stages' && c.op === 'update').map((c) => c.payload)")
        r = up[-1]["config"]["results"] if up else []
        check("저장 값: '다음 기수 우선' hidden (지우지 않음)", any(x["key"] == "r_next" and x.get("hidden") for x in r) and len(r) == 3, r)
        check("페이지 오류 없음", not e, e[:2]); await ctx.close()

        print("6) 크기 규칙")
        SPEC = {".btn-sm": (32, 12, 500), ".input": (34, 14, 400), ".select": (34, 14, 400)}
        for w in (390, 1280):
            ctx, pg = await open_with(b, 8987, "admin.html#posting/p-band", w, fix_js(t), [], ALL)
            await pg.wait_for_timeout(1200)
            await pg.click(".tabs [data-tab=stages]"); await pg.wait_for_timeout(200); await pg.click("[data-sedit=pb2]"); await pg.wait_for_timeout(300)
            for sel, (hh, fs, fw) in SPEC.items():
                m = await pg.evaluate(f"""[...document.querySelectorAll('[data-ri] {sel}, #seAddRes, #seEnter')].filter((x) => x.matches('{sel}') && x.offsetParent).map((x) => {{ const r = x.getBoundingClientRect(), c = getComputedStyle(x); return [Math.round(r.height), parseFloat(c.fontSize), +c.fontWeight]; }})""")
                okm = [x for x in m if x[0] == hh and x[1] == fs and x[2] == fw]
                check(f"[{w}] 결과 칸 {sel} {hh} · {fs} · {fw} ({len(m)}개)", m and len(okm) == len(m), sorted(set(map(tuple, m))))
            await ctx.close()
            ctx, pg, _ = await board(w)
            await pg.click(".kcard[data-id=ab1] .next"); await pg.wait_for_timeout(400)
            m = await pg.evaluate("[...document.querySelectorAll('#res button')].map((x) => { const r = x.getBoundingClientRect(), c = getComputedStyle(x); return [Math.round(r.height), parseFloat(c.fontSize), +c.fontWeight]; })")
            check(f"[{w}] 옮기기 창 결과 칩 36 · 12", m and all(x[0] == 36 and x[1] == 12 and x[2] in (500, 600) for x in m), m)
            await ctx.close()
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}")

asyncio.run(main())
