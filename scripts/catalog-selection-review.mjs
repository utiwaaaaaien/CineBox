import fs from "node:fs";
import { catalogLabel } from "../app/catalog-label.ts";

// Reviewed IDs are explicit. Do not infer a merge from a matching display label.
export const review = JSON.parse(fs.readFileSync(new URL("../data/catalog/selection-review.json", import.meta.url), "utf8"));
const unique = values => [...new Set(values.filter(Boolean))];

export function applySelectionReview(result) {
  const rows = new Map(result.rows.map(row => [row.id, row]));
  const requireRow = id => {
    const row = rows.get(id);
    if (!row?.published) throw new Error("Missing reviewed selection: " + id);
    return row;
  };

  for (const row of review.additions) {
    if (rows.has(row.id) || result.redirects[row.id]) throw new Error("Repeated selection ID: " + row.id);
    rows.set(row.id, structuredClone(row));
  }
  for (const [id, patch] of Object.entries(review.patches)) {
    const row = requireRow(id);
    const oldName = row.name;
    Object.assign(row, patch.set);
    row.name = [row.brandZh, row.brandEn, row.series, row.model].filter(Boolean).join(" ");
    row.aliases = unique([...row.aliases, oldName, ...(patch.aliases ?? [])]).filter(alias => alias !== row.name);
    if (patch.downgrade) {
      row.verified = false;
      row.namingStatus = "pending";
      row.identityBasis = "specific-inventory";
      row.releaseReason = "以可追溯库存记录供选，具体版本需核对";
    }
    if (patch.note) row.reviewNotes = unique([...(row.reviewNotes ?? []), patch.note]);
  }

  for (const { code, merges = [], reason } of review.decisions) {
    for (const [keep, ...sources] of merges) {
      const target = requireRow(keep);
      for (const id of sources) {
        const source = requireRow(id);
        if (keep === id || source.unit !== target.unit ||
            (source.lensMount && target.lensMount && source.lensMount !== target.lensMount)) {
          throw new Error("Conflicting reviewed identities: " + code + " " + id);
        }
        target.aliases = unique([...target.aliases, source.name, source.englishName, ...source.aliases])
          .filter(alias => alias !== target.name);
        target.references = [...new Map([...target.references, ...source.references].map(ref => [ref.scope + "|" + ref.url, ref])).values()];
        if (source.category !== target.category) target.alsoIn = unique([...(target.alsoIn ?? []), source.category]);
        for (const key of ["reviewNotes", "reviewCorrections", "finalReviewChanges"]) {
          if (source[key]?.length) target[key] = [...(target[key] ?? []), ...source[key]];
        }
        result.redirects[id] = keep;
        result.merged.push({ removedId: id, retainedId: keep, name: target.name, reason: code + " " + reason });
        rows.delete(id);
      }
    }
  }
  for (const [id, target] of Object.entries(result.redirects)) {
    let dest = target;
    const visited = new Set([id]);
    while (Object.hasOwn(result.redirects, dest)) {
      if (visited.has(dest)) throw new Error("Circular catalog redirect: " + id);
      visited.add(dest);
      dest = result.redirects[dest];
    }
    result.redirects[id] = dest;
  }
  for (const [id, patch] of Object.entries(review.patches)) {
    if (!patch.exclude?.length) continue;
    const row = requireRow(result.redirects[id] ?? id);
    row.aliases = row.aliases.filter(alias => !patch.exclude.includes(alias));
  }

  // A historical multi-grade line cannot identify which single was intended.
  // Only new selections expand to individual, independently countable records.
  for (const [id, choices] of Object.entries(review.split)) {
    const row = requireRow(id);
    const replacementIds = unique(choices.map(key => result.redirects[key] ?? key));
    if (!replacementIds.length || replacementIds.includes(id)) throw new Error("Invalid grade list: " + id);
    for (const next of replacementIds) requireRow(next);
    Object.assign(row, { published: false, replacementIds, catalogDecision: "select-individual-grade",
      identityBasis: "superseded-for-selection", releaseReason: "多档原单保留用于恢复，新选材按单档选择" });
  }
  for (const group of review.groups) {
    group.ids.forEach((id, order) => {
      const row = requireRow(id);
      if (row.choice) throw new Error("Repeated choice: " + id);
      row.choice = { title: group.title, order };
    });
  }
  for (const row of rows.values()) {
    row.model = catalogLabel(row.model ?? "");
    row.name = [row.brandZh, row.brandEn, row.series, row.model].filter(Boolean).join(" ");
    row.aliases = unique(row.aliases.map(catalogLabel)).filter(value => value !== row.name);
  }
  result.rows = [...rows.values()];
  return result;
}
