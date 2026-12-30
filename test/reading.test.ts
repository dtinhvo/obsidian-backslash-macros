import test from "node:test";
import assert from "node:assert/strict";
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
