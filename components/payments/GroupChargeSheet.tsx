"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { ClothingBottomSheet } from "@/components/clothing/ClothingBottomSheet";
import { Button } from "@/components/club/Button";
import { FormDate, FormInput } from "@/components/club/forms";
import { Input } from "@/components/club/Input";
import { createChargeAction, deleteChargeAction } from "@/lib/actions/payments/charges";
import { chargeIdOf, isChargeCode, sameChargeLabel } from "@/lib/payments/charges";
import type { PlayerFeeRow } from "@/lib/payments/player-fee-rows";
import { searchIncludes } from "@/lib/text/search";
import { appToast } from "@/lib/toast";

type ExistingCharge = {
  code: string;
  label: string;
  players: number;
  pending: number;
  hasPayments: boolean;
};

const formatEuros = (value: number) =>
  value.toLocaleString("es-ES", { style: "currency", currency: "EUR" });

const parseAmount = (raw: string) => Number(raw.replace(",", "."));

function listCharges(rows: readonly PlayerFeeRow[]): ExistingCharge[] {
  const byCode = new Map<string, ExistingCharge>();
  for (const row of rows) {
    for (const o of row.obligations) {
      if (!isChargeCode(o.code)) continue;
      const charge = byCode.get(o.code) ?? {
        code: o.code,
        label: o.label,
        players: 0,
        pending: 0,
        hasPayments: false,
      };
      charge.players += 1;
      charge.pending += o.remaining;
      charge.hasPayments ||= o.paid > 0;
      byCode.set(o.code, charge);
    }
  }
  return [...byCode.values()];
}

