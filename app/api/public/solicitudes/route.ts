import { NextResponse } from "next/server";

import { getReminderConfig } from "@/lib/payments/reminders/config";
import { sendEmail } from "@/lib/payments/reminders/resend";
import { renderSignupEmail } from "@/lib/signup/email";
import { handleSignup, type SignupDeps } from "@/lib/signup/handler";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/**
 * Entrada de solicitudes de inscripción desde la web pública. No la llama el navegador: la landing
 * reenvía el formulario desde su servidor con `x-signup-secret` (SIGNUP_SHARED_SECRET, el mismo
 * valor en los dos proyectos) y la IP del visitante en `x-client-ip`. Sin secreto no responde.
 */

const TABLE = "signup_requests";

function dependencies(): SignupDeps {
  return {
    secret: process.env.SIGNUP_SHARED_SECRET?.trim() || null,
    now: () => new Date(),
    async countSince(since, ipHash) {
      let query = createServiceRoleClient()
        .from(TABLE)
        .select("id", { count: "exact", head: true })
        .gte("created_at", since.toISOString());
      if (ipHash) query = query.eq("ip_hash", ipHash);
      const { count, error } = await query;
      if (error) throw error;
      return count ?? 0;
    },
    async insert(data, ipHash) {
      const { data: row, error } = await createServiceRoleClient()
        .from(TABLE)
        .insert({
          full_name: data.fullName,
          birth_date: data.birthDate,
          contact_email: data.contactEmail,
          contact_phone: data.contactPhone,
          interest: data.interest,
          message: data.message,
          ip_hash: ipHash,
        })
        .select("id")
        .single();
      if (error) throw error;
      return row.id as string;
    },
    async notify(data, id) {
      const to = process.env.SIGNUP_NOTIFY_EMAIL?.trim();
      if (!to) return;
      const config = getReminderConfig();
      const result = await sendEmail({
        // Responder al aviso escribe directamente a quien rellenó el formulario
        config: { ...config, replyTo: data.contactEmail ?? config.replyTo },
        to: [to],
        email: renderSignupEmail(data, new Date()),
        idempotencyKey: `signup-${id}`,
      });
      if (!result.ok) throw new Error(result.error);
    },
  };
}

export async function POST(request: Request) {
  try {
    const result = await handleSignup(
      {
        secret: request.headers.get("x-signup-secret"),
        clientIp: request.headers.get("x-client-ip") ?? "desconocida",
        body: await request.text(),
      },
      dependencies(),
    );
    return NextResponse.json(result.body, { status: result.status });
  } catch (e) {
    console.error("solicitud de inscripción:", e);
    return NextResponse.json({ error: "No se ha podido guardar la solicitud" }, { status: 500 });
  }
}
