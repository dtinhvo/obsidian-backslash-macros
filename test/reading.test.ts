import test from "node:test";
import assert from "node:assert/strict";
import { MACRO_DEFS, type MacroDef } from "../src/parser.ts";
import { renderReadingHtml } from "../src/reading.ts";

test("reading view rendering of macros", () => {
  assert.equal(
    renderReadingHtml("a \\LLM[old]{new} b"),
    'a <span class="backslash-LLM-header">old</span> <span class="backslash-LLM-inline">new</span> b',
  );
  assert.equal(renderReadingHtml("\\TODO{todo}"), '<span class="backslash-TODO-inline">todo</span>');
  assert.equal(
    renderReadingHtml("\\WIP[idea]{body}"),
    '<span class="backslash-WIP-header">(idea)</span><span class="backslash-WIP-body">body</span>',
  );
  assert.equal(
    renderReadingHtml("\\TODO[topic]{body}"),
    '<span class="backslash-TODO-header">(topic)</span><span class="backslash-TODO-body">body</span>',
  );
  assert.equal(renderReadingHtml("\\TODO"), '<span class="backslash-TODO-inline">(TODO)</span>');
  assert.equal(renderReadingHtml("\\TBD"), '<span class="backslash-TBD-inline">...</span>');
  assert.equal(renderReadingHtml("\\TOCITE{arg}"), '<span class="backslash-TOCITE-inline">[arg]</span>');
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

test("nested macros render inside the outer span", () => {
  assert.equal(
    renderReadingHtml("\\TODO{a \\WIP{b \\TOCITE{c}} d}"),
    '<span class="backslash-TODO-inline">a <span class="backslash-WIP-inline">b <span class="backslash-TOCITE-inline">[c]</span></span> d</span>',
  );
});
