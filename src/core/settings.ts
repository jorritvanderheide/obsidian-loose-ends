// Settings are addresses, not opinions.
//
// A folder, a tag namespace, the values an axis accepts. Names this plugin
// would otherwise hardcode, where hardcoding one means it only ever works in
// the vault it was written in.
//
// What is not here is the loop: capture without classifying, then classify, and
// a tag that will not go away until you have. That is the product. Making it
// configurable would turn it into a rules engine that asks you to invent a
// filing system before you can use one, which is what Dataview already is.
//
// A preference gets in only when it changes how a picker offers things, or
// what happens to a note's tab, never what is written or when a note counts as
// filed, and its default is how the plugin behaved without it.

import { cleanFolder } from './note';
import type { Axis } from './vocabulary';
import { bareTag } from './tags';
import { normaliseNamespace, normaliseValues } from './vocabulary';

/**
 * Stamped on every save, and bumped when a saved key is renamed or changes
 * meaning. Never for adding or removing one: an absent key falls back to its
 * default already, and a key nothing reads is dropped by the loader, which
 * builds a fresh object from the names it knows rather than editing the saved
 * one.
 */
export const SETTINGS_VERSION = 1;

export interface Settings {
	version: number;
	/** Where a new note is made. */
	notesFolder: string;
	/** Where the templates offered on create are read from. */
	templateFolder: string;
	/**
	 * Whether the template picked last is offered first. Off offers the starter
	 * template first, for a vault where one template is the usual answer.
	 */
	rememberTemplate: boolean;
	/**
	 * Whether Add note keeps a template's prompts in the note it makes, as the
	 * HTML comments they are. Off leaves them out and only draws them.
	 */
	promptsInNotes: boolean;
	/**
	 * Whether File note and Finish note close the note once nothing is left to
	 * do with it: every answer in, and not waiting in the inbox. Off leaves it
	 * open.
	 */
	closeWhenFiled: boolean;
	/**
	 * Whether a note in the inbox opens in editing, whatever the vault's default
	 * view is. Off leaves the view to Obsidian.
	 */
	editInbox: boolean;
	/** The axes a note must answer before it counts as filed. */
	axes: Axis[];
	/**
	 * The one tag written on a note that has not answered them all.
	 *
	 * Derived from the note every time, so it is safe to delete by hand and it
	 * will come back. Empty writes none, for a vault that would rather query
	 * than browse. It exists because a tag tree can only show a folder for a tag
	 * that is actually on the note.
	 */
	unfiledTag: string;
	/**
	 * The tag a note carries while it is unfinished: put on by Add note, taken
	 * off by Finish note, and nothing else. Stored rather than derived, because
	 * nothing in a note says you are done with it but you. Empty means no inbox,
	 * and so does a tag equal to the unfiled tag (`inboxActive`).
	 */
	inboxTag: string;
}

export const DEFAULT_SETTINGS: Settings = {
	version: SETTINGS_VERSION,
	notesFolder: '',
	templateFolder: 'Templates',
	rememberTemplate: true,
	promptsInNotes: false,
	closeWhenFiled: false,
	editInbox: false,
	axes: [],
	unfiledTag: '',
	inboxTag: '',
};

function asString(value: unknown, fallback: string): string {
	return typeof value === 'string' ? value.trim() : fallback;
}

/**
 * The axes on disk, with anything unusable dropped rather than repaired.
 *
 * An axis with no namespace or no values cannot be answered, so it would make
 * every note unfiled for ever with no way out of it. Dropping it is the failure
 * that can be seen; keeping it is the one that cannot.
 */
export function readAxes(value: unknown): Axis[] {
	if (!Array.isArray(value)) return [];
	const out: Axis[] = [];
	const seen = new Set<string>();
	for (const entry of value) {
		if (typeof entry !== 'object' || entry === null) continue;
		const raw = entry as Record<string, unknown>;
		const namespace = normaliseNamespace(asString(raw.namespace, ''));
		if (namespace === '' || seen.has(namespace)) continue;
		const values = Array.isArray(raw.values) ? normaliseValues(raw.values) : [];
		if (values.length === 0) continue;
		seen.add(namespace);
		out.push({ namespace, values });
	}
	return out;
}

