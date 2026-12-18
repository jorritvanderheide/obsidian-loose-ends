import { describe, expect, it } from 'vitest';
import {
	answerUpdate,
	closesWhenFiled,
	filedBy,
	filedNotice,
	isFiled,
	mirrorIsCurrent,
	mirrorUpdate,
	missingAxes,
	retiredTag,
	withMirror,
} from '../src/core/filing';
import type { Axis } from '../src/core/vocabulary';

const domain: Axis = { namespace: 'domain', values: ['phd', 'vault', 'personal'] };
const source: Axis = { namespace: 'source', values: ['ai', 'meeting', 'own'] };
const axes = [domain, source];
const UNFILED = 'status/unfiled';

describe('missingAxes', () => {
	it('lists what a note still owes, in configured order', () => {
		expect(missingAxes(axes, []).map((a) => a.namespace)).toEqual(['domain', 'source']);
	});

	it('drops an axis once it is answered', () => {
		expect(missingAxes(axes, ['domain/phd']).map((a) => a.namespace)).toEqual(['source']);
	});

	it('does not count a nested tag as an answer', () => {
		expect(missingAxes(axes, ['domain/phd/wp1']).map((a) => a.namespace)).toEqual(['domain', 'source']);
	});
});

describe('isFiled', () => {
	it('is true when every axis is answered', () => {
		expect(isFiled(axes, ['domain/phd', 'source/ai'])).toBe(true);
	});

	it('is false while one is outstanding', () => {
		expect(isFiled(axes, ['domain/phd'])).toBe(false);
	});

	// Nothing has been asked for, so nothing is owed.
	it('is true for every note when no axes are configured', () => {
		expect(isFiled([], [])).toBe(true);
	});
});

describe('withMirror', () => {
	it('adds the mirror to an unfiled note', () => {
		expect(withMirror(axes, ['domain/phd'], UNFILED)).toEqual(['domain/phd', UNFILED]);
	});

	it('takes the mirror off once the note is filed', () => {
		expect(withMirror(axes, ['domain/phd', 'source/ai', UNFILED], UNFILED)).toEqual(['domain/phd', 'source/ai']);
	});

	// A vault that never turned the mirror on must be left exactly as found.
	it('writes and removes nothing when no mirror tag is set', () => {
		expect(withMirror(axes, ['domain/phd'], '')).toEqual(['domain/phd']);
		expect(withMirror(axes, [UNFILED], '')).toEqual([UNFILED]);
	});
});

describe('mirrorIsCurrent', () => {
	// The guard on every write. Without it the listener rewrites on its own
	// write and triggers itself for ever.
	it('is true when the mirror already agrees with the note', () => {
		expect(mirrorIsCurrent(axes, ['domain/phd', UNFILED], UNFILED)).toBe(true);
		expect(mirrorIsCurrent(axes, ['domain/phd', 'source/ai'], UNFILED)).toBe(true);
	});

	it('is false when the note has been answered but still carries the mirror', () => {
		expect(mirrorIsCurrent(axes, ['domain/phd', 'source/ai', UNFILED], UNFILED)).toBe(false);
	});

	it('is false when the note is unfiled and carries no mirror', () => {
		expect(mirrorIsCurrent(axes, ['domain/phd'], UNFILED)).toBe(false);
	});

	it('is always true when no mirror tag is set', () => {
		expect(mirrorIsCurrent(axes, ['domain/phd'], '')).toBe(true);
	});
});

