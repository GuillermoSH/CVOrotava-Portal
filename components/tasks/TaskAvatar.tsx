"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

/** Jugador de una tarea: su nombre y si tiene foto de ficha (para pedir la miniatura solo entonces). */
export type TaskPlayerInfo = { name: string; hasPhoto: boolean };

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : "";
  return `${first}${last}`.toUpperCase();
}

const SIZES = {
  chip: "size-[18px] text-[9px]",
  sm: "size-6 text-[10px]",
  md: "size-9 text-xs",
} as const;

/**
 * Foto redonda con iniciales de respaldo, como la miniatura de la lista de jugadores. Sirve para el
 * jugador (miniatura de su ficha) y para quien lleva la tarea (foto de su cuenta de Google).
 */
export function TaskAvatar({
  name,
  src,
  size = "chip",
}: {
  name: string;
  src?: string | null;
  size?: keyof typeof SIZES;
}) {
  const [failed, setFailed] = useState(false);
  const box = cn("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full", SIZES[size]);

  if (!src || failed) {
    return (
      <span
        className={cn(
          box,
          "bg-[var(--club-surface-2)] font-semibold text-muted-foreground ring-1 ring-inset ring-[var(--club-border)]",
        )}
        aria-hidden
      >
        {initials(name)}
      </span>
    );
  }
  return (
    <span className={cn(box, "bg-[var(--club-surface-2)]")}>
      {/* eslint-disable-next-line @next/next/no-img-element -- ruta privada del portal o foto de cuenta externa */}
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="size-full object-cover"
        onError={() => setFailed(true)}
      />
    </span>
  );
}
