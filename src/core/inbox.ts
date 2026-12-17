// What the inbox block lists, by the next step each note owes: the notes you
// haven't finished (the inbox), then the finished notes still owing an answer
// (unfiled), then the ones done lately. Finishing comes first: it is about the
// content, and you file a note once you know what it is.
//
// Filed is read off the tags here as everywhere else. The one thing kept is
// when a note was filed, because no tag says that, and it only ever decides
// whether a filed note is shown as recent. It never decides that one is filed.

import { isFiled, missingAxes } from './filing';
import { isUnfinished } from './finishing';
import { bareTag } from './tags';
import type { Axis } from './vocabulary';

/** A note as the inbox needs it, read off the vault by the caller. */
export interface InboxNote {
	path: string;
	title: string;
	tags: string[];
	/** When the file was made, in milliseconds. */
	created: number;
}

/** That a note was filed, and when, in milliseconds. */
export interface Filing {
	path: string;
	at: number;
}

/**
 * The icon for unfiled, wherever it shows: the Unfiled list, File note on a
 * row, in a note's menu and in the title bar pill. The archive with a cross,
 * beside the plain archive of Recently filed.
 */
export const UNFILED_ICON = 'archive-x';

/** What a block's lines ask for, or what is wrong with one of them. */
export type BlockOptions = { recent: boolean } | { problem: string };

/**
 * What an inbox block asks for, from the lines inside it.
 *
 * One option, `recently filed: hide`, which leaves that list out of this
 * block: on a note where only what is still waiting matters. `show` is the
 * same as no line at all.
 *
 * Every other line is ignored. Until this option came, a block's contents
 * meant nothing, so a block somebody wrote something in has to keep working.
 * Only this line with a value it doesn't know is a mistake worth saying, since
 * that is somebody trying to use it.
 */
export function blockOptions(source: string): BlockOptions {
	let recent = true;
	for (const raw of source.split(/\r?\n/)) {
		const line = raw.trim();
		const match = /^([^:]+):(.*)$/.exec(line);
		if (match?.[1]?.trim().toLowerCase() !== 'recently filed') continue;
		const value = (match[2] ?? '').trim().toLowerCase();
		if (value === 'hide') recent = false;
		else if (value === 'show') recent = true;
		else {
			return {
				problem: `This inbox block has a line Loose Ends doesn't understand: "${line}". Write "recently filed: hide" to leave that list out, or remove the line to show it.`,
			};
		}
	}
	return { recent };
}

/** How long a filed note stays under Recently filed. */
export const RECENT_FOR = 7 * 24 * 60 * 60 * 1000;

/** How many unfiled notes are shown before "and N more". */
export const INBOX_ROWS = 10;

/**
 * How many of `count` unfiled notes the inbox shows: all of them once it has
 * been expanded, and otherwise `INBOX_ROWS`.
 *
 * Never "and 1 more": that line is a row's height, so it would cost what
 * showing the note costs and say less.
 */
export function rowsShown(count: number, expanded: boolean): number {
	return expanded || count <= INBOX_ROWS + 1 ? count : INBOX_ROWS;
}

/**
 * What the inbox block calls the notes still owing an answer.
 *
 * The unfiled tag's own name, so the block and a tag tree call the same notes
 * the same thing: its last segment, capitalised, because a tag like
 * `status/unfiled` is an address and the block wants a word. "Unfiled" when
 * there is no tag, or nothing left of it.
 */
export function inboxLabel(unfiledTag: string): string {
	const word = bareTag(unfiledTag).split('/').pop()?.trim() ?? '';
	return word === '' ? 'Unfiled' : word.charAt(0).toUpperCase() + word.slice(1);
}

/** Newest first, then by name, so two notes made in the same second keep an order. */
function newestFirst(a: { note: InboxNote }, b: { note: InboxNote }): number {
	return b.note.created - a.note.created || a.note.title.localeCompare(b.note.title);
}

/**
 * The notes in the inbox, newest first, with the answers each still owes once
 * it's finished. Empty with no inbox tag.
 */
export function unfinishedNotes(
	notes: readonly InboxNote[],
	axes: readonly Axis[],
	inboxTag: string,
): { note: InboxNote; missing: Axis[] }[] {
	return notes
		.filter((note) => isUnfinished(note.tags, inboxTag))
		.map((note) => ({ note, missing: missingAxes(axes, note.tags) }))
		.sort(newestFirst);
}

