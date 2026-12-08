// The vault side of the inbox block: which notes there are, and when each one
// was filed.
//
// When is the one thing no tag says, so it is kept in local storage: this
// vault, this device, like the order values were picked in. Losing it costs
// the Recently filed section, never an answer.

import { TFile, type App, type EventRef, type Events } from 'obsidian';
import { readFilings, withFiling, withoutFiling, withRename, type Filing, type InboxNote } from './core/inbox';
import { inScope } from './core/scope';
import type { Settings } from './core/settings';
import { readTags } from './core/tags';
import { cachedTags } from './frontmatter';

const FILINGS_KEY = 'loose-ends-filings';

/** Fired when what the block shows changed without a note changing: a filing logged, or settings saved. */
const INBOX_CHANGED = 'loose-ends:inbox-changed';

export function announceInboxChange(app: App): void {
	const events: Events = app.workspace;
	events.trigger(INBOX_CHANGED);
}

export function onInboxChange(app: App, listener: () => void): EventRef {
	const events: Events = app.workspace;
	return events.on(INBOX_CHANGED, listener);
}

export function loadFilings(app: App): Filing[] {
	return readFilings(app.loadLocalStorage(FILINGS_KEY));
}

function saveFilings(app: App, log: Filing[]): void {
	app.saveLocalStorage(FILINGS_KEY, log);
	announceInboxChange(app);
}

function inboxNote(app: App, file: TFile): InboxNote {
	return { path: file.path, title: file.basename, tags: readTags(cachedTags(app, file)), created: file.stat.ctime };
}

/** Every note in the notes folder, as the inbox reads it. */
export function inboxNotes(app: App, settings: Settings): InboxNote[] {
	return app.vault
		.getMarkdownFiles()
		.filter((file) => inScope(file.path, settings))
		.map((file) => inboxNote(app, file));
}

/** Log that a note was filed just now, on this device. */
export function logFiling(app: App, path: string): void {
	saveFilings(app, withFiling(loadFilings(app), path, Date.now()));
}

/**
 * Keeps the filing log in step with notes that move or go.
 *
 * What goes into the log is written where a note is filed, by File note and
 * the Set commands (`logFiling`). Watching every change instead logged a note
 * filed on another device the moment a sync or a git pull brought it in, and
 * a note read again after Obsidian started as though it had just been filed.
 */
export class FilingLog {
	constructor(private readonly app: App) {}

	/** A note moved. Its filing follows it, and moving it is not filing it. */
	renamed(file: TFile, from: string): void {
		const log = loadFilings(this.app);
		if (log.some((entry) => entry.path === from)) saveFilings(this.app, withRename(log, from, file.path));
	}

	deleted(path: string): void {
		const log = loadFilings(this.app);
		if (log.some((entry) => entry.path === path)) saveFilings(this.app, withoutFiling(log, path));
	}
}
