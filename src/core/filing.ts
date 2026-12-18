// What "filed" means, which is the whole product.
//
// A note is filed when every axis you require has an answer on it. That is not
// stored: it is read off the note's own tags each time it is asked. The axis
// this replaces stored `inbox` and `filed` alongside the answers themselves,
// which is a second copy of a fact that was already there, and a second copy is
// a thing that can come to disagree with the first.
//
// What is stored is the mirror: one tag saying a note is unfiled, written only
// so a tag tree can show a folder of them. It is derived, never authoritative.
// When the mirror and the note disagree the note wins and the mirror is
// rewritten, never the other way round.

import { canRewriteTags, readTags, withTag, withValue, withoutTag } from './tags';
import type { Axis } from './vocabulary';
import { valueOf } from './vocabulary';

/** The axes a note still owes an answer on, in the order they were configured. */
export function missingAxes(axes: readonly Axis[], tags: readonly string[]): Axis[] {
	return axes.filter((axis) => valueOf(axis, tags) === null);
}

/**
 * Whether every required axis has been answered.
 *
 * No axes configured means every note is filed, which is the honest reading:
 * nothing has been asked for, so nothing is owed. It also means no note gets
 * the mirror until somebody says what they want filed by, and removing the
 * last axis takes it off every note.
 */
export function isFiled(axes: readonly Axis[], tags: readonly string[]): boolean {
	return missingAxes(axes, tags).length === 0;
}

/**
 * The note's tags with the mirror brought in line with what they say.
 *
 * An empty `unfiledTag` writes no mirror and takes none off. A vault that never
 * turned it on has to be left exactly as found, including keeping no `tags` key
 * at all.
 */
export function withMirror(axes: readonly Axis[], tags: readonly string[], unfiledTag: string): string[] {
	if (unfiledTag === '') return [...tags];
	return isFiled(axes, tags) ? withoutTag(tags, unfiledTag) : withTag(tags, unfiledTag);
}

/**
 * Whether the mirror already says what the note says.
 *
 * The guard on every write. A listener that rewrote a note on each metadata
 * change would trigger itself, so nothing is written unless this is false.
 */
export function mirrorIsCurrent(axes: readonly Axis[], tags: readonly string[], unfiledTag: string): boolean {
	if (unfiledTag === '') return true;
	return tags.includes(unfiledTag) === !isFiled(axes, tags);
}

/**
 * What to write in a note's `tags` to bring the mirror in line, or null to
 * leave the note as it is.
 *
 * Takes the property as it stands, in whatever shape it was written, because
 * the list returned replaces it: null when the mirror is already current, and
 * null when the property holds something `readTags` can't take in, which
 * writing the list back would lose.
 *
 * `formerTag` is the unfiled tag the settings used before this one. Loose
 * Ends wrote it, so it comes off in the same write; left on, every note that
 * had it would carry both. Nothing is taken off while the mirror is off.
 */
export function mirrorUpdate(axes: readonly Axis[], value: unknown, unfiledTag: string, formerTag = ''): string[] | null {
	const tags = readTags(value);
	const replacing = unfiledTag !== '' && formerTag !== '' && formerTag !== unfiledTag && tags.includes(formerTag);
	if ((!replacing && mirrorIsCurrent(axes, tags, unfiledTag)) || !canRewriteTags(value)) return null;
	return withMirror(axes, replacing ? withoutTag(tags, formerTag) : tags, unfiledTag);
}

/**
 * What to write in a note's `tags` to answer one axis, with the mirror already
 * in line, or null when the property holds something writing it would lose.
 *
 * One write for both, because the metadata cache only catches up a moment
 * after a write. Brought in line afterwards, off the cache, the mirror was
 * left to the listener's second write, and whoever asked whether the note
 * was filed now read the tags from before the answer.
 */
export function answerUpdate(
	axes: readonly Axis[],
	value: unknown,
	namespace: string,
	picked: string,
	unfiledTag: string,
): string[] | null {
	if (!canRewriteTags(value)) return null;
	return withMirror(axes, withValue(readTags(value), namespace, picked), unfiledTag);
}

/**
 * Whether a write filed the note: it owed an answer before and owes none after.
 *
 * What Recently filed logs. Changing an answer on a note that was already
 * filed is not filing it, and with no axes nothing is ever owed.
 */
export function filedBy(axes: readonly Axis[], before: readonly string[], after: readonly string[]): boolean {
	return !isFiled(axes, before) && isFiled(axes, after);
}

/**
 * What File note says when it stops: "Filed." once nothing is missing, or
 * null while an answer still is, because a question was dismissed.
 *
 * Said for the answers, whether or not an unfiled tag came off. It used to
 * wait for the tag, so a vault without one was never told a note was filed.
 */
export function filedNotice(axes: readonly Axis[], tags: readonly string[], unfinished = false): string | null {
	if (!isFiled(axes, tags)) return null;
	// The next step, so finishing it isn't a surprise.
	return unfinished ? 'Filed. It stays in your inbox until you finish it.' : 'Filed.';
}

/**
 * Whether File note or Finish note closes the note it was run on. Only with the preference
 * on, and only when nothing is left to do with the note: every answer is in,
 * and it isn't waiting in the inbox, where it would be closed half-written.
 */
export function closesWhenFiled(
	on: boolean,
	axes: readonly Axis[],
	tags: readonly string[],
	unfinished = false,
): boolean {
	return on && !unfinished && isFiled(axes, tags);
}

/**
 * The unfiled tag still to come off every note, once the settings close with
 * `before` changed to `now`.
 *
 * An empty `before` was no tag, so an older one still waiting stays: turned
 * off and later on under a new name, the tag from before it was off is the one
 * to replace. Changed back to the one waiting, nothing is replaced.
 */
export function retiredTag(waiting: string, before: string, now: string, inboxTag = ''): string {
	// An unfiled tag that was the inbox tag wrote nothing while it was, so it replaces nothing
	// waiting either; and a tag that is the inbox tag now says a note is unfinished, which only its
	// author changes, so it never waits to come off.
	const replacing = before !== '' && before !== now && before !== inboxTag;
	const next = replacing ? before : waiting;
	return next === now || next === inboxTag ? '' : next;
}
