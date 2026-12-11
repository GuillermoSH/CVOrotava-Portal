"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { ClothingBottomSheet } from "@/components/clothing/ClothingBottomSheet";
import { Badge } from "@/components/club/Badge";
import { Button } from "@/components/club/Button";
import { Label } from "@/components/club/Label";
import { SignupContactActions } from "@/components/signups/SignupContactActions";
import {
  addSignupNoteAction,
  claimSignupAction,
  setSignupFollowUpAction,
  setSignupStatusAction,
  type SignupActionResult,
} from "@/lib/actions/signups";
import { isoToEsDate } from "@/lib/roster/dates";
import {
  SIGNUP_NOTE_MAX_LENGTH,
  SIGNUP_STATUS_BADGES,
  SIGNUP_STATUS_LABELS,
  SIGNUP_STATUSES,
} from "@/lib/signup/constants";
import { formatMoment } from "@/lib/signup/format";
import type { Signup } from "@/lib/signup/repository";
import { ageFrom } from "@/lib/signup/validation";
import { appToast } from "@/lib/toast";

/**
 * Panel de una solicitud: sus datos, el seguimiento (estado, quién la lleva, próximo contacto) y
 * las notas con su historial. El padre lo monta con `key` = id para que el estado empiece limpio.
 */
export function SignupSheet({
  open,
  onClose,
  signup,
  now,
  currentUserId,
}: {
  open: boolean;
  onClose: () => void;
  signup: Signup;
  /** ISO del momento en que se cargó la página. */
  now: string;
  currentUserId: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState("");
  const [followUp, setFollowUp] = useState(signup.followUpOn ?? "");

  const mine = signup.assignedTo !== null && signup.assignedTo === currentUserId;

  function run(action: () => Promise<SignupActionResult>, onOk?: () => void) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        appToast.error("No se pudo guardar", result.error);
        return;
      }
      onOk?.();
      router.refresh();
    });
  }

  // Se guarda al salir del campo: mientras se teclea el año, la fecha es válida pero incompleta.
  function saveFollowUp() {
    if (followUp === (signup.followUpOn ?? "")) return;
    if (followUp && followUp < "2000") return;
    run(() => setSignupFollowUpAction({ id: signup.id, date: followUp }));
  }

  function addNote(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!note.trim()) return;
    run(
      () => addSignupNoteAction({ id: signup.id, body: note }),
      () => setNote(""),
    );
  }

  const data: [string, string | null][] = [
    ["Nacimiento", `${isoToEsDate(signup.birthDate)} (${ageFrom(signup.birthDate, new Date(now))} años)`],
    ["Teléfono", signup.contactPhone],
    ["Correo", signup.contactEmail],
    ["Interés", signup.interest],
    ["Recibida", formatMoment(signup.createdAt)],
  ];

  return (
    <ClothingBottomSheet
      open={open}
      onClose={onClose}
      title={signup.fullName}
      headerMeta={<Badge variant={SIGNUP_STATUS_BADGES[signup.status]}>{SIGNUP_STATUS_LABELS[signup.status]}</Badge>}
      headerActions={<SignupContactActions signup={signup} />}
    >
      <div className="flex flex-col gap-5">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {data.map(([label, value]) =>
            value ? (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0 break-words text-foreground">{value}</dd>
              </div>
            ) : null,
          )}
        </dl>

        {signup.message ? (
          <p className="whitespace-pre-wrap break-words rounded-lg bg-[var(--club-surface-2)] px-3 py-2 text-sm text-foreground">
            {signup.message}
          </p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="signup-status">Estado</Label>
            <select
              id="signup-status"
              className="form-input"
              value={signup.status}
              disabled={pending}
              onChange={(e) => run(() => setSignupStatusAction({ id: signup.id, status: e.target.value }))}
            >
              {SIGNUP_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {SIGNUP_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="signup-follow-up">Próximo contacto</Label>
            <input
              id="signup-follow-up"
              type="date"
              className="form-input"
              value={followUp}
              disabled={pending}
              onChange={(e) => setFollowUp(e.target.value)}
              onBlur={saveFollowUp}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">
            {signup.assignedToName ? `La lleva ${signup.assignedToName}` : "Sin asignar"}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={() => run(() => claimSignupAction({ id: signup.id, mine: !mine }))}
          >
            {mine ? "Soltar" : "Me encargo"}
          </Button>
        </div>

        <form onSubmit={addNote} className="flex flex-col gap-2">
          <Label htmlFor="signup-note">Nueva nota</Label>
          <textarea
            id="signup-note"
            className="form-input min-h-20"
            maxLength={SIGNUP_NOTE_MAX_LENGTH}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button type="submit" size="sm" className="self-start" disabled={pending || !note.trim()}>
            Añadir nota
          </Button>
        </form>

        {signup.events.length > 0 ? (
          <ul className="flex flex-col divide-y divide-[var(--club-border)]" aria-label="Historial">
            {signup.events.map((event) => (
              <li key={event.id} className="py-2">
                <p
                  className={
                    event.kind === "note"
                      ? "whitespace-pre-wrap break-words text-sm text-foreground"
                      : "text-sm text-muted-foreground"
                  }
                >
                  {event.body}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {event.authorName ?? "—"} · {formatMoment(event.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </ClothingBottomSheet>
  );
}
