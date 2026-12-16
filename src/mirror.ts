// Keeping the one stored tag in line with what a note's own tags already say.
//
// Every write goes through `mirrorIsCurrent` first. Without that guard the
// metadata listener would see its own write, decide again, and write again.

import { TFile, type App } from 'obsidian';
import { mirrorUpdate } from './core/filing';
import { inScope } from './core/scope';
import { activeAxes, mirrorActive, type Settings } from './core/settings';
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
	if (mirrorUpdate(axes, cachedTags(app, file), settings.unfiledTag, formerTag) === null) return false;

	let wrote = false;
	await editFrontmatter(app, file, (frontmatter) => {
		const next = mirrorUpdate(axes, frontmatter.tags, settings.unfiledTag, formerTag);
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

/** The file the commands act on: the one in front of you, if it is in scope. */
export function activeNote(app: App, settings: Settings): TFile | null {
	const file = app.workspace.getActiveFile();
	if (!(file instanceof TFile) || file.extension !== 'md') return null;
	return inScope(file.path, settings) ? file : null;
}
