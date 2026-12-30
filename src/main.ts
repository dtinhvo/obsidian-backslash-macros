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
  readCustomMacros,
  validateCustomMacro,
  type MacroDef,
  type MacroFormat,
  type PrismMacrosData,
} from "./parser.ts";
import {
  prismDecorationsExtension,
  refreshEditorViews,
  setActiveMacroDefs,
} from "./editor.ts";
import { registerReadingView } from "./reading.ts";

export default class PrismMacrosPlugin extends Plugin {
  customMacros: MacroDef[] = [];
  macroDefs: MacroDef[] = [...BUILTIN_MACROS];

  async onload(): Promise<void> {
    this.customMacros = readCustomMacros(await this.loadData());
    this.macroDefs = [...BUILTIN_MACROS, ...this.customMacros];
    setActiveMacroDefs(this.macroDefs);
    this.registerEditorExtension(prismDecorationsExtension());
    registerReadingView(this, () => this.macroDefs);
    this.addSettingTab(new PrismMacrosSettingTab(this.app, this));
  }

  onunload(): void {}

  async setCustomMacros(customMacros: MacroDef[]): Promise<void> {
    this.customMacros = customMacros.map(cleanMacroDef);
    this.macroDefs = [...BUILTIN_MACROS, ...this.customMacros];
    setActiveMacroDefs(this.macroDefs);
    const data: PrismMacrosData = { customMacros: this.customMacros };
    await this.saveData(data);
    refreshEditorViews(this.app);
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (leaf.view instanceof MarkdownView) leaf.view.previewMode.rerender(true);
    });
  }
}

const FIELD_LABELS: Record<keyof MacroFormat, string> = {
  className: "CSS class",
  prefix: "Prefix",
  suffix: "Suffix",
  separator: "Separator",
  fallback: "Fallback text",
};

function addFormatSection(
  containerEl: HTMLElement,
  heading: string,
  format: MacroFormat,
  fields: Array<keyof MacroFormat>,
): void {
  new Setting(containerEl).setName(heading).setHeading();
  for (const field of fields) {
    new Setting(containerEl)
      .setName(FIELD_LABELS[field])
      .addText((text) => {
        text.setValue(format[field] ?? "");
        text.onChange((value) => {
          if (value === "") delete format[field];
          else format[field] = value;
        });
      });
  }
}

function describeMacro(def: MacroDef): string {
  const parts: string[] = [];
  const entries: Array<[string, MacroFormat | undefined]> = [
    ["{}", def.contentFormat],
    ["[]", def.bracketFormat],
    ["block", def.blockFormat],
  ];
  for (const [label, format] of entries) {
    if (!format) continue;
    const values = [format.className, format.prefix, format.suffix]
      .filter((value): value is string => Boolean(value))
      .join(" / ");
    if (values) parts.push(`${label}: ${values}`);
  }
  return parts.join(" · ") || "No formatting set";
}

class MacroEditorModal extends Modal {
  private draft: MacroDef;
  private errorEl!: HTMLElement;

  constructor(
    app: App,
    private plugin: PrismMacrosPlugin,
    private index: number,
    private onSaved: () => void,
  ) {
    super(app);
    const existing = index >= 0 ? plugin.customMacros[index] : undefined;
    this.draft = {
      name: existing?.name ?? "",
      contentFormat: { ...(existing?.contentFormat ?? {}) },
      bracketFormat: { ...(existing?.bracketFormat ?? {}) },
      blockFormat: { ...(existing?.blockFormat ?? {}) },
    };
    if (existing?.shape) this.draft.shape = { ...existing.shape };
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", {
      text: this.index >= 0 ? "Edit custom command" : "Add custom command",
    });
    new Setting(contentEl)
      .setName("Command name")
      .setDesc("Used as \\NAME. Letters and digits, starting with a letter.")
      .addText((text) => {
        text.setValue(this.draft.name);
        text.onChange((value) => {
          this.draft.name = value;
        });
      });
    addFormatSection(contentEl, "{} content format", this.draft.contentFormat!, [
      "className",
      "prefix",
      "suffix",
      "fallback",
    ]);
    addFormatSection(contentEl, "[] bracket format", this.draft.bracketFormat!, [
      "className",
      "prefix",
      "suffix",
      "separator",
      "fallback",
    ]);
    addFormatSection(contentEl, "Block body format", this.draft.blockFormat!, [
      "className",
      "prefix",
      "suffix",
      "fallback",
    ]);
    this.errorEl = contentEl.createEl("p");
    this.errorEl.style.color = "var(--text-error)";
    new Setting(contentEl)
      .addButton((button) =>
        button
          .setButtonText("Save")
          .setCta()
          .onClick(() => {
            void this.save();
          }),
      )
      .addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()));
  }

  private async save(): Promise<void> {
    const def = cleanMacroDef(this.draft);
    const others = this.plugin.customMacros.filter((_, index) => index !== this.index);
    const error = validateCustomMacro(def, others);
    if (error) {
      this.errorEl.setText(error);
      return;
    }
    const next = [...this.plugin.customMacros];
    if (this.index >= 0) next[this.index] = def;
    else next.push(def);
    await this.plugin.setCustomMacros(next);
    this.close();
    this.onSaved();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

class PrismMacrosSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: PrismMacrosPlugin,
  ) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl).setName("Custom commands").setHeading();
    containerEl.createEl("p", {
      text: "Commands defined here apply immediately in Live Preview and Reading view. Style their CSS classes with a CSS snippet or theme.",
    });
    if (this.plugin.customMacros.length === 0) {
      containerEl.createEl("p", { text: "No custom commands." });
    }
    this.plugin.customMacros.forEach((def, index) => {
      new Setting(containerEl)
        .setName(`\\${def.name}`)
        .setDesc(describeMacro(def))
        .addButton((button) =>
          button.setButtonText("Edit").onClick(() => {
            new MacroEditorModal(this.app, this.plugin, index, () => this.display()).open();
          }),
        )
        .addButton((button) =>
          button
            .setButtonText("Delete")
            .setWarning()
            .onClick(() => {
              const next = this.plugin.customMacros.filter((_, i) => i !== index);
              void this.plugin.setCustomMacros(next).then(() => this.display());
            }),
        );
    });
    new Setting(containerEl).addButton((button) =>
      button
        .setButtonText("Add custom command")
        .setCta()
        .onClick(() => {
          new MacroEditorModal(this.app, this.plugin, -1, () => this.display()).open();
        }),
    );
  }
}
