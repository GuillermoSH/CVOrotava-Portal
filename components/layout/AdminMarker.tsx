"use client";

import { useEffect, useSyncExternalStore } from "react";

let admin = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Si quien navega es admin. Solo decide qué se muestra: cada página comprueba el permiso. */
export function useIsAdmin(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => admin,
    () => false,
  );
}

/** Lo pinta el layout (servidor) tras leer el rol. */
export function AdminMarker({ isAdmin }: { isAdmin: boolean }) {
  useEffect(() => {
    admin = isAdmin;
    listeners.forEach((listener) => listener());
  }, [isAdmin]);
  return null;
}
