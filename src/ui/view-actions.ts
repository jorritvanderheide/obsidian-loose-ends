// A pill in a note's own title bar, beside the editor mode toggle, naming the
// note's next step: Finish note while it waits in the inbox, then File note
// while an answer is missing. Finishing first: it is about the content, and
// you file a note once you know what it is.
//
// It says what a click does, in the words of the command it runs. It was once
// named after the note's state (Inbox, Unfiled), and a click on "Inbox"
// finished the note without having said so.
//
// The inbox block is where you go to work through them; this is for the note
// you already have open, so it is one click where your hand already is.
//
// Wiring only. Whether a note waits, and what it still owes, are core's to say.

import { MarkdownView, setIcon, type App } from 'obsidian';
import { fileNote, finishNote } from '../commands/file-note';
import type { Context } from '../context';
import { isFiled, missingAxes } from '../core/filing';
import { isUnfinished } from '../core/finishing';
import { UNFILED_ICON, nextLabel } from '../core/inbox';
import { inScope } from '../core/scope';
import { activeAxes, inboxTagOf } from '../core/settings';
import { readTags } from '../core/tags';
import { cachedTags } from '../frontmatter';

const PILL = 'loose-ends-file';

/**
 * Obsidian has no way to register an action on every markdown view, so this
 * walks the open ones and gives each the pill it lacks.
 *
 * Whether a view has one is asked of the DOM. Switching between editing and
 * reading rebuilds a view's actions and throws the pill away; a rebuilt view
 * then looks undecorated and gets a new one. The caller drives this from
 * `layout-change`, deferred, because that fires before the rebuild.
 */
export function decorate(context: Context): void {
	for (const leaf of context.app.workspace.getLeavesOfType('markdown')) {
		const view = leaf.view;
		if (!(view instanceof MarkdownView)) continue;
		try {
			decorateOne(context, view);
		} catch (error) {
			console.error('loose-ends:decorate', view.file?.path, error);
		}
	}
}

function decorateOne(context: Context, view: MarkdownView): void {
	const { app, settings } = context;
	const file = view.file;
	const axes = activeAxes(settings);
	const tags = file && inScope(file.path, settings) ? readTags(cachedTags(app, file)) : null;
	const inboxTag = inboxTagOf(settings);
	const unfinished = tags !== null && isUnfinished(tags, inboxTag);
	const waiting = tags !== null && (unfinished || !isFiled(axes, tags));

	let pill = view.containerEl.querySelector<HTMLElement>(`.${PILL}`);
	if (!pill && !waiting) return;
	// The handler reads the view and the note when it runs: a view outlives the
	// notes shown in it, and a pill made for one note would otherwise act on
	// the first one. Scope is checked again on click: the commands given a file
	// don't check it, and a pill that outlived a change of notes folder would
	// otherwise tag a note outside it.
	pill ??= view.addAction('inbox', 'File note', () => {
		const current = view.file;
		if (!current || !inScope(current.path, context.settings)) return;
		const now = readTags(cachedTags(context.app, current));
		if (isUnfinished(now, inboxTagOf(context.settings))) void finishNote(context, current);
		else void fileNote(context, current);
	});
	pill.addClass(PILL);
	pill.toggle(waiting);
	if (!waiting || tags === null) return;

	// Drawn again only when what it says changed: this runs after every
	// change to any note, and rebuilding it makes a tooltip being read blink.
	const missing = missingAxes(axes, tags);
	// The inbox block's own icon for each step, so the two read as one.
	const label = unfinished ? 'Finish note' : 'File note';
	const icon = unfinished ? 'check' : UNFILED_ICON;
	const hint = `${nextLabel(missing, unfinished)}.`;
	if (pill.dataset.label === label && pill.getAttribute('aria-label') === hint) return;
	pill.dataset.label = label;
	pill.empty();
	setIcon(pill.createSpan({ cls: 'loose-ends-file-icon' }), icon);
	pill.createSpan({ text: label });
	pill.setAttribute('aria-label', hint);
}

/** Take the pills back out, so unloading the plugin leaves no trace in the UI. */
export function undecorate(app: App): void {
	for (const leaf of app.workspace.getLeavesOfType('markdown')) {
		if (leaf.view instanceof MarkdownView) leaf.view.containerEl.querySelector(`.${PILL}`)?.remove();
	}
}
