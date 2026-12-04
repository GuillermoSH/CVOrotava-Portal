"use client";

import { Copy } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/club/Button";
import { foldCardClass } from "@/components/shared/FoldCard";
import type { OwingPlayer } from "@/lib/payments/reminders/plan";
import { formatOwingForWhatsapp } from "@/lib/payments/reminders/whatsapp-list";
import { appToast } from "@/lib/toast";

/** Lista de pendientes de hoy para pegar en el grupo de entrenadores. */
export function WhatsappList({ owing, date }: { owing: OwingPlayer[]; date: string }) {
  const [onlyLate, setOnlyLate] = useState(false);
  const [showText, setShowText] = useState(false);

  const text = useMemo(() => formatOwingForWhatsapp({ owing, date, onlyLate }), [owing, date, onlyLate]);
  const count = useMemo(
    () => owing.filter((p) => (onlyLate ? p.items.some((i) => i.late) : p.items.length > 0)).length,
    [owing, onlyLate],
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      appToast.success("Lista copiada", "Pégala en el grupo de WhatsApp");
    } catch {
      setShowText(true);
      appToast.error("No se pudo copiar", "Selecciona el texto y cópialo a mano");
    }
  }

  return (
    <div className={`${foldCardClass} flex flex-col gap-3 px-3.5 py-3`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="button" className="min-h-10" disabled={!text} onClick={copy}>
          <Copy className="size-4" aria-hidden />
          Copiar lista
        </Button>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 rounded border-[var(--club-border)] accent-brand"
            checked={onlyLate}
            onChange={(e) => setOnlyLate(e.target.checked)}
          />
          Solo atrasados
        </label>
        <span className="text-sm text-muted-foreground">
          {text ? `${count} jugador${count === 1 ? "" : "es"}` : "Nadie con pagos pendientes"}
        </span>
        {text ? (
          <button
            type="button"
            className="cursor-pointer text-sm text-brand hover:underline"
            onClick={() => setShowText((v) => !v)}
            aria-expanded={showText}
          >
            {showText ? "Ocultar texto" : "Ver texto"}
          </button>
        ) : null}
      </div>
      {text && showText ? (
        <textarea
          readOnly
          value={text}
          rows={12}
          className="form-input min-h-48 w-full font-mono text-sm"
          aria-label="Lista de pagos pendientes para WhatsApp"
          onFocus={(e) => e.currentTarget.select()}
        />
      ) : null}
    </div>
  );
}
