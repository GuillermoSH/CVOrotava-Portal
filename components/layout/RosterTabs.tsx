"use client";

import { SegmentedNav } from "@/components/club/SegmentedControl";
import { useIsAdmin } from "@/components/layout/AdminMarker";
import { appRoutes } from "@/lib/constants";

/** Selector de los listados de «Plantilla»: Jugadores | Entrenadores | Solicitudes | Usuarios (admin). */
export function RosterTabs({ pathname }: { pathname: string }) {
  const isAdmin = useIsAdmin();
  const tabs = [
    { href: appRoutes.players.list, label: "Jugadores" },
    { href: appRoutes.coaches.list, label: "Entrenadores" },
    { href: appRoutes.signups, label: "Solicitudes" },
    ...(isAdmin ? [{ href: appRoutes.accounts, label: "Usuarios" }] : []),
  ];
  if (!tabs.some((tab) => tab.href === pathname)) return null;

  return (
    <SegmentedNav
      aria-label="Plantilla"
      className="w-full sm:max-w-md"
      items={tabs.map((tab) => ({ ...tab, active: tab.href === pathname }))}
    />
  );
}
