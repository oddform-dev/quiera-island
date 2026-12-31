import { invoke } from "@tauri-apps/api/core";
import { refreshControls } from "./store";

export function wheelDelta(event: Pick<WheelEvent, "deltaX" | "deltaY" | "ctrlKey" | "shiftKey" | "altKey" | "deltaMode">) {
  const { deltaX, deltaY, ctrlKey, shiftKey, altKey, deltaMode } = event;
  if (ctrlKey || shiftKey || altKey || Math.abs(deltaX) >= Math.abs(deltaY)) return 0;
  return -Math.sign(deltaY) * Math.min(10, 2 * Math.max(1, Math.round(Math.abs(deltaY) / (deltaMode ? 3 : 100))));
}

let pending = 0;
let changing = false;
let refresh: number | undefined;

async function adjust(delta: number) {
  pending = Math.max(-100, Math.min(100, pending + delta));
  if (changing) return;
  changing = true;
  try {
    while (pending) {
      const amount = pending;
      pending = 0;
      await invoke("controls_adjust_volume", { delta: amount });
    }
  } catch {
    pending = 0;
  } finally {
    changing = false;
    window.clearTimeout(refresh);
    refresh = window.setTimeout(() => {
      if (document.querySelector(".ctl-current")) refreshControls();
    }, 120);
  }
}

export function islandWheel(e: React.WheelEvent<HTMLElement>) {
  const delta = wheelDelta(e);
  if (!delta || !(e.target instanceof Element)) return;
  if (e.target.closest(".shelf-row, .ctl-list, [role=slider], input, textarea")) return;
  for (let node: Element | null = e.target; node && node !== e.currentTarget; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY)) return;
  }
  void adjust(delta);
}
