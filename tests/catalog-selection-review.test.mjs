import test from "node:test";
import assert from "node:assert/strict";
import { review } from "../scripts/catalog-selection-review.mjs";
import { publishedEquipment, canonicalEquipment, legacyCatalogUnits } from "../app/equipment-catalog.canonical.ts";
import { selectionCatalog, catalogSections, replacementOptions } from "../app/catalog-browse.ts";
import { migrateCatalogHistory, migrateCatalogKit, resolveCatalogId } from "../app/catalog-identity.ts";
import { filterCatalog } from "../app/direct-selection.ts";
import { equipmentFacets } from "../app/equipment-facets.ts";
import { buildCameraSystemChecks } from "../app/camera-system-rules.ts";
import { equipmentCardData } from "../app/equipment-card-data.generated.ts";
import { analyzeHistoryProjectText } from "../app/project-history.ts";

const rows = selectionCatalog(publishedEquipment);
const select = (query, category = "全部") => filterCatalog(rows, { category, brand:"全部", query, namingFilter:"全部" });
const byId = new Map(canonicalEquipment.map(item => [item.id, item]));
const decisions = new Map(review.decisions.map(d => [d.code, d]));

test("selection data excludes review annotations but preserves meaningful configurations", () => {
  const placeholder = /未注明|未指定|未确认|待核|需核实|待确认|需核对|版本未明/;
  for (const row of canonicalEquipment) {
    assert.doesNotMatch(JSON.stringify(row), placeholder, row.id);
    if (row.published) assert.doesNotMatch(JSON.stringify(equipmentCardData[row.id]), placeholder, row.id);
  }
  assert.ok(rows.some(x => x.name === "车拍支撑（吸盘或侧挂）"));
  assert.ok(rows.some(x => x.name.includes("9.8/12/16/20/24/32/40/60mm")));
  assert.ok(rows.some(x => x.selectionNote?.includes("16/24/32/50/85mm")));
});

test("the confirmed merges keep the exact focal lengths, kits, units and drive variants", () => {
  const targets = code => new Set(decisions.get(code).ids.map(resolveCatalogId));
  const main = code => decisions.get(code).merges[0][0];
  assert.equal(main("F01"), main("A27"));
  assert.equal(main("F11"), main("A20"));
  assert.equal(main("F50"), main("A34"));
  assert.equal(main("F51"), "accessory-lmb25");
  assert.equal(targets("F11").size, 2);
  assert.equal(select("Cooke 300mm T3.5").filter(x => !x.name.includes(" SF ")).length, 2);
  assert.equal(targets("F14").size, 2);
  assert.equal(select("夜神 LPL口")[0].id, main("F14"));
  assert.notEqual(select("50mm F0.95 暗夜之神")[0].id, main("F14"));
  assert.equal(targets("F15").size, 7);
  assert.deepEqual(select("猎鹰 25mm").map(x=>x.id), [main("F15")]);
  for (const mm of [50,85]) assert.equal(select("猎鹰 " + mm + "mm").length, 2);
  assert.equal(targets("F53").size, 2);
  assert.notEqual(select("Electric TANGO")[0].id, main("F53"));
  for (const category of ["摄影机附件","移动器材"]) assert.equal(select("Tango Head",category)[0].id, main("F53"));
  assert.equal(select("PL 口 2× 增倍镜（KO）")[0].unit,"个");
  assert.equal(select("SP 基本组")[0].id,main("F09"));
  assert.equal(select("H6N 录音机（品牌未注明）")[0].id,main("F64"));
  const imported = analyzeHistoryProjectText("H6N,3\nH6NX,4","legacy.csv","CSV",rows);
  assert.deepEqual(imported.quantities, { [main("F64")]: 3 });
});

test("all approved decisions resolve and F decisions include public evidence", () => {
  assert.equal(decisions.size, 260);
  const checked = review.decisions.filter(d => d.code.startsWith("F"));
  assert.equal(checked.length, 80);
  for (const d of checked) {
    assert.ok(d.sources.length && d.reason);
    for (const url of d.sources) assert.ok(/^https?:$/.test(new URL(url).protocol));
  }
  assert.equal(checked.filter(d => d.merges?.length && !d.confirmedBy).length, 16);
  const confirmed = checked.filter(d => d.confirmedBy === "user");
  assert.deepEqual(confirmed.map(d => d.code), [
    "F01","F09","F11","F12","F13","F14","F15","F27","F28",
    "F29","F34","F49","F50","F51","F53","F56","F61","F64",
  ]);
  assert.ok(confirmed.every(d => d.merges.length === 1 && d.merges[0].length === 2));
  for (const d of review.decisions) {
    assert.ok(d.ids.every(id => byId.has(resolveCatalogId(id))), d.code);
    for (const [keep, ...removed] of d.merges ?? []) {
      assert.ok(byId.get(keep).published);
      for (const old of removed) assert.equal(resolveCatalogId(old), keep);
    }
  }
});

