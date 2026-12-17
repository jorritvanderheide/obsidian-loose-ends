// Asking for a new note's name and its template, in one prompt.
//
// The field is the name and the list under it is the templates, so a note is
// one line of typing and Enter. The name is checked on every keystroke, and
// the line between the two says where the note will go or what is wrong with
// the name: the name the highlighted template gives it, which may add the
// date. A pick waits until the name can be used, rather than letting the
// create fail and handing back a prompt with the typed name gone.

import { SuggestModal, type App } from 'obsidian';
import { notePath, pickProblem, titleMessage, type TitleProblem } from '../core/note';
import { answerOnClose, renderChoice, type Choice } from './choose';

export interface NewNote<T> {
	title: string;
	value: T;
}

class NotePrompt<T> extends SuggestModal<Choice<T>> {
	private readonly statusEl: HTMLElement;
	/** Watches which template is highlighted, which the arrow keys and the mouse move without typing. */
	private readonly highlight: MutationObserver;

	constructor(
		app: App,
		private readonly folder: string,
		private readonly exists: (path: string) => boolean,
		private readonly choices: Choice<T>[],
		private readonly nameFor: (typed: string, value: T) => string,
		private readonly done: (note: NewNote<T> | null) => void,
	) {
		super(app);
		this.setPlaceholder('Name the new note');
		this.setInstructions([
			{ command: '↑↓', purpose: 'to pick a template' },
			{ command: '↵', purpose: 'to create' },
			{ command: 'esc', purpose: 'to cancel' },
		]);
		this.statusEl = createDiv({ cls: 'loose-ends-status' });
		this.resultContainerEl.before(this.statusEl);
		this.highlight = new MutationObserver(() => this.showStatus(this.inputEl.value));
		this.highlight.observe(this.resultContainerEl, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
	}

	/**
	 * The template highlighted in the list, which Enter would take: the first
	 * one until the list is drawn. Read off the list, whose rows are the
	 * choices in order, because Obsidian keeps the selection to itself.
	 */
	private highlighted(): Choice<T> | undefined {
		const rows = Array.from(this.resultContainerEl.querySelectorAll('.suggestion-item'));
		const index = rows.findIndex((row) => row.hasClass('is-selected'));
		return this.choices[Math.max(index, 0)];
	}

	getSuggestions(query: string): Choice<T>[] {
		this.showStatus(query);
		return this.choices;
	}

	/**
	 * Typing the name checks it and leaves the list alone.
	 *
	 * Obsidian's own handler lists the suggestions again on every keystroke,
	 * which moves the selection back to the first one, so a template picked
	 * before the name was typed was quietly dropped. The list does not depend
	 * on the name, so there is nothing to list again. `onInput` is not in the
	 * typings; if it goes away, the prompt still works and only the reset is back.
	 */
	onInput(): void {
		this.showStatus(this.inputEl.value);
	}

	private showStatus(query: string): void {
		const choice = this.highlighted();
		const name = choice === undefined ? query : this.nameFor(query, choice.value);
		const found = pickProblem(query, name, this.folder, this.exists);
		// Nothing typed yet is not yet a mistake, so it prompts without scolding.
		if (found === 'empty') this.statusEl.setText('Type a name for the note.');
		else if (found === null) this.statusEl.setText(notePath(this.folder, name));
		else this.statusEl.setText(titleMessage(found));
		this.statusEl.toggleClass('mod-problem', found !== null && found !== 'empty');
	}

	renderSuggestion(choice: Choice<T>, el: HTMLElement): void {
		renderChoice(choice, el);
	}

	/** A pick waits until the name the note will really get can be used (`pickProblem`). */
	selectSuggestion(choice: Choice<T>, evt: MouseEvent | KeyboardEvent): void {
		const typed = this.inputEl.value;
		const found = pickProblem(typed, this.nameFor(typed, choice.value), this.folder, this.exists);
		if (found !== null) {
			if (found !== 'empty') this.showProblem(found);
			return;
		}
		super.selectSuggestion(choice, evt);
	}

	private showProblem(problem: TitleProblem): void {
		this.statusEl.setText(titleMessage(problem));
		this.statusEl.toggleClass('mod-problem', true);
	}

	onChooseSuggestion(choice: Choice<T>): void {
		this.done({ title: this.inputEl.value.trim(), value: choice.value });
	}

	onClose(): void {
		this.highlight.disconnect();
		answerOnClose(this.done);
	}
}

/**
 * Ask for a usable note name and one of these, or null when dismissed.
 * `nameFor` is the name a note gets from what was typed and what was picked.
 */
export function promptForNote<T>(
	app: App,
	folder: string,
	exists: (path: string) => boolean,
	choices: Choice<T>[],
	nameFor: (typed: string, value: T) => string,
): Promise<NewNote<T> | null> {
	return new Promise((resolve) => {
		new NotePrompt(app, folder, exists, choices, nameFor, resolve).open();
	});
}
