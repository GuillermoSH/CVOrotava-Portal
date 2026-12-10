"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { ClothingStickyActionBar } from "@/components/clothing/ClothingStickyActionBar";
import { Badge } from "@/components/club/Badge";

import { Button } from "@/components/club/Button";
import { ConfirmDialog } from "@/components/club/ConfirmDialog";
import { FormDate, FormInput, FormSelect } from "@/components/club/forms";
import { COACH_PHOTO_SOURCE, CoachPhotoSection } from "@/components/coaches/CoachPhotoSection";
import { PlayerCombobox } from "@/components/tasks/PlayerCombobox";
import type { TaskPlayerOption } from "@/components/tasks/TaskFields";
import { PlayerKitCard } from "@/components/roster/PlayerKitCard";
import { SectionHeading, ToggleRow } from "@/components/roster/ToggleRow";
import { uploadPhoto } from "@/components/shared/PhotoSection";
import {
  getPlayerImportAction,
  saveCoachAction,
  setCoachActiveAction,
} from "@/lib/actions/coaches";
import { fillEmptyCoachValues } from "@/lib/coaches/player-import";
import {
  COACH_LEVEL_LABELS,
  COACH_LEVELS,
  formatCoachLevel,
  type Coach,
} from "@/lib/coaches/constants";
import { coachFieldErrors, coachSchema, type CoachFormValues } from "@/lib/coaches/schema";
import { appRoutes } from "@/lib/constants";
import { provinceSelectOptions, streetTypeSelectOptions } from "@/lib/roster/address";
import { GARMENT_CATEGORIES } from "@/lib/roster/garment-sizes";
import { playerPhotoRoute } from "@/lib/roster/player-photo";
import { appToast } from "@/lib/toast";
import type { ClothingSize } from "@/lib/types/db";

/** Campos de texto; tallas y pasos del alta se manejan aparte. */
type Field = Exclude<
  keyof CoachFormValues,
  "garment_sizes" | "photo_taken" | "license_completed" | "spanish_license_completed"
>;

const ALTA_STEPS = [
  { field: "photo_taken", label: "Foto hecha", hint: "Para la ficha / licencia" },
  { field: "license_completed", label: "Alta en la Canaria", hint: "Federación Canaria de Voleibol" },
  { field: "spanish_license_completed", label: "Alta en la Española", hint: "Federación Española (RFEVB)" },
] as const;

const sectionClass =
  "flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0 md:gap-2.5";

function toFormValues(coach?: Coach): CoachFormValues {
  return {
    first_name: coach?.first_name ?? "",
    last_name: coach?.last_name ?? "",
    birth_date: coach?.birth_date ?? "",
    dni: coach?.dni ?? "",
    email: coach?.email ?? "",
    phone: coach?.phone ?? "",
    address_street_type: coach?.address_street_type ?? "",
    address_street: coach?.address_street ?? "",
    address_number: coach?.address_number ?? "",
    address_door: coach?.address_door ?? "",
    address_postal_code: coach?.address_postal_code ?? "",
    address_municipality: coach?.address_municipality ?? "",
    address_province: coach?.address_province ?? "",
    level: coach?.level ?? "",
    clothing_size: coach?.clothing_size ?? "",
    garment_sizes: coach?.garment_sizes ?? {},
    photo_taken: coach?.photo_taken ?? false,
    license_completed: coach?.license_completed ?? false,
    spanish_license_completed: coach?.spanish_license_completed ?? false,
    player_id: coach?.player_id ?? "",
  };
}

const levelOptions = [
  { value: "", label: "Sin indicar" },
  ...COACH_LEVELS.map((level) => ({ value: level, label: COACH_LEVEL_LABELS[level] })),
];

const inputClass = "min-h-11 md:min-h-10";

