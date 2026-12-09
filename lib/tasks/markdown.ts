/**
 * Texto con formato de las tareas: un subconjunto pequeño de Markdown (negrita, cursiva, código,
 * enlaces, listas con viñetas y numeradas). Se guarda como texto en `tasks.body` y se pinta con
 * componentes de React (nunca como HTML), así que no hay nada que sanear. Seguro en cliente y
 * servidor.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "bold"; children: Inline[] }
  | { type: "italic"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: Inline[] };

export type Block =
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] };

// Orden de grupos: **negrita** · *cursiva* · _cursiva_ · `código` · [texto](url) · url suelta.
const INLINE_RE =
  /\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*|(?<![\w])_([^_\n]+?)_(?![\w])|`([^`\n]+?)`|\[([^\]\n]+?)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)|(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE_RE)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ type: "text", text: text.slice(last, index) });
    const [, bold, star, underscore, code, label, href, bare] = match;
    if (bold !== undefined) out.push({ type: "bold", children: parseInline(bold) });
    else if (star !== undefined) out.push({ type: "italic", children: parseInline(star) });
    else if (underscore !== undefined) out.push({ type: "italic", children: parseInline(underscore) });
    else if (code !== undefined) out.push({ type: "code", text: code });
    else if (label !== undefined && href !== undefined) {
      out.push({ type: "link", href, children: [{ type: "text", text: label }] });
    } else if (bare !== undefined) {
      out.push({ type: "link", href: bare, children: [{ type: "text", text: bare }] });
    }
    last = index + match[0].length;
  }
  if (last < text.length) out.push({ type: "text", text: text.slice(last) });
  return out;
}

const BULLET_RE = /^\s*[-*]\s+(.*)$/;
const ORDERED_RE = /^\s*\d+\.\s+(.*)$/;

export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const state: { para: string[]; list: { ordered: boolean; items: string[] } | null } = {
    para: [],
    list: null,
  };

  const flushPara = () => {
    if (state.para.length > 0) {
      blocks.push({ type: "paragraph", children: parseInline(state.para.join("\n")) });
      state.para = [];
    }
  };
  const flushList = () => {
    if (state.list) {
      blocks.push({
        type: "list",
        ordered: state.list.ordered,
        items: state.list.items.map(parseInline),
      });
      state.list = null;
    }
  };

  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const bullet = BULLET_RE.exec(line);
    const ordered = ORDERED_RE.exec(line);
    const item = bullet ?? ordered;
    if (item) {
      flushPara();
      const isOrdered = ordered !== null && bullet === null;
      if (state.list && state.list.ordered !== isOrdered) flushList();
      state.list ??= { ordered: isOrdered, items: [] };
      state.list.items.push(item[1]);
      continue;
    }
    if (line.trim() === "") {
      flushPara();
      flushList();
      continue;
    }
    flushList();
    state.para.push(line);
  }
  flushPara();
  flushList();
  return blocks;
}

function inlineToText(nodes: Inline[]): string {
  return nodes
    .map((node) =>
      node.type === "text" || node.type === "code" ? node.text : inlineToText(node.children),
    )
    .join("");
}

/** Texto plano de una descripción (sin marcas), en una sola línea, para la lista de tareas. */
export function stripMarkdown(text: string): string {
  return parseBlocks(text)
    .map((block) =>
      block.type === "paragraph"
        ? inlineToText(block.children).replace(/\s*\n\s*/g, " ")
        : block.items.map(inlineToText).join(" · "),
    )
    .join(" · ")
    .trim();
}

export type FormatKind = "bold" | "italic" | "bullet" | "ordered" | "link";
export type FormatResult = { value: string; start: number; end: number };

/**
 * Aplica un formato a la selección de un textarea. Devuelve el texto nuevo y la selección que debe
 * quedar. Las listas actúan sobre las líneas completas y se quitan si todas ya las llevaban.
 */
export function applyFormat(value: string, start: number, end: number, kind: FormatKind): FormatResult {
  if (kind === "bold" || kind === "italic") {
    const mark = kind === "bold" ? "**" : "*";
    const selected = value.slice(start, end) || "texto";
    return {
      value: value.slice(0, start) + mark + selected + mark + value.slice(end),
      start: start + mark.length,
      end: start + mark.length + selected.length,
    };
  }

  if (kind === "link") {
    const selected = value.slice(start, end);
    if (/^https?:\/\/\S+$/.test(selected)) {
      const label = "enlace";
      return {
        value: `${value.slice(0, start)}[${label}](${selected})${value.slice(end)}`,
        start: start + 1,
        end: start + 1 + label.length,
      };
    }
    const label = selected || "texto";
    const url = "https://";
    const urlStart = start + label.length + 3;
    return {
      value: `${value.slice(0, start)}[${label}](${url})${value.slice(end)}`,
      start: urlStart,
      end: urlStart + url.length,
    };
  }

  const lineStart = start === 0 ? 0 : value.lastIndexOf("\n", start - 1) + 1;
  const nextBreak = value.indexOf("\n", end);
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  const prefixRe = kind === "bullet" ? /^\s*[-*]\s+/ : /^\s*\d+\.\s+/;
  const filled = lines.filter((line) => line.trim() !== "");
  const allPrefixed = filled.length > 0 && filled.every((line) => prefixRe.test(line));

  let n = 0;
  const formatted = lines
    .map((line) => {
      if (line.trim() === "") return line;
      if (allPrefixed) return line.replace(prefixRe, "");
      n += 1;
      const bare = line.replace(/^\s*([-*]|\d+\.)\s+/, "");
      return `${kind === "bullet" ? "-" : `${n}.`} ${bare}`;
    })
    .join("\n");

  return {
    value: value.slice(0, lineStart) + formatted + value.slice(lineEnd),
    start: lineStart,
    end: lineStart + formatted.length,
  };
}
