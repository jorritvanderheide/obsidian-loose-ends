import { describe, expect, it } from 'vitest';
import { cleanFolder, notePath, pickProblem, titleMessage, titleProblem } from '../src/core/note';

const nothingExists = () => false;

describe('notePath', () => {
	it('puts a note in the folder', () => {
		expect(notePath('Notes', 'Hanna')).toBe('Notes/Hanna.md');
	});

	it('puts a note at the root when no folder is set', () => {
		expect(notePath('', 'Hanna')).toBe('Hanna.md');
	});

	it('tolerates slashes around the folder', () => {
		expect(notePath('/Notes/', 'Hanna')).toBe('Notes/Hanna.md');
	});
});

describe('titleProblem', () => {
	it('accepts a plain title', () => {
		expect(titleProblem('Hanna', 'Notes', nothingExists)).toBeNull();
	});

	it('rejects an empty or blank title', () => {
		expect(titleProblem('', 'Notes', nothingExists)).toBe('empty');
		expect(titleProblem('   ', 'Notes', nothingExists)).toBe('empty');
	});

	it('rejects characters a file name cannot hold', () => {
		expect(titleProblem('a/b', 'Notes', nothingExists)).toBe('illegal');
		expect(titleProblem('a:b', 'Notes', nothingExists)).toBe('illegal');
	});

	// Obsidian makes the file, but a link to it breaks: `[[C#]]` points at a
	// heading in a note called C, and `[[a]b]]` ends at the first bracket.
	it('rejects characters a link to the note cannot hold', () => {
		for (const name of ['C#', 'a^b', 'a[b', 'a]b']) {
			expect(titleProblem(name, 'Notes', nothingExists)).toBe('illegal');
		}
		expect(titleProblem('Bart & Hanna (draft)', 'Notes', nothingExists)).toBeNull();
	});

	it('rejects a title already taken, checked at the path it would get', () => {
		const exists = (path: string) => path === 'Notes/Hanna.md';
		expect(titleProblem('Hanna', 'Notes', exists)).toBe('exists');
		expect(titleProblem('Hanna', 'Other', exists)).toBeNull();
	});

	it('has a message for every problem it can report', () => {
		for (const problem of ['empty', 'illegal', 'exists'] as const) {
			expect(titleMessage(problem).length).toBeGreaterThan(0);
		}
	});
});

describe('cleanFolder', () => {
	it('trims slashes and space', () => {
		expect(cleanFolder('  /Notes/  ')).toBe('Notes');
		expect(cleanFolder('/')).toBe('');
	});

	// The way Obsidian's normalizePath reads a path, so a folder typed like
	// this is the one Obsidian finds, and every check agrees on it.
	it('reads doubled slashes and backslashes as one slash', () => {
		expect(cleanFolder('Notes//Daily')).toBe('Notes/Daily');
		expect(cleanFolder('Notes\\Daily\\')).toBe('Notes/Daily');
	});
});

describe('pickProblem', () => {
	it('checks the name the note will get', () => {
		const exists = (path: string) => path === 'Notes/Hanna 2026-09-30.md';
		expect(pickProblem('Hanna', 'Hanna 2026-09-30', 'Notes', exists)).toBe('exists');
		expect(pickProblem('Hanna', 'Hanna 2026-10-01', 'Notes', exists)).toBeNull();
	});

	// A dated template would otherwise make a note named only after the day.
	it('refuses an empty field as empty, whatever the name would be', () => {
		expect(pickProblem('  ', '2026-09-30', 'Notes', nothingExists)).toBe('empty');
	});
});
