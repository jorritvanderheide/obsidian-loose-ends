// One picker, used for every axis value.
//
// A suggester rather than a dropdown because the list is the vocabulary and the
// vocabulary grows: at four values a dropdown is fine and at twenty it is a
// scroll, while typing two letters is the same gesture either way.

import { FuzzySuggestModal, type App, type FuzzyMatch } from 'obsidian';

export interface Choice<T> {
	value: T;
	label: string;
	description?: string;
}

/** A choice as a row in a picker: its label, and its description under it. */
export function renderChoice<T>(choice: Choice<T>, el: HTMLElement): void {
	el.createDiv({ text: choice.label });
	if (choice.description !== undefined) {
		el.createDiv({ text: choice.description, cls: 'loose-ends-choice-description' });
	}
}

/**
 * What a picker does when it closes: answer null, or the command that awaited
 * it never returns when it is dismissed with Escape.
 *
 * Deferred, because Obsidian closes the modal before it reports the pick:
 * answering null at once would settle the promise and throw the pick away.
 * Deferred, it comes after the pick, and a promise settles only once.
 */
export function answerOnClose<A>(done: (answer: A | null) => void): void {
	window.setTimeout(() => done(null), 0);
}

class Chooser<T> extends FuzzySuggestModal<Choice<T>> {
	constructor(
		app: App,
		private readonly choices: Choice<T>[],
		placeholder: string,
		private readonly done: (value: T | null) => void,
	) {
		super(app);
		this.setPlaceholder(placeholder);
	}

	getItems(): Choice<T>[] {
		return this.choices;
	}

	getItemText(item: Choice<T>): string {
		return item.description === undefined ? item.label : `${item.label} ${item.description}`;
	}

	renderSuggestion(match: FuzzyMatch<Choice<T>>, el: HTMLElement): void {
		renderChoice(match.item, el);
	}

	onChooseItem(item: Choice<T>): void {
		this.done(item.value);
	}

	onClose(): void {
		answerOnClose(this.done);
	}
}

/** Ask for one of these, or null when the picker is dismissed. */
export function choose<T>(app: App, choices: Choice<T>[], placeholder: string): Promise<T | null> {
	return new Promise((resolve) => {
		new Chooser(app, choices, placeholder, resolve).open();
	});
}
