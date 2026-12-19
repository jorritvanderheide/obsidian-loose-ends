import { describe, expect, it } from 'vitest';
import { ghostsFor, noteComments, readPrompts, rightUnderHeading, titleHeading, withoutPrompts } from '../src/core/prompts';
import { fillTemplate, placeCursor } from '../src/core/template';

const DEFINITION = [
	'---',
	'tags:',
	'  - source/own',
	'  - type/living',
	'---',
	'',
	'# {{title}}',
	'',
	'## Definitie',
	'',
	'<!-- Jouw werkdefinitie, in je eigen woorden.',
	'     Herschrijf hem als hij scherper wordt. -->',
	'',
	'{{cursor}}',
	'',
	'## In de literatuur',
	'',
	'<!-- Eén regel per bron. -->',
	'',
	'## Verwant',
	'',
	'<!-- Begrippen die hiermee samenhangen. -->',
	'',
].join('\n');

const MOC = [
	'---',
	'tags:',
	'  - type/living',
	'---',
	'',
	'# {{TITLE}}',
	'',
	'<!-- Waarom deze notities bij elkaar horen,',
	'     in één alinea. -->',
	'',
	'{{cursor}}',
	'',
	'## Notities',
	'',
	'<!-- Eén regel per link.',
	'',
	'     - [[notitie]] wat deze bijdraagt -->',
	'',
].join('\n');

const QUESTION = ['# {{title}}?', '', '## Antwoord nu', '', '<!-- Je huidige antwoord. -->', '', '{{cursor}}', ''].join('\n');

/** A note as Add note makes it from a template. */
function made(template: string, title: string): string {
	return placeCursor(fillTemplate(withoutPrompts(template), title, '2026-09-30')).text;
}

describe('readPrompts', () => {
	it('reads the comment under each heading, on one line', () => {
		expect(readPrompts(DEFINITION)).toEqual({
			title: { level: 1, prompt: null },
			sections: [
				{ text: 'Definitie', prompt: 'Jouw werkdefinitie, in je eigen woorden. Herschrijf hem als hij scherper wordt.' },
				{ text: 'In de literatuur', prompt: 'Eén regel per bron.' },
				{ text: 'Verwant', prompt: 'Begrippen die hiermee samenhangen.' },
			],
		});
	});

	it('reads a prompt under the title, and one with a blank line inside it', () => {
		expect(readPrompts(MOC)).toEqual({
			title: { level: 1, prompt: 'Waarom deze notities bij elkaar horen, in één alinea.' },
			sections: [{ text: 'Notities', prompt: 'Eén regel per link. - [[notitie]] wat deze bijdraagt' }],
		});
	});

	it('knows the title heading by its placeholder, whatever follows it', () => {
		expect(readPrompts(QUESTION).title).toEqual({ level: 1, prompt: null });
	});

	it('skips frontmatter and fenced code, where # is not a heading', () => {
		const template = ['---', '# a yaml comment', '---', '```sh', '# a shell comment', '```', '## Echt', ''].join('\n');
		expect(readPrompts(template).sections).toEqual([{ text: 'Echt', prompt: null }]);
	});

	it('takes only a comment that comes first, on lines of its own, with words in it', () => {
		const later = ['## A', '', 'Tekst.', '', '<!-- te laat -->'].join('\n');
		const inline = ['## A', '', '<!-- deel van --> de tekst'].join('\n');
		const empty = ['## A', '', '<!-- -->'].join('\n');
		for (const template of [later, inline, empty]) {
			expect(readPrompts(template).sections).toEqual([{ text: 'A', prompt: null }]);
		}
	});
});

describe('withoutPrompts', () => {
	it('takes the prompts out, giving an empty section a line of its own between blank lines', () => {
		expect(withoutPrompts(DEFINITION)).toBe(
			[
				'---',
				'tags:',
				'  - source/own',
				'  - type/living',
				'---',
				'',
				'# {{title}}',
				'',
				'## Definitie',
				'',
				'{{cursor}}',
				'',
				'## In de literatuur',
				'',
				'',
				'',
				'## Verwant',
				'',
				'',
				'',
			].join('\n'),
		);
	});

	it('leaves an empty section looking like a written one: heading, blank, the prompt line, blank', () => {
		expect(withoutPrompts(['## A', '', '<!-- vraag -->', '', '## B', ''].join('\n'))).toBe('## A\n\n\n\n## B\n');
	});

	it('keeps a blank line when the prompt sat right under its heading', () => {
		expect(withoutPrompts(['## A', '<!-- vraag -->', '', 'Tekst.'].join('\n'))).toBe('## A\n\nTekst.');
	});

	it('keeps every comment that is not a prompt', () => {
		const template = ['## A', '', 'Tekst.', '', '<!-- blijft -->', ''].join('\n');
		expect(withoutPrompts(template)).toBe(template);
	});
});

