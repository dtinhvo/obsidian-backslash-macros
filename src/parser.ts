export type MacroKind = string;
export type MacroRole = "syntax" | "before" | "content" | "header" | "body";

export interface MacroSpan {
  role: MacroRole;
  from: number;
  to: number;
}

export interface Macro {
  kind: MacroKind;
  from: number;
  to: number;
  block: boolean;
  spans: MacroSpan[];
}

export interface MacroFormat {
  /** Set by cleanMacroDef from the command name; never typed by the user. */
  className?: string;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  line?: "strike" | "underline";
  prefix?: string;
  suffix?: string;
  separator?: string;
  fallback?: string;
}

export interface MacroShape {
  brackets?: "none" | "optional" | "history";
  content?: "none" | "optional" | "required";
  block?: boolean;
  rejectBlankLines?: boolean;
}

export interface MacroDef {
  name: string;
  contentFormat?: MacroFormat;
  bracketFormat?: MacroFormat;
  blockFormat?: MacroFormat;
  shape?: MacroShape;
}

interface Group {
  innerFrom: number;
  innerTo: number;
  end: number;
}

export const BUILTIN_MACROS: MacroDef[] = [
  {
    name: "TODO",
    shape: { brackets: "optional", content: "optional", block: true },
    contentFormat: { className: "backslash-TODO-inline", color: "#ff0000", bold: true, fallback: "(TODO)" },
    bracketFormat: { className: "backslash-TODO-header", color: "#ff0000", bold: true, prefix: "(", suffix: ")", fallback: "TODO" },
    blockFormat: { className: "backslash-TODO-body", color: "#ff0000" },
  },
  {
    name: "WIP",
    shape: { brackets: "optional", content: "optional", block: true },
    contentFormat: { className: "backslash-WIP-inline", color: "#8b008b", italic: true, fallback: "(WIP)" },
    bracketFormat: { className: "backslash-WIP-header", color: "#8b008b", italic: true, prefix: "(", suffix: ")", fallback: "WIP" },
    blockFormat: { className: "backslash-WIP-body" },
  },
  {
    name: "LLM",
    shape: { brackets: "history", content: "required", rejectBlankLines: true },
    contentFormat: { className: "backslash-LLM-inline", color: "#8c500e" },
    bracketFormat: { className: "backslash-LLM-header", color: "#8c500e", line: "strike", separator: " " },
  },
  {
    name: "TBD",
    shape: { brackets: "none", content: "none" },
    contentFormat: { className: "backslash-TBD-inline", color: "#ff0000", fallback: "..." },
  },
];

export const CUSTOM_MACROS: MacroDef[] = [
  {
    name: "TOCITE",
    shape: { brackets: "none", content: "required" },
    contentFormat: { className: "backslash-TOCITE-inline", color: "#0000ff", bold: true, prefix: "[", suffix: "]" },
  },
];

export const MACRO_DEFS: MacroDef[] = [...BUILTIN_MACROS, ...CUSTOM_MACROS];

export interface BackslashMacrosData {
  commands?: MacroDef[];
  /** Saved by 0.1.0: the non-built-in commands only. */
  customMacros?: MacroDef[];
}

const NAME = /^[A-Za-z][A-Za-z0-9]*$/;

function cleanFormat(value: unknown, className: string): MacroFormat | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const out: MacroFormat = { className };
  // Colors go into a stylesheet, so only a plain hex value is let through.
  if (typeof raw.color === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.color)) out.color = raw.color;
  if (typeof raw.bold === "boolean") out.bold = raw.bold;
  if (typeof raw.italic === "boolean") out.italic = raw.italic;
  if (raw.line === "strike" || raw.line === "underline") out.line = raw.line;
  for (const key of ["prefix", "suffix", "separator", "fallback"] as const) {
    const text = raw[key];
    if (typeof text === "string" && text !== "") out[key] = text;
  }
  return out;
}

function cleanShape(value: unknown): MacroShape | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const shape: MacroShape = {};
  if (raw.brackets === "none" || raw.brackets === "optional" || raw.brackets === "history") {
    shape.brackets = raw.brackets;
  }
  if (raw.content === "none" || raw.content === "optional" || raw.content === "required") {
    shape.content = raw.content;
  }
  if (typeof raw.block === "boolean") shape.block = raw.block;
  if (typeof raw.rejectBlankLines === "boolean") shape.rejectBlankLines = raw.rejectBlankLines;
  return Object.keys(shape).length > 0 ? shape : undefined;
}

