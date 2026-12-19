import { menuTranslationEvidence, officialMenuLabels } from "./catalog-brands.ts";
import { catalogLabel } from "./catalog-label.ts";
import type { CanonicalEquipmentRecord } from "./equipment-catalog.canonical";
import { equipmentFacets } from "./equipment-facets.ts";
import { equipmentCardData } from "./equipment-card-data.generated.ts";
import { sortEquipmentByFocalLength } from "./equipment-focal-length.ts";

export type SearchableEquipment = {
  id?: string;
  published?: boolean;
  name: string;
  brand: string;
  brandZh?: string;
  brandEn?: string;
  category?: string;
  subcategory?: string;
  series?: string;
  model?: string;
  englishName?: string;
  aliases?: readonly string[];
  choice?: { title: string };
  alsoIn?: readonly string[];
};

function normalizeSearch(value: string) {
  return value.normalize("NFKC").normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/(\d)\s*(?:mm\s*)?[-‐‑–—~〜至到]\s*(?=\d)/g, "$1-")
    .replace(/(\d)\s*(?:['’′"″]+|英?尺|英?寸|ft|in)?\s*[x×*✕]\s*(\d+(?:\.\d+)?)(?:['’′"″]+|英?尺|英?寸|ft|in)?/g, "$1×$2")
    .replace(/(\d)\s+mm\b/g, "$1mm")
    .replace(/(\d)\s*[/⁄]\s*(?=\d)/g, "$1/")
    .replace(/\b(lpl|pl|ef|rf|e|mft|dl)\s*(?:卡口|口)/g, "$1 ")
    .replace(/\b(fx|rs|mic|wcu|a7s|nd)[ -]+(?=\d+(?:\.\d+)?(?![\d.×/]))/g, "$1")
    .replace(/\s+/g, " ").trim();
}

// Keep decimal points, fractions and dimensions intact. Removing every separator
// would turn T1.3 into T13 or the end of "Diffusion/FX 6.6" into a camera model.
function compactSearch(value: string) {
  return value.replace(/[\s\u200b_\-‐‑–—\\·•，,（()）]+|(?<!\d)\/|\/(?!\d)/g, "");
}

function searchTerms(value: string): string[] {
  return value.match(/\d+(?:\.\d+)?[-×/]\d+(?:\.\d+)?(?:mm)?|\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+(?:\.\d+)?(?:mm)?/gu) ?? [];
}

function searchLabels(item: SearchableEquipment) {
  const extra = [];
  if (item.brand === "DJI" && /\bMavic\b/i.test(item.name)) extra.push("无人机", "航拍");
  if (item.brand === "Tiffen" && /black pro[- ]mist/i.test(item.name)) extra.push("BPM", "黑柔");
  if (item.brand === "ARRI" && item.category === "镜头") {
    if (/\bMaster Prime\b/i.test(item.name)) extra.push("MP");
    if (/\bSignature Prime\b/i.test(item.name)) extra.push("SP");
    if (/\bUltra Prime\b/i.test(item.name)) extra.push("UP");
  }
  return extra;
}

function isCatalogItem(item: SearchableEquipment): item is CanonicalEquipmentRecord {
  return item.published === true && !!item.id && !!equipmentCardData[item.id];
}

function buildSearchIndex(item: SearchableEquipment) {
  const card = isCatalogItem(item) ? equipmentCardData[item.id] : undefined;
  const facets = isCatalogItem(item) ? equipmentFacets(item) : {};
  const names = [card?.name || item.name, item.name].map(normalizeSearch);
  const labels = searchLabels(item);
  const brands = [item.brandZh, officialMenuLabels[item.brand]?.split("｜")[1],
    menuTranslationEvidence[item.brand]?.chinese, ...(facets.原镜品牌 ?? []).flatMap(value => value.split(" ")),
    ...labels].filter((s): s is string => !!s);
  const description = [item.category, item.category === "摄影机" && "机身", item.subcategory?.split(/[；，]/)[0],
    ...(item.alsoIn ?? []), ...(facets.用途 ?? []), ...(facets.配置 ?? []), facets.用途?.includes("脚架") && "三脚架"].filter(Boolean).join(" ");
  const fields = [...new Set([...names, item.englishName, item.brand, item.brandEn, ...brands,
    officialMenuLabels[item.brand], item.series, item.model, ...(item.aliases ?? []),
  ].filter((value): value is string => !!value).map(normalizeSearch))];
  const words = new Set(fields.flatMap(searchTerms));
  const nameWords = new Set(names.flatMap(searchTerms));
  for (const word of words) {
    const prefix = word.match(/^[a-z]{2}(?=\d)/)?.[0];
    if (prefix) words.add(prefix);
    if (word.endsWith("mm")) words.add(word.slice(0, -2));
  }
  // Match separated model numbers (WCU-4, RS 4), never a decimal dimension
  // or a number from a different field. Preserve the original tokens too.
  for (const field of fields) {
    for (const m of field.matchAll(/\b([a-z]+)[- ]+(\d+[a-z]*)(?![a-z\d]|\.\d|×)/g)) words.add(m[1] + m[2]);
  }
  const lensText = normalizeSearch(facets.焦距?.join(" ") || item.name);
  const zoom = item.category === "镜头" && lensText.match(/(?<![\d.])(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)mm\b/);
  const mounts = (facets.卡口 ?? []).map(normalizeSearch);
  for (const mount of mounts) words.add(mount);
  const compact = fields.map(compactSearch);
  return {
    names, brands, compact, words, nameWords, zoom, labels, mounts, sizes: facets.尺寸 ?? [],
    isSet: facets.配置?.some(v => v === "套组" || v === "多焦段记录"),
    focalWords: item.category === "镜头" ? new Set([...searchTerms(lensText), ...nameWords]) : undefined,
    group: item.choice && compactSearch(normalizeSearch(item.choice.title)),
    description: normalizeSearch(description), title: compactSearch(names[0]),
  };
}

const searchableFields = new WeakMap<SearchableEquipment, ReturnType<typeof buildSearchIndex>>();

function indexEquipment(item: SearchableEquipment) {
  let cached = searchableFields.get(item);
  if (!cached) {
    cached = buildSearchIndex(item);
    searchableFields.set(item, cached);
  }
  return cached;
}

export function createEquipmentRanker(query: string) {
  const normalized = normalizeSearch(catalogLabel(query) || query);
  const key = compactSearch(normalized);
  if (!key) return null;
  const terms = searchTerms(normalized.replace(/\b(mp|up|sp)(?=\d{2,})/g, "$1 "));
  const abbreviation = terms.find(t => /^(mp|up|sp)$/.test(t));
  const queryMount = query.normalize("NFKC").toLowerCase().match(/\b(lpl|pl|ef|rf|e|mft|dl)\s*(?:卡口|口)/)?.[1];
  // Short codes and numeric specifications must match an entire token.
  const bounded = terms.filter(t => /^\d+(?:\.\d+)?[-×/]\d|^(?:[a-z]{2}|lpl|cpl|bpm|e|mft|[a-z]+\d+[a-z]*)$/.test(t) && !/^[ivx]+$/.test(t));
  const loose = terms.filter(t => !bounded.includes(t));
  const isRange = terms.some(t => /^\d+(?:\.\d+)?-\d/.test(t));
  const tube = normalized.replace(/\s/g, "").match(/(\d+)尺(?:(\d+)排)?/);
  const focalTerm = terms.find(t => /^\d+(?:\.\d+)?(?:mm)?$/.test(t));
  const focal = focalTerm ? parseFloat(focalTerm) : null;

  return (item: SearchableEquipment) => {
    const index = indexEquipment(item);
    const { names, words, compact, nameWords, title } = index;
    if (names[1] === normalized) return 0;
    if (names[0] === normalized) return 1;
    if (compact.includes(key)) return 2;
    if (index.group === key) return 3;
    if (item.category === "滤镜" && /分裂|split/.test(normalized) && !/分裂|split/.test(names[0])) return Infinity;
    if (tube && item.category === "灯光器材" && !index.sizes.some(size =>
      tube[2] ? size === tube[0] : size.startsWith(tube[0]))) return Infinity;
    if (item.category === "镜头" && queryMount && isCatalogItem(item) && !index.mounts.includes(queryMount)) return Infinity;
    if (abbreviation && !index.labels.includes(abbreviation.toUpperCase()) && (item.category === "镜头" || terms.length === 1)) return Infinity;

    const lensQuery = focal !== null && item.category === "镜头" && (focalTerm?.endsWith("mm") || abbreviation || terms.length === 1);
    let penalty = lensQuery && index.isSet ? 8 : 0;
    if (lensQuery) {
      if (index.zoom) {
        if (focal < Number(index.zoom[1]) || focal > Number(index.zoom[2])) return Infinity;
        penalty = 10;
      } else if (!index.focalWords?.has(focal + "mm") && !index.focalWords?.has(String(focal))) return Infinity;
    }
    for (const term of bounded) {
      if (lensQuery && term === focalTerm) continue;
      if (!words.has(term) && !words.has(term.replace(/mm$/, ""))) return Infinity;
      if (/^\d+(?:\.\d+)?[/×]/.test(term) && item.category === "滤镜" && !nameWords.has(term)) {
        if (!/组|套/.test(names[0])) return Infinity;
        penalty += 8;
      }
    }
    for (const term of loose) {
      if (lensQuery && term === focalTerm) continue;
      if (/^\d+(?:\.\d+)?(?:mm)?$/.test(term)) {
        if (!words.has(term)) return Infinity;
      } else if (!compact.some(field => field.includes(term)) && !index.description.includes(term) &&
        !index.brands.some(brand => term.startsWith(brand) && (
          compact.some(field => field.includes(term.slice(brand.length))) || index.description.includes(term.slice(brand.length))
        ))) return Infinity;
    }
    if (!terms.length) return Infinity;

    if (isRange && item.category === "镜头") {
      if (/\b(?:ii|iii|iv)\b/.test(names[0])) return 3;
      return /\b(?:gm|usm|is|oss)\b/.test(names[0]) ? 4 : 5;
    }
    if (terms.includes("黑柔") && index.labels.includes("BPM")) return penalty + 3;
    if (compact.some(field => field.startsWith(key))) return penalty + 3;
    if (title.includes(key)) return penalty + 4;
    if (compact.some(field => field.includes(key))) return penalty + 5;
    return penalty + 6;
  };
}

export function createEquipmentMatcher(query: string) {
  const rank = createEquipmentRanker(query);
  return (item: SearchableEquipment) => !rank || Number.isFinite(rank(item));
}

export function rankEquipmentMatches<T extends SearchableEquipment & { id: string; category: string }>(
  items: readonly T[], rank: NonNullable<ReturnType<typeof createEquipmentRanker>>,
) {
  const buckets = new Map<number, T[]>();
  for (const item of items) {
    const score = rank(item);
    if (!Number.isFinite(score)) continue;
    const bucket = buckets.get(score);
    if (bucket) bucket.push(item);
    else buckets.set(score, [item]);
  }
  return [...buckets.entries()].sort(([a], [b]) => a - b).flatMap(([, bucket]) => sortEquipmentByFocalLength(bucket));
}
