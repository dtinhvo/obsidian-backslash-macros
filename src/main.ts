import { Plugin } from "obsidian";
import { prismDecorationsExtension } from "./editor.ts";
import { registerReadingView } from "./reading.ts";

export default class PrismMacrosPlugin extends Plugin {
  async onload() {
    this.registerEditorExtension(prismDecorationsExtension());
    registerReadingView(this);
  }
  onunload() {}
}
