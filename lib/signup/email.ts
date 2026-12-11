import { ageFrom, type SignupData } from "@/lib/signup/validation";

/** Aviso al club de una solicitud nueva. Todo lo que escribe el visitante va escapado. */

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ESCAPES[c]);

export function renderSignupEmail(data: SignupData, now: Date) {
  const age = ageFrom(data.birthDate, now);
  const [year, month, day] = data.birthDate.split("-");
  const rows: [string, string][] = [
    ["Nombre", data.fullName],
    ["Fecha de nacimiento", `${day}/${month}/${year} (${age} años)`],
    ["Email", data.contactEmail ?? "—"],
    ["Teléfono", data.contactPhone ?? "—"],
    ["Interés", data.interest ?? "—"],
    ["Mensaje", data.message ?? "—"],
  ];

  return {
    subject: `Nueva solicitud: ${data.fullName} (${age} años)`,
    text: rows.map(([label, value]) => `${label}: ${value}`).join("\n"),
    html: `<h2>Nueva solicitud de inscripción</h2><table>${rows
      .map(
        ([label, value]) =>
          `<tr><th align="left" valign="top">${label}</th><td>${escapeHtml(value).replace(/\n/g, "<br>")}</td></tr>`,
      )
      .join("")}</table>`,
  };
}
