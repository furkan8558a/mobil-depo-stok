// Rapor uretimi icin ortak yardimcilar (docx-js)
const fs = require("fs");
const D = require("docx");
const { Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, HeadingLevel, AlignmentType, BorderStyle, WidthType, ShadingType, PageBreak } = D;

const FONT = "Calibri";
const INK = "1B2430";
const GREY = "4A5666";
const C = { head: "1B2430", band: "EEF1F4", ok: "E3F4EC", err: "FBE9E7", warn: "FFF3D6", line: "C9D0D8" };

function runs(text, o = {}) {
  // **kalin** ve `kod` isaretlerini destekler
  const out = [];
  String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).forEach((part) => {
    if (!part) return;
    if (part.startsWith("**")) out.push(new TextRun({ text: part.slice(2, -2), bold: true, font: FONT, size: o.size, color: o.color }));
    else if (part.startsWith("`")) out.push(new TextRun({ text: part.slice(1, -1), font: "Consolas", size: (o.size || 22) - 2, color: o.color }));
    else out.push(new TextRun({ text: part, font: FONT, size: o.size, color: o.color, bold: o.bold, italics: o.italics }));
  });
  return out;
}
const P = (text, o = {}) => new Paragraph({ children: runs(text, o), spacing: { after: o.after ?? 120, before: o.before ?? 0, line: o.line ?? 276 }, alignment: o.align, keepNext: o.keepNext, indent: o.indent });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: t, font: FONT, bold: true, size: 32, color: INK })], spacing: { before: 360, after: 160 }, keepNext: true });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: t, font: FONT, bold: true, size: 26, color: INK })], spacing: { before: 260, after: 120 }, keepNext: true });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun({ text: t, font: FONT, bold: true, size: 23, color: GREY })], spacing: { before: 200, after: 80 }, keepNext: true });
const BUL = (t, lvl = 0) => new Paragraph({ numbering: { reference: "bul", level: lvl }, children: runs(t), spacing: { after: 60, line: 264 } });
const NUM = (t, ref = "num") => new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(t), spacing: { after: 60, line: 264 } });
const BR = () => new Paragraph({ children: [new PageBreak()] });
const SP = (n = 120) => new Paragraph({ children: [], spacing: { after: n } });

const border = { style: BorderStyle.SINGLE, size: 4, color: C.line };
const borders = { top: border, bottom: border, left: border, right: border };

function cell(text, w, o = {}) {
  const paras = (Array.isArray(text) ? text : [text]).map((t) => new Paragraph({ children: runs(t, { size: o.size ?? 18, bold: o.bold, color: o.color }), spacing: { after: 30, line: 240 }, alignment: o.align }));
  return new TableCell({ children: paras, width: { size: w, type: WidthType.DXA }, borders, margins: { top: 50, bottom: 50, left: 90, right: 90 },
    shading: o.fill ? { fill: o.fill, type: ShadingType.CLEAR, color: "auto" } : undefined, columnSpan: o.span, verticalAlign: o.valign });
}
// headers: [..], rows: [[..]], widths: dxa dizisi (toplam = tablo genisligi)
function table(headers, rows, widths, o = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const hr = headers ? [new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, widths[i], { bold: true, fill: C.head, color: "FFFFFF", size: o.size ?? 18 })) })] : [];
  const body = rows.map((r) => new TableRow({ cantSplit: o.cantSplit ?? true, children: r.map((c, i) => {
    const spec = (c && typeof c === "object" && !Array.isArray(c)) ? c : { t: c };
    return cell(spec.t, widths[i], { size: o.size ?? 18, fill: spec.fill ?? (o.zebra && rows.indexOf(r) % 2 ? "F7F9FA" : undefined), bold: spec.bold ?? (o.firstBold && i === 0), align: spec.align });
  }) }));
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths, rows: [...hr, ...body] });
}
// 2 sutunlu etiket/deger tablosu (senaryo kartlari)
function kv(title, pairs, w1 = 2300, w2 = 7338, fill = C.band) {
  const rows = [new TableRow({ children: [cell(title, w1 + w2, { bold: true, fill: C.head, color: "FFFFFF", size: 19, span: 2 })] })];
  pairs.forEach(([k, v]) => rows.push(new TableRow({ cantSplit: true, children: [cell(k, w1, { bold: true, fill, size: 18 }), cell(v, w2, { size: 18 })] })));
  return new Table({ width: { size: w1 + w2, type: WidthType.DXA }, columnWidths: [w1, w2], rows });
}
function png(path) { const b = fs.readFileSync(path); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), data: b }; }
function fig(path, maxPx, caption) {
  const im = png(path); const w = Math.min(maxPx, im.w); const h = Math.round((im.h * w) / im.w);
  return [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 40 }, keepNext: true,
    children: [new ImageRun({ type: "png", data: im.data, transformation: { width: w, height: h }, altText: { title: caption, description: caption, name: caption } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: caption, font: FONT, size: 18, italics: true, color: GREY })] })];
}
module.exports = { D, FONT, INK, GREY, C, runs, P, H1, H2, H3, BUL, NUM, BR, SP, table, kv, cell, fig, png };
