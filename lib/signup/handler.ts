import { createHmac, timingSafeEqual } from "node:crypto";

import { parseSignup, type SignupData } from "@/lib/signup/validation";

/** Lógica de la entrada pública de solicitudes. La base y el correo se inyectan. */

const BODY_MAX_LENGTH = 10_000;
const PER_IP_HOURLY = 5;
/** Tope total diario: frena una avalancha aunque cambie de IP. */
const DAILY_MAX = 100;
/** Correos de aviso al día: el margen que dejan libre los avisos de pago en Resend. */
const DAILY_NOTIFICATIONS = 20;

export type SignupDeps = {
  secret: string | null;
  now: () => Date;
  /** Solicitudes desde `since`; con `ipHash`, solo las de esa IP. */
  countSince: (since: Date, ipHash?: string) => Promise<number>;
  insert: (data: SignupData, ipHash: string) => Promise<string>;
  notify: (data: SignupData, id: string) => Promise<void>;
};

export type SignupRequest = { secret: string | null; clientIp: string; body: string };
export type SignupResponse = { status: number; body: Record<string, unknown> };

const reply = (status: number, body: Record<string, unknown>): SignupResponse => ({ status, body });

function secretMatches(expected: string, received: string | null): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(received ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function handleSignup(request: SignupRequest, deps: SignupDeps): Promise<SignupResponse> {
  if (!deps.secret) return reply(503, { error: "No configurado" });
  if (!secretMatches(deps.secret, request.secret)) return reply(401, { error: "No autorizado" });
  if (request.body.length > BODY_MAX_LENGTH) return reply(413, { error: "Petición demasiado grande" });

  let input: Record<string, unknown>;
  try {
    input = JSON.parse(request.body);
  } catch {
    return reply(400, { error: "Cuerpo no válido" });
  }

  // Campo trampa: al robot se le responde como si hubiera ido bien
  if (input?.website) return reply(201, { ok: true });

  const now = deps.now();
  const parsed = parseSignup(input, now);
  if (!parsed.ok) return reply(400, { error: "Datos no válidos", errors: parsed.errors });

  // La IP no se guarda: solo una huella que no se puede revertir sin el secreto
  const ipHash = createHmac("sha256", deps.secret).update(request.clientIp).digest("hex");
  const hourAgo = new Date(now.getTime() - 3_600_000);
  const dayAgo = new Date(now.getTime() - 86_400_000);
  const [fromIp, today] = await Promise.all([deps.countSince(hourAgo, ipHash), deps.countSince(dayAgo)]);
  if (fromIp >= PER_IP_HOURLY || today >= DAILY_MAX) {
    return reply(429, { error: "Demasiados envíos. Inténtalo más tarde." });
  }

  const id = await deps.insert(parsed.data, ipHash);

  if (today < DAILY_NOTIFICATIONS) {
    try {
      await deps.notify(parsed.data, id);
    } catch (e) {
      // La solicitud ya está guardada: un fallo del correo no se le devuelve al visitante
      console.error("aviso de solicitud no enviado:", e);
    }
  }
  return reply(201, { ok: true });
}