export function cleanMacroDef(def: MacroDef): MacroDef {
  const out: MacroDef = { name: def.name.trim() };
  const contentFormat = cleanFormat(def.contentFormat, `backslash-${out.name}-inline`);
  if (contentFormat) out.contentFormat = contentFormat;
  const bracketFormat = cleanFormat(def.bracketFormat, `backslash-${out.name}-header`);
  if (bracketFormat) out.bracketFormat = bracketFormat;
  const blockFormat = cleanFormat(def.blockFormat, `backslash-${out.name}-body`);
  if (blockFormat) out.blockFormat = blockFormat;
  const shape = cleanShape(def.shape);
  if (shape) out.shape = shape;
  return out;
}

export function validateCustomMacro(def: MacroDef, others: MacroDef[] = []): string | null {
  const name = def.name.trim();
  if (!name) return "Enter a command name.";
  if (!NAME.test(name)) {
    return "Command names use letters and digits and start with a letter.";
  }
  if (BUILTIN_MACROS.some((d) => d.name === name)) return `\\${name} is a built-in command.`;
  if (others.some((d) => d.name.trim() === name)) return `\\${name} is already defined.`;
  return null;
}

/** The full command list: built-ins (with saved edits) first, then the rest. */
export function readCommands(data: unknown): MacroDef[] {
  const raw = (data && typeof data === "object" ? data : {}) as BackslashMacrosData;
  const legacy = !Array.isArray(raw.commands);
  let stored: unknown[] = CUSTOM_MACROS;
  if (Array.isArray(raw.commands)) stored = raw.commands;
  else if (Array.isArray(raw.customMacros)) stored = raw.customMacros;

  const byName = new Map(BUILTIN_MACROS.map((def) => [def.name, cleanMacroDef(def)]));
  for (const item of stored) {
    if (!item || typeof item !== "object") continue;
    let def = item as MacroDef;
    if (typeof def.name !== "string" || !NAME.test(def.name.trim())) continue;
    // 0.1.0 styled TOCITE through a CSS class, so it has no saved color or weight.
    const preset = legacy ? CUSTOM_MACROS.find((d) => d.name === def.name) : undefined;
    if (preset) def = { ...def, contentFormat: { ...preset.contentFormat, ...def.contentFormat } };
    byName.set(def.name.trim(), cleanMacroDef(def));
  }
  return [...byName.values()];
}

export function macroCss(defs: MacroDef[]): string {
  const rules: string[] = [];
  for (const def of defs) {
    for (const format of [def.contentFormat, def.bracketFormat, def.blockFormat]) {
      if (!format?.className) continue;
      const css: string[] = [];
      if (format.color) css.push(`color: ${format.color}`);
      if (format.bold) css.push("font-weight: 700");
      if (format.italic) css.push("font-style: italic");
      if (format.line) css.push(`text-decoration: ${format.line === "strike" ? "line-through" : "underline"}`);
      if (css.length) rules.push(`.${format.className} { ${css.join("; ")}; }`);
    }
  }
  return rules.join("\n");
}

export function formatForRole(def: MacroDef | undefined, role: MacroRole): MacroFormat | undefined {
  if (!def) return undefined;
  if (role === "header" || role === "before") return def.bracketFormat;
  if (role === "body") return def.blockFormat ?? def.contentFormat;
  if (role === "content") return def.contentFormat;
  return undefined;
}

const BLANK_LINE = /\n[ \t\r]*\n/;

function isLetter(c: string | undefined): boolean {
  return c !== undefined && /[A-Za-z]/.test(c);
}

function shapeOf(def: MacroDef): Required<MacroShape> {
  const shape = def.shape ?? {};
  return {
    brackets: shape.brackets ?? "optional",
    content: shape.content ?? "required",
    block: shape.block ?? def.blockFormat !== undefined,
    rejectBlankLines: shape.rejectBlankLines ?? false,
  };
}

function skipWhitespace(text: string, i: number): number {
  let j = i;
  let newlines = 0;
  while (j < text.length) {
    const c = text[j];
    if (c === " " || c === "\t" || c === "\r") {
      j++;
    } else if (c === "\n") {
      if (newlines >= 1) break;
      newlines++;
      j++;
    } else {
      break;
    }
  }
  return j;
}

function readGroup(text: string, i: number, opener: "{" | "["): Group | null {
  if (text[i] !== opener) return null;
  let depth = 0;
  let braces = 0;
  for (let j = i; j < text.length; j++) {
    const c = text[j];
    if (c === "\\") {
      j++;
      continue;
    }
    if (opener === "[") {
      if (c === "{") {
        braces++;
        continue;
      }
      if (c === "}" && braces > 0) {
        braces--;
        continue;
      }
      if (braces > 0) continue;
      if (c === "[") depth++;
      else if (c === "]") {
        depth--;
        if (depth === 0) return { innerFrom: i + 1, innerTo: j, end: j + 1 };
      }
    } else {
      if (c === "{") depth++;
      else if (c === "}") {
        depth--;
        if (depth === 0) return { innerFrom: i + 1, innerTo: j, end: j + 1 };
      }
    }
  }
  return null;
}