export function CoachForm({
  coach,
  players,
  linkedPlayer,
  navigation,
  notice,
  children,
}: {
  coach?: Coach;
  /** Jugadores de los que se pueden traer datos. */
  players: TaskPlayerOption[];
  /** Ficha de jugador de la misma persona: ya unidas, no hay nada que importar. */
  linkedPlayer?: { id: string } | null;
  /** Anterior / siguiente entrenador. */
  navigation?: React.ReactNode;
  /** Aviso de anotaciones, arriba de la ficha. */
  notice?: React.ReactNode;
  /** Secciones bajo la ficha: anotaciones y ropa. */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState(() => toFormValues(coach));
  const [saved, setSaved] = useState(() => JSON.stringify(toFormValues(coach)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmingBaja, setConfirmingBaja] = useState(false);
  const stagedPhoto = useRef<Blob | null>(null);
  const isDirty = JSON.stringify(values) !== saved;
  const name = `${values.first_name} ${values.last_name}`.trim();
  const stepsDone = ALTA_STEPS.filter(({ field }) => values[field]).length;
  const canSave = !pending && (!coach || isDirty);
  const saveLabel = pending ? "Guardando…" : coach ? "Guardar ficha" : "Dar de alta";

  // Un cambio de talla desde «Ropa» actualiza la ficha: se refleja sin marcarla como pendiente.
  const savedSize = coach?.clothing_size ?? "";
  useEffect(() => {
    setValues((prev) => ({ ...prev, clothing_size: savedSize }));
    setSaved((prev) => JSON.stringify({ ...JSON.parse(prev), clothing_size: savedSize }));
  }, [savedSize]);

  /** Cambio ya guardado en el servidor (la foto marca «Foto hecha»). */
  function markPhotoTaken() {
    setValues((prev) => ({ ...prev, photo_taken: true }));
    setSaved((prev) => JSON.stringify({ ...JSON.parse(prev), photo_taken: true }));
  }

  function set(field: Field, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: "" }));
  }

  /** Vincula la ficha de jugador y rellena con ella lo que esté vacío. */
  function importPlayer(playerId: string) {
    set("player_id", playerId);
    if (!playerId) return;
    startTransition(async () => {
      const result = await getPlayerImportAction(playerId);
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      setValues((prev) => fillEmptyCoachValues(prev, result.data));
      setErrors({});

      // Solo con la ficha ya creada (desde cero no se importa; para eso está «Desde jugador»).
      if (coach && result.hasPhoto && !coach.photo_path) {
        const response = await fetch(playerPhotoRoute(playerId, { inline: true }));
        if (!response.ok) {
          appToast.error("No se pudo traer la foto");
          return;
        }
        const photo = await uploadPhoto(COACH_PHOTO_SOURCE, coach.id, await response.blob());
        if (!photo.ok) {
          appToast.error(photo.error);
          return;
        }
        markPhotoTaken();
        router.refresh();
      }
      appToast.success("Datos traídos. Revísalos y guarda la ficha.");
    });
  }

  function inputProps(field: Field) {
    return {
      name: field,
      value: values[field],
      className: inputClass,
      error: errors[field] ? { type: "custom", message: errors[field] } : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(field, e.target.value),
    };
  }

  function selectProps(field: Field) {
    return {
      name: field,
      value: values[field],
      error: errors[field] ? { type: "custom", message: errors[field] } : undefined,
      onChange: (e: { target: { value: string } }) => set(field, e.target.value),
    };
  }

  function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canSave) return;
    const parsed = coachSchema.safeParse(values);
    if (!parsed.success) {
      const next = coachFieldErrors(parsed.error.issues);
      setErrors(next);
      appToast.error("Revisa los campos marcados");
      document.getElementById(Object.keys(next)[0] ?? "")?.focus();
      return;
    }
    setErrors({});
    startTransition(async () => {
      const result = await saveCoachAction(values, coach?.id);
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success(coach ? "Ficha guardada" : "Entrenador dado de alta");
      setSaved(JSON.stringify(values));
      if (coach) {
        router.refresh();
        return;
      }
      if (stagedPhoto.current) {
        const photo = await uploadPhoto(COACH_PHOTO_SOURCE, result.id, stagedPhoto.current);
        if (!photo.ok) {
          appToast.error(`Entrenador dado de alta, pero la foto no se subió: ${photo.error}`);
        }
      }
      router.replace(appRoutes.coaches.detail(result.id));
    });
  }

  function setActive(isActive: boolean) {
    if (!coach) return;
    startTransition(async () => {
      const result = await setCoachActiveAction(coach.id, isActive);
      setConfirmingBaja(false);
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success(isActive ? "Entrenador reactivado" : "Entrenador dado de baja");
      router.refresh();
    });
  }

  const statusButton = coach ? (
    coach.is_active ? (
      <Button variant="secondary" disabled={pending} onClick={() => setConfirmingBaja(true)}>
        Dar de baja
      </Button>
    ) : (
      <Button variant="secondary" disabled={pending} onClick={() => setActive(true)}>
        Reactivar
      </Button>
    )
  ) : null;

  return (
    <div className="clothing-page-with-sticky clothing-page-with-sticky--tall -mt-4 flex min-h-full flex-col lg:-mt-6">
      <div className="sticky top-[-1rem] z-20 lg:top-[-1.5rem] -mx-4 mb-6 flex h-14 items-center gap-2 border-b border-[var(--club-border)] bg-background px-4 md:-mx-6 md:gap-3 md:px-6">
        <Link
          href={appRoutes.coaches.list}
          aria-label="Volver al listado"
          title="Volver al listado"
          className="btn-secondary size-9 min-h-9 shrink-0 justify-center !px-0"
        >
          <ChevronLeft className="size-5" aria-hidden strokeWidth={2.25} />
        </Link>

        {coach ? (
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold leading-tight tracking-[-0.01em] text-foreground md:text-xl">
              {name || `${coach.first_name} ${coach.last_name}`}
            </h1>
            <p className="flex min-w-0 items-center gap-2 truncate text-xs text-muted-foreground">
              <span className="truncate">{formatCoachLevel(coach.level)}</span>
              {!coach.is_active ? (
                <Badge variant="warning" className="text-[11px]">
                  Baja
                </Badge>
              ) : null}
            </p>
          </div>
        ) : (
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-[-0.01em] text-foreground md:text-xl">
            Nuevo entrenador
          </h1>
        )}

        {navigation ? <div className="shrink-0">{navigation}</div> : null}

        <div className="hidden shrink-0 items-center gap-2 md:flex">
          {statusButton}
          <Button disabled={!canSave} onClick={() => handleSubmit()}>
            {saveLabel}
          </Button>
        </div>
      </div>

      <form
        noValidate
        autoComplete="off"
        data-1p-ignore="true"
        data-lpignore="true"
        data-bwignore="true"
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col gap-6 md:gap-5"
      >
        {notice}

        <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-10">
          <aside className="grid gap-8 md:grid-cols-[16rem_minmax(0,1fr)] md:items-start lg:sticky lg:top-20 lg:flex lg:flex-col">
            <CoachPhotoSection
              coachId={coach?.id}
              hasPhoto={Boolean(coach?.photo_path)}
              name={name}
              onPhotoConfirmed={markPhotoTaken}
                onStage={(blob) => {
                stagedPhoto.current = blob;
              }}
            />
            <section className={sectionClass}>
              <SectionHeading title="Nivel" />
              <FormSelect label="Nivel de entrenador" options={levelOptions} {...selectProps("level")} />
            </section>
          </aside>

          <div className="flex min-w-0 flex-col gap-8">
            {linkedPlayer ? (
              <Link
                href={appRoutes.players.detail(linkedPlayer.id)}
                className="w-fit rounded-full bg-[var(--club-brand-soft)] px-3 py-1.5 text-xs font-semibold text-brand"
              >
                También jugador
              </Link>
            ) : coach ? (
              <section className={sectionClass}>
                <SectionHeading title="Ficha de jugador" />
                <div className="flex max-w-md flex-col gap-1.5">
                  <label htmlFor="coach-player" className="text-sm font-medium text-foreground">
                    ¿También es jugador?
                  </label>
                  <PlayerCombobox
                    id="coach-player"
                    value={values.player_id}
                    onChange={importPlayer}
                    players={players}
                    disabled={pending}
                    placeholder="Buscar su ficha de jugador"
                  />
                  <p className="text-xs text-muted-foreground">
                    Rellena los campos vacíos con sus datos.
                  </p>
                </div>
              </section>
            ) : null}

            <section className={sectionClass}>
              <SectionHeading title="Identidad" />
              <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
                <FormInput label="Nombre" required {...inputProps("first_name")} />
                <FormInput label="Apellidos" required {...inputProps("last_name")} />
                <FormDate label="Fecha de nacimiento" {...inputProps("birth_date")} />
                <FormInput label="DNI / NIE / Pasaporte" {...inputProps("dni")} />
              </div>
            </section>

            <section className={sectionClass}>
              <SectionHeading title="Contacto" />
              <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
                <FormInput label="Teléfono" type="tel" inputMode="tel" {...inputProps("phone")} />
                <FormInput label="Correo" type="email" {...inputProps("email")} />
              </div>
            </section>

            <section className={sectionClass}>
              <SectionHeading title="Domicilio" />
              <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
                <FormSelect
                  label="Tipo de vía"
                  options={[{ value: "", label: "Sin indicar" }, ...streetTypeSelectOptions()]}
                  {...selectProps("address_street_type")}
                />
                <FormInput label="Vía" {...inputProps("address_street")} />
                <FormInput label="Número" {...inputProps("address_number")} />
                <FormInput label="Piso / puerta" {...inputProps("address_door")} />
                <FormInput
                  label="Código postal"
                  inputMode="numeric"
                  {...inputProps("address_postal_code")}
                />
                <FormInput label="Municipio" {...inputProps("address_municipality")} />
                <FormSelect
                  label="Provincia"
                  options={[
                    { value: "", label: "Sin indicar" },
                    ...provinceSelectOptions(values.address_province),
                  ]}
                  {...selectProps("address_province")}
                />
              </div>
            </section>

            <section className={sectionClass}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SectionHeading title="Alta federativa" />
                <Badge
                  variant={stepsDone === ALTA_STEPS.length ? "success" : "warning"}
                  className="text-[11px]"
                >
                  {stepsDone} de {ALTA_STEPS.length}
                </Badge>
              </div>
              <ol className="flex flex-col gap-2 md:gap-1.5">
                {ALTA_STEPS.map(({ field, label, hint }, index) => (
                  <li key={field}>
                    <ToggleRow
                      id={field}
                      step={index + 1}
                      compact
                      label={label}
                      hint={hint}
                      checked={values[field]}
                      onChange={(checked) => setValues((prev) => ({ ...prev, [field]: checked }))}
                    />
                  </li>
                ))}
              </ol>
            </section>

            <PlayerKitCard
              className={sectionClass}
              showJersey={false}
              jerseyNumber=""
              onJerseyNumberChange={() => {}}
              generalSize={values.clothing_size as ClothingSize | ""}
              onGeneralSizeChange={(size) => set("clothing_size", size)}
              garmentSizes={values.garment_sizes}
              onGarmentSizeChange={(category, size) =>
                setValues((prev) => {
                  const rest = { ...prev.garment_sizes };
                  delete rest[category];
                  return { ...prev, garment_sizes: size ? { ...rest, [category]: size } : rest };
                })
              }
              onApplyGeneralToAll={() => {
                const size = values.clothing_size as ClothingSize | "";
                if (!size) return;
                setValues((prev) => ({
                  ...prev,
                  garment_sizes: {
                    ...prev.garment_sizes,
                    ...Object.fromEntries(
                      GARMENT_CATEGORIES.filter((c) => c !== "socks").map((c) => [c, size]),
                    ),
                  },
                }));
              }}
              readOnly={false}
            />

            {children}
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={confirmingBaja}
        onClose={() => setConfirmingBaja(false)}
        title="Dar de baja"
        description={`${name} pasará al apartado «De baja». La ficha se conserva y puedes reactivarla.`}
        confirmLabel="Dar de baja"
        destructive
        pending={pending}
        onConfirm={() => setActive(false)}
      />

      <ClothingStickyActionBar
        layout="split"
        actions={[
          {
            type: "link",
            href: appRoutes.coaches.list,
            variant: "secondary",
            primacy: "leading",
            icon: <ChevronLeft className="size-5" aria-hidden strokeWidth={2.25} />,
            "aria-label": "Volver al listado",
          },
          ...(coach
            ? [
                {
                  type: "button" as const,
                  variant: "secondary" as const,
                  primacy: "leading" as const,
                  label: coach.is_active ? "Baja" : "Reactivar",
                  disabled: pending,
                  onClick: () => (coach.is_active ? setConfirmingBaja(true) : setActive(true)),
                },
              ]
            : []),
          {
            type: "button" as const,
            label: saveLabel,
            primacy: "primary" as const,
            pending,
            disabled: !canSave,
            onClick: () => handleSubmit(),
          },
        ]}
      />
    </div>
  );
}
