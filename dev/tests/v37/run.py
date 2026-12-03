# python3 dev/tests/v37/run.py  (ONLY=t_10,t_20 로 골라서)
import asyncio, os, sys
f = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "e2e_v37.py")
g = {"__file__": os.path.abspath(f), "__name__": "e2e_v37"}
exec(compile(open(f, encoding="utf-8").read(), f, "exec"), g)
asyncio.run(g["main"]())
