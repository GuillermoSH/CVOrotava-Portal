"use client";

import { useState } from "react";

import { Badge } from "@/components/club/Badge";
import { SegmentedControl } from "@/components/club/SegmentedControl";
import { foldCardClass } from "@/components/shared/FoldCard";
import { SignupContactActions } from "@/components/signups/SignupContactActions";
import { SignupSheet } from "@/components/signups/SignupSheet";
import {
  SIGNUP_STATUS_BADGES,
  SIGNUP_STATUS_LABELS,
  SIGNUP_STATUSES,
  type SignupStatus,
} from "@/lib/signup/constants";
import { formatDateKey, timeAgo } from "@/lib/signup/format";
import type { Signup } from "@/lib/signup/repository";
import { ageFrom } from "@/lib/signup/validation";
import { cn } from "@/lib/utils";

type Filter = SignupStatus | "all";

/** Solicitudes recibidas por la web, filtradas por estado. Pinchar una abre su panel. */
export function SignupsPageClient({
  signups,
  now,
  today,
  currentUserId,
}: {
  signups: Signup[];
  /** ISO del momento de carga: así servidor y navegador pintan lo mismo. */
  now: string;
  /** YYYY-MM-DD de hoy en Canarias. */
  today: string;
  currentUserId: string | null;
}) {
  const [filter, setFilter] = useState<Filter>("new");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const visible = filter === "all" ? signups : signups.filter((s) => s.status === filter);
  // Se busca en cada render: tras guardar, el panel enseña los datos recién cargados.
  const selected = signups.find((s) => s.id === selectedId) ?? null;

  const options = [
    ...SIGNUP_STATUSES.map((status) => {
      const count = signups.filter((s) => s.status === status).length;
      return { value: status as Filter, label: count ? `${SIGNUP_STATUS_LABELS[status]} (${count})` : SIGNUP_STATUS_LABELS[status] };
    }),
    { value: "all" as const, label: "Todas" },
  ];

  return (
    <div className="flex max-w-[40rem] flex-col gap-3">
      <SegmentedControl aria-label="Filtrar por estado" size="sm" value={filter} options={options} onChange={setFilter} />

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--club-border)] px-3 py-6 text-center text-sm text-muted-foreground">
          {signups.length === 0 ? "Todavía no ha llegado ninguna solicitud." : "No hay solicitudes en este estado."}
        </p>
      ) : (
        <ul className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
          {visible.map((signup) => (
            <li
              key={signup.id}
              className="relative flex flex-wrap items-center gap-2 px-3 py-2.5 transition-colors focus-within:bg-[var(--club-surface-hover)] hover:bg-[var(--club-surface-hover)]"
            >
              <div className="min-w-0 flex-1 basis-48">
                {/* El botón del nombre se estira (::after) sobre toda la fila. */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(signup.id);
                    setSheetOpen(true);
                  }}
                  className="block w-full cursor-pointer truncate text-left text-sm font-medium text-foreground after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
                >
                  {signup.fullName}
                </button>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {ageFrom(signup.birthDate, new Date(now))} años · {timeAgo(signup.createdAt, new Date(now))}
                  {signup.assignedToName ? ` · ${signup.assignedToName}` : ""}
                </p>
                {filter === "all" || signup.followUpOn ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {filter === "all" ? (
                      <Badge variant={SIGNUP_STATUS_BADGES[signup.status]}>{SIGNUP_STATUS_LABELS[signup.status]}</Badge>
                    ) : null}
                    {signup.followUpOn ? (
                      <Badge variant={signup.followUpOn <= today ? "warning" : "secondary"}>
                        Contactar el {formatDateKey(signup.followUpOn)}
                      </Badge>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <SignupContactActions signup={signup} className="relative z-10" />
            </li>
          ))}
        </ul>
      )}

      {selected ? (
        <SignupSheet
          key={selected.id}
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          signup={selected}
          now={now}
          currentUserId={currentUserId}
        />
      ) : null}
    </div>
  );
}
