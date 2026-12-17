// Classifying a note, which is the second half of the loop.
//
// It asks only what is still missing, in the order the axes were configured, so
// filing a half-answered note is not filing it again from the start.

import { Notice, type TFile } from 'obsidian';
import type { Context } from '../context';
import { answerUpdate, filedBy, filedNotice, isFiled, missingAxes } from '../core/filing';
import { isUnfinished } from '../core/finishing';
import { activeAxes, inboxTagOf } from '../core/settings';
import { byRecent, readRecent, rememberPick } from '../core/recent';
import { canRewriteTags, readTags } from '../core/tags';
import { cachedTags, editFrontmatter } from '../frontmatter';
import { questionFor, type Axis } from '../core/vocabulary';
import { logFiling } from '../inbox';
import { activeNote, finishTag } from '../mirror';
import { choose } from '../ui/choose';

/**
 * Where the order an axis's values were last picked in is kept: this vault,
 * this device, one list per axis. A habit rather than a setting, like the
 * template order.
 */
function recentKey(axis: Axis): string {
	return `loose-ends-recent-axis-${axis.namespace}`;
}

/** Said instead of writing, when an answer would cost an entry in the tags property. */
const UNREADABLE_TAGS =
	"Loose Ends didn't change this note's tags, because its tags property holds something that isn't a tag, like a nested list. Make every entry in it a plain tag, then try again.";

/**
 * Ask for one axis, and write it with the unfiled tag brought in line. Returns
 * the tags written, or null when the question was dismissed, or when the tags
 * property holds something writing it would lose.
 *
 * The question names the note when it is not the one open, because filing from
 * the inbox block asks about a note you cannot see, and a mis-click would
 * otherwise file the wrong one without a sign.
 */
async function answer(context: Context, file: TFile, axis: Axis): Promise<string[] | null> {
	const cached = cachedTags(context.app, file);
	if (!canRewriteTags(cached)) {
		new Notice(UNREADABLE_TAGS);
		return null;
	}
	const question = questionFor(axis, readTags(cached));
	const recent = readRecent(context.app.loadLocalStorage(recentKey(axis)));
	const picked = await choose(
		context.app,
		byRecent(axis.values, (value) => value, recent).map((value) => ({ value, label: value })),
		context.app.workspace.getActiveFile() === file ? question : `${file.basename} · ${question}`,
	);
	if (picked === null) return null;
	context.app.saveLocalStorage(recentKey(axis), rememberPick(recent, picked, axis.values));
	// Read off the file, which the cache can be a moment behind.
	const { settings } = context;
	let written: string[] | null = null;
	let filed = false;
	await editFrontmatter(context.app, file, (frontmatter) => {
		const axes = activeAxes(settings);
		const next = answerUpdate(axes, frontmatter.tags, axis.namespace, picked, settings.unfiledTag);
		if (next === null) return;
		filed = filedBy(axes, readTags(frontmatter.tags), next);
		frontmatter.tags = next;
		written = next;
	});
	if (written === null) new Notice(UNREADABLE_TAGS);
	// Logged here, where you file it, for Recently filed on this device.
	if (filed) logFiling(context.app, file.path);
	return written;
}

/**
 * Why there is no note to act on. `activeNote` is null both when no note is
 * open and when the open one is outside the notes folder, and each wants its
 * own advice.
 */
function noNoteNotice(context: Context): void {
	const open = context.app.workspace.getActiveFile();
	new Notice(
		open?.extension === 'md'
			? 'This note is outside your notes folder, and Loose Ends only files notes inside it. Move it in, or change Settings → Loose Ends → Notes folder.'
			: "There's no note open to file. Open a note in your notes folder, then try again.",
	);
}

/** File a note: the one given, or the one open. */
export async function fileNote(context: Context, target?: TFile): Promise<void> {
	const axes = activeAxes(context.settings);
	if (axes.length === 0) {
		new Notice('Loose Ends has no axes yet. Add one in its settings to say what every note needs.');
		return;
	}
	const file = target ?? activeNote(context.app, context.settings);
	if (file === null) {
		noNoteNotice(context);
		return;
	}

	if (missingAxes(axes, readTags(cachedTags(context.app, file))).length === 0) {
		new Notice('This note is already filed.');
		return;
	}
	const tags = await askMissing(context, file);
	const notice = filedNotice(axes, tags, isUnfinished(tags, inboxTagOf(context.settings)));
	if (notice !== null) new Notice(notice);
}

/**
 * Ask for every answer the note still owes, in order, and return its tags as
 * written. A dismissed question stops there and keeps what was already
 * answered: half an answer is still progress, and re-asking it would be the
 * annoying half. Each answer is read off what was written, because the cache
 * only catches up a moment later, and read from it the note would still look
 * unfiled.
 */
export async function askMissing(context: Context, file: TFile): Promise<string[]> {
	let tags = readTags(cachedTags(context.app, file));
	for (const axis of missingAxes(activeAxes(context.settings), tags)) {
		const written = await answer(context, file, axis);
		if (written === null) break;
		tags = written;
	}
	return tags;
}

/**
 * Finish a note, the one given or the one open: ask for any answer it still
 * owes, then take it out of the inbox. One step for "I'm done with this note".
 * A dismissed question leaves it in the inbox, with what was answered kept.
 */
export async function finishNote(context: Context, target?: TFile): Promise<void> {
	const { settings } = context;
	const inboxTag = inboxTagOf(settings);
	if (inboxTag === '') {
		new Notice(
			settings.inboxTag === ''
				? 'Loose Ends has no inbox yet. Set Settings → Loose Ends → Inbox tag to keep unfinished notes in it.'
				: "Loose Ends' inbox tag is the same as its unfiled tag, so there's no inbox. Give one of them another name in the settings.",
		);
		return;
	}
	const file = target ?? activeNote(context.app, settings);
	if (file === null) {
		noNoteNotice(context);
		return;
	}
	if (!isUnfinished(readTags(cachedTags(context.app, file)), inboxTag)) {
		new Notice("This note isn't in the inbox.");
		return;
	}

	const axes = activeAxes(settings);
	const tags = await askMissing(context, file);
	if (!isFiled(axes, tags)) return;
	if (await finishTag(context.app, file, settings)) {
		logFiling(context.app, file.path);
		new Notice('Finished.');
	} else {
		new Notice(UNREADABLE_TAGS);
	}
}

/** Change one axis on a note, the one given or the one open, whether or not it was already answered. */
export async function setAxis(context: Context, axis: Axis, target?: TFile): Promise<void> {
	const file = target ?? activeNote(context.app, context.settings);
	if (file === null) {
		noNoteNotice(context);
		return;
	}
	await answer(context, file, axis);
}
