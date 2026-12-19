import assert from "node:assert/strict";
import test from "node:test";
import { publishedEquipment as inventory } from "../app/equipment-catalog.canonical.ts";
import { equipmentCardData as cards } from "../app/equipment-card-data.generated.ts";
import { migrateCatalogKit, resolveCatalogId } from "../app/catalog-identity.ts";
import { explicitVariant, variantReview } from "../app/catalog-variants.ts";
import { sanitizeKitItems } from "../app/project-state.ts";
import { addKitSelection } from "../app/kit-workflow.ts";
import { buildEquipmentWorkbook } from "../app/excel-export.ts";
import XLSX from "xlsx";
import writeXlsxFile from "write-excel-file/node";

const get = id => inventory.find(row => row.id === id);
const filters = [
  ["filter-classic-soft", 606, 608],
  ["filter-black-pro-mist", 610, 612],
  ["filter-pro-mist", 614, 616],
  ["hollywood-black-magic", 619, 621],
  ["black-diffusion-fx", 626, 628],
  ["digital-diffusion", 647, 649],
  ["fog", 665, 667],
];

test("APM 4×5.65 diffusion filters keep grade 1 and 1/4 as independent supplier records", () => {
  for (const [slug, quarterCell, wholeCell] of filters) {
    const whole = get("eq-通用-4-5-65-" + slug + "-1-滤镜");
    const quarter = get("apm-4565-" + slug + "-quarter");
    assert.equal(quarter.name, whole.name + "/4");
    assert.ok(!whole.aliases.some(alias => alias.includes("1/4")));
    assert.ok(quarter.aliases.some(alias => alias.includes("1/4")));
    for (const [item, grade, cell] of [[whole, "1", wholeCell], [quarter, "1/4", quarterCell]]) {
      assert.equal(item.verified, false);
      assert.ok(item.references.some(ref => ref.scope === "inventory" && ref.url.endsWith("摄影器材!B" + cell)));
      const metric = cards[item.id].technicalSpecs.find(spec => spec.label === "密度/等级");
      assert.equal(metric.value, grade);
      assert.equal(metric.provenance, "inventory");
    }
  }
});

test("only unresolved historic variants need review and acknowledgement survives reload", () => {
  const restore = row => sanitizeKitItems(migrateCatalogKit([row]), {
    isKnownEquipmentId: id => !!get(id), isCategory: () => true,
  })[0];
  const pairs = filters.map(([slug]) => ["eq-通用-4-5-65-" + slug + "-1-滤镜", "apm-4565-" + slug + "-quarter"]);
  pairs.push(["eq-kino-flo-kino-flo-2-4-bank-2-灯光器材", "apm-kino-flo-4ft-2bank"]);
  for (const [id, alternativeId] of pairs) {
    const row = restore({ id, qty: 2, note: "保留", nameOverride: "A组", status: "confirmed" });
    assert.equal(variantReview(row).alternativeId, alternativeId);
    assert.ok(get(alternativeId));
    assert.equal(variantReview(restore({ id: alternativeId })), undefined);
    const checked = restore({ ...row, ...explicitVariant(id) });
    assert.equal(variantReview(checked), undefined);
    assert.equal(checked.qty, 2);
    assert.equal(checked.nameOverride, "A组");
    assert.equal(checked.note, "保留");
    assert.equal(variantReview(restore(addKitSelection([], [row])[0])), undefined);
    assert.equal(variantReview(restore({ ...row, reviewedVariantId: "unrelated" })).alternativeId, alternativeId);
  }
});

test("separate tube lengths and filter grades survive project restoration and workbook export", async () => {
  const short = get("eq-kino-flo-kino-flo-2-4-bank-2-灯光器材");
  const long = get("apm-kino-flo-4ft-2bank");
  assert.match(short.name, /2尺4排/);
  assert.match(long.name, /4尺2排/);
  assert.ok(!short.aliases.some(alias => alias.includes("4尺2排")));
  assert.ok(long.aliases.some(alias => alias.includes("4尺2排")));
  const selected = [short, long, get("eq-通用-4-5-65-filter-black-pro-mist-1-滤镜"), get("apm-4565-filter-black-pro-mist-quarter")];
  const saved = selected.map(({ id }, i) => ({ id, qty: i + 1, note: "场次" + i, status: "confirmed" }));
  saved[0].nameOverride = "棚拍 2尺4排";
  const restored = migrateCatalogKit(structuredClone(saved));
  assert.deepEqual(restored, saved);
  const groups = ["灯光器材", "滤镜"].map(name => ({
    name, rows: restored.filter(row => get(row.id).category === name).map(({ id, qty, note, nameOverride }) => ({
      name: nameOverride ?? get(id).name, unit: get(id).unit, qty, note,
    })),
  }));
  const book = buildEquipmentWorkbook({ name: "分规格导出", days: 1, shootDate: "2026-12-19", type: "剧情片", cameraCount: 1 }, groups);
  const bytes = await writeXlsxFile(book.sheets, { fontFamily: "Arial", fontSize: 10 }).toBuffer();
  const xlsx = XLSX.read(bytes, { type: "buffer" });
  const rows = xlsx.SheetNames.flatMap(name => XLSX.utils.sheet_to_json(xlsx.Sheets[name], { header: 1 }));
  for (const { name, qty, note } of groups.flatMap(group => group.rows)) {
    assert.ok(rows.some(row => row.includes(name) && row.includes(qty) && row.includes(note)), name);
  }
});

test("catalogue labels retain aliases and identify brand without upgrading unknown models", () => {
  for (const [id, brand, alias] of [
    ["eq-通用-阿童木小监-监看", "ATOMOS", "阿童木小监"],
    ["eq-通用-铁头无线跟焦-摄影机附件", "TILTA", "铁头无线跟焦"],
    ["eq-通用-尊正大监视器-监看", "Zunzheng", "尊正大监视器"],
    ["eq-通用-锐鹰18td小布灯-灯光器材", "Falcon Eyes", "锐鹰18TD小布灯"],
    ["eq-通用-阅流nbox-pro2-其他", "阅流", "阅流NBOX PRO2"],
    ["eq-通用-森海塞尔-416话筒-挑杆-录音器材", "Sennheiser", "森海塞尔 416话筒/挑杆"],
  ]) {
    const row = get(id);
    assert.equal(row.brand, brand);
    assert.equal(row.verified, false);
    assert.ok(row.aliases.includes(alias));
  }
  assert.equal(resolveCatalogId("eq-arri-arri-wireless-compact-unit-3-axis-wcu-4-摄影机附件"), "accessory-wcu4");
  assert.equal(get("eq-sounddevices-sounddevices-摄影机附件").category, "录音器材");
  assert.equal(get("eq-nikon-movcam-steadicam-d204-摄影机附件").category, "移动器材");
  for (const row of inventory) {
    assert.ok(row.subcategory.trim(), row.id);
    assert.doesNotMatch(row.subcategory, /不等同于|不标作/);
    const label = cards[row.id].name.normalize("NFKC");
    assert.equal(label.split("(").length, label.split(")").length, row.id);
  }
});
