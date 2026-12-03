# 4.2.16 시험 — 찬양 안 스위치: 백업찬양(worship.backup) · 악보집 코드(worship.code, 끄면 번호) · 적용찬양(worship.applied) · 예배 영상 연결(worship.video)
#   python3 dev/tests/v42/run17.py <새 코드> <이전 코드> [출력 폴더]
#   pdf 라이브러리: /home/claude/libs/node_modules (npm i pdf-lib@1.17.1 pdfjs-dist@3.11.174) — 악보집 올리기 화면에서 PDF를 실제로 읽어요
#   run12 틀(관리 · 팀원 화면)과 run13 틀(v40 — 콘티 · 콘티 쓰기)을 불러 써요. 서버는 share16.mjs
#   1) 칸: 전부 켬 · 백업찬양 끔(코드도 꺼진 것) · 코드만 끔 · 적용찬양 끔 · 영상 끔 · 모든 스위치 끔
#      관리: 설정 › 찬양 카드(코드 카드는 백업찬양일 때만 · 재생목록 칸은 영상일 때만) · 예배 순서 목록의 묶음 · 찬양 › 곡 악보집 칸 · 알림 종류
#      팀원: 찬양 탭 '백업찬양' 칸 · 알림 주소 #worship/backup · 기록 탭 '적용찬양' · 영상 읽기(video_bundle)
#      콘티: 예배 순서(flowOf) · 콘티 카드의 적용 · 백업 칸 · 콘티 쓰기 곡 시간 '중간값' 칩
#      백업찬양 칸(켜진 칸만): 찾기 칸 글 · 키 · 주제 칩 · 곡 더하기 칸
#   2) 악보집 올리기(관리 찬양 › 곡, PDF 4쪽): 코드 모드 = 코드 읽기 그대로 · 번호 모드 = 첫 줄 = 곡 이름 · 이어지는 쪽 비움 · 번호 차례 · 고치면 다시 붙음 · 저장 내용
#   3) 예배 순서 저장: 백업찬양을 끈 채 순서를 바꿔 저장해도 flow_default에 백업찬양 자리가 그대로
#   4) 확인 창 · 저장 · 토스트(을/를) · 크기 규칙
import asyncio, os, sys, json, re, copy, subprocess
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v4216"
LIBS = "/home/claude/libs/node_modules/"
src = open(os.path.join(NEW, "dev/tests/v42/run12.py"), encoding="utf-8").read(); src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v4212base"}; exec(src, G)
check, fix_js, serve, async_playwright, CHROME, open_with, txt, fixture, nkinds, GG, PRODS = (G[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "open_with", "txt", "fixture", "nkinds", "GG", "PRODS"])
s13 = open(os.path.join(NEW, "dev/tests/v42/run13.py"), encoding="utf-8").read(); s13 = s13[:s13.index("async def main")]
G13 = {"__name__": "v4211base"}; exec(s13, G13)
BOOK = os.path.join(OUT, "book.pdf")
os.makedirs(OUT, exist_ok=True)
subprocess.run(["node", os.path.join(NEW, "dev/tests/v42/mkbook17.cjs"), BOOK], check=True)   # pdf-lib는 /home/claude/libs

W4 = ["worship.backup", "worship.code", "worship.applied", "worship.video"]
ALL_OFF = {k: False for k in W4 + ["ops.serve", "ops.ministry", "comm.pray", "comm.pledge", "people.gift", "people.nurture"]}
CASES = [("전부 켬", {}), ("백업찬양 끔", {"worship.backup": False}), ("코드 끔", {"worship.code": False}), ("적용찬양 끔", {"worship.applied": False}),
         ("영상 끔", {"worship.video": False}), ("모든 스위치 끔", ALL_OFF)]
def on(feat):
    bk = feat.get("worship.backup", True)
    return {"bk": bk, "code": bk and feat.get("worship.code", True), "ap": feat.get("worship.applied", True), "vid": feat.get("worship.video", True)}

