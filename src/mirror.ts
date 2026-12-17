// Keeping the one stored tag in line with what a note's own tags already say.
//
// Every write goes through `mirrorIsCurrent` first. Without that guard the
// metadata listener would see its own write, decide again, and write again.

import { TFile, type App } from 'obsidian';
import { mirrorUpdate, withMirror } from './core/filing';
import { finishUpdate, inboxRenameUpdate, isUnfinished, startUpdate } from './core/finishing';
import { inScope } from './core/scope';
import { activeAxes, inboxTagOf, mirrorActive, unfiledTagOf, type Settings } from './core/settings';
import { canRewriteTags, readTags } from './core/tags';
import { cachedTags, editFrontmatter } from './frontmatter';

/**
 * Bring one note's mirror in line with its tags, writing only if it differs.
 *
 * The check is made twice: once off the metadata cache to avoid opening a file
 * that is already right, and once inside `processFrontMatter` against what is
 * actually on disk, because the cache can be a moment behind. `mirrorUpdate`
 * makes both, and also leaves alone a `tags` property it can't write back
 * whole. `formerTag`, an unfiled tag the settings no longer use, comes off in
 * the same write.
 */
export async function syncMirror(app: App, file: TFile, settings: Settings, formerTag = ''): Promise<boolean> {
	if (!mirrorActive(settings) || !inScope(file.path, settings)) return false;
	const axes = activeAxes(settings);
	if (mirrorUpdate(axes, cachedTags(app, file), unfiledTagOf(settings), formerTag) === null) return false;

	let wrote = false;
	await editFrontmatter(app, file, (frontmatter) => {
		const next = mirrorUpdate(axes, frontmatter.tags, unfiledTagOf(settings), formerTag);
		if (next === null) return;
		if (next.length === 0) delete frontmatter.tags;
		else frontmatter.tags = next;
		wrote = true;
	});
	return wrote;
}

/**
 * Bring every note in scope in line. For after the vocabulary changes, or the
 * unfiled tag: `formerTag` is the one it replaced, taken off every note.
 */
export async function sweepMirror(app: App, settings: Settings, formerTag = ''): Promise<number> {
	let changed = 0;
	for (const file of app.vault.getMarkdownFiles()) {
		if (await syncMirror(app, file, settings, formerTag)) changed += 1;
	}
	return changed;
}

/**
 * A note Add note just made: the unfiled tag in line, and the inbox tag on, in
 * one write. Every note Add note makes starts unfinished, whatever its
 * template answered, because only you can say you're done with it.
 */
export async function startNote(app: App, file: TFile, settings: Settings): Promise<boolean> {
	if (!inScope(file.path, settings)) return true;
	const inboxTag = inboxTagOf(settings);
	// Without an inbox, exactly what 2.2.0 did: the mirror, only when it is out of line.
	if (inboxTag === '') {
		await syncMirror(app, file, settings);
		return true;
	}
	let wrote = false;
	try {
		await editFrontmatter(app, file, (frontmatter) => {
			if (!canRewriteTags(frontmatter.tags)) return;
			const mirrored = withMirror(activeAxes(settings), readTags(frontmatter.tags), unfiledTagOf(settings));
			frontmatter.tags = startUpdate(mirrored, inboxTag) ?? mirrored;
			wrote = true;
		});
	} catch (error) {
		// Properties Obsidian can't read: the note is made all the same, only not in the inbox.
		console.error('loose-ends:start-note', file.path, error);
	}
	return wrote;
}

/**
 * Take the inbox tag off a note, for Finish note: `finished` when it came off,
 * `absent` when it was gone already, say after a second click, and
 * `unreadable` when the tags property holds something writing it back would
 * lose. Read off the file, which the cache can be a moment behind.
 */
export async function finishTag(app: App, file: TFile, settings: Settings): Promise<'finished' | 'absent' | 'unreadable'> {
	const inboxTag = inboxTagOf(settings);
	let result: 'finished' | 'absent' | 'unreadable' = 'absent';
	await editFrontmatter(app, file, (frontmatter) => {
		if (!isUnfinished(readTags(frontmatter.tags), inboxTag)) return;
		const next = finishUpdate(frontmatter.tags, inboxTag);
		if (next === null) {
			result = 'unreadable';
			return;
		}
		if (next.length === 0) delete frontmatter.tags;
		else frontmatter.tags = next;
		result = 'finished';
	});
	return result;
}

/**
 * Move every note in scope from the inbox tag `from` to the one in the settings
 * now, after it was renamed. Returns how many notes changed.
 */
export async function renameInbox(app: App, settings: Settings, from: string): Promise<number> {
	const to = inboxTagOf(settings);
	let changed = 0;
	for (const file of app.vault.getMarkdownFiles()) {
		if (!inScope(file.path, settings) || inboxRenameUpdate(cachedTags(app, file), from, to) === null) continue;
		await editFrontmatter(app, file, (frontmatter) => {
			const next = inboxRenameUpdate(frontmatter.tags, from, to);
			if (next === null) return;
			frontmatter.tags = next;
			changed += 1;
		});
	}
	return changed;
}

/** The file the commands act on: the one in front of you, if it is in scope. */
export function activeNote(app: App, settings: Settings): TFile | null {
	const file = app.workspace.getActiveFile();
	if (!(file instanceof TFile) || file.extension !== 'md') return null;
	return inScope(file.path, settings) ? file : null;
}
