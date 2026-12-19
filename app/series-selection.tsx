"use client";

import { useState } from "react";
import { canAddInBulk } from "./catalog-browse";
import type { CanonicalEquipmentRecord as Equipment } from "./equipment-catalog.canonical";

export function SeriesSelection({ items, onAdd }: { items: Equipment[]; onAdd: (items: Equipment[]) => void }) {
  const [selected, setSelected] = useState(() => new Set(items.map(item => item.id)));
  if (!items.length) return <span>当前结果已全部加入</span>;

  // A named kit or a combined filter listing is an alternative to its individual
  // components. Keep these available through their own row outside bulk add.
  const singles = items.filter(canAddInBulk);
  if (!singles.length) return <span>套组和多规格条目请逐项加入</span>;
  const checked = singles.filter(item => selected.has(item.id));
  return <details className="series-preview">
    <summary>批量选择 · {singles.length} 项</summary>
    <div className="series-options">
      <div>
        <button type="button" className="button ghost" onClick={() =>
          setSelected(new Set(checked.length === singles.length ? [] : singles.map(item => item.id)))}>
          {checked.length === singles.length ? "取消全选" : "全选"}
        </button>
        <button type="button" className="button primary" disabled={!checked.length} onClick={() => onAdd(checked)}>加入所选 {checked.length} 项</button>
      </div>
      {singles.length < items.length && <p>套组和多规格条目请在下方单独加入。</p>}
      <section aria-label="批量加入预览">
        {singles.map(item => <label key={item.id}>
          <input type="checkbox" checked={selected.has(item.id)} onChange={event => {
            const next = new Set(selected);
            if (event.target.checked) next.add(item.id);
            else next.delete(item.id);
            setSelected(next);
          }} />
          {item.name}
        </label>)}
      </section>
    </div>
  </details>;
}
