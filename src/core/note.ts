// Where a new note goes and what it may be called.

/**
 * What Obsidian will not accept in a file name, and what it accepts but a link
 * to the note can't hold: `#` and `^` start a heading or block, `[` and `]`
 * end the link early.
 */
const ILLEGAL = /[\\/:*?"<>|#^[\]]/;

export type TitleProblem = 'empty' | 'illegal' | 'exists';

/**
 * A folder setting as a vault path: trimmed, every run of slashes or
 * backslashes one slash, none at either end, and '' for the vault's root.
 *
 * Read the way Obsidian's `normalizePath` reads it, which is what finds the
 * folder in the vault. Cleaned any other way, `Notes//Daily` was a folder
 * Obsidian made notes in and a scope that held none of them.
 */
export function cleanFolder(folder: string): string {
	return folder
		.trim()
		.replace(/[\\/]+/g, '/')
		.replace(/^\/|\/$/g, '')
		.replace(/\u00A0|\u202F/g, ' ')
		.normalize('NFC');
}

/** The path a note with this title gets. */
export function notePath(folder: string, title: string): string {
	const clean = cleanFolder(folder);
	return clean === '' ? `${title.trim()}.md` : `${clean}/${title.trim()}.md`;
}

/**
 * What is wrong with a proposed title, or null when nothing is.
 *
 * Asked before the file is made rather than after, so the prompt can offer
 * nothing to create and say which of the three it is, instead of letting the
 * create fail and leaving the typed title to be retyped.
 */
export function titleProblem(title: string, folder: string, exists: (path: string) => boolean): TitleProblem | null {
	const name = title.trim();
	if (name === '') return 'empty';
	if (ILLEGAL.test(name)) return 'illegal';
	if (exists(notePath(folder, name))) return 'exists';
	return null;
}

/**
 * What is wrong with creating a note from a pick, or null when nothing is.
 *
 * Checked against `name`, the name the note will really get, which a
 * template that dates the name makes longer than what was `typed`. An empty
 * field is still refused as empty, or a dated template would make a note
 * named only after the day.
 */
export function pickProblem(
	typed: string,
	name: string,
	folder: string,
	exists: (path: string) => boolean,
): TitleProblem | null {
	return typed.trim() === '' ? 'empty' : titleProblem(name, folder, exists);
}

/** What to say about each problem, in the prompt, where a result would be. */
export function titleMessage(problem: TitleProblem): string {
	if (problem === 'empty') return 'A note needs a name.';
	if (problem === 'illegal') return 'A name can\'t contain \\ / : * ? " < > | # ^ [ or ].';
	return "There's already a note with that name here.";
}
