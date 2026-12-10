import {
  audienceForCategory,
  computeObligations,
  unassignedPaidPayments,
  type FeeChargeLike,
  type FeeObligation,
  type FeePaymentLike,
  type FeeWaiverLike,
} from "@/lib/payments/fees";
import { shortPlayerName } from "@/lib/payments/short-name";
import type { SeasonId } from "@/lib/season";
import type { FeeAudience, SeasonFeeLine } from "@/lib/types/db";

/** Lo mínimo de un jugador que necesita el cálculo de tarifas. */
export type PaymentPlayer = {
  id: string;
  full_name: string;
  first_name?: string | null;
  last_name?: string | null;
  pays_extended_monthly: boolean;
  /** Categoría base que paga como sénior: usa la tarifa senior en vez de la de base. */
  pays_as_senior?: boolean;
  /** Baja (false): conserva sus cobros pero no genera deuda ni avisos. Ausente = activo. */
  is_active?: boolean;
  team: { name: string; category: string } | null;
};

/** Cobro anotado de la temporada, tal y como lo necesita la matriz (editar / anular). */
export type PlayerPaymentFact = FeePaymentLike & {
  id: string;
  method: string | null;
  paid_date: string | null;
};

/** Fila serializable del listado /admin/pagos: lo que debe y lo que falta de cada jugador. */
export type PlayerFeeRow = {
  id: string;
  full_name: string;
  /** Primer nombre + primer apellido, para móvil en vertical. */
  short_name: string;
  team_name: string | null;
  audience: FeeAudience | null;
  obligations: FeeObligation[];
  /**
   * Exento de pagos esta temporada (`payment_exemptions`): sin obligaciones, deuda ni avisos, y
   * fuera de la matriz y del registro de cobros. Se conservan sus cobros anotados.
   */
  exempt?: boolean;
  /** Baja: no genera deuda. */
  inactive?: boolean;
  /** Cobros pagados de la temporada, para pintar método e historial por celda. */
  payments: PlayerPaymentFact[];
  /** Cobros anotados que no cierran ninguna línea (sin fee_code o cuota antigua sin mes). */
  unassigned: { count: number; total: number };
};

export function buildPlayerFeeRows({
  players,
  lines,
  paymentsByPlayer,
  season,
  today,
  exemptPlayerIds,
  waiversByPlayer,
  chargesByPlayer,
  justificationsByPlayer,
}: {
  players: readonly PaymentPlayer[];
  lines: readonly SeasonFeeLine[];
  paymentsByPlayer: ReadonlyMap<string, readonly PlayerPaymentFact[]>;
  season: SeasonId;
  today: Date;
  /** Jugadores exentos de la temporada (`payment_exemptions`). */
  exemptPlayerIds?: ReadonlySet<string>;
  /** Anulaciones de lo pendiente por jugador (`payment_waivers`). */
  waiversByPlayer?: ReadonlyMap<string, readonly FeeWaiverLike[]>;
  /** Cobros a grupos por jugador (`payment_charges`). */
  chargesByPlayer?: ReadonlyMap<string, readonly FeeChargeLike[]>;
  /** Cobros de más justificados por jugador. */
  justificationsByPlayer?: ReadonlyMap<string, readonly FeeWaiverLike[]>;
}): PlayerFeeRow[] {
  return players.map((player) => {
    const exempt = exemptPlayerIds?.has(player.id) ?? false;
    const categoryAudience = audienceForCategory(player.team?.category);
    const audience =
      categoryAudience === "base" && player.pays_as_senior ? "senior" : categoryAudience;
    const payments = paymentsByPlayer.get(player.id) ?? [];
    return {
      id: player.id,
      full_name: player.full_name,
      short_name: shortPlayerName(player),
      team_name: player.team?.name ?? null,
      audience,
      exempt,
      inactive: player.is_active === false,
      payments: [...payments],
      obligations:
        player.is_active === false || exempt
          ? []
          : computeObligations({
              season,
              audience,
              paysExtendedMonthly: player.pays_extended_monthly,
              lines,
              payments,
              today,
              waivers: waiversByPlayer?.get(player.id),
              charges: chargesByPlayer?.get(player.id),
              justifications: justificationsByPlayer?.get(player.id),
            }),
      unassigned: unassignedPaidPayments(payments, lines),
    };
  });
}
