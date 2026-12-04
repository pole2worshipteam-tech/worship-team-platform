#!/usr/bin/env bash
# 4.5.2.2 빌더 사이트(GitHub Pages) 파일 모으기 — .github/workflows/pages.yml과 시험(dev/tests/v45/run40.py)이 같이 써요
#   bash dev/pages/build.sh <출력 폴더>
#   화면 파일 전부 + 데모가 읽는 파일(supabase/install.sql · dev/install/shim.sql · api/demo.js) — 나머지 api/ · 문서 · 시험은 빼요
#   사이트 맨 앞(/) = 소개 페이지(landing/index.html), 빌더 = /builder/, 앱 index.html은 start.html로
set -e
OUT="${1:?출력 폴더}"
cd "$(dirname "$0")/../.."
rm -rf "$OUT"; mkdir -p "$OUT/api" "$OUT/supabase" "$OUT/dev/install"
cp *.html favicon.ico manifest.webmanifest sw.js "$OUT/" 2>/dev/null || true
cp -r assets builder landing help "$OUT/"   # 4.5.5 help = 소개 페이지 기능 펼치기 '이럴 때'(앱 도움말과 같은 원본)
cp api/demo.js "$OUT/api/"
cp supabase/install.sql "$OUT/supabase/"
cp dev/install/shim.sql "$OUT/dev/install/"
mv "$OUT/index.html" "$OUT/start.html"
cp landing/index.html "$OUT/index.html"
rm "$OUT/landing/index.html"
mkdir -p "$OUT/landing/shots"
touch "$OUT/.nojekyll"
