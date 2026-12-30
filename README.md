# Backslash Macros for Obsidian

## Overview

![A note in Live Preview with coloured revisions, TODO and WIP markers and a citation.](assets/live-preview.png)

Backslash Macros styles commands such as `\TODO{...}` or `\LLM[old]{new}` in your notes, in
both Live Preview and Reading view. It helps you see revisions, open points and missing
citations while drafting.

The syntax is inspired by LaTeX commands but follows no standard: a command means only
what you set it to look like. The plugin never changes the text of your notes.

## How it works

### What you type

In Source mode you see the plain text:

![The note in Source mode, showing the commands as typed.](assets/source-mode.png)

### Braces only, or brackets and braces

`\NAME{text}` styles one piece of text. `\NAME[note]{text}` has two parts, `[ ]` and
`{ }`, and each has its own style.

![Commands with braces only compared with commands with brackets and braces.](assets/forms.png)

### Live Preview and Reading view

Move the cursor into a command to see and edit its source, just like `**bold**`.

![The cursor inside a revision command, showing its source.](assets/editing.png)

![The same note in Reading view.](assets/reading-view.png)

### Nested commands

A command can sit inside the `[ ]` or `{ }` text of another one, at any depth. In Source
mode you type:

```text
We report \TODO{check \WIP{the fit} before submitting} here.

The current \LLM[grows]{increases, see \TOCITE{Smith2024},} with bias.

\TODO[figure 2]
{
Redraw it. \WIP{Caption to follow, value \TBD.}
}
```

Live Preview and Reading view show it like this:

![The nested example above, rendered in Live Preview and in Reading view.](assets/nested.png)

The innermost command sets the style of its own text. What it does not set comes from the
commands around it: `\WIP` inside `\TODO` is magenta and italic, and stays bold. A
strikethrough around a command also runs through it. (This picture is drawn from the
plugin's output, not captured from Obsidian.)

## Commands included

| You type | You see |
|---|---|
| `\TODO{text}` | bold red text |
| `\TODO[title]{text}` | bold red `(title)`, then red text |
| `\WIP{text}` | italic magenta text |
| `\WIP[title]{text}` | italic magenta `(title)`, then normal text |
| `\LLM{new}` | `new` in orange |
| `\LLM[old]{new}` | `old` struck through, then `new`, both in orange |
| `\LLM[old][{round 1}]{new}` | the same; the extra brackets are hidden |
| `\TBD` | red `...` |
| `\TOCITE{key}` | bold blue `[key]` |

## Change commands or add your own

Open **Settings → Backslash Macros**. Every command can be edited; changes apply at once.

![The settings tab listing all commands.](assets/settings.png)

- **Edit** changes how a command looks.
- **Reset** restores an included command.
- **Delete** removes `\TOCITE` or a command you added.
- **Add command** creates a new one. You only need to give it a name.

![The dialog for editing a command, with a colour picker, switches and drop-down lists.](assets/edit-command.png)

| Setting | Choices |
|---|---|
| How you type it | `\NAME`, `\NAME{text}`, `\NAME[note]{text}`, `\NAME[old]{new}`, `\NAME[title]{block of text}` |
| Color | colour picker, or the normal text colour |
| Bold, Italic | on or off |
| Line | none, strikethrough, underline |
| Surround with | nothing, `( )`, `[ ]`, `< >`, `{ }` |
| Between [ ] and { } | nothing, space, arrow, colon |
| Text shown when empty | any word |

## Good to know

- Commands inside code and math (`$...$`) are left as they are.
- `\\TODO` (two backslashes) is not treated as a command.
- Reading view leaves a command unstyled if it contains other formatting, such as
  emphasis or a link.
- In Reading view, `\\TODO` can still be styled, because Obsidian has already turned it
  into `\TODO`.
- Colours do not yet apply in pop-out windows.

## Installation

Install with [BRAT](https://github.com/TfTHacker/obsidian42-brat): choose **Add beta
plugin**, enter `dtinhvo/obsidian-backslash-macros`, then enable **Backslash Macros**.

To build from source instead (Node 22):

```sh
git clone https://github.com/dtinhvo/obsidian-backslash-macros.git
cd obsidian-backslash-macros
npm install
npm run build
```

Copy `main.js` and `manifest.json` into
`<your vault>/.obsidian/plugins/backslash-macros/`, then enable **Backslash Macros** under
**Settings → Community plugins**.

## Development

```sh
npm test          # node --test test/*.test.ts
npm run typecheck
npm run build     # npm run dev for watch mode
```

## License

[MIT](LICENSE)
