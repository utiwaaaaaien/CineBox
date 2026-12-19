import { equipmentPrint, equipmentFont, type buildEquipmentWorkbook } from "./excel-export.ts";

type Workbook = ReturnType<typeof buildEquipmentWorkbook>;
type Cell = NonNullable<Workbook["rows"][number][number]>;

const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const packageNamespace = "http://schemas.openxmlformats.org/package/2006";
const relationshipsNamespace = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const wordNamespace = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

// Word measures page and cell dimensions in twentieths of a point (twips).
const twips = (points: number) => Math.round(points * 20);
const widths = equipmentPrint.columns.map(twips);
const tableWidth = widths.reduce((sum, width) => sum + width, 0);
const marginX = twips(equipmentPrint.marginX);
const marginY = twips(equipmentPrint.marginY);

function escapeXml(text: string) {
  return Array.from(text, (character) => {
    const code = character.codePointAt(0)!;
    if (code < 0x20 || (code >= 0xd800 && code <= 0xdfff) || code === 0xfffe || code === 0xffff) return "";
    return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" } as Record<string, string>)[character] ?? character;
  }).join("");
}

function wordParagraph(cell: Cell) {
  const content = String(cell.value ?? "").split(/\r\n?|\n/).map((line) => {
    return line.split("\t").map((part) => `<w:t xml:space="preserve">${escapeXml(part)}</w:t>`).join("<w:tab/>");
  }).join("<w:br/>");
  const size = (cell.fontSize ?? equipmentFont.fontSize) * 2;
  const font = cell.fontFamily ?? equipmentFont.fontFamily;
  const color = cell.textColor?.slice(1) ?? "000000";
  const keepNext = cell.columnSpan === widths.length ? "<w:keepNext/>" : "";
  return `<w:p><w:pPr>${keepNext}<w:widowControl w:val="0"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="${cell.align ?? "left"}"/></w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="Microsoft YaHei"/>${cell.fontWeight === "bold" ? "<w:b/>" : ""}
      <w:color w:val="${color}"/><w:sz w:val="${size}"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr>${content}</w:r></w:p>`;
}

function wordTable({ rows, sheetOptions }: Workbook) {
  const verticalMerges = new Map<number, { cell: Cell; end: number }>();
  const tableRows = rows.map((row, rowIndex) => {
    // The half-point border is included in the worksheet's row height.
    const height = twips(Math.max(...row.map((cell) => cell?.height ?? 0)) - 0.5);
    const repeat = rowIndex < (sheetOptions.stickyRowsCount ?? 0);
    const cells = row.map((source, column) => {
      const merge = verticalMerges.get(column);
      const cell = source ?? (merge && rowIndex < merge.end ? merge.cell : null);
      if (!cell) return ""; // Covered by a horizontal span.
      const span = cell.columnSpan ?? 1;
      const width = widths.slice(column, column + span).reduce((sum, value) => sum + value, 0);
      const rowSpan = cell.rowSpan ?? 1;
      if (source && rowSpan > 1) verticalMerges.set(column, { cell, end: rowIndex + rowSpan });
      const fill = cell.backgroundColor?.slice(1) ?? "FFFFFF";
      return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>
        ${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}
        ${rowSpan > 1 ? `<w:vMerge w:val="${source ? "restart" : "continue"}"/>` : ""}
        <w:shd w:val="clear" w:fill="${fill}"/><w:vAlign w:val="${cell.alignVertical ?? "center"}"/>
      </w:tcPr>${source ? wordParagraph(cell) : "<w:p/>"}</w:tc>`;
    }).join("");
    // A minimum height lets Word wrap long notes and flow them onto more pages.
    return `<w:tr><w:trPr><w:trHeight w:val="${height}" w:hRule="atLeast"/>${repeat ? "<w:tblHeader/>" : ""}</w:trPr>${cells}</w:tr>`;
  }).join("");
  const borderColor = rows[0][0]?.borderColor?.slice(1) ?? "000000";
  const borders = ["top", "left", "bottom", "right", "insideH", "insideV"].map((side) =>
    `<w:${side} w:val="single" w:sz="4" w:color="${borderColor}"/>`).join("");
  return `<w:tbl>
    <w:tblPr><w:tblW w:w="${tableWidth}" w:type="dxa"/><w:jc w:val="left"/><w:tblBorders>${borders}</w:tblBorders>
      <w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="60" w:type="dxa"/>
      <w:bottom w:w="0" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr>
    <w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>
    ${tableRows}
  </w:tbl>`;
}

export function wordDocumentFiles(workbook: Workbook): [string, Uint8Array][] {
  const types = `${xmlHeader}<Types xmlns="${packageNamespace}/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  </Types>`;
  const relationships = `${xmlHeader}<Relationships xmlns="${packageNamespace}/relationships">
    <Relationship Id="rId1" Type="${relationshipsNamespace}/officeDocument" Target="word/document.xml"/>
  </Relationships>`;
  const document = `${xmlHeader}<w:document xmlns:w="${wordNamespace}"><w:body>
    ${wordTable(workbook)}
    <w:sectPr><w:pgSz w:w="${twips(equipmentPrint.width)}" w:h="${twips(equipmentPrint.height)}" w:orient="landscape"/>
    <w:pgMar w:top="${marginY}" w:right="${marginX}" w:bottom="${marginY}" w:left="${marginX}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>
  </w:body></w:document>`;
  const encoder = new TextEncoder();
  return [
    ["[Content_Types].xml", encoder.encode(types)],
    ["_rels/.rels", encoder.encode(relationships)],
    ["word/document.xml", encoder.encode(document)],
  ];
}
