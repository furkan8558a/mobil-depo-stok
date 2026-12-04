const fs = require("fs");
const { D, FONT, INK, GREY } = require("./lib_docx");
const { Document, Packer, Paragraph, TextRun, Footer, Header, PageNumber, AlignmentType, LevelFormat, PageOrientation } = D;
const A = require("./content_a"), B = require("./content_b"), Cc = require("./content_c"), Dd = require("./content_d");

const footer = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
  new TextRun({ text: "CENG 409 – Mobil Depo ve Stok Takip Sistemi – Proje Raporu  ·  Sayfa ", font: FONT, size: 16, color: GREY }),
  new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: GREY })] })] });
const margin = { top: 1134, right: 1134, bottom: 1134, left: 1134 };
const portrait = { page: { size: { width: 11906, height: 16838 }, margin }, };
const landscape = { page: { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin } };
const bul = (ref, fmt) => ({ reference: ref, levels: [{ level: 0, format: fmt, text: fmt === LevelFormat.BULLET ? "•" : "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } },
  { level: 1, format: fmt, text: fmt === LevelFormat.BULLET ? "–" : "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1000, hanging: 270 } } } }] });

const doc = new Document({
  features: { updateFields: true }, creator: "CENG 409 Proje Ekibi", title: "Mobil Depo ve Stok Takip Sistemi – Proje Raporu",
  styles: { default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 32, bold: true, font: FONT, color: INK }, paragraph: { spacing: { before: 360, after: 160 }, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 26, bold: true, font: FONT, color: INK }, paragraph: { spacing: { before: 260, after: 120 }, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 23, bold: true, font: FONT, color: GREY }, paragraph: { spacing: { before: 200, after: 80 }, outlineLevel: 2 } } ] },
  numbering: { config: [bul("bul", LevelFormat.BULLET), bul("num", LevelFormat.DECIMAL), bul("ref", LevelFormat.DECIMAL)] },
  sections: [
    { properties: portrait, footers: { default: footer }, children: [...A.cover(), ...Dd.mapping(), ...A.s1(), ...A.s2(), ...A.s3(), ...A.roleMatrix(), ...A.s4()] },
    { properties: landscape, footers: { default: footer }, children: [...B.s5(), ...Dd.useCase(), ...B.s6(), ...Cc.s7(), ...Dd.modules(), ...Dd.newModules(), ...Dd.publishing(), ...Cc.s8(), ...Cc.s9(), ...Dd.matrix22(), ...Cc.s10(), ...Cc.s11(), ...Cc.ekA(), ...Cc.ekB()] },
  ],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(require("path").join(__dirname, "..", "Proje_Raporu.docx"), b); console.log("ok", b.length); });
