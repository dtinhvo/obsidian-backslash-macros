# Prism Macros for Obsidian

Render Prism manuscript macros (`\LLM`, `\TODO`, `\WIP`, `\TBD`, `\TOCITE`) in
Markdown notes in Live Preview and Reading view. Live Preview hides the macro syntax
while the cursor is outside a macro and reveals the raw source when the cursor enters,
like `**bold**` / `*italic*`.

## Supported syntax

| Macro | Live Preview / Reading view |
|---|---|
| `\LLM[old]{new}` | `old` struck through in orange, `new` in orange |
| `\LLM[old][{round 1}]{new}` | later history brackets are hidden; only `old` and `new` show |
| `\LLM{new}` | `new` in orange |
| `\TODO[topic]{body}` | block: header `(topic)` red bold, body red; braces hidden while collapsed |
| `\WIP[idea]{body}` | block: header `(idea)` dark magenta italic, body in body style |
| `\TODO{text}` | inline red bold text |
| `\WIP{text}` | inline dark magenta italic text |
| `\TODO` / `\WIP` | rendered as `(TODO)` / `(WIP)` |
| `\TBD` | red `...` |
| `\TOCITE{arg}` | blue bold `[arg]` |

Colours: TODO `red`, WIP `rgb(139, 0, 139)`, LLM `rgb(140, 80, 14)`, TOCITE `blue`.
The grammar handles nested braces, optional `[topic]`/`[before]` brackets, repeated
`[{round}]` history brackets, and nested macros inside block bodies. `%` is ordinary
text in Markdown (not a LaTeX comment); macros inside inline code, fenced code and
`$...$`/`$$...$$` math stay raw. `\\TODO` is an escaped backslash, not a macro.

The plugin is display-only: it never edits note text, and `llm.py` accept/reject
operations are not implemented.

## Custom commands

Custom commands are declarative `MacroDef` entries with a command name and formatting
for the brace content, bracket content and block body:

| Field | Purpose |
|---|---|
| `name` | command name without the backslash |
| `contentFormat` | formatting for `{}` inline content |
| `bracketFormat` | formatting for `[]` content (header/option) |
| `blockFormat` | formatting for the block body when a block command is used |
| `shape` | optional syntax override (`brackets`, `content`, `block`, `rejectBlankLines`) |

Each format accepts `className`, `prefix`, `suffix`, `separator` (between `[]` and `{}`)
and `fallback` (text when the part is absent or empty). A custom definition defaults to
optional `[]`, required `{}`, inline unless `blockFormat` is set:

```ts
{
  name: "BOX",
  contentFormat: { className: "box-inline", prefix: "<", suffix: ">" },
  bracketFormat: { className: "box-topic", prefix: "(", suffix: ")" },
  blockFormat: { className: "box-body" },
}
```

`TOCITE` is the first entry in `CUSTOM_MACROS` in `src/parser.ts`; add more there and
run `npm run build`. `\TODO`, `\WIP`, `\LLM` and `\TBD` are built-in definitions using
the same abstraction.

## Install and development

```sh
cd /home/tvo/apps/obsidian-prism-macros
npm install
npm run build

# load the repo directly in the vault (once)
ln -s /home/tvo/apps/obsidian-prism-macros /home/tvo/DOCWORK/.obsidian/plugins/prism-macros
```

Restart Obsidian with the debug helper (bash function in
`~/shelltools/aliases/FrameWorkAutomations/obsidian`) and drive it with `cdp`:

```sh
source /home/tvo/shelltools/aliases/FrameWorkAutomations/obsidian && ObsidianDebug
cdp eval "app.plugins.enablePluginAndSave('prism-macros').then(() => !!app.plugins.plugins['prism-macros'])"
cdp shot /tmp/prism-macros.png
cdp logs 5
```

`ObsidianDebug` restarts Obsidian with Chrome DevTools Protocol on port 9222 and exports
`OBSIDIAN_CDP_PORT`; `cdp` is `~/.local/bin/cdp` (`eval`, `shot`, `logs`, `targets`,
`raw`). After editing code run `npm run build` and restart Obsidian with `ObsidianDebug`.

## Tests

```sh
npm test          # node --test test/*.test.ts (Node 22 native TS)
npm run typecheck
npm run build
```

## Limitations

- Reading view renders macros only when the whole macro is in one block; a macro split
  across rendered Markdown (for example emphasis or a link inside an argument) stays raw.
- Reading view sees rendered text: Markdown turns `\\TODO` into `\TODO`, so the escaped
  form can render as a macro there (Live Preview and source mode keep it literal).
- `%` is treated as ordinary text; Obsidian `%%` comments are left to Obsidian.
- v0.1 has no settings tab; custom commands are defined in `CUSTOM_MACROS` in source.
