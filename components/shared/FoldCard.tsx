import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Tarjeta con superficie del club (mismo marco que los grupos de Tarifas). */
export const foldCardClass =
  "overflow-hidden rounded-xl border border-[var(--club-border)] bg-[var(--club-surface)]";

/** Cabecera pulsable de un bloque plegable: hover y foco visibles. */
export const foldHeaderClass =
  "flex min-h-12 w-full cursor-pointer list-none items-center gap-2.5 px-3.5 py-2.5 text-left outline-none transition-colors hover:bg-[var(--club-surface-hover)] focus-visible:shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--club-brand)_45%,transparent)] [&::-webkit-details-marker]:hidden";

export function FoldHeaderContent({
  title,
  summary,
  open,
  aside,
}: {
  title: ReactNode;
  summary?: ReactNode;
  /** Con `<details>` se omite: el giro lo da `group-open`. */
  open?: boolean;
  aside?: ReactNode;
}) {
  return (
    <>
      <ChevronDown
        className={cn(
          "size-4 shrink-0 text-muted-foreground transition-transform",
          open === undefined ? "-rotate-90 group-open:rotate-0" : !open && "-rotate-90",
        )}
        aria-hidden
      />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-foreground">{title}</span>
        {summary ? <span className="block text-xs text-muted-foreground">{summary}</span> : null}
      </span>
      {aside}
    </>
  );
}

/** Bloque plegable con `<details>` nativo (sirve en componentes de servidor). */
export function FoldCard({
  title,
  summary,
  aside,
  defaultOpen = false,
  bare = false,
  children,
}: {
  title: ReactNode;
  summary?: ReactNode;
  aside?: ReactNode;
  defaultOpen?: boolean;
  /** Sin marco propio: para filas dentro de una tarjeta con `divide-y`. */
  bare?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={defaultOpen} className={cn("group", !bare && foldCardClass)}>
      <summary className={foldHeaderClass}>
        <FoldHeaderContent title={title} summary={summary} aside={aside} />
      </summary>
      <div className="border-t border-[var(--club-border)]">{children}</div>
    </details>
  );
}
