import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { RangeSetBuilder, StateEffect, StateField, type Extension } from "@codemirror/state";
import { editorLivePreviewField, type App } from "obsidian";
import { MACRO_DEFS, type MacroDef } from "./parser.ts";
import { planDecorations } from "./livepreview.ts";

let activeDefs: MacroDef[] = MACRO_DEFS;
const setDefsEffect = StateEffect.define<MacroDef[]>();
const defsField = StateField.define<MacroDef[]>({
  create: () => activeDefs,
  update(defs, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setDefsEffect)) return effect.value;
    }
    return defs;
  },
});

export function setActiveMacroDefs(defs: MacroDef[]): void {
  activeDefs = defs;
}

export function refreshEditorViews(app: App): void {
  app.workspace.iterateAllLeaves((leaf) => {
    const dom = leaf.view.containerEl.querySelector<HTMLElement>(".cm-editor");
    if (!dom) return;
    EditorView.findFromDOM(dom)?.dispatch({ effects: setDefsEffect.of(activeDefs) });
  });
}

class TextWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly className?: string,
  ) {
    super();
  }

  eq(other: TextWidget): boolean {
    return other.text === this.text && other.className === this.className;
  }

  toDOM(): HTMLElement {
    const span = document.createElement("span");
    if (this.className) span.className = this.className;
    if (this.text) span.textContent = this.text;
    return span;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

function buildDecorations(view: EditorView): DecorationSet {
  const livePreview = view.state.field(editorLivePreviewField, false) ?? false;
  const defs = view.state.field(defsField, false) ?? activeDefs;
  const specs = planDecorations(
    view.state.doc.toString(),
    view.state.selection.ranges.map((r) => ({ from: r.from, to: r.to })),
    livePreview,
    defs,
  );
  const builder = new RangeSetBuilder<Decoration>();
  for (const spec of specs) {
    if (spec.type === "replace") {
      builder.add(
        spec.from,
        spec.to,
        Decoration.replace({ widget: new TextWidget(spec.text ?? "", spec.className) }),
      );
    } else {
      builder.add(spec.from, spec.to, Decoration.mark({ class: spec.className }));
    }
  }
  return builder.finish();
}

class BackslashDecorationsPlugin {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = buildDecorations(view);
  }

  update(update: ViewUpdate): void {
    const liveBefore = update.startState.field(editorLivePreviewField, false) ?? false;
    const liveNow = update.state.field(editorLivePreviewField, false) ?? false;
    const defsBefore = update.startState.field(defsField, false);
    const defsNow = update.state.field(defsField, false);
    if (
      update.docChanged ||
      update.selectionSet ||
      update.viewportChanged ||
      liveBefore !== liveNow ||
      defsBefore !== defsNow
    ) {
      this.decorations = buildDecorations(update.view);
    }
  }
}

export function backslashDecorationsExtension(): Extension {
  return [
    defsField,
    ViewPlugin.fromClass(BackslashDecorationsPlugin, {
      decorations: (v) => v.decorations,
    }),
  ];
}
