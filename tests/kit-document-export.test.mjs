import assert from "node:assert/strict";
import test from "node:test";
import { CFB } from "xlsx";
import { buildEquipmentWorkbook, equipmentColumnWidths } from "../app/excel-export.ts";
import { buildKitDocument, KIT_DOCUMENT_MIME } from "../app/kit-document-export.ts";

const project = {
  name: "夏日来信", type: "剧情片", shootDate: "2026-12-31", days: 3, cameraCount: 2,
  dop: "林川", contact: "制片组", notes: "", resolution: "4K", aspectRatio: "2.39:1",
  baseFps: 25, highSpeedFps: 100,
};
const groups = [
  { name: "摄影机", rows: [{ name: " ", qty: 1, unit: "台", note: "空行应跳过" }] },
  { name: "镜头", rows: [
    { name: "ARRI Signature Prime", qty: 2, unit: "颗", note: "A 机" },
    { name: "安琴 EZ-2 22–60mm", qty: 120, unit: "套", note: "长焦" },
  ] },
];
const book = buildEquipmentWorkbook(project, groups);
const values = book.rows.flat().map(cell => String(cell?.value ?? "")).filter(Boolean);

async function unzip(blob) {
  return CFB.read(new Uint8Array(await blob.arrayBuffer()), { type: "array" });
}

test("Word exports the Excel cells in one editable landscape table with the workbook's fills, merges and alignments", async () => {
  const { blob } = await buildKitDocument("docx", project, groups);
  assert.equal(blob.type, KIT_DOCUMENT_MIME.docx);
  const xml = new TextDecoder().decode(CFB.find(await unzip(blob), "/word/document.xml").content);
  assert.equal(xml.match(/<w:tbl>/g).length, 1);
  assert.match(xml, /w:orient="landscape"/);
  assert.match(xml, /<w:pgMar w:top="1080" w:right="1008" w:bottom="1080" w:left="1008"/);
  assert.equal(xml.match(/<w:tblHeader\/>/g).length, book.sheetOptions.stickyRowsCount);
  assert.equal(xml.match(/<w:gridCol /g).length, equipmentColumnWidths.length);
  assert.match(xml, /<w:vMerge w:val="restart"/);
  assert.match(xml, /<w:vMerge w:val="continue"/);
  assert.match(xml, /w:color="000000"/);
  assert.deepEqual([...xml.matchAll(/<w:t xml:space="preserve">(.*?)<\/w:t>/g)].map(m => m[1]).filter(Boolean), values);
  const cells = xml.split("<w:tc>").slice(1).filter(part => part.includes("<w:t "));
  const source = book.rows.flat().filter(Boolean);
  assert.equal(cells.length, source.length);
  cells.forEach((part, i) => {
    const cell = source[i];
    assert.ok(part.includes('w:fill="' + (cell.backgroundColor ?? "#FFFFFF").slice(1) + '"'));
    assert.ok(part.includes('<w:jc w:val="' + (cell.align ?? "left") + '"'));
    assert.equal(part.includes("<w:b/>"), cell.fontWeight === "bold");
    if (cell.columnSpan) assert.ok(part.includes('<w:gridSpan w:val="' + cell.columnSpan + '"'));
  });
});

test("Word preserves special characters and Excel expands wrapped and multiline fields", async () => {
  const info = { ...project, name: "A & <B>", notes: "第一行\n第二行\t& <测试>" };
  const rows = buildEquipmentWorkbook(info, groups).rows;
  assert.ok(rows.at(-1)[0].height > 22);
  const { blob } = await buildKitDocument("docx", info, groups);
  const xml = new TextDecoder().decode(CFB.find(await unzip(blob), "/word/document.xml").content);
  assert.match(xml, /A &amp; &lt;B&gt;/);
  assert.match(xml, /第一行.*<w:br\/>.*第二行.*<w:tab\/>.*&amp; &lt;测试&gt;/);
});

// Record drawing commands so layout regressions fail even when Node has no installed browser.
function recordCanvas(t) {
  const pages = [];
  let text = [], fills = [];
  const context = {
    scale() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    measureText: value => ({ width: [...value].length * 5 }),
    fillRect(x, y, width, height) { fills.push([this.fillStyle, x, y, width, height]); },
    fillText(value, x, y) { if (value) text.push({ value, x, y, align: this.textAlign, color: this.fillStyle }); },
  };
  const canvas = {
    getContext: () => context,
    toBlob(callback, type) {
      pages.push({ text, fills, width: this.width, height: this.height });
      text = [];
      fills = [];
      callback(new Blob(["page " + pages.length], { type }));
    },
  };
  const original = globalThis.document;
  globalThis.document = { createElement: () => canvas };
  t.after(() => { if (original) globalThis.document = original; else delete globalThis.document; });
  return pages;
}

test("PDF and PNG draw the same spreadsheet, including the gray merged gutter, optional specs and fallback remark", async t => {
  const pages = recordCanvas(t);
  for (const format of ["pdf", "png"]) {
    const { blob, extension } = await buildKitDocument(format, project, groups);
    assert.equal(extension, format);
    assert.equal(blob.type, KIT_DOCUMENT_MIME[format]);
    if (format === "pdf") assert.match(await blob.text(), /\/MediaBox \[0 0 841\.89 595\.28\]/);
    const page = pages.at(-1);
    assert.deepEqual(page.text.map(item => item.value), values);
    assert.equal(page.text[0].color, "#FFFFFF");
    assert.equal(page.fills[1][0], "#000000");
    assert.deepEqual(page.fills[1].slice(1, 3), [0.7 * 72, 0.75 * 72]);
    const header = page.fills.filter(fill => fill[0] === "#9B9B9B");
    assert.deepEqual(header.map(fill => Math.round(fill[3] / page.fills[1][3] * 127)), equipmentColumnWidths);
    assert.equal(page.fills.filter(fill => fill[0] === "#DDDDDD").length, 2);
    assert.equal(page.text.find(item => item.value === "120").align, "center");
    assert.equal(page.text.find(item => item.value === "套").align, "center");
  }
  assert.equal(pages.length, 2);
  assert.deepEqual(pages[0].text, pages[1].text);
});

test("large kits and long remarks paginate without losing or duplicating equipment or exceeding the canvas limit", async t => {
  const pages = recordCanvas(t);
  const many = Array.from({ length: 115 }, (_, i) => ({
    name: "编号" + i, qty: i + 1, unit: "台", note: i === 3 ? "长备注\n".repeat(200) + "尾行" : "",
  }));
  for (const format of ["png", "pdf"]) {
    pages.length = 0;
    const { extension, blob } = await buildKitDocument(format, project, [{ name: "摄影机", rows: many }]);
    assert.ok(pages.length > 1);
    if (format === "png") {
      assert.equal(extension, "zip");
      assert.equal((await unzip(blob)).FullPaths.filter(path => path.endsWith(".png")).length, pages.length);
    }
    for (const page of pages) {
      assert.ok(page.width <= 4096 && page.height <= 4096);
      assert.equal(page.text[0].value, "Camera Equipment List");
      assert.ok(page.text.some(item => item.value === "设备名称"));
      assert.ok(page.text.some(item => item.value === "摄影机_CAMERA"));
    }
    const contents = pages.flatMap(page => page.text.map(item => item.value));
    assert.deepEqual(contents.filter(value => value.startsWith("编号")), many.map(item => item.name));
    assert.equal(contents.filter(value => value === "尾行").length, 1);
    assert.equal(contents.filter(value => value === "长备注").length, 200);
    assert.equal(contents.filter(value => value === "备注_REMARK").length, 1);
  }
});
