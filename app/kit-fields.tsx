"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { EquipmentNameInput } from "./equipment-name-input";
import type { SuggestionEquipment } from "./equipment-suggestions";

export function KitNameField<T extends SuggestionEquipment>({ id, name, catalog, category, onRename, onSelect }: {
  id: string;
  name: string;
  catalog: readonly T[];
  category: string;
  onRename: (name: string) => void;
  onSelect?: (item: T) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function finish(save: boolean, restoreFocus = false) {
    if (save && draft !== null && draft.trim() !== name) onRename(draft.trim());
    setDraft(null);
    if (restoreFocus) requestAnimationFrame(() => trigger.current?.focus());
  }

  function handleKey(event: KeyboardEvent<HTMLSpanElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === "Enter" || event.key === "Escape") {
      event.preventDefault();
      finish(event.key === "Enter", true);
    }
  }

  if (draft === null && name) {
    return <button type="button" className="kit-name-edit" ref={trigger}
      aria-label={`编辑 ${name} 名称`} onClick={() => setDraft(name)}>
      <strong>{name}</strong>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m4 12-1 5 5-1L17 7l-4-4-9 9Zm7-7 4 4" />
      </svg>
    </button>;
  }

  const label = name ? `编辑 ${name} 名称` : "自定义器材名称";
  return <span className="kit-name-editor" onKeyDown={handleKey} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) finish(true);
  }}>
    {onSelect ? <EquipmentNameInput id={id} label={label} value={draft ?? name} category={category} catalog={catalog}
      autoFocus={draft !== null} onChange={setDraft} onSelect={(item) => { setDraft(null); onSelect(item); }} />
      : <input id={id} aria-label={label} autoFocus maxLength={240} value={draft ?? name}
        onChange={(event) => setDraft(event.currentTarget.value)} />}
  </span>;
}

export function KitQuantityInput({ label, value, onChange }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(value);
  const number = Number(shown);

  function commit(next: number) {
    const quantity = Math.min(999, Math.max(1, Math.round(next)));
    if (quantity !== value) onChange(quantity);
    setDraft(null);
  }

  return <div className="kit-quantity-control">
    <input aria-label={label} type="number" min={1} max={999} step={1} inputMode="numeric" value={shown}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={() => commit(shown === "" ? value : number)}
      onKeyDown={(event) => {
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault();
          commit(number + (event.key === "ArrowUp" ? 1 : -1));
        } else if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === "Escape") {
          setDraft(null);
        }
      }} />
    <div className="kit-quantity-buttons">
      {([["up", 1, "增加", number >= 999], ["down", -1, "减少", number <= 1]] as const)
        .map(([direction, delta, action, disabled]) => <button type="button" key={direction}
          className={`kit-quantity-${direction}`} aria-label={`${action}${label}`} disabled={disabled}
          onMouseDown={(event) => event.preventDefault()} onClick={() => commit(number + delta)} />)}
    </div>
  </div>;
}
