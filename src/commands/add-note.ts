// Making a note without classifying it, which is the first half of the loop.
//
// Nothing is asked here but a name and a shape. A template may carry the tags
// it is certain of, and whatever is still unanswered is what the mirror reports.

import { MarkdownView, Notice, TFile } from 'obsidian';
import type { Context } from '../context';
import { cleanFolder, notePath } from '../core/note';
import { withoutPrompts } from '../core/prompts';
import { byRecent, readRecent, rememberPick } from '../core/recent';
import {
	datesName,
	isoDate,
	makeNote,
	placeCursor,
	STARTER_TEMPLATE,
	starterPath,
	templateChoices,
	templateName,
	templateOrder,
} from '../core/template';
import { startNote } from '../mirror';
import { templateFiles } from '../templates';
import type { Choice } from '../ui/choose';
import { promptForNote } from '../ui/prompt';

/**
 * What the template question can answer.
 *
 * A shape rather than `TFile | null`, because the picker already says "nothing
 * chosen" with null and "no template" has to be distinguishable from "changed
 * my mind". The two meant the same thing for one revision of this file, and an
 * escaped picker silently made an empty note.
 */
type TemplatePick = { kind: 'none' } | { kind: 'template'; file: TFile };

/**
 * Where the order templates were last picked in is kept: this vault, this
 * device. It is a habit rather than a setting, so it stays out of the settings.
 */
const RECENT_KEY = 'loose-ends-recent-templates';

/** A choice as the history knows it. No path is empty, so no template cannot collide with one. */
function choiceKey(choice: TemplatePick): string {
	return choice.kind === 'none' ? '' : choice.file.path;
}

/** What went wrong, as the end of a notice. */
function reason(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

async function ensureFolder(context: Context, folder: string): Promise<void> {
	if (folder === '') return;
	if (context.app.vault.getAbstractFileByPath(folder) === null) {
		await context.app.vault.createFolder(folder);
	}
}

/**
 * Write the template Loose Ends ships with into the template folder.
 *
 * Only on a fresh install, and never over a file already there. Deleting it
 * afterwards is an answer, so it is not written again.
 */
export async function writeStarterTemplate(context: Context): Promise<void> {
	const folder = cleanFolder(context.settings.templateFolder);
	if (folder === '') return;
	const path = starterPath(folder);
	if (context.app.vault.getAbstractFileByPath(path) !== null) return;
	await ensureFolder(context, folder);
	await context.app.vault.create(path, STARTER_TEMPLATE.text);
}

export async function addNote(context: Context): Promise<void> {
	const folder = cleanFolder(context.settings.notesFolder);
	const exists = (path: string) => context.app.vault.getAbstractFileByPath(path) !== null;

	const recent = readRecent(context.app.loadLocalStorage(RECENT_KEY));
	const order = templateOrder(context.settings, recent);
	// Read up front, prompts already taken out (see `core/prompts.ts`), because
	// a template that dates the name decides what the note will be called, and
	// the prompt checks that name before anything is made.
	const files = templateFiles(context.app, context.settings.templateFolder);
	let texts: Map<string, string>;
	try {
		texts = new Map(
			await Promise.all(
				files.map(async (file) => {
					const text = await context.app.vault.cachedRead(file);
					return [file.path, context.settings.promptsInNotes ? text : withoutPrompts(text)] as const;
				}),
			),
		);
	} catch (error) {
		new Notice(`Loose Ends couldn't read the templates: ${reason(error)}`);
		return;
	}
	const textOf = (choice: TemplatePick) => (choice.kind === 'template' ? (texts.get(choice.file.path) ?? '') : '');
	const today = isoDate(new Date());
	const made = (typed: string, choice: TemplatePick) =>
		choice.kind === 'template' ? makeNote(textOf(choice), typed, today) : { name: typed.trim(), text: '' };

	const templates: Choice<TemplatePick>[] = files.map((file) => ({
		value: { kind: 'template', file },
		label: templateName(file.path),
		...(datesName(texts.get(file.path) ?? '') ? { description: 'Adds the date to the name' } : {}),
	}));
	const choices = byRecent(
		templateChoices(templates, { value: { kind: 'none' }, label: 'No template', description: 'An empty note' }),
		(choice) => choiceKey(choice.value),
		order,
	);

	// Dismissing the prompt cancels the note. Nothing has been written yet, so
	// there is nothing to be half-done.
	const picked = await promptForNote(context.app, folder, exists, choices, (typed, choice) => made(typed, choice).name);
	if (picked === null) return;
	context.app.saveLocalStorage(
		RECENT_KEY,
		rememberPick(recent, choiceKey(picked.value), choices.map((choice) => choiceKey(choice.value))),
	);

	try {
		const note = made(picked.title, picked.value);
		const { text, fromEnd } = placeCursor(note.text);
		await ensureFolder(context, folder);
		const file = await context.app.vault.create(notePath(folder, note.name), text);
		if (!(await startNote(context.app, file, context.settings))) {
			new Notice(
				"Loose Ends didn't put this note in your inbox, because it couldn't rewrite the note's tags: its properties can't be read, or its tags property holds something that isn't a tag, like a nested list. Fix that in the template.",
			);
		}
		const leaf = context.app.workspace.getLeaf(false);
		// For editing, whatever the vault's default view for new tabs is: a note
		// just made is one to write in, and in reading view the cursor below
		// would be placed where nobody sees it. Source mode or live preview is
		// left to the vault's own setting.
		await leaf.openFile(file, { state: { mode: 'source' } });
		if (fromEnd !== null && leaf.view instanceof MarkdownView) {
			const editor = leaf.view.editor;
			editor.setCursor(editor.offsetToPos(editor.getValue().length - fromEnd));
			editor.focus();
		}
	} catch (error) {
		new Notice(`Loose Ends couldn't make that note: ${reason(error)}`);
	}
}
