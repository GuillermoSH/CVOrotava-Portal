/**
 * Búsqueda de jugadores por teléfono y DNI sin depender del formato escrito:
 * «600 11 22 33», «+34 600112233» o «12345678-a» se comparan solo por dígitos / letras.
 * Coincide por el principio (no «contiene»): «671» no debe sacar un DNI con 671 en medio.
 */
import { normalizeSearchText } from "@/lib/text/search";

/** La búsqueda lleva dígitos: es un teléfono o un documento, no un nombre. */
export function looksLikeIdSearch(query: string): boolean {
  return /\d/.test(query);
}

/** Solo dígitos: «+34 600-11-22» → «346001122». */
export function phoneDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

/** Letras y dígitos en minúsculas sin tildes: «12.345.678-A» → «12345678a». */
export function compactDocument(value: string | null | undefined): string {
  return normalizeSearchText(value ?? "").replace(/[^a-z0-9]/g, "");
}

export type IdSearchKeys = {
  /** Dígitos a buscar en teléfonos; null si la búsqueda no parece un teléfono. */
  phone: string | null;
  /** Documento compactado a buscar en DNI/NIE; null si no lleva dígitos. */
  document: string | null;
};

export function idSearchKeys(query: string): IdSearchKeys {
  const digits = phoneDigits(query);
  const document = compactDocument(query);
  // Desde el primer dígito: como coincide por el principio, no sale ruido de números intermedios.
  return {
    phone: digits.length > 0 ? digits : null,
    document: /\d/.test(document) ? document : null,
  };
}

/** Formas del teléfono con las que se compara: tal cual y sin prefijo de España (+34 / 0034). */
function phoneCandidates(phone: string | null | undefined): string[] {
  const digits = phoneDigits(phone);
  const national = digits.replace(/^(0034|34)(?=\d{9}$)/, "");
  return national === digits ? [digits] : [digits, national];
}

/** Formas del documento: tal cual y, en un NIE, sin la letra inicial (X/Y/Z). */
function documentCandidates(dni: string | null | undefined): string[] {
  const compact = compactDocument(dni);
  return /^[xyz]\d/.test(compact) ? [compact, compact.slice(1)] : [compact];
}

export function matchesIdSearch(
  keys: IdSearchKeys,
  player: { dni?: string | null; phones?: (string | null | undefined)[] },
): boolean {
  const { document, phone } = keys;
  if (document && documentCandidates(player.dni).some((c) => c && c.startsWith(document))) {
    return true;
  }
  if (phone) {
    for (const value of player.phones ?? []) {
      if (phoneCandidates(value).some((c) => c && c.startsWith(phone))) return true;
    }
  }
  return false;
}
