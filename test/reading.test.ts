import test from "node:test";
import assert from "node:assert/strict";
import { MACRO_DEFS, type MacroDef } from "../src/parser.ts";
import { renderReadingHtml } from "../src/reading.ts";

test("reading view rendering of macros", () => {
  assert.equal(
    renderReadingHtml("a \\LLM[old]{new} b"),
    'a <span class="prism-llm-before">old</span> <span class="prism-llm-after">new</span> b',
  );
  assert.equal(renderReadingHtml("\\TODO{todo}"), '<span class="prism-todo-inline">todo</span>');
  assert.equal(
    renderReadingHtml("\\WIP[idea]{body}"),
    '<span class="prism-wip-header">(idea)</span><span class="prism-wip-body">body</span>',
  );
  assert.equal(
    renderReadingHtml("\\TODO[topic]{body}"),
    '<span class="prism-todo-header">(topic)</span><span class="prism-todo-body">body</span>',
  );
  assert.equal(renderReadingHtml("\\TODO"), '<span class="prism-todo-inline">(TODO)</span>');
  assert.equal(renderReadingHtml("\\TBD"), '<span class="prism-tbd">...</span>');
  assert.equal(renderReadingHtml("\\TOCITE{arg}"), '<span class="prism-tocite">[arg]</span>');
  assert.equal(renderReadingHtml("a < b & c"), "a &lt; b &amp; c");
  assert.equal(renderReadingHtml("plain text"), "plain text");
});

test("custom command formats its content, bracket and block", () => {
  const box: MacroDef = {
    name: "BOX",
    contentFormat: { className: "box-inline", prefix: "<", suffix: ">" },
    bracketFormat: { className: "box-topic", prefix: "(", suffix: ")" },
    blockFormat: { className: "box-body" },
  };
  const defs = [...MACRO_DEFS, box];
  assert.equal(
    renderReadingHtml("\\BOX[idea]{text}", defs),
    '<span class="box-topic">(idea)</span><span class="box-body">text</span>',
  );
  assert.equal(
    renderReadingHtml("\\BOX{inline}", defs),
    '<span class="box-inline">&lt;inline&gt;</span>',
  );
});
