import { useLayoutEffect, type RefObject } from "react";

// Keep popovers attached to their control, clear of the sticky header, keyboard and bottom navigation.
export function usePanelPosition(ref: RefObject<HTMLElement | null>, open: boolean, align: "left" | "right") {
  useLayoutEffect(() => {
    const panel = ref.current;
    const anchor = panel?.parentElement;
    if (!open || !panel || !anchor) return;
    const viewport = window.visualViewport;
    const toolbar = document.querySelector(".workspace-top");
    const nav = document.querySelector(".sidebar");
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const left = viewport?.offsetLeft ?? 0;
      let top = viewport?.offsetTop ?? 0;
      let bottom = top + (viewport?.height ?? innerHeight);
      if (toolbar && !toolbar.contains(anchor) && getComputedStyle(toolbar).position === "sticky") {
        top = Math.max(top, toolbar.getBoundingClientRect().bottom);
      }
      if (nav && getComputedStyle(nav).position === "fixed") bottom = Math.min(bottom, nav.getBoundingClientRect().top);
      const below = bottom - rect.bottom - 12;
      const above = rect.top - top - 12;
      const up = below < Math.min(200, panel.scrollHeight + 2) && above > below;
      const x = align === "right" ? rect.right - panel.offsetWidth : rect.left;
      const limit = left + (viewport?.width ?? document.documentElement.clientWidth) - panel.offsetWidth - 10;
      panel.style.left = `${Math.max(left + 10, Math.min(x, limit)) - rect.left}px`;
      panel.style.top = up ? "auto" : "calc(100% + 5px)";
      panel.style.bottom = up ? "calc(100% + 5px)" : "auto";
      panel.style.maxHeight = `${Math.max(0, Math.min(align === "left" ? 224 : 320, up ? above : below))}px`;
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(anchor);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
    };
  }, [ref, open, align]);
}
