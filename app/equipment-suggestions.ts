import { createEquipmentRanker, rankEquipmentMatches, type SearchableEquipment } from "./equipment-search.ts";

export type SuggestionEquipment = SearchableEquipment & {
  id: string;
  category: string;
  unit: string;
  published?: boolean;
};

/** Suggestions retain catalogue identity; selecting an item is the caller's decision. */
export function suggestEquipment<T extends SuggestionEquipment>(catalog: readonly T[], category: string, query: string): T[] {
  const rank = createEquipmentRanker(query);
  if (!rank) return [];
  const choices = catalog.filter((item) => item.category === category && item.published !== false);
  return rankEquipmentMatches(choices, rank).slice(0, 20);
}
