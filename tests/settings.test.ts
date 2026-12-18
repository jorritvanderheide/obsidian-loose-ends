import { describe, expect, it } from 'vitest';
import { mirrorUpdate } from '../src/core/filing';
import {
	activeAxes,
	DEFAULT_SETTINGS,
	inboxActive,
	inboxTagOf,
	unfiledTagOf,
	loadSettings,
	mirrorActive,
	mirrorKey,
	readAxes,
	SETTINGS_VERSION,
	type Settings,
} from '../src/core/settings';

describe('readAxes', () => {
	it('reads a well formed axis', () => {
		expect(readAxes([{ namespace: 'domain', values: ['phd', 'vault'] }])).toEqual([
			{ namespace: 'domain', values: ['phd', 'vault'] },
		]);
	});

	// An axis nobody can answer would make every note unfiled for ever, with no
	// way out of it from the interface.
	it('drops an axis with no values', () => {
		expect(readAxes([{ namespace: 'domain', values: [] }])).toEqual([]);
	});

	it('drops an axis with no namespace', () => {
		expect(readAxes([{ namespace: '  ', values: ['a'] }])).toEqual([]);
	});

	// Typing one is refused now (`typedNamespace`), but one already saved has
	// to go on answering the axis it answered, so loading leaves it alone.
	it('keeps a slash inside a saved namespace', () => {
		expect(readAxes([{ namespace: 'domain/phd', values: ['wp1'] }])).toEqual([{ namespace: 'domain/phd', values: ['wp1'] }]);
	});

	it('drops a duplicate namespace, keeping the first', () => {
		const axes = readAxes([
			{ namespace: 'domain', values: ['phd'] },
			{ namespace: 'domain', values: ['other'] },
		]);
		expect(axes).toEqual([{ namespace: 'domain', values: ['phd'] }]);
	});

	it('normalises the namespace and de-duplicates values', () => {
		expect(readAxes([{ namespace: '#domain/', values: ['phd', 'phd', ' vault '] }])).toEqual([
			{ namespace: 'domain', values: ['phd', 'vault'] },
		]);
	});

	it('reads a nested value cleaned, and drops one that was only slashes', () => {
		expect(readAxes([{ namespace: 'domain', values: ['phd//wp1/', '/', 'phd/wp1'] }])).toEqual([
			{ namespace: 'domain', values: ['phd/wp1'] },
		]);
	});

	it('reads junk as no axes', () => {
		expect(readAxes(undefined)).toEqual([]);
		expect(readAxes('domain')).toEqual([]);
		expect(readAxes([null, 3])).toEqual([]);
	});
});

describe('activeAxes', () => {
	// What "Add axis" leaves in the list until it is typed out.
	it('leaves out an axis still being typed', () => {
		const settings = {
			...DEFAULT_SETTINGS,
			axes: [
				{ namespace: 'domain', values: ['phd'] },
				{ namespace: '', values: [] },
				{ namespace: 'source', values: [] },
			],
		};
		expect(activeAxes(settings)).toEqual([{ namespace: 'domain', values: ['phd'] }]);
	});
});

describe('mirrorActive', () => {
	const base: Settings = { ...DEFAULT_SETTINGS, axes: [{ namespace: 'domain', values: ['phd'] }] };

	it('is off only when the unfiled tag is empty', () => {
		expect(mirrorActive({ ...base, unfiledTag: '' })).toBe(false);
		expect(mirrorActive({ ...base, unfiledTag: 'inbox' })).toBe(true);
	});

	// Removing the last axis files every note, so the sweep after it has to run
	// and take the tag off. Off here, it stopped first and left the tag on.
	it('stays on with no axes, so the tag comes off every note', () => {
		const settings: Settings = { ...DEFAULT_SETTINGS, axes: [], unfiledTag: 'inbox' };
		expect(mirrorActive(settings)).toBe(true);
		expect(mirrorUpdate(activeAxes(settings), ['inbox', 'project'], settings.unfiledTag)).toEqual(['project']);
	});
});

