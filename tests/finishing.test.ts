import { describe, expect, it } from 'vitest';
import {
	canPutBack,
	finishUpdate,
	inboxRenameUpdate,
	isUnfinished,
	opensForEditing,
	startUpdate,
} from '../src/core/finishing';

const INBOX = 'inbox';

describe('isUnfinished', () => {
	it('is the inbox tag on the note', () => {
		expect(isUnfinished(['inbox', 'source/own'], INBOX)).toBe(true);
		expect(isUnfinished(['source/own'], INBOX)).toBe(false);
	});

	// No inbox, so nothing is unfinished, whatever tags a note happens to carry.
	it('is never true without an inbox tag', () => {
		expect(isUnfinished(['inbox'], '')).toBe(false);
	});
});

describe('canPutBack', () => {
	it('is a note outside the inbox, when there is one', () => {
		expect(canPutBack(['source/own'], INBOX)).toBe(true);
		expect(canPutBack([], INBOX)).toBe(true);
	});

	it('is never a note already in it', () => {
		expect(canPutBack(['inbox', 'source/own'], INBOX)).toBe(false);
	});

	it('is never true without an inbox tag', () => {
		expect(canPutBack(['source/own'], '')).toBe(false);
	});
});

describe('startUpdate', () => {
	it('puts the inbox tag on, keeping the list sorted', () => {
		expect(startUpdate(['type/record', 'source/own'], INBOX)).toEqual(['inbox', 'source/own', 'type/record']);
	});

	it('puts it on a note with no tags at all', () => {
		expect(startUpdate(undefined, INBOX)).toEqual(['inbox']);
	});

	it('writes nothing when the tag is there, or there is no inbox', () => {
		expect(startUpdate(['inbox'], INBOX)).toBeNull();
		expect(startUpdate(['source/own'], '')).toBeNull();
	});

	// Writing the list back would lose the nested entry.
	it('leaves a tags property alone that holds something other than tags', () => {
		expect(startUpdate([['nested']], INBOX)).toBeNull();
	});
});

describe('finishUpdate', () => {
	it('takes the inbox tag off and keeps every other tag', () => {
		expect(finishUpdate(['inbox', 'source/own', 'type/record'], INBOX)).toEqual(['source/own', 'type/record']);
	});

	it('writes nothing when the note is not in the inbox', () => {
		expect(finishUpdate(['source/own'], INBOX)).toBeNull();
		expect(finishUpdate(['inbox'], '')).toBeNull();
	});

	it('leaves a tags property alone that holds something other than tags', () => {
		expect(finishUpdate(['inbox', { nested: true }], INBOX)).toBeNull();
	});
});

describe('inboxRenameUpdate', () => {
	it('moves a note from the old inbox tag to the new one', () => {
		expect(inboxRenameUpdate(['inbox', 'source/own'], 'inbox', 'status/inbox')).toEqual(['source/own', 'status/inbox']);
	});

	it('leaves a note without the old tag alone', () => {
		expect(inboxRenameUpdate(['source/own'], 'inbox', 'status/inbox')).toBeNull();
	});

	// Only you can say you're done with a note, so turning the inbox off takes nothing off.
	it('is no rename when the inbox is turned off or on', () => {
		expect(inboxRenameUpdate(['inbox'], 'inbox', '')).toBeNull();
		expect(inboxRenameUpdate(['inbox'], '', 'inbox')).toBeNull();
		expect(inboxRenameUpdate(['inbox'], 'inbox', 'inbox')).toBeNull();
	});
});

describe('opensForEditing', () => {
	it('opens a note that waits in the inbox for editing', () => {
		expect(opensForEditing(true, ['inbox', 'source/own'], 'inbox')).toBe(true);
	});

	// Off is how the plugin behaved before the setting was there.
	it('leaves the view alone with the setting off', () => {
		expect(opensForEditing(false, ['inbox'], 'inbox')).toBe(false);
	});

	it('leaves a finished note, and a vault with no inbox, alone', () => {
		expect(opensForEditing(true, ['source/own'], 'inbox')).toBe(false);
		expect(opensForEditing(true, ['inbox'], '')).toBe(false);
	});
});