function addSpan(spans: MacroSpan[], role: MacroRole, from: number, to: number): void {
  if (to <= from) return;
  const last = spans[spans.length - 1];
  if (last && last.role === role && last.to === from) {
    last.to = to;
  } else {
    spans.push({ role, from, to });
  }
}

function lineContentStart(text: string, lineStart: number, lineEnd: number): number {
  let j = lineStart;
  while (j < lineEnd) {
    while (j < lineEnd && (text[j] === " " || text[j] === "\t")) j++;
    if (text[j] === ">") {
      j++;
      if (text[j] === " ") j++;
      continue;
    }
    if (text[j] === "-" || text[j] === "*" || text[j] === "+") {
      if (text[j + 1] === " " || text[j + 1] === "\t") {
        j += 2;
        continue;
      }
    }
    let d = j;
    while (d < lineEnd && text[d] >= "0" && text[d] <= "9") d++;
    if (d > j && (text[d] === "." || text[d] === ")") && (text[d + 1] === " " || text[d + 1] === "\t")) {
      j = d + 2;
      continue;
    }
    break;
  }
  return j;
}

function fenceEnd(text: string, i: number): number | null {
  const firstNl = text.indexOf("\n", i);
  const firstEnd = firstNl === -1 ? text.length : firstNl;
  const s = lineContentStart(text, i, firstEnd);
  const ch = text[s];
  if (ch !== "`" && ch !== "~") return null;
  let n = 0;
  while (text[s + n] === ch) n++;
  if (n < 3) return null;

  let k = firstNl === -1 ? text.length : firstNl + 1;
  while (k < text.length) {
    const next = text.indexOf("\n", k);
    const end = next === -1 ? text.length : next;
    const p = lineContentStart(text, k, end);
    let m = 0;
    while (text[p + m] === ch) m++;
    let rest = p + m;
    while (rest < end && (text[rest] === " " || text[rest] === "\t" || text[rest] === "\r")) rest++;
    if (m >= n && rest === end) return next === -1 ? text.length : next + 1;
    k = next === -1 ? text.length : next + 1;
  }
  return text.length;
}

function inlineCodeEnd(text: string, i: number): number {
  let n = 0;
  while (text[i + n] === "`") n++;
  let j = i + n;
  while (j < text.length) {
    if (text[j] === "`") {
      let m = 0;
      while (text[j + m] === "`") m++;
      if (m === n) return j + m;
      j += m;
    } else {
      j++;
    }
  }
  return i + n;
}

function mathEnd(text: string, i: number): number | null {
  if (text[i] !== "$") return null;
  if (text[i + 1] === "$") {
    const end = text.indexOf("$$", i + 2);
    return end === -1 ? null : end + 2;
  }
  let j = i + 1;
  while (j < text.length && text[j] !== "\n") {
    if (text[j] === "\\") {
      j += 2;
      continue;
    }
    if (text[j] === "$") return j + 1;
    j++;
  }
  return null;
}

function hasBlankLine(text: string, group: Group): boolean {
  return BLANK_LINE.test(text.slice(group.innerFrom, group.innerTo));
}