HB = {"songs": [{"id": 1, "title": "은혜", "main_key": "G"}], "setlists": [{"d": "2026-11-01", "leaders": ["김리더"], "items": [[1, 1, "G", False, [], None]]}],
      "applied": [[7, "2026-11-01", "적용곡", "D", ["applied/s1/a.jpg"], "적용곡", "s1", None]]}
def fx(feat, numcodes=False):
    t = fixture(feat)
    t["backup_books"] = [{"id": 1, "label": "v1", "path": "book/x.pdf", "pages": 10, "topics": {"1": "결단", "4": "임재"}, "active": True, "size_bytes": 1000, "created_at": "2026-11-01T00:00:00Z"}]
    codes = ["1", "2", "3"] if numcodes else ["g40", "g41", "c10"]
    t["backup_songs"] = [{"id": 11 + i, "book_id": 1, "code": c, "title": ["은혜", "축복", "거룩"][i], "key": None if numcodes else c[0], "topic": None if numcodes else int(c[1]),
                          "page": 3 + i, "pages": 1, "images": None, "norm": ["은혜", "축복", "거룩"][i], "hidden": False} for i, c in enumerate(codes)]
    t["backup_bpm"] = []
    t["worship_proc"] = t.get("worship_proc", [])
    t["applied_songs"] = [{"id": 7, "service_id": "s1", "title": "적용곡"}]
    t["worship_videos"] = [{"id": "v1"}, {"id": "v2"}]
    return t
def js(t, uid="u-lead", lead=True):
    return fix_js(t, uid) + (";window.FIX.rpc = window.FIX.rpc || {};"
        f"window.FIX.rpc.history_bundle = {json.dumps(HB, ensure_ascii=False)}; window.FIX.rpc.video_bundle = {{ videos: [] }};"
        f"window.FIX.rpc.backup_state_live = {{ active: false, can_lead: {str(lead).lower()}, candidates: [], pub_candidates: [], confirmed: false }};"
        "window.FIX.rpc.backup_book_save = { id: 2, songs: 3 };")
async def pdflib(ctx):
    async def lib(route):
        u = route.request.url
        f = LIBS + ("pdfjs-dist/build/pdf.worker.min.js" if "pdf.worker" in u else "pdfjs-dist/build/pdf.min.js" if "pdf.js" in u else "pdf-lib/dist/pdf-lib.min.js")
        await route.fulfill(body=open(f, "rb").read(), content_type="text/javascript")
    await ctx.route(re.compile(r".*(pdf\.js/3\.11\.174|pdf-lib@1\.17\.1).*"), lib)
def rpcs(name): return f"window.CALLS.filter((c) => c.kind === 'rpc' && c.name === '{name}')"