describe('mirrorUpdate', () => {
	// What the note is left with must be a note that is already right, or every
	// metadata event after the write would write again.
	function settles(value: unknown): void {
		const written = mirrorUpdate(axes, value, UNFILED);
		expect(written).not.toBeNull();
		expect(mirrorUpdate(axes, written, UNFILED)).toBeNull();
	}

	it('writes nothing to a note that is already right', () => {
		expect(mirrorUpdate(axes, ['domain/phd', UNFILED], UNFILED)).toBeNull();
		expect(mirrorUpdate(axes, ['domain/phd', 'source/ai'], UNFILED)).toBeNull();
		expect(mirrorUpdate(axes, 'domain/phd source/ai', UNFILED)).toBeNull();
	});

	// YAML reads `tags: [2024, project]` as a number and a string. The number
	// used to be dropped, and the note left with only `project` and the mirror.
	it('keeps a number in the list it writes', () => {
		expect(mirrorUpdate(axes, [2024, 'project'], UNFILED)).toEqual(['2024', 'project', UNFILED]);
		expect(mirrorUpdate(axes, 2024, UNFILED)).toEqual(['2024', UNFILED]);
		settles([2024, 'project']);
	});

	it('keeps every tag in a comma or space separated string', () => {
		expect(mirrorUpdate(axes, 'project 2024, domain/phd', UNFILED)).toEqual(['2024', 'domain/phd', 'project', UNFILED]);
		settles('project 2024, domain/phd');
	});

	it('takes the mirror off a filed note and keeps the rest', () => {
		expect(mirrorUpdate(axes, [2024, 'domain/phd', 'source/ai', UNFILED], UNFILED)).toEqual([
			'2024',
			'domain/phd',
			'source/ai',
		]);
		settles([2024, 'domain/phd', 'source/ai', UNFILED]);
	});

	// Writing the list back would drop the entry it can't read as a tag.
	it('leaves a note alone when an entry holds more than text', () => {
		expect(mirrorUpdate(axes, ['project', { status: 'done' }], UNFILED)).toBeNull();
		expect(mirrorUpdate(axes, [['a link']], UNFILED)).toBeNull();
		expect(mirrorUpdate(axes, { status: 'done' }, UNFILED)).toBeNull();
	});

	it('writes nothing when no mirror tag is set', () => {
		expect(mirrorUpdate(axes, [2024, 'project'], '')).toBeNull();
	});

	// Changing the unfiled tag in the settings left the old one on every note,
	// so an unfiled note carried both.
	describe('with a former unfiled tag', () => {
		const FORMER = 'unfiled';

		it('replaces it on an unfiled note', () => {
			expect(mirrorUpdate(axes, ['domain/phd', FORMER], UNFILED, FORMER)).toEqual(['domain/phd', UNFILED]);
		});

		it('takes it off a note that already has the new tag', () => {
			expect(mirrorUpdate(axes, ['domain/phd', FORMER, UNFILED], UNFILED, FORMER)).toEqual(['domain/phd', UNFILED]);
		});

		it('takes it off a filed note', () => {
			expect(mirrorUpdate(axes, ['domain/phd', 'source/ai', FORMER], UNFILED, FORMER)).toEqual(['domain/phd', 'source/ai']);
		});

		it('writes nothing to a note without it that is already right', () => {
			expect(mirrorUpdate(axes, ['domain/phd', UNFILED], UNFILED, FORMER)).toBeNull();
		});

		it('settles after one write', () => {
			const written = mirrorUpdate(axes, ['domain/phd', FORMER], UNFILED, FORMER);
			expect(mirrorUpdate(axes, written, UNFILED, FORMER)).toBeNull();
		});

		it('takes nothing off when the tag is unchanged', () => {
			expect(mirrorUpdate(axes, ['domain/phd', UNFILED], UNFILED, UNFILED)).toBeNull();
		});

		// An empty unfiled tag means Loose Ends never edits a note on its own.
		it('takes nothing off when the mirror is turned off', () => {
			expect(mirrorUpdate(axes, ['domain/phd', FORMER], '', FORMER)).toBeNull();
		});
	});
});

describe('answerUpdate', () => {
	// The answer and the mirror go out in one write, so a note that is right
	// after it needs no second write from the listener.
	it('takes the mirror off when the answer files the note', () => {
		expect(answerUpdate(axes, ['domain/phd', UNFILED], 'source', 'own', UNFILED)).toEqual(['domain/phd', 'source/own']);
		expect(mirrorUpdate(axes, ['domain/phd', 'source/own'], UNFILED)).toBeNull();
	});

	it('keeps the mirror while another axis is still owed', () => {
		expect(answerUpdate(axes, [UNFILED], 'domain', 'phd', UNFILED)).toEqual(['domain/phd', UNFILED]);
	});

	it('adds the mirror to an unfiled note that lacked it', () => {
		expect(answerUpdate(axes, [], 'domain', 'phd', UNFILED)).toEqual(['domain/phd', UNFILED]);
	});

	it('replaces an earlier answer and a stray under the same axis', () => {
		expect(answerUpdate(axes, ['domain/phd', 'source/ai', 'source/old'], 'source', 'own', UNFILED)).toEqual([
			'domain/phd',
			'source/own',
		]);
	});

	it('keeps every other tag, numbers included', () => {
		expect(answerUpdate(axes, [2024, 'project', 'domain/phd', UNFILED], 'source', 'own', UNFILED)).toEqual([
			'2024',
			'domain/phd',
			'project',
			'source/own',
		]);
	});

	it('writes nothing when an entry holds more than text', () => {
		expect(answerUpdate(axes, ['project', { status: 'done' }], 'source', 'own', UNFILED)).toBeNull();
	});

	it('writes no mirror when no mirror tag is set', () => {
		expect(answerUpdate(axes, [], 'domain', 'phd', '')).toEqual(['domain/phd']);
	});
});