describe('ghostsFor', () => {
	const templates = [readPrompts(DEFINITION), readPrompts(MOC), readPrompts(QUESTION)];

	it('draws each prompt on the empty line under its heading, the cursor line first', () => {
		const note = made(DEFINITION, 'Begrip');
		expect(note.split('\n')[10]).toBe('');
		expect(ghostsFor(note, templates)).toEqual([
			{ line: 10, text: 'Jouw werkdefinitie, in je eigen woorden. Herschrijf hem als hij scherper wordt.' },
			{ line: 14, text: 'Eén regel per bron.' },
			{ line: 18, text: 'Begrippen die hiermee samenhangen.' },
		]);
	});

	it('finds the title heading by its level, whatever the note is called', () => {
		expect(ghostsFor(made(MOC, 'Onderzoeksvragen'), templates)).toEqual([
			{ line: 7, text: 'Waarom deze notities bij elkaar horen, in één alinea.' },
			{ line: 11, text: 'Eén regel per link. - [[notitie]] wat deze bijdraagt' },
		]);
	});

	it('stops asking once something is written under the heading', () => {
		const lines = made(DEFINITION, 'Begrip').split('\n');
		lines[10] = 'Een eerste poging.';
		expect(ghostsFor(lines.join('\n'), templates).map((ghost) => ghost.text)).toEqual([
			'Eén regel per bron.',
			'Begrippen die hiermee samenhangen.',
		]);
	});

	it('asks nothing of a note that has not got every heading of a template', () => {
		expect(ghostsFor(['# Vergadering', '', '## Definitie', '', '## Notes', ''].join('\n'), templates)).toEqual([]);
	});

	it('picks the template with the most headings when several fit', () => {
		const narrow = readPrompts(['## A', '', '<!-- smal -->', ''].join('\n'));
		const wide = readPrompts(['## A', '', '<!-- breed -->', '', '## B', ''].join('\n'));
		expect(ghostsFor(['## A', '', '## B', ''].join('\n'), [narrow, wide])).toEqual([{ line: 1, text: 'breed' }]);
	});

	it('matches headings whatever their case', () => {
		expect(ghostsFor(['# X', '', '## notities', ''].join('\n'), templates)).toEqual([
			{ line: 1, text: 'Waarom deze notities bij elkaar horen, in één alinea.' },
			{ line: 3, text: 'Eén regel per link. - [[notitie]] wat deze bijdraagt' },
		]);
	});

	it('recognises nothing by a template with only a title', () => {
		const titleOnly = readPrompts(['# {{title}}', '', '<!-- alleen de titel -->', ''].join('\n'));
		expect(ghostsFor(['# Wat dan ook', '', ''].join('\n'), [titleOnly])).toEqual([]);
	});

	it('counts a deeper heading of the note itself as written in the section above it', () => {
		const note = ['# X', '', 'Waarom.', '', '## Notities', '', '### Een stap', '', '- [[a]]: b', ''].join('\n');
		expect(ghostsFor(note, templates)).toEqual([]);
	});

	it('still ends the title section at the next heading of the template, whatever its level', () => {
		const note = ['# X', '', '', '', '## Notities', '', '### Een stap', ''].join('\n');
		expect(ghostsFor(note, templates)).toEqual([{ line: 2, text: 'Waarom deze notities bij elkaar horen, in één alinea.' }]);
	});

	it('ends a section at a heading of its own level, even one the template has not got', () => {
		const note = ['# X', '', 'Waarom.', '', '## Notities', '', '## Eigen kopje', '', 'Tekst.', ''].join('\n');
		expect(ghostsFor(note, templates)).toEqual([{ line: 5, text: 'Eén regel per link. - [[notitie]] wat deze bijdraagt' }]);
	});

	it('draws nothing where a heading has no empty line under it', () => {
		expect(ghostsFor(['# X', '## Notities'].join('\n'), templates)).toEqual([]);
	});
});

