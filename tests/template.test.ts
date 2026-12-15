import { describe, expect, it } from 'vitest';
import {
	dateIn,
	datesName,
	fillTemplate,
	isoDate,
	isTemplate,
	makeNote,
	placeCursor,
	STARTER_TEMPLATE,
	starterPath,
	templateChoices,
	templateOrder,
	templateName,
} from '../src/core/template';

describe('isTemplate', () => {
	it('is a markdown file directly in the template folder', () => {
		expect(isTemplate('Templates/Notes/MOC.md', 'Templates/Notes')).toBe(true);
		expect(isTemplate('Templates/Notes/MOC.md', 'Templates/Notes/')).toBe(true);
		expect(isTemplate('Templates/Notes/MOC.md', 'Templates//Notes')).toBe(true);
	});

	// Obsidian reads `Foo.MD` as a markdown file, and 1.6.2 offered it.
	it('is one whose extension is in capitals', () => {
		expect(isTemplate('Templates/Notes/MOC.MD', 'Templates/Notes')).toBe(true);
	});

	it('is not one in a subfolder, in another folder, or of another kind', () => {
		expect(isTemplate('Templates/Notes/Old/MOC.md', 'Templates/Notes')).toBe(false);
		expect(isTemplate('Templates/NotesExtra/MOC.md', 'Templates/Notes')).toBe(false);
		expect(isTemplate('Notes/MOC.md', 'Templates/Notes')).toBe(false);
		expect(isTemplate('Templates/Notes/Diagram.canvas', 'Templates/Notes')).toBe(false);
	});

	it('is nothing when there is no template folder', () => {
		expect(isTemplate('MOC.md', '')).toBe(false);
	});
});

describe('fillTemplate', () => {
	it('puts the title in', () => {
		expect(fillTemplate('# {{title}}', 'Hanna', '2026-09-30')).toBe('# Hanna');
	});

	it('does not mind case or spacing', () => {
		expect(fillTemplate('{{TITLE}} {{ title }}', 'X', '2026-09-30')).toBe('X X');
	});

	it('replaces every occurrence', () => {
		expect(fillTemplate('{{title}}/{{title}}', 'X', '2026-09-30')).toBe('X/X');
	});

	it('leaves a template naming no placeholder alone', () => {
		expect(fillTemplate('---\ntags:\n  - type/living\n---\n', 'X', '2026-09-30')).toBe('---\ntags:\n  - type/living\n---\n');
	});
});

describe('templateName', () => {
	it('is the basename without the extension', () => {
		expect(templateName('Templates/Notes/MOC.md')).toBe('MOC');
		expect(templateName('MOC.md')).toBe('MOC');
	});
});

describe('placeCursor', () => {
	it('takes the placeholder out and counts from the end', () => {
		expect(placeCursor('# A\n\n{{cursor}}\n\n## B\n')).toEqual({ text: '# A\n\n\n\n## B\n', fromEnd: 7 });
	});

	it('does not mind case or spacing', () => {
		expect(placeCursor('a{{ Cursor }}b')).toEqual({ text: 'ab', fromEnd: 1 });
	});

	it('uses the first and removes the rest', () => {
		expect(placeCursor('a{{cursor}}b{{cursor}}c')).toEqual({ text: 'abc', fromEnd: 2 });
	});

	it('survives a frontmatter change above it', () => {
		const { text, fromEnd } = placeCursor('---\ntags: []\n---\nX{{cursor}}Y');
		const edited = `---\ntags:\n  - status/unfiled\n---\n${text.slice(text.indexOf('X'))}`;
		expect(edited.slice(edited.length - (fromEnd ?? 0))).toBe('Y');
	});

	it('is null without a placeholder', () => {
		expect(placeCursor('plain')).toEqual({ text: 'plain', fromEnd: null });
	});
});

describe('STARTER_TEMPLATE', () => {
	it('opens under the heading, a blank line down', () => {
		const { text, fromEnd } = placeCursor(fillTemplate(STARTER_TEMPLATE.text, 'Hanna', '2026-09-30'));
		expect(text).toBe('\n# Hanna\n\n');
		expect(fromEnd).toBe(0);
	});
});

