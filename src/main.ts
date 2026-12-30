import {
  App,
  MarkdownView,
  Modal,
  Plugin,
  PluginSettingTab,
  Setting,
} from "obsidian";
import {
  BUILTIN_MACROS,
  cleanMacroDef,
  macroCss,
  readCommands,
  validateCustomMacro,
  type BackslashMacrosData,
  type MacroDef,
  type MacroFormat,
  type MacroShape,
} from "./parser.ts";
import {
  backslashDecorationsExtension,
  refreshEditorViews,
  setActiveMacroDefs,
} from "./editor.ts";
import { registerReadingView } from "./reading.ts";

const isBuiltin = (name: string): boolean => BUILTIN_MACROS.some((d) => d.name === name);

export default class BackslashMacrosPlugin extends Plugin {
  commands: MacroDef[] = [];
  private styleEl!: HTMLStyleElement;

  async onload(): Promise<void> {
    // shortcut: styles reach the main window only; add popout windows if someone needs them.
    this.styleEl = document.head.createEl("style");
    this.register(() => this.styleEl.remove());
    this.apply(readCommands(await this.loadData()));
    this.registerEditorExtension(backslashDecorationsExtension());
    registerReadingView(this, () => this.commands);
    this.addSettingTab(new BackslashMacrosSettingTab(this.app, this));
  }

  private apply(commands: MacroDef[]): void {
    this.commands = commands;
    setActiveMacroDefs(commands);
    this.styleEl.textContent = macroCss(commands);
  }

  async setCommands(commands: MacroDef[]): Promise<void> {
    this.apply(commands.map(cleanMacroDef));
    const data: BackslashMacrosData = { commands: this.commands };
    await this.saveData(data);
    refreshEditorViews(this.app);
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (leaf.view instanceof MarkdownView) leaf.view.previewMode.rerender(true);
    });
  }
}

type Form = "none" | "braces" | "brackets" | "history" | "block";

const FORMS: Record<Form, { label: string; shape: MacroShape }> = {
  none: { label: "\\NAME  (command only)", shape: { brackets: "none", content: "none" } },
  braces: { label: "\\NAME{text}", shape: { brackets: "none", content: "required" } },
  brackets: { label: "\\NAME[note]{text}", shape: { brackets: "optional", content: "required", block: false } },
  history: { label: "\\NAME[old]{new}", shape: { brackets: "history", content: "required" } },
  block: { label: "\\NAME[title]{block of text}", shape: { brackets: "optional", content: "optional", block: true } },
};

function formOf(def: MacroDef): Form {
  const shape = def.shape ?? {};
  if (shape.brackets === "history") return "history";
  if (shape.brackets === "none") return shape.content === "none" ? "none" : "braces";
  return shape.block ?? def.blockFormat !== undefined ? "block" : "brackets";
}

type Part = "contentFormat" | "bracketFormat" | "blockFormat";

const PARTS: Record<Form, Array<[Part, string]>> = {
  none: [["contentFormat", "Shown text"]],
  braces: [["contentFormat", "Text in { }"]],
  brackets: [["bracketFormat", "Text in [ ]"], ["contentFormat", "Text in { }"]],
  history: [["bracketFormat", "Old text in [ ]"], ["contentFormat", "New text in { }"]],
  block: [
    ["bracketFormat", "Title in [ ]"],
    ["contentFormat", "Short text in { } (no title)"],
    ["blockFormat", "Block text in { } (after a title)"],
  ],
};

const WRAPS: Record<string, string> = { "": "Nothing", "()": "( )", "[]": "[ ]", "<>": "< >", "{}": "{ }" };
const SEPARATORS: Record<string, string> = { "": "Nothing", " ": "Space", " → ": "Arrow →", ": ": "Colon :" };
const LINES: Record<string, string> = { "": "None", strike: "Strikethrough", underline: "Underline" };

function addChoice(
  el: HTMLElement,
  name: string,
  options: Record<string, string>,
  value: string,
  onChange: (value: string) => void,
): void {
  new Setting(el).setName(name).addDropdown((drop) => {
    // Keep a hand-edited value from data.json selectable instead of losing it.
    drop.addOptions(value in options ? options : { ...options, [value]: value });
    drop.setValue(value).onChange(onChange);
  });
}

