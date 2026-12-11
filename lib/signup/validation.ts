/**
 * Validación de las solicitudes de inscripción que llegan de la web pública.
 * Mismas reglas que el formulario de la landing (src/lib/validators.ts): el navegador se puede saltar.
 */

const MIN_AGE = 4;
const MAX_AGE = 80;
const MESSAGE_MAX = 1000;
const INTERESTS = ["Sin preferencia", "Senior", "Aficionados"] as const;

export type SignupData = {
  fullName: string;
  birthDate: string;
  contactEmail: string | null;
  contactPhone: string | null;
  interest: string | null;
  message: string | null;
};

export type SignupParseResult =
  | { ok: true; data: SignupData }
  | { ok: false; errors: Record<string, string> };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Años cumplidos; null si no es una fecha real (aaaa-mm-dd) y pasada. */
export function ageFrom(iso: string, now: Date): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const born = new Date(`${iso}T00:00:00Z`);
  // Una fecha como 31 de febrero se desborda al mes siguiente
  if (Number.isNaN(born.getTime()) || born.toISOString().slice(0, 10) !== iso || born > now) return null;
  const years = now.getUTCFullYear() - born.getUTCFullYear();
  const month = now.getUTCMonth() - born.getUTCMonth();
  return month < 0 || (month === 0 && now.getUTCDate() < born.getUTCDate()) ? years - 1 : years;
}

function parseContact(value: string): { email: string | null; phone: string | null } | null {
  if (value.includes("@")) {
    const valid = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.\p{L}{2,}$/u.test(value) && !value.includes("..");
    return valid && value.length <= 120 ? { email: value.toLowerCase(), phone: null } : null;
  }
  const phone = value.replace(/[\s\-().]/g, "");
  return /^(?:(?:\+34|0034)?[6-9]\d{8}|\+(?!34)\d{8,15})$/.test(phone) ? { email: null, phone } : null;
}

export function parseSignup(input: unknown, now: Date): SignupParseResult {
  const body = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const fullName = text(body.name).replace(/\s+/g, " ");
  if (
    fullName.length > 100 ||
    !/^[\p{L}\p{M}'’.\- ]+$/u.test(fullName) ||
    (fullName.match(/\p{L}{2,}/gu)?.length ?? 0) < 2
  ) {
    errors.name = "Indica nombre y apellidos, solo con letras.";
  }

  const birthDate = text(body.birthdate);
  const age = ageFrom(birthDate, now);
  if (age === null || age < MIN_AGE || age > MAX_AGE) {
    errors.birthdate = "Indica una fecha de nacimiento válida.";
  }

  const contact = parseContact(text(body.contact));
  if (!contact) errors.contact = "Indica un email o un teléfono válidos.";

  const message = text(body.message);
  if (message.length > MESSAGE_MAX) errors.message = `El mensaje admite ${MESSAGE_MAX} caracteres.`;

  if (body.consent !== true) errors.consent = "Debes aceptar el tratamiento de datos.";

  if (Object.keys(errors).length > 0 || !contact || age === null) return { ok: false, errors };

  const interest = text(body.interest);
  return {
    ok: true,
    data: {
      fullName,
      birthDate,
      contactEmail: contact.email,
      contactPhone: contact.phone,
      interest: age >= 18 && (INTERESTS as readonly string[]).includes(interest) ? interest : null,
      message: message || null,
    },
  };
}
