import { parseMacros, type Macro, type MacroSpan } from "./parser.ts";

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

function classFor(kind: Macro["kind"], role: MacroSpan["role"]): string | undefined {
  if (role === "before") return "prism-llm-before";
  if (role === "content") {
    if (kind === "LLM") return "prism-llm-after";
    if (kind === "TODO") return "prism-todo-inline";
    if (kind === "WIP") return "prism-wip-inline";
    if (kind === "TOCITE") return "prism-tocite";
    return undefined;
  }
  if (role === "header") {
    if (kind === "TODO") return "prism-todo-header";
    if (kind === "WIP") return "prism-wip-header";
    return undefined;
  }
  if (role === "body") {
    if (kind === "TODO") return "prism-todo-body";
    if (kind === "WIP") return "prism-wip-body";
    return undefined;
  }
  return undefined;
}

export function planDecorations(
  text: string,
  selections: Selection[],
  livePreview: boolean,
): DecorationSpec[] {
  if (!livePreview) return [];

  const replaces: DecorationSpec[] = [];
  const marks: DecorationSpec[] = [];

  function addReplace(from: number, to: number, replacement: string, className?: string): void {
    if (to <= from) return;
    if (className !== undefined) {
      replaces.push({ from, to, type: "replace", text: replacement, className });
      return;
    }
    let start = from;
    let first = true;
    while (start < to) {
      const nl = text.indexOf("\n", start);
      const lineEnd = nl === -1 || nl >= to ? to : nl;
      if (lineEnd > start) {
        replaces.push({
          from: start,
          to: lineEnd,
          type: "replace",
          text: first ? replacement : "",
        });
        first = false;
      }
      if (nl === -1 || nl >= to) break;
      start = nl + 1;
    }
  }

  const macros = parseMacros(text);
  for (const macro of macros) {
    const editing = selections.some((sel) => touches(sel, macro));

    for (const span of macro.spans) {
      if (span.role === "syntax") continue;
      const className = classFor(macro.kind, span.role);
      if (className) marks.push({ from: span.from, to: span.to, type: "mark", className });
    }

    if (editing) continue;

    if (macro.kind === "TBD") {
      const span = macro.spans[0];
      addReplace(span.from, span.to, "...", "prism-tbd");
      continue;
    }

    if (macro.kind === "LLM") {
      for (let i = 0; i < macro.spans.length; i++) {
        const span = macro.spans[i];
        if (span.role !== "syntax") continue;
        const previous = macro.spans[i - 1];
        addReplace(span.from, span.to, previous?.role === "before" ? " " : "");
      }
      continue;
    }

    if (macro.kind === "TOCITE") {
      const syntax = macro.spans.filter((s) => s.role === "syntax");
      syntax.forEach((span, index) => {
        addReplace(span.from, span.to, index === 0 ? "[" : "]");
      });
      continue;
    }

    // TODO / WIP
    if (!macro.block) {
      const hasContent = macro.spans.some((s) => s.role === "content");
      if (!hasContent) {
        const span = macro.spans[0];
        const label = macro.kind === "TODO" ? "(TODO)" : "(WIP)";
        addReplace(span.from, span.to, label, `prism-${macro.kind.toLowerCase()}-inline`);
      } else {
        for (const span of macro.spans) {
          if (span.role === "syntax") addReplace(span.from, span.to, "");
        }
      }
      continue;
    }

    const headerIndex = macro.spans.findIndex((s) => s.role === "header");
    const bodyIndex = macro.spans.findIndex((s) => s.role === "body");
    const label = macro.kind === "TODO" ? "(TODO)" : "(WIP)";

    if (headerIndex >= 0) {
      const beforeHeader = macro.spans[headerIndex - 1];
      if (beforeHeader?.role === "syntax") addReplace(beforeHeader.from, beforeHeader.to, "(");
      const afterHeader = macro.spans[headerIndex + 1];
      if (afterHeader?.role === "syntax") addReplace(afterHeader.from, afterHeader.to, ")");
      if (bodyIndex >= 0) {
        const closing = macro.spans[bodyIndex + 1];
        if (closing?.role === "syntax") addReplace(closing.from, closing.to, "");
      }
    } else {
      const opener = macro.spans[0];
      addReplace(opener.from, opener.to, label, `prism-${macro.kind.toLowerCase()}-header`);
      if (bodyIndex >= 0) {
        const closing = macro.spans[bodyIndex + 1];
        if (closing?.role === "syntax") addReplace(closing.from, closing.to, "");
      }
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
