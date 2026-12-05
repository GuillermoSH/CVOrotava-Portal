import { describe, expect, it } from "vitest";

import {
  applyPlayerFacets,
  matchesChecklistFilter,
  matchesChecklistGroups,
  parsePlayerListSearchParams,
  playerFilterStateToListFilters,
  serializePlayerListSearchParams,
} from "@/lib/roster/player-filters";
import type { PlayerListItem } from "@/lib/types/db";

function buildPlayer(overrides: Partial<PlayerListItem> = {}): PlayerListItem {
  return {
    id: "player-1",
    full_name: "Ana Pérez",
    first_name: "Ana",
    last_name: "Pérez",
    birth_date: "2012-01-01",
    team_id: null,
    user_id: null,
    season: "2026-27",
    is_active: true,
    gender: "female",
    dni: null,
    license_completed: true,
    spanish_license_completed: false,
    registration_papers_received: true,
    docs_delivered_to_family: true,
    docs_delivered_at: null,
    photo_taken: true,
    photo_consent: true,
    photo_path: null,
    in_whatsapp_group: true,
    medical_notes: null,
    clothing_size: null,
    address: null,
    address_street_type: null,
    address_street: null,
    address_number: null,
    address_door: null,
    address_postal_code: null,
    address_municipality: null,
    address_province: null,
    birth_country: null,
    nationality: null,
    pays_extended_monthly: false,
    team: null,
    primary_phone: null,
    primary_email: null,
    ...overrides,
  };
}

describe("matchesChecklistFilter — license_blocked", () => {
  it("matches a player missing the license due to missing papers", () => {
    const player = buildPlayer({ license_completed: false, registration_papers_received: false });
    expect(matchesChecklistFilter(player, "license_blocked")).toBe(true);
  });

  it("matches a player missing the license due to missing photo", () => {
    const player = buildPlayer({ license_completed: false, photo_taken: false });
    expect(matchesChecklistFilter(player, "license_blocked")).toBe(true);
  });

  it("does not match a player missing the license for another reason (papers/photo already done)", () => {
    const player = buildPlayer({
      license_completed: false,
      registration_papers_received: true,
      photo_taken: true,
    });
    expect(matchesChecklistFilter(player, "license_blocked")).toBe(false);
  });

  it("does not match a player whose license is already done", () => {
    const player = buildPlayer({
      license_completed: true,
      registration_papers_received: false,
      photo_taken: false,
    });
    expect(matchesChecklistFilter(player, "license_blocked")).toBe(false);
  });
});

describe("matchesChecklistFilter — no_photo_consent", () => {
  it("matches a player who does not authorize public photos", () => {
    const player = buildPlayer({ photo_consent: false });
    expect(matchesChecklistFilter(player, "no_photo_consent")).toBe(true);
  });

  it("does not match a player who authorizes public photos", () => {
    const player = buildPlayer({ photo_consent: true });
    expect(matchesChecklistFilter(player, "no_photo_consent")).toBe(false);
  });
});

describe("matchesChecklistFilter — missing_matricula", () => {
  it("matches a player absent from the paid-matrícula set", () => {
    const player = buildPlayer({ id: "p1" });
    expect(
      matchesChecklistFilter(player, "missing_matricula", {
        matriculaPaidPlayerIds: new Set(["p2"]),
      }),
    ).toBe(true);
  });

  it("does not match a player present in the paid-matrícula set", () => {
    const player = buildPlayer({ id: "p1" });
    expect(
      matchesChecklistFilter(player, "missing_matricula", {
        matriculaPaidPlayerIds: new Set(["p1", "p2"]),
      }),
    ).toBe(false);
  });

  it("treats every player as missing when no context is given", () => {
    const player = buildPlayer({ id: "p1" });
    expect(matchesChecklistFilter(player, "missing_matricula")).toBe(true);
  });
});

