/**
 * Copia de comprobación de jugadores, pagos y ropa antes y después de una migración.
 * Solo lee la base de datos. Escribe fuera del repositorio porque son datos de menores.
 *
 *   node --env-file=.env.local scripts/db-snapshot.mjs export [carpeta]
 *   node scripts/db-snapshot.mjs compare <carpeta-antes> <carpeta-despues>
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { createClient } from "@supabase/supabase-js";

const TABLES = [
  "personas",
  "players",
  "player_contacts",
  "player_guardians",
  "player_clothing_sizes",
  "player_notes",
  "coaches",
  "coach_notes",
  "payments",
  "payment_waivers",
  "season_fee_lines",
  "clothing_stock_movements",
  "clothing_inventory_lots",
  "clothing_planned_deliveries",
];

/** Columnas que cambian solas con cualquier edición: no indican pérdida de datos. */
const IGNORED_ON_COMPARE = new Set(["updated_at"]);

const PAGE = 1000;

/** Tablas sin `id`: columnas que identifican cada fila. */
const KEYS = { player_clothing_sizes: ["player_id", "category"] };

const rowKey = (table, row) => (KEYS[table] ?? ["id"]).map((column) => row[column]).join("/");

function csvCell(value) {
  if (value === null || value === undefined) return "";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function writeCsv(path, rows) {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const lines = [columns, ...rows.map((row) => columns.map((column) => row[column]))];
  // BOM para que Excel lea bien las tildes.
  writeFileSync(path, `﻿${lines.map((line) => line.map(csvCell).join(",")).join("\n")}\n`, {
    mode: 0o600,
  });
}

async function readTable(db, table) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    let query = db.from(table).select("*", { count: "exact" });
    for (const column of KEYS[table] ?? ["id"]) query = query.order(column);
    const { data, error, count } = await query.range(from, from + PAGE - 1);
    if (error) {
      if (error.code === "42P01" || error.code === "PGRST205") return null; // sin la tabla
      throw new Error(`${table}: ${error.message}`);
    }
    rows.push(...data);
    if (data.length < PAGE) {
      if (rows.length !== count) throw new Error(`${table}: leídas ${rows.length} filas de ${count}`);
      return rows;
    }
  }
}

/** Una línea por ficha de jugador con sus totales de pagos y ropa. */
function summaryByPlayer({ players = [], payments = [], clothing_stock_movements: moves = [] }) {
  const line = (player) => {
    const id = player?.id ?? null;
    const paid = payments.filter((row) => (row.player_id ?? null) === id);
    const own = moves.filter((row) => (row.player_id ?? null) === id);
    const garments = (kind) =>
      own.filter((row) => row.kind === kind).reduce((sum, row) => sum + Number(row.quantity), 0);
    return {
      player_id: id ?? "",
      nombre: player?.full_name ?? "(sin ficha de jugador)",
      dni: player?.dni ?? "",
      temporada: player?.season ?? "",
      activo: player?.is_active ?? "",
      pagos: paid.length,
      importe: paid.reduce((sum, row) => sum + Number(row.amount ?? 0), 0).toFixed(2),
      prendas_entregadas: garments("delivery"),
      prendas_devueltas: garments("return"),
    };
  };
  return [...players.map(line), line(null)];
}

async function exportSnapshot(target) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Faltan las variables de Supabase (usa --env-file=.env.local)");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
  const dir = target ?? join(homedir(), "cvorotava-export", stamp);
  mkdirSync(dir, { recursive: true, mode: 0o700 });

  const data = {};
  for (const table of TABLES) {
    const rows = await readTable(db, table);
    if (!rows) {
      console.log(`${table}: no existe todavía`);
      continue;
    }
    data[table] = rows;
    writeCsv(join(dir, `${table}.csv`), rows);
    console.log(`${table}: ${rows.length} filas`);
  }
  writeCsv(join(dir, "resumen-por-jugador.csv"), summaryByPlayer(data));
  writeFileSync(join(dir, "snapshot.json"), JSON.stringify(data), { mode: 0o600 });
  console.log(`\nGuardado en ${dir}`);
}

/** Falla si alguna fila de antes ya no está o tiene otro valor en una columna que ya existía. */
function compareSnapshots(beforeDir, afterDir) {
  const read = (dir) => JSON.parse(readFileSync(join(dir, "snapshot.json"), "utf8"));
  const before = read(beforeDir);
  const after = read(afterDir);
  let problems = 0;

  for (const [table, rows] of Object.entries(before)) {
    const current = new Map((after[table] ?? []).map((row) => [rowKey(table, row), row]));
    const missing = [];
    const changed = [];
    for (const row of rows) {
      const now = current.get(rowKey(table, row));
      if (!now) {
        missing.push(rowKey(table, row));
        continue;
      }
      const columns = Object.keys(row).filter(
        (column) =>
          !IGNORED_ON_COMPARE.has(column) &&
          JSON.stringify(row[column]) !== JSON.stringify(now[column]),
      );
      if (columns.length > 0) changed.push(`${rowKey(table, row)} (${columns.join(", ")})`);
    }
    problems += missing.length + changed.length;
    const added = (after[table]?.length ?? 0) - (rows.length - missing.length);
    console.log(
      `${table}: antes ${rows.length}, faltan ${missing.length}, cambiadas ${changed.length}, nuevas ${added}`,
    );
    for (const id of missing.slice(0, 20)) console.log(`  falta ${id}`);
    for (const id of changed.slice(0, 20)) console.log(`  cambiada ${id}`);
  }
  process.exitCode = problems > 0 ? 1 : 0;
}

const [command, first, second] = process.argv.slice(2);
if (command === "export") await exportSnapshot(first);
else if (command === "compare" && first && second) compareSnapshots(first, second);
else {
  console.error("Uso: db-snapshot.mjs export [carpeta] | compare <antes> <después>");
  process.exitCode = 1;
}
