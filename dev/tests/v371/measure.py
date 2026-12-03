# 휴대폰(390) 크기 재기 — 단추 · 칩 · 입력칸 높이 · 글자 · 굵기 (보이는 것만)
DUMP = """(root) => { const R = typeof root === 'string' ? document.querySelector(root) : document; if (!R) return 'NO ROOT';
  const out = []; R.querySelectorAll('button, a.u-b, label.xp-it, label.xp-chk, input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]), select, textarea, [role=menuitem], .cvv-title, h1, h2').forEach(e => {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight * 3) return; const s = getComputedStyle(e); if (s.visibility === 'hidden') return;
    out.push(`${Math.round(r.height)}h ${s.fontSize}/${s.fontWeight} y${Math.round(r.top)} ${e.tagName.toLowerCase()}.${(e.className||'').toString().split(' ').slice(0,2).join('.')} "${(e.innerText||e.value||e.placeholder||'').replace(/\\s+/g,' ').slice(0,24)}"`); });
  return out.join('\\n'); }"""
TAG = os.environ.get("TAG", "before")
async def dump(pg, name, root=None):
    t = await pg.evaluate(DUMP, root)
    open(f"/home/claude/tests/m371_{TAG}_{name}.txt", "w").write(t)
    await pg.screenshot(path=f"/home/claude/tests/m371_{TAG}_{name}.png")
async def t_90_measure(p, T, D, mid, sun, sid, nxt, sid2):
    b, ctx = await browser(p, mobile=True)
    pg = await login(ctx, "demo01@pole2.test", PW, "me.html#worship")
    await pg.wait_for_timeout(1500); await dump(pg, "worship")
    await open_viewer(pg); await dump(pg, "viewer", ".cv-viewer")
    await pg.click("[data-cvv=menu]"); await pg.wait_for_timeout(400); await dump(pg, "menu", ".cvv-menu")
    await pg.click(".cvv-menu [data-cvv=export]"); await pg.wait_for_timeout(800); await dump(pg, "export", ".u-sheet")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
    await pg.click("[data-cvv=menu]"); await pg.click("[data-cvv=m-mine]"); await pg.wait_for_timeout(800); await dump(pg, "mine", ".u-sheet")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
    await pg.click("[data-iv=pen]"); await pg.wait_for_timeout(600); await dump(pg, "pen", ".cv-viewer")
    await pg.evaluate("CONTI.closeLayer()"); await pg.wait_for_timeout(500)
    await pg.evaluate(f"CONTI.loadOne('{sid}').then(s => CONTI.openApplied(s))"); await pg.wait_for_timeout(1200); await dump(pg, "applied", ".cv-layer")
    await pg.evaluate("CONTI.closeLayer()"); await pg.wait_for_timeout(500)
    await pg.evaluate(f"CONTI.loadOne('{sid}').then(s => CONTI.openOrder(s))"); await pg.wait_for_timeout(1200)
    await pg.evaluate("document.querySelector('[data-fo=reset]')?.scrollIntoView({block:'center'})"); await dump(pg, "order", ".cv-layer")
    await b.close()
    b, ctx = await browser(p, mobile=True)
    pg = await login(ctx, "admin@x.com", "adminpass", "admin.html#attendance"); await pg.wait_for_timeout(2000); await dump(pg, "attendance")
    await b.close()
    b, ctx = await browser(p, mobile=True)
    pg = await login(ctx, "demo03@pole2.test", PW, "me.html#respond")
    await pg.wait_for_timeout(1500); await dump(pg, "serve")
    await b.close()
