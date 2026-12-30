import test from "node:test";
import assert from "node:assert/strict";
import {
  BUILTIN_MACROS,
  CUSTOM_MACROS,
  MACRO_DEFS,
  cleanMacroDef,
  macroCss,
  parseMacros,
  readCommands,
  validateCustomMacro,
  type Macro,
  type MacroDef,
} from "../src/parser.ts";

function slices(text: string, m: Macro): Array<[string, string]> {
  return m.spans.map((s) => [s.role, text.slice(s.from, s.to)]);
}

function assertTiles(text: string, macros: Macro[]): void {
  for (const m of macros) {
    assert.equal(m.spans[0]?.from, m.from);
    assert.equal(m.spans[m.spans.length - 1]?.to, m.to);
    for (let i = 1; i < m.spans.length; i++) {
      assert.equal(m.spans[i - 1].to, m.spans[i].from);
    }
    for (const s of m.spans) {
      assert.ok(s.from >= m.from && s.to <= m.to && s.from <= s.to);
    }
  }
}

test("block TODO spans and block flag", () => {
  const text = "\\TODO[topic]{text}";
  const ms = parseMacros(text);
  assert.equal(ms.length, 1);
  assert.deepEqual(slices(text, ms[0]), [
    ["syntax", "\\TODO["],
    ["header", "topic"],
    ["syntax", "]{"],
    ["body", "text"],
    ["syntax", "}"],
  ]);
  assert.equal(ms[0].block, true);
  assertTiles(text, ms);
});

test("inline TODO and bare TODO", () => {
  assert.deepEqual(slices("\\TODO{x}", parseMacros("\\TODO{x}")[0]), [
    ["syntax", "\\TODO{"],
    ["content", "x"],
    ["syntax", "}"],
  ]);
  assert.equal(parseMacros("\\TODO{x}")[0].block, false);
  assert.deepEqual(slices("\\TODO", parseMacros("\\TODO")[0]), [["syntax", "\\TODO"]]);
});

test("WIP block, inline, bare and empty-topic block", () => {
  assert.deepEqual(slices("\\WIP[idea]{body}", parseMacros("\\WIP[idea]{body}")[0]), [
    ["syntax", "\\WIP["],
    ["header", "idea"],
    ["syntax", "]{"],
    ["body", "body"],
    ["syntax", "}"],
  ]);
  assert.deepEqual(slices("\\WIP{text}", parseMacros("\\WIP{text}")[0]), [
    ["syntax", "\\WIP{"],
    ["content", "text"],
    ["syntax", "}"],
  ]);
  assert.deepEqual(slices("\\WIP", parseMacros("\\WIP")[0]), [["syntax", "\\WIP"]]);
  assert.deepEqual(slices("\\TODO[]{text}", parseMacros("\\TODO[]{text}")[0]), [
    ["syntax", "\\TODO[]{"],
    ["body", "text"],
    ["syntax", "}"],
  ]);
});

test("LLM forms, history slots and nested braces", () => {
  assert.deepEqual(slices("\\LLM[old]{new}", parseMacros("\\LLM[old]{new}")[0]), [
    ["syntax", "\\LLM["],
    ["before", "old"],
    ["syntax", "]{"],
    ["content", "new"],
    ["syntax", "}"],
  ]);
  assert.deepEqual(parseMacros("\\LLM[new]"), []);
  assert.deepEqual(slices("\\LLM{a}", parseMacros("\\LLM{a}")[0]), [
    ["syntax", "\\LLM{"],
    ["content", "a"],
    ["syntax", "}"],
  ]);
  assert.deepEqual(slices("\\LLM[a][{r1}][{r2}]{b}", parseMacros("\\LLM[a][{r1}][{r2}]{b}")[0]), [
    ["syntax", "\\LLM["],
    ["before", "a"],
    ["syntax", "][{r1}][{r2}]{"],
    ["content", "b"],
    ["syntax", "}"],
  ]);
  assert.deepEqual(slices("\\LLM[a {x}]{b {y}}", parseMacros("\\LLM[a {x}]{b {y}}")[0]), [
    ["syntax", "\\LLM["],
    ["before", "a {x}"],
    ["syntax", "]{"],
    ["content", "b {y}"],
    ["syntax", "}"],
  ]);
});

