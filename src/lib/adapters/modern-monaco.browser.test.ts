import { Workspace } from 'modern-monaco/workspace';
import { describe, expect, test } from 'vitest';
import { modernMonacoFS } from './modern-monaco.js';

const bytes = (text: string) => new TextEncoder().encode(text);

let n = 0;
/** The adapter over a real workspace, which lives in IndexedDB. */
async function workspace(...paths: string[]) {
	const { fs: raw } = new Workspace({ name: `test-${Date.now()}-${n++}` });
	for (const path of paths) {
		const dir = path.slice(0, path.lastIndexOf('/'));
		if (dir) await raw.createDirectory(dir);
		await raw.writeFile(path, path);
	}
	const fs = modernMonacoFS(raw);
	return {
		fs,
		raw,
		names: async (dir: string) => (await fs.list(dir)).map((e) => e.name).sort(),
		text: async (path: string) => new TextDecoder().decode(await fs.read!(path))
	};
}

describe('modernMonacoFS over a real workspace', () => {
	test('deleting a folder leaves siblings whose names start with its name', async () => {
		const { fs, names } = await workspace('/app/deep/a.ts', '/app/b.ts', '/app.css', '/app2/c.ts');
		await fs.remove!('/app');
		expect(await names('/')).toEqual(['app.css', 'app2']);
		expect(await names('/app2')).toEqual(['c.ts']);
		await expect(fs.list('/app')).rejects.toThrow();
	});

	test('a watcher hears of a deleted folder only once all of it is gone', async () => {
		const { fs, raw } = await workspace('/app/deep/a.ts', '/app/b.ts', '/other/app.ts');
		const left: Promise<string[]>[] = [];
		fs.watch!('/', () => left.push(raw.readDirectory('/').then((all) => all.map(([n]) => n))));
		await fs.remove!('/app');
		expect(left.length).toBeGreaterThan(0);
		for (const names of await Promise.all(left)) expect(names).toEqual(['other']);
	});

	test('deletes a single file', async () => {
		const { fs, names } = await workspace('/a.ts', '/a.ts.bak');
		await fs.remove!('/a.ts');
		expect(await names('/')).toEqual(['a.ts.bak']);
	});

	test('lists names as typed, not percent-encoded, and finds them again', async () => {
		const path = '/my notes/zażółć [1].md';
		const { fs, names, text } = await workspace(path);
		expect(await names('/')).toEqual(['my notes']);
		expect(await fs.list('/my notes')).toMatchObject([
			{ name: 'zażółć [1].md', path, size: bytes(path).length }
		]);
		expect(await text(path)).toBe(path);
	});

	test.each(['what?', 'a%20b', '100%', 'a\\b', 'end ', 'C#.md'])(
		'a file named "%s" keeps its name and replaces nothing',
		async (name) => {
			const { fs, names, text } = await workspace('/what', '/a b', '/end', '/C');
			await fs.write!(`/${name}`, bytes('new'));
			expect(await names('/')).toEqual(['C', 'a b', 'end', 'what', name].sort());
			expect(await text(`/${name}`)).toBe('new');
			expect(await text('/what')).toBe('/what');
			await fs.move!(`/${name}`, '/moved');
			await fs.remove!('/moved');
			expect(await names('/')).toEqual(['C', 'a b', 'end', 'what']);
		}
	);

	test('refuses to move a folder into itself', async () => {
		const { fs, names } = await workspace('/app/a.ts');
		await expect(fs.move!('/app', '/app/inner')).rejects.toThrow();
		expect(await names('/app')).toEqual(['a.ts']);
	});
});
