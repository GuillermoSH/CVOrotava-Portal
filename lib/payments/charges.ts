/** Cobros a grupos (`payment_charges`): lógica pura compartida por servidor y cliente. */

const CHARGE_PREFIX = "cobro_";

/** `payments.fee_code` que cierra un cobro a grupo. */
export function chargeCode(chargeId: string): string {
  return `${CHARGE_PREFIX}${chargeId.replaceAll("-", "")}`;
}

/** `cobro_<32 hex>` → uuid del cobro. */
export function chargeIdOf(code: string): string {
  return code.slice(-32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/** Dos cobros son «el mismo» si el concepto solo cambia en mayúsculas o espacios. */
export function sameChargeLabel(a: string, b: string): boolean {
  const key = (label: string) => label.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
  return key(a) === key(b);
}

export function isChargeCode(code: string | null | undefined): boolean {
  return code?.startsWith(CHARGE_PREFIX) ?? false;
}