describe('filedBy', () => {
	it('is true when the write answered the last axis owed', () => {
		expect(filedBy(axes, ['domain/phd', UNFILED], ['domain/phd', 'source/own'])).toBe(true);
	});

	it('is false while an axis is still owed after the write', () => {
		expect(filedBy(axes, [UNFILED], ['domain/phd', UNFILED])).toBe(false);
	});

	// Changing an answer on a filed note is not filing it.
	it('is false when the note was already filed', () => {
		expect(filedBy(axes, ['domain/phd', 'source/ai'], ['domain/phd', 'source/own'])).toBe(false);
	});

	it('is false with no axes, since nothing is owed', () => {
		expect(filedBy([], [], ['source/own'])).toBe(false);
	});
});

describe('filedNotice', () => {
	it('says the next step when the note waits in the inbox', () => {
		expect(filedNotice(axes, ['domain/phd', 'inbox', 'source/ai'], true)).toBe('Filed. It stays in your inbox until you finish it.');
	});

	// Said for the answer, not for the tag: a vault with no unfiled tag files
	// notes too, and was never told so.
	it('says Filed. once nothing is missing, with or without an unfiled tag', () => {
		expect(filedNotice(axes, ['domain/phd', 'source/ai'])).toBe('Filed.');
	});

	it('says nothing while an answer is missing', () => {
		expect(filedNotice(axes, ['domain/phd'])).toBeNull();
	});
});

describe('closesWhenFiled', () => {
	it('closes a note that is filed and out of the inbox', () => {
		expect(closesWhenFiled(true, axes, ['domain/phd', 'source/ai'])).toBe(true);
	});

	// Off is how File note behaved before the setting was there.
	it('never closes with the setting off', () => {
		expect(closesWhenFiled(false, axes, ['domain/phd', 'source/ai'])).toBe(false);
	});

	// A dismissed question leaves the note owing an answer, and you still looking at it.
	it("doesn't close while an answer is missing", () => {
		expect(closesWhenFiled(true, axes, ['domain/phd'])).toBe(false);
	});

	// Filed but unfinished is a note still being written.
	it("doesn't close a note that waits in the inbox", () => {
		expect(closesWhenFiled(true, axes, ['domain/phd', 'inbox', 'source/ai'], true)).toBe(false);
	});
});

describe('retiredTag', () => {
	// Unfiled went unfiled → inbox (the inbox tag) → x: `unfiled` is still the one to take off.
	it('keeps the tag waiting when the one replaced was the inbox tag, which wrote nothing', () => {
		expect(retiredTag('unfiled', 'inbox', 'x', 'inbox')).toBe('unfiled');
	});

	// On those notes it says they're unfinished now, and only their author changes that.
	it('never waits to take off the inbox tag', () => {
		expect(retiredTag('', 'inbox', 'unfiled', 'inbox')).toBe('');
		expect(retiredTag('inbox', '', 'unfiled', 'inbox')).toBe('');
	});

	it('is the tag the settings opened with, once it changed', () => {
		expect(retiredTag('', 'unfiled', 'inbox')).toBe('unfiled');
	});

	it('is nothing when the tag was changed back', () => {
		expect(retiredTag('', 'inbox', 'inbox')).toBe('');
	});

	// Turned off, then on under a new name: the tag from before it was off goes.
	it('keeps an older tag waiting while the tag is turned off and on', () => {
		const off = retiredTag('', 'inbox', '');
		expect(off).toBe('inbox');
		expect(retiredTag(off, '', 'todo')).toBe('inbox');
	});

	it('drops the waiting tag when it becomes the tag again', () => {
		expect(retiredTag('inbox', '', 'inbox')).toBe('');
	});

	it('replaces an older waiting tag with the newer one', () => {
		expect(retiredTag('unfiled', 'inbox', 'todo')).toBe('inbox');
	});
});
