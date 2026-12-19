import assert from "node:assert/strict";
import test from "node:test";
import { publishedEquipment } from "../app/equipment-catalog.canonical.ts";
import { equipmentCardData } from "../app/equipment-card-data.generated.ts";
import { filterCatalog } from "../app/direct-selection.ts";
import { suggestEquipment } from "../app/equipment-suggestions.ts";

const find = (query, category = "全部") => filterCatalog(publishedEquipment, {
  category, brand: "全部", namingFilter: "全部", query,
});
const ids = (items) => items.map(item => item.id);

test("model searches respect numeric boundaries and exclude comparisons in old category notes", () => {
  for (const query of ["FX6", "ＦＸ ６", "FX-6", "索尼FX6"]) {
    assert.deepEqual(ids(find(query)), ["cam-sony-fx6"]);
  }
  assert.deepEqual(ids(find("FX5")), ["cam-sony-fx5"]);
  assert.ok(!find("Flex4K").some(item => item.name.includes("TMX")));
  assert.deepEqual(ids(find("DJI Mic 2")), ["v61-audio-dji-mic2-2tx-kit"]);
  assert.deepEqual(ids(find("WCU4")), ids(find("WCU-4")));
  assert.ok(find("WCU4").some(item => item.id === "accessory-wcu4"));
  assert.deepEqual(ids(find("大疆无人机")), ids(find("大疆 无人机")));
  assert.ok(find("大疆无人机").some(item => item.name.includes("Mavic")));
});

test("lens nicknames, original optics and mount names are searchable without conflating variants", () => {
  const matches = find("MP35");
  assert.equal(matches.length, 1);
  assert.match(matches[0].name, /Master Prime 35mm/);
  for (const query of ["MP 35", "MP 35mm", "35mm MP", "阿莱 MP35"]) {
    assert.deepEqual(ids(find(query)), ids(matches));
  }
  assert.ok(find("MP", "镜头").every(item => item.name.includes("Master Prime")));
  assert.ok(find("SP3", "镜头").some(item => item.brand === "Cooke"));
  assert.ok(find("35mm", "镜头").every(item => !/(^|\s)135mm/.test(item.name)));
  assert.ok(find("35mm 定焦", "镜头")[0].name.includes("35mm"));
  assert.ok(find("PL", "镜头").length > 0);
  assert.ok(find("PL", "镜头").every(item => !/\bLPL/.test(item.name)));
  assert.ok(find("E口", "镜头").every(item => !item.name.includes("CN-E")));
  assert.ok(find("徕卡 改装", "镜头").some(item => item.brand === "Ying Ding" && item.name.includes("Leica")));
});

test("dimensions and fractions stay intact, with single filters ranking before mixed sets", () => {
  assert.deepEqual(ids(find("4尺2排", "灯光器材")), ["apm-kino-flo-4ft-2bank"]);
  assert.deepEqual(ids(find("Kino Flo 2尺4排")), ["eq-kino-flo-kino-flo-2-4-bank-2-灯光器材"]);
  for (const [size, category] of [["8×8", "灯光器材"], ["4×5.65", "滤镜"]]) {
    const expected = ids(find(size, category));
    assert.ok(expected.length);
    for (const delimiter of ["x", "*", " X ", "’x "]) {
      assert.deepEqual(ids(find(size.replace("×", delimiter), category)), expected);
    }
  }
  assert.ok(find("4x5.6", "滤镜").every(item => !item.name.includes("4×5.65")));
  assert.match(find("黑柔 1/4", "滤镜")[0].name, /Black Pro-Mist.*1\/4/);
  assert.ok(find("BPM").every(item => /Black Pro-Mist/i.test(item.name)));
  assert.ok(find("BPM").length > 0);
  const quarter = find("BPM 4x5.65 1/4", "滤镜");
  assert.equal(quarter.length, 1);
  assert.match(quarter[0].name, /Black Pro-Mist 4×5\.65 1\/4/);
  assert.notEqual(quarter[0].id, find("BPM 4x5.65 1", "滤镜")[0].id);
  assert.deepEqual(ids(find("ND 0.6")), ids(find("ND0.6")));
});

test("catalogue and autocomplete both return the exact card name before longer siblings", () => {
  for (const id of ["eq-cooke-cooke-s4i-镜头", "v61-audio-dji-mic2-2tx-kit", "cam-sony-fx6"]) {
    const item = publishedEquipment.find(row => row.id === id);
    assert.ok(item);
    const name = equipmentCardData[item.id].name;
    assert.equal(find(name)[0].id, item.id);
    assert.equal(suggestEquipment(publishedEquipment, item.category, name)[0].id, item.id);
  }
});