/** Settings as saved, read back into the shape the plugin expects. */
export function loadSettings(data: unknown): Settings {
	const raw = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
	return {
		version: SETTINGS_VERSION,
		notesFolder: asString(raw.notesFolder, DEFAULT_SETTINGS.notesFolder),
		templateFolder: asString(raw.templateFolder, DEFAULT_SETTINGS.templateFolder),
		rememberTemplate:
			typeof raw.rememberTemplate === 'boolean' ? raw.rememberTemplate : DEFAULT_SETTINGS.rememberTemplate,
		promptsInNotes: typeof raw.promptsInNotes === 'boolean' ? raw.promptsInNotes : DEFAULT_SETTINGS.promptsInNotes,
		closeWhenFiled: typeof raw.closeWhenFiled === 'boolean' ? raw.closeWhenFiled : DEFAULT_SETTINGS.closeWhenFiled,
		editInbox: typeof raw.editInbox === 'boolean' ? raw.editInbox : DEFAULT_SETTINGS.editInbox,
		axes: readAxes(raw.axes),
		unfiledTag: bareTag(asString(raw.unfiledTag, DEFAULT_SETTINGS.unfiledTag)),
		inboxTag: bareTag(asString(raw.inboxTag, DEFAULT_SETTINGS.inboxTag)),
	};
}

/**
 * The axes in effect: the ones a reload would keep.
 *
 * The settings tab edits `axes` in place, so an axis being added sits in the
 * list with no namespace or values until it is typed out. Read as it stands, it
 * would make every note unfiled the moment "Add axis" was pressed.
 */
export function activeAxes(settings: Settings): Axis[] {
	return readAxes(settings.axes);
}

/**
 * Whether the unfiled tag is kept in line at all. Only an empty Unfiled tag
 * turns it off.
 *
 * No axes leaves it on: every note is filed then, so the tag comes off every
 * note that still has it. Turned off with the last axis, it was left on every
 * note that had it, and nothing took it off again.
 */
export function mirrorActive(settings: Pick<Settings, 'unfiledTag'> & Partial<Pick<Settings, 'inboxTag'>>): boolean {
	return unfiledTagOf(settings) !== '';
}

/**
 * The unfiled tag in effect: empty while there is none, and while it equals the inbox tag. One tag
 * can't be both, and while they are the same neither is written, so the mirror never takes the
 * inbox tag off a note that hasn't been finished, or puts it on one that has.
 */
export function unfiledTagOf(settings: Pick<Settings, 'unfiledTag'> & Partial<Pick<Settings, 'inboxTag'>>): string {
	return settings.unfiledTag !== '' && settings.unfiledTag === settings.inboxTag ? '' : settings.unfiledTag;
}

/**
 * Whether there is an inbox: an inbox tag, and one that isn't the unfiled tag.
 * The same tag can't say both "no answer yet" and "not done yet", because the
 * mirror would take it off the moment the last answer went in.
 */
export function inboxActive(settings: Pick<Settings, 'unfiledTag' | 'inboxTag'>): boolean {
	return settings.inboxTag !== '' && settings.inboxTag !== settings.unfiledTag;
}

/** The inbox tag in effect: empty while there is no inbox. */
export function inboxTagOf(settings: Pick<Settings, 'unfiledTag' | 'inboxTag'>): string {
	return inboxActive(settings) ? settings.inboxTag : '';
}

/**
 * Everything in the settings that decides which notes get the unfiled tag,
 * as one value to compare: the axes in effect, the tag, and the two folders
 * that make up the scope.
 *
 * When it differs from the one the last sweep ran with, every note in scope
 * wants checking again. Leaving `rememberTemplate` out means flipping it
 * doesn't check the whole vault for nothing.
 */
export function mirrorKey(settings: Settings): string {
	return JSON.stringify([
		activeAxes(settings),
		unfiledTagOf(settings),
		cleanFolder(settings.notesFolder),
		cleanFolder(settings.templateFolder),
	]);
}
