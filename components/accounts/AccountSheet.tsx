"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ClothingBottomSheet } from "@/components/clothing/ClothingBottomSheet";
import { Button } from "@/components/club/Button";
import { ConfirmDialog } from "@/components/club/ConfirmDialog";
import { FormInput, FormSelect } from "@/components/club/forms";
import { SectionHeading, ToggleRow } from "@/components/roster/ToggleRow";
import { PlayerCombobox } from "@/components/tasks/PlayerCombobox";
import type { Account } from "@/lib/accounts/repository";
import {
  assignablePortalRoles,
  PORTAL_ROLE_LABELS,
  TEAM_ROLE_LABELS,
  TEAM_ROLES,
  type Gender,
  type PortalRole,
  type TeamRole,
} from "@/lib/accounts/rules";
import {
  inviteAccountAction,
  removeAccessAction,
  saveAccountAction,
  type AccountChanges,
} from "@/lib/actions/accounts";
import { appRoutes } from "@/lib/constants";
import { appToast } from "@/lib/toast";

export type AccountRecordOption = {
  id: string;
  name: string;
  /** La otra ficha de la misma persona (jugador ↔ entrenador). */
  otherId: string | null;
};

const comboOptions = (records: AccountRecordOption[]) =>
  records.map((record) => ({ id: record.id, name: record.name, hasPhoto: false }));

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeZone: "Atlantic/Canary" }).format(
        new Date(value),
      )
    : "—";

function RecordLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="w-fit text-xs font-semibold text-brand underline-offset-2 hover:underline"
    >
      {children}
    </Link>
  );
}

