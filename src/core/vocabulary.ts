// An axis the vault wants an answer on, and the one place a value is read off a
// note's tags.
//
// Comparison is exact, never `startsWith`. The automation this replaces compared
// with `startsWith`, so `domain/phd/wp1` passed validation while the vocabulary
// only ever knew flat values and no suggester would offer a nested one. The only
// way in was typing frontmatter by hand, which made the first typo a matter of
// time and one that would not show up until the tag tree came apart.

import { bareTag, isUnder, tagFor } from './tags';

export interface Axis {
	/**
	 * The tag namespace: `domain`, `source`. One typed in the settings has no
	 * slash of its own (`typedNamespace`). One saved before that was refused
	 * may have, and is read as it was saved.
	 */
	namespace: string;
	/** Every value the axis accepts. The suggester offers recent picks first, then these in order. */
	values: string[];
}

/**
 * The value this axis has on a note, or null when it has none.
 *
 * Exact: a tag answers the axis when it is the namespace, a slash, and one of
 * the known values, with nothing after it. `domain/phd/wp1` does not answer
 * `domain`, and reading it as though it did is what hid the old bug.
 */
export function valueOf(axis: Axis, tags: readonly string[]): string | null {
	for (const value of axis.values) {
		if (tags.includes(tagFor(axis.namespace, value))) return value;
	}
	return null;
}

/**
 * Tags under this namespace that the axis does not know.
 *
 * What a nested value or an old spelling looks like from here. Reported rather
 * than corrected: a tag somebody typed is a tag somebody meant, and guessing
 * which known value they meant is how a filing system loses data quietly.
 */
export function strayTags(axis: Axis, tags: readonly string[]): string[] {
	const known = new Set(axis.values.map((value) => tagFor(axis.namespace, value)));
	return tags.filter((tag) => isUnder(tag, axis.namespace) && !known.has(tag));
}

/**
 * What the picker asks for this axis, naming the stray tags under it.
 *
 * Asked is where a stray matters: a note tagged `domain/phd/wp1` looks
 * answered to whoever tagged it, and this is the moment it is found not to be.
 * Picking a value replaces the stray, so the question says so before it
 * happens rather than after.
 */
export function questionFor(axis: Axis, tags: readonly string[]): string {
	const asked = `Which ${axis.namespace}?`;
	const strays = strayTags(axis, tags);
	if (strays.length === 0) return asked;
	const them = strays.length === 1 ? "isn't one of the values you listed" : "aren't among the values you listed";
	return `${asked} ${strays.join(', ')} ${them}, and the one you pick replaces ${strays.length === 1 ? 'it' : 'them'}.`;
}

/**
 * A namespace as it is loaded: no `#`, no trailing slash, no surrounding
 * space. A slash inside it is kept, because a released version could save one,
 * and changing it here would change which tags answer the axis.
 */
export function normaliseNamespace(raw: string): string {
	return bareTag(raw).replace(/\/+$/, '').replace(/\s+/g, '-');
}

/**
 * A namespace as it is typed into the settings, with no slash at either end,
 * or null when it has one inside it.
 *
 * Refused, because a slash inside makes one axis sit under another. With
 * `domain` and `domain/phd`, answering `domain` takes every tag under
 * `domain/` off, the answers to `domain/phd` with them. A nested value says
 * the same thing without that: `phd/wp1` on `domain`.
 */
export function typedNamespace(raw: string): string | null {
	const namespace = normaliseNamespace(raw).replace(/^\/+/, '');
	return namespace.includes('/') ? null : namespace;
}

/**
 * The namespace to save when you leave an axis's top-level tag field holding
 * `field`, or null to keep `saved`: when the field still says what is saved,
 * or when what it says can't be saved (`typedNamespace`).
 *
 * The first check comes first, because this runs on every close too, and a
 * `/domain` saved by 1.6.2 would come out of `typedNamespace` as `domain`,
 * renamed though nobody touched it.
 */
export function namespaceOnLeave(field: string, saved: string): string | null {
	if (normaliseNamespace(field) === saved) return null;
	const namespace = typedNamespace(field);
	return namespace === saved ? null : namespace;
}

/**
 * What the settings say under an axis whose top-level tag field holds
 * `field` while `saved` is in effect, or null when there is nothing to say.
 */
export function namespaceAdvice(field: string, saved: string): string | null {
	if (typedNamespace(field) !== null) {
		// Kept as saved (`namespaceOnLeave`), but an edit takes the slash off.
		if (!saved.startsWith('/') || normaliseNamespace(field) !== saved) return null;
		return `This top-level tag starts with a slash, which Loose Ends no longer accepts. It's still used as saved, and none of your notes were changed. If you change it, the slash is taken off, and tags that start with ${saved}/ no longer answer it.`;
	}
	// In the names typed: `domain/phd` gives `domain` and `phd/`.
	const nested = normaliseNamespace(field).replace(/^\/+/, '').replace(/\/{2,}/g, '/');
	const at = nested.indexOf('/');
	const [top, rest] = [nested.slice(0, at), nested.slice(at + 1)];
	// Answering `domain` takes off every tag under `domain/`, so a saved
	// `domain/phd` loses its answers to it, as it always has.
	return normaliseNamespace(field) === saved
		? `This top-level tag has a slash in it, which Loose Ends no longer accepts. It's still used as saved, and none of your notes were changed. If you also have a ${top} axis, answering it takes this axis's tags off. To make them one axis, add values that start with ${rest}/ to the ${top} axis, then remove this one.`
		: `A top-level tag can't have a slash in it, so this one isn't saved. For answers under ${nested}, add values that start with ${rest}/ to the ${top} axis instead.`;
}

/**
 * A value as it is stored: no slash at either end, none doubled, no surrounding
 * space. Inner slashes stay, because a nested value such as `phd/wp1` is one
 * value like any other.
 */
export function normaliseValue(raw: string): string {
	return raw.trim().replace(/\/{2,}/g, '/').replace(/^\/+|\/+$/g, '');
}

/**
 * An axis's values as they are stored: each one normalised, in the order
 * given, with anything that isn't text, anything left empty and repeats left
 * out.
 */
export function normaliseValues(raw: readonly unknown[]): string[] {
	const values = raw.filter((value): value is string => typeof value === 'string').map((value) => normaliseValue(value));
	return [...new Set(values.filter((value) => value !== ''))];
}
