import { dbErrorMessage } from "@/lib/clothing/repository/helpers";
import { formatPlayerAddress } from "@/lib/roster/address";
import { isSpanishNationality } from "@/lib/roster/document";
import {
  mapPlayerContact,
  mapPlayerListItem,
  mapPlayerWithTeam,
  type PlayerRow,
} from "@/lib/roster/mappers";
import type { PlayerGarmentSizes } from "@/lib/roster/garment-sizes";
import { omitPreservedFields } from "@/lib/roster/player-update";
import { getPlayerGarmentSizes, replacePlayerGarmentSizes } from "@/lib/roster/repository/garment-sizes";
import { appliesExtendedMonthlyFee } from "@/lib/roster/constants";
import {
  docsDeliveredInputToIso,
  type PlayerBulkField,
  type PlayerListToggleField,
} from "@/lib/roster/onboarding";
import {
  matchesChecklistGroups,
  type ChecklistFilter,
  type ChecklistGroups,
  type PlayerFilterContext,
  type PlayerSortDir,
  type PlayerStatusFilter,
} from "@/lib/roster/player-filters";
import type { RosterDb } from "@/lib/roster/repository/client";
import { idSearchKeys, looksLikeIdSearch, matchesIdSearch } from "@/lib/roster/player-search";
import { getCurrentSeason } from "@/lib/season";
import { normalizeSearchText } from "@/lib/text/search";
import type {
  PlayerContact,
  PlayerListItem,
  PlayerWithDetails,
  PlayerWithTeam,
} from "@/lib/types/db";

/** Ficha completa — create/update/detalle. */
const PLAYER_DETAIL_SELECT =
  "id, full_name, first_name, last_name, birth_date, team_id, user_id, season, is_active, gender, dni, license_completed, spanish_license_completed, registration_papers_received, docs_delivered_to_family, docs_delivered_at, photo_taken, photo_consent, photo_path, in_whatsapp_group, medical_notes, clothing_size, address, address_street_type, address_street, address_number, address_door, address_postal_code, address_municipality, address_province, birth_country, nationality, pays_extended_monthly, pays_as_senior, jersey_number, created_at, updated_at, team:teams(id, name, category, gender, season)";

/** Listado admin — sin medical/nationality/photo_path/etc. */
const PLAYER_LIST_SELECT =
  "id, full_name, first_name, last_name, birth_date, team_id, season, is_active, gender, dni, license_completed, spanish_license_completed, registration_papers_received, docs_delivered_to_family, docs_delivered_at, photo_taken, photo_consent, photo_path, in_whatsapp_group, pays_extended_monthly, pays_as_senior, jersey_number, address_street_type, address_street, address_number, address_door, address_postal_code, address_municipality, address_province, birth_country, team:teams(id, name, category, gender, season)";

/** Contactos embebidos: teléfono/email principal sin una segunda consulta. */
const CONTACTS_EMBED = "contacts:player_contacts(phone, email, is_primary)";

export type ListPlayersPageFilters = {
  query?: string;
  statusFilter?: PlayerStatusFilter;
  /** Cada lista se combina con «o»; entre grupos, con «y». */
  categories?: string[];
  genders?: string[];
  teamIds?: string[];
  unassigned?: boolean;
  /** Sin agrupar: un solo grupo («o» entre todos). */
  checklists?: ChecklistFilter[];
  /** Por grupos: «y» entre grupos, «o» dentro de cada uno. Tiene prioridad sobre `checklists`. */
  checklistGroups?: ChecklistGroups;
};

function checklistGroupsOf(filters: ListPlayersPageFilters): ChecklistGroups {
  if (filters.checklistGroups) return filters.checklistGroups.filter((g) => g.length > 0);
  return filters.checklists?.length ? [filters.checklists] : [];
}

export type ListPlayersPageInput = {
  season?: string;
  page?: number;
  pageSize?: number;
  sortDir?: PlayerSortDir;
  filters?: ListPlayersPageFilters;
  context?: PlayerFilterContext;
};

export type ListPlayersPageResult = {
  players: PlayerListItem[];
  total: number;
  page: number;
  pageSize: number;
};

