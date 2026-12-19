import test from "node:test";
import assert from "node:assert/strict";
import { publishedEquipment } from "../app/equipment-catalog.canonical.ts";
import { equipmentFacets } from "../app/equipment-facets.ts";

function facets(id) {
  const item = publishedEquipment.find(x => x.id === id);
  assert.ok(item, id);
  return equipmentFacets(item);
}

test("published equipment has meaningful uses and non-duplicated facet values", () => {
  for (const item of publishedEquipment) {
    const result = equipmentFacets(item);
    assert.ok(result.用途.length, item.name);
    assert.ok(!["其他", "其他附件", "镜头", "滤镜"].includes(result.用途[0]), item.name);
    for (const values of Object.values(result)) {
      assert.equal(values.length, new Set(values).size, item.name);
      assert.ok(values.every(v => v.trim().length > 0));
    }
  }
});

test("lens facets distinguish focal length, zoom ranges and kit lists from series references", () => {
  const zoom = facets("eq-通用-ko-optics-artiste-16-28mm-zoom-t2-9-镜头");
  assert.equal(zoom.用途[0], "变焦镜头");
  assert.deepEqual(zoom.焦距, ["16-28mm"]);
  const mp = facets("eq-arri-arri-master-prime-35mm-t1-3-镜头");
  assert.deepEqual(mp.焦距, ["35mm"]);
  assert.deepEqual(mp.配置, ["单颗"]);
  const set = publishedEquipment.find(x => x.name.includes("Master Prime 基本组"));
  assert.deepEqual(equipmentFacets(set).焦距, []);
  assert.deepEqual(equipmentFacets(set).配置, ["套组"]);
  const kit = publishedEquipment.find(x => x.name.includes("CP.3 镜头基本组"));
  assert.deepEqual(equipmentFacets(kit).焦距, ["15mm", "25mm", "35mm", "50mm", "85mm"]);
  const probe = publishedEquipment.find(x => x.name.includes("MACRO PROBE ZOOM 15-35mm"));
  assert.deepEqual(equipmentFacets(probe).用途, ["变焦镜头", "探针镜头", "微距镜头"]);
});

test("mount filters preserve LPL and exclude unconfirmed mounts on modified lenses", () => {
  const modified = publishedEquipment.filter(x => x.brand === "Ying Ding");
  assert.ok(modified.length);
  for (const item of modified) {
    const result = equipmentFacets(item);
    assert.ok(result.配置.includes("改装"));
    assert.deepEqual(result.卡口, item.lensMount === "unknown" ? [] : [item.lensMount]);
  }
});

test("filter size, density and lighting dimensions remain distinct", () => {
  const filter = facets("eq-通用-4-5-65-filter-black-pro-mist-1-8-滤镜");
  assert.deepEqual(filter.尺寸, ["4×5.65"]);
  assert.deepEqual(filter.等级, ["1/8"]);
  assert.deepEqual(facets("apm-4565-filter-black-pro-mist-quarter").等级, ["1/4"]);
  assert.deepEqual(facets("eq-通用-4-5-65-filter-black-pro-mist-1-滤镜").等级, ["1"]);
  assert.deepEqual(facets("apm-kino-flo-4ft-2bank").尺寸, ["4尺2排"]);
  assert.deepEqual(facets("eq-kino-flo-kino-flo-2-4-bank-2-灯光器材").尺寸, ["2尺4排"]);
  const irnd = publishedEquipment.find(x => x.name.includes("Filter IRND 3 灰片"));
  assert.deepEqual(equipmentFacets(irnd).等级, []);
  const lighting = publishedEquipment.filter(x => x.category === "灯光器材" && x.name.includes("8’x 8’"));
  assert.ok(lighting.length > 10);
  for (const item of lighting) assert.deepEqual(equipmentFacets(item).尺寸, ["8×8"]);
});

test("specific uses take precedence over generic and misleading historical subcategories", () => {
  assert.equal(facets("eq-通用-monitor-stand-监看").用途[0], "支架与推车");
  assert.equal(facets("accessory-wcu4").用途[0], "跟焦器");
  assert.equal(facets("v5-dji-mavic-4-pro").用途[0], "航拍");
  assert.deepEqual(equipmentFacets({ name: "未登记", category: "镜头", subcategory: "其他", id: "custom" }).用途, []);
});
