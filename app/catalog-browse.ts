import type { CanonicalEquipmentRecord as Equipment } from "./equipment-catalog.canonical";
import { equipmentCardData } from "./equipment-card-data.generated.ts";
import { equipmentFacets } from "./equipment-facets.ts";
import { createEquipmentRanker } from "./equipment-search.ts";

// Use the same readable name for selection, suggestions, kit and exports.
// Keep canonical and former names as aliases and leave archival rows untouched.
export function selectionCatalog(items: readonly Equipment[]) {
  const title = (item: Equipment) => equipmentCardData[item.id]?.name || item.name;
  const categories = new Map<string, Set<string>>();
  for (const item of items) {
    const key = title(item);
    if (!categories.has(key)) categories.set(key, new Set());
    categories.get(key)!.add(item.category);
  }
  const counts = new Map<string, number>();
  for (const item of items) counts.set(title(item), (counts.get(title(item)) ?? 0) + 1);
  return items.map(item => {
    const base = title(item);
    const suffix = categories.get(base)!.size > 1 ? item.category : "按" + item.unit;
    const name = counts.get(base)! > 1 ? base + "（" + suffix + "）" : base;
    return { ...item, name, aliases: [...new Set([...item.aliases, item.name, base])] };
  });
}

export function catalogSections(items: readonly Equipment[], searching = false) {
  const sections = new Map<string, { key: string; title: string; items: Equipment[] }>();
  for (const item of items) {
    const key = item.choice ? "group:" + item.choice.title : item.id;
    const section = sections.get(key) ?? { key, title: item.choice?.title ?? item.name, items: [] };
    section.items.push(item);
    sections.set(key, section);
  }
  if (!searching) for (const section of sections.values()) {
    if (section.items.length > 1) section.items.sort((a, b) => a.choice!.order - b.choice!.order);
  }
  return [...sections.values()];
}

export type FacetSelection = Record<string, string>;
const facetCache = new WeakMap<Equipment, Record<string, string[]>>();
function facets(item: Equipment) {
  const cached = facetCache.get(item);
  if (cached) return cached;
  const entry = equipmentFacets(item);
  facetCache.set(item, entry);
  return entry;
}

export function matchesFacets(item: Equipment, selection: FacetSelection, skip?: string) {
  return Object.entries(selection).every(([key, value]) =>
    !value || key === skip || facets(item)[key]?.includes(value));
}

const collator = new Intl.Collator("zh-CN", { numeric: true });
function compareValues(left: string, right: string) {
  const number = (value: string) => {
    const match = value.match(/^(\d+(?:\.\d+)?)(?:\/(\d+))?/);
    return match ? Number(match[1]) / Number(match[2] || 1) : Infinity;
  };
  return number(left) - number(right) || collator.compare(left, right);
}

// Each select reflects the other active filters, never its own value.
export function facetOptions(items: readonly Equipment[], selected: FacetSelection) {
  const keys = new Set(["用途", ...items.flatMap(item => Object.keys(facets(item))), ...Object.keys(selected)]);
  return [...keys].map(key => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (!matchesFacets(item, selected, key)) continue;
      for (const value of facets(item)[key] ?? []) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    if (selected[key] && !counts.has(selected[key])) counts.set(selected[key], 0);
    const options = [...counts].sort(([a, n], [b, m]) => (key === "用途" ? m - n : 0) || compareValues(a, b));
    return { key, options };
  }).filter(group => group.options.length > 0);
}

export function primaryUse(item?: Equipment) {
  return item && facets(item).用途?.[0];
}

// A kit and its individual components can appear in the same series.
export function canAddInBulk(item: Equipment) {
  if (item.category === "镜头") return facets(item).配置.includes("单颗");
  if (item.category === "滤镜") {
    if (item.individualSelectionOnly) return false;
    return !/^(套|组)$/.test(item.unit) && !/[,，、]|滤镜组|\d\/[.\d]+\//.test(item.name);
  }
  return true;
}

export function replacementOptions(items: readonly Equipment[], current: Equipment | undefined,
  target: Pick<Equipment, "category" | "brand" | "costTier">, taken: Set<string>,
  query: string, scope: "recommended" | "brand" | "all") {
  const rank = createEquipmentRanker(query.trim());
  const source = current ? facets(current) : {};
  const usage = primaryUse(current);
  const grades = current?.catalogDecision === "select-individual-grade" && !rank && scope === "recommended"
    ? new Set(current.replacementIds) : undefined;
  return items.flatMap(item => {
    if (grades && !grades.has(item.id)) return [];
    if ((item.category !== target.category && !item.alsoIn?.includes(target.category)) || taken.has(item.id) || item.published === false) return [];
    const relevance = rank?.(item) ?? 0;
    if (!Number.isFinite(relevance)) return [];
    const sameUse = !!usage && primaryUse(item) === usage;
    const sameBrand = target.brand === item.brand;
    if (scope === "brand" && !sameBrand) return [];
    if (!grades && !rank && scope === "recommended" && !sameUse && !(sameBrand && item.brand !== "通用")) return [];
    const shared = Object.keys(source).filter(key => key !== "用途" && source[key].some(value => facets(item)[key]?.includes(value)));
    const score = (sameUse ? 20 : 0) + shared.length * 5 + (sameBrand && item.brand !== "通用" ? 3 : 0)
      - Math.abs(item.costTier - target.costTier);
    const description = [primaryUse(item), ...shared.map(key => "同" + key)].filter(Boolean).join(" · ");
    return [{ item, relevance, score, description }];
  }).sort((a, b) => a.relevance - b.relevance || b.score - a.score || collator.compare(a.item.name, b.item.name));
}
