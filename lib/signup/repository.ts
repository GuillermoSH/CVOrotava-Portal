import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isMissingTableError } from "@/lib/payments/repository/exemptions";
import { isSignupStatus, SIGNUP_STATUS_LABELS, type SignupStatus } from "@/lib/signup/constants";

/**
 * Seguimiento de las solicitudes (`signup_requests` y su historial). Tablas cerradas a
 * `authenticated`: solo service role. Sin la migración aplicada se leen como «sin solicitudes».
 */

const TABLE = "signup_requests";
const EVENTS = "signup_request_events";
const MISSING = "Falta aplicar la migración de solicitudes (20261211120000_signup_requests.sql)";
const LIMIT = 300;

export type SignupEvent = {
  id: string;
  kind: "note" | "status";
  body: string;
  authorName: string | null;
  createdAt: string;
};

export type Signup = {
  id: string;
  fullName: string;
  birthDate: string;
  contactEmail: string | null;
  contactPhone: string | null;
  interest: string | null;
  message: string | null;
  status: SignupStatus;
  assignedTo: string | null;
  assignedToName: string | null;
  followUpOn: string | null;
  createdAt: string;
  /** De la más reciente a la más antigua. */
  events: SignupEvent[];
};

export type SignupAuthor = { userId: string | null; name: string | null };

type EventRow = {
  id: string;
  kind: string;
  body: string;
  author_name: string | null;
  created_at: string;
};

type SignupRow = {
  id: string;
  full_name: string;
  birth_date: string;
  contact_email: string | null;
  contact_phone: string | null;
  interest: string | null;
  message: string | null;
  status: string;
  assigned_to: string | null;
  assigned_to_name: string | null;
  follow_up_on: string | null;
  created_at: string;
  signup_request_events: EventRow[] | null;
};

const COLUMNS = `id, full_name, birth_date, contact_email, contact_phone, interest, message, status, assigned_to, assigned_to_name, follow_up_on, created_at, ${EVENTS} (id, kind, body, author_name, created_at)`;

function mapSignup(row: SignupRow): Signup {
  return {
    id: row.id,
    fullName: row.full_name,
    birthDate: row.birth_date,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    interest: row.interest,
    message: row.message,
    status: isSignupStatus(row.status) ? row.status : "new",
    assignedTo: row.assigned_to,
    assignedToName: row.assigned_to_name,
    followUpOn: row.follow_up_on,
    createdAt: row.created_at,
    events: (row.signup_request_events ?? [])
      .map((event) => ({
        id: event.id,
        kind: event.kind === "status" ? ("status" as const) : ("note" as const),
        body: event.body,
        authorName: event.author_name,
        createdAt: event.created_at,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

function writeError(error: { code?: string; message?: string }): Error {
  return new Error(isMissingTableError(error) ? MISSING : `${TABLE}: ${error.message}`);
}

export async function listSignups(db: SupabaseClient): Promise<Signup[]> {
  const { data, error } = await db.from(TABLE).select(COLUMNS).order("created_at", { ascending: false }).limit(LIMIT);
  if (error) {
    if (isMissingTableError(error)) {
      console.warn(MISSING);
      return [];
    }
    throw new Error(`${TABLE}: ${error.message}`);
  }
  return (data as unknown as SignupRow[]).map(mapSignup);
}

async function patch(db: SupabaseClient, id: string, values: Record<string, unknown>): Promise<void> {
  const { error } = await db
    .from(TABLE)
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw writeError(error);
}

async function addEvent(
  db: SupabaseClient,
  requestId: string,
  kind: SignupEvent["kind"],
  body: string,
  author: SignupAuthor,
): Promise<void> {
  const { error } = await db
    .from(EVENTS)
    .insert({ request_id: requestId, kind, body, author_id: author.userId, author_name: author.name });
  if (error) throw writeError(error);
}

export const addSignupNote = (db: SupabaseClient, id: string, body: string, author: SignupAuthor) =>
  addEvent(db, id, "note", body, author);

/** Cambia el estado y lo apunta en el historial. Si ya estaba así, no hace nada. */
export async function setSignupStatus(
  db: SupabaseClient,
  id: string,
  status: SignupStatus,
  author: SignupAuthor,
): Promise<void> {
  const { data, error } = await db.from(TABLE).select("status").eq("id", id).maybeSingle();
  if (error) throw writeError(error);
  if (!data) throw new Error("La solicitud ya no existe");
  const previous = data.status as string;
  if (previous === status) return;
  await patch(db, id, { status });
  const from = isSignupStatus(previous) ? SIGNUP_STATUS_LABELS[previous] : previous;
  await addEvent(db, id, "status", `${from} → ${SIGNUP_STATUS_LABELS[status]}`, author);
}

export const setSignupFollowUp = (db: SupabaseClient, id: string, followUpOn: string | null) =>
  patch(db, id, { follow_up_on: followUpOn });

export const setSignupAssignee = (db: SupabaseClient, id: string, assignee: SignupAuthor | null) =>
  patch(db, id, { assigned_to: assignee?.userId ?? null, assigned_to_name: assignee?.name ?? null });
