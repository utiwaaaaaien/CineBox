import { buildEquipmentWorkbook, equipmentPrint, equipmentFont, type ExcelExportGroup, type ExcelExportProject } from "./excel-export.ts";
import { wordDocumentFiles } from "./kit-word-export.ts";

export type KitDocumentFormat = "pdf" | "docx" | "png";

export const KIT_DOCUMENT_MIME = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  png: "image/png",
  zip: "application/zip",
} as const;

type DocumentExport = {
  blob: Blob;
  extension: KitDocumentFormat | "zip";
};

async function zipFiles(files: ReadonlyArray<readonly [string, Uint8Array]>, compress: boolean, type: string) {
  const { CFB } = await import("xlsx");
  const archive = CFB.utils.cfb_new();
  for (const [name, bytes] of files) CFB.utils.cfb_add(archive, name, bytes);
  const bytes: Uint8Array<ArrayBuffer> = CFB.write(archive, {
    type: "array",
    fileType: "zip",
    compression: compress,
  });
  return new Blob([bytes], { type });
}

// Dimensions are in points, matching the workbook's font sizes and row heights.
const pageWidth = Math.round(equipmentPrint.width);
const pdfPageHeight = Math.round(equipmentPrint.height);
const { marginX, marginY, columns: columnWidths } = equipmentPrint;
const padding = 3;
const scale = 3;
const maxPngHeight = Math.floor(4096 / scale);
const tableWidth = columnWidths.reduce((sum, width) => sum + width, 0);

type Workbook = ReturnType<typeof buildEquipmentWorkbook>;
type Cell = NonNullable<Workbook["rows"][number][number]>;
type VisualCell = { style: Cell; lines: string[]; width: number; lineHeight: number; continued: boolean };
type VisualRow = { cells: VisualCell[]; height: number; section: boolean };
type VisualPage = { rows: VisualRow[]; height: number };

function font(style: Cell) {
  const weight = style.fontWeight === "bold" ? 700 : 400;
  return `${weight} ${style.fontSize ?? equipmentFont.fontSize}px ${equipmentFont.fontFamily}, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`;
}

const wordSegmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("zh-CN", { granularity: "word" })
  : null;

function wrapText(context: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r\n?|\n/)) {
    const words = wordSegmenter ? Array.from(wordSegmenter.segment(paragraph), ({ segment }) => segment) : [...paragraph];
    let current = "";
    for (const word of words) {
      if (context.measureText(current + word).width <= width) {
        current += word;
        continue;
      }
      if (current.trimEnd()) lines.push(current.trimEnd());
      current = word.trimStart();
      if (context.measureText(current).width <= width) continue;
      const characters = [...current];
      current = "";
      for (const character of characters) {
        if (current && context.measureText(current + character).width > width) {
          lines.push(current);
          current = "";
        }
        current += character;
      }
    }
    lines.push(current.trimEnd());
  }
  return lines;
}

function layoutRows(context: CanvasRenderingContext2D, workbook: Workbook): VisualRow[] {
  let merged: Cell | undefined;
  return workbook.rows.map((row, index) => {
    const cells: VisualCell[] = [];
    if (row[0]) merged = row[0].rowSpan ? row[0] : undefined;
    let height = 0;
    row.forEach((cell, column) => {
      // The blank first column is merged vertically within each equipment group.
      const style = cell ?? (column === 0 ? merged : undefined);
      if (!style) return;
      const width = columnWidths.slice(column, column + (style.columnSpan ?? 1)).reduce((a, b) => a + b);
      context.font = font(style);
      const lines = wrapText(context, String(cell?.value ?? ""), width - 2 * padding);
      const lineHeight = (style.fontSize ?? equipmentFont.fontSize) * 1.4;
      height = Math.max(height, cell?.height ?? 0, lines.length * lineHeight + 4);
      cells.push({ style, lines, width, lineHeight, continued: !cell });
    });
    return { cells, height, section: index > 0 && row[0]?.columnSpan === columnWidths.length };
  });
}