describe('noteComments', () => {
	const templates = [readPrompts(DEFINITION), readPrompts(MOC), readPrompts(QUESTION)];
	/** A note as Add note makes it with Write prompts into notes on: the template, comments kept. */
	const kept = (template: string, title: string) => placeCursor(fillTemplate(template, title, '2026-09-30')).text;

	it('finds each prompt a new note has kept, every section still empty', () => {
		const found = noteComments(kept(MOC, 'Onderzoeksvragen'), templates);
		expect(found.map(({ text, written }) => ({ text, written }))).toEqual([
			{ text: 'Waarom deze notities bij elkaar horen, in één alinea.', written: false },
			{ text: 'Eén regel per link. - [[notitie]] wat deze bijdraagt', written: false },
		]);
	});

	it('counts what is written under the comment, never the comment itself', () => {
		const note = ['# X', '', '<!-- Waarom? -->', '', 'Omdat.', '', '## Notities', '', '<!-- Een regel per link. -->', ''].join('\n');
		expect(noteComments(note, templates)).toEqual([
			{ start: 2, end: 2, text: 'Waarom?', written: true, blankAfter: true, blankBefore: true },
			{ start: 8, end: 8, text: 'Een regel per link.', written: false, blankAfter: true, blankBefore: true },
		]);
	});

	it('reads a comment over several lines, and words changed in the note', () => {
		const note = ['# X', '', '## Notities', '<!-- Mijn eigen', '     vraag -->', '- [[a]]'].join('\n');
		expect(noteComments(note, templates)).toEqual([
			{ start: 3, end: 4, text: 'Mijn eigen vraag', written: true, blankAfter: false, blankBefore: false },
		]);
	});

	it('leaves a comment alone under a heading the template asks nothing under', () => {
		const titleless = readPrompts(['# {{title}}', '', '## A', '', '<!-- vraag -->', '', '## B', ''].join('\n'));
		const note = ['# X', '', '## A', '', '<!-- vraag -->', '', '## B', '', '<!-- mijn eigen -->', ''].join('\n');
		expect(noteComments(note, [titleless]).map((comment) => comment.text)).toEqual(['vraag']);
	});

	it('finds nothing in a note no template fits', () => {
		expect(noteComments(['# X', '', '<!-- iets -->', ''].join('\n'), templates)).toEqual([]);
	});

	describe('under the title of a note whose template has no other heading', () => {
		const IDEA = ['# {{title}}', '', '<!-- One idea, in your own words. -->', '', '{{cursor}}', ''].join('\n');
		const withIdea = [...templates, readPrompts(IDEA)];

		it('finds the prompt the template wrote there, by its words', () => {
			expect(noteComments(kept(IDEA, 'A seal says where, not whether'), withIdea)).toEqual([
				{ start: 2, end: 2, text: 'One idea, in your own words.', written: false, blankAfter: true, blankBefore: true },
			]);
		});

		it('counts the section as written once something is under it', () => {
			const note = ['# A seal', '', '<!-- One idea, in your own words. -->', '', 'It names an origin.', ''].join('\n');
			expect(noteComments(note, withIdea).map(({ text, written }) => ({ text, written }))).toEqual([
				{ text: 'One idea, in your own words.', written: true },
			]);
		});

		it("leaves a comment alone that isn't the template's, word for word", () => {
			const note = ['# A seal', '', '<!-- Check this with Hanna. -->', '', 'It names an origin.', ''].join('\n');
			expect(noteComments(note, withIdea)).toEqual([]);
		});

		it('leaves a comment alone that is not the first thing under the title', () => {
			const note = ['# A seal', '', 'It names an origin.', '', '<!-- One idea, in your own words. -->', ''].join('\n');
			expect(noteComments(note, withIdea)).toEqual([]);
		});

		it('finds nothing when the template asks nothing under its title', () => {
			const plain = readPrompts(['# {{title}}', '', '{{cursor}}', ''].join('\n'));
			expect(noteComments(['# X', '', '<!-- iets -->', ''].join('\n'), [plain])).toEqual([]);
		});
	});
});

describe('titleHeading', () => {
	it('is the text of the first heading carrying {{title}}', () => {
		expect(titleHeading('# Intro\n\n# {{title}} {{date}}\n\n## Notes\n')).toBe('{{title}} {{date}}');
	});

	it('is null without one, and skips frontmatter', () => {
		expect(titleHeading('# Intro\n')).toBeNull();
		expect(titleHeading('---\n# {{title}}: x\n---\n')).toBeNull();
	});
});

describe('rightUnderHeading', () => {
	// A note ends on one line break, so its last section has one empty line.
	it('is true for the empty line right under a heading', () => {
		expect(rightUnderHeading(['## A', '', '', '## B', ''], 4)).toBe(true);
	});

	it('is false under the blank line that separates a prompt from its heading', () => {
		expect(rightUnderHeading(['## A', '', '', '## B', ''], 2)).toBe(false);
	});

	it('is false on the first line, which has no heading above it', () => {
		expect(rightUnderHeading(['', '## A'], 0)).toBe(false);
	});
});
