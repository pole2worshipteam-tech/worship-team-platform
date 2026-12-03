import json, sys
s = json.load(open(sys.argv[1])); fs = {f["id"]: f for f in s["files"]}
kids = {}
for f in s["files"]:
    if f.get("trashed"): continue
    for p in f.get("parents") or ["-"]: kids.setdefault(p, []).append(f)
def show(pid, ind):
    for f in sorted(kids.get(pid, []), key=lambda x: (x["mimeType"] != "application/vnd.google-apps.folder", x["name"])):
        fo = f["mimeType"] == "application/vnd.google-apps.folder"
        print("  " * ind + ("📁 " if fo else "· ") + f["name"] + ("" if fo else f"  [{f.get('appProperties',{}).get('p2src')}{' gone' if f.get('appProperties',{}).get('p2gone') else ''}]"))
        if fo: show(f["id"], ind + 1)
show("-", 0)
tr = [f["name"] for f in s["files"] if f.get("trashed")]
if tr: print("휴지통:", ", ".join(tr))