describe('mirrorKey', () => {
	const base: Settings = { ...DEFAULT_SETTINGS, axes: [{ namespace: 'domain', values: ['phd'] }], unfiledTag: 'inbox' };

	// Each of these changes which notes get the unfiled tag, so the notes want
	// checking again, whether the change was made here or synced from another
	// device.
	it('changes with the axes, the unfiled tag and both folders', () => {
		const key = mirrorKey(base);
		expect(mirrorKey({ ...base, axes: [{ namespace: 'domain', values: ['phd', 'vault'] }] })).not.toBe(key);
		expect(mirrorKey({ ...base, unfiledTag: 'todo' })).not.toBe(key);
		expect(mirrorKey({ ...base, notesFolder: 'Notes' })).not.toBe(key);
		expect(mirrorKey({ ...base, templateFolder: 'Other' })).not.toBe(key);
	});

	it('stays the same for what changes no tag', () => {
		const key = mirrorKey(base);
		expect(mirrorKey({ ...base, rememberTemplate: false })).toBe(key);
		expect(mirrorKey({ ...base, templateFolder: 'Templates/' })).toBe(key);
		expect(mirrorKey({ ...base, axes: [...base.axes, { namespace: '', values: [] }] })).toBe(key);
	});
});

describe('loadSettings', () => {
	it('falls back to defaults for anything missing', () => {
		expect(loadSettings({})).toEqual({ ...DEFAULT_SETTINGS, version: SETTINGS_VERSION });
	});

	it('reads junk as defaults rather than throwing', () => {
		expect(loadSettings(null)).toEqual({ ...DEFAULT_SETTINGS, version: SETTINGS_VERSION });
	});

	it('strips a hash from the mirror tag', () => {
		expect(loadSettings({ unfiledTag: '#status/unfiled' }).unfiledTag).toBe('status/unfiled');
	});

	it('keeps what was saved', () => {
		const saved = loadSettings({ notesFolder: 'Notes', templateFolder: 'T', unfiledTag: 'status/unfiled' });
		expect(saved.notesFolder).toBe('Notes');
		expect(saved.templateFolder).toBe('T');
	});

	it('remembers the last template unless told not to', () => {
		expect(loadSettings({}).rememberTemplate).toBe(true);
		expect(loadSettings({ rememberTemplate: 'no' }).rememberTemplate).toBe(true);
		expect(loadSettings({ rememberTemplate: false }).rememberTemplate).toBe(false);
		expect(loadSettings({}).promptsInNotes).toBe(false);
		expect(loadSettings({}).inboxTag).toBe('');
		expect(loadSettings({ inboxTag: ' #inbox ' }).inboxTag).toBe('inbox');
		// One tag can't say both "no answer yet" and "not done yet".
		expect(inboxActive({ inboxTag: 'inbox', unfiledTag: 'inbox' })).toBe(false);
		expect(inboxTagOf({ inboxTag: 'inbox', unfiledTag: 'inbox' })).toBe('');
		expect(inboxTagOf({ inboxTag: 'inbox', unfiledTag: '' })).toBe('inbox');
		// While the two are the same, neither is written: the mirror would take the inbox tag off.
		expect(unfiledTagOf({ inboxTag: 'inbox', unfiledTag: 'inbox' })).toBe('');
		expect(mirrorActive({ inboxTag: 'inbox', unfiledTag: 'inbox' })).toBe(false);
		expect(unfiledTagOf({ inboxTag: 'inbox', unfiledTag: 'unfiled' })).toBe('unfiled');
		expect(unfiledTagOf({ unfiledTag: 'unfiled' })).toBe('unfiled');
		expect(loadSettings({ promptsInNotes: 'yes' }).promptsInNotes).toBe(false);
		expect(loadSettings({ promptsInNotes: true }).promptsInNotes).toBe(true);
		// Off is how File note behaved before the setting was there.
		expect(loadSettings({}).closeWhenFiled).toBe(false);
		expect(loadSettings({ closeWhenFiled: 'yes' }).closeWhenFiled).toBe(false);
		expect(loadSettings({ closeWhenFiled: true }).closeWhenFiled).toBe(true);
		expect(loadSettings({}).editInbox).toBe(false);
		expect(loadSettings({ editInbox: 1 }).editInbox).toBe(false);
		expect(loadSettings({ editInbox: true }).editInbox).toBe(true);
	});
});