test("TBD and TOCITE", () => {
  assert.deepEqual(slices("\\TBD", parseMacros("\\TBD")[0]), [["syntax", "\\TBD"]]);
  assert.deepEqual(slices("\\TOCITE{2011_Momotenko}", parseMacros("\\TOCITE{2011_Momotenko}")[0]), [
    ["syntax", "\\TOCITE{"],
    ["content", "2011_Momotenko"],
    ["syntax", "}"],
  ]);
});

test("TOCITE is defined as a custom command", () => {
  assert.ok(CUSTOM_MACROS.some((def) => def.name === "TOCITE"));
  assert.ok(!BUILTIN_MACROS.some((def) => def.name === "TOCITE"));
});

test("custom command formats [] and {} through its definition", () => {
  const box: MacroDef = {
    name: "BOX",
    contentFormat: { className: "box-inline", prefix: "<", suffix: ">" },
    bracketFormat: { className: "box-topic", prefix: "(", suffix: ")" },
    blockFormat: { className: "box-body" },
  };
  const defs = [...MACRO_DEFS, box];
  const text = "\\BOX[idea]{text} and \\BOX{inline}";
  const ms = parseMacros(text, defs);
  assert.deepEqual(ms.map((m) => m.kind), ["BOX", "BOX"]);
  assert.equal(ms[0].block, true);
  assert.equal(ms[1].block, false);
  assert.deepEqual(slices(text, ms[0]), [
    ["syntax", "\\BOX["],
    ["header", "idea"],
    ["syntax", "]{"],
    ["body", "text"],
    ["syntax", "}"],
  ]);
  assert.deepEqual(slices(text, ms[1]), [
    ["syntax", "\\BOX{"],
    ["content", "inline"],
    ["syntax", "}"],
  ]);
});

test("multi-line block with brace on next line", () => {
  const text = "\\WIP[idea]\n{\ntext\n}";
  assert.deepEqual(slices(text, parseMacros(text)[0]), [
    ["syntax", "\\WIP["],
    ["header", "idea"],
    ["syntax", "]\n{"],
    ["body", "\ntext\n"],
    ["syntax", "}"],
  ]);
  assertTiles(text, parseMacros(text));
});

test("nested LLM inside WIP block body", () => {
  const text = "\\WIP[x]{\n\\LLM{new}\n}";
  const nested = parseMacros(text);
  assert.deepEqual(nested.map((m) => m.kind), ["WIP", "LLM"]);
  assert.equal(nested[1].from, "\\WIP[x]{\n".length);
  assertTiles(text, nested);
});

test("non-macros and guards", () => {
  for (const s of [
    "\\\\TODO{x}",
    "\\TODOx",
    "\\LLM x",
    "\\TODO{unclosed",
    "\\LLM{a\n\nb}",
    "`\\TODO{x}`",
    "```\n\\TODO{x}\n```",
    "$\\LLM{a}$",
    "$$\\TODO{x}$$",
  ]) {
    assert.deepEqual(parseMacros(s), [], `should skip: ${s}`);
  }
  assert.equal(parseMacros("\\\\\\TODO{x}").length, 1);
  assert.equal(parseMacros("100% \\TODO{x}").length, 1);
});

test("whitespace between command and bracket, fenced tilde code", () => {
  const spaced = "\\TODO [topic]{text}";
  assert.deepEqual(slices(spaced, parseMacros(spaced)[0]), [
    ["syntax", "\\TODO ["],
    ["header", "topic"],
    ["syntax", "]{"],
    ["body", "text"],
    ["syntax", "}"],
  ]);
  assert.deepEqual(parseMacros("~~~\n\\TODO{x}\n~~~"), []);
});

