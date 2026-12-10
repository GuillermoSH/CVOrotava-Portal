"use client";

import Link from "next/link";
import { ChevronDown, ChevronRight, Copy, Plus, Search } from "lucide-react";
import type { ReactNode } from "react";

import { ClothingStickyActionBar } from "@/components/clothing/ClothingStickyActionBar";
import { buttonClassName } from "@/components/club/Button";
import { Input } from "@/components/club/Input";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/club/Card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/club/Table";
import { ControlSubnav, type ControlSection } from "@/components/payments/control/shared";
import { Bone, FilterChipRow, FormFieldBone, ListCardBone } from "@/components/shared/Bone";
import { foldCardClass } from "@/components/shared/FoldCard";
import { appRoutes } from "@/lib/constants";
import { INVENTORY_STATUS_LABELS } from "@/lib/clothing/constants";
import { FEE_AUDIENCES, FEE_AUDIENCE_LABELS } from "@/lib/payments/fees";
import type { DashboardRouteChrome, DashboardSkeletonKind } from "@/lib/layout/dashboard-route-chrome";
import { cn } from "@/lib/utils";

export function PageHeaderSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0 space-y-2">
        <Bone className="h-8 w-48 max-w-full rounded-lg sm:h-9 sm:w-64" />
        <Bone className="h-4 w-72 max-w-full rounded-md" />
      </div>
      <Bone className="h-10 w-full rounded-lg sm:w-36" />
    </div>
  );
}

/** Buscador de ropa ya pintado (sin datos que esperar), inerte hasta que llega la página. */
function StaticRopaSearch({ placeholder, className }: { placeholder: string; className?: string }) {
  return (
    <div className={cn("ropa-search", className)}>
      <Input
        type="search"
        readOnly
        tabIndex={-1}
        placeholder={placeholder}
        aria-hidden
        className="min-h-11 border-0 bg-transparent shadow-none focus-visible:ring-0"
      />
    </div>
  );
}

function FormSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0">
      <div>
        <h2 className="section-title">{title}</h2>
        {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function CrateBone({ lines = 2 }: { lines?: number }) {
  return (
    <div className={cn("ropa-bin", lines === 0 && "ropa-bin--empty")}>
      <div className="ropa-bin__head">
        <div className="ropa-bin__id">
          <Bone className="h-3 w-14 rounded-md" />
          <Bone className="mt-2 h-4 w-28 rounded-md" />
        </div>
        <Bone className="h-7 w-8 rounded-md" />
      </div>
      {lines > 0 ? (
        <div className="ropa-bin__body">
          {Array.from({ length: lines }, (_, index) => (
            <div key={index} className="ropa-bin__row">
              <Bone className="h-3.5 w-[55%] rounded-md" />
              <Bone className="h-3 w-10 rounded-md" />
              <Bone className="h-3.5 w-6 rounded-md" />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Bloque de cifras con las mismas medidas que `HomeKpiStrip` / `ControlDashboard`: etiqueta conocida, valor en hueso. */
function KpiStripBone({ labels }: { labels: string[] }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 divide-[var(--club-border)] rounded-xl border border-[var(--club-border)] bg-[var(--club-surface)] max-lg:divide-y",
        labels.length === 4 ? "lg:grid-cols-4 lg:divide-x" : "lg:grid-cols-2 lg:divide-x",
      )}
    >
      {labels.map((label) => (
        <div key={label} className="flex min-w-0 flex-col gap-1 px-5 py-4">
          <p className="text-sm text-muted-foreground">{label}</p>
          <Bone className="my-0.5 h-7 w-28" />
          <Bone className="mt-1 h-1.5 w-full rounded-full" />
          <Bone className="my-0.5 h-3 w-40 max-w-full" />
        </div>
      ))}
    </div>
  );
}

/** Fila de lista con dos líneas a la izquierda y un valor a la derecha (misma altura que las reales). */
function ListRowBone({ twoLineValue = false }: { twoLineValue?: boolean }) {
  return (
    <li className="flex min-h-12 items-center justify-between gap-4 border-t border-[var(--club-border)] py-2 first:border-t-0">
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Bone className="h-4 w-[42%] max-w-full" />
        <Bone className="h-3 w-[62%] max-w-full" />
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5">
        <Bone className="h-4 w-16" />
        {twoLineValue ? <Bone className="h-3 w-12" /> : null}
      </span>
    </li>
  );
}

/** Campo con su etiqueta real (no espera datos) y el control en hueso. */
function LabeledFieldBone({ label, className }: { label: string; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-sm font-medium text-foreground">{label}</span>
      <Bone className="h-11 w-full rounded-lg" />
    </div>
  );
}

/** Botón ya pintado pero inerte hasta que llega la página. */
function InertButton({
  children,
  variant = "secondary",
  className,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  return (
    <span
      className={cn(buttonClassName({ variant }), "pointer-events-none", className)}
      aria-disabled
      tabIndex={-1}
    >
      {children}
    </span>
  );
}

function SectionHeading({ title, hint }: { title: string; hint?: ReactNode }) {
  return (
    <div>
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {hint ? <div className="text-sm text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

/** Inicio: cifras arriba y «Por hacer» (grupos de filas) debajo. */
function AdminBody() {
  return (
    <div className="flex flex-col gap-8">
      {/* El inicio ya no lleva cifras de dinero (viven en Control económico): solo altas y ropa. */}
      <KpiStripBone labels={["Altas completas", "Ropa en el almacén"]} />
      {/* Tareas del día (`HomeWhatsappTasks`): tres jugadores con el mensaje ya redactado. */}
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Avisar hoy por WhatsApp</h2>
          <Bone className="my-0.5 h-4 w-[30rem] max-w-full" />
        </div>
        <ul className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
          {Array.from({ length: 3 }, (_, i) => (
            <li key={i} className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex min-w-0 flex-col gap-1.5">
                <span className="flex items-center gap-2">
                  <Bone className="h-4 w-44" />
                  <Bone className="h-3 w-24" />
                </span>
                <Bone className="h-3 w-64 max-w-full" />
                <Bone className="h-3 w-52 max-w-full" />
              </span>
              {/* Abrir WhatsApp · Copiar · Marcar avisado (botones `sm`). */}
              <span className="flex shrink-0 flex-wrap gap-2">
                <Bone className="h-8 w-32 rounded-lg" />
                <Bone className="h-8 w-20 rounded-lg" />
                <Bone className="h-8 w-32 rounded-lg" />
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <SectionHeading
          title="Por hacer"
          hint="Lo que está pendiente en pagos, jugadores y ropa. Cada fila te lleva a resolverlo."
        />
        <div className="flex flex-col gap-5">
          {[3, 2, 2].map((rows, group) => (
            <div key={group}>
              <Bone className="mb-2 h-4 w-20" />
              <ul className="flex flex-col">
                {Array.from({ length: rows }, (_, i) => (
                  <ListRowBone key={i} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

const CONTROL_REVIEW_LABELS = ["Vencidos sin cobrar", "Matrículas pendientes", "Cobros sin concepto", "Cobrado de más"];

/** Panel de control económico: subnav, cifras, qué revisar, gráfico por mes, deudores y cobros recientes. */
function ControlBody() {
  return (
    <div className="flex flex-col gap-6">
      <ControlSubnav active="overview" />
      <div className="flex flex-col gap-8">
        <KpiStripBone
          labels={["Cobrado esta temporada", "Vencido sin cobrar", "Matrícula pendiente", "Cobrado este mes"]}
        />
        <div className="grid gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
          <div className="flex min-w-0 flex-col gap-8">
            <section className="flex flex-col gap-3">
              <SectionHeading title="Qué revisar" hint={<Bone className="mt-1 h-4 w-80 max-w-full" />} />
              <ul className="flex flex-col">
                {CONTROL_REVIEW_LABELS.map((label) => (
                  <li
                    key={label}
                    className="flex min-h-12 items-center justify-between gap-4 border-t border-[var(--club-border)] py-2 first:border-t-0"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">{label}</span>
                      <Bone className="mt-1 h-3 w-40 max-w-full" />
                    </span>
                    <Bone className="h-4 w-20 shrink-0" />
                  </li>
                ))}
              </ul>
            </section>
            <section className="flex flex-col gap-3">
              <SectionHeading
                title="Cuotas cobradas por mes"
                hint="Cuotas al día sobre las que tocan cada mes. Vencen el día 10."
              />
              <div className="grid grid-cols-10 items-end gap-2">
                {Array.from({ length: 10 }, (_, i) => (
                  <div key={i} className="flex min-w-0 flex-col items-stretch gap-1.5">
                    <Bone className="mx-auto h-3 w-8" />
                    <Bone className="h-28 w-full" />
                    <Bone className="mx-auto h-3 w-6" />
                  </div>
                ))}
              </div>
            </section>
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <SectionHeading title="A quién reclamar" hint={<Bone className="mt-1 h-4 w-64 max-w-full" />} />
                <span className="btn-secondary pointer-events-none min-h-9 text-sm">Avisos por correo</span>
              </div>
              <ul className="flex flex-col">
                {Array.from({ length: 5 }, (_, i) => (
                  <ListRowBone key={i} />
                ))}
              </ul>
            </section>
          </div>
          <aside className="flex flex-col gap-8">
            <section className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-foreground">Últimos cobros</h2>
              <ul className="flex flex-col">
                {Array.from({ length: 5 }, (_, i) => (
                  <ListRowBone key={i} twoLineValue />
                ))}
              </ul>
              <span className="btn-secondary pointer-events-none min-h-9 w-fit text-sm">Ver todos los pagos</span>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

/** Subpáginas del control: subnav (la sección activa ya se sabe) y una lista de filas bajo una línea de resumen. */
function ControlListBody({ active }: { active: ControlSection }) {
  return (
    <div className="flex flex-col gap-6">
      <ControlSubnav active={active} />
      <div className="flex flex-col gap-4">
        <Bone className="h-4 w-96 max-w-full" />
        <ul className="flex flex-col">
          {Array.from({ length: 7 }, (_, i) => (
            <ListRowBone key={i} twoLineValue={active === "matricula" || active === "unassigned"} />
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Pagos: línea de resumen y enlaces, filtros y la matriz de jugadores × conceptos. */
function PaymentsBody() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Bone className="h-4 w-72 max-w-full" />
        <div className="flex items-center gap-3">
          <span className="text-sm text-brand">Tarifas</span>
          <span className="text-sm text-brand">Avisos</span>
          <span className="btn-primary pointer-events-none min-h-10">Cobro rápido</span>
        </div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <StaticSearchInput placeholder="Buscar jugador…" className="sm:max-w-xs" />
        <span className="flex w-fit items-center gap-2 text-sm">
          <span className="text-muted-foreground">Fecha de cobro</span>
          <Bone className="h-11 w-36 rounded-lg" />
        </span>
        <span className="flex w-fit items-center gap-2 text-sm">
          <CheckboxBone />
          Solo con pendiente
        </span>
      </div>
      <PaymentMatrixBone />
    </div>
  );
}

/** Columnas de la matriz: las fija la tarifa de la temporada (matrícula, equipación, pago único y meses). */
const PAY_MATRIX_COLUMNS = 12;

function CheckboxBone({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-block size-4 shrink-0 rounded border border-[var(--club-border)] align-middle", className)}
      aria-hidden
    />
  );
}

/** Misma tabla que `PaymentMatrix` (clases `pay-matrix`): cabecera y pie fijos, filas a la altura de las celdas reales. */
function PaymentMatrixBone() {
  return (
    <div className="pay-matrix-wrap" aria-hidden>
      <table className="pay-matrix">
        <thead>
          <tr>
            <th scope="col" className="pay-matrix__player pay-matrix__corner">
              <CheckboxBone className="mr-2.5" />
              <span>Jugador</span>
            </th>
            {Array.from({ length: PAY_MATRIX_COLUMNS }, (_, i) => (
              <th key={i} scope="col" className="pay-matrix__col">
                <Bone className="mx-auto h-3 w-9" />
              </th>
            ))}
            <th scope="col" className="pay-matrix__col pay-matrix__col--other">
              Otro cobro
            </th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 14 }, (_, row) => (
            <tr key={row}>
              <th scope="row" className="pay-matrix__player">
                <CheckboxBone className="mr-2.5" />
                <span className="pay-matrix__player-text gap-1">
                  <Bone className="h-4 w-40" />
                  <Bone className="h-3 w-24" />
                </span>
              </th>
              {Array.from({ length: PAY_MATRIX_COLUMNS + 1 }, (_, col) => (
                <td key={col} className="pay-matrix__cell">
                  <Bone className="h-11 w-full min-w-[3.25rem] rounded-[var(--radius-sm)]" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="pay-matrix__player pay-matrix__foot-label">
              Cobrado
            </th>
            {Array.from({ length: PAY_MATRIX_COLUMNS + 1 }, (_, i) => (
              <td key={i} className="pay-matrix__foot">
                <Bone className="mx-auto h-4 w-10" />
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Buscador simple ya pintado (sin datos que esperar), inerte hasta que llega la página. */
function StaticSearchInput({ placeholder, className }: { placeholder: string; className?: string }) {
  return (
    <Input
      type="search"
      readOnly
      tabIndex={-1}
      placeholder={placeholder}
      aria-hidden
      className={cn("min-h-11", className)}
    />
  );
}

/** Tarifas: por categoría una tarjeta plegable (abierta) con su resumen y una fila por línea, como `FeeTariffsPageClient`. */
const FEE_SKELETON_LINES: Record<(typeof FEE_AUDIENCES)[number], number> = { base: 3, senior: 2, aficionados: 1 };

function FeesBody() {
  return (
    <div className="flex flex-col gap-4">
      {FEE_AUDIENCES.map((audience) => (
        <section key={audience} className={foldCardClass}>
          <div className="flex items-center gap-2 pr-2">
            <div className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 px-3.5 py-2.5">
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate font-semibold text-foreground">{FEE_AUDIENCE_LABELS[audience]}</span>
                <Bone className="mt-1 h-3 w-40" />
              </span>
            </div>
            <InertButton className="btn-sm border-transparent bg-transparent shadow-none">
              <Plus className="size-4" aria-hidden />
              Añadir línea
            </InertButton>
          </div>
          <div className="divide-y divide-[var(--club-border)] border-t border-[var(--club-border)]">
            {Array.from({ length: FEE_SKELETON_LINES[audience] }, (_, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 px-3.5 py-2.5">
                <span className="flex min-w-0 flex-col gap-1.5">
                  <Bone className="h-4 w-36" />
                  <Bone className="h-3 w-52 max-w-full" />
                </span>
                <Bone className="h-4 w-12" />
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Selector de temporada de la cabecera de Tarifas mientras carga (las opciones dependen de los datos). */
export function FeesPendingActions() {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Temporada</span>
      <Bone className="h-9 w-32 rounded-lg" />
    </div>
  );
}

/** Botón «Comprobar entregas» de la cabecera de Avisos mientras carga (inerte hasta tener la página). */
export function RemindersPendingActions() {
  return <InertButton className="min-h-10">Comprobar entregas</InertButton>;
}

/** Fila de tarjeta plegada (`FoldCard`): título y resumen. */
function FoldRowBone({ title, summary }: { title?: string; summary?: string }) {
  return (
    <div className="flex min-h-12 items-center gap-2.5 px-3.5 py-2.5">
      <ChevronDown className="size-4 shrink-0 -rotate-90 text-muted-foreground" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        {title ? <span className="font-semibold text-foreground">{title}</span> : <Bone className="h-4 w-44" />}
        {summary ? <span className="text-xs text-muted-foreground">{summary}</span> : <Bone className="h-3 w-32" />}
      </span>
    </div>
  );
}

/**
 * Avisos de pago (una sola página, como `RemindersControl`): correos que no llegan, lista para WhatsApp,
 * envíos por pase (el primero abierto) y «Más detalles» plegado.
 */
function RemindersBody() {
  return (
    <div className="flex flex-col gap-7">
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="section-title">Correos que no llegan</h2>
          <Bone className="my-0.5 h-4 w-96 max-w-full" />
        </div>
        <ul className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
          {Array.from({ length: 2 }, (_, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <span className="flex min-w-0 flex-col gap-1.5">
                <span className="flex items-center gap-2">
                  <Bone className="h-4 w-40" />
                  <Bone className="h-5 w-20 rounded-full" />
                </span>
                <Bone className="h-3 w-56 max-w-full" />
              </span>
              <Bone className="h-4 w-14 shrink-0" />
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="section-title">Lista para WhatsApp</h2>
          <p className="text-sm text-muted-foreground">Quién debe qué a día de hoy, por equipos, para el grupo de entrenadores.</p>
        </div>
        <div className={cn(foldCardClass, "flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-3")}>
          <InertButton variant="primary" className="min-h-10">
            <Copy className="size-4" aria-hidden />
            Copiar lista
          </InertButton>
          <span className="flex min-h-10 items-center gap-2 text-sm">
            <CheckboxBone />
            Solo atrasados
          </span>
          <Bone className="h-4 w-24" />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="section-title">Envíos</h2>
          <Bone className="my-0.5 h-4 w-80 max-w-full" />
        </div>
        <div className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
          <div>
            <FoldRowBone />
            <ul className="divide-y divide-[var(--club-border)] border-t border-[var(--club-border)]">
              {Array.from({ length: 3 }, (_, i) => (
                <li key={i} className="flex flex-col gap-1.5 px-3.5 py-2.5">
                  <span className="flex items-center justify-between gap-2">
                    <Bone className="h-4 w-48 max-w-[60%]" />
                    <Bone className="h-4 w-12" />
                  </span>
                  <span className="flex items-center gap-2">
                    <Bone className="h-5 w-16 rounded-full" />
                    <Bone className="h-5 w-20 rounded-full" />
                    <Bone className="h-3 w-48 max-w-[40%]" />
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <FoldRowBone />
          <FoldRowBone />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="section-title">Más detalles</h2>
        <div className={foldCardClass}>
          <FoldRowBone />
        </div>
        <div className={foldCardClass}>
          <FoldRowBone />
        </div>
        <div className={foldCardClass}>
          <FoldRowBone title="Configuración y simulación" />
        </div>
      </section>
    </div>
  );
}

/** Casilla del circuito (misma que `FlowPipeline`): la cifra espera datos, el nombre de la fase no. */
function FlowCellBone({ tone, label, hint, action = true }: { tone?: string; label?: string; hint?: string; action?: boolean }) {
  return (
    <li className={cn("ord-cell", tone)}>
      <Bone className="h-[22px] w-10" />
      {label ? <span className="ord-cell__label">{label}</span> : <Bone className="h-3.5 w-20" />}
      {hint ? <span className="ord-cell__hint">{hint}</span> : null}
      {/* Mismo alto que el enlace `ord-cell__go` (2.25rem). */}
      {action ? (
        <span className="mt-auto flex min-h-9 items-center">
          <Bone className="h-3 w-20" />
        </span>
      ) : null}
    </li>
  );
}

/** Fases del inicio de ropa, en el orden de la página. «Anotadas sin stock» solo sale si las hay. */
const HUB_STAGES = [
  { tone: "ord-flow--missing", label: "Por llegar", hint: "En el proveedor" },
  { tone: "ord-flow--blank", label: "Sin personalizar", hint: "En el club" },
  { tone: "ord-flow--seri", label: "En serigrafía", hint: "Fuera del club" },
  { tone: "ord-flow--blank", label: "Por ubicar", hint: "Listas, sin caja" },
  { tone: "ord-flow--ready", label: "En cajas", hint: "Listas para entregar" },
];

function HubBody() {
  return (
    <div className="ropa-hub">
      <section className="ropa-circuit ord-panel">
        <header className="ropa-circuit__head">
          <div className="min-w-0">
            <h2 className="ropa-circuit__title">Circuito de la ropa</h2>
            <p className="ropa-circuit__hint">
              Dónde está cada prenda, de todos los pedidos: del proveedor a la caja, y de la caja al jugador.
            </p>
          </div>
          <Link
            href={appRoutes.clothing.newOrder}
            className="btn-primary hidden min-h-10 items-center px-5 md:inline-flex"
          >
            Nuevo pedido
          </Link>
        </header>
        <div className="ord-pipe-wrap">
          <ol className="ord-pipe" aria-hidden>
            {HUB_STAGES.map((stage) => (
              <FlowCellBone key={stage.label} {...stage} />
            ))}
          </ol>
        </div>
      </section>
      <section className="ropa-hub__orders">
        <div className="ropa-hub__orders-head">
          <h2 className="ropa-section-label">Pedidos en curso</h2>
          <Link href={appRoutes.clothing.orders} className="ord-step__go">
            Todos los pedidos
          </Link>
        </div>
        <div className="ropa-hub__order-grid">
          {Array.from({ length: 3 }, (_, i) => (
            <Bone key={i} className="h-36 w-full rounded-[var(--radius-md)]" />
          ))}
        </div>
      </section>
    </div>
  );
}

/** Acciones de la cabecera de Jugadores mientras carga: se ven ya, sin esperar a saber el rol (los botones se activan con los datos). */
export function PlayersPendingToolbar() {
  const inert = { "aria-disabled": true, tabIndex: -1 } as const;
  return (
    <div className="clothing-toolbar hidden md:flex">
      {["WhatsApp", "Exportar CSV", "Importar Excel", "Importar federación", "Alta rápida"].map((label) => (
        <span key={label} className="btn-secondary pointer-events-none" {...inert}>
          {label}
        </span>
      ))}
      <Link href={appRoutes.players.new} className="btn-primary">
        Nuevo jugador
      </Link>
    </div>
  );
}

/**
 * Acciones de la cabecera del inicio mientras carga (las mismas que pinta la página para quien ve pagos).
 * Son enlaces normales: no dependen de datos.
 */
export function AdminPendingActions() {
  return (
    <>
      <Link href={appRoutes.payments.control} className={buttonClassName({ variant: "secondary" })}>
        Control económico
      </Link>
      <Link href={appRoutes.payments.list} className={buttonClassName({ variant: "primary" })}>
        Registrar pago
      </Link>
    </>
  );
}

/** Buscador del listado (idéntico al real, sin datos que esperar), filtros en hueso y lista. */
function RosterListBody({
  placeholder = "Buscar nombre, DNI, teléfono…",
  filters = [72, 96, 88, 80],
  showBajas = true,
}: {
  placeholder?: string;
  filters?: number[];
  showBajas?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <div className="flex w-full flex-col gap-2 md:min-w-0 md:flex-1">
          <div
            className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-border bg-[var(--club-surface-2)] px-3"
            aria-hidden
          >
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-h-10 flex-1 content-center text-sm text-muted-foreground">
              {placeholder}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {filters.map((w) => (
              <Bone key={w} className="h-9 rounded-full" style={{ width: w }} />
            ))}
          </div>
        </div>
        {showBajas ? (
          <div className="flex min-h-11 items-center gap-2.5 md:mt-1 md:min-h-8 md:shrink-0 md:px-1" aria-hidden>
            <span className="size-4 shrink-0 rounded border border-[var(--club-border)]" />
            <span className="text-sm font-medium text-foreground">
              Mostrar bajas
              <Bone className="ml-1.5 inline-block h-3.5 w-6 align-middle" />
            </span>
          </div>
        ) : null}
      </div>
      <ul className="flex flex-col gap-3">
        {Array.from({ length: 5 }, (_, index) => (
          <li key={index}>
            <ListCardBone chips={2} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Barra superior de la ficha (misma altura y posición que la real): se queda también al cargar. */
function PlayerBarBone() {
  return (
    <div className="-mx-4 mb-6 flex h-14 items-center gap-2 border-b border-[var(--club-border)] bg-background px-4 md:-mx-6 md:gap-3 md:px-6">
      <Bone className="size-9 shrink-0 rounded-lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Bone className="h-5 w-44 max-w-full" />
        <Bone className="h-3 w-28" />
      </div>
      <Bone className="hidden h-9 w-36 rounded-lg md:block" />
      <Bone className="hidden h-9 w-24 rounded-lg md:block" />
      <Bone className="hidden size-9 rounded-lg md:block" />
      <Bone className="hidden h-9 w-28 rounded-lg md:block" />
    </div>
  );
}

/** Misma estructura que la ficha: columna lateral (foto, equipo) y secciones planas. */
function PlayerFormBody({ withBar = false }: { withBar?: boolean }) {
  const section =
    "flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0";
  return (
    <div className={cn(withBar && "-mt-4 lg:-mt-6")}>
      {withBar ? <PlayerBarBone /> : null}
      <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-10">
        {/* Misma rejilla y tamaños que `PlayerForm` + `PlayerPhotoSection`: sin salto al cargar. */}
        <aside className="grid gap-8 md:grid-cols-[16rem_minmax(0,1fr)] md:items-start lg:flex lg:flex-col">
          {/* La foto solo existe en una ficha ya creada (no en «Nuevo jugador»). */}
          {withBar ? (
            <div className={cn(section, "md:gap-2.5")}>
              <h2 className="section-title">Foto de ficha</h2>
              <div className="flex items-start justify-center gap-3 md:flex-col md:items-stretch md:justify-start">
                <Bone className="aspect-square min-w-0 max-w-72 flex-1 rounded-xl md:w-64 md:max-w-full md:flex-none" />
                <div className="flex flex-none flex-col gap-2 md:w-full md:max-w-64 md:flex-row">
                  <Bone className="size-11 shrink-0 rounded-lg md:h-8 md:w-auto md:flex-1" />
                  <Bone className="size-11 shrink-0 rounded-lg md:h-8 md:w-auto md:flex-1" />
                </div>
              </div>
            </div>
          ) : null}
          <div className={cn(section, "md:border-t-0 md:pt-0 lg:border-t lg:pt-8")}>
            <h2 className="section-title">Equipo</h2>
            <LabeledFieldBone label="Equipo principal" />
            <InertButton className="h-11 min-h-11 w-fit">
              <Plus className="size-4" aria-hidden />
              Nuevo equipo
            </InertButton>
          </div>
        </aside>
        <div className="flex min-w-0 flex-col gap-8">
          <div className={section}>
            <h2 className="section-title">Identidad</h2>
            <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
              <LabeledFieldBone label="Nombre *" />
              <LabeledFieldBone label="Apellidos *" />
              <LabeledFieldBone label="Fecha de nacimiento *" />
              <LabeledFieldBone label="DNI / NIE *" />
              <LabeledFieldBone label="Sexo" />
            </div>
          </div>
          <div className={section}>
            <h2 className="section-title">Domicilio</h2>
            <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
              <LabeledFieldBone label="Tipo de vía *" />
              <LabeledFieldBone label="Vía *" />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-2.5">
              <LabeledFieldBone label="Número *" />
              <LabeledFieldBone label="Piso / puerta" />
              <LabeledFieldBone label="Código postal *" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
              <LabeledFieldBone label="Municipio *" />
              <LabeledFieldBone label="Provincia *" />
            </div>
          </div>
          <div className={section}>
            <h2 className="section-title">Contacto del jugador</h2>
            <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
              <LabeledFieldBone label="Teléfono *" />
              <LabeledFieldBone label="Email *" />
            </div>
          </div>
          <div className={section}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="section-title">Alta federativa</h2>
              <Bone className="h-6 w-28 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Entregas: los tres pasos de `DeliveryForm` tal y como se ven sin jugador elegido, y el historial. */
function DeliveriesBody() {
  return (
    <div className="flex flex-col gap-8">
      <div className="dlv">
        <ol className="dlv-steps">
          <li className="dlv-step">
            <span className="dlv-step__num" aria-hidden>
              1
            </span>
            <div className="dlv-step__main">
              <h2 className="dlv-step__title">¿A quién se entrega?</h2>
              <Bone className="h-11 w-full rounded-lg" />
            </div>
          </li>
          <li className="dlv-step dlv-step--locked">
            <span className="dlv-step__num" aria-hidden>
              2
            </span>
            <div className="dlv-step__main">
              <div className="dlv-step__row">
                <h2 className="dlv-step__title">¿Qué se lleva?</h2>
              </div>
              <p className="dlv-step__hint">Elige primero el jugador: verás lo que tiene previsto y su talla.</p>
            </div>
          </li>
          <li className="dlv-step dlv-step--locked">
            <span className="dlv-step__num" aria-hidden>
              3
            </span>
            <div className="dlv-step__main">
              <h2 className="dlv-step__title">Registrar</h2>
              <details className="dlv-note">
                <summary>Añadir una nota (opcional)</summary>
              </details>
              <div className="dlv-submit">
                <p className="dlv-step__hint">Falta el jugador.</p>
                <div className="hidden sm:block">
                  <InertButton variant="primary" className="min-h-11 opacity-50">
                    Registrar entrega
                  </InertButton>
                </div>
              </div>
            </div>
          </li>
        </ol>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="ropa-section-heading">Historial</h2>
          <Bone className="h-3 w-20" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {["Jugador", "Temporada", "Tipo", "Prenda", "Dorsal", "Desde", "Hasta"].map((label) => (
            <LabeledFieldBone key={label} label={label} />
          ))}
        </div>
        <div className="flex flex-col gap-2 md:hidden">
          {Array.from({ length: 4 }, (_, index) => (
            <ListCardBone key={index} chips={2} />
          ))}
        </div>
        <div className="hidden md:block">
          <div className="glass-panel overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  {["Fecha", "Tipo", "Jugador", "Prenda", "Talla", "Dorsal", "Uds", "Temp."].map((label) => (
                    <TableHead key={label}>{label}</TableHead>
                  ))}
                  <TableHead className="w-[1%]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from({ length: 8 }, (_, row) => (
                  <TableRow key={row}>
                    {["w-20", "w-14 rounded-full", "w-40", "w-52", "w-8", "w-6", "w-4", "w-10", "w-24"].map((w, col) => (
                      <TableCell key={col}>
                        <Bone className={cn("h-4 rounded-md", w)} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </section>
    </div>
  );
}

/** Serigrafía: tres cifras y los dos paneles (por enviar / en serigrafía) de `SerigraphyPageClient`. */
function SerigraphyBody() {
  const panels = [
    {
      title: "Por enviar",
      dot: "ord-flow--blank",
      hint: "En el club, sin personalizar. Se pueden juntar prendas de varios pedidos.",
      action: "Preparar envío",
    },
    {
      title: "En serigrafía",
      dot: "ord-flow--seri",
      hint: "Marca lo que vuelve: queda listo para entregar y pendiente de ubicar.",
    },
  ];
  return (
    <div className="ser-page">
      <dl className="ser-kpis">
        {["Sin personalizar", "En serigrafía", "Envíos fuera"].map((label) => (
          <div key={label} className="ser-kpi">
            <dt>{label}</dt>
            <dd>
              <Bone className="h-6 w-10" />
            </dd>
          </div>
        ))}
      </dl>
      <div className="ser-grid">
        {panels.map((panel) => (
          <section key={panel.title} className="ser-panel ord-panel">
            <header className="ser-panel__head">
              <div className="min-w-0">
                <h2 className="ser-panel__title">
                  <span className={cn("ord-flow__dot", panel.dot)} aria-hidden />
                  {panel.title}
                  <Bone className="inline-block h-4 w-6 align-middle" />
                </h2>
                <p className="ser-panel__hint">{panel.hint}</p>
              </div>
              {panel.action ? (
                <InertButton variant="primary" className="hidden min-h-10 px-5 md:inline-flex">
                  {panel.action}
                </InertButton>
              ) : null}
            </header>
            <ul className="flex flex-col gap-2">
              {Array.from({ length: 3 }, (_, i) => (
                <li key={i} className="flex items-center justify-between gap-3 border-t border-[var(--ropa-line)] pt-2 first:border-t-0 first:pt-0">
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <Bone className="h-4 w-[55%]" />
                    <Bone className="h-3 w-[35%]" />
                  </span>
                  <Bone className="h-7 w-16 shrink-0" />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function ProductsBody() {
  return (
    <div className="flex flex-col gap-5">
      <div className="text-sm text-muted-foreground">
        <Bone className="inline-block h-4 w-40 rounded-md align-middle" />
      </div>
      <div className="flex flex-col gap-2.5 md:hidden">
        {Array.from({ length: 5 }, (_, index) => (
          <ListCardBone key={index} chips={3} />
        ))}
      </div>
      <div className="hidden md:block">
        <div className="glass-panel overflow-hidden">
          <TableRowsSkeleton rows={6} cols={5} />
        </div>
      </div>
    </div>
  );
}

/** Prendas: buscador y filtros ya pintados; solo la lista espera datos. */
function ClothingProductsBody() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <Input type="search" readOnly tabIndex={-1} placeholder="Buscar marca, modelo, color…" aria-hidden className="min-h-11" />
        <div className="grid gap-3 sm:grid-cols-2">
          <FormFieldBone />
          <div className="flex flex-col justify-end">
            <FilterChipRow labels={["Todas", "Tienda"]} />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2.5 md:hidden">
        {Array.from({ length: 5 }, (_, index) => (
          <ListCardBone key={index} chips={3} />
        ))}
      </div>
      <div className="hidden md:block">
        <div className="glass-panel overflow-hidden">
          <TableRowsSkeleton rows={6} cols={5} />
        </div>
      </div>
    </div>
  );
}

function WarehouseBody() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 md:hidden">
        <Link
          href={appRoutes.clothing.deliveries}
          className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-brand"
        >
          Registrar entrega
        </Link>
        <Link
          href={appRoutes.clothing.locations}
          className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-brand"
        >
          Cajas
        </Link>
      </div>
      <StaticRopaSearch placeholder="Buscar prenda, talla o #dorsal" />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormFieldBone />
        <span className="flex min-h-11 items-end gap-2.5 pb-2 sm:items-center sm:pb-0 sm:pt-6">
          <span className="size-4 rounded border border-[var(--club-border)]" />
          <span className="text-sm font-medium text-foreground">Solo competición sin dorsal</span>
        </span>
      </div>
      <FilterChipRow labels={["Todos", INVENTORY_STATUS_LABELS.pending_storage, INVENTORY_STATUS_LABELS.stored]} />
      <section className="ropa-queue">
        <header className="ropa-queue__head">
          <div>
            <h2 className="ropa-queue__title">Por ubicar</h2>
            <p className="ropa-queue__meta">Cargando lotes…</p>
          </div>
        </header>
        <ul className="ropa-queue__list">
          {Array.from({ length: 3 }, (_, index) => (
            <li key={index} className="ropa-queue__item">
              <Bone className="h-4 w-[48%] rounded-md" />
              <Bone className="h-8 w-16 rounded-md" />
            </li>
          ))}
        </ul>
      </section>
      <div className="ropa-rack__grid">
        <CrateBone />
        <CrateBone lines={3} />
        <CrateBone lines={1} />
        <CrateBone />
      </div>
    </div>
  );
}

function LocationsBody() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex justify-end">
        <div className="clothing-toolbar hidden md:flex">
          <Bone className="h-10 w-32 rounded-lg" />
          <Bone className="h-10 w-28 rounded-lg" />
        </div>
      </div>
      <div className="warehouse-board">
        <CrateBone lines={0} />
        <CrateBone lines={0} />
        <CrateBone lines={0} />
        <CrateBone lines={0} />
      </div>
    </div>
  );
}

function OrdersBody() {
  return (
    <div className="flex flex-col gap-3">
      <StaticRopaSearch placeholder="Buscar referencia, proveedor o prenda" className="mb-0" />
      <FilterChipRow labels={["Abiertos", "Recibidos", "Todos"]} />
      <div className="flex flex-col gap-2.5 md:hidden">
        {Array.from({ length: 4 }, (_, index) => (
          <ListCardBone key={index} chips={2} trailingChip />
        ))}
      </div>
      <div className="hidden md:block">
        <div className="glass-panel overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Referencia</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="w-[30%]">Llegada</TableHead>
                <TableHead>Prendas</TableHead>
                <TableHead>Actualizado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: 5 }, (_, row) => (
                <TableRow key={row}>
                  <TableCell>
                    <Bone className="h-4 w-24" />
                  </TableCell>
                  <TableCell>
                    <Bone className="h-4 w-16" />
                  </TableCell>
                  <TableCell>
                    <Bone className="h-5 w-20 rounded-full" />
                  </TableCell>
                  <TableCell>
                    <Bone className="h-4 w-28" />
                    <Bone className="mt-1.5 h-1 w-full rounded-full" />
                  </TableCell>
                  <TableCell>
                    <Bone className="h-4 w-28" />
                  </TableCell>
                  <TableCell>
                    <Bone className="h-4 w-20" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}

function OrderFormBody() {
  return (
    <div className="flex flex-col gap-8">
      <FormSection title="Datos del pedido">
        <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
          <FormFieldBone />
          <FormFieldBone />
          <div className="sm:col-span-2">
            <FormFieldBone wide />
          </div>
        </div>
      </FormSection>
      <FormSection title="Líneas del pedido" hint="1 línea">
        <div className="grid gap-4 py-1 sm:grid-cols-[minmax(0,1fr)_7rem_7rem] sm:items-end">
          <FormFieldBone />
          <FormFieldBone />
          <FormFieldBone />
        </div>
      </FormSection>
    </div>
  );
}

/**
 * Detalle de pedido con la rejilla real (`ord-page`): cabecera con seguimiento y marcador de llegada,
 * columna lateral (guía y datos) y pestañas. Lo que depende del estado del pedido va en hueso.
 */
function OrderDetailBody() {
  return (
    <div className="ord-page">
      <section className="ord-hero ord-panel">
        <div className="ord-hero__top">
          {/* Móvil: barra de 4 tramos con su texto (como `ord-progress`); escritorio: los 4 pasos en línea. */}
          <div className="flex min-w-0 flex-1 flex-col gap-2 md:hidden">
            <div className="grid grid-cols-4 gap-[0.2rem]">
              {Array.from({ length: 4 }, (_, i) => (
                <Bone key={i} className="h-1.5 rounded-full" />
              ))}
            </div>
            <Bone className="h-3.5 w-40" />
          </div>
          <div className="hidden min-w-0 flex-1 items-center gap-3 md:flex">
            {Array.from({ length: 4 }, (_, i) => (
              <Bone key={i} className="h-7 w-full max-w-28 rounded-full" />
            ))}
          </div>
          <div className="ord-hero__actions gap-2">
            <Bone className="hidden h-10 w-40 rounded-lg md:block" />
            <Bone className="size-10 rounded-lg md:w-32" />
          </div>
        </div>
        <div className="ord-score-wrap">
          <section className="ord-score">
            <div className="ord-score__lead">
              <p className="ord-score__label">Han llegado</p>
              <Bone className="mt-1 h-11 w-28" />
              <Bone className="mt-2.5 h-1 w-full max-w-[13rem] rounded-full" />
              <Bone className="mt-1.5 h-4 w-32" />
            </div>
            <div className="ord-pipe-wrap">
              <ol className="ord-pipe" aria-hidden>
                {Array.from({ length: 6 }, (_, i) => (
                  <FlowCellBone key={i} action={false} />
                ))}
              </ol>
            </div>
          </section>
        </div>
      </section>

      <div className="ord-rail">
        <section className="ord-next ord-panel">
          <p className="ord-next__eyebrow">Guía del pedido</p>
          <Bone className="mt-1 h-5 w-44" />
          <Bone className="mt-2 h-4 w-56 max-w-full" />
          <div className="mt-4 flex flex-col gap-3">
            {Array.from({ length: 2 }, (_, i) => (
              <div key={i} className="flex gap-2.5">
                <Bone className="size-5 shrink-0 rounded-full" />
                <span className="flex flex-1 flex-col gap-1.5">
                  <Bone className="h-3.5 w-full" />
                  <Bone className="h-3.5 w-2/3" />
                </span>
              </div>
            ))}
          </div>
        </section>
        <section className="ord-details ord-panel">
          <h2 className="ord-details__title">Datos del pedido</h2>
          <dl className="ord-facts">
            {["Pedidas", "Han llegado", "Actualizado"].map((label) => (
              <div key={label} className="ord-fact">
                <dt>{label}</dt>
                <dd>
                  <Bone className="h-4 w-24" />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <div className="ord-main ord-panel">
        <div className="ord-tabs">
          <div className="ord-tabs__list" aria-hidden>
            {["Líneas", "Llegadas", "Stock", "Entregas previstas"].map((label, i) => (
              <span key={label} className="ord-tab" aria-selected={i === 0}>
                {label}
              </span>
            ))}
          </div>
          <div className="ord-tabpanel flex flex-col">
            {Array.from({ length: 5 }, (_, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-4 border-t border-[var(--ropa-line)] py-3 first:border-t-0 first:pt-0"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Bone className="h-4 w-64 max-w-full" />
                  <Bone className="h-3 w-16" />
                </span>
                <span className="hidden flex-1 gap-1.5 md:flex">
                  <Bone className="h-7 w-14" />
                  <Bone className="h-7 w-14" />
                </span>
                <Bone className="h-4 w-20 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Una fila de `TaskRow`: casilla, título y línea gris, menú «…». */
function TaskRowBones({ rows }: { rows: number }) {
  return (
    <ul className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-start gap-1 px-1.5 py-0.5">
          <span className="flex size-11 shrink-0 items-center justify-center">
            <Bone className="size-5 rounded-full" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1.5 py-2.5">
            <Bone className="h-4 w-3/5" />
            <Bone className="h-3 w-4/5" />
            <span className="flex gap-1.5">
              <Bone className="h-5 w-16 rounded-full" />
              <Bone className="h-5 w-24 rounded-full" />
            </span>
          </span>
          <span className="flex size-11 shrink-0 items-center justify-center">
            <Bone className="size-4 rounded-md" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** `TasksPageClient`: «Por hacer» a ancho fijo con el botón «Ver hechas» (las hechas empiezan ocultas). */
function TasksBody() {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[40rem]">
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex h-8 items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Por hacer</h2>
          <Bone className="h-8 w-32 rounded-lg" />
        </div>
        <TaskRowBones rows={4} />
      </section>
    </div>
  );
}

function SimpleCardBody({ title, description }: { title: string; description: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
    </Card>
  );
}

function CoachFormBody() {
  return (
    <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <Bone key={i} className="h-16 w-full rounded-lg" />
      ))}
    </div>
  );
}

export function DashboardBodySkeleton({
  kind = "players",
  action,
}: {
  kind?: DashboardSkeletonKind;
  action?: DashboardRouteChrome["action"];
}) {
  const body = {
    admin: <AdminBody />,
    tasks: <TasksBody />,
    payments: <PaymentsBody />,
    fees: <FeesBody />,
    reminders: <RemindersBody />,
    serigraphy: <SerigraphyBody />,
    control: <ControlBody />,
    "control-overdue": <ControlListBody active="overdue" />,
    "control-matricula": <ControlListBody active="matricula" />,
    "control-unassigned": <ControlListBody active="unassigned" />,
    "control-overpaid": <ControlListBody active="overpaid" />,
    hub: <HubBody />,
    players: <RosterListBody />,
    "player-form": <PlayerFormBody withBar />,
    coaches: <RosterListBody filters={[72, 64]} />,
    accounts: <RosterListBody placeholder="Buscar nombre o correo…" filters={[80]} showBajas={false} />,
    "coach-form": <CoachFormBody />,
    "player-detail": <PlayerFormBody withBar />,
    deliveries: <DeliveriesBody />,
    products: <ProductsBody />,
    "clothing-products": <ClothingProductsBody />,
    warehouse: <WarehouseBody />,
    locations: <LocationsBody />,
    orders: <OrdersBody />,
    "order-form": <OrderFormBody />,
    "order-detail": <OrderDetailBody />,
    parents: (
      <SimpleCardBody
        title="Cuotas y ropa"
        description="Aquí verás pagos anotados y reservas de equipación cuando conectemos datos reales o mocks."
      />
    ),
    profile: (
      <SimpleCardBody
        title="Información de usuario"
        description="Vista preliminar del perfil. Próximamente: nombre, rol y datos de acceso."
      />
    ),
  }[kind];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      // Pagos ocupa el alto disponible (la matriz crece con flex): el envoltorio no debe cortar esa cadena.
      className={kind === "payments" ? "flex min-h-0 flex-1 flex-col" : undefined}
    >
      <span className="sr-only">Cargando página</span>
      {body}
      {action && kind !== "hub" ? (
        <ClothingStickyActionBar actions={[{ type: "link", label: action.label, href: action.href }]} />
      ) : null}
    </div>
  );
}

export function DashboardPageSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeaderSkeleton className="mb-0" />
      <DashboardBodySkeleton />
    </div>
  );
}

export function TableRowsSkeleton({
  rows = 5,
  cols = 4,
  className,
}: {
  rows?: number;
  cols?: number;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex gap-3">
          {Array.from({ length: cols }, (_, col) => (
            <Bone
              key={col}
              className={cn("h-10 flex-1 rounded-md", col === 0 && "max-w-[12rem]")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