describe('settings saved by released versions', () => {
	// data.json as released versions saved it, named after the release, and what
	// it loads as now. Add a fixture whenever a release changes what is saved:
	// a key added, renamed or removed, or a value that means something new.
	const released: Record<string, { saved: unknown; loaded: Settings }> = {
		// Saved by 1.0.0 to 1.1.1. Values were only trimmed when typed until
		// 1.1.0, and "Add axis" saves an axis before it is typed out.
		'1.0.0': {
			saved: {
				version: 1,
				notesFolder: 'Notes',
				templateFolder: 'Templates',
				axes: [
					{ namespace: 'domain', values: ['phd', 'vault/', 'phd//wp1'] },
					{ namespace: 'source', values: ['article', 'book'] },
					{ namespace: '', values: [] },
				],
				unfiledTag: 'status/unfiled',
			},
			loaded: {
				version: 1,
				notesFolder: 'Notes',
				templateFolder: 'Templates',
				rememberTemplate: true,
				promptsInNotes: false,
				closeWhenFiled: false,
				editInbox: false,
				axes: [
					{ namespace: 'domain', values: ['phd', 'vault', 'phd/wp1'] },
					{ namespace: 'source', values: ['article', 'book'] },
				],
				unfiledTag: 'status/unfiled',
				inboxTag: '',
			},
		},
		// Saved by 1.2.0 to 1.5.1: rememberTemplate was added in 1.2.0.
		'1.5.1': {
			saved: {
				version: 1,
				notesFolder: 'Notes',
				templateFolder: 'Templates',
				rememberTemplate: false,
				axes: [
					{ namespace: 'domain', values: ['work', 'personal', 'work/project-x'] },
					{ namespace: 'source', values: ['article', 'book', 'meeting'] },
				],
				unfiledTag: 'inbox',
			},
			loaded: {
				version: 1,
				notesFolder: 'Notes',
				templateFolder: 'Templates',
				rememberTemplate: false,
				promptsInNotes: false,
				closeWhenFiled: false,
				editInbox: false,
				axes: [
					{ namespace: 'domain', values: ['work', 'personal', 'work/project-x'] },
					{ namespace: 'source', values: ['article', 'book', 'meeting'] },
				],
				unfiledTag: 'inbox',
				inboxTag: '',
			},
		},
		// Saved by 1.6.2, which kept a slash at the start of a top-level tag and
		// inside one. 2.0.0 refuses both when typed, and loads both unchanged.
		'1.6.2': {
			saved: {
				version: 1,
				notesFolder: 'Notes//Daily',
				templateFolder: 'Templates',
				rememberTemplate: true,
				axes: [
					{ namespace: 'domain', values: ['work', 'personal'] },
					{ namespace: 'domain/phd', values: ['wp1', 'wp2'] },
					{ namespace: '/source', values: ['article'] },
				],
				unfiledTag: 'inbox',
			},
			loaded: {
				version: 1,
				notesFolder: 'Notes//Daily',
				templateFolder: 'Templates',
				rememberTemplate: true,
				promptsInNotes: false,
				closeWhenFiled: false,
				editInbox: false,
				axes: [
					{ namespace: 'domain', values: ['work', 'personal'] },
					{ namespace: 'domain/phd', values: ['wp1', 'wp2'] },
					{ namespace: '/source', values: ['article'] },
				],
				unfiledTag: 'inbox',
				inboxTag: '',
			},
		},
	};

	it.each(Object.entries(released))('loads what %s saved', (_release, { saved, loaded }) => {
		expect(loadSettings(saved)).toEqual(loaded);
	});
});