describe('fillTemplate and {{date}}', () => {
	it('puts the date in, whatever the case and spacing', () => {
		expect(fillTemplate('date: {{date}}\n{{ DATE }}', 'X', '2026-09-30')).toBe('date: 2026-09-30\n2026-09-30');
	});
});

describe('isoDate', () => {
	it('writes a day as YYYY-MM-DD in local time, padded', () => {
		expect(isoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
		expect(isoDate(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
	});
});

describe('dateIn', () => {
	it('finds a date standing on its own in a name', () => {
		expect(dateIn('Hanna 2026-10-07')).toBe('2026-10-07');
		expect(dateIn('2026-10-07 Hanna')).toBe('2026-10-07');
	});

	it('finds nothing in a name without one, or in a longer run of digits', () => {
		expect(dateIn('Hanna')).toBeNull();
		expect(dateIn('Month 2026-10')).toBeNull();
		expect(dateIn('Build 12026-10-07')).toBeNull();
		expect(dateIn('v2026-10-07-1')).toBeNull();
	});
});

describe('datesName', () => {
	it('is true when the title heading carries {{date}}', () => {
		expect(datesName('# {{title}} {{date}}\n')).toBe(true);
		expect(datesName('---\ntags:\n  - type/record\n---\n\n# {{ Title }} {{ Date }}\n')).toBe(true);
	});

	it('is false for a title heading without it, or a date elsewhere', () => {
		expect(datesName('# {{title}}\n\ndate: {{date}}\n')).toBe(false);
		expect(datesName('# Notes {{date}}\n')).toBe(false);
		expect(datesName('no headings at all')).toBe(false);
	});

	it('is not fooled by a heading-like line in frontmatter or a code fence', () => {
		expect(datesName('---\n# {{title}} {{date}}: x\n---\n\n# {{title}}\n')).toBe(false);
		expect(datesName('```\n# {{title}} {{date}}\n```\n\n# {{title}}\n')).toBe(false);
	});
});

describe('makeNote', () => {
	const meeting = '---\ntags:\n  - type/record\n---\n\n# {{title}} {{date}}\n\n{{cursor}}\n';

	it('dates the name when the title heading asks for it', () => {
		const note = makeNote(meeting, 'Hanna', '2026-09-30');
		expect(note.name).toBe('Hanna 2026-09-30');
		expect(note.text).toContain('# Hanna 2026-09-30\n');
	});

	it('uses a typed date instead of today, without writing it twice', () => {
		const note = makeNote(meeting, 'Hanna 2026-10-07', '2026-09-30');
		expect(note.name).toBe('Hanna 2026-10-07');
		expect(note.text).toContain('# Hanna 2026-10-07\n');
	});

	it('keeps the typed name for a template that does not date it', () => {
		const note = makeNote('# {{title}}\n\ncreated {{date}}\n', 'Hanna 2026-10-07', '2026-09-30');
		expect(note.name).toBe('Hanna 2026-10-07');
		expect(note.text).toBe('# Hanna 2026-10-07\n\ncreated 2026-10-07\n');
	});

	it('keeps the typed name, trimmed, for a template with no title heading', () => {
		expect(makeNote('just text {{date}}', '  Hanna  ', '2026-09-30')).toEqual({
			name: 'Hanna',
			text: 'just text 2026-09-30',
		});
	});

	it('leaves a question template named as typed', () => {
		const question = '---\ntitle: "{{title}}?"\n---\n\n# {{title}}?\n';
		expect(makeNote(question, 'Why sign', '2026-09-30').name).toBe('Why sign');
	});
});

describe('names with $ in them', () => {
	it('keeps $ patterns in a typed name literal, in the text and in the name', () => {
		expect(fillTemplate('# {{title}}', 'Budget $& plan', '2026-09-30')).toBe('# Budget $& plan');
		expect(makeNote('# {{title}} {{date}}\n', "Price $' tiers", '2026-09-30').name).toBe("Price $' tiers 2026-09-30");
	});
});

describe('{{date}} with a precision', () => {
	const month = '---\ntags:\n  - type/record\n---\n\n# {{title}} {{date:YYYY-MM}}\n\n{{cursor}}\n';

	it('cuts the same date short, whatever the case and spacing', () => {
		expect(fillTemplate('{{date:YYYY-MM}} {{ date : yyyy }} {{date:YYYY-MM-DD}} {{date}}', 'X', '2026-09-30')).toBe(
			'2026-09 2026 2026-09-30 2026-09-30',
		);
	});

	it('leaves anything else after the colon as it stands', () => {
		expect(fillTemplate('{{date:DD-MM-YYYY}} {{date:}}', 'X', '2026-09-30')).toBe('{{date:DD-MM-YYYY}} {{date:}}');
	});

	it('never writes more of the date than there is', () => {
		expect(fillTemplate('{{date}} {{date:YYYY}}', 'X', '2026-10')).toBe('2026-10 2026');
	});

	it('dates the name to the month', () => {
		expect(datesName(month)).toBe(true);
		const note = makeNote(month, 'Month', '2026-09-30');
		expect(note.name).toBe('Month 2026-09');
		expect(note.text).toContain('# Month 2026-09\n');
	});

	it('takes a typed month, or a typed day cut to its month, instead of today', () => {
		expect(makeNote(month, 'Month 2026-10', '2026-11-02').name).toBe('Month 2026-10');
		expect(makeNote(month, 'Month 2026-10-31', '2026-11-02').name).toBe('Month 2026-10');
	});

	it('reads a typed month only where the heading asks for one', () => {
		expect(dateIn('Budget 2026-10')).toBeNull();
		expect(dateIn('Budget 2026-10', 7)).toBe('2026-10');
		expect(dateIn('Paper DIS 2027', 7)).toBeNull();
		expect(dateIn('Paper DIS 2027', 4)).toBe('2027');
		expect(makeNote('# {{title}} {{date}}\n', 'Budget 2026-10', '2026-09-30').name).toBe('Budget 2026-10 2026-09-30');
	});
});

describe('dateIn, only for a date that is one', () => {
	it('passes over a month or day that does not exist', () => {
		expect(dateIn('Month 2026-13', 7)).toBeNull();
		expect(dateIn('Hanna 2026-02-30')).toBeNull();
		expect(dateIn('Hanna 2028-02-29')).toBe('2028-02-29');
	});

	it('passes over a number that is not a year', () => {
		expect(dateIn('Top 1000 papers', 4)).toBeNull();
		expect(dateIn('ISO 9001 audit', 4)).toBeNull();
		expect(makeNote('# {{title}} {{date:YYYY}}\n', 'Top 1000 papers', '2026-09-30').name).toBe(
			'Top 1000 papers 2026',
		);
	});

	it('keeps looking past one that is not', () => {
		expect(dateIn('Top 1000 papers 2027', 4)).toBe('2027');
		expect(dateIn('Room 2026-13 Month 2026-10', 7)).toBe('2026-10');
	});
});

describe('dateIn, at the start of a name', () => {
	it('finds a date that opens the name, as well as one after a space', () => {
		expect(dateIn('2026-10-07')).toBe('2026-10-07');
		expect(makeNote('# {{title}} {{date}}\n', '2026-10-07 Hanna', '2026-09-30').name).toBe('Hanna 2026-10-07');
	});
});

describe('starterPath', () => {
	it('is Default.md in the template folder', () => {
		expect(starterPath('Templates/')).toBe('Templates/Default.md');
	});
});

describe('templateOrder', () => {
	const recent = ['Templates/Meeting.md'];

	it('is the recent picks while remembering', () => {
		expect(templateOrder({ rememberTemplate: true, templateFolder: 'Templates' }, recent)).toEqual(recent);
	});

	it('puts the starter first when not remembering', () => {
		expect(templateOrder({ rememberTemplate: false, templateFolder: 'Templates/' }, recent)).toEqual([
			'Templates/Default.md',
		]);
	});
});

describe('templateChoices', () => {
	it('offers the templates, and no empty note beside them', () => {
		expect(templateChoices(['Default', 'Meeting'], 'none')).toEqual(['Default', 'Meeting']);
	});

	// Or there would be nothing to pick, and no note could be made.
	it('offers an empty note when there are no templates', () => {
		expect(templateChoices([], 'none')).toEqual(['none']);
	});
});
