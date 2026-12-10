"use client";

import { useRouter } from "next/navigation";
import { Fragment } from "react";

/**
 * Reinicia el contenido en cada visita nueva (enlace, `push` o `replace`). Con
 * `cacheComponents`, Next oculta las páginas en vez de desmontarlas: sin esto, un alta
 * reaparece con lo escrito la vez anterior. Atrás y adelante del navegador conservan el estado.
 */
export function FreshOnVisit({ children }: { children: React.ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
