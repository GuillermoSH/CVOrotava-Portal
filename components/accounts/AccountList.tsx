"use client";

import { ChevronRight, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";

import {
  AccountSheet,
  InviteSheet,
  type AccountRecordOption,
} from "@/components/accounts/AccountSheet";
import { Badge } from "@/components/club/Badge";
import { Button } from "@/components/club/Button";
import { FacetSearchBar, type FacetChip, type FacetField } from "@/components/club/FacetSearchBar";
import { PhotoThumb } from "@/components/roster/PlayerListCells";
import type { Account } from "@/lib/accounts/repository";
import {
  ACCOUNT_STATUS_LABELS,
  accountStatus,
  PORTAL_ROLE_LABELS,
  TEAM_ROLE_LABELS,
  type AccountStatus,
} from "@/lib/accounts/rules";
import { searchIncludes } from "@/lib/text/search";

const STATUS_VARIANT: Record<AccountStatus, "success" | "warning" | "secondary" | "destructive"> = {
  active: "success",
  invited: "warning",
  inactive: "secondary",
  no_access: "destructive",
};

const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const FACET_FIELDS: FacetField[] = [
  { key: "status", label: "Estado", options: toOptions(ACCOUNT_STATUS_LABELS) },
  {
    key: "portal",
    label: "Rol en Portal",
    options: [...toOptions(PORTAL_ROLE_LABELS), { value: "none", label: "Sin rol" }],
  },
  {
    key: "link",
    label: "Vínculo",
    options: [
      { value: "none", label: "Sin vincular" },
      { value: "player", label: "Con ficha de jugador" },
      { value: "coach", label: "Con ficha de entrenador" },
    ],
  },
];

function matches(account: Account, key: string, value: string): boolean {
  if (key === "status") return accountStatus(account) === value;
  if (key === "portal") return (account.portalRole ?? "none") === value;
  if (value === "player") return account.playerId != null;
  if (value === "coach") return account.coachId != null;
  return !account.playerId && !account.coachId;
}

/** Dentro de un mismo filtro vale cualquiera de los valores; entre filtros, todos. */
function matchesFacets(account: Account, facets: FacetChip[]): boolean {
  return FACET_FIELDS.every((field) => {
    const chosen = facets.filter((facet) => facet.key === field.key);
    return chosen.length === 0 || chosen.some((f) => matches(account, f.key, f.value));
  });
}

function initials(name: string): [string, string] {
  const [first = "", last = ""] = name.split(/[\s@._-]+/);
  return [first, last];
}

export function AccountList({
  accounts,
  currentUserId,
  players,
  coaches,
}: {
  accounts: Account[];
  currentUserId: string | null;
  players: AccountRecordOption[];
  coaches: AccountRecordOption[];
}) {
  const [query, setQuery] = useState("");
  const [facets, setFacets] = useState<FacetChip[]>([]);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  const coachNames = useMemo(() => new Map(coaches.map((c) => [c.id, c.name])), [coaches]);
  const visible = useMemo(
    () =>
      accounts.filter(
        (account) =>
          searchIncludes(`${account.name} ${account.email} ${account.playerName ?? ""}`, query) &&
          matchesFacets(account, facets),
      ),
    [accounts, query, facets],
  );
  const editing = accounts.find((account) => account.key === editingKey) ?? null;

  function toggleFacet(chip: FacetChip) {
    setFacets((prev) => {
      const rest = prev.filter((f) => f.key !== chip.key || f.value !== chip.value);
      return rest.length < prev.length ? rest : [...prev, chip];
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <FacetSearchBar
        query={query}
        onQueryChange={setQuery}
        facets={facets}
        fields={FACET_FIELDS}
        onToggleFacet={toggleFacet}
        onRemoveGroup={(key) => setFacets((prev) => prev.filter((f) => f.key !== key))}
        onClear={() => {
          setQuery("");
          setFacets([]);
        }}
        placeholder="Buscar nombre o correo…"
        searchLabel="Buscar cuentas"
      />

      <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--club-border)] bg-[var(--club-surface)]/60 px-2.5 py-1.5">
        <p className="flex min-h-8 items-center text-[13px] font-medium tabular-nums text-foreground">
          {visible.length} cuenta{visible.length === 1 ? "" : "s"}
        </p>
        <Button type="button" className="h-8 gap-1.5 text-xs" onClick={() => setInviting(true)}>
          <UserPlus className="size-3.5" aria-hidden />
          Nueva cuenta
        </Button>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--club-border)] px-6 py-10 text-center text-sm text-muted-foreground">
          {accounts.length === 0 ? "Todavía no hay cuentas." : "Ninguna cuenta coincide."}
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {visible.map((account) => {
            const status = accountStatus(account);
            const [first, last] = initials(account.name);
            const coachName = account.coachId ? coachNames.get(account.coachId) : null;
            const links = [
              account.playerName ? `Jugador: ${account.playerName}` : null,
              coachName ? `Entrenador: ${coachName}` : null,
              account.children.length > 0
                ? `Tutor de ${account.children.map((c) => c.name).join(", ")}`
                : null,
            ].filter(Boolean);
            const roles = [
              account.portalRole ? `Portal: ${PORTAL_ROLE_LABELS[account.portalRole]}` : null,
              account.teamRole ? `Team: ${TEAM_ROLE_LABELS[account.teamRole]}` : null,
            ].filter(Boolean);
            return (
              <li key={account.key}>
                <button
                  type="button"
                  onClick={() => setEditingKey(account.key)}
                  className="clothing-list-card flex w-full cursor-pointer items-center gap-3 !px-3 !py-2 text-left md:grid md:grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)_6rem_auto]"
                >
                  <PhotoThumb src={null} firstName={first} lastName={last} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {account.name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {account.name === account.email ? "Sin nombre todavía" : account.email}
                    </span>
                    <span className="mt-1 block truncate text-xs text-foreground md:hidden">
                      {[...roles, ...links].join(" · ") || "Sin permisos ni fichas"}
                    </span>
                  </span>
                  <span className="hidden min-w-0 text-xs text-foreground md:block">
                    {links.length > 0 ? (
                      links.map((link) => (
                        <span key={link} className="block truncate">
                          {link}
                        </span>
                      ))
                    ) : (
                      <span className="text-muted-foreground">Sin vincular</span>
                    )}
                  </span>
                  <span className="hidden min-w-0 text-xs text-muted-foreground md:block">
                    {roles.map((role) => (
                      <span key={role} className="block truncate">
                        {role}
                      </span>
                    ))}
                  </span>
                  <span className="flex shrink-0 md:justify-end">
                    <Badge variant={STATUS_VARIANT[status]} className="text-[11px]">
                      {ACCOUNT_STATUS_LABELS[status]}
                    </Badge>
                  </span>
                  <ChevronRight
                    className="hidden size-4 shrink-0 text-muted-foreground md:block"
                    aria-hidden
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {editing ? (
        <AccountSheet
          key={editing.key}
          account={editing}
          isSelf={editing.userId === currentUserId}
          players={players}
          coaches={coaches}
          onClose={() => setEditingKey(null)}
        />
      ) : null}
      {inviting ? <InviteSheet onClose={() => setInviting(false)} /> : null}
    </div>
  );
}
