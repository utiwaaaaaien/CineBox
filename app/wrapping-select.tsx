import type { ComponentProps } from "react";

// Keep the native picker and keyboard behavior. The selected label can wrap
// in the same grid cell instead of disappearing beneath the dropdown arrow.
export function WrappingSelect({ displayValue, className = "", ...props }: ComponentProps<"select"> & { displayValue: string }) {
  return <span className={`wrapping-select ${className}`}>
    <select {...props} />
    <span aria-hidden="true">{displayValue}</span>
  </span>;
}
