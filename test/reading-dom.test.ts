import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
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
  assert.equal(root.querySelectorAll(".prism-todo-inline").length, 1);
  assert.equal(root.querySelector(".prism-todo-inline")?.textContent, "check this");
});

test("reading leaves macros with protected markup raw and keeps the markup", () => {
  const math = processHtml('<p>Before \\TODO{check <span class="math">E=mc^2</span>} after</p>');
  assert.equal(math.querySelectorAll(".prism-todo-inline").length, 0);
  assert.ok(math.querySelector(".math"));
  assert.ok(math.textContent?.includes("\\TODO{check"));

  const code = processHtml("<p>\\TODO{use <code>x</code>} end</p>");
  assert.equal(code.querySelectorAll(".prism-todo-inline").length, 0);
  assert.ok(code.querySelector("code"));

  const em = processHtml("<p>\\TODO{some <em>bold</em> text}</p>");
  assert.equal(em.querySelectorAll(".prism-todo-inline").length, 0);
  assert.ok(em.querySelector("em"));
});

test("reading does not merge macros across block children", () => {
  const root = processHtml("<blockquote><p>\\TODO{a</p><p>b}</p></blockquote>");
  assert.equal(root.querySelectorAll(".prism-todo-inline").length, 0);
  assert.equal(root.querySelectorAll("p").length, 2);
});

test("reading renders ordinary plain-text macros", () => {
  const root = processHtml("<p>\\TODO{plain} and \\LLM[old]{new}</p>");
  assert.equal(root.querySelector(".prism-todo-inline")?.textContent, "plain");
  assert.equal(root.querySelector(".prism-llm-before")?.textContent, "old");
  assert.equal(root.querySelector(".prism-llm-after")?.textContent, "new");
});
