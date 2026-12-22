import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { go } from "./router";

export interface CommandItem {
  path: string;
  label: string;
  group: string;
}

export function CommandPalette({ items, open, onClose }: { items: CommandItem[]; open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter((i) => !needle || i.label.toLowerCase().includes(needle) || i.group.toLowerCase().includes(needle));
  }, [items, q]);

  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/40 p-4 backdrop-blur-md" onClick={onClose}>
      <div className="mx-auto mt-[12vh] w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-lift)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search size={16} strokeWidth={1.5} className="text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search screens"
            className="h-12 w-full bg-transparent text-sm text-ink outline-none"
          />
        </div>
        <ul className="max-h-80 overflow-y-auto p-2">
          {filtered.map((item) => (
            <li key={`${item.group}-${item.path}-${item.label}`}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm hover:bg-canvas"
                onClick={() => {
                  go(item.path);
                  onClose();
                }}
              >
                <span>{item.label}</span>
                <span className="text-xs text-muted">{item.group}</span>
              </button>
            </li>
          ))}
          {filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No matching screen.</li>}
        </ul>
      </div>
    </div>
  );
}