function addFormatSection(el: HTMLElement, heading: string, format: MacroFormat, isBracket: boolean): void {
  new Setting(el).setName(heading).setHeading();
  const color = new Setting(el).setName("Color").setDesc(format.color ? "" : "Same as normal text");
  color.addColorPicker((picker) => {
    picker.setValue(format.color ?? "#000000").onChange((value) => {
      format.color = value;
      color.setDesc("");
    });
    color.addExtraButton((button) =>
      button
        .setIcon("reset")
        .setTooltip("Use normal text color")
        .onClick(() => {
          picker.setValue("#000000");
          delete format.color;
          color.setDesc("Same as normal text");
        }),
    );
  });
  for (const key of ["bold", "italic"] as const) {
    new Setting(el)
      .setName(key === "bold" ? "Bold" : "Italic")
      .addToggle((toggle) => toggle.setValue(format[key] ?? false).onChange((on) => (format[key] = on)));
  }
  addChoice(el, "Line", LINES, format.line ?? "", (value) => {
    format.line = (value || undefined) as MacroFormat["line"];
  });
  addChoice(el, "Surround with", WRAPS, (format.prefix ?? "") + (format.suffix ?? ""), (value) => {
    format.prefix = value.slice(0, 1);
    format.suffix = value.slice(1);
  });
  if (isBracket) {
    addChoice(el, "Between [ ] and { }", SEPARATORS, format.separator ?? "", (value) => {
      format.separator = value;
    });
  }
  new Setting(el)
    .setName("Text shown when empty")
    .addText((text) => text.setValue(format.fallback ?? "").onChange((value) => (format.fallback = value)));
}

class MacroEditorModal extends Modal {
  private draft: MacroDef;
  private form: Form;
  private errorEl!: HTMLElement;

  constructor(
    app: App,
    private plugin: BackslashMacrosPlugin,
    private index: number,
    private onSaved: () => void,
  ) {
    super(app);
    const existing = plugin.commands[index];
    this.draft = structuredClone(existing ?? { name: "", shape: { ...FORMS.brackets.shape } });
    this.form = formOf(this.draft);
  }

  onOpen(): void {
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    const builtin = this.index >= 0 && isBuiltin(this.draft.name);
    contentEl.createEl("h2", { text: this.index >= 0 ? `Edit \\${this.draft.name}` : "Add command" });
    if (!builtin) {
      new Setting(contentEl)
        .setName("Command name")
        .setDesc("What you type after the backslash. Letters and digits, starting with a letter.")
        .addText((text) => text.setValue(this.draft.name).onChange((value) => (this.draft.name = value)));
    }
    const labels = Object.fromEntries(Object.entries(FORMS).map(([key, form]) => [key, form.label]));
    addChoice(contentEl, "How you type it", labels, this.form, (value) => {
      this.form = value as Form;
      this.draft.shape = {
        ...FORMS[this.form].shape,
        rejectBlankLines: this.draft.shape?.rejectBlankLines ?? false,
      };
      this.render();
    });
    for (const [part, heading] of PARTS[this.form]) {
      addFormatSection(contentEl, heading, (this.draft[part] ??= {}), part === "bracketFormat");
    }
    this.errorEl = contentEl.createEl("p");
    this.errorEl.style.color = "var(--text-error)";
    new Setting(contentEl)
      .addButton((button) => button.setButtonText("Save").setCta().onClick(() => void this.save()))
      .addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()));
  }

  private async save(): Promise<void> {
    const def = cleanMacroDef(this.draft);
    const others = this.plugin.commands.filter((_, index) => index !== this.index);
    const builtin = this.index >= 0 && isBuiltin(this.plugin.commands[this.index].name);
    const error = builtin ? null : validateCustomMacro(def, others);
    if (error) {
      this.errorEl.setText(error);
      return;
    }
    const next = [...this.plugin.commands];
    if (this.index >= 0) next[this.index] = def;
    else next.push(def);
    await this.plugin.setCommands(next);
    this.close();
    this.onSaved();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

class BackslashMacrosSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: BackslashMacrosPlugin,
  ) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl).setName("Commands").setHeading();
    containerEl.createEl("p", { text: "Changes apply immediately in Live Preview and Reading view." });
    this.plugin.commands.forEach((def, index) => {
      const row = new Setting(containerEl)
        .setName(`\\${def.name}`)
        .setDesc(FORMS[formOf(def)].label.replace("NAME", def.name))
        .addButton((button) =>
          button.setButtonText("Edit").onClick(() => {
            new MacroEditorModal(this.app, this.plugin, index, () => this.display()).open();
          }),
        );
      const preset = BUILTIN_MACROS.find((d) => d.name === def.name);
      row.addButton((button) => {
        button.setButtonText(preset ? "Reset" : "Delete");
        if (!preset) button.setWarning();
        button.onClick(() => {
          const next = preset
            ? this.plugin.commands.map((d, i) => (i === index ? preset : d))
            : this.plugin.commands.filter((_, i) => i !== index);
          void this.plugin.setCommands(next).then(() => this.display());
        });
      });
    });
    new Setting(containerEl).addButton((button) =>
      button
        .setButtonText("Add command")
        .setCta()
        .onClick(() => {
          new MacroEditorModal(this.app, this.plugin, -1, () => this.display()).open();
        }),
    );
  }
}
