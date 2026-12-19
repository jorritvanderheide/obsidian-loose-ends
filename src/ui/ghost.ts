// What a template asks, drawn on the line you would answer it on.
//
// Wiring only. Which template a note came from, which lines, and whether at
// all, is `ghostsFor` in core. The widget is Paper Trail's question, which
// replaced the same HTML comments for the same reasons.

import { editorInfoField, editorLivePreviewField } from 'obsidian';
import { RangeSetBuilder, StateEffect, StateField, type EditorState } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { ghostsFor, noteComments, rightUnderHeading, type TemplatePrompts } from '../core/prompts';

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

/** A blank line's room above a prompt drawn right under its heading (`rightUnderHeading`). */
const ROOM = Decoration.line({ class: 'loose-ends-prompt-room' });

function draw(view: EditorView, source: GhostSource): DecorationSet {
	const builder = new RangeSetBuilder<Decoration>();
	const file = view.state.field(editorInfoField, false)?.file;
	if (!file || !source.inScope(file.path)) return builder.finish();

	const note = view.state.doc.toString();
	const lines = note.split('\n');
	for (const { line, text } of ghostsFor(note, source.prompts())) {
		const at = view.state.doc.line(line + 1).from;
		// The line first: a line decoration starts before a widget at the same place.
		if (rightUnderHeading(lines, line)) builder.add(at, at, ROOM);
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
 *   line you answer on, the one Add note leaves the cursor on. A click on it lands there,
 *   ready to type. Backspace on that empty line takes the comment along as one
 *   unit; the section is then empty without one, so the template's prompt is
 *   drawn there instead (`ghosts`), and undo brings the comment back.
 * - **A written section:** the comment is hidden, with the blank line above
 *   it, so the heading sits over what you wrote.
 * - **A comment the cursor or a selection touches is shown as text**, and so
 *   is one the cursor is right before (the end of the line above it) or, in a
 *   written section, right after (the start of the line below it). Delete or
 *   Backspace there then works on text you can see, and never glues your
 *   words onto a comment you can't, which would turn it into plain text and
 *   take the heading or the prompt with it.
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

/**
 * The line, counted from zero, to draw an empty section's prompt on under a
 * comment ending on line `end`, when the line under it is blank: the next one
 * too when it is blank as well, like `emptyLineUnder` in core.
 */
function answerLine(doc: EditorState['doc'], end: number): number {
	const blank = (n: number) => n < doc.lines && doc.line(n + 1).text.trim() === '';
	return blank(end + 1) && blank(end + 2) ? end + 2 : end + 1;
}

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
		// Right before it counts as touching it; in a written section, right after
		// it too. An empty section's answer line starts right after it, and the
		// cursor waits there, so there it doesn't.
		const answer = !comment.written && comment.blankAfter ? answerLine(doc, comment.end) : null;
		const hidden = answer === null ? to : doc.line(answer).to;
		const near = touched(Math.max(from - 1, 0), comment.written ? to + 1 : hidden);
		// An unclosed comment can run into the next one, and two hidden ranges
		// may not overlap: the second is left as text.
		if (near || from <= after) continue;

		if (comment.written) {
			decorations.add(from, to, Decoration.replace({ block: true }));
			atomic.add(from, to, unit);
			after = to;
		} else if (answer !== null) {
			// The answer line, chosen as without the setting: the second blank line
			// when there are two, which is where Add note leaves the cursor. The
			// blank line between it and the comment is hidden with the comment, so
			// the prompt sits where it would without one and nothing moves when
			// you start typing.
			const at = doc.line(answer + 1).from;
			decorations.add(from, hidden, Decoration.replace({ block: true }));
			decorations.add(at, at, Decoration.widget({ widget: new Prompt(comment.text), side: 1 }));
			atomic.add(from, at, unit);
			after = at;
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
