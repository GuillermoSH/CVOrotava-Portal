"use client";

import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";

import type { TaskPlayerOption } from "@/components/tasks/TaskFields";
import { searchIncludes } from "@/lib/text/search";
import { cn } from "@/lib/utils";

const MAX_RESULTS = 6;

/**
 * Selector de jugador con buscador: se escribe para filtrar. La lista se pinta en línea (no flota)
 * para que no la corte el panel lateral donde se usa.
 */
export function PlayerCombobox({
  id,
  value,
  onChange,
  players,
  disabled,
  placeholder = "Buscar jugador (opcional)",
}: {
  placeholder?: string;
  id: string;
  /** id del jugador elegido, o "" si no hay. */
  value: string;
  onChange: (playerId: string) => void;
  players: TaskPlayerOption[];
  disabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const selected = players.find((p) => p.id === value) ?? null;
  const results = useMemo(() => {
    const text = query.trim();
    const matches = text ? players.filter((p) => searchIncludes(p.name, text)) : players;
    return matches.slice(0, MAX_RESULTS);
  }, [players, query]);

  function pick(player: TaskPlayerOption) {
    onChange(player.id);
    setQuery("");
    setOpen(false);
  }

  if (selected) {
    return (
      <div className="form-input flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-sm text-foreground">{selected.name}</span>
        <button
          type="button"
          aria-label="Quitar jugador"
          disabled={disabled}
          onClick={() => onChange("")}
          className="shrink-0 rounded-md p-1 text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    );
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter" && open && results[active]) {
      event.preventDefault();
      pick(results[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          id={id}
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          // `.form-input` va fuera de las capas de Tailwind y pisaría `pl-9`: el hueco del icono va en línea.
          className="form-input"
          style={{ paddingLeft: "2.5rem" }}
          placeholder={placeholder}
          autoComplete="off"
          data-1p-ignore="true"
          value={query}
          disabled={disabled}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
      </div>
      {open ? (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="overflow-hidden rounded-lg border border-[var(--club-border)] bg-[var(--club-surface)]"
        >
          {results.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">Sin resultados</li>
          ) : (
            results.map((player, index) => (
              <li key={player.id} role="option" aria-selected={index === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => pick(player)}
                  className={cn(
                    "w-full px-3 py-2 text-left text-sm text-foreground",
                    index === active && "bg-[var(--club-surface-hover)]",
                  )}
                >
                  {player.name}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
