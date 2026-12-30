import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { RangeSetBuilder, type Extension } from "@codemirror/state";
import { editorLivePreviewField } from "obsidian";
import { planDecorations } from "./livepreview.ts";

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
  const specs = planDecorations(
    view.state.doc.toString(),
    view.state.selection.ranges.map((r) => ({ from: r.from, to: r.to })),
    livePreview,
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

class PrismDecorationsPlugin {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = buildDecorations(view);
  }

  update(update: ViewUpdate): void {
    const liveBefore = update.startState.field(editorLivePreviewField, false) ?? false;
    const liveNow = update.state.field(editorLivePreviewField, false) ?? false;
    if (update.docChanged || update.selectionSet || update.viewportChanged || liveBefore !== liveNow) {
      this.decorations = buildDecorations(update.view);
    }
  }
}

export function prismDecorationsExtension(): Extension {
  return ViewPlugin.fromClass(PrismDecorationsPlugin, {
    decorations: (v) => v.decorations,
  });
}
