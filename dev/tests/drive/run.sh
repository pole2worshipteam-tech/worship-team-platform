#!/usr/bin/env bash
# 4.3.3.6 시험: bash dev/tests/drive/run.sh  (pdf-lib · pillow · pdftoppm 필요)
set -euo pipefail
H=$(cd "$(dirname "$0")" && pwd); R=$(cd "$H/../../.." && pwd); D=${D:-/tmp/drive-t}; P=8790
rm -rf "$D"; python3 "$H/make.py" "$D" >/dev/null
[ -d "$D/nm/node_modules/pdf-lib" ] || (mkdir -p "$D/nm" && cd "$D/nm" && npm i --silent pdf-lib@1.17.1 >/dev/null)
export NODE_PATH="$D/nm/node_modules"
# 90도 돌린 쪽 (/Rotate 90)
node --input-type=module -e "import {createRequire} from 'node:module'; const {PDFDocument,degrees}=createRequire('$D/nm/')('pdf-lib'); import fs from 'node:fs'; const d=await PDFDocument.load(fs.readFileSync('$D/rot.pdf')); d.getPage(0).setRotation(degrees(90)); fs.writeFileSync('$D/rot.pdf', await d.save());"
node "$H/mock.mjs" "$D/fixture.json" $P > "$D/mock.log" 2>&1 & MP=$!; trap 'kill $MP 2>/dev/null' EXIT; sleep 0.7
ln -sfn "$D/nm/node_modules" "$R/scripts/node_modules"   # 스크립트가 pdf-lib을 찾게
export SB_URL="http://127.0.0.1:$P/rest/v1/" SB_KEY=k G_CLIENT_ID=i G_CLIENT_SECRET=s G_REFRESH_TOKEN=r DRIVE_API="http://127.0.0.1:$P" TOKEN_URL="http://127.0.0.1:$P/token" DRIVE_ROOT_NAME="시험 악보"
st() { curl -s -H "Authorization: Bearer tok" "http://127.0.0.1:$P/__state" > "$D/state$1.json"; python3 "$H/tree.py" "$D/state$1.json"; }
echo "== 1회차"; node "$R/scripts/drive-copy.mjs" | tail -1; st 1
echo "== 2회차 (바뀐 것 없음)"; node "$R/scripts/drive-copy.mjs" | tail -1
echo "== 3회차 (곡 이름 바꿈 · 필기 하나 지움 · 악보 하나 지움 · 곡 3 악보 모두 지움)"
python3 - "$D/fixture.json" <<'PY'
import json,sys; f=sys.argv[1]; x=json.load(open(f)); t=x["tables"]
t["songs"][0]["title"]="주의 사랑이 (새 이름)"
t["sheet_ink"][1]["deleted_from"]="2026-12-01"
t["sheet_versions"]=[v for v in t["sheet_versions"] if v["id"] not in (16,14,15)]
json.dump(x,open(f,"w"),ensure_ascii=False)
PY
node "$R/scripts/drive-copy.mjs" | grep -v "^올릴"; st 3
# 필기 그린 PDF 그림으로
python3 - "$D" <<'PY'
import json,sys,subprocess,urllib.request; D=sys.argv[1]; s=json.load(open(f"{D}/state1.json"))
for f in s["files"]:
    if f.get("appProperties",{}).get("p2src") in ("sheet:11","sheet:13","book:31","bsong:42","proc:51"):
        req=urllib.request.Request(f"http://127.0.0.1:8790/__data/{f['id']}",headers={"Authorization":"Bearer tok"})
        out=f"{D}/out-{f['appProperties']['p2src'].replace(':','-')}"; open(out+".pdf","wb").write(urllib.request.urlopen(req).read())
        subprocess.run(["pdftoppm","-r","40","-png",out+".pdf",out],check=True)
PY
rm -f "$R/scripts/node_modules"
ls "$D"/out-*.png
