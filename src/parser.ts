export type MacroKind = "TODO" | "WIP" | "LLM" | "TBD" | "TOCITE";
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

interface Group {
  innerFrom: number;
  innerTo: number;
  end: number;
}

const NAMES: Array<[string, MacroKind]> = [
  ["TOCITE", "TOCITE"],
  ["TODO", "TODO"],
  ["WIP", "WIP"],
  ["LLM", "LLM"],
  ["TBD", "TBD"],
];

const BLANK_LINE = /\n[ \t\r]*\n/;

function isLetter(c: string | undefined): boolean {
  return c !== undefined && /[A-Za-z]/.test(c);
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

function parseTodoWip(
  text: string,
  start: number,
  name: string,
  afterCommand: number,
): Macro | null {
  const p = skipWhitespace(text, afterCommand);
  if (text[p] === "[") {
    const topic = readGroup(text, p, "[");
    if (!topic) return null;
    const q = skipWhitespace(text, topic.end);
    let body: Group | null = null;
    if (text[q] === "{") {
      body = readGroup(text, q, "{");
      if (!body) return null;
    }
    const spans: MacroSpan[] = [];
    addSpan(spans, "syntax", start, topic.innerFrom);
    addSpan(spans, "header", topic.innerFrom, topic.innerTo);
    if (body) {
      addSpan(spans, "syntax", topic.innerTo, body.innerFrom);
      addSpan(spans, "body", body.innerFrom, body.innerTo);
      addSpan(spans, "syntax", body.innerTo, body.end);
    } else {
      addSpan(spans, "syntax", topic.innerTo, topic.end);
    }
    return {
      kind: name as MacroKind,
      from: start,
      to: body ? body.end : topic.end,
      block: true,
      spans,
    };
  }
  if (text[p] === "{") {
    const body = readGroup(text, p, "{");
    if (!body) return null;
    const spans: MacroSpan[] = [
      { role: "syntax", from: start, to: body.innerFrom },
      { role: "content", from: body.innerFrom, to: body.innerTo },
      { role: "syntax", from: body.innerTo, to: body.end },
    ];
    return {
      kind: name as MacroKind,
      from: start,
      to: body.end,
      block: false,
      spans,
    };
  }
  return {
    kind: name as MacroKind,
    from: start,
    to: afterCommand,
    block: false,
    spans: [{ role: "syntax", from: start, to: afterCommand }],
  };
}

function parseLlm(text: string, start: number, afterCommand: number): Macro | null {
  let p = skipWhitespace(text, afterCommand);
  const slots: Group[] = [];
  while (text[p] === "[") {
    const g = readGroup(text, p, "[");
    if (!g) return null;
    slots.push(g);
    p = skipWhitespace(text, g.end);
  }
  if (text[p] !== "{") return null;
  const body = readGroup(text, p, "{");
  if (!body) return null;
  if (BLANK_LINE.test(text.slice(body.innerFrom, body.innerTo))) return null;
  for (const slot of slots) {
    if (BLANK_LINE.test(text.slice(slot.innerFrom, slot.innerTo))) return null;
  }
  const spans: MacroSpan[] = [];
  if (slots.length > 0) {
    addSpan(spans, "syntax", start, slots[0].innerFrom);
    addSpan(spans, "before", slots[0].innerFrom, slots[0].innerTo);
    addSpan(spans, "syntax", slots[0].innerTo, body.innerFrom);
  } else {
    addSpan(spans, "syntax", start, body.innerFrom);
  }
  addSpan(spans, "content", body.innerFrom, body.innerTo);
  addSpan(spans, "syntax", body.innerTo, body.end);
  return {
    kind: "LLM",
    from: start,
    to: body.end,
    block: false,
    spans,
  };
}

function parseTocite(text: string, start: number, afterCommand: number): Macro | null {
  const p = skipWhitespace(text, afterCommand);
  if (text[p] !== "{") return null;
  const body = readGroup(text, p, "{");
  if (!body) return null;
  const spans: MacroSpan[] = [];
  addSpan(spans, "syntax", start, body.innerFrom);
  addSpan(spans, "content", body.innerFrom, body.innerTo);
  addSpan(spans, "syntax", body.innerTo, body.end);
  return {
    kind: "TOCITE",
    from: start,
    to: body.end,
    block: false,
    spans,
  };
}

function parseMacroAt(text: string, i: number, name: string, kind: MacroKind): Macro | null {
  const after = i + 1 + name.length;
  if (kind === "TODO" || kind === "WIP") return parseTodoWip(text, i, name, after);
  if (kind === "LLM") return parseLlm(text, i, after);
  if (kind === "TOCITE") return parseTocite(text, i, after);
  return {
    kind: "TBD",
    from: i,
    to: after,
    block: false,
    spans: [{ role: "syntax", from: i, to: after }],
  };
}

export function parseMacros(text: string): Macro[] {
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
    for (const [name, kind] of NAMES) {
      const cmd = "\\" + name;
      if (!text.startsWith(cmd, i)) continue;
      if (isLetter(text[i + cmd.length])) continue;
      matched = parseMacroAt(text, i, name, kind);
      if (matched) break;
    }
    if (!matched) {
      i++;
      continue;
    }
    out.push(matched);
    if (matched.block && (matched.kind === "TODO" || matched.kind === "WIP")) {
      const body = matched.spans.find((s) => s.role === "body");
      if (body) {
        const children = parseMacros(text.slice(body.from, body.to));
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