async def case(b, name, feat, bad):
    o = on(feat); e = []
    # ---------- 관리: 설정 › 찬양
    ctx, pg = await open_with(b, 8964, "admin.html#settings/worship", 1280, js(fx(feat)), e, PRODS)
    await pg.wait_for_timeout(700)
    st = await pg.evaluate("Object.fromEntries([...document.querySelectorAll('[data-feat]')].map((x) => [x.dataset.feat, x.querySelector('[data-v=on]').getAttribute('aria-pressed') === 'true']))")
    want = {"worship.backup": o["bk"], **({"worship.code": o["code"]} if o["bk"] else {}), "worship.applied": o["ap"], "worship.video": o["vid"]}
    if st != want: bad.append(f"[{name}] 설정 › 찬양 스위치 {st} ≠ {want}")
    yt = bool(await pg.query_selector("#ytCard"))
    if yt != o["vid"]: bad.append(f"[{name}] 재생목록 칸 {yt}")
    fl = await pg.evaluate("[...document.querySelectorAll('#procCard b')].map((x) => x.textContent.trim())")
    if ("적용찬양" in fl) != o["ap"] or ("백업찬양" in fl) != o["bk"] or "본 콘티" not in fl: bad.append(f"[{name}] 예배 순서 목록 {fl}")
    # ---------- 관리: 찬양 › 곡
    await pg.evaluate("location.hash = '#songs'"); await pg.wait_for_timeout(1300)
    ba, pa = bool(await pg.query_selector("#bkAdmin")), bool(await pg.query_selector("#procAdmin"))
    if ba != o["bk"] or not pa: bad.append(f"[{name}] 찬양 › 곡 악보집 칸 {ba} · 진행곡 칸 {pa}")
    await ctx.close()
    ctx, pg = await open_with(b, 8964, "admin.html#notify", 1280, js(fx(feat)), e, PRODS)
    await pg.click("button:has-text('알림 설정')"); await pg.wait_for_timeout(600)
    ks = await nkinds(pg)
    for k, w in [("applied_up", o["ap"]), ("backup_pick", o["bk"]), ("backup_edit", o["bk"]), ("proc", True), ("conti_up", True)]:
        if (k in ks) != w: bad.append(f"[{name}] 알림 설정 {k} {'있음' if k in ks else '없음'}")
    await ctx.close()
    # ---------- 팀원: 찬양 탭
    ctx, pg = await open_with(b, 8964, "me.html#worship", 390, js(fx(feat)), e, PRODS)
    await pg.wait_for_timeout(800)
    seg = await pg.evaluate("(() => { const x = document.querySelector('#worshipNav [data-ws=backup]'); return !!x && !x.classList.contains('hidden'); })()")
    if seg != o["bk"]: bad.append(f"[{name}] 찬양 탭 '백업찬양' 칸 {seg}")
    await pg.evaluate("window.CALLS.length = 0"); await pg.click("#worshipNav [data-ws=history]"); await pg.wait_for_timeout(1200)
    nv = await pg.evaluate(rpcs("video_bundle") + ".length")
    if bool(nv) != o["vid"]: bad.append(f"[{name}] 기록 탭 영상 읽기 {nv}번")
    tabs = await pg.evaluate("[...document.querySelectorAll('#wsHist [data-hx]')].map((x) => x.dataset.hx)")
    if not tabs or ("app" in tabs) != o["ap"]: bad.append(f"[{name}] 기록 탭 {tabs}")
    await ctx.close()
    ctx, pg = await open_with(b, 8964, "me.html#worship/backup", 390, js(fx(feat)), e, PRODS)
    await pg.wait_for_timeout(1200)
    vis = await pg.evaluate("({ bk: !document.querySelector('#wsBackup').classList.contains('hidden'), co: !document.querySelector('#wsConti').classList.contains('hidden') })")
    if vis != {"bk": o["bk"], "co": not o["bk"]}: bad.append(f"[{name}] 알림 주소 #worship/backup → {vis}")
    if o["bk"]:
        # 백업찬양 칸 — 코드 / 번호
        q = await pg.evaluate("document.querySelector('#bkQ')?.placeholder || ''")
        kc, tc = bool(await pg.query_selector(".bk-kchips")), bool(await pg.query_selector(".bk-tchips"))
        if ("번호" in q) == o["code"] or kc != o["code"] or tc != o["code"]: bad.append(f"[{name}] 백업찬양 찾기 칸 {q!r} · 키 칩 {kc} · 주제 칩 {tc}")
        await pg.click("[data-bk=add]"); await pg.wait_for_timeout(400)
        tp, ac = bool(await pg.query_selector("#bkATp")), bool(await pg.query_selector("#bkAC"))
        hint = await pg.evaluate("document.querySelector('#bkACh')?.textContent || ''")
        if tp != o["code"] or ac != o["code"] or (("x1, x2" in hint) == o["code"]): bad.append(f"[{name}] 곡 더하기 칸: 주제 {tp} · 코드 {ac} · 안내 {hint!r}")
    await ctx.close()
    # ---------- 콘티 (v40 틀)
    j13, S = G13["fixture"](multi=False, past=True)
    j13 = j13.replace('"team_settings": [{"id": 1}]', '"team_settings": [{"id": 1, "features": %s}]' % json.dumps(feat))
    assert '"features"' in j13
    ctx, pg = await G13["opened"](b, 8964, "me.html#worship", 390, j13, e)
    await pg.wait_for_timeout(600)
    fo = await pg.evaluate("CONTI.flowOf(%s)" % json.dumps({**S[0], "past": False}, ensure_ascii=False))
    if ("applied" in fo) != o["ap"] or ("backup" in fo) != o["bk"] or fo[0] != "conti": bad.append(f"[{name}] 예배 순서 flowOf {fo}")
    await pg.evaluate("HISTORY.liveSec = (D, sid) => (sid === 1 ? { sec: 280, n: 3 } : null); HISTORY.medleyLiveSec = () => null")
    await pg.evaluate("CONTI.openEditor('s1')"); await pg.wait_for_timeout(1200)
    await pg.click(".ce-row[data-i='0'] [data-ce='toggle']"); await pg.wait_for_timeout(300)
    ms = await pg.evaluate("[...document.querySelectorAll(\".ce-row[data-i='0'] [data-ce='rt']\")].map((x) => x.dataset.m)")
    sm = await pg.evaluate("document.querySelector(\".ce-row[data-i='0'] .ce2-rtm small\")?.textContent || ''")
    if ("live" in ms) != o["vid"] or ("중간값" in sm) != o["vid"] or "video" not in ms: bad.append(f"[{name}] 곡 시간 칩 {ms} · 안내 {sm[:30]!r}")
    await ctx.close()
    j13b, S2 = G13["fixture"](multi=False, past=False)
    j13b = j13b.replace('"team_settings": [{"id": 1}]', '"team_settings": [{"id": 1, "features": %s}]' % json.dumps(feat))
    ctx, pg = await G13["opened"](b, 8964, "me.html#worship", 390, j13b, e)
    await pg.wait_for_timeout(1500)
    tags = await pg.evaluate("[...document.querySelectorAll('#wsConti .u-acc-i .u-tag, #wsConti .u-tag')].map((x) => x.textContent.trim())")
    if ("적용" in tags) != o["ap"] or ("백업" in tags) != o["bk"]: bad.append(f"[{name}] 콘티 카드 순서 칸 {tags}")
    await ctx.close()
    if e: bad.append(f"[{name}] 페이지 오류 {e[:2]}")

