import {
  formatForRole,
  MACRO_DEFS,
  parseMacros,
  type Macro,
  type MacroDef,
  type MacroFormat,
} from "./parser.ts";

export interface Selection {
  from: number;
  to: number;
}

export interface DecorationSpec {
  from: number;
  to: number;
  type: "mark" | "replace";
  className?: string;
  text?: string;
}

function touches(sel: Selection, macro: Macro): boolean {
  if (sel.from < macro.to && sel.to > macro.from) return true;
  return sel.from === sel.to && macro.from <= sel.from && sel.from < macro.to;
}

function partFormat(def: MacroDef | undefined, role: string): MacroFormat {
  return formatForRole(def, role as Parameters<typeof formatForRole>[1]) ?? {};
}

function formattedLabel(format: MacroFormat, fallback: string): string {
  return `${format.prefix ?? ""}${format.fallback ?? fallback}${format.suffix ?? ""}`;
}

export function planDecorations(
  text: string,
  selections: Selection[],
  livePreview: boolean,
  defs: MacroDef[] = MACRO_DEFS,
): DecorationSpec[] {
  if (!livePreview) return [];

  const replaces: DecorationSpec[] = [];
  const marks: DecorationSpec[] = [];

  function addReplace(from: number, to: number, replacement: string, className?: string): void {
    if (to <= from) return;
    let start = from;
    let first = true;
    while (start < to) {
      const nl = text.indexOf("\n", start);
      const lineEnd = nl === -1 || nl >= to ? to : nl;
      if (lineEnd > start) {
        const spec: DecorationSpec = {
          from: start,
          to: lineEnd,
          type: "replace",
          text: first ? replacement : "",
        };
        if (first && className !== undefined) spec.className = className;
        replaces.push(spec);
        first = false;
      }
      if (nl === -1 || nl >= to) break;
      start = nl + 1;
    }
  }

  const macros = parseMacros(text, defs);
  for (const macro of macros) {
    const def = defs.find((d) => d.name === macro.kind);
    const editing = selections.some((sel) => touches(sel, macro));

    for (const span of macro.spans) {
      if (span.role === "syntax") continue;
      const format = formatForRole(def, span.role);
      if (format?.className) {
        marks.push({ from: span.from, to: span.to, type: "mark", className: format.className });
      }
    }

    if (editing) continue;

    const bracketIndex = macro.spans.findIndex((s) => s.role === "header" || s.role === "before");
    const contentIndex = macro.spans.findIndex((s) => s.role === "content" || s.role === "body");
    const bracketFormat = partFormat(def, macro.spans[bracketIndex]?.role ?? "header");
    const contentRole = macro.spans[contentIndex]?.role ?? (macro.block ? "body" : "content");
    const contentFormat = partFormat(def, contentRole);

    if (bracketIndex < 0 && contentIndex < 0) {
      const syntax = macro.spans[0];
      const format = macro.block ? bracketFormat : contentFormat;
      const label = macro.block
        ? formattedLabel(bracketFormat, macro.kind)
        : formattedLabel(contentFormat, macro.kind);
      addReplace(syntax.from, syntax.to, label, format.className);
      continue;
    }

    if (macro.block && bracketIndex < 0) {
      const label =
        formattedLabel(bracketFormat, macro.kind) +
        (bracketFormat.separator ?? "") +
        (contentFormat.prefix ?? "");
      let openerDone = false;
      for (let i = 0; i < macro.spans.length; i++) {
        const span = macro.spans[i];
        if (span.role !== "syntax") continue;
        if (i < contentIndex) {
          if (!openerDone) {
            addReplace(span.from, span.to, label, bracketFormat.className);
            openerDone = true;
          } else {
            addReplace(span.from, span.to, "");
          }
        } else {
          addReplace(span.from, span.to, contentFormat.suffix ?? "");
        }
      }
      continue;
    }

    for (let i = 0; i < macro.spans.length; i++) {
      const span = macro.spans[i];
      if (span.role !== "syntax") continue;

      let previous: Macro["spans"][number] | undefined;
      for (let j = i - 1; j >= 0; j--) {
        if (macro.spans[j].role !== "syntax") {
          previous = macro.spans[j];
          break;
        }
      }
      let next: Macro["spans"][number] | undefined;
      for (let j = i + 1; j < macro.spans.length; j++) {
        if (macro.spans[j].role !== "syntax") {
          next = macro.spans[j];
          break;
        }
      }

      let replacement = "";
      if (previous) {
        const format = partFormat(def, previous.role);
        replacement += format.suffix ?? "";
        if (previous.role === "header" || previous.role === "before") {
          replacement += format.separator ?? "";
        }
      }
      if (next) {
        replacement += partFormat(def, next.role).prefix ?? "";
      }
      addReplace(span.from, span.to, replacement);
    }
  }

  const clipped: DecorationSpec[] = [];
  const replaceRanges = replaces.map((r) => [r.from, r.to] as [number, number]);
  for (const mark of marks) {
    if (mark.from === mark.to) {
      if (!replaceRanges.some(([rf, rt]) => rf < mark.from && mark.from < rt)) {
        clipped.push(mark);
      }
      continue;
    }
    let pieces: Array<[number, number]> = [[mark.from, mark.to]];
    for (const [rf, rt] of replaceRanges) {
      const next: Array<[number, number]> = [];
      for (const [a, b] of pieces) {
        if (rt <= a || rf >= b) {
          next.push([a, b]);
          continue;
        }
        if (rf > a) next.push([a, rf]);
        if (rt < b) next.push([rt, b]);
      }
      pieces = next;
    }
    for (const [a, b] of pieces) {
      if (b > a) clipped.push({ from: a, to: b, type: "mark", className: mark.className });
    }
  }

  return [...replaces, ...clipped].sort((a, b) => {
    if (a.from !== b.from) return a.from - b.from;
    if (a.type !== b.type) return a.type === "replace" ? -1 : 1;
    return a.to - b.to;
  });
}
