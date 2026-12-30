import type { Plugin } from "obsidian";
import { parseMacros, type Macro, type MacroSpan } from "./parser.ts";

const SKIP_SELECTOR = [
  "code",
  "pre",
  "script",
  "style",
  "mjx-container",
  ".math",
  ".prism-macros-skip",
  ".prism-llm-before",
  ".prism-llm-after",
  ".prism-todo-inline",
  ".prism-todo-header",
  ".prism-todo-body",
  ".prism-wip-inline",
  ".prism-wip-header",
  ".prism-wip-body",
  ".prism-tocite",
  ".prism-tbd",
].join(", ");

const TRANSPARENT_SELECTOR = "span.kh-highlighted";
const BLOCK_SELECTOR = "p, li, h1, h2, h3, h4, h5, h6, td, th, blockquote";

function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function findSpan(macro: Macro, role: MacroSpan["role"]): MacroSpan | undefined {
  return macro.spans.find((s) => s.role === role);
}

function renderMacro(text: string, macro: Macro): string {
  const slice = (span: MacroSpan | undefined): string =>
    span ? text.slice(span.from, span.to) : "";

  if (macro.kind === "TBD") return '<span class="prism-tbd">...</span>';

  if (macro.kind === "TOCITE") {
    const content = findSpan(macro, "content");
    return `<span class="prism-tocite">[${esc(slice(content))}]</span>`;
  }

  if (macro.kind === "LLM") {
    const before = findSpan(macro, "before");
    const content = findSpan(macro, "content");
    const afterHtml = `<span class="prism-llm-after">${esc(slice(content))}</span>`;
    if (!before) return afterHtml;
    return `<span class="prism-llm-before">${esc(slice(before))}</span> ${afterHtml}`;
  }

  const name = macro.kind === "TODO" ? "todo" : "wip";
  const content = findSpan(macro, "content");
  if (!macro.block) {
    const inner = content ? esc(slice(content)) : `(${macro.kind})`;
    return `<span class="prism-${name}-inline">${inner}</span>`;
  }

  const header = findSpan(macro, "header");
  const body = findSpan(macro, "body");
  const label = header ? `(${esc(slice(header))})` : `(${macro.kind})`;
  let out = `<span class="prism-${name}-header">${label}</span>`;
  for (const span of macro.spans) {
    if (span.role !== "syntax") continue;
    for (const ch of text.slice(span.from, span.to)) {
      if (ch === "\n") out += "\n";
    }
  }
  if (body) {
    const inner = renderReadingHtml(slice(body));
    out += `<span class="prism-${name}-body">${inner}</span>`;
  }
  return out;
}

export function renderReadingHtml(text: string): string {
  const macros = parseMacros(text);
  let out = "";
  let pos = 0;
  for (const macro of macros) {
    if (macro.from < pos) continue;
    out += esc(text.slice(pos, macro.from));
    out += renderMacro(text, macro);
    pos = macro.to;
  }
  out += esc(text.slice(pos));
  return out;
}

type Item =
  | { kind: "text"; node: Text }
  | { kind: "br"; el: Element }
  | { kind: "protected"; el: Element };

interface Segment {
  start: number;
  end: number;
  node: Text | null;
  br: Element | null;
  protected: boolean;
}

function collectItems(parent: Node, out: Item[]): void {
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === 3) {
      out.push({ kind: "text", node: child as Text });
    } else if (child.nodeType === 1) {
      const el = child as Element;
      if (el.tagName === "BR") {
        out.push({ kind: "br", el });
      } else if (el.matches(TRANSPARENT_SELECTOR)) {
        collectItems(el, out);
      } else {
        out.push({ kind: "protected", el });
      }
    }
  }
}

function collectSegments(block: Element): { text: string; segs: Segment[] } {
  const items: Item[] = [];
  collectItems(block, items);
  const segs: Segment[] = [];
  let text = "";
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === "text") {
      const value = item.node.nodeValue ?? "";
      if (value.length === 0) continue;
      segs.push({
        start: text.length,
        end: text.length + value.length,
        node: item.node,
        br: null,
        protected: false,
      });
      text += value;
    } else if (item.kind === "br") {
      const next = items[i + 1];
      const nextText =
        next && next.kind === "text" ? next.node.nodeValue ?? "" : "";
      if (nextText.startsWith("\n")) continue;
      segs.push({
        start: text.length,
        end: text.length + 1,
        node: null,
        br: item.el,
        protected: false,
      });
      text += "\n";
    } else {
      segs.push({
        start: text.length,
        end: text.length + 1,
        node: null,
        br: null,
        protected: true,
      });
      text += "\uFFFC";
    }
  }
  return { text, segs };
}

function boundaryAt(segs: Segment[], offset: number): { node: Node; offset: number } | null {
  for (const seg of segs) {
    if (seg.protected) continue;
    if (offset < seg.start || offset > seg.end) continue;
    if (seg.node) return { node: seg.node, offset: offset - seg.start };
    if (seg.br) {
      const parent = seg.br.parentNode;
      if (!parent) return null;
      const index = Array.prototype.indexOf.call(parent.childNodes, seg.br);
      return { node: parent, offset: offset >= seg.end ? index + 1 : index };
    }
  }
  return null;
}

function processBlock(block: Element): void {
  if (block.closest(SKIP_SELECTOR)) return;
  const doc = block.ownerDocument;
  const { text, segs } = collectSegments(block);
  const macros = parseMacros(text);
  if (macros.length === 0) return;

  const topLevel: Macro[] = [];
  let covered = -1;
  for (const macro of macros) {
    if (macro.from < covered) continue;
    topLevel.push(macro);
    covered = macro.to;
  }

  for (let i = topLevel.length - 1; i >= 0; i--) {
    const macro = topLevel[i];
    if (segs.some((s) => s.protected && s.start < macro.to && s.end > macro.from)) {
      continue;
    }
    const start = boundaryAt(segs, macro.from);
    const end = boundaryAt(segs, macro.to);
    if (!start || !end) continue;
    const range = doc.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    const holder = doc.createElement("span");
    holder.innerHTML = renderReadingHtml(text.slice(macro.from, macro.to));
    const fragment = doc.createDocumentFragment();
    while (holder.firstChild) fragment.appendChild(holder.firstChild);
    range.deleteContents();
    range.insertNode(fragment);
  }
}

export function registerReadingView(plugin: Plugin): void {
  plugin.registerMarkdownPostProcessor((element) => {
    const candidates: Element[] = [];
    if (element.matches(BLOCK_SELECTOR)) candidates.push(element);
    for (const el of Array.from(element.querySelectorAll(BLOCK_SELECTOR))) {
      candidates.push(el);
    }
    for (const block of candidates) {
      if (block.querySelector(BLOCK_SELECTOR)) continue;
      processBlock(block);
    }
  });
}
