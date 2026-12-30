# Backslash Macros for Obsidian

## Overview

![A note in Live Preview with revisions, TODO and WIP markers and a citation rendered in colour.](assets/live-preview.png)

Backslash Macros renders the backslash macros of a Prism manuscript (`\LLM`, `\TODO`,
`\WIP`, `\TBD`, `\TOCITE`) in your Markdown notes, in both Live Preview and Reading
view. It helps you see revisions, open points and missing citations while drafting.
The plugin is display-only: it never changes the text of your notes.

## How it works

Type a macro in your note and it is formatted automatically.

| Macro | Shown as |
|---|---|
| `\LLM[old]{new}` | `old` struck through, `new`, both in orange |
| `\LLM[old][{round 1}]{new}` | same; the history brackets are hidden |
| `\LLM{new}` | `new` in orange |
| `\TODO{text}` | bold red text |
| `\WIP{text}` | italic dark magenta text |
| `\TODO[topic]{body}` | block: bold red `(topic)` header, red body |
| `\WIP[idea]{body}` | block: italic magenta `(idea)` header, normal body |
| `\TODO` / `\WIP` | `(TODO)` / `(WIP)` |
| `\TBD` | red `...` |
| `\TOCITE{key}` | bold blue `[key]` |

### Edit a macro

In Live Preview, move the cursor into a macro to see and edit its source, just like
`**bold**`.

![The cursor inside a revision macro, showing its source.](assets/editing.png)

### Reading view

![The same note in Reading view.](assets/reading-view.png)

## Custom commands

![The settings tab listing custom commands.](assets/settings.png)

Open **Settings → Backslash Macros** to add, edit or delete your own commands. Changes apply
immediately, without a restart.

For each command you set its name (without the backslash) and the formatting of the
`{}` content, the `[]` content and the block body: CSS class, prefix, suffix, separator
and fallback text. The plugin ships no CSS for new class names, so style them in a CSS
snippet:

```css
.box-inline { color: teal; font-weight: 700; }
```

## Advanced features

- Nested braces and nested macros inside block bodies are supported.
- Macros inside inline code, fenced code and `$...$` / `$$...$$` math stay raw.
- `\\TODO` is an escaped backslash, not a macro.
- `%` is ordinary text, not a LaTeX comment.
- The colours are the CSS variables `--prism-llm`, `--prism-todo`, `--prism-wip` and
  `--prism-tocite`; override them in a CSS snippet.

## Limitations

- Reading view renders a macro only if it sits in one block; a macro containing
  emphasis or a link stays raw.
- In Reading view, `\\TODO` can render as a macro, because Markdown has already turned it
  into `\TODO`.
- The settings tab does not expose the syntax shape of a command (which brackets it
  takes, inline or block); change `shape` in `CUSTOM_MACROS` in `src/parser.ts`.

## Installation

The plugin is not in the Community Plugins store. Install it with
[BRAT](https://github.com/TfTHacker/obsidian42-brat): choose **Add beta plugin**, enter
`dtinhvo/obsidian-backslash-macros`, then enable **Backslash Macros**.

To build from source instead (Node 22):

```sh
git clone https://github.com/dtinhvo/obsidian-backslash-macros.git
cd obsidian-backslash-macros
npm install
npm run build
```

Copy `main.js`, `manifest.json` and `styles.css` into
`<your vault>/.obsidian/plugins/backslash-macros/`, then enable **Backslash Macros**
under **Settings → Community plugins**.

## Development

```sh
npm test          # node --test test/*.test.ts
npm run typecheck
npm run build     # npm run dev for watch mode
```

## License

[MIT](LICENSE)
