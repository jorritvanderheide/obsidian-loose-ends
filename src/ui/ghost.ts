// What a template asks, drawn on the line you would answer it on.
//
// Wiring only. Which template a note came from, which lines, and whether at
// all, is `ghostsFor` in core. The widget is Paper Trail's question, which
// replaced the same HTML comments for the same reasons.

import { editorInfoField, editorLivePreviewField } from 'obsidian';
import { RangeSetBuilder, StateEffect, StateField, type EditorState } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { ghostsFor, noteComments, type TemplatePrompts } from '../core/prompts';

/** What drawing needs from the plugin, and nothing else. */
export interface GhostSource {
	/** Whether a note is one the plugin looks after. */
	inScope(path: string): boolean;
	/** What the templates ask, as last read. */
	prompts(): readonly TemplatePrompts[];
	/** Whether prompts are written into notes, so live preview draws the notes' own. */
	writtenIntoNotes(): boolean;
}

/** Draw again without the text having changed, because a template did. */
const redraw = StateEffect.define<null>();

/** Every editor the extension is in, so a template edit reaches them all. */
const views = new Set<EditorView>();

/** Draw every open note again, after the templates were read again. */
export function redrawGhosts(): void {
	for (const view of views) view.dispatch({ effects: redraw.of(null) });
}

class Prompt extends WidgetType {
	constructor(private readonly text: string) {
		super();
	}

	eq(other: Prompt): boolean {
		return other.text === this.text;
	}

	// The global helper rather than the document the editor is in: a node made
	// in the main window is adopted by a popout one when the editor inserts it.
	toDOM(): HTMLElement {
		return createSpan({
			cls: 'loose-ends-prompt',
			text: this.text,
			// Decoration, not content: a screen reader reading the note should read
			// the note.
			attr: { 'aria-hidden': 'true' },
		});
	}

	// Clicks go to the editor, so clicking the prompt puts the cursor on its
	// line rather than landing on a widget that does nothing.
	ignoreEvent(): boolean {
		return false;
	}
}

/** The editor extension, registered once for every markdown editor. */
export function ghosts(source: GhostSource) {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;

			constructor(private readonly view: EditorView) {
				views.add(view);
				this.decorations = draw(view, source);
			}

			update(update: ViewUpdate): void {
				const asked = update.transactions.some((tr) => tr.effects.some((effect) => effect.is(redraw)));
				if (update.docChanged || update.viewportChanged || asked) this.decorations = draw(update.view, source);
			}

			destroy(): void {
				views.delete(this.view);
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	);
}

function draw(view: EditorView, source: GhostSource): DecorationSet {
	const builder = new RangeSetBuilder<Decoration>();
	const file = view.state.field(editorInfoField, false)?.file;
	if (!file || !source.inScope(file.path)) return builder.finish();

	for (const { line, text } of ghostsFor(view.state.doc.toString(), source.prompts())) {
		const at = view.state.doc.line(line + 1).from;
		builder.add(at, at, Decoration.widget({ widget: new Prompt(text), side: 1 }));
	}
	return builder.finish();
}

/** A prompt written into the note, drawn in its place in live preview. */
class WrittenPrompt extends WidgetType {
	constructor(private readonly text: string) {
		super();
	}

	eq(other: WrittenPrompt): boolean {
		return other.text === this.text;
	}

	toDOM(): HTMLElement {
		return createDiv({ cls: 'loose-ends-prompt loose-ends-prompt-written', text: this.text, attr: { 'aria-hidden': 'true' } });
	}

	ignoreEvent(): boolean {
		return false;
	}
}

/**
 * Live preview's view of the prompts a note has as comments. While a section
 * is empty its comment is drawn as the prompt; once something is written
 * there the comment is hidden, with the blank line under it, so the heading
 * sits over what you wrote as it would without one. Source mode shows the
 * comments as they are. Which comments, and whether a section is written, is
 * `noteComments` in core.
 *
 * A state field rather than a view plugin, because hiding a comment hides
 * whole lines, which only a state field may do.
 */
export function writtenPrompts(source: GhostSource) {
	const field = StateField.define<DecorationSet>({
		create: (state) => drawWritten(state, source),
		update: (value, tr) => {
			const asked = tr.effects.some((effect) => effect.is(redraw));
			const switched = tr.startState.field(editorLivePreviewField, false) !== tr.state.field(editorLivePreviewField, false);
			return tr.docChanged || asked || switched ? drawWritten(tr.state, source) : value;
		},
		provide: (self) => [EditorView.decorations.from(self), EditorView.atomicRanges.of((view) => view.state.field(self))],
	});
	return field;
}

function drawWritten(state: EditorState, source: GhostSource): DecorationSet {
	const file = state.field(editorInfoField, false)?.file;
	const live = state.field(editorLivePreviewField, false) === true;
	if (!file || !live || !source.writtenIntoNotes() || !source.inScope(file.path)) return Decoration.none;

	const builder = new RangeSetBuilder<Decoration>();
	for (const comment of noteComments(state.doc.toString(), source.prompts())) {
		const from = state.doc.line(comment.start + 1).from;
		if (!comment.written) {
			const to = state.doc.line(comment.end + 1).to;
			builder.add(from, to, Decoration.replace({ widget: new WrittenPrompt(comment.text), block: true }));
			continue;
		}
		const last = comment.blankAfter ? comment.end + 1 : comment.end;
		builder.add(from, state.doc.line(last + 1).to, Decoration.replace({ block: true }));
	}
	return builder.finish();
}