function paginate(workbook: Workbook, context: CanvasRenderingContext2D, maxHeight: number) {
  const layout = layoutRows(context, workbook);
  const headerCount = workbook.sheetOptions.stickyRowsCount ?? 0;
  const header = layout.slice(0, headerCount);
  const capacity = maxHeight - 2 * marginY;
  // Very long project details print once, leaving room for items on continuation pages.
  const heightOf = (rows: VisualRow[]) => rows.reduce((sum, row) => sum + row.height, 0);
  const repeat = heightOf(header) < capacity / 2
    ? header : [header[0], header[header.length - 1]];
  const available = capacity - heightOf(repeat);
  const pages: VisualPage[] = [];
  let rows: VisualRow[] = [];
  let room = capacity;
  let section: VisualRow | undefined;

  function add(row: VisualRow) {
    rows.push(row);
    room -= row.height;
  }
  function finishPage() {
    pages.push({ rows, height: Math.ceil(maxHeight - room) });
    rows = [];
    room = capacity;
  }
  function nextPage(index: number) {
    finishPage();
    if (index >= headerCount) repeat.forEach(add);
    else add(header[0]);
    if (section) add(section);
  }

  layout.forEach((row, index) => {
    if (row.section || index === layout.length - 1) section = undefined;
    // Keep the category with its first item and avoid a final page with just a short remark.
    const lastItem = layout.length - 2;
    const end = row.section ? index + 1 : index;
    let needed = row.height + (row.section ? layout[end].height : 0);
    const freshRoom = available - (section?.height ?? 0);
    if (end === lastItem && needed + layout[end + 1].height <= freshRoom) needed += layout[end + 1].height;
    // If a single item exceeds a whole page, start it in the space still
    // available here rather than leaving most of this page empty.
    if (needed > freshRoom) needed = (row.section ? row.height : 0) + 20;
    if (room < needed && rows.length > 1) nextPage(index);
    if (row.section) section = row;
    if (row.height <= room) {
      add(row);
      return;
    }
    // Split exceptionally long fields at line boundaries without dropping any text.
    const lineHeight = Math.max(...row.cells.map(cell => cell.lineHeight));
    const total = Math.max(...row.cells.map(cell => cell.lines.length));
    for (let start = 0; start < total;) {
      const count = Math.min(total - start, Math.floor((room - 4) / lineHeight));
      if (count < 1) throw new Error("Not enough room for an equipment row");
      add({ ...row, height: count * lineHeight + 4, cells: row.cells.map(cell => ({
        ...cell, lines: cell.lines.slice(start, start + count),
      })) });
      start += count;
      if (start < total) nextPage(index);
    }
  });
  finishPage();
  return pages;
}

function drawPage(canvas: HTMLCanvasElement, page: VisualPage, height: number) {
  canvas.width = pageWidth * scale;
  canvas.height = height * scale;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas export is unavailable");
  context.scale(scale, scale);
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, pageWidth, height);
  context.textBaseline = "middle";
  context.lineWidth = 2 / scale;
  let y = marginY;
  for (const row of page.rows) {
    let x = marginX;
    for (const { style, lines, width, lineHeight, continued } of row.cells) {
      context.fillStyle = style.backgroundColor ?? "#FFFFFF";
      context.fillRect(x, y, width, row.height);
      const centered = style.align === "center";
      context.textAlign = centered ? "center" : "left";
      context.font = font(style);
      context.fillStyle = style.textColor ?? "#000000";
      const textX = x + (centered ? width / 2 : padding);
      const textY = y + (row.height - (lines.length - 1) * lineHeight) / 2;
      lines.forEach((line, i) => context.fillText(line, textX, textY + i * lineHeight));
      context.strokeStyle = style.borderColor ?? "#000000";
      context.beginPath();
      context.moveTo(x, y + row.height);
      context.lineTo(x, y);
      if (!continued) context.lineTo(x + width, y);
      context.stroke();
      x += width;
    }
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x, y + row.height);
    context.stroke();
    y += row.height;
  }
  context.beginPath();
  context.moveTo(marginX, y);
  context.lineTo(marginX + tableWidth, y);
  context.stroke();
}

