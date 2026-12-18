import { PluginSettingTab, type App, type SettingDefinitionItem } from 'obsidian';
import type LooseEndsPlugin from '../main';
import { bareTag } from '../core/tags';
import { namespaceAdvice, namespaceOnLeave, normaliseValues, type Axis } from '../core/vocabulary';

export class LooseEndsSettingTab extends PluginSettingTab {
	/**
	 * Each axis's top-level tag field, applied: true when it changed the axis.
	 * Kept so closing the settings applies a field still being typed in. By
	 * then the field is out of the page, and iOS doesn't report a change for it.
	 */
	private namespaceFields = new Map<Axis, () => boolean>();
	/**
	 * The unfiled tag as it was before this visit to the settings changed it,
	 * or null while it hasn't. Every keystroke is saved, so this is the only
	 * place the old tag survives until the tab closes.
	 */
	private tagBefore: string | null = null;
	/** The inbox tag as it was before this visit changed it, or null while it hasn't. */
	private inboxBefore: string | null = null;

	constructor(
		app: App,
		private readonly plugin: LooseEndsPlugin,
	) {
		super(app, plugin);
	}

	/** Saves, then rebuilds the definitions, which Obsidian only does on update(). */
	private async commit(): Promise<void> {
		await this.plugin.saveSettings();
		this.update();
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const settings = this.plugin.settings;
		this.namespaceFields.clear();
		return [
			{
				name: 'Notes folder',
				desc: 'Where Add note makes new notes, and the only folder where Loose Ends adds tags. Leave it empty for the whole vault.',
				control: { type: 'folder', key: 'notesFolder' },
			},
			{
				name: 'Template folder',
				desc: "Add note offers every Markdown file in this folder as a template. In a template, {{title}} becomes the note's name, {{date}} becomes today's date as YYYY-MM-DD, and the cursor starts at {{cursor}}. Use {{date:YYYY-MM}} or {{date:YYYY}} for just the month or the year. With {{date}} in the title heading, the note's name gets the date too, unless you type a date yourself. An HTML comment right under a heading is shown faintly in the note as a prompt. It's only copied into the note when Write prompts into notes is on.",
				control: { type: 'folder', key: 'templateFolder' },
			},
			{
				name: 'Remember the last template',
				desc: "Put the template you picked last at the top of the list. When this is off, Default comes first and the rest follow by name.",
				control: { type: 'toggle', key: 'rememberTemplate' },
			},
			{
				name: 'Write prompts into notes',
				desc: "Add note keeps each prompt in the new note as the HTML comment it is in the template, so you can read and edit it in source mode. Live preview still shows it faintly while the section is empty, and hides it once you've written there. Rewording a template doesn't change the prompts already in your notes.",
				control: { type: 'toggle', key: 'promptsInNotes' },
			},
			{
				name: "Close a note once it's done",
				desc: "File note and Finish note close the note when nothing is left to do with it: every answer is in, and it isn't in your inbox any more. A pinned tab stays open, and so does a note that isn't the one in front of you, like one you file from the inbox block.",
				control: { type: 'toggle', key: 'closeWhenDone' },
			},
			{
				name: 'Open inbox notes for editing',
				desc: "A note in your inbox opens in editing, even when Obsidian's default view for new tabs is reading. Once it's open you can still switch to reading view.",
				control: { type: 'toggle', key: 'editInbox' },
			},
			{
				name: 'Unfiled tag',
				desc: "Loose Ends adds this tag to a note that's still missing an answer, and takes it off once every answer is in. In Tag Along, or another plugin that shows your tags as folders, it becomes a folder of every note still waiting. The inbox block names its unfiled group after it too. Leave it empty if you don't want the tag.",
				control: { type: 'text', key: 'unfiledTag', placeholder: 'unfiled' },
			},
			{
				name: 'Inbox tag',
				desc: `Add note puts this tag on every note it makes, and Finish note takes it off once you're done with the note. Until then the note is in your inbox: the inbox block lists it, and in Tag Along it's in a folder of unfinished notes. Leave it empty if you don't want an inbox.${
					settings.inboxTag !== '' && settings.inboxTag === settings.unfiledTag
						? ' It has to differ from the unfiled tag, so there is no inbox, and no unfiled tag, until you change one of them.'
						: ''
				}`,
				control: { type: 'text', key: 'inboxTag', placeholder: 'inbox' },
			},
			{
				type: 'page',
				name: 'Axes',
				desc: "The questions a note has to answer before it counts as filed. Each axis is a top-level tag, like domain, with the values it accepts, like work and personal. Only those exact values count as answers. A tag like domain/work/project-x doesn't, unless you add work/project-x to the list.",
				displayValue: () => countLabel(settings.axes.length),
				items: [
					{
						type: 'list',
						emptyState: 'No axes yet, so every note counts as filed. Add one to start.',
						addItem: {
							name: 'Add axis',
							action: () => {
								settings.axes.push({ namespace: '', values: [] });
								void this.commit();
							},
						},
						onDelete: (index) => {
							settings.axes.splice(index, 1);
							void this.commit().then(() => this.plugin.sweepIfChanged());
						},
						items: settings.axes.map((axis, index) => ({
							name: `Axis ${index + 1}`,
							render: (setting) => {
								setting
									.setDesc(namespaceAdvice(axis.namespace, axis.namespace) ?? '')
									.addText((text) => {
										text.setPlaceholder('Top-level tag, like domain').setValue(axis.namespace);
										// Applied when you leave the field, never on a keystroke. A
										// name is a Set command and an axis the notes are checked
										// against, so a half-typed one in effect is an axis nobody
										// asked for. One that can't be saved keeps the one the axis had.
										const apply = (): boolean => {
											const value = text.getValue();
											setting.setDesc(namespaceAdvice(value, axis.namespace) ?? '');
											const namespace = namespaceOnLeave(value, axis.namespace);
											if (namespace === null) return false;
											axis.namespace = namespace;
											return true;
										};
										// The latest row drawn for the axis, the one on screen.
										this.namespaceFields.set(axis, apply);
										text.inputEl.addEventListener('change', () => {
											if (apply()) void this.plugin.saveSettings();
										});
									})
									.addText((text) =>
										text
											.setPlaceholder('Values, like work, personal')
											.setValue(axis.values.join(', '))
											.onChange(async (value) => {
												axis.values = normaliseValues(value.split(','));
												await this.plugin.saveSettings();
											}),
									);
							},
						})),
					},
				],
			},
			{
				name: 'Refresh tags',
				desc: 'Check every note in the notes folder against the axes. This also runs by itself when you remove an axis, and when you close the settings after changing the axes, a folder or the unfiled tag.',
				action: () => void this.plugin.sweep(),
			},
		];
	}

