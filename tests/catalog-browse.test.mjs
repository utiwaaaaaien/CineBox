import test from "node:test";
import assert from "node:assert/strict";
import { publishedEquipment } from "../app/equipment-catalog.canonical.ts";
import { buildEquipmentSeries } from "../app/equipment-series.ts";
import { canAddInBulk, facetOptions, matchesFacets, primaryUse, replacementOptions, selectionCatalog } from "../app/catalog-browse.ts";
import { filterCatalog } from "../app/direct-selection.ts";

const rows = selectionCatalog(publishedEquipment);
const byId = new Map(rows.map(row => [row.id, row]));
const lenses = rows.filter(row => row.category === "镜头");
const search = query => filterCatalog(rows, { query, category: "全部", brand: "全部", namingFilter: "全部" });

test("selection names are distinct and retain former terms, usage and valid units", () => {
  assert.equal(new Set(rows.map(x => x.name)).size, rows.length);
  for (const original of publishedEquipment) {
    const row = byId.get(original.id);
    assert.ok(row.aliases.includes(original.name), row.id);
    assert.ok(primaryUse(row), row.name);
    assert.ok(row.subcategory && row.subcategory !== row.category && !/^其他(附件)?$/.test(row.subcategory), row.name);
    assert.doesNotMatch(row.unit, /^\d+$/);
    if (row.category === "滤镜") assert.notEqual(row.unit, "颗");
  }
  assert.equal(search("尼康 Nikon 尼康8mm鱼眼")[0].name, "尼康 Nikon Nikkor 8mm 鱼眼");
  assert.ok(search("GFM GF-Primo Dolly（按套）")[0].unit === "套");
  assert.equal(search("铝管（灯光器材）")[0].category, "灯光器材");
});

test("facet counts use other active constraints and keep zero-result choices removable", () => {
  const selected = { 用途: "定焦镜头", 焦距: "35mm", 光圈: "T1.3", 卡口: "PL" };
  const mp = search("MP35")[0];
  assert.ok(matchesFacets(mp, selected));
  assert.ok(!matchesFacets(mp, { ...selected, 焦距: "135mm" }));
  const groups = facetOptions(lenses, selected);
  const focal = new Map(groups.find(group => group.key === "焦距").options);
  assert.equal(focal.get("35mm"), lenses.filter(item => matchesFacets(item, selected)).length);
  assert.ok(focal.get("50mm") > 0);
  assert.ok(groups.some(group => group.key === "光圈"));
  assert.ok(facetOptions(lenses, {}).some(group => group.key === "画幅"));
  const rehoused = lenses.filter(item => matchesFacets(item, { 配置: "改装", 原镜品牌: "徕卡 Leica" }));
  assert.ok(rehoused.length > 0);
  assert.ok(rehoused.every(item => item.brand === "Ying Ding" && item.series.startsWith("Leica ")));
  assert.deepEqual(facetOptions([], { 焦距: "35mm" }), [{ key: "焦距", options: [["35mm", 0]] }]);
});

test("series separate variants and never add a kit alongside its components", () => {
  const groups = buildEquipmentSeries(rows);
  const index = new Map(groups.map(group => [group.name, group.items]));
  for (const name of ["ELSIE", "S8/i FF", "Black Pro-Mist", "STORM", "SkyPanel", "Supreme Prime", "Supreme Prime Radiance"]) {
    assert.ok(index.get(name)?.length >= 2, name);
  }
  assert.ok(index.get("Supreme Prime").every(item => !item.name.includes("Radiance")));
  const mp = index.get("Master Prime");
  assert.ok(mp.some(item => item.name.includes("基本组")));
  const singles = mp.filter(canAddInBulk);
  assert.ok(singles.every(item => !item.name.includes("基本组")));
  assert.ok(singles.includes(search("MP35")[0]));
  const glimmer = rows.find(item => item.name === "Glimmerglass 微光滤镜");
  assert.ok(glimmer && !glimmer.selectionNote && !canAddInBulk(glimmer));
});

test("replacement search uses catalog ranking and excludes already selected items", () => {
  const source = search("MP35")[0];
  const target = search("MP50")[0];
  const taken = new Set([source.id]);
  const candidates = query => replacementOptions(rows, source, source, taken, query, "recommended");
  assert.equal(candidates("MP50")[0].item.id, target.id);
  assert.ok(candidates("").every(({ item }) => item.id !== source.id && item.category === source.category));
  taken.add(target.id);
  assert.equal(candidates("MP50").length, 0);
});