function canvasBlob(canvas: HTMLCanvasElement, type: string) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob || blob.type !== type) reject(new Error(`Unable to encode ${type}`));
      else resolve(blob);
    }, type, 0.93);
  });
}

// Canvas uses the browser's installed CJK fonts. Embed each rendered page
// as a JPEG image so the PDF is portable without a separate font download.
function pdfFromImages(images: Blob[]) {
  const parts: BlobPart[] = [];
  const offsets = [0];
  let byteCount = 0;

  function append(part: string | Blob) {
    parts.push(part);
    byteCount += typeof part === "string" ? part.length : part.size; // PDF syntax here is ASCII.
  }

  function object(id: number, ...contents: (string | Blob)[]) {
    offsets[id] = byteCount;
    append(`${id} 0 obj\n`);
    contents.forEach(append);
    append("\nendobj\n");
  }

  append("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const pageIds = images.map((_, index) => 3 + index * 3);
  object(2, `<< /Type /Pages /Count ${images.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>`);

  for (const [index, image] of images.entries()) {
    const pageId = pageIds[index];
    const imageId = pageId + 1;
    const contentId = pageId + 2;
    const draw = `q\n${equipmentPrint.width} 0 0 ${equipmentPrint.height} 0 0 cm\n/PageImage Do\nQ\n`;
    object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${equipmentPrint.width} ${equipmentPrint.height}] /Resources << /XObject << /PageImage ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    object(imageId,
      `<< /Type /XObject /Subtype /Image /Width ${pageWidth * scale} /Height ${pdfPageHeight * scale} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>\nstream\n`,
      image,
      "\nendstream",
    );
    object(contentId, `<< /Length ${draw.length} >>\nstream\n${draw}endstream`);
  }

  const crossReference = byteCount;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  offsets.slice(1).forEach((offset) => append(`${String(offset).padStart(10, "0")} 00000 n \n`));
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${crossReference}\n%%EOF\n`);
  return new Blob(parts, { type: KIT_DOCUMENT_MIME.pdf });
}

export async function buildKitDocument(
  format: KitDocumentFormat,
  project: ExcelExportProject,
  groups: ExcelExportGroup[],
): Promise<DocumentExport> {
  const workbook = buildEquipmentWorkbook(project, groups);
  if (format === "docx") {
    const blob = await zipFiles(wordDocumentFiles(workbook), true, KIT_DOCUMENT_MIME.docx);
    return { blob, extension: format };
  }

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas export is unavailable");
  const isPdf = format === "pdf";
  const pages = paginate(workbook, context, isPdf ? pdfPageHeight : maxPngHeight);
  const images: Blob[] = [];
  try {
    for (const page of pages) {
      drawPage(canvas, page, isPdf ? pdfPageHeight : page.height);
      images.push(await canvasBlob(canvas, isPdf ? "image/jpeg" : KIT_DOCUMENT_MIME.png));
    }
  } finally {
    // Release the backing canvas promptly, including on Safari.
    canvas.width = canvas.height = 0;
  }

  if (isPdf) return { blob: pdfFromImages(images), extension: format };
  if (images.length === 1) return { blob: images[0], extension: format };

  const pngFiles = await Promise.all(images.map(async (image, index) => [
    `CineBox-${String(index + 1).padStart(String(images.length).length, "0")}.png`,
    new Uint8Array(await image.arrayBuffer()),
  ] as const));
  return { blob: await zipFiles(pngFiles, false, KIT_DOCUMENT_MIME.zip), extension: "zip" };
}