test("every concrete option appears once, filtered groups unwrap and archive links are reversible", () => {
  const sections = catalogSections(rows);
  const ids = sections.flatMap(group => group.items.map(item => item.id));
  assert.equal(ids.length, rows.length);
  assert.equal(new Set(ids).size, rows.length);
  assert.ok(sections.length < rows.length);
  for (const [id, children] of Object.entries(review.split)) {
    const source = byId.get(id);
    assert.equal(source.published, false);
    const old = [{ id, qty: 4, note: "先查原单" }];
    assert.deepEqual(migrateCatalogKit(old), old);
    const options = replacementOptions(rows, source, source, new Set(), "", "recommended");
    assert.deepEqual(new Set(options.map(x => x.item.id)), new Set(children), id);
  }
  const group = sections.find(x => x.title === "威固 Vaxis 2000 无线图传");
  assert.deepEqual(group.items.map(x => x.name.includes("TX") ? "TX" : x.name.includes("RX") ? "RX" : "系统"), ["TX","RX","系统"]);
  assert.equal(select("Vaxis 2000 RX").length, 1);
  assert.match(select("Vaxis 2000 TX")[0].name, /发射器/);
  const [head] = decisions.get("A29").ids;
  for (const category of ["摄影机附件","移动器材"]) assert.ok(select("Head 2", category).some(x => x.id === head));
});

test("old project merges preserve quantities and annotations without mixing sections with sets", () => {
  for (const decision of review.decisions) for (const [keep, ...removed] of decision.merges ?? []) {
    for (const old of removed) for (const reverse of [true, false]) {
      const input = [{id: old, qty: 3, note: "旧单", nameOverride: "第一别名"}, {id: keep, qty: 2, note: "新单", nameOverride: "第二别名"}];
      const restored = migrateCatalogKit(reverse ? input.reverse() : input);
      assert.equal(restored.length, 1);
      const [line] = restored;
      assert.equal(line.id, keep);
      assert.equal(line.qty, legacyCatalogUnits[old] ? 2 : 5);
      for (const text of ["旧单", "新单", "第一别名", "第二别名"]) assert.ok((line.note + line.nameOverride).includes(text));
      assert.deepEqual(migrateCatalogKit(restored), restored);
      if (legacyCatalogUnits[old]) {
        assert.equal(line.status, "pending");
        assert.match(line.note, /3 节/);
        const history = migrateCatalogHistory({one:{items:input.map(x=>x.id),quantities:{[old]:3,[keep]:2}}});
        assert.equal(history.one.quantities[keep], 2);
      }
    }
  }
});

test("only comparable names match, filter widths and diopters stay distinct from grades", () => {
  assert.equal(select("Leica 0.8M 21mm")[0].id, decisions.get("F02").merges[0][0]);
  assert.equal(select("Cooke 138-405mm").length, 0);
  assert.equal(select("Schneider 138mm 分裂").length, 4);
  assert.ok(select("Schneider 138mm 分裂").every(x => x.name.includes("分裂")));
  assert.equal(select("Glimmerglass 1/2").some(x => x.id === decisions.get("F66").ids[0]), false);
  for (const row of rows.filter(x => x.filterOption?.kind === "宽度")) {
    const facets = equipmentFacets(row);
    assert.deepEqual(facets.等级, []);
    assert.deepEqual(facets.宽度, [row.filterOption.value+"mm"]);
  }
  const camera = {id:"cam-alexa-mini-lf",qty:1};
  const missing = buildCameraSystemChecks({cameraCount:1,manualSelection:true}, [camera,{id:"eq-通用-mini-lf-codex-摄影机附件",qty:1}], canonicalEquipment).find(x=>x.id==="recording-media").missing;
  assert.ok(missing.some(x=>x.label.includes("960GB")));
  assert.ok(!missing.some(x=>x.label.includes("Reader")));
});
