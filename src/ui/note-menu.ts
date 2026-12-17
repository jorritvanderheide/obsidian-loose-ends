// What a note's right-click menu offers, the same in the inbox block as in the
// file explorer, so the two cannot drift apart.

import type { Menu, TFile } from 'obsidian';
import { fileNote, finishNote, setAxis } from '../commands/file-note';
import type { Context } from '../context';
import { isFiled } from '../core/filing';
import { isUnfinished } from '../core/finishing';
import { activeAxes, inboxTagOf } from '../core/settings';
import { readTags } from '../core/tags';
import { cachedTags } from '../frontmatter';

/**
 * File note while the note owes an answer, Finish note while it waits in the
 * inbox, in that order, and Set for every axis whether or not it is answered:
 * an answer given in a hurry is the one most likely to want changing. A note
 * owing both gets both: Finish note asks for the answers first, so it is the
 * one step for "tag it and I'm done".
 */
export function addFilingItems(menu: Menu, context: Context, file: TFile): void {
	const axes = activeAxes(context.settings);
	const tags = readTags(cachedTags(context.app, file));
	if (!isFiled(axes, tags)) {
		menu.addItem((item) =>
			item
				.setTitle('File note')
				.setIcon('tag')
				.onClick(() => void fileNote(context, file)),
		);
	}
	if (isUnfinished(tags, inboxTagOf(context.settings))) {
		menu.addItem((item) =>
			item
				.setTitle('Finish note')
				.setIcon('check')
				.onClick(() => void finishNote(context, file)),
		);
	}
	for (const axis of axes) {
		menu.addItem((item) =>
			item
				.setTitle(`Set ${axis.namespace}`)
				.setIcon('pencil')
				.onClick(() => void setAxis(context, axis, file)),
		);
	}
}
