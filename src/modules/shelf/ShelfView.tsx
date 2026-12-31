import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { startDrag } from "@crabnebula/tauri-plugin-drag";
import * as shelf from "../../ipc/shelf";
import type { ShelfItem } from "../../ipc/shelf";
import { formatSize } from "./format";
import { CloseIcon, PhoneIcon, TrayIcon } from "./icons";
import { PhoneShare } from "./PhoneShare";
import { useShelf } from "./store";
import { localeOf, useLang, useT } from "../../i18n";
import "./shelf.css";

const ignore = () => {};

/** Moving this far with the button down starts dragging the item out. */
const DRAG_THRESHOLD = 5;

function Tile({ item, onShare }: { item: ShelfItem; onShare(): void }) {
  const messages = useT();
  const t = messages.shelf;
  const locale = localeOf(useLang());
  const icon = useRef<Promise<string> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const [failed, setFailed] = useState(false);

  // Prepared on hover so the drag starts without waiting. Without a
  // thumbnail, the file itself stands in (works for images).
  const prepareIcon = () => {
    icon.current ??= shelf.dragIcon(item.id).catch(() => item.path);
  };

  return (
    <motion.div
      layout
      className="shelf-tile"
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.85 }}
      transition={{ type: "spring", stiffness: 420, damping: 32 }}
      title={item.path}
      onPointerEnter={prepareIcon}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        start.current = { x: e.clientX, y: e.clientY };
        dragged.current = false;
      }}
      onPointerMove={(e) => {
        const from = start.current;
        if (!from || dragged.current) return;
        if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_THRESHOLD) return;
        dragged.current = true;
        start.current = null;
        prepareIcon();
        // Copy, never move: dropping on a folder must not take the file away.
        icon
          .current!.then((iconPath) => startDrag({ item: [item.path], icon: iconPath, mode: "copy" }))
          .catch(ignore);
      }}
      onPointerUp={() => {
        if (start.current && !dragged.current) shelf.openItem(item.id).catch(ignore);
        start.current = null;
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        shelf.revealItem(item.id).catch(ignore);
      }}
    >
      <div className={`shelf-thumb shelf-thumb--${item.kind}`}>
        {!failed && <img src={item.thumbnail} alt="" draggable={false} onError={() => setFailed(true)} />}
        <button
          className="shelf-remove"
          aria-label={t.remove}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            shelf.removeItem(item.id).catch(ignore);
          }}
        >
          <CloseIcon size={10} />
        </button>
        {item.kind !== "folder" && (
          <button
            className="shelf-send"
            aria-label={t.send}
            title={t.send}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onShare();
            }}
          >
            <PhoneIcon size={11} />
          </button>
        )}
      </div>
      <span className="shelf-name">{item.name}</span>
      {item.size !== null && <span className="shelf-size">{formatSize(item.size, locale, messages.sizeUnits)}</span>}
    </motion.div>
  );
}

/** The Shelf tab: the files kept here, or where to drop them. */
export function ShelfView({ dragging }: { dragging: boolean }) {
  const t = useT().shelf;
  const items = useShelf();
  const row = useRef<HTMLDivElement>(null);
  // The items being sent to a phone; those removed meanwhile drop out.
  const [sending, setSending] = useState<number[] | null>(null);
  const sent = sending && items.filter((i) => sending.includes(i.id));

  if (items.length === 0) {
    return (
      <div className={`shelf-empty ${dragging ? "shelf-empty--target" : ""}`}>
        <TrayIcon size={22} />
        <span>{dragging ? t.dropHere : t.empty}</span>
        {!dragging && <RecycleBin />}
      </div>
    );
  }

  const files = items.filter((i) => i.kind !== "folder");

  if (sent && sent.length > 0 && !dragging) {
    return (
      <div className="shelf">
        <PhoneShare items={sent} onBack={() => setSending(null)} />
      </div>
    );
  }

  return (
    <div className={`shelf ${dragging ? "shelf--target" : ""}`}>
      <div className="shelf-head">
        <span className="shelf-count">
          {t.count(items.length)}
        </span>
        <span className="shelf-head-actions">
          {files.length > 0 && (
            <button
              className="shelf-clear"
              onClick={(e) => {
                e.stopPropagation();
                setSending(files.map((i) => i.id));
              }}
            >
              <PhoneIcon size={11} />
              {files.length > 1 ? t.sendAll : t.send}
            </button>
          )}
          <button
            className="shelf-clear"
            onClick={(e) => {
              e.stopPropagation();
              shelf.clearShelf().catch(ignore);
            }}
          >
            {t.clear}
          </button>
        </span>
      </div>
      {!dragging && <RecycleBin />}
      <div
        ref={row}
        className="shelf-row"
        // A mouse wheel scrolls the row sideways.
        onWheel={(e) => {
          if (row.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) row.current.scrollLeft += e.deltaY;
        }}
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <Tile key={item.id} item={item} onShare={() => setSending([item.id])} />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function RecycleBin() {
  const t = useT();
  const locale = localeOf(useLang());
  const [stats, setStats] = useState<[number, number]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (busy) return;
    let active = true;
    let timer: number;
    async function refresh() {
      try {
        const next = await invoke<[number, number]>("bin_status");
        if (active) setStats(old => old?.[0] === next[0] && old[1] === next[1] ? old : next);
      } catch {
        if (active) setStats(undefined);
      }
      if (active) timer = window.setTimeout(refresh, 5000);
    }
    void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, [busy]);

  async function run(command: "bin_open" | "bin_empty") {
    setBusy(true);
    setError(false);
    try { await invoke(command); }
    catch { setError(true); }
    finally { setBusy(false); }
  }

  return (
    <div className="shelf-head-actions" onClick={e => e.stopPropagation()}>
      <button className="shelf-clear" disabled={busy} onClick={() => void run("bin_open")} title={t.bin.open}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <path d="M3 6h18M9 6V3h6v3M5 6l2 15h10l2-15"/>
          {!!stats?.[0] && <path d="M8 11h8l-1 8H9Z" fill="currentColor"/>}
        </svg>
        {error ? t.bin.error : t.bin.open}
        {stats ? " · " + stats[0] + " · " + formatSize(stats[1], locale, t.sizeUnits) : " —"}
      </button>
      {!!stats?.[0] && <button className="shelf-clear" disabled={busy} onClick={() => void run("bin_empty")}>{t.bin.empty}</button>}
    </div>
  );
}