	/**
	 * Adding an axis and typing its values out, like typing a folder or the
	 * unfiled tag, are sweeps waiting for the last keystroke, so they wait for
	 * the tab to close instead. A top-level tag still being typed is applied
	 * first: closing doesn't always leave the field the way a click does.
	 */
	hide(): void {
		const changed = [...this.namespaceFields.values()].map((apply) => apply()).some(Boolean);
		// The inbox only existed when the settings opened if its tag differed from the unfiled tag then.
		// One equal to it wrote nothing, so there is nothing of it to move.
		const unfiledAtOpen = this.tagBefore ?? this.plugin.settings.unfiledTag;
		const inboxBefore = this.inboxBefore !== null && this.inboxBefore !== unfiledAtOpen ? this.inboxBefore : null;
		if (this.tagBefore !== null) this.plugin.retireTag(this.tagBefore);
		this.tagBefore = null;
		this.inboxBefore = null;
		super.hide();
		// The inbox tag moves on the notes first, so the sweep after it never sees the old one. A note
		// that can't be rewritten stops the move, not the save or the sweep.
		void (async () => {
			if (inboxBefore !== null && inboxBefore !== this.plugin.settings.inboxTag) {
				try {
					await this.plugin.retireInboxTag(inboxBefore);
				} catch (error) {
					console.error('loose-ends:retire-inbox', error);
				}
			}
			if (changed) await this.plugin.saveSettings();
			await this.plugin.sweepIfChanged();
		})();
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const text = typeof value === 'string' ? value.trim() : '';
		const settings = this.plugin.settings;
		if (key === 'notesFolder') settings.notesFolder = text;
		else if (key === 'templateFolder') settings.templateFolder = text;
		else if (key === 'rememberTemplate') settings.rememberTemplate = value === true;
		else if (key === 'promptsInNotes') settings.promptsInNotes = value === true;
		else if (key === 'unfiledTag') {
			this.tagBefore ??= settings.unfiledTag;
			settings.unfiledTag = bareTag(text);
		} else if (key === 'inboxTag') {
			this.inboxBefore ??= settings.inboxTag;
			settings.inboxTag = bareTag(text);
		}
		await this.plugin.saveSettings();
	}
}

function countLabel(count: number): string {
	if (count === 0) return 'None';
	return `${count} ${count === 1 ? 'axis' : 'axes'}`;
}
