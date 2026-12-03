# 4.4.3 설명서 만들기 — help/*.json(도움말 원본)에서 docs/manual/*.md(읽는 설명서)를 만들어요
#   python3 dev/help/build.py        (help/*.json을 고친 뒤 · 손으로 docs/manual을 고치지 않아요)
#   help/*.json 하나가 원본이에요: 4.6 검색창 · 업무 도우미 · 둘러보기도 같은 항목(id)을 써요
#   항목: id · kind(screen 화면 · category 설정 분류 · setting 설정 카드 · 스위치 · task 업무) · where(주소) · title · when(이럴 때 써요) · body · keys(찾는 말)
import json, os, glob
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
OUT = os.path.join(ROOT, "docs/manual")
ORDER = ["base", "worship", "ops", "people", "comm"]
KIND = {"screen": "화면", "setting": "설정", "task": "업무"}
os.makedirs(OUT, exist_ok=True)
files = {json.load(open(f, encoding="utf-8"))["product"] if not f.endswith("tasks.json") else "tasks": json.load(open(f, encoding="utf-8")) for f in glob.glob(os.path.join(ROOT, "help/*.json"))}

def item_md(it):
    where = it["where"]
    link = where.replace("<id>", "…")
    s = f"### {it['title']}\n\n"
    if it.get("when"): s += f"**이럴 때** {it['when']}  \n"
    s += f"**어디서** `{link}`\n\n"
    if it.get("body"): s += it["body"] + "\n\n"
    return s

index = ["# 설명서\n", "> `help/*.json`에서 만든 문서예요(`python3 dev/help/build.py`). 화면 안 도움말 · 검색(4.6)도 같은 항목을 써요.\n",
         "| 제품 | 설명 |", "|---|---|"]
for p in ORDER:
    d = files[p]
    fn = f"{p}.md"
    index.append(f"| [{d['name']}]({fn}) | {d['intro']} |")
    L = [f"# {d['name']}\n", d["intro"] + "\n"]
    screens = [i for i in d["items"] if i["kind"] == "screen"]
    sets = [i for i in d["items"] if i["kind"] in ("category", "setting")]
    if screens:
        L.append("## 화면\n")
        L += [item_md(i) for i in screens]
    if sets:
        L.append("## 설정\n")
        for i in sets:
            if i["kind"] == "category":
                L.append(f"#### {i['title']}\n\n`{i['where']}`" + (f" — {i['when']}" if i.get("when") else "") + "\n")
            else: L.append(item_md(i).replace("### ", "##### "))
    open(os.path.join(OUT, fn), "w", encoding="utf-8").write("\n".join(L).rstrip() + "\n")
t = files["tasks"]
index += ["", "## 자주 하는 일", "", "| 할 일 | 제품 | 어디서 | 어떻게 |", "|---|---|---|---|"]
names = {p: files[p]["name"] for p in ORDER}
for i in sorted(t["items"], key=lambda x: (x.get("first", 99), x["id"])):
    index.append(f"| {('**처음** ' if i.get('first') else '')}{i['title']} | {names[i['product']]} | `{i['where']}` | {i['body']} |")
index += ["", "설치는 [DEPLOY.md](../../DEPLOY.md), 사고 대응 · 이관은 [RESTORE-GUIDE.md](../../RESTORE-GUIDE.md)."]
open(os.path.join(OUT, "README.md"), "w", encoding="utf-8").write("\n".join(index) + "\n")
print("docs/manual:", ", ".join(sorted(os.listdir(OUT))))
