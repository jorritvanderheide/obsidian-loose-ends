// What "unfinished" means, next to filed.
//
// Filed is read off the tags: every axis answered. Finished can't be: nothing
// in a note says you are done with it but you. So it is the one state Loose
// Ends stores, as the inbox tag, and only two things write it: Add note puts
// it on every note it makes, and Finish note takes it off. Nothing derives it,
// nothing sweeps it, and the mirror listener passes it through like any other
// tag.

import { canRewriteTags, readTags, withTag, withoutTag } from './tags';

/** Whether a note waits in the inbox: it carries the inbox tag. Never with no inbox tag set. */
export function isUnfinished(tags: readonly string[], inboxTag: string): boolean {
	return inboxTag !== '' && tags.includes(inboxTag);
}

/**
 * What Finish note writes once every answer is in: the tags without the inbox
 * tag. Null when there is no inbox tag on the note to take off, or when the
 * property holds something writing it back would lose.
 */
export function finishUpdate(value: unknown, inboxTag: string): string[] | null {
	const tags = readTags(value);
	if (!isUnfinished(tags, inboxTag) || !canRewriteTags(value)) return null;
	return withoutTag(tags, inboxTag);
}

/**
 * A note's tags with the inbox tag put on, for Add note. Null when it is
 * already there, or when the property holds something writing it back would
 * lose.
 */
export function startUpdate(value: unknown, inboxTag: string): string[] | null {
	const tags = readTags(value);
	if (inboxTag === '' || tags.includes(inboxTag) || !canRewriteTags(value)) return null;
	return withTag(tags, inboxTag);
}

/**
 * A note's tags after the inbox tag was renamed from `from` to `to`, or null
 * when the note doesn't carry `from` or can't be written back whole. The note
 * keeps its place in the inbox under the new name. Turning the inbox off is
 * not a rename: the old tag stays on the notes that have it, since only you
 * can say whether you're done with them.
 */
export function inboxRenameUpdate(value: unknown, from: string, to: string): string[] | null {
	const tags = readTags(value);
	if (from === '' || to === '' || from === to || !tags.includes(from) || !canRewriteTags(value)) return null;
	return withTag(withoutTag(tags, from), to);
}