async def book(b, name, feat):
    o = on(feat); e = []
    ctx, pg = await open_with(b, 8964, "admin.html#songs", 1280, js(fx(feat)), e, PRODS)
    await pdflib(ctx); await pg.wait_for_timeout(1300)
    await pg.set_input_files("#bkBookFile", BOOK); await pg.wait_for_timeout(2500)
    rows = await pg.evaluate("[...document.querySelectorAll('.bi-row')].map((r) => ({ n: r.querySelector('.bi-n')?.textContent.trim() ?? null, code: r.querySelector('[data-bi=code]')?.value ?? null, title: r.querySelector('[data-bi=title]').value, skip: r.classList.contains('skip') }))")
    topics = await pg.evaluate("document.querySelectorAll('[data-topic]').length")
    if o["code"]:
        check([r["code"] for r in rows] == ["", "", "", "g41"] and rows[3]["title"] == "Holy" and all(r["n"] is None for r in rows) and topics > 0,
              f"[{name}] 악보집 올리기 · 코드 모드 그대로: 코드 {[r['code'] for r in rows]} · 주제 칸 {topics}")
    else:
        check([r["n"] for r in rows] == ["1", "–", "2", "3"] and [r["title"] for r in rows] == ["Grace", "", "Bless You", "g41 Holy"] and [r["skip"] for r in rows] == [False, True, False, False]
              and all(r["code"] is None for r in rows) and topics == 0,
              f"[{name}] 악보집 올리기 · 번호 모드: 쪽 번호 줄 건너뜀 · 이어지는 쪽 비움 · 번호 차례 · 주제 칸 없음 {rows}")
        await pg.fill(".bi-row[data-i='0'] [data-bi=title]", ""); await pg.wait_for_timeout(200)
        n2 = await pg.evaluate("[...document.querySelectorAll('.bi-n')].map((x) => x.textContent.trim())"); s2 = await txt(pg, "#biSum")
        await pg.fill(".bi-row[data-i='1'] [data-bi=title]", "Grace B"); await pg.wait_for_timeout(200)
        n3 = await pg.evaluate("[...document.querySelectorAll('.bi-n')].map((x) => x.textContent.trim())")
        check(n2 == ["–", "–", "1", "2"] and s2 == "2곡" and n3 == ["–", "1", "2", "3"], f"[{name}] 곡 이름을 지우거나 적으면 번호가 다시 붙음 {n2} · {s2} → {n3}")
        await pg.evaluate("window.CALLS.length = 0"); await pg.click("[data-bi=save]"); await pg.wait_for_timeout(1500)
        sv = await pg.evaluate(rpcs("backup_book_save") + ".map((c) => c.args)")
        want = [{"code": "1", "title": "Grace B", "key": None, "topic": None, "page": 2}, {"code": "2", "title": "Bless You", "key": None, "topic": None, "page": 3}, {"code": "3", "title": "g41 Holy", "key": None, "topic": None, "page": 4}]
        up = await pg.evaluate("window.CALLS.filter((c) => c.kind === 'upload').map((c) => c.path)")
        check(len(sv) == 1 and sv[0]["p_songs"] == want and sv[0]["p_pages"] == 4 and up and up[0].startswith("book/"), f"[{name}] 번호 모드 저장: 번호 · 이름 · 쪽 · 키/주제 없음 {sv[0]['p_songs'] if sv else sv} · 올림 {up}")
    check(not e, f"[{name}] 악보집 올리기 페이지 오류 없음 {e[:2]}")
    await ctx.close()