function parseMacroAt(text: string, start: number, def: MacroDef): Macro | null {
  const shape = shapeOf(def);
  const after = start + 1 + def.name.length;
  const p = skipWhitespace(text, after);
  const spans: MacroSpan[] = [];

  if (shape.brackets === "optional") {
    if (text[p] === "[") {
      const bracket = readGroup(text, p, "[");
      if (!bracket) return null;
      const q = skipWhitespace(text, bracket.end);
      let body: Group | null = null;
      if (text[q] === "{") {
        body = readGroup(text, q, "{");
        if (!body) return null;
      } else if (shape.content === "required") {
        return null;
      }
      if (shape.rejectBlankLines) {
        if (hasBlankLine(text, bracket) || (body && hasBlankLine(text, body))) return null;
      }
      addSpan(spans, "syntax", start, bracket.innerFrom);
      addSpan(spans, shape.block ? "header" : "before", bracket.innerFrom, bracket.innerTo);
      if (body) {
        addSpan(spans, "syntax", bracket.innerTo, body.innerFrom);
        addSpan(spans, shape.block ? "body" : "content", body.innerFrom, body.innerTo);
        addSpan(spans, "syntax", body.innerTo, body.end);
      } else {
        addSpan(spans, "syntax", bracket.innerTo, bracket.end);
      }
      return {
        kind: def.name,
        from: start,
        to: body ? body.end : bracket.end,
        block: shape.block,
        spans,
      };
    }
    if (text[p] === "{") {
      const body = readGroup(text, p, "{");
      if (!body) return null;
      if (shape.rejectBlankLines && hasBlankLine(text, body)) return null;
      addSpan(spans, "syntax", start, body.innerFrom);
      addSpan(spans, "content", body.innerFrom, body.innerTo);
      addSpan(spans, "syntax", body.innerTo, body.end);
      return { kind: def.name, from: start, to: body.end, block: false, spans };
    }
    if (shape.content === "required") return null;
    addSpan(spans, "syntax", start, after);
    return { kind: def.name, from: start, to: after, block: false, spans };
  }

  if (shape.brackets === "history") {
    let q = p;
    const slots: Group[] = [];
    while (text[q] === "[") {
      const slot = readGroup(text, q, "[");
      if (!slot) return null;
      slots.push(slot);
      q = skipWhitespace(text, slot.end);
    }
    if (text[q] !== "{") return null;
    const body = readGroup(text, q, "{");
    if (!body) return null;
    if (shape.rejectBlankLines && (hasBlankLine(text, body) || slots.some((s) => hasBlankLine(text, s)))) {
      return null;
    }
    if (slots.length > 0) {
      addSpan(spans, "syntax", start, slots[0].innerFrom);
      addSpan(spans, "before", slots[0].innerFrom, slots[0].innerTo);
      addSpan(spans, "syntax", slots[0].innerTo, body.innerFrom);
    } else {
      addSpan(spans, "syntax", start, body.innerFrom);
    }
    addSpan(spans, "content", body.innerFrom, body.innerTo);
    addSpan(spans, "syntax", body.innerTo, body.end);
    return { kind: def.name, from: start, to: body.end, block: false, spans };
  }

  if ((shape.content === "required" || shape.content === "optional") && text[p] === "{") {
    const body = readGroup(text, p, "{");
    if (!body) return null;
    if (shape.rejectBlankLines && hasBlankLine(text, body)) return null;
    addSpan(spans, "syntax", start, body.innerFrom);
    addSpan(spans, "content", body.innerFrom, body.innerTo);
    addSpan(spans, "syntax", body.innerTo, body.end);
    return { kind: def.name, from: start, to: body.end, block: false, spans };
  }
  if (shape.content === "required") return null;
  addSpan(spans, "syntax", start, after);
  return { kind: def.name, from: start, to: after, block: false, spans };
}

export function parseMacros(text: string, defs: MacroDef[] = MACRO_DEFS): Macro[] {
  const ordered = [...defs].sort((a, b) => b.name.length - a.name.length);
  const out: Macro[] = [];
  let i = 0;
  while (i < text.length) {
    const lineStart = i === 0 || text[i - 1] === "\n";
    if (lineStart) {
      const end = fenceEnd(text, i);
      if (end !== null) {
        i = end;
        continue;
      }
    }
    const c = text[i];
    if (c === "`") {
      i = inlineCodeEnd(text, i);
      continue;
    }
    if (c === "$") {
      let escaped = 0;
      for (let j = i - 1; j >= 0 && text[j] === "\\"; j--) escaped++;
      if (escaped % 2 === 1) {
        i++;
        continue;
      }
      const end = mathEnd(text, i);
      if (end !== null) {
        i = end;
        continue;
      }
      i++;
      continue;
    }
    if (c !== "\\") {
      i++;
      continue;
    }

    let preceding = 0;
    for (let j = i - 1; j >= 0 && text[j] === "\\"; j--) preceding++;
    if (preceding % 2 === 1) {
      i++;
      continue;
    }

    let matched: Macro | null = null;
    for (const def of ordered) {
      const cmd = "\\" + def.name;
      if (!text.startsWith(cmd, i)) continue;
      if (isLetter(text[i + cmd.length])) continue;
      matched = parseMacroAt(text, i, def);
      if (matched) break;
    }
    if (!matched) {
      i++;
      continue;
    }
    out.push(matched);
    if (matched.block) {
      const body = matched.spans.find((s) => s.role === "body");
      if (body) {
        const children = parseMacros(text.slice(body.from, body.to), defs);
        for (const child of children) {
          out.push({
            kind: child.kind,
            from: child.from + body.from,
            to: child.to + body.from,
            block: child.block,
            spans: child.spans.map((s) => ({
              role: s.role,
              from: s.from + body.from,
              to: s.to + body.from,
            })),
          });
        }
      }
    }
    i = matched.to;
  }
  return out;
}