const CHECKLIST_SQL_FILTERS: Partial<
  Record<ChecklistFilter, { column: string; value: boolean } | { complete: true } | { licenseBlocked: true }>
> = {
  missing_papers: { column: "registration_papers_received", value: false },
  missing_docs: { column: "docs_delivered_to_family", value: false },
  missing_photo: { column: "photo_taken", value: false },
  no_photo_consent: { column: "photo_consent", value: false },
  missing_license: { column: "license_completed", value: false },
  missing_spanish_license: { column: "spanish_license_completed", value: false },
  missing_whatsapp: { column: "in_whatsapp_group", value: false },
  complete: { complete: true },
  license_blocked: { licenseBlocked: true },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function checklistNeedsPostFilter(checklist: ChecklistFilter | undefined): boolean {
  return (
    checklist === "incomplete_profile" ||
    checklist === "missing_matricula" ||
    checklist === "has_notes" ||
    checklist === "has_incidents"
  );
}

/** Grupo con un solo valor que tiene columna directa: se resuelve en SQL. */
function sqlChecklistOf(group: ChecklistFilter[]): ChecklistFilter | null {
  if (group.length !== 1 || checklistNeedsPostFilter(group[0])) return null;
  return CHECKLIST_SQL_FILTERS[group[0]] ? group[0] : null;
}

/** Algún grupo con varios valores o sin columna directa: se filtra en memoria. */
function checklistNeedsInMemory(groups: ChecklistGroups): boolean {
  return groups.some((group) => sqlChecklistOf(group) === null);
}

function needsInMemoryPaging(filters: ListPlayersPageFilters): boolean {
  return (
    checklistNeedsInMemory(checklistGroupsOf(filters)) ||
    (filters.genders?.length ?? 0) > 0 ||
    // Teléfono/DNI: «empieza por» sobre contactos y documento (sin tope de ids en la URL).
    looksLikeIdSearch(filters.query ?? "")
  );
}

export type PlayerContactInput = {
  full_name: string;
  relationship: PlayerContact["relationship"];
  phone?: string | null;
  email?: string | null;
  is_primary?: boolean;
};

export type PlayerWriteInput = {
  first_name: string;
  last_name: string;
  birth_date?: string | null;
  dni?: string | null;
  team_id?: string | null;
  gender?: "male" | "female" | null;
  season: string;
  license_completed?: boolean;
  spanish_license_completed?: boolean;
  registration_papers_received?: boolean;
  docs_delivered_to_family?: boolean;
  docs_delivered_at?: string | null;
  photo_taken?: boolean;
  photo_consent?: boolean;
  in_whatsapp_group?: boolean;
  medical_notes?: string | null;
  clothing_size?: string | null;
  address?: string | null;
  address_street_type?: string | null;
  address_street?: string | null;
  address_number?: string | null;
  address_door?: string | null;
  address_postal_code?: string | null;
  address_municipality?: string | null;
  address_province?: string | null;
  birth_country?: string | null;
  nationality?: string | null;
  pays_extended_monthly?: boolean;
  pays_as_senior?: boolean;
  jersey_number?: number | null;
  /** Si viene, deja exactamente esas tallas por prenda; si no, no toca las existentes. */
  garment_sizes?: PlayerGarmentSizes;
  is_active?: boolean;
  contacts?: PlayerContactInput[];
};

function listSelect(filters: ListPlayersPageFilters): string {
  const needsTeamInner = (filters.categories?.length ?? 0) > 0;
  const teamEmbed = needsTeamInner
    ? "team:teams!inner(id, name, category, gender, season)"
    : "team:teams(id, name, category, gender, season)";
  return `${PLAYER_LIST_SELECT.replace(
    "team:teams(id, name, category, gender, season)",
    teamEmbed,
  )}, ${CONTACTS_EMBED}`;
}

/**
 * Jugadores de la temporada cuyo DNI o algún teléfono de contacto contiene la búsqueda,
 * comparando solo dígitos/letras (el formato guardado varía: espacios, guiones, +34…).
 */
async function findPlayerIdsByIdSearch(
  db: RosterDb,
  season: string,
  query: string | undefined,
): Promise<Set<string>> {
  const keys = idSearchKeys(query?.trim() ?? "");
  if (!keys.phone && !keys.document) return new Set();

  const [byDocument, byPhone] = await Promise.all([
    keys.document
      ? db.from("players").select("id, dni").eq("season", season).not("dni", "is", null)
      : null,
    keys.phone
      ? db
          .from("player_contacts")
          .select("player_id, phone, player:players!inner(season)")
          .eq("player.season", season)
          .not("phone", "is", null)
      : null,
  ]);
  if (byDocument?.error) throw new Error(dbErrorMessage(byDocument.error));
  if (byPhone?.error) throw new Error(dbErrorMessage(byPhone.error));

  const ids = new Set<string>();
  for (const row of (byDocument?.data ?? []) as { id: string; dni: string | null }[]) {
    if (matchesIdSearch({ phone: null, document: keys.document }, { dni: row.dni })) ids.add(row.id);
  }
  for (const row of (byPhone?.data ?? []) as { player_id: string; phone: string | null }[]) {
    if (matchesIdSearch({ phone: keys.phone, document: null }, { phones: [row.phone] })) {
      ids.add(row.player_id);
    }
  }
  return ids;
}

function applyListFilters(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query: any,
  season: string,
  filters: ListPlayersPageFilters,
) {
  let q = query.eq("season", season);

  if (filters.statusFilter === "inactive") {
    q = q.eq("is_active", false);
  } else if (filters.statusFilter !== "all") {
    q = q.eq("is_active", true);
  }

  // Los ids acaban dentro de un filtro `or(...)`: solo uuids.
  const teamIds = (filters.teamIds ?? []).filter((id) => UUID_RE.test(id));
  if (filters.unassigned && teamIds.length > 0) {
    q = q.or(`team_id.is.null,team_id.in.(${teamIds.join(",")})`);
  } else if (filters.unassigned) {
    q = q.is("team_id", null);
  } else if (teamIds.length > 0) {
    q = q.in("team_id", teamIds);
  }

  if (filters.categories?.length) {
    q = q.in("team.category", filters.categories);
  }

  // Género (efectivo: jugador o equipo) se refina en memoria.

  // Los grupos de un solo valor con columna directa van en SQL (en memoria se vuelven a mirar
  // todos, así que aplicar estos aquí solo reduce filas).
  for (const group of checklistGroupsOf(filters)) {
    const checklist = sqlChecklistOf(group);
    if (!checklist) continue;
    const sqlFilter = CHECKLIST_SQL_FILTERS[checklist];
    if (sqlFilter && "column" in sqlFilter) {
      q = q.eq(sqlFilter.column, sqlFilter.value);
    } else if (sqlFilter && "complete" in sqlFilter) {
      q = q
        .eq("docs_delivered_to_family", true)
        .eq("registration_papers_received", true)
        .eq("photo_taken", true)
        .eq("license_completed", true)
        .eq("spanish_license_completed", true);
    } else if (sqlFilter && "licenseBlocked" in sqlFilter) {
      q = q
        .eq("license_completed", false)
        .or("registration_papers_received.eq.false,photo_taken.eq.false");
    }
  }

  const search = filters.query?.trim();
  if (search) {
    // `search_text` = nombre + apellidos + DNI sin tildes y en minúsculas (columna generada).
    const escaped = normalizeSearchText(search)
      .replace(/[%_,.()]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    // Con dígitos es teléfono o DNI: se filtra en memoria por el principio (`listPlayersPage`);
    // `search_text` también lleva el DNI y con «contiene» sacaría números intermedios.
    if (!looksLikeIdSearch(search) && escaped) {
      q = q.ilike("search_text", `%${escaped}%`);
    }
  }

  return q;
}

export async function listPlayers(
  db: RosterDb,
  season: string = getCurrentSeason(),
): Promise<PlayerWithTeam[]> {
  const { data, error } = await db
    .from("players")
    .select(PLAYER_LIST_SELECT)
    .eq("season", season)
    .order("first_name", { ascending: true })
    .order("last_name", { ascending: true });

  if (error) throw new Error(dbErrorMessage(error));
  return (data ?? []).map((row) => mapPlayerWithTeam(row as PlayerRow));
}

export async function listPlayersWithPrimaryPhone(
  db: RosterDb,
  season: string = getCurrentSeason(),
): Promise<PlayerListItem[]> {
  const { data, error } = await db
    .from("players")
    .select(`${PLAYER_LIST_SELECT}, ${CONTACTS_EMBED}`)
    .eq("season", season)
    .order("first_name", { ascending: true })
    .order("last_name", { ascending: true });

  if (error) throw new Error(dbErrorMessage(error));
  return ((data ?? []) as unknown as PlayerRow[]).map((row) => mapPlayerListItem(row));
}

/**
 * Página de listado admin: select ligero + filtros/orden/rango en Supabase.
 * Facetas `incomplete_profile` / `missing_matricula` / `has_notes` / `has_incidents` se post-filtran
 * en memoria.
 */
export async function listPlayersPage(
  db: RosterDb,
  input: ListPlayersPageInput = {},
): Promise<ListPlayersPageResult> {
  const season = input.season ?? getCurrentSeason();
  const sortDir = input.sortDir ?? "asc";
  const ascending = sortDir === "asc";
  const filters: ListPlayersPageFilters = input.filters ?? {};
  const pageSizeRaw = input.pageSize ?? 50;
  const pageSize = pageSizeRaw === 0 ? 0 : Math.min(Math.max(pageSizeRaw, 1), 200);
  const page = Math.max(input.page ?? 1, 1);
  const inMemory = needsInMemoryPaging(filters) || pageSize === 0;
  const select = listSelect(filters);

  if (!inMemory) {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const { data, error, count } = await applyListFilters(
      db.from("players").select(select, { count: "exact" }),
      season,
      filters,
    )
      .order("first_name", { ascending })
      .order("last_name", { ascending })
      .order("id", { ascending: true })
      .range(from, to);
    if (error) throw new Error(dbErrorMessage(error));
    const players = ((data ?? []) as PlayerRow[]).map((row) => mapPlayerListItem(row));
    return {
      players,
      total: count ?? players.length,
      page,
      pageSize,
    };
  }

  // "Todos", género m/f, o facetas que requieren post-filtro.
  const { data, error } = await applyListFilters(
    db.from("players").select(select),
    season,
    filters,
  )
    .order("first_name", { ascending })
    .order("last_name", { ascending })
    .order("id", { ascending: true });

  if (error) throw new Error(dbErrorMessage(error));
  let players = ((data ?? []) as PlayerRow[]).map((row) => mapPlayerListItem(row));

  const checklistGroups = checklistGroupsOf(filters);
  if (checklistNeedsInMemory(checklistGroups)) {
    players = players.filter((player) =>
      matchesChecklistGroups(player, checklistGroups, input.context),
    );
  }

  if (filters.genders?.length) {
    const genders = filters.genders;
    players = players.filter((player) => {
      const effective = player.gender ?? player.team?.gender ?? null;
      return effective !== null && genders.includes(effective);
    });
  }

  if (looksLikeIdSearch(filters.query ?? "")) {
    const ids = await findPlayerIdsByIdSearch(db, season, filters.query);
    players = players.filter((player) => ids.has(player.id));
  }

  const total = players.length;
  if (pageSize === 0) {
    return { players, total, page: 1, pageSize: 0 };
  }

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  return {
    players: players.slice(start, start + pageSize),
    total,
    page: safePage,
    pageSize,
  };
}

/**
 * Orden de la lista (todas las páginas) solo con id y nombre, para las flechas de la ficha.
 * Select mínimo, sin contactos ni campos de trámites. Devuelve null si el filtro necesita
 * post-filtrar en memoria (género / checklist): ahí hay que usar `listPlayersPage`.
 */
export async function listPlayerNavRows(
  db: RosterDb,
  input: Pick<ListPlayersPageInput, "season" | "sortDir" | "filters">,
): Promise<{ id: string; first_name: string; last_name: string; full_name: string }[] | null> {
  const filters: ListPlayersPageFilters = input.filters ?? {};
  if (needsInMemoryPaging(filters)) return null;

  const season = input.season ?? getCurrentSeason();
  const ascending = (input.sortDir ?? "asc") === "asc";
  // Mismo embed de equipo que la lista cuando se filtra por categoría (`team.category`).
  const needsTeam = (filters.categories?.length ?? 0) > 0;
  const select = `id, first_name, last_name, full_name${needsTeam ? ", team:teams!inner(category)" : ""}`;

  const { data, error } = await applyListFilters(
    db.from("players").select(select),
    season,
    filters,
  )
    .order("first_name", { ascending })
    .order("last_name", { ascending })
    .order("id", { ascending: true });

  if (error) throw new Error(dbErrorMessage(error));
  return (data ?? []) as { id: string; first_name: string; last_name: string; full_name: string }[];
}

export async function countInactivePlayers(
  db: RosterDb,
  season: string = getCurrentSeason(),
): Promise<number> {
  const { count, error } = await db
    .from("players")
    .select("id", { count: "exact", head: true })
    .eq("season", season)
    .eq("is_active", false);

  if (error) throw new Error(dbErrorMessage(error));
  return count ?? 0;
}

export async function listActivePlayers(
  db: RosterDb,
  season: string = getCurrentSeason(),
): Promise<PlayerWithTeam[]> {
  const { data, error } = await db
    .from("players")
    .select(PLAYER_DETAIL_SELECT)
    .eq("season", season)
    .eq("is_active", true)
    .order("first_name", { ascending: true })
    .order("last_name", { ascending: true });

  if (error) throw new Error(dbErrorMessage(error));
  return (data ?? []).map((row) => mapPlayerWithTeam(row as PlayerRow));
}

export async function listContactsForPlayers(
  db: RosterDb,
  playerIds: string[],
): Promise<PlayerContact[]> {
  if (playerIds.length === 0) return [];
  const { data, error } = await db
    .from("player_contacts")
    .select("id, player_id, full_name, relationship, phone, email, is_primary, portal_user_id, created_at")
    .in("player_id", playerIds)
    .order("is_primary", { ascending: false });

  if (error) throw new Error(dbErrorMessage(error));
  return (data ?? []).map(mapPlayerContact);
}

/** Pares id/nombre/user_id para un lote de jugadores (p.ej. registro de pagos en bloque). */
export async function listPlayerUserIds(
  db: RosterDb,
  ids: string[],
): Promise<{ id: string; full_name: string; user_id: string | null }[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db
    .from("players")
    .select("id, full_name, user_id")
    .in("id", ids);

  if (error) throw new Error(dbErrorMessage(error));
  return data ?? [];
}

export async function getPlayerById(
  db: RosterDb,
  id: string,
): Promise<PlayerWithDetails | null> {
  // Jugador y contactos en paralelo: un viaje a la base de datos, no dos en serie.
  const [{ data, error }, contacts, garment_sizes] = await Promise.all([
    db.from("players").select(PLAYER_DETAIL_SELECT).eq("id", id).maybeSingle(),
    listContactsForPlayers(db, [id]),
    getPlayerGarmentSizes(db, id),
  ]);

  if (error) throw new Error(dbErrorMessage(error));
  if (!data) return null;

  return { ...mapPlayerWithTeam(data as PlayerRow), contacts, garment_sizes };
}

/** Ficha completa + contactos para exportación / lotes (misma temporada). */
export async function listPlayersWithDetailsByIds(
  db: RosterDb,
  ids: string[],
  season: string = getCurrentSeason(),
): Promise<PlayerWithDetails[]> {
  if (ids.length === 0) return [];

  const { data, error } = await db
    .from("players")
    .select(PLAYER_DETAIL_SELECT)
    .eq("season", season)
    .in("id", ids)
    .order("first_name", { ascending: true })
    .order("last_name", { ascending: true })
    .order("id", { ascending: true });

  if (error) throw new Error(dbErrorMessage(error));
  const players = (data ?? []).map((row) => mapPlayerWithTeam(row as PlayerRow));
  const contacts = await listContactsForPlayers(
    db,
    players.map((player) => player.id),
  );

  return players.map((player) => ({
    ...player,
    contacts: contacts.filter((contact) => contact.player_id === player.id),
  }));
}

async function replaceContacts(
  db: RosterDb,
  playerId: string,
  contacts: PlayerContactInput[],
): Promise<void> {
  const { error: deleteError } = await db.from("player_contacts").delete().eq("player_id", playerId);
  if (deleteError) throw new Error(dbErrorMessage(deleteError));
  if (contacts.length === 0) return;

  const rows = contacts.map((contact, index) => ({
    player_id: playerId,
    full_name: contact.full_name,
    relationship: contact.relationship,
    phone: contact.phone?.trim() || null,
    email: contact.email?.trim() || null,
    is_primary: contact.is_primary ?? index === 0,
  }));

  if (!rows.some((row) => row.is_primary) && rows[0]) {
    rows[0].is_primary = true;
  }

  const { error } = await db.from("player_contacts").insert(rows);
  if (!error) return;

  const message = dbErrorMessage(error);
  // Remote DBs that ran the ficha migration before `jugador` existed still reject
  // that parentesco. Store the adult as `otro` so the ficha can be saved; the
  // form already treats mayores de edad by birth date, not by this value.
  if (
    /player_contacts_relationship_chk/i.test(message) &&
    rows.some((row) => row.relationship === "jugador")
  ) {
    const fallbackRows = rows.map((row) =>
      row.relationship === "jugador" ? { ...row, relationship: "otro" as const } : row,
    );
    const retry = await db.from("player_contacts").insert(fallbackRows);
    if (retry.error) throw new Error(dbErrorMessage(retry.error));
    return;
  }

  throw new Error(message);
}

function resolveDocsDeliveredAt(input: PlayerWriteInput): string | null {
  if (!input.docs_delivered_to_family) return null;
  if (input.docs_delivered_at == null || !String(input.docs_delivered_at).trim()) {
    // null/vacío explícito: no inventar fecha (p. ej. import federación)
    return null;
  }
  const value = input.docs_delivered_at.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return docsDeliveredInputToIso(value);
  if (!Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  return null;
}

function playerInsert(input: PlayerWriteInput) {
  return {
    first_name: input.first_name,
    last_name: input.last_name,
    full_name: `${input.first_name} ${input.last_name}`.trim(),
    birth_date: input.birth_date || null,
    dni: input.dni?.trim() || null,
    team_id: input.team_id || null,
    gender: input.gender === "male" || input.gender === "female" ? input.gender : null,
    season: input.season,
    license_completed: input.license_completed ?? false,
    spanish_license_completed: input.spanish_license_completed ?? false,
    registration_papers_received: input.registration_papers_received ?? false,
    docs_delivered_to_family: input.docs_delivered_to_family ?? false,
    docs_delivered_at: resolveDocsDeliveredAt(input),
    photo_taken: input.photo_taken ?? false,
    photo_consent: input.photo_consent ?? false,
    in_whatsapp_group: input.in_whatsapp_group ?? false,
    medical_notes: input.medical_notes?.trim() || null,
    clothing_size: input.clothing_size || null,
    address: formatPlayerAddress({
      street_type: input.address_street_type,
      street: input.address_street,
      number: input.address_number,
      door: input.address_door,
      postal_code: input.address_postal_code,
      municipality: input.address_municipality,
      province: input.address_province,
      fallback: input.address,
    }),
    address_street_type: input.address_street_type?.trim() || null,
    address_street: input.address_street?.trim() || null,
    address_number: input.address_number?.trim() || null,
    address_door: input.address_door?.trim() || null,
    address_postal_code: input.address_postal_code?.trim() || null,
    address_municipality: input.address_municipality?.trim() || null,
    address_province: input.address_province?.trim() || null,
    birth_country: input.birth_country?.trim() || null,
    nationality:
      input.nationality?.trim() && !isSpanishNationality(input.nationality)
        ? input.nationality.trim()
        : null,
    pays_extended_monthly: input.pays_extended_monthly ?? false,
    pays_as_senior: input.pays_as_senior ?? false,
    jersey_number: input.jersey_number ?? null,
    is_active: input.is_active ?? true,
  };
}

export async function createPlayer(db: RosterDb, input: PlayerWriteInput): Promise<PlayerWithDetails> {
  const { data, error } = await db
    .from("players")
    .insert(playerInsert(input))
    .select("id")
    .single();

  if (error) throw new Error(dbErrorMessage(error));
  await replaceContacts(db, data.id, input.contacts ?? []);
  if (input.garment_sizes !== undefined) {
    await replacePlayerGarmentSizes(db, data.id, input.garment_sizes);
  }
  const player = await getPlayerById(db, data.id);
  if (!player) throw new Error("No se pudo leer el jugador creado");
  return player;
}

export async function updatePlayer(
  db: RosterDb,
  id: string,
  input: PlayerWriteInput,
  options: { preserve?: readonly string[] } = {},
): Promise<PlayerWithDetails> {
  const patch = omitPreservedFields(playerInsert(input), options.preserve);
  const { error } = await db.from("players").update(patch).eq("id", id);
  if (error) throw new Error(dbErrorMessage(error));
  await replaceContacts(db, id, input.contacts ?? []);
  if (input.garment_sizes !== undefined) {
    await replacePlayerGarmentSizes(db, id, input.garment_sizes);
  }
  const player = await getPlayerById(db, id);
  if (!player) throw new Error("Jugador no encontrado");
  return player;
}

export async function setPlayerActive(
  db: RosterDb,
  id: string,
  isActive: boolean,
): Promise<void> {
  const { error } = await db.from("players").update({ is_active: isActive }).eq("id", id);
  if (error) throw new Error(dbErrorMessage(error));
}

const ACTIVE_CHUNK = 200;

export async function bulkSetPlayersActive(
  db: RosterDb,
  playerIds: string[],
  isActive: boolean,
): Promise<number> {
  const uniqueIds = [...new Set(playerIds)];
  if (uniqueIds.length === 0) return 0;

  for (let i = 0; i < uniqueIds.length; i += ACTIVE_CHUNK) {
    const chunk = uniqueIds.slice(i, i + ACTIVE_CHUNK);
    const { error } = await db
      .from("players")
      .update({ is_active: isActive })
      .in("id", chunk);
    if (error) throw new Error(dbErrorMessage(error));
  }

  return uniqueIds.length;
}

export async function bulkSetPlayersTeam(
  db: RosterDb,
  playerIds: string[],
  teamId: string | null,
): Promise<number> {
  const uniqueIds = [...new Set(playerIds)];
  if (uniqueIds.length === 0) return 0;

  for (let i = 0; i < uniqueIds.length; i += ACTIVE_CHUNK) {
    const chunk = uniqueIds.slice(i, i + ACTIVE_CHUNK);
    const { error } = await db
      .from("players")
      .update({ team_id: teamId })
      .in("id", chunk);
    if (error) throw new Error(dbErrorMessage(error));
  }

  return uniqueIds.length;
}

/**
 * Hard-delete roster players (admin). Cleans guardians first; contacts cascade;
 * payments / clothing movements keep history with player_id null.
 * Caller should remove Storage photos when possible.
 */
export async function deletePlayers(
  db: RosterDb,
  playerIds: string[],
): Promise<{ deleted: number; photoPaths: string[] }> {
  const uniqueIds = [...new Set(playerIds)];
  if (uniqueIds.length === 0) return { deleted: 0, photoPaths: [] };

  const photoPaths: string[] = [];
  for (let i = 0; i < uniqueIds.length; i += ACTIVE_CHUNK) {
    const chunk = uniqueIds.slice(i, i + ACTIVE_CHUNK);

    const { data: rows, error: selectError } = await db
      .from("players")
      .select("id, photo_path")
      .in("id", chunk);
    if (selectError) throw new Error(dbErrorMessage(selectError));

    for (const row of rows ?? []) {
      const path =
        typeof row.photo_path === "string" && row.photo_path.trim()
          ? row.photo_path.trim()
          : `${row.id}/avatar.webp`;
      photoPaths.push(path);
    }

    const { error: guardiansError } = await db
      .from("player_guardians")
      .delete()
      .in("player_id", chunk);
    if (guardiansError) throw new Error(dbErrorMessage(guardiansError));

    const { error: deleteError } = await db.from("players").delete().in("id", chunk);
    if (deleteError) throw new Error(dbErrorMessage(deleteError));
  }

  return { deleted: uniqueIds.length, photoPaths };
}

export async function updatePlayerChecklistField(
  db: RosterDb,
  id: string,
  field: PlayerListToggleField,
  value: boolean,
): Promise<void> {
  const patch: Record<string, boolean | string | null> = { [field]: value };
  if (field === "docs_delivered_to_family") {
    patch.docs_delivered_at = value ? new Date().toISOString() : null;
  }
  const { error } = await db.from("players").update(patch).eq("id", id);
  if (error) throw new Error(dbErrorMessage(error));
}

const CHECKLIST_CHUNK = 200;

export async function bulkUpdatePlayerChecklist(
  db: RosterDb,
  playerIds: string[],
  field: PlayerBulkField,
  value: boolean,
): Promise<number> {
  const uniqueIds = [...new Set(playerIds)];
  if (uniqueIds.length === 0) return 0;

  const patch: Record<string, boolean | string | null> = { [field]: value };
  if (field === "docs_delivered_to_family") {
    patch.docs_delivered_at = value ? new Date().toISOString() : null;
  }

  for (let i = 0; i < uniqueIds.length; i += CHECKLIST_CHUNK) {
    const chunk = uniqueIds.slice(i, i + CHECKLIST_CHUNK);
    const { error } = await db.from("players").update(patch).in("id", chunk);
    if (error) throw new Error(dbErrorMessage(error));
  }

  return uniqueIds.length;
}

/**
 * Cuota de varios jugadores: normal, ampliada (30 €) o como sénior. Ampliada y sénior solo
 * existen en categorías base: a los de sénior/aficionados (o sin equipo) no se les aplican y se
 * cuentan como omitidos. «Normal» se aplica a todos.
 */
export async function bulkSetPlayersFeeMode(
  db: RosterDb,
  playerIds: string[],
  mode: "standard" | "extended" | "senior",
): Promise<{ updated: number; skipped: number }> {
  const uniqueIds = [...new Set(playerIds)];
  if (uniqueIds.length === 0) return { updated: 0, skipped: 0 };

  let targetIds = uniqueIds;
  if (mode !== "standard") {
    const { data, error } = await db
      .from("players")
      .select("id, team:teams(category)")
      .in("id", uniqueIds);
    if (error) throw new Error(dbErrorMessage(error));
    targetIds = ((data ?? []) as { id: string; team: { category: string } | { category: string }[] | null }[])
      .filter((row) => {
        const team = Array.isArray(row.team) ? row.team[0] : row.team;
        return team != null && appliesExtendedMonthlyFee(team.category);
      })
      .map((row) => row.id);
  }

  const patch = { pays_extended_monthly: mode === "extended", pays_as_senior: mode === "senior" };
  for (let i = 0; i < targetIds.length; i += CHECKLIST_CHUNK) {
    const chunk = targetIds.slice(i, i + CHECKLIST_CHUNK);
    const { error } = await db.from("players").update(patch).in("id", chunk);
    if (error) throw new Error(dbErrorMessage(error));
  }

  return { updated: targetIds.length, skipped: uniqueIds.length - targetIds.length };
}

export async function createPlayers(
  db: RosterDb,
  inputs: PlayerWriteInput[],
): Promise<{ created: number; errors: { index: number; message: string }[] }> {
  const errors: { index: number; message: string }[] = [];
  let created = 0;

  for (const [index, input] of inputs.entries()) {
    try {
      await createPlayer(db, input);
      created += 1;
    } catch (error) {
      errors.push({
        index,
        message: error instanceof Error ? error.message : "No se pudo crear el jugador",
      });
    }
  }

  return { created, errors };
}

/** DNIs normalizados (mayúsculas, sin separadores) de la temporada. */
export async function listPlayerDnisForSeason(
  db: RosterDb,
  season: string = getCurrentSeason(),
): Promise<Set<string>> {
  const { data, error } = await db.from("players").select("dni").eq("season", season).not("dni", "is", null);

  if (error) throw new Error(dbErrorMessage(error));
  const set = new Set<string>();
  for (const row of data ?? []) {
    const dni = typeof row.dni === "string" ? row.dni.trim().toUpperCase().replace(/[\s.-]/g, "") : "";
    if (dni) set.add(dni);
  }
  return set;
}