async def flow_save(b):
    # 백업찬양을 끈 채로 예배 순서에서 '본 콘티'를 한 칸 내려 저장 → flow_default에 백업찬양 자리가 그대로
    feat = {"worship.backup": False}; t = fx(feat); e = []
    ctx, pg = await open_with(b, 8964, "admin.html#settings/worship", 1280, js(t), e, PRODS)
    await pg.wait_for_timeout(700)
    before = await pg.evaluate("PROCK.FLOW_DEF.slice()")
    await pg.evaluate("window.__up = []; const f = sb.from.bind(sb); sb.from = (t) => { const q = f(t); const u = q.update; if (u) q.update = (p) => { window.__up.push([t, p]); return u.call(q, p); }; return q; }")
    await pg.click("#procCard [data-fl-down='0']"); await pg.wait_for_timeout(200)
    vis = await pg.evaluate("[...document.querySelectorAll('#procCard [data-fl-down]')].map((x) => x.closest('.x-row').querySelector('b').textContent.trim())")
    await pg.click("#pkSave"); await pg.wait_for_timeout(900)
    ok_btn = await pg.query_selector("#mOk")
    if ok_btn: await ok_btn.click(); await pg.wait_for_timeout(900)
    up = [p["flow_default"] for tb, p in await pg.evaluate("window.__up") if tb == "team_settings" and "flow_default" in p]
    exp = before[:]; i, j = exp.index("conti"), exp.index("applied"); exp[i], exp[j] = exp[j], exp[i]
    check(vis[:2] == ["적용찬양", "본 콘티"] and "백업찬양" not in vis and up and up[-1] == exp and up[-1].index("backup") == before.index("backup"),
          f"예배 순서: 보이는 칸끼리 바꿈 {vis[:3]} · 저장 {up[-1] if up else up} (백업찬양 자리 {before.index('backup')} 그대로)")
    await ctx.close()

