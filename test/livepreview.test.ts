import test from "node:test";
import assert from "node:assert/strict";
import { MACRO_DEFS, type MacroDef } from "../src/parser.ts";
import { planDecorations, type Selection } from "../src/livepreview.ts";

const plan = (text: string, selections: Selection[] = [], live = true) =>
  planDecorations(text, selections, live);

test("collapsed inline and block forms", () => {
  assert.deepEqual(plan("\\LLM[old]{new}"), [
    { from: 0, to: 5, type: "replace", text: "" },
    { from: 5, to: 8, type: "mark", className: "backslash-LLM-header" },
    { from: 8, to: 10, type: "replace", text: " " },
    { from: 10, to: 13, type: "mark", className: "backslash-LLM-inline" },
    { from: 13, to: 14, type: "replace", text: "" },
  ]);
  assert.deepEqual(plan("\\TODO{todo}"), [
    { from: 0, to: 6, type: "replace", text: "" },
    { from: 6, to: 10, type: "mark", className: "backslash-TODO-inline" },
    { from: 10, to: 11, type: "replace", text: "" },
  ]);
  assert.deepEqual(plan("\\TODO[topic]{body}"), [
    { from: 0, to: 6, type: "replace", text: "(" },
    { from: 6, to: 11, type: "mark", className: "backslash-TODO-header" },
    { from: 11, to: 13, type: "replace", text: ")" },
    { from: 13, to: 17, type: "mark", className: "backslash-TODO-body" },
    { from: 17, to: 18, type: "replace", text: "" },
  ]);
  assert.deepEqual(plan("\\TODO[]{body}")[0], {
    from: 0,
    to: 8,
    type: "replace",
    text: "(TODO)",
    className: "backslash-TODO-header",
  });
  assert.deepEqual(plan("\\TBD")[0], { from: 0, to: 4, type: "replace", text: "...", className: "backslash-TBD-inline" });
  assert.deepEqual(plan("\\TODO").map((s) => s.text ?? s.className), ["(TODO)"]);
  assert.deepEqual(plan("\\WIP{text}").find((s) => s.type === "mark")?.className, "backslash-WIP-inline");
  assert.deepEqual(plan("\\TOCITE{arg}"), [
    { from: 0, to: 8, type: "replace", text: "[" },
    { from: 8, to: 11, type: "mark", className: "backslash-TOCITE-inline" },
    { from: 11, to: 12, type: "replace", text: "]" },
  ]);
});

test("cursor reveal, source mode and selection handling", () => {
  assert.deepEqual(plan("\\TODO{todo}", [{ from: 3, to: 3 }]), [
    { from: 6, to: 10, type: "mark", className: "backslash-TODO-inline" },
  ]);
  assert.deepEqual(plan("\\TODO{todo}", [], false), []);
  assert.equal(
    plan("\\TODO{a} \\TODO{b}", [{ from: 2, to: 2 }]).filter((s) => s.type === "replace").length,
    2,
  );
});

test("multi-line block replacements never cross newlines", () => {
  const ml = "\\TODO[topic]{\nbody\n}";
  const specs = plan(ml);
  assert.ok(specs.filter((s) => s.type === "replace").every((s) => !ml.slice(s.from, s.to).includes("\n")));
  assert.deepEqual(
    specs.filter((s) => s.type === "replace").map((s) => [s.from, s.to, s.text]),
    [
      [0, 6, "("],
      [11, 13, ")"],
      [19, 20, ""],
    ],
  );

  const ml2 = "\\WIP[idea]\n{\ntext\n}";
  assert.ok(plan(ml2).filter((s) => s.type === "replace").every((s) => !ml2.slice(s.from, s.to).includes("\n")));
});

test("nested LLM inside WIP does not duplicate or overlap replaces", () => {
  const nested = "\\WIP[x]{\n\\LLM{a}\n}";
  const ns = plan(nested);
  assert.ok(ns.some((s) => s.type === "replace" && nested.slice(s.from, s.to) === "\\LLM{"));
  const replaceRanges = ns.filter((s) => s.type === "replace").map((s) => `${s.from}:${s.to}`);
  assert.equal(new Set(replaceRanges).size, replaceRanges.length);
  const reps = ns.filter((s) => s.type === "replace").sort((a, b) => a.from - b.from);
  for (let i = 1; i < reps.length; i++) assert.ok(reps[i].from >= reps[i - 1].to);
  assert.ok(ns.some((s) => s.type === "mark" && s.className === "backslash-LLM-inline"));
  assert.ok(ns.some((s) => s.type === "mark" && s.className === "backslash-WIP-body"));
});

test("custom command uses its content, bracket and block formats", () => {
  const box: MacroDef = {
    name: "BOX",
    contentFormat: { className: "box-inline", prefix: "<", suffix: ">" },
    bracketFormat: { className: "box-topic", prefix: "(", suffix: ")" },
    blockFormat: { className: "box-body" },
  };
  const defs = [...MACRO_DEFS, box];
  assert.deepEqual(planDecorations("\\BOX[idea]{text}", [], true, defs), [
    { from: 0, to: 5, type: "replace", text: "(" },
    { from: 5, to: 9, type: "mark", className: "box-topic" },
    { from: 9, to: 11, type: "replace", text: ")" },
    { from: 11, to: 15, type: "mark", className: "box-body" },
    { from: 15, to: 16, type: "replace", text: "" },
  ]);
  assert.deepEqual(planDecorations("\\BOX{inline}", [], true, defs), [
    { from: 0, to: 5, type: "replace", text: "<" },
    { from: 5, to: 11, type: "mark", className: "box-inline" },
    { from: 11, to: 12, type: "replace", text: ">" },
  ]);
});

test("multi-line empty-topic blocks split replacements around newlines", () => {
  const text = "\\TODO[]\n{body}";
  assert.deepEqual(plan(text), [
    { from: 0, to: 7, type: "replace", text: "(TODO)", className: "backslash-TODO-header" },
    { from: 8, to: 9, type: "replace", text: "" },
    { from: 9, to: 13, type: "mark", className: "backslash-TODO-body" },
    { from: 13, to: 14, type: "replace", text: "" },
  ]);
  for (const s of ["\\TODO[]\n{body}", "\\WIP[]\n{body}", "\\TODO\n[]{body}"]) {
    const replaces = plan(s).filter((x) => x.type === "replace");
    assert.ok(replaces.every((r) => !s.slice(r.from, r.to).includes("\n")), s);
  }
});

test("nested macros: each outer mark strictly contains the inner one", () => {
  // CodeMirror has no reliable order for equal ranges, so there must be none.
  const text = "\\TODO{\\WIP{\\TOCITE{x}}}";
  const marks = plan(text).filter((s) => s.type === "mark");
  assert.deepEqual(
    marks.map((s) => [text.slice(s.from, s.to), s.className]),
    [
      ["\\WIP{\\TOCITE{x}}", "backslash-TODO-inline"],
      ["\\TOCITE{x}", "backslash-WIP-inline"],
      ["x", "backslash-TOCITE-inline"],
    ],
  );
});
