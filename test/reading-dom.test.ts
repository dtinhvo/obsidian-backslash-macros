import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import type { MacroDef } from "../src/parser.ts";
import { registerReadingView } from "../src/reading.ts";

function processHtml(html: string): HTMLElement {
  const dom = new JSDOM(`<div class="markdown-rendered">${html}</div>`);
  const doc = dom.window.document;
  const root = doc.querySelector(".markdown-rendered") as HTMLElement;
  let processor: ((el: HTMLElement, ctx: unknown) => void) | undefined;
  registerReadingView({
    registerMarkdownPostProcessor: (fn: (el: HTMLElement, ctx: unknown) => void) => {
      processor = fn;
    },
  } as never);
  processor!(root, {});
  return root;
}

test("reading renders macros split by keyword-highlighter spans", () => {
  const root = processHtml('<p>Inline \\<span class="kh-highlighted">TODO</span>{check this} end</p>');
  assert.equal(root.querySelectorAll(".backslash-TODO-inline").length, 1);
  assert.equal(root.querySelector(".backslash-TODO-inline")?.textContent, "check this");
});

test("reading leaves macros with protected markup raw and keeps the markup", () => {
  const math = processHtml('<p>Before \\TODO{check <span class="math">E=mc^2</span>} after</p>');
  assert.equal(math.querySelectorAll(".backslash-TODO-inline").length, 0);
  assert.ok(math.querySelector(".math"));
  assert.ok(math.textContent?.includes("\\TODO{check"));

  const code = processHtml("<p>\\TODO{use <code>x</code>} end</p>");
  assert.equal(code.querySelectorAll(".backslash-TODO-inline").length, 0);
  assert.ok(code.querySelector("code"));

  const em = processHtml("<p>\\TODO{some <em>bold</em> text}</p>");
  assert.equal(em.querySelectorAll(".backslash-TODO-inline").length, 0);
  assert.ok(em.querySelector("em"));
});

test("reading does not merge macros across block children", () => {
  const root = processHtml("<blockquote><p>\\TODO{a</p><p>b}</p></blockquote>");
  assert.equal(root.querySelectorAll(".backslash-TODO-inline").length, 0);
  assert.equal(root.querySelectorAll("p").length, 2);
});

test("reading renders ordinary plain-text macros", () => {
  const root = processHtml("<p>\\TODO{plain} and \\LLM[old]{new}</p>");
  assert.equal(root.querySelector(".backslash-TODO-inline")?.textContent, "plain");
  assert.equal(root.querySelector(".backslash-LLM-header")?.textContent, "old");
  assert.equal(root.querySelector(".backslash-LLM-inline")?.textContent, "new");
});

test("reading uses updated custom definitions on rerender", () => {
  let defs: MacroDef[] = [];
  let processor: ((el: HTMLElement, ctx: unknown) => void) | undefined;
  registerReadingView(
    {
      registerMarkdownPostProcessor: (fn: (el: HTMLElement, ctx: unknown) => void) => {
        processor = fn;
      },
    } as never,
    () => defs,
  );
  const render = (html: string): HTMLElement => {
    const dom = new JSDOM(`<div class="markdown-rendered">${html}</div>`);
    const root = dom.window.document.querySelector(".markdown-rendered") as HTMLElement;
    processor!(root, {});
    return root;
  };

  defs = [
    {
      name: "BOX",
      contentFormat: { className: "box-inline", prefix: "<", suffix: ">" },
    },
  ];
  assert.equal(render("<p>\\BOX{one}</p>").querySelector(".box-inline")?.textContent, "<one>");

  defs = [
    {
      name: "BOX",
      contentFormat: { className: "box-updated", prefix: "[", suffix: "]" },
    },
  ];
  assert.equal(render("<p>\\BOX{two}</p>").querySelector(".box-updated")?.textContent, "[two]");
});
