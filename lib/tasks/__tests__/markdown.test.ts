import { describe, expect, it } from "vitest";

import { applyFormat, parseBlocks, parseInline, stripMarkdown } from "@/lib/tasks/markdown";

describe("parseInline", () => {
  it("reconoce negrita, cursiva y código", () => {
    expect(parseInline("a **b** *c* `d`")).toEqual([
      { type: "text", text: "a " },
      { type: "bold", children: [{ type: "text", text: "b" }] },
      { type: "text", text: " " },
      { type: "italic", children: [{ type: "text", text: "c" }] },
      { type: "text", text: " " },
      { type: "code", text: "d" },
    ]);
  });

  it("solo admite enlaces http, https y mailto", () => {
    const bad = parseInline("[x](javascript:alert(1))");
    expect(bad.some((n) => n.type === "link")).toBe(false);
    const ok = parseInline("[web](https://club.es)");
    expect(ok).toEqual([{ type: "link", href: "https://club.es", children: [{ type: "text", text: "web" }] }]);
  });

  it("convierte una url suelta en enlace sin comerse el punto final", () => {
    expect(parseInline("ver https://club.es/a.")).toEqual([
      { type: "text", text: "ver " },
      { type: "link", href: "https://club.es/a", children: [{ type: "text", text: "https://club.es/a" }] },
      { type: "text", text: "." },
    ]);
  });

  it("no toma guiones bajos dentro de una palabra como cursiva", () => {
    expect(parseInline("usar snake_case_aqui")).toEqual([{ type: "text", text: "usar snake_case_aqui" }]);
  });
});

describe("parseBlocks", () => {
  it("separa párrafos y listas", () => {
    const blocks = parseBlocks("Intro\n\n- uno\n- dos\n\n1. a\n2. b");
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "list", "list"]);
    expect(blocks[1]).toMatchObject({ type: "list", ordered: false });
    expect(blocks[2]).toMatchObject({ type: "list", ordered: true });
    expect(blocks[1].type === "list" && blocks[1].items).toHaveLength(2);
  });

  it("no confunde **negrita** al inicio de línea con una viñeta", () => {
    expect(parseBlocks("**hola** mundo")[0].type).toBe("paragraph");
  });
});

describe("stripMarkdown", () => {
  it("deja texto plano en una línea", () => {
    expect(stripMarkdown("Llamar al **proveedor**\n- camisetas\n- balones")).toBe(
      "Llamar al proveedor · camisetas · balones",
    );
  });
});

describe("applyFormat", () => {
  it("envuelve la selección en negrita", () => {
    expect(applyFormat("hola mundo", 5, 10, "bold")).toEqual({ value: "hola **mundo**", start: 7, end: 12 });
  });

  it("sin selección inserta un texto de ejemplo seleccionado", () => {
    expect(applyFormat("", 0, 0, "italic")).toEqual({ value: "*texto*", start: 1, end: 6 });
  });

  it("pone viñetas a las líneas seleccionadas y las quita si ya estaban", () => {
    const on = applyFormat("uno\ndos", 0, 7, "bullet");
    expect(on.value).toBe("- uno\n- dos");
    const off = applyFormat(on.value, on.start, on.end, "bullet");
    expect(off.value).toBe("uno\ndos");
  });

  it("numera una lista", () => {
    expect(applyFormat("a\nb", 0, 3, "ordered").value).toBe("1. a\n2. b");
  });

  it("un enlace sobre una url pone la url como destino", () => {
    expect(applyFormat("https://club.es", 0, 15, "link").value).toBe("[enlace](https://club.es)");
  });
});
