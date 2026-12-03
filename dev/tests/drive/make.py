# 시험 자료: PDF 3개(보통 · 90도 돌린 것 · 악보집 4쪽) · 사진 2장 · fixture.json
import json, sys, os
from PIL import Image, ImageDraw
d = sys.argv[1]; os.makedirs(d, exist_ok=True)
def pdf(path, pages, rot=0):
    ims = []
    for i in range(pages):
        im = Image.new("RGB", (600, 800), "white"); g = ImageDraw.Draw(im)
        g.rectangle([20, 20, 580, 780], outline="black", width=3); g.text((40, 40), f"{os.path.basename(path)} p{i+1}", fill="black")
        for y in range(100, 780, 60): g.line([40, y, 560, y], fill="black", width=2)
        ims.append(im.rotate(rot, expand=True) if rot else im)
    ims[0].save(path, save_all=True, append_images=ims[1:])
pdf(f"{d}/a.pdf", 2); pdf(f"{d}/rot.pdf", 1); pdf(f"{d}/book.pdf", 4); pdf(f"{d}/orig.pdf", 1); pdf(f"{d}/part.pdf", 1); pdf(f"{d}/proc.pdf", 1)
for n in ["b1", "c1"]:
    im = Image.new("RGB", (500, 700), "#f4f4f4"); ImageDraw.Draw(im).text((30, 30), n, fill="black"); im.save(f"{d}/{n}.jpg")
# 대각선 획(펜 · 형광펜 · 테이프) — 좌표는 쪽 너비 10000 기준
pen = {"t": "p", "c": "#D63C5A", "w": 40, "p": [1000, 1000, 5000, 3000, 9000, 1500]}
hl = {"t": "h", "c": "#FFE14D", "w": 250, "p": [1000, 6000, 9000, 6000]}
tape = {"t": "t", "c": "#FFFFFF", "w": 300, "p": [1000, 8000, 9000, 8000]}
fx = {"tables": {
  "songs": [{"id": 1, "title": "주의 사랑이"}, {"id": 2, "title": "Way Maker"}, {"id": 3, "title": "꽃들도"}, {"id": 4, "title": "123 시작"}],
  "sheet_versions": [
    {"id": 11, "song_id": 1, "kind": "sheet", "name": "송폼", "key": "G", "path": "sheets/1/a.pdf", "size_bytes": 10},
    {"id": 12, "song_id": 1, "kind": "original", "name": "원본", "key": "G", "path": "originals/1/o.pdf", "size_bytes": 10},
    {"id": 13, "song_id": 2, "kind": "sheet", "name": "통합/수정", "key": "A", "path": "sheets/2/r.pdf", "size_bytes": 10},
    {"id": 14, "song_id": 3, "kind": "sheet", "name": "송폼", "key": None, "path": "sheets/3/a.pdf", "size_bytes": 10},
    {"id": 15, "song_id": 3, "kind": "sheet", "name": "송폼", "key": None, "path": "sheets/3/b.pdf", "size_bytes": 10},
    {"id": 16, "song_id": 4, "kind": "sheet", "name": "x", "key": "C", "path": "sheets/4/a.pdf", "size_bytes": 10}],
  "part_sheets": [{"id": 21, "song_id": 1, "part": "key1", "name": "보이싱", "key": "G", "path": "parts/1/p.pdf", "size_bytes": 10}],
  "positions": [{"code": "key1", "name": "메인건반"}],
  "backup_books": [{"id": 31, "label": "Ver.2605", "path": "book/b.pdf", "size_bytes": 10, "active": True}],
  "backup_songs": [{"id": 41, "book_id": 31, "code": "g40", "title": "곡A", "page": 3, "pages": 1, "images": None, "hidden": False},
                   {"id": 42, "book_id": None, "code": "a11", "title": "사진곡", "page": None, "pages": 1, "images": ["backup/c1.jpg"], "hidden": False}],
  "worship_proc": [{"id": 51, "kind": "blessing", "title": "축복합니다", "key": "A", "path": "proc/p.pdf", "images": None, "start_date": "2026-01-01"},
                   {"id": 52, "kind": "blessing", "title": "다음 축복송", "key": "B", "path": "proc/q.pdf", "images": None, "start_date": "2099-01-01"},
                   {"id": 53, "kind": "offering", "title": "봉헌", "key": None, "path": None, "images": ["proc/b1.jpg"], "start_date": "2026-01-01"}],
  "proc_kinds": [{"code": "blessing", "name": "축복송", "sort_order": 1}, {"code": "offering", "name": "봉헌송", "sort_order": 2}],
  "sheet_ink": [{"id": 1, "sheet_id": 11, "page": 1, "cid": "aaaaaaaa1", "stroke": pen}, {"id": 2, "sheet_id": 11, "page": 1, "cid": "aaaaaaaa2", "stroke": hl},
                {"id": 3, "sheet_id": 11, "page": 2, "cid": "aaaaaaaa3", "stroke": tape}, {"id": 4, "sheet_id": 13, "page": 1, "cid": "aaaaaaaa4", "stroke": pen},
                {"id": 5, "sheet_id": 11, "page": 1, "cid": "aaaaaaaa5", "stroke": pen, "deleted_from": "2026-11-01"}],
  "ink_extra": [{"id": 1, "target": "b:g40", "ver": "31", "page": 1, "cid": "bbbbbbbb1", "stroke": pen},
                {"id": 2, "target": "b:a11", "ver": "c42", "page": 1, "cid": "bbbbbbbb2", "stroke": hl},
                {"id": 3, "target": "p:51", "ver": None, "page": 1, "cid": "bbbbbbbb3", "stroke": pen}]},
  "storage": {"sheets/1/a.pdf": f"{d}/a.pdf", "originals/1/o.pdf": f"{d}/orig.pdf", "sheets/2/r.pdf": f"{d}/rot.pdf", "sheets/3/a.pdf": f"{d}/a.pdf",
              "sheets/3/b.pdf": f"{d}/orig.pdf", "sheets/4/a.pdf": f"{d}/orig.pdf", "parts/1/p.pdf": f"{d}/part.pdf", "book/b.pdf": f"{d}/book.pdf",
              "backup/c1.jpg": f"{d}/c1.jpg", "proc/p.pdf": f"{d}/proc.pdf", "proc/b1.jpg": f"{d}/b1.jpg"}}
json.dump(fx, open(f"{d}/fixture.json", "w"), ensure_ascii=False, indent=1)
