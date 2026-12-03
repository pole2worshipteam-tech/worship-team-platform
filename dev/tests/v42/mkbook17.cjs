// 4.2.16 시험용 악보집 PDF (영어 글자 — 표준 글꼴) : 쪽마다 [첫 줄, 둘째 줄]
const { PDFDocument, StandardFonts } = require("/home/claude/libs/node_modules/pdf-lib");
const fs = require("fs");
(async () => {
  const pages = [["12", "Grace"], ["Grace", "second verse"], ["Bless You", "la la"], ["g41 Holy", "amen"]];
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (const [a, b] of pages) { const p = doc.addPage([595, 842]); p.drawText(a, { x: 60, y: 780, size: 20, font }); p.drawText(b, { x: 60, y: 740, size: 14, font }); }
  fs.writeFileSync(process.argv[2], await doc.save());
})();
