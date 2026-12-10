"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ClothingBottomSheet } from "@/components/clothing/ClothingBottomSheet";
import { FormSelect } from "@/components/club/forms";
import { PlayerCombobox } from "@/components/tasks/PlayerCombobox";
import { createCoachFromPlayerAction } from "@/lib/actions/coaches";
import { COACH_LEVEL_LABELS, COACH_LEVELS } from "@/lib/coaches/constants";
import type { TaskPlayerOption } from "@/components/tasks/TaskFields";
import { appToast } from "@/lib/toast";

const STEPS = [
  { field: "photo_taken", label: "Foto hecha" },
  { field: "license_completed", label: "Alta en la Canaria" },
  { field: "spanish_license_completed", label: "Alta en la Española" },
] as const;

const EMPTY = {
  player_id: "",
  level: "",
  photo_taken: false,
  license_completed: false,
  spanish_license_completed: false,
};

/** Alta de un entrenador que ya es jugador. Montar solo mientras esté abierta. */
export function AddCoachFromPlayerSheet({
  players,
  onClose,
}: {
  /** Jugadores en activo que todavía no son entrenadores. */
  players: TaskPlayerOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState(EMPTY);

  function submit() {
    startTransition(async () => {
      const result = await createCoachFromPlayerAction(values);
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success(`${result.name} dado de alta como entrenador`);
      onClose();
      router.refresh();
    });
  }

  return (
    <ClothingBottomSheet
      open
      onClose={onClose}
      title="Entrenador desde jugador"
      description="Sus datos, foto y tallas salen de su ficha de jugador."
      primaryAction={{
        label: "Dar de alta",
        onClick: submit,
        disabled: !values.player_id,
        pending,
      }}
      secondaryAction={{ label: "Cancelar", onClick: onClose, disabled: pending }}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="coach-from-player" className="text-sm font-medium text-foreground">
            Jugador
          </label>
          <PlayerCombobox
            id="coach-from-player"
            value={values.player_id}
            onChange={(player_id) => setValues((prev) => ({ ...prev, player_id }))}
            players={players}
            disabled={pending}
            placeholder="Buscar por nombre"
          />
        </div>

        <FormSelect
          label="Nivel de entrenador"
          name="level"
          options={[
            { value: "", label: "Sin indicar" },
            ...COACH_LEVELS.map((level) => ({ value: level, label: COACH_LEVEL_LABELS[level] })),
          ]}
          value={values.level}
          onChange={(e) => setValues((prev) => ({ ...prev, level: e.target.value }))}
        />

        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium text-foreground">
            Pasos del alta ya hechos
          </legend>
          {STEPS.map(({ field, label }) => (
            <label key={field} className="flex min-h-11 cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                className="size-4 shrink-0 rounded border-[var(--club-border)] accent-brand"
                checked={values[field]}
                onChange={(e) => setValues((prev) => ({ ...prev, [field]: e.target.checked }))}
              />
              <span className="text-sm text-foreground">{label}</span>
            </label>
          ))}
        </fieldset>
      </div>
    </ClothingBottomSheet>
  );
}