/**
 * The notes still owing an answer, newest first, with what each one owes.
 * Without the ones in the inbox, which are listed there until they're
 * finished, so no note is listed twice.
 */
export function unfiledNotes(
	notes: readonly InboxNote[],
	axes: readonly Axis[],
	inboxTag = '',
): { note: InboxNote; missing: Axis[] }[] {
	return notes
		.filter((note) => !isUnfinished(note.tags, inboxTag))
		.map((note) => ({ note, missing: missingAxes(axes, note.tags) }))
		.filter((entry) => entry.missing.length > 0)
		.sort(newestFirst);
}

/**
 * The notes filed lately, most recent first.
 *
 * A note has to be filed now as well as logged: one that lost an answer again
 * is back in the inbox, and showing it here too would be two answers to one
 * question.
 */
export function recentlyFiled(
	notes: readonly InboxNote[],
	axes: readonly Axis[],
	log: readonly Filing[],
	now: number,
	inboxTag = '',
): { note: InboxNote; at: number }[] {
	const byPath = new Map(notes.map((note) => [note.path, note]));
	const out: { note: InboxNote; at: number }[] = [];
	for (const { path, at } of log) {
		const note = byPath.get(path);
		// Filed and finished now, not only logged: a note back in a list is
		// listed there instead.
		const done = note !== undefined && isFiled(axes, note.tags) && !isUnfinished(note.tags, inboxTag);
		if (note && now - at < RECENT_FOR && done) out.push({ note, at });
	}
	return out.sort((a, b) => b.at - a.at);
}

/**
 * What a note still needs, for its tooltip: finishing while it's in the inbox,
 * then any answer it still owes.
 */
export function nextLabel(missing: readonly Axis[], unfinished: boolean): string {
	if (!unfinished) return missing.length === 0 ? 'Nothing left to do' : owedLabel(missing);
	if (missing.length === 0) return 'Finish it once you are done with it';
	return `Finish it once you are done with it, then file it. ${owedLabel(missing)}`;
}

/** What Finish note says: finished, and what filing it still takes, if anything. */
export function finishedNotice(missing: readonly Axis[]): string {
	return missing.length === 0 ? 'Finished.' : `Finished. ${owedLabel(missing)}.`;
}

/** What an unfiled note still owes, for its tooltip. */
export function owedLabel(missing: readonly Axis[]): string {
	const names = missing.map((axis) => axis.namespace);
	const last = names.pop() ?? '';
	const list = names.length === 0 ? last : `${names.join(', ')} and ${last}`;
	return `Still missing ${list}`;
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const AGO = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/**
 * When a recently filed note was filed, for its tooltip.
 *
 * In English, like the rest of the block. Nothing under Recently filed is
 * older than `RECENT_FOR`, so days are the largest unit it needs.
 */
export function filedLabel(at: number, now: number): string {
	const ago = Math.max(0, now - at);
	if (ago < MINUTE) return 'Filed just now';
	if (ago < HOUR) return `Filed ${AGO.format(-Math.floor(ago / MINUTE), 'minute')}`;
	if (ago < DAY) return `Filed ${AGO.format(-Math.floor(ago / HOUR), 'hour')}`;
	return `Filed ${AGO.format(-Math.floor(ago / DAY), 'day')}`;
}

/**
 * The log as it was kept, with anything unreadable dropped. Losing it costs
 * the Recently filed section and nothing else.
 */
export function readFilings(value: unknown): Filing[] {
	if (!Array.isArray(value)) return [];
	return value.filter(
		(entry): entry is Filing =>
			typeof entry === 'object' &&
			entry !== null &&
			typeof (entry as Filing).path === 'string' &&
			typeof (entry as Filing).at === 'number',
	);
}

/** The log after a note was filed: that note once, and nothing past its time. */
export function withFiling(log: readonly Filing[], path: string, at: number): Filing[] {
	return [{ path, at }, ...log.filter((entry) => entry.path !== path && at - entry.at < RECENT_FOR)];
}

/** The log after a note was deleted, so a new note made at its path does not inherit its filing. */
export function withoutFiling(log: readonly Filing[], path: string): Filing[] {
	return log.filter((entry) => entry.path !== path);
}

/** The log after a note was renamed, so its filing follows it. */
export function withRename(log: readonly Filing[], from: string, to: string): Filing[] {
	return log.map((entry) => (entry.path === from ? { ...entry, path: to } : entry));
}
