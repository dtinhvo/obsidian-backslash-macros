import { Plugin } from "obsidian";
import { prismDecorationsExtension } from "./editor.ts";

export default class PrismMacrosPlugin extends Plugin {
  async onload() {
    this.registerEditorExtension(prismDecorationsExtension());
  }
  onunload() {}
}
