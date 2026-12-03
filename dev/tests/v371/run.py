# python3 dev/tests/v371/run.py [measure|e2e]  — e2e_v37 도우미 위에 v37.1 시험을 얹어 돌려요 (ONLY=… 로 골라서)
import asyncio, os, sys
here = os.path.dirname(os.path.abspath(__file__))
f = os.path.join(here, "..", "e2e_v37.py")
g = {"__file__": os.path.abspath(f), "__name__": "e2e_v371"}
exec(compile(open(f, encoding="utf-8").read(), f, "exec"), g)
for k in [k for k in g if k.startswith("t_")]: del g[k]
mod = sys.argv[1] if len(sys.argv) > 1 else "e2e"
src = os.path.join(here, f"{mod}.py")
exec(compile(open(src, encoding="utf-8").read(), src, "exec"), g)
asyncio.run(g["main"]())
