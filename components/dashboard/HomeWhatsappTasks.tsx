"use client";

import { Check, Copy, Phone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";

import { buttonClassName } from "@/components/club/Button";
import { foldCardClass } from "@/components/shared/FoldCard";
import { WhatsAppGlyph } from "@/components/shared/WhatsAppGlyph";
import { setWhatsappContactedAction } from "@/lib/actions/payments/whatsapp-tasks";
import { appRoutes } from "@/lib/constants";
import type { WhatsappTask } from "@/lib/payments/load";
import { describeItems } from "@/lib/payments/reminders/whatsapp-list";
import { appToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

const RELATIONSHIP_LABEL: Record<string, string> = {
  madre: "Madre",
  padre: "Padre",
  tutor: "Tutor/a",
  jugador: "Jugador/a",
  otro: "Contacto",
};

export function HomeWhatsappTasks({
  tasks,
  eligible,
  available,
}: {
  tasks: WhatsappTask[];
  /** Deben 2+ pagos en total. */
  eligible: number;
  /** De ellos, los que no se han avisado en la última semana. */
  available: number;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const initialDone = new Set(tasks.filter((t) => t.done).map((t) => t.player.playerId));
  const [done, setDoneOptimistic] = useOptimistic(
    initialDone,
    (current: Set<string>, change: { playerId: string; done: boolean }) => {
      const next = new Set(current);
      if (change.done) next.add(change.playerId);
      else next.delete(change.playerId);
      return next;
    },
  );
  const pending = tasks.filter((t) => !done.has(t.player.playerId)).length;

  if (tasks.length === 0) return null;

  function toggleDone(playerId: string) {
    const next = !done.has(playerId);
    startTransition(async () => {
      setDoneOptimistic({ playerId, done: next });
      const result = await setWhatsappContactedAction({ playerId, done: next });
      if (!result.ok) {
        appToast.error("No se pudo guardar", result.error);
        return;
      }
      router.refresh();
    });
  }

  async function copy(message: string) {
    try {
      await navigator.clipboard.writeText(message);
      appToast.success("Mensaje copiado", "Pégalo en WhatsApp");
    } catch {
      appToast.error("No se pudo copiar el mensaje");
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="whatsapp-tasks-title">
      <div>
        <h2 id="whatsapp-tasks-title" className="text-base font-semibold text-foreground">
          Avisar hoy por WhatsApp
        </h2>
        <p className="text-sm text-muted-foreground">
          {pending === 0
            ? "Hecho por hoy. Mañana salen otros."
            : `Deben 2 pagos o más: ${eligible} en total, ${available} sin avisar en la última semana. El mensaje va ya redactado.`}
        </p>
      </div>

      <ul className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
        {tasks.map(({ player, contact, message, whatsappHref }) => {
          const isDone = done.has(player.playerId);
          return (
            <li
              key={player.playerId}
              className={cn("flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between", isDone && "opacity-55")}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <Link
                    href={appRoutes.players.detail(player.playerId)}
                    className={cn("font-semibold text-foreground hover:underline", isDone && "line-through")}
                  >
                    {player.playerName}
                  </Link>
                  <span className="text-xs text-muted-foreground">{player.teamName ?? "Sin equipo"}</span>
                </div>
                <p className="text-sm text-foreground">
                  {describeItems(player.items)} ·{" "}
                  <span className="font-semibold tabular-nums">{eur.format(player.total)}</span>
                </p>
                <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <Phone className="size-3" aria-hidden />
                  {contact?.phone ? (
                    <>
                      <span className="tabular-nums">{contact.phone}</span>
                      {contact.name ? (
                        <span>
                          · {contact.name}
                          {contact.relationship ? ` (${RELATIONSHIP_LABEL[contact.relationship] ?? contact.relationship})` : ""}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <span className="text-foreground">Sin teléfono: complétalo en la ficha</span>
                  )}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {whatsappHref ? (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClassName({ variant: "primary", size: "sm" })}
                  >
                    <WhatsAppGlyph className="size-4" />
                    Abrir WhatsApp
                  </a>
                ) : null}
                <button
                  type="button"
                  className={buttonClassName({ variant: "secondary", size: "sm" })}
                  onClick={() => copy(message)}
                  aria-label={`Copiar mensaje para ${player.playerName}`}
                >
                  <Copy className="size-4" aria-hidden />
                  Copiar
                </button>
                <button
                  type="button"
                  className={buttonClassName({ variant: isDone ? "secondary" : "ghost", size: "sm" })}
                  onClick={() => toggleDone(player.playerId)}
                  aria-pressed={isDone}
                >
                  <Check className="size-4" aria-hidden />
                  {isDone ? "Avisado" : "Marcar avisado"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
