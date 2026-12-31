import { invoke } from "@tauri-apps/api/core";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { localeOf, useLang, useT } from "../i18n";
import { formatSize } from "./shelf/format";

function useBinState(activePanel: boolean) {
  const [stats, setStats] = useState<[number, number] | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (busy || !activePanel) return;
    let active = true;
    let timer: number;
    async function refresh() {
      try {
        const next = await invoke<[number, number]>("bin_status");
        if (active) setStats(old => old?.[0] === next[0] && old[1] === next[1] ? old : next);
      } catch {
        if (active) setStats(null);
      }
      if (active) timer = window.setTimeout(refresh, 5000);
    }
    void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, [busy, activePanel]);

  async function run(command: "bin_open" | "bin_empty") {
    setBusy(true);
    setError(false);
    try { await invoke(command); }
    catch { setError(true); }
    finally { setBusy(false); }
  }


  return { stats, busy, error, run };
}

const BinContext = createContext<ReturnType<typeof useBinState> | null>(null);

export function useBinActions() {
  const { stats, busy, run } = useContext(BinContext)!;
  return {
    open: () => { if (!busy) void run("bin_open"); },
    empty: () => { if (!busy && stats?.[0]) void run("bin_empty"); },
  };
}

export function BinProvider({ active, children }: { active: boolean; children: ReactNode }) {
  const value = useBinState(active);
  return <BinContext.Provider value={value}>{children}</BinContext.Provider>;
}

export function useBinSummary() {
  const stats = useContext(BinContext)?.stats;
  const t = useT();
  const locale = localeOf(useLang());
  if (stats === null) return t.bin.error;
  if (!stats) return "…";
  if (!stats[0]) return t.bin.vacant;
  return t.shelf.count(stats[0]) + " · " + formatSize(stats[1], locale, t.sizeUnits);
}

export function BinIcon({ size = 17 }: { size?: number }) {
  const stats = useContext(BinContext)?.stats;
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M9 6V3h6v3M5 6l2 15h10l2-15"/>
      {!!stats?.[0] && <path d="M8 11h8l-1 8H9Z" fill="currentColor"/>}
    </svg>
  );
}

export function BinView() {
  const t = useT().bin;
  const summary = useBinSummary();
  const { stats, busy, error, run } = useContext(BinContext)!;
  return (
    <div className="bin-view" onClick={e => e.stopPropagation()}>
      <BinIcon size={28} />
      <span role="status">{error ? t.error : summary}</span>
      <div className="phone-actions">
        <button className="phone-btn phone-btn--main" disabled={busy} onClick={() => void run("bin_open")}>{t.open}</button>
        <button className="phone-btn" disabled={busy || !stats?.[0]} onClick={() => void run("bin_empty")}>{t.empty}</button>
      </div>
    </div>
  );
}
