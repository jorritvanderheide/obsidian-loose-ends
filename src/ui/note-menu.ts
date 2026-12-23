// What a note's right-click menu offers, the same in the inbox block as in the
// file explorer, so the two cannot drift apart.

import type { Menu, TFile } from 'obsidian';
import { fileNote, finishNote, putBack, setAxis } from '../commands/file-note';
import type { Context } from '../context';
import { isFiled } from '../core/filing';
import { canPutBack, isUnfinished } from '../core/finishing';
import { UNFILED_ICON } from '../core/inbox';
import { useGroup } from '../core/menu-groups';
import { activeAxes, inboxTagOf } from '../core/settings';
import { readTags } from '../core/tags';
import { cachedTags } from '../frontmatter';

/**
 * Finish note while the note waits in the inbox, File note while it owes an
 * answer, in that order, and Set for every axis whether or not it is answered:
 * an answer given in a hurry is the one most likely to want changing. A note
 * owing both gets both, so it can be filed before it's finished too. A
 * finished note gets Put back in inbox where Finish note was: the pill
 * finishes on one click, and nothing else puts the inbox tag on again.
 *
 * In a group of their own, right under Obsidian's Make a copy and Move file
 * (`core/menu-groups.ts`). Where a menu can't take that group they go in
 * unsectioned, as they did before, which is near its foot.
 */
export function addFilingItems(menu: Menu, context: Context, file: TFile): void {
	const axes = activeAxes(context.settings);
	const tags = readTags(cachedTags(context.app, file));
	const inboxTag = inboxTagOf(context.settings);
	const section = useGroup(menu, 'filing') ?? '';
	if (isUnfinished(tags, inboxTag)) {
		menu.addItem((item) =>
			item
				.setSection(section)
				.setTitle('Finish note')
				.setIcon('check')
				.onClick(() => void finishNote(context, file)),
		);
	} else if (canPutBack(tags, inboxTag)) {
		menu.addItem((item) =>
			item
				.setSection(section)
				.setTitle('Put back in inbox')
				.setIcon('inbox')
				.onClick(() => void putBack(context, file)),
		);
	}
	if (!isFiled(axes, tags)) {
		menu.addItem((item) =>
			item
				.setSection(section)
				.setTitle('File note')
				.setIcon(UNFILED_ICON)
				.onClick(() => void fileNote(context, file)),
		);
	}
	for (const axis of axes) {
		menu.addItem((item) =>
			item
				.setSection(section)
				.setTitle(`Set ${axis.namespace}`)
				.setIcon('pencil')
				.onClick(() => void setAxis(context, axis, file)),
		);
	}
}