/** Panel con toda la información de una cuenta. */
export function AccountSheet({
  account,
  isSelf,
  players,
  coaches,
  onClose,
}: {
  account: Account;
  isSelf: boolean;
  players: AccountRecordOption[];
  coaches: AccountRecordOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [name, setName] = useState(account.userId ? account.name : "");
  const [gender, setGender] = useState<string>(account.gender ?? "");
  const [portalRole, setPortalRole] = useState<string>(account.portalRole ?? "");
  const [teamRole, setTeamRole] = useState<string>(account.teamRole ?? "");
  const [isActive, setIsActive] = useState(account.isActive);
  const [playerId, setPlayerId] = useState(account.playerId ?? "");
  const [coachId, setCoachId] = useState(account.coachId ?? "");

  // Solo se guarda lo que ha cambiado.
  const changes: Omit<AccountChanges, "userId"> = {
    ...(name.trim() && name.trim() !== account.name ? { name: name.trim() } : {}),
    ...(gender && gender !== account.gender ? { gender: gender as Gender } : {}),
    ...(portalRole !== (account.portalRole ?? "")
      ? { portalRole: (portalRole || null) as PortalRole | null }
      : {}),
    ...(teamRole && teamRole !== account.teamRole ? { teamRole: teamRole as TeamRole } : {}),
    ...(isActive !== account.isActive ? { isActive } : {}),
    ...(playerId !== (account.playerId ?? "") ? { playerId } : {}),
    ...(coachId !== (account.coachId ?? "") ? { coachId } : {}),
  };

  // La ficha vinculada puede ser de otra temporada o estar de baja: se añade para poder verla.
  const playerOptions =
    account.playerId && !players.some((p) => p.id === account.playerId)
      ? [
          { id: account.playerId, name: account.playerName ?? "Jugador", otherId: null },
          ...players,
        ]
      : players;

  // Al elegir una ficha, se propone la otra ficha de esa persona si el hueco está vacío.
  function choosePlayer(id: string) {
    setPlayerId(id);
    const other = playerOptions.find((p) => p.id === id)?.otherId;
    if (other && !coachId) setCoachId(other);
  }
  function chooseCoach(id: string) {
    setCoachId(id);
    const other = coaches.find((c) => c.id === id)?.otherId;
    if (other && !playerId) setPlayerId(other);
  }

  function submit(
    action: () => Promise<{ ok: true } | { ok: false; error: string }>,
    message: string,
  ) {
    startTransition(async () => {
      const result = await action();
      setConfirming(false);
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success(message);
      onClose();
      router.refresh();
    });
  }

  const userId = account.userId;

  return (
    <>
      <ClothingBottomSheet
        open
        // Con la confirmación abierta, Escape solo cierra la confirmación.
        onClose={confirming ? () => {} : onClose}
        title={account.name}
        description={account.name === account.email ? undefined : account.email}
        primaryAction={
          userId
            ? {
                label: "Guardar",
                onClick: () =>
                  submit(() => saveAccountAction({ userId, ...changes }), "Cuenta actualizada"),
                disabled: Object.keys(changes).length === 0,
                pending,
              }
            : undefined
        }
        secondaryAction={{ label: "Cerrar", onClick: onClose, disabled: pending }}
      >
        <div className="flex flex-col gap-6">
          {userId ? (
            <>
              <section className="flex flex-col gap-3">
                <SectionHeading title="Datos" />
                <FormInput
                  label="Nombre"
                  name="account-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={pending}
                />
                <FormSelect
                  label="Sexo"
                  name="account-gender"
                  options={[
                    { value: "male", label: "Masculino" },
                    { value: "female", label: "Femenino" },
                  ]}
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  disabled={pending}
                />
              </section>

              <section className="flex flex-col gap-3">
                <SectionHeading title="Permisos" />
                <FormSelect
                  label="Portal"
                  name="account-portal-role"
                  options={[
                    { value: "", label: "Sin acceso a Portal" },
                    ...assignablePortalRoles(account.portalRole).map((role) => ({
                      value: role,
                      label: PORTAL_ROLE_LABELS[role],
                    })),
                  ]}
                  value={portalRole}
                  onChange={(e) => setPortalRole(e.target.value)}
                  disabled={pending || isSelf}
                />
                <FormSelect
                  label="Team Manager"
                  name="account-team-role"
                  options={TEAM_ROLES.map((role) => ({
                    value: role,
                    label: TEAM_ROLE_LABELS[role],
                  }))}
                  value={teamRole}
                  onChange={(e) => setTeamRole(e.target.value)}
                  disabled={pending || isSelf}
                />
                <ToggleRow
                  id="account-active"
                  label="En activo"
                  hint="De baja, en Team Manager solo ve sus pagos"
                  checked={isActive}
                  onChange={setIsActive}
                  disabled={pending || isSelf}
                />
                {isSelf ? (
                  <p className="text-xs text-muted-foreground">
                    Es tu cuenta: tus permisos los tiene que cambiar otro administrador.
                  </p>
                ) : null}
              </section>

              <section className="flex flex-col gap-3">
                <SectionHeading title="Fichas" />
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="account-player" className="text-sm font-medium text-foreground">
                    Ficha de jugador
                  </label>
                  <PlayerCombobox
                    id="account-player"
                    value={playerId}
                    onChange={choosePlayer}
                    players={comboOptions(playerOptions)}
                    disabled={pending}
                    placeholder="Buscar jugador"
                  />
                  {playerId ? (
                    <RecordLink href={appRoutes.players.detail(playerId)}>Abrir ficha</RecordLink>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="account-coach" className="text-sm font-medium text-foreground">
                    Ficha de entrenador
                  </label>
                  <PlayerCombobox
                    id="account-coach"
                    value={coachId}
                    onChange={chooseCoach}
                    players={comboOptions(coaches)}
                    disabled={pending}
                    placeholder="Buscar entrenador"
                  />
                  {coachId ? (
                    <RecordLink href={appRoutes.coaches.detail(coachId)}>Abrir ficha</RecordLink>
                  ) : null}
                </div>
                {account.children.length > 0 ? (
                  <div className="flex flex-col gap-1">
                    <p className="text-sm font-medium text-foreground">Tutor de</p>
                    {account.children.map((child) => (
                      <RecordLink key={child.id} href={appRoutes.players.detail(child.id)}>
                        {child.name}
                      </RecordLink>
                    ))}
                  </div>
                ) : null}
              </section>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Todavía no ha entrado. Cuando lo haga por primera vez con Google podrás darle
              permisos y vincularle sus fichas.
            </p>
          )}

          <section className="flex flex-col gap-3">
            <SectionHeading title="Acceso" />
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted-foreground">{userId ? "Cuenta creada" : "Autorizado"}</dt>
              <dd className="text-foreground">{formatDate(account.createdAt)}</dd>
              <dt className="text-muted-foreground">Última entrada</dt>
              <dd className="text-foreground">{formatDate(account.lastSignInAt)}</dd>
            </dl>
            {account.hasAccess ? (
              <Button
                type="button"
                variant="secondary"
                className="min-h-11 md:min-h-9"
                disabled={pending || isSelf}
                onClick={() => setConfirming(true)}
              >
                Quitar acceso
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                className="min-h-11 md:min-h-9"
                disabled={pending || !account.email}
                onClick={() => submit(() => inviteAccountAction(account.email), "Acceso devuelto")}
              >
                Volver a dar acceso
              </Button>
            )}
          </section>
        </div>
      </ClothingBottomSheet>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="¿Quitar el acceso?"
        description={`${account.email} no podrá entrar en Portal ni en Team Manager. No se borra su historial y puedes volver a darle acceso.`}
        confirmLabel="Quitar acceso"
        destructive
        pending={pending}
        onConfirm={() => submit(() => removeAccessAction(account.email), "Acceso retirado")}
      />
    </>
  );
}

export function InviteSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [email, setEmail] = useState("");

  function invite() {
    startTransition(async () => {
      const result = await inviteAccountAction(email);
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success("Correo autorizado");
      onClose();
      router.refresh();
    });
  }

  return (
    <ClothingBottomSheet
      open
      onClose={onClose}
      title="Nueva cuenta"
      description="Autoriza su correo de Google. La cuenta se crea sola la primera vez que entre."
      primaryAction={{ label: "Dar acceso", onClick: invite, disabled: !email.trim(), pending }}
      secondaryAction={{ label: "Cancelar", onClick: onClose, disabled: pending }}
    >
      <FormInput
        label="Correo"
        name="invite-email"
        type="email"
        inputMode="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={pending}
      />
    </ClothingBottomSheet>
  );
}
