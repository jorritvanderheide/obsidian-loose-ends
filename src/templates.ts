// The template folder, for the two things that read it: Add note, which offers
// its files, and the ghost text, which draws what they ask.

import type { App, TFile } from 'obsidian';
import { readPrompts, type TemplatePrompts } from './core/prompts';
import { isTemplate } from './core/template';

/** The templates on offer: every markdown file directly in the template folder (`isTemplate`). */
export function templateFiles(app: App, templateFolder: string): TFile[] {
	return app.vault
		.getMarkdownFiles()
		.filter((file) => isTemplate(file.path, templateFolder))
		.sort((a, b) => a.basename.localeCompare(b.basename));
}

/** What every template asks, read from the files as they are now. */
export async function templatePrompts(app: App, templateFolder: string): Promise<TemplatePrompts[]> {
	return Promise.all(templateFiles(app, templateFolder).map(async (file) => readPrompts(await app.vault.cachedRead(file))));
}
