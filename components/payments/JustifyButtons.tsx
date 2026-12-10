"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/club/Button";
import { Input } from "@/components/club/Input";
import {
  justifyOverpaymentAction,
  removeJustificationAction,
} from "@/lib/actions/payments/justifications";
import { appToast } from "@/lib/toast";

type Target = { playerId: string; code: string; month: number | null };

const payload = ({ playerId, code, month }: Target) => ({
  player_id: playerId,
  fee_code: code,
  billing_month: month ?? 0,
});

export function JustifyButton(target: Target) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("Cambio de cuota");

  function save() {
    startTransition(async () => {
      const result = await justifyOverpaymentAction({ ...payload(target), reason });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success("Justificado");
      router.refresh();
    });
  }

  if (!open) {
    return (
      <Button variant="secondary" size="sm" className="min-h-11 self-start" onClick={() => setOpen(true)}>
        Justificar
      </Button>
    );
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={200}
        aria-label="Motivo"
        placeholder="Motivo"
        className="min-h-11 min-w-0 flex-1 basis-56"
        autoFocus
      />
      <Button type="submit" size="sm" className="min-h-11" disabled={pending || !reason.trim()}>
        {pending ? "Guardando…" : "Guardar"}
      </Button>
      <Button variant="ghost" size="sm" className="min-h-11" disabled={pending} onClick={() => setOpen(false)}>
        Cancelar
      </Button>
    </form>
  );
}

export function RemoveJustificationButton(target: Target) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="ghost"
      size="sm"
      className="min-h-11 text-muted-foreground"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await removeJustificationAction(payload(target));
          if (!result.ok) {
            appToast.error(result.error);
            return;
          }
          appToast.success("Justificación quitada");
          router.refresh();
        })
      }
    >
      Quitar
    </Button>
  );
}
