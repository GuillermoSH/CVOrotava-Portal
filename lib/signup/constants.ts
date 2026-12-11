/** Estados y límites de las solicitudes. Sin dependencias: lo usan servidor y cliente. */

export const SIGNUP_STATUSES = ["new", "contacted", "trial", "joined", "discarded"] as const;

export type SignupStatus = (typeof SIGNUP_STATUSES)[number];

export const SIGNUP_STATUS_LABELS: Record<SignupStatus, string> = {
  new: "Nueva",
  contacted: "Contactada",
  trial: "A prueba",
  joined: "Apuntado",
  discarded: "Descartada",
};

export const SIGNUP_STATUS_BADGES = {
  new: "default",
  contacted: "info",
  trial: "warning",
  joined: "success",
  discarded: "secondary",
} as const;

export const SIGNUP_NOTE_MAX_LENGTH = 2000;

export function isSignupStatus(value: unknown): value is SignupStatus {
  return (SIGNUP_STATUSES as readonly unknown[]).includes(value);
}
