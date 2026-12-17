import { describe, expect, it } from 'vitest';
import {
	blockOptions,
	filedLabel,
	INBOX_ROWS,
	inboxLabel,
	owedLabel,
	readFilings,
	RECENT_FOR,
	recentlyFiled,
	rowsShown,
	unfiledNotes,
	finishedNotice,
	nextLabel,
	unfinishedNotes,
	withFiling,
	withoutFiling,
	withRename,
	type InboxNote,
} from '../src/core/inbox';
import type { Axis } from '../src/core/vocabulary';

const domain: Axis = { namespace: 'domain', values: ['phd', 'vault'] };
const source: Axis = { namespace: 'source', values: ['ai', 'own'] };
const axes = [domain, source];
const NOW = 1_000_000_000_000;

function note(title: string, tags: string[], created = 0): InboxNote {
	return { path: `Notes/${title}.md`, title, tags, created };
}

describe('unfiledNotes', () => {
	it('lists only notes still owing an answer, newest first', () => {
		const notes = [
			note('Old', [], 1),
			note('Filed', ['domain/phd', 'source/ai'], 3),
			note('New', ['domain/phd'], 2),
		];
		expect(unfiledNotes(notes, axes).map((entry) => entry.note.title)).toEqual(['New', 'Old']);
	});

	it('says what each one owes', () => {
		const [entry] = unfiledNotes([note('Half', ['source/own'])], axes);
		expect(entry?.missing.map((axis) => axis.namespace)).toEqual(['domain']);
	});

	it('does not count a nested tag as an answer', () => {
		expect(unfiledNotes([note('Nested', ['domain/phd/wp1', 'source/ai'])], axes)).toHaveLength(1);
	});

	it('is empty when no axes are configured', () => {
		expect(unfiledNotes([note('Any', [])], [])).toEqual([]);
	});
});

describe('the inbox and unfiled lists together', () => {
	const notes = [
		note('Started', ['domain/phd', 'inbox', 'source/own'], 3),
		note('Captured', ['inbox'], 2),
		note('Untagged', [], 1),
		note('Done', ['domain/phd', 'source/ai'], 4),
	];

	// Finishing comes first: a capture is in the inbox until it's finished, whatever it owes.
	it('lists every note in the inbox, newest first, with the answers it will owe', () => {
		const inbox = unfinishedNotes(notes, axes, 'inbox');
		expect(inbox.map((entry) => entry.note.title)).toEqual(['Started', 'Captured']);
		expect(inbox[1]?.missing.map((axis) => axis.namespace)).toEqual(['domain', 'source']);
	});

	// A note is listed once: in the inbox until it's finished, then as unfiled if it owes an answer.
	it('leaves the notes in the inbox out of the unfiled list', () => {
		expect(unfiledNotes(notes, axes, 'inbox').map((entry) => entry.note.title)).toEqual(['Untagged']);
	});

	it('has no inbox without an inbox tag, and the unfiled list as before', () => {
		expect(unfinishedNotes(notes, axes, '')).toEqual([]);
		expect(unfiledNotes(notes, axes).map((entry) => entry.note.title)).toEqual(['Captured', 'Untagged']);
	});

	it('says what a note needs next', () => {
		expect(nextLabel([], true)).toBe('Finish it once you are done with it');
		expect(nextLabel([source], true)).toBe('Finish it once you are done with it, then file it. Still missing source');
		expect(nextLabel([source], false)).toBe('Still missing source');
	});

	it('says what filing a finished note still takes', () => {
		expect(finishedNotice([])).toBe('Finished.');
		expect(finishedNotice([source])).toBe('Finished. Still missing source.');
	});
});

describe('recentlyFiled', () => {
	const filed = note('Filed', ['domain/phd', 'source/ai']);

	// Filed, but back in the inbox, so listed there instead.
	it('leaves out a note that is in the inbox', () => {
		const started = note('Started', ['domain/phd', 'inbox', 'source/ai']);
		const log = [{ path: started.path, at: NOW - 1000 }];
		expect(recentlyFiled([started], axes, log, NOW, 'inbox')).toEqual([]);
		expect(recentlyFiled([started], axes, log, NOW)).toHaveLength(1);
	});

	it('lists logged notes that are filed, most recent first', () => {
		const other = note('Other', ['domain/vault', 'source/own']);
		const log = [
			{ path: filed.path, at: NOW - 2000 },
			{ path: other.path, at: NOW - 1000 },
		];
		expect(recentlyFiled([filed, other], axes, log, NOW).map((entry) => entry.note.title)).toEqual(['Other', 'Filed']);
	});

	// Back in the inbox, so not here as well.
	it('leaves out a note that lost an answer again', () => {
		const lost = note('Lost', ['domain/phd']);
		expect(recentlyFiled([lost], axes, [{ path: lost.path, at: NOW }], NOW)).toEqual([]);
	});

	it('leaves out a filing older than the window', () => {
		expect(recentlyFiled([filed], axes, [{ path: filed.path, at: NOW - RECENT_FOR }], NOW)).toEqual([]);
	});

	it('leaves out a note that is gone', () => {
		expect(recentlyFiled([], axes, [{ path: filed.path, at: NOW }], NOW)).toEqual([]);
	});
});

describe('owedLabel', () => {
	it('names one axis', () => {
		expect(owedLabel([domain])).toBe('Still missing domain');
	});

	it('names several in order', () => {
		expect(owedLabel([domain, source, { namespace: 'type', values: ['x'] }])).toBe('Still missing domain, source and type');
	});
});

