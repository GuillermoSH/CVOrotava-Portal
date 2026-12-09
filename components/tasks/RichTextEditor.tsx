"use client";

import { Bold, Eye, Italic, Link2, List, ListOrdered, Pencil } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/club/Button";
import { Label } from "@/components/club/Label";
import { RichText } from "@/components/tasks/RichText";
import { applyFormat, type FormatKind } from "@/lib/tasks/markdown";

const TOOLS: { kind: FormatKind; label: string; icon: typeof Bold; shortcut?: string }[] = [
  { kind: "bold", label: "Negrita", icon: Bold, shortcut: "Ctrl+B" },
  { kind: "italic", label: "Cursiva", icon: Italic, shortcut: "Ctrl+I" },
  { kind: "bullet", label: "Lista con viñetas", icon: List },
  { kind: "ordered", label: "Lista numerada", icon: ListOrdered },
  { kind: "link", label: "Enlace", icon: Link2 },
];

/**
 * Texto con formato (negrita, cursiva, listas y enlaces) sobre un textarea: la barra inserta las
 * marcas y «Vista previa» enseña cómo se verá. Se guarda como Markdown simple.
 */
export function RichTextEditor({
  id,
  label,
  value,
  onChange,
  maxLength,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);

  function format(kind: FormatKind) {
    const el = ref.current;
    if (!el) return;
    const result = applyFormat(value, el.selectionStart, el.selectionEnd, kind);
    if (result.value.length > maxLength) return;
    onChange(result.value);
    // El textarea se actualiza tras el render: la selección se fija en el siguiente frame.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(result.start, result.end);
    });
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === "b" || key === "i") {
      event.preventDefault();
      format(key === "b" ? "bold" : "italic");
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <div className="flex items-center gap-0.5" role="toolbar" aria-label="Formato del texto">
          {TOOLS.map(({ kind, label: toolLabel, icon: Icon, shortcut }) => (
            <Button
              key={kind}
              variant="ghost"
              size="icon-xs"
              aria-label={toolLabel}
              title={shortcut ? `${toolLabel} (${shortcut})` : toolLabel}
              disabled={disabled || preview}
              onClick={() => format(kind)}
            >
              <Icon className="size-3.5" aria-hidden />
            </Button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={preview}
            disabled={disabled}
            onClick={() => setPreview((v) => !v)}
          >
            {preview ? <Pencil className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
            {preview ? "Editar" : "Vista previa"}
          </Button>
        </div>
      </div>
      {preview ? (
        <div className="form-input h-auto min-h-[5rem] overflow-auto py-2.5">
          {value.trim() ? (
            <RichText text={value} />
          ) : (
            <p className="text-sm text-muted-foreground">Nada que mostrar.</p>
          )}
        </div>
      ) : (
        <textarea
          id={id}
          ref={ref}
          rows={4}
          className="form-input min-h-[6rem] resize-y"
          maxLength={maxLength}
          autoComplete="off"
          data-1p-ignore="true"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
        />
      )}
      <p className="text-xs text-muted-foreground">
        Admite **negrita**, *cursiva*, listas con «- » o «1. » y enlaces.
      </p>
    </div>
  );
}