/** Apuntar un importe puntual a varios jugadores (p. ej. calcetines): queda pendiente a cada uno. */
export function GroupChargeSheet({
  rows,
  initialSelected,
  onClose,
}: {
  rows: readonly PlayerFeeRow[];
  initialSelected: ReadonlySet<string>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  /** id → importe propio; vacío = el común. */
  const [picked, setPicked] = useState<Map<string, string>>(
    () => new Map([...initialSelected].map((id) => [id, ""])),
  );

  const chargeable = useMemo(() => rows.filter((row) => !row.inactive && !row.exempt), [rows]);
  const charges = useMemo(() => listCharges(rows), [rows]);

  const groups = useMemo(() => {
    const byTeam = new Map<string, PlayerFeeRow[]>();
    for (const row of chargeable) {
      if (!searchIncludes(`${row.full_name} ${row.team_name ?? ""}`, query)) continue;
      const team = row.team_name ?? "Sin equipo";
      byTeam.set(team, [...(byTeam.get(team) ?? []), row]);
    }
    return [...byTeam.entries()].sort(([a], [b]) => a.localeCompare(b, "es"));
  }, [chargeable, query]);

  const existing = charges.find((charge) => sameChargeLabel(charge.label, label));

  const entries = chargeable.flatMap((row) => {
    const own = picked.get(row.id);
    return own === undefined
      ? []
      : [{ player_id: row.id, amount: parseAmount(own.trim() || amount) }];
  });
  const valid =
    label.trim() !== "" &&
    entries.length > 0 &&
    entries.every((entry) => Number.isFinite(entry.amount) && entry.amount > 0);
  const total = valid ? entries.reduce((sum, entry) => sum + entry.amount, 0) : 0;

  function setPlayers(ids: string[], on: boolean) {
    setPicked((prev) => {
      const next = new Map(prev);
      for (const id of ids) {
        if (!on) next.delete(id);
        else if (!next.has(id)) next.set(id, "");
      }
      return next;
    });
  }

  function submit() {
    startTransition(async () => {
      const result = await createChargeAction({
        label: label.trim(),
        due_date: dueDate || null,
        entries,
      });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success(`Cobro apuntado a ${entries.length}`);
      onClose();
      router.refresh();
    });
  }

  function remove(code: string) {
    startTransition(async () => {
      const result = await deleteChargeAction({ charge_id: chargeIdOf(code) });
      setDeleting(null);
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success("Cobro borrado");
      router.refresh();
    });
  }

  return (
    <ClothingBottomSheet
      open
      onClose={() => {
        if (!pending) onClose();
      }}
      title="Cobro a grupo"
      description="Queda pendiente a cada jugador hasta que anotes su pago."
      primaryAction={{
        label: valid ? `Apuntar ${formatEuros(total)} a ${entries.length}` : "Apuntar cobro",
        pending,
        disabled: !valid,
        onClick: submit,
      }}
      secondaryAction={{ label: "Cancelar", onClick: onClose, disabled: pending }}
    >
      <div className="flex flex-col gap-4">
        <FormInput
          label="Concepto"
          name="charge-label"
          id="charge-label"
          className="min-h-11"
          maxLength={80}
          placeholder="Ej. Calcetines"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        {existing ? (
          <p className="-mt-2 text-xs text-muted-foreground" role="status">
            Ya existe «{existing.label}»: se añadirán a ese cobro, con su fecha límite.
          </p>
        ) : null}
        <FormInput
          label="Importe por jugador (€)"
          name="charge-amount"
          id="charge-amount"
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          className="min-h-11"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <div className="flex flex-col gap-1">
          <FormDate
            label="Fecha límite (opcional)"
            name="charge-due"
            id="charge-due"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Se reclama desde el día 10 de ese mes. Sin fecha, desde ya.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar jugador o equipo"
            aria-label="Buscar jugador o equipo"
            className="min-h-11"
          />
          <div className="flex max-h-[40dvh] flex-col gap-3 overflow-y-auto">
            {groups.map(([team, members]) => (
              <fieldset key={team} className="flex flex-col">
                <label className="flex min-h-11 items-center gap-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <input
                    type="checkbox"
                    className="size-4 accent-brand"
                    checked={members.every((row) => picked.has(row.id))}
                    onChange={(e) =>
                      setPlayers(
                        members.map((row) => row.id),
                        e.target.checked,
                      )
                    }
                  />
                  {team}
                </label>
                {members.map((row) => (
                  <div key={row.id} className="flex min-h-11 items-center gap-2 pl-2">
                    <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-brand"
                        checked={picked.has(row.id)}
                        onChange={(e) => setPlayers([row.id], e.target.checked)}
                      />
                      <span className="truncate">{row.full_name}</span>
                    </label>
                    {picked.has(row.id) ? (
                      <div className="flex w-24 shrink-0 items-center gap-1.5">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          className="min-h-11 text-right tabular-nums"
                          aria-label={`Importe de ${row.full_name}`}
                          placeholder={amount}
                          value={picked.get(row.id)}
                          onChange={(e) =>
                            setPicked((prev) => new Map(prev).set(row.id, e.target.value))
                          }
                        />
                        <span className="text-sm text-muted-foreground" aria-hidden>
                          €
                        </span>
                      </div>
                    ) : null}
                  </div>
                ))}
              </fieldset>
            ))}
          </div>
        </div>

        {charges.length > 0 ? (
          <div className="flex flex-col gap-2 border-t border-[var(--club-border)] pt-3">
            <p className="text-sm font-medium text-foreground">Cobros a grupos de la temporada</p>
            <ul className="flex flex-col gap-1">
              {charges.map((charge) => (
                <li key={charge.code} className="flex min-h-11 items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1">
                    {charge.label}{" "}
                    <span className="text-muted-foreground">
                      · {charge.players} jugador{charge.players === 1 ? "" : "es"} ·{" "}
                      {charge.pending > 0 ? `faltan ${formatEuros(charge.pending)}` : "cobrado"}
                    </span>
                  </span>
                  {charge.hasPayments ? null : deleting === charge.code ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="min-h-11"
                      disabled={pending}
                      onClick={() => remove(charge.code)}
                    >
                      Confirmar borrado
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="min-h-11 text-muted-foreground"
                      onClick={() => setDeleting(charge.code)}
                    >
                      Borrar
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </ClothingBottomSheet>
  );
}