describe('blockOptions', () => {
	it('shows Recently filed in an empty block', () => {
		expect(blockOptions('')).toEqual({ recent: true });
		expect(blockOptions('\n  \n')).toEqual({ recent: true });
	});

	it('leaves it out when the block says so, in any case and spacing', () => {
		expect(blockOptions('recently filed: hide')).toEqual({ recent: false });
		expect(blockOptions('  Recently Filed :  HIDE  \r\n')).toEqual({ recent: false });
	});

	it('takes show for what an empty block does', () => {
		expect(blockOptions('recently filed: show')).toEqual({ recent: true });
	});

	// A block's contents meant nothing before this option, so they still don't.
	it('ignores every line that is not the option', () => {
		expect(blockOptions('my inbox\ncollection: Thesis\nrecently filed: hide')).toEqual({ recent: false });
		expect(blockOptions('just a note to myself')).toEqual({ recent: true });
	});

	it("says so when the option's value is one it doesn't know", () => {
		expect(blockOptions('recently filed: no')).toEqual({
			problem:
				'This inbox block has a line Loose Ends doesn\'t understand: "recently filed: no". Write "recently filed: hide" to leave that list out, or remove the line to show it.',
		});
		expect(blockOptions('recently filed:')).toHaveProperty('problem');
	});
});

describe('filedLabel', () => {
	const MINUTE = 60 * 1000;
	const HOUR = 60 * MINUTE;
	const DAY = 24 * HOUR;

	it('says just now under a minute', () => {
		expect(filedLabel(NOW, NOW)).toBe('Filed just now');
		expect(filedLabel(NOW - 59 * 1000, NOW)).toBe('Filed just now');
	});

	it('counts minutes under an hour', () => {
		expect(filedLabel(NOW - MINUTE, NOW)).toBe('Filed 1 minute ago');
		expect(filedLabel(NOW - 59 * MINUTE, NOW)).toBe('Filed 59 minutes ago');
	});

	it('counts hours under a day', () => {
		expect(filedLabel(NOW - HOUR, NOW)).toBe('Filed 1 hour ago');
		expect(filedLabel(NOW - 23 * HOUR, NOW)).toBe('Filed 23 hours ago');
	});

	it('counts days after that', () => {
		expect(filedLabel(NOW - DAY, NOW)).toBe('Filed yesterday');
		expect(filedLabel(NOW - 6 * DAY, NOW)).toBe('Filed 6 days ago');
	});

	it('reads a time in the future as just now', () => {
		expect(filedLabel(NOW + HOUR, NOW)).toBe('Filed just now');
	});
});

describe('readFilings', () => {
	it('reads junk as an empty log', () => {
		expect(readFilings(null)).toEqual([]);
		expect(readFilings('x')).toEqual([]);
	});

	it('drops entries it cannot read', () => {
		expect(readFilings([{ path: 'a.md', at: 1 }, { path: 'b.md' }, 3])).toEqual([{ path: 'a.md', at: 1 }]);
	});
});

describe('withFiling', () => {
	it('puts the note first, once', () => {
		const log = [
			{ path: 'a.md', at: NOW - 2 },
			{ path: 'b.md', at: NOW - 1 },
		];
		expect(withFiling(log, 'a.md', NOW)).toEqual([
			{ path: 'a.md', at: NOW },
			{ path: 'b.md', at: NOW - 1 },
		]);
	});

	it('drops filings past the window', () => {
		expect(withFiling([{ path: 'old.md', at: NOW - RECENT_FOR }], 'a.md', NOW)).toEqual([{ path: 'a.md', at: NOW }]);
	});
});

describe('withRename', () => {
	it('moves the filing with the note', () => {
		expect(withRename([{ path: 'a.md', at: 1 }], 'a.md', 'b.md')).toEqual([{ path: 'b.md', at: 1 }]);
	});
});

describe('withoutFiling', () => {
	it('forgets a deleted note', () => {
		expect(withoutFiling([{ path: 'a.md', at: 1 }, { path: 'b.md', at: 2 }], 'a.md')).toEqual([{ path: 'b.md', at: 2 }]);
	});
});

describe('inboxLabel', () => {
	it('is the unfiled tag, capitalised', () => {
		expect(inboxLabel('inbox')).toBe('Inbox');
	});

	it('is the last segment of a nested tag, without a leading #', () => {
		expect(inboxLabel('status/unfiled')).toBe('Unfiled');
		expect(inboxLabel('#to-do/triage')).toBe('Triage');
	});

	it('is Unfiled when there is no tag, or nothing left of it', () => {
		expect(inboxLabel('')).toBe('Unfiled');
		expect(inboxLabel('  ')).toBe('Unfiled');
		expect(inboxLabel('status/')).toBe('Unfiled');
	});
});

describe('rowsShown', () => {
	it('shows every note up to one past the limit', () => {
		expect(rowsShown(INBOX_ROWS, false)).toBe(INBOX_ROWS);
		expect(rowsShown(INBOX_ROWS + 1, false)).toBe(INBOX_ROWS + 1);
	});

	// "and 1 more" would take a row to say less than the note would.
	it('stops at the limit once two or more would be left over', () => {
		expect(rowsShown(INBOX_ROWS + 2, false)).toBe(INBOX_ROWS);
	});

	it('shows every note once expanded', () => {
		expect(rowsShown(INBOX_ROWS + 5, true)).toBe(INBOX_ROWS + 5);
	});
});