test("block without body leaves trailing whitespace outside the macro", () => {
  const space = "\\TODO[topic] next";
  const ms = parseMacros(space);
  assert.equal(ms.length, 1);
  assert.equal(ms[0].to, "\\TODO[topic]".length);
  assert.equal(space.slice(ms[0].to), " next");
  assertTiles(space, ms);

  const newline = "\\TODO[topic]\nnext";
  const m2 = parseMacros(newline)[0];
  assert.equal(m2.to, "\\TODO[topic]".length);
  assert.equal(newline.slice(m2.to), "\nnext");
  assertTiles(newline, parseMacros(newline));
});

test("fenced code inside blockquotes and lists is skipped", () => {
  assert.deepEqual(parseMacros("> ```\n> \\TODO{x}\n> ```"), []);
  assert.deepEqual(parseMacros("- ```\n  \\TODO{x}\n  ```"), []);
});

test("escaped dollar is not a math opener", () => {
  const text = "costs \\$5 and \\TODO{x} where $y=1$";
  const ms = parseMacros(text);
  assert.equal(ms.length, 1);
  assert.equal(ms[0].kind, "TODO");
});

test("cleanMacroDef trims names, names the classes and drops unsafe values", () => {
  const cleaned = cleanMacroDef({
    name: " BOX ",
    contentFormat: { color: "red; } body {", bold: true, prefix: "<", suffix: "" },
    blockFormat: {},
    shape: { brackets: "none" },
  });
  assert.deepEqual(cleaned, {
    name: "BOX",
    contentFormat: { className: "backslash-BOX-inline", bold: true, prefix: "<" },
    blockFormat: { className: "backslash-BOX-body" },
    shape: { brackets: "none" },
  });
});

test("validateCustomMacro rejects empty, invalid, built-in and duplicate names", () => {
  assert.equal(validateCustomMacro({ name: "BOX" }, []), null);
  assert.equal(validateCustomMacro({ name: "" }, []), "Enter a command name.");
  assert.equal(
    validateCustomMacro({ name: "1BOX" }, []),
    "Command names use letters and digits and start with a letter.",
  );
  assert.equal(validateCustomMacro({ name: "TODO" }, []), "\\TODO is a built-in command.");
  assert.equal(validateCustomMacro({ name: "BOX" }, [{ name: "BOX" }]), "\\BOX is already defined.");
});

test("readCommands keeps built-ins and migrates 0.1.0 settings", () => {
  const names = (data: unknown) => readCommands(data).map((d) => d.name);
  assert.deepEqual(names(null), MACRO_DEFS.map((d) => d.name));
  assert.deepEqual(names({ commands: [] }), BUILTIN_MACROS.map((d) => d.name));
  const old = readCommands({ customMacros: [{ name: "TOCITE", contentFormat: { className: "x", prefix: "{" } }] });
  const tocite = old.find((d) => d.name === "TOCITE")!.contentFormat!;
  assert.equal(tocite.color, CUSTOM_MACROS[0].contentFormat!.color);
  assert.equal(tocite.prefix, "{");
  assert.match(macroCss(old), /\.backslash-TOCITE-inline \{ color: #0000ff; font-weight: 700; \}/);
});

test("macros nest at any depth in every text part", () => {
  const found = (text: string) => parseMacros(text).map((m) => [m.kind, text.slice(m.from, m.to)]);
  assert.deepEqual(found("\\LLM[\\TOCITE{x}]{\\TODO{a \\WIP{b}}}"), [
    ["LLM", "\\LLM[\\TOCITE{x}]{\\TODO{a \\WIP{b}}}"],
    ["TOCITE", "\\TOCITE{x}"],
    ["TODO", "\\TODO{a \\WIP{b}}"],
    ["WIP", "\\WIP{b}"],
  ]);
  assert.deepEqual(found("\\TODO[\\TBD]{body}").map(([k]) => k), ["TODO", "TBD"]);
  assert.deepEqual(found("\\TODO{`\\TBD` $\\TBD$ \\\\TBD}").map(([k]) => k), ["TODO"]);
});