describe("matchesChecklistFilter — has_notes", () => {
  it("matches a player with at least one note", () => {
    const player = buildPlayer({ id: "p1" });
    expect(
      matchesChecklistFilter(player, "has_notes", { notedPlayerIds: new Set(["p1"]) }),
    ).toBe(true);
  });

  it("does not match a player without notes", () => {
    const player = buildPlayer({ id: "p1" });
    expect(
      matchesChecklistFilter(player, "has_notes", { notedPlayerIds: new Set(["p2"]) }),
    ).toBe(false);
  });

  it("matches nobody when no context is given", () => {
    const player = buildPlayer({ id: "p1" });
    expect(matchesChecklistFilter(player, "has_notes")).toBe(false);
  });
});

describe("matchesChecklistFilter — has_incidents", () => {
  it("matches only players in the incident set", () => {
    const player = buildPlayer({ id: "p1" });
    const context = { notedPlayerIds: new Set(["p1"]), incidentPlayerIds: new Set(["p2"]) };
    expect(matchesChecklistFilter(player, "has_incidents", context)).toBe(false);
    expect(matchesChecklistFilter(buildPlayer({ id: "p2" }), "has_incidents", context)).toBe(true);
  });
});

describe("checklist groups", () => {
  it("ANDs across groups and ORs within a group", () => {
    const player = buildPlayer({ photo_consent: false, in_whatsapp_group: true });
    // Fotos: no autoriza (sí) · Anotaciones: con anotaciones o incidencias (sí) → pasa
    expect(
      matchesChecklistGroups(player, [["no_photo_consent"], ["has_notes", "has_incidents"]], {
        incidentPlayerIds: new Set([player.id]),
      }),
    ).toBe(true);
    // Fotos (sí) y WhatsApp: fuera del grupo (no) → no pasa
    expect(matchesChecklistGroups(player, [["no_photo_consent"], ["missing_whatsapp"]])).toBe(false);
  });

  it("filters incomplete alta and missing spanish licence", () => {
    const player = buildPlayer({ spanish_license_completed: false });
    expect(matchesChecklistFilter(player, "incomplete")).toBe(true);
    expect(matchesChecklistFilter(player, "complete")).toBe(false);
    expect(matchesChecklistFilter(player, "missing_spanish_license")).toBe(true);
  });

  it("only accepts each group's own values and round-trips through the URL", () => {
    const state = parsePlayerListSearchParams(
      new URLSearchParams("alta=incomplete&whatsapp=missing_whatsapp&photo=complete"),
    );
    // `complete` no es de Fotos: se descarta en ese parámetro.
    expect(playerFilterStateToListFilters(state).checklistGroups).toEqual([
      ["incomplete"],
      ["missing_whatsapp"],
    ]);
    expect(serializePlayerListSearchParams(state).toString()).toBe(
      "alta=incomplete&whatsapp=missing_whatsapp",
    );
  });

  it("maps legacy ?checklist= links (dashboard) to their group", () => {
    const state = parsePlayerListSearchParams(
      new URLSearchParams("checklist=no_photo_consent,missing_spanish_license"),
    );
    expect(state.facets.map((f) => `${f.key}:${f.value}`)).toEqual([
      "photo:no_photo_consent",
      "checklist:missing_spanish_license",
    ]);
  });
});

describe("status filter", () => {
  it("«Solo bajas» keeps only inactive players and round-trips through the URL", () => {
    const state = parsePlayerListSearchParams(new URLSearchParams("status=inactive"));
    expect(state.statusFilter).toBe("inactive");
    expect(serializePlayerListSearchParams(state).toString()).toBe("status=inactive");

    const active = buildPlayer({ id: "a", is_active: true });
    const inactive = buildPlayer({ id: "b", is_active: false });
    expect(applyPlayerFacets([active, inactive], state).map((p) => p.id)).toEqual(["b"]);
  });

  it("ignores unknown status values", () => {
    expect(parsePlayerListSearchParams(new URLSearchParams("status=foo")).statusFilter).toBe("active");
  });
});
