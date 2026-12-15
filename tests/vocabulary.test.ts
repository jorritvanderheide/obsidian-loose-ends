import { describe, expect, it } from 'vitest';
import {
	namespaceAdvice,
	namespaceOnLeave,
	normaliseNamespace,
	normaliseValue,
	normaliseValues,
	questionFor,
	strayTags,
	typedNamespace,
	valueOf,
	type Axis,
} from '../src/core/vocabulary';

const domain: Axis = { namespace: 'domain', values: ['phd', 'vault', 'personal'] };

describe('valueOf', () => {
	it('finds the value a note carries', () => {
		expect(valueOf(domain, ['domain/phd', 'source/ai'])).toBe('phd');
	});

	it('is null when the axis is unanswered', () => {
		expect(valueOf(domain, ['source/ai'])).toBeNull();
	});

	// The bug this plugin exists downstream of: `startsWith` accepted a nested
	// value the vocabulary never knew, so a typo lived until the tree came apart.
	it('does not read a nested tag as an answer', () => {
		expect(valueOf(domain, ['domain/phd/wp1'])).toBeNull();
	});

	it('does not read the bare namespace as an answer', () => {
		expect(valueOf(domain, ['domain'])).toBeNull();
	});

	it('does not read a value it does not know', () => {
		expect(valueOf(domain, ['domain/coding'])).toBeNull();
	});

	it('compares the case too', () => {
		expect(valueOf(domain, ['domain/PHD'])).toBeNull();
	});

	it('offers values in configured order, not alphabetical', () => {
		expect(valueOf(domain, ['domain/personal', 'domain/phd'])).toBe('phd');
	});
});

describe('strayTags', () => {
	it('reports nested and unknown values without touching them', () => {
		expect(strayTags(domain, ['domain/phd', 'domain/phd/wp1', 'domain/coding', 'source/ai'])).toEqual([
			'domain/phd/wp1',
			'domain/coding',
		]);
	});

	it('is empty when every tag under the namespace is known', () => {
		expect(strayTags(domain, ['domain/phd', 'source/ai'])).toEqual([]);
	});
});

describe('questionFor', () => {
	it('asks plainly when nothing under the namespace is stray', () => {
		expect(questionFor(domain, ['domain/phd', 'source/ai'])).toBe('Which domain?');
	});

	it('names a stray tag, and says picking replaces it', () => {
		expect(questionFor(domain, ['domain/phd/wp1', 'source/ai'])).toBe(
			"Which domain? domain/phd/wp1 isn't one of the values you listed, and the one you pick replaces it.",
		);
	});

	it('names every stray tag', () => {
		expect(questionFor(domain, ['domain/phd/wp1', 'domain/coding'])).toBe(
			"Which domain? domain/phd/wp1, domain/coding aren't among the values you listed, and the one you pick replaces them.",
		);
	});
});

describe('normaliseNamespace', () => {
	it('strips hashes, trailing slashes and spaces', () => {
		expect(normaliseNamespace('  #domain/ ')).toBe('domain');
		expect(normaliseNamespace('my topic')).toBe('my-topic');
	});

	// What released versions saved has to keep answering the axis it answered.
	it('keeps a slash a released version saved', () => {
		expect(normaliseNamespace('domain/phd')).toBe('domain/phd');
	});
});

describe('typedNamespace', () => {
	it('cleans a namespace as it is typed, slashes at either end included', () => {
		expect(typedNamespace('  #domain/ ')).toBe('domain');
		expect(typedNamespace('/domain')).toBe('domain');
		expect(typedNamespace('my topic')).toBe('my-topic');
	});

	// With axes `domain` and `domain/phd`, answering `domain` took every
	// `domain/phd/…` tag off, because they are all under `domain/`.
	it('refuses a slash inside it', () => {
		expect(typedNamespace('domain/phd')).toBeNull();
		expect(typedNamespace('/domain/phd/')).toBeNull();
	});
});

describe('namespaceOnLeave', () => {
	it('is what was typed, cleaned, when it can be saved', () => {
		expect(namespaceOnLeave(' #topic ', 'domain')).toBe('topic');
		expect(namespaceOnLeave('/topic', 'domain')).toBe('topic');
	});

	it("keeps the one saved when the typing can't be saved", () => {
		expect(namespaceOnLeave('domain/phd', 'domain')).toBeNull();
	});

	// Applied on every close, so a 1.6.2 `/domain` nobody edited would have
	// been renamed `domain`, and its tags stopped answering it.
	it('changes nothing when the field still says what is saved', () => {
		expect(namespaceOnLeave('/domain', '/domain')).toBeNull();
		expect(namespaceOnLeave('domain/phd', 'domain/phd')).toBeNull();
		expect(namespaceOnLeave('domain', 'domain')).toBeNull();
	});
});

describe('namespaceAdvice', () => {
	it('says nothing about a namespace that can be saved', () => {
		expect(namespaceAdvice('domain', 'domain')).toBeNull();
		expect(namespaceAdvice('/source', 'domain')).toBeNull();
	});

	it('says a typed slash is not saved', () => {
		expect(namespaceAdvice('domain/phd', 'domain')).toBe(
			"A top-level tag can't have a slash in it, so this one isn't saved. For answers under domain/phd, add values that start with phd/ to the domain axis instead.",
		);
	});

	it('names your own axes in the advice, a doubled slash read as one', () => {
		expect(namespaceAdvice('topic//ml', 'topic')).toBe(
			"A top-level tag can't have a slash in it, so this one isn't saved. For answers under topic/ml, add values that start with ml/ to the topic axis instead.",
		);
	});

	// Saved by 1.6.2, which kept a leading slash. Editing the field takes it off.
	it('says a saved leading slash goes when the field is changed', () => {
		expect(namespaceAdvice('/domain', '/domain')).toBe(
			"This top-level tag starts with a slash, which Loose Ends no longer accepts. It's still used as saved, and none of your notes were changed. If you change it, the slash is taken off, and tags that start with /domain/ no longer answer it.",
		);
		expect(namespaceAdvice('/domains', '/domain')).toBeNull();
	});

	// Saved before slashes were refused. It goes on working as saved, so the
	// advice says nothing was changed.
	it('says a saved slash is still used as saved', () => {
		expect(namespaceAdvice('domain/phd', 'domain/phd')).toBe(
			"This top-level tag has a slash in it, which Loose Ends no longer accepts. It's still used as saved, and none of your notes were changed. If you also have a domain axis, answering it takes this axis's tags off. To make them one axis, add values that start with phd/ to the domain axis, then remove this one.",
		);
	});
});

describe('normaliseValue', () => {
	it('keeps a nested value nested', () => {
		expect(normaliseValue('phd/wp1')).toBe('phd/wp1');
	});

	it('strips slashes at either end and collapses doubled ones', () => {
		expect(normaliseValue(' /phd//wp1/ ')).toBe('phd/wp1');
		expect(normaliseValue('/')).toBe('');
	});
});

describe('normaliseValues', () => {
	// The settings tab and loading both read values through this, so a value
	// typed twice is stored once, the way it loads.
	it('normalises each, and leaves out what is not text, empty or repeated', () => {
		expect(normaliseValues([' phd ', 'phd', '/', 3, 'vault/'])).toEqual(['phd', 'vault']);
	});
});
