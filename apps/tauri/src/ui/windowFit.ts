import { useEffect, useState } from "react";

const MIN = 80;
const MIN_OPEN = 430;
const MAX = 600;
const HEADROOM = 180;
const SETTLE_MS = 400;
const MAC = /Mac/i.test(navigator.userAgent);

function naturalHeight(panel: HTMLElement) {
  const height = panel.getBoundingClientRect().height;
  const list = panel.querySelector<HTMLElement>(".sp-list");
  if (!list) return Math.ceil(height);
  const max = parseFloat(getComputedStyle(list).maxHeight) || Infinity;
  return Math.ceil(height - list.clientHeight + Math.min(list.scrollHeight, max));
}

function anchoredToBottom() {
  if (MAC) return false;
  const top = window.screenY - (screen as Screen & { availTop?: number }).availTop!;
  const bottom = (screen as Screen & { availTop?: number }).availTop! + screen.availHeight - (window.screenY + window.outerHeight);
  if (Number.isFinite(top) && Number.isFinite(bottom) && Math.min(top, bottom) < 48) return bottom < top;
  return true;
}

export function useWindowFit(
  panelRef: React.RefObject<HTMLDivElement | null>,
  resize: ((height: number) => void) | null,
  deps: unknown[]
) {
  const [atBottom, setAtBottom] = useState(anchoredToBottom);

  useEffect(() => {
    const el = panelRef.current;
    if (!el || !resize) return;
    let windowH = 0;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const send = (h: number) => {
      windowH = h;
      resize(h);
    };
    const report = () => {
      setAtBottom(anchoredToBottom());
      const h = Math.max(MAC ? MIN : MIN_OPEN, Math.min(naturalHeight(el), MAX));
      const open = MAC || document.hasFocus();
      if (h > windowH) send(open ? Math.min(MAX, h + HEADROOM) : h);
      else if (!open && h !== windowH) send(h);
    };
    const fitWhileHidden = () => {
      clearTimeout(settle);
      settle = setTimeout(() => {
        if (MAC ? document.visibilityState !== "hidden" : document.hasFocus()) return;
        const h = Math.max(MAC ? MIN : MIN_OPEN, Math.min(naturalHeight(el), MAX));
        if (windowH !== h) send(h);
        setAtBottom(anchoredToBottom());
      }, MAC ? 0 : SETTLE_MS);
    };
    const resized = () => {
      windowH = Math.round(window.innerHeight);
      report();
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    const recheck = () => setAtBottom(anchoredToBottom());
    window.addEventListener("resize", resized);
    window.addEventListener("focus", recheck);
    window.addEventListener("blur", fitWhileHidden);
    document.addEventListener("visibilitychange", recheck);
    document.addEventListener("visibilitychange", fitWhileHidden);
    return () => {
      ro.disconnect();
      clearTimeout(settle);
      window.removeEventListener("resize", resized);
      window.removeEventListener("focus", recheck);
      window.removeEventListener("blur", fitWhileHidden);
      document.removeEventListener("visibilitychange", recheck);
      document.removeEventListener("visibilitychange", fitWhileHidden);
    };
  }, deps);

  return atBottom;
}
