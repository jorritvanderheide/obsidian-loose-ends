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

/** What live preview draws for written prompts, and what the cursor and Backspace treat as one unit. */
interface Drawn {
	decorations: DecorationSet;
	atomic: DecorationSet;
}

/**
 * Live preview's view of the prompts a note has as comments. Which comments,
 * and whether a section is written, is `noteComments` in core.
 *
 * - **An empty section:** the comment is hidden and its words are drawn on the
 *   blank line under it, the line you answer on, where the prompt is drawn
 *   without the setting too. A click on it lands there, ready to type.
 * - **A written section:** the comment is hidden, with the blank line above
 *   it, so the heading sits over what you wrote. Backspace at the start of
 *   the line after it takes the hidden lines and that line break as one
 *   unit, so it never glues your text onto the comment. Undo brings them back.
 * - **A comment the cursor or a selection is in** is shown as text, so nothing
 *   is ever typed into something hidden.
 *
 * Source mode shows the comments as they are. A state field rather than a view
 * plugin, because hiding whole lines can only be done from one.
 */
export function writtenPrompts(source: GhostSource) {
	const field = StateField.define<Drawn>({
		create: (state) => drawWritten(state, source),
		update: (value, tr) => {
			const asked = tr.effects.some((effect) => effect.is(redraw));
			const switched = tr.startState.field(editorLivePreviewField, false) !== tr.state.field(editorLivePreviewField, false);
			return tr.docChanged || tr.selection || asked || switched ? drawWritten(tr.state, source) : value;
		},
		provide: (self) => [
			EditorView.decorations.from(self, (drawn) => drawn.decorations),
			EditorView.atomicRanges.of((view) => view.state.field(self).atomic),
		],
	});
	return field;
}

const NOTHING: Drawn = { decorations: Decoration.none, atomic: Decoration.none };

function drawWritten(state: EditorState, source: GhostSource): Drawn {
	const file = state.field(editorInfoField, false)?.file;
	const live = state.field(editorLivePreviewField, false) === true;
	if (!file || !live || !source.writtenIntoNotes() || !source.inScope(file.path)) return NOTHING;

	const doc = state.doc;
	const touched = (from: number, to: number) => state.selection.ranges.some((range) => range.from <= to && range.to >= from);
	const decorations = new RangeSetBuilder<Decoration>();
	const atomic = new RangeSetBuilder<Decoration>();
	const unit = Decoration.replace({});
	let after = -1;

	for (const comment of noteComments(doc.toString(), source.prompts())) {
		const from = doc.line((comment.written && comment.blankBefore ? comment.start - 1 : comment.start) + 1).from;
		const to = doc.line(comment.end + 1).to;
		// An unclosed comment can run into the next one, and two hidden ranges
		// may not overlap: the second is left as text.
		if (touched(from, to) || from <= after) continue;

		if (comment.written) {
			decorations.add(from, to, Decoration.replace({ block: true }));
			atomic.add(from, Math.min(to + 1, doc.length), unit);
			after = to;
		} else if (comment.blankAfter) {
			const answer = doc.line(comment.end + 2).from;
			decorations.add(from, to, Decoration.replace({ block: true }));
			decorations.add(answer, answer, Decoration.widget({ widget: new Prompt(comment.text), side: 1 }));
			atomic.add(from, to, unit);
			after = answer;
		} else {
			// No line under it to draw on, at the end of the note say: drawn in
			// the comment's place.
			decorations.add(from, to, Decoration.replace({ widget: new WrittenPrompt(comment.text), block: true }));
			atomic.add(from, to, unit);
			after = to;
		}
	}
	return { decorations: decorations.finish(), atomic: atomic.finish() };
}
