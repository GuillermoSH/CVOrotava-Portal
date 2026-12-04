"use client";

import { TriangleAlert } from "lucide-react";

import { Tooltip } from "@/components/club/Tooltip";
import { getPlayerOnboardingStatus } from "@/lib/roster/onboarding";
import { playerPhotoRoute } from "@/lib/roster/player-photo";
import { isPlayerProfileIncomplete } from "@/lib/roster/profile-completeness";
import type { PlayerListItem } from "@/lib/types/db";
import { cn } from "@/lib/utils";

function initials(player: PlayerListItem): string {
  const first = player.first_name.trim().charAt(0);
  const last = player.last_name.trim().charAt(0);
  return `${first}${last}`.toUpperCase() || "?";
}

/**
 * Foto pequeña del listado (miniatura de 96 px servida por la ruta de foto, carga diferida).
 * Sin foto, o sin permiso para verla (la ruta exige escritura), se muestran las iniciales.
 */
export function PlayerPhotoThumb({
  player,
  canLoad,
}: {
  player: PlayerListItem;
  canLoad: boolean;
}) {
  const box =
    "inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full";
  if (!canLoad || !player.photo_path) {
    return (
      <span
        className={cn(
          box,
          "bg-[var(--club-surface-2)] text-[11px] font-semibold text-muted-foreground ring-1 ring-inset ring-[var(--club-border)]",
        )}
        aria-hidden
      >
        {initials(player)}
      </span>
    );
  }
  return (
    <span className={cn(box, "bg-[var(--club-surface-2)]")}>
      {/* eslint-disable-next-line @next/next/no-img-element -- auth route */}
      <img
        src={playerPhotoRoute(player.id, { thumb: true })}
        alt=""
        width={32}
        height={32}
        loading="lazy"
        decoding="async"
        className="size-full object-cover"
      />
    </span>
  );
}

/** Qué le falta al alta (trámites) y a la ficha web; vacío si está todo. */
export function playerPendingItems(player: PlayerListItem): string[] {
  const items = [...getPlayerOnboardingStatus(player).missingLabels];
  if (isPlayerProfileIncomplete(player)) items.push("Ficha incompleta");
  return items;
}

/** Aviso junto al nombre cuando el alta no está completa (sustituye a la columna «Alta»). */
export function AltaPendienteMark({ player }: { player: PlayerListItem }) {
  const pending = playerPendingItems(player);
  if (pending.length === 0) return null;
  const label = `Alta pendiente · falta: ${pending.join(", ")}`;
  return (
    <Tooltip label={label}>
      <span
        tabIndex={0}
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--club-warning-muted)] text-[var(--club-warning-strong)] ring-1 ring-inset ring-[color-mix(in_srgb,var(--club-warning)_45%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <TriangleAlert className="size-3" strokeWidth={2.5} aria-hidden />
        <span className="sr-only">{label}</span>
      </span>
    </Tooltip>
  );
}

/** Cuotas especiales de la temporada: exento de pagos, tarifa sénior o ampliada (30 €). */
export function specialFeeLabels(player: PlayerListItem, exempt: boolean): string[] {
  const labels: string[] = [];
  if (exempt) labels.push("Exento");
  if (player.pays_as_senior) labels.push("Sénior");
  if (player.pays_extended_monthly) labels.push("Ampliada 30 €");
  return labels;
}

export function SpecialFeeTags({ player, exempt }: { player: PlayerListItem; exempt: boolean }) {
  const labels = specialFeeLabels(player, exempt);
  if (labels.length === 0) return <span className="text-sm text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {labels.map((label) => (
        <span
          key={label}
          className="inline-flex min-h-6 items-center rounded-full bg-[var(--club-brand-soft)] px-2 text-[11px] font-semibold leading-none text-brand"
        >
          {label}
        </span>
      ))}
    </div>
  );
}