async def flow(b):
    e = []
    ctx, pg = await open_with(b, 8964, "admin.html#settings/worship", 1280, js(fx({})), e, PRODS)
    await pg.evaluate("window.__up = []; const f = sb.from.bind(sb); sb.from = (t) => { const q = f(t); const u = q.update; if (u) q.update = (p) => { window.__up.push([t, p]); return u.call(q, p); }; return q; }")
    msgs = {}
    for k in W4:
        await pg.click(f"[data-feat='{k}'] [data-v=off]"); await pg.wait_for_timeout(700)
        msgs[k] = await txt(pg, ".modal, [role=dialog], body")
        await (await pg.query_selector("#mCancel, .modal [data-close], .modal .btn-ghost")).click(); await pg.wait_for_timeout(300)
    check("백업찬양을 끌까요?" in msgs["worship.backup"] and "악보집 곡 3곡" in msgs["worship.backup"] and "예배 진행곡은 그대로" in msgs["worship.backup"] and "악보집 코드도 같이" in msgs["worship.backup"],
          "백업찬양 끄기 확인 창: 악보집 곡 수 · 진행곡 그대로 · 코드도 같이")
    check("악보집 코드를 끌까요?" in msgs["worship.code"] and "지금 코드 그대로" in msgs["worship.code"] and "x1, x2" in msgs["worship.code"], "악보집 코드 끄기 확인 창: '코드를' · 지금 코드 그대로 · 직접 더한 곡 x1")
    check("적용찬양을 끌까요?" in msgs["worship.applied"] and "적용찬양 1곡" in msgs["worship.applied"] and "기도회는 백업찬양부터" in msgs["worship.applied"], "적용찬양 끄기 확인 창: 올린 곡 수 · 기도회는 백업찬양부터")
    check("예배 영상 연결을 끌까요?" in msgs["worship.video"] and "예배 영상 2개" in msgs["worship.video"] and "'중간값' 칩이 빠져요" in msgs["worship.video"], "예배 영상 연결 끄기 확인 창: 영상 수 · 중간값 칩")
    await pg.click("[data-feat='worship.code'] [data-v=off]"); await pg.wait_for_timeout(600)
    await (await pg.query_selector("#mOk")).click(); await pg.wait_for_timeout(900)
    up = await pg.evaluate("window.__up"); toastx = await txt(pg, "body")
    check(any(t == "team_settings" and p.get("features", {}).get("worship.code") is False and p["features"].get("worship.backup") is not False for t, p in up) and "악보집 코드를 껐어요" in toastx,
          f"저장: features['worship.code'] = false (백업찬양 그대로) · 토스트 '악보집 코드를 껐어요' {up}")
    await ctx.close()
    check(not e, f"흐름 페이지 오류 없음 {e[:2]}")

async def sizes(b):
    e = []
    for w in (390, 1280):
        ctx, pg = await open_with(b, 8964, "admin.html#settings/worship", w, js(fx({"worship.video": False})), e, PRODS)
        await pg.wait_for_timeout(600)
        r = await pg.evaluate("[...document.querySelectorAll('[data-feat] button')].map((x) => { const c = getComputedStyle(x); return [x.closest('[data-feat]').dataset.feat.slice(8) + ':' + x.dataset.v, Math.round(x.getBoundingClientRect().height), c.fontSize, c.fontWeight, x.getAttribute('aria-pressed')]; })")
        check(len(r) == 8 and all(h == 36 and fs == "12px" and fw == ("600" if pr == "true" else "500") for _, h, fs, fw, pr in r), f"설정 › 찬양 칩 크기 @{w}: {r}")
        await ctx.close()

async def main():
    serve(OLD, 8963); serve(NEW, 8964)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print("1) 스위치 칸 (제품 전부 켬)")
        for name, feat in CASES:
            bad = []
            try: await case(b, name, feat, bad)
            except Exception as ex: bad.append(f"[{name}] 시험 중 멈춤: {str(ex)[:300]}")
            check(not bad, f"{name}: " + ("설정 · 예배 순서 · 찬양 › 곡 · 알림 · 찬양 탭 · 기록 · 콘티 · 곡 시간 · 백업찬양 칸 맞음" if not bad else " | ".join(bad)[:1200]))
        print("2) 악보집 올리기 (PDF 4쪽)")
        for name, feat in [("코드 모드", {}), ("번호 모드", {"worship.code": False})]:
            try: await book(b, name, feat)
            except Exception as ex: check(False, f"[{name}] 시험 중 멈춤: {str(ex)[:300]}")
        print("3) 예배 순서 저장 (백업찬양 끔)")
        await flow_save(b)
        print("4) 확인 창 · 저장 · 크기 규칙")
        await flow(b)
        await sizes(b)
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}"); sys.exit(1 if GG["bad"] else 0)
asyncio.run(main())
