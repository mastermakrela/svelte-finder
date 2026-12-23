import type { ComponentProps } from 'svelte';
import { describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Finder from './Finder.svelte';
import { memoryFS, type MemoryTree } from './adapters/memory.js';
import type { FinderEntry } from './fs.js';

const TREE: MemoryTree = { docs: { 'x.md': 'x' }, 'a.txt': 'a', 'b.txt': 'b', 'c.txt': 'c' };
const SEVEN: MemoryTree = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`${n}.txt`, '']));
const GOTO_SHORTCUT = '{Control>}{Shift>}g{/Shift}{/Control}';

async function mount(
	props: Partial<ComponentProps<typeof Finder<FinderEntry>>> & { tree?: MemoryTree },
	box: { width?: string; dir?: 'rtl' } = {}
) {
	const { tree = TREE, ...rest } = props;
	const screen = await render(Finder, { fs: memoryFS(tree), ...rest });
	screen.container.style.width = box.width ?? '900px';
	screen.container.style.height = '600px';
	if (box.dir) screen.container.dir = box.dir;
	const root = screen.container.querySelector<HTMLElement>('[data-view]');
	if (!root) throw new Error('Finder did not render');
	const entry = async (path: string) => {
		await expect.poll(() => root.querySelector(`[data-path="${path}"]`)).toBeTruthy();
		// a list row carries data-path; the link or button inside it is what takes focus
		const el = root.querySelector<HTMLElement>(
			`:is(a, button)[data-path="${path}"], [data-path="${path}"] :is(a, button)`
		);
		if (!el) throw new Error(path);
		return el;
	};
	const selected = (path: string) =>
		root.querySelector<HTMLElement>(`[data-path="${path}"]`)?.dataset.selected;
	return { screen, root, entry, selected };
}

const focused = () => document.activeElement?.closest<HTMLElement>('[data-path]')?.dataset.path;

async function press(keys: string) {
	await userEvent.keyboard(keys);
	return focused();
}

describe('arrow keys move focus between entries', () => {
	test('list: Down and Up walk the entries in order and stop at the ends', async () => {
		const { entry } = await mount({ view: 'list' });
		(await entry('/docs')).focus();
		expect(await press('{ArrowDown}')).toBe('/a.txt');
		expect(await press('{ArrowDown}')).toBe('/b.txt');
		expect(await press('{ArrowDown}')).toBe('/c.txt');
		expect(await press('{ArrowDown}')).toBe('/c.txt');
		expect(await press('{ArrowUp}')).toBe('/b.txt');
		expect(await press('{ArrowUp}')).toBe('/a.txt');
		expect(await press('{ArrowUp}')).toBe('/docs');
		expect(await press('{ArrowUp}')).toBe('/docs');
	});

	// 480px leaves room for three 8.5rem tiles per row
	const PER_ROW = 3;
	const tile = (i: number) => `/${i + 1}.txt`;

	test('icons: Left and Right move by one entry, Up and Down by a row', async () => {
		const { entry } = await mount({ view: 'icons', tree: SEVEN }, { width: '480px' });
		(await entry(tile(0))).focus();
		expect(await press('{ArrowRight}')).toBe(tile(1));
		expect(await press('{ArrowDown}')).toBe(tile(1 + PER_ROW));
		expect(await press('{ArrowLeft}')).toBe(tile(PER_ROW));
		expect(await press('{ArrowUp}')).toBe(tile(0));
		expect(await press('{ArrowLeft}')).toBe(tile(0));
	});

	test('icons under dir="rtl": Left goes to the next entry, Right to the previous', async () => {
		const { entry } = await mount({ view: 'icons', tree: SEVEN }, { width: '480px', dir: 'rtl' });
		(await entry(tile(0))).focus();
		expect(await press('{ArrowLeft}')).toBe(tile(1));
		expect(await press('{ArrowLeft}')).toBe(tile(2));
		expect(await press('{ArrowRight}')).toBe(tile(1));
		expect(await press('{ArrowDown}')).toBe(tile(1 + PER_ROW));
	});

	test('columns: Right and Left cross to the neighbouring column', async () => {
		const { entry } = await mount({
			view: 'columns',
			path: '/src',
			tree: { src: { 'a.ts': '', 'b.ts': '' }, 'z.md': '' }
		});
		(await entry('/src')).focus();
		expect(await press('{ArrowRight}')).toBe('/src/a.ts');
		expect(await press('{ArrowDown}')).toBe('/src/b.ts');
		expect(await press('{ArrowLeft}')).toBe('/z.md');
		expect(await press('{ArrowUp}')).toBe('/src');
	});

	test('search results: Down walks the matches', async () => {
		const { screen, root, entry } = await mount({ view: 'icons' });
		await screen.getByRole('searchbox', { name: 'Search all files' }).fill('txt');
		await expect.poll(() => root.querySelectorAll('[data-path]').length).toBe(3);
		const matches = [...root.querySelectorAll<HTMLElement>('[data-path]')].map(
			(m) => m.dataset.path
		);
		(await entry(matches[0] ?? '')).focus();
		expect(await press('{ArrowDown}')).toBe(matches[1]);
		expect(await press('{ArrowDown}')).toBe(matches[2]);
		expect(await press('{ArrowUp}')).toBe(matches[1]);
	});

	test('the selection stays where it was', async () => {
		const { entry, selected } = await mount({ view: 'list' });
		await userEvent.click(await entry('/a.txt'));
		await expect.poll(() => selected('/a.txt')).toBe('true');
		expect(await press('{ArrowDown}')).toBe('/b.txt');
		expect(selected('/a.txt')).toBe('true');
		expect(selected('/b.txt')).toBe('false');
	});

	test('an arrow with Shift, Alt, Ctrl or Meta is left alone', async () => {
		const { entry } = await mount({ view: 'list' });
		(await entry('/a.txt')).focus();
		for (const key of ['Shift', 'Alt', 'Control', 'Meta']) {
			expect(await press(`{${key}>}{ArrowDown}{/${key}}`), key).toBe('/a.txt');
			expect(await press(`{${key}>}{ArrowUp}{/${key}}`), key).toBe('/a.txt');
		}
		expect(await press('{ArrowDown}')).toBe('/b.txt');
	});

	test('link entries move focus too', async () => {
		const { entry } = await mount({ view: 'list', href: (e) => `#${e.path}` });
		const first = await entry('/a.txt');
		expect(first.tagName).toBe('A');
		first.focus();
		expect(await press('{ArrowDown}')).toBe('/b.txt');
		expect(document.activeElement?.tagName).toBe('A');
	});
});

describe('focus stays in the Finder when navigating removes or disables the focused element', () => {
	async function expectFocusOnRoot(screen: Awaited<ReturnType<typeof mount>>['screen']) {
		const root = screen.container.querySelector<HTMLElement>('[data-view]');
		if (!root) throw new Error('Finder did not render');
		await expect.element(page.elementLocator(root)).toHaveFocus();
		await userEvent.keyboard(GOTO_SHORTCUT);
		await expect.element(screen.getByRole('combobox', { name: 'Go to folder' })).toBeVisible();
	}

	test('Enter on a folder', async () => {
		const { screen, entry } = await mount({ view: 'list' });
		(await entry('/docs')).focus();
		await userEvent.keyboard('{Enter}');
		await entry('/docs/x.md');
		await expectFocusOnRoot(screen);
	});

	test('a breadcrumb', async () => {
		const { screen, entry } = await mount({ view: 'list', path: '/docs' });
		await entry('/docs/x.md');
		await screen
			.getByRole('navigation', { name: 'Folder path' })
			.getByRole('button', { name: '/', exact: true })
			.click();
		await entry('/a.txt');
		await expectFocusOnRoot(screen);
	});

	test('Back until it disables itself', async () => {
		const { screen, entry } = await mount({ view: 'list' });
		(await entry('/docs')).focus();
		await userEvent.keyboard('{Enter}');
		await entry('/docs/x.md');
		const back = screen.getByRole('button', { name: 'Back' });
		await back.click();
		await entry('/a.txt');
		await expect.element(back).toBeDisabled();
		await expectFocusOnRoot(screen);
	});

	test.each([0, 150])('Go to folder (fs lists after %ims)', async (delay) => {
		const fs = memoryFS(TREE);
		const slow: typeof fs = {
			...fs,
			list: (path) => new Promise((done) => setTimeout(() => done(fs.list(path)), delay))
		};
		const { screen, entry } = await mount({ view: 'list', fs: slow });
		(await entry('/a.txt')).focus();
		await userEvent.keyboard(GOTO_SHORTCUT);
		await screen.getByRole('combobox', { name: 'Go to folder' }).fill('/docs/');
		await userEvent.keyboard('{Enter}');
		await entry('/docs/x.md');
		await expectFocusOnRoot(screen);
	});
});

describe('Go to folder', () => {
	async function openGoTo() {
		const { screen, entry, selected } = await mount({ view: 'list' });
		await entry('/a.txt');
		await screen.getByRole('button', { name: 'Go to folder' }).click();
		const combobox = screen.getByRole('combobox', { name: 'Go to folder', exact: true });
		await expect.element(combobox).toBeVisible();
		const input = combobox.element();
		const dialog = input.closest('dialog');
		if (!(input instanceof HTMLInputElement) || !dialog) throw new Error('no Go to folder dialog');
		const compose = (key: string) =>
			input.dispatchEvent(
				new KeyboardEvent('keydown', { key, isComposing: true, bubbles: true, cancelable: true })
			);
		return { screen, combobox, dialog, selected, compose };
	}

	test('the combobox is named "Go to folder"', async () => {
		const { combobox } = await openGoTo();
		await expect.element(combobox).toHaveAccessibleName('Go to folder');
	});

	test('arrows are ignored while an input method is composing', async () => {
		const { screen, compose } = await openGoTo();
		const options = screen.getByRole('option');
		await expect.poll(() => options.elements().length).toBe(4);
		compose('ArrowDown');
		compose('ArrowDown');
		await userEvent.keyboard('{ArrowDown}');
		await expect.element(options.nth(0)).toHaveAttribute('aria-selected', 'true');
		await expect.element(options.nth(2)).toHaveAttribute('aria-selected', 'false');
	});

	test('Enter is ignored while an input method is composing', async () => {
		const { combobox, dialog, selected, compose } = await openGoTo();
		await combobox.fill('/a');
		await expect.element(combobox).toHaveAttribute('aria-expanded', 'true');
		compose('Enter');
		expect(dialog.open).toBe(true);
		await userEvent.keyboard('{Enter}');
		expect(dialog.open).toBe(false);
		await expect.poll(() => selected('/a.txt')).toBe('true');
	});
});

test('each column resize handle controls its own column', async () => {
	const { screen, root } = await mount({
		view: 'columns',
		path: '/src',
		tree: { src: { 'a.ts': '' } }
	});
	await expect.poll(() => root.querySelectorAll('[role="separator"]').length).toBe(2);
	const handles = [...root.querySelectorAll('[role="separator"]')];
	const columns = [
		screen.getByRole('group', { name: '/', exact: true }).element(),
		screen.getByRole('group', { name: 'Folder /src', exact: true }).element()
	];
	handles.forEach((handle, i) => {
		const controls = handle.getAttribute('aria-controls');
		expect(controls).toBeTruthy();
		expect(document.getElementById(controls ?? '')).toBe(columns[i]);
	});
	expect(new Set(columns.map((c) => c.id)).size).toBe(2);
});

test('a right-click reports the folder under the pointer without opening it', async () => {
	const calls: string[] = [];
	const { screen, entry } = await mount({
		view: 'columns',
		path: '/docs',
		onfoldercontextmenu: (folder) => calls.push(folder)
	});
	const docs = screen.getByRole('group', { name: 'Folder /docs', exact: true });
	await expect.element(docs).toBeInTheDocument();
	await userEvent.click(await entry('/a.txt'), { button: 'right' });
	await userEvent.click(docs, { button: 'right' });
	expect(calls).toEqual(['/', '/docs']);
	await expect.element(docs).toBeInTheDocument();
});

test('outside the columns view a right-click reports the open folder', async () => {
	const calls: string[] = [];
	const { entry } = await mount({
		view: 'list',
		path: '/docs',
		onfoldercontextmenu: (folder) => calls.push(folder)
	});
	await userEvent.click(await entry('/docs/x.md'), { button: 'right' });
	expect(calls).toEqual(['/docs']);
});

test('a folder opened from a resized column is as wide as it', async () => {
	const { screen, entry } = await mount({ view: 'columns', tree: { src: { 'a.ts': '' } } });
	const first = screen.getByRole('group', { name: '/', exact: true }).element();
	const handle = first.querySelector<HTMLElement>('[role="separator"]');
	if (!handle) throw new Error('no handle');
	const before = first.getBoundingClientRect().width;
	handle.focus();
	await userEvent.keyboard('{ArrowRight}{ArrowRight}');
	await expect.poll(() => first.getBoundingClientRect().width).toBeGreaterThan(before);
	await userEvent.click(await entry('/src'));
	const second = screen.getByRole('group', { name: 'Folder /src', exact: true });
	await expect.element(second).toBeInTheDocument();
	expect(second.element().getBoundingClientRect().width).toBe(first.getBoundingClientRect().width);
});

describe('context menu', () => {
	const items = () =>
		[...document.querySelectorAll('[role="menu"]:popover-open [role="menuitem"]')].map((el) =>
			el.textContent?.trim()
		);

	test('offers what the fs can do, on an entry and on empty space', async () => {
		const { root, entry } = await mount({ view: 'list' });
		await userEvent.click(await entry('/a.txt'), { button: 'right' });
		expect(items()).toEqual(['Rename…', 'Delete…', 'Copy path']);
		await userEvent.keyboard('{Escape}');
		await userEvent.click(await entry('/docs'), { button: 'right' });
		expect(items()).toEqual(['Open', 'Rename…', 'Delete…', 'Copy path']);
		await userEvent.keyboard('{Escape}');
		await userEvent.click(root.querySelector<HTMLElement>(':scope > .body')!, {
			button: 'right',
			position: { x: 600, y: 300 }
		});
		expect(items()).toEqual(['New folder…', 'Upload files…', 'Copy path']);
	});

	test('a read-only fs only offers Open and Copy path', async () => {
		const ro = memoryFS(TREE);
		const screen = await render(Finder, { fs: { list: ro.list }, view: 'list' });
		screen.container.style.height = '400px';
		const docs = screen.getByRole('button', { name: /docs/ });
		await userEvent.click(docs, { button: 'right' });
		expect(items()).toEqual(['Open', 'Copy path']);
	});

	test('a callback that prevents the default replaces it, and menu={false} turns it off', async () => {
		const { entry } = await mount({
			view: 'list',
			onentrycontextmenu: (_, event) => event.preventDefault()
		});
		await userEvent.click(await entry('/a.txt'), { button: 'right' });
		expect(items()).toEqual([]);
		const off = await mount({ view: 'list', menu: false });
		await userEvent.click(await off.entry('/b.txt'), { button: 'right' });
		expect(items()).toEqual([]);
	});

	test('Rename, New folder and Delete change the fs', async () => {
		const { screen, root, entry } = await mount({ view: 'list' });
		await userEvent.click(await entry('/a.txt'), { button: 'right' });
		await userEvent.click(screen.getByRole('menuitem', { name: 'Rename…' }));
		const name = screen.getByRole('textbox', { name: 'Rename "a.txt"' });
		await expect.element(name).toHaveValue('a.txt');
		await userEvent.fill(name, 'b.txt');
		await userEvent.keyboard('{Enter}');
		await expect.element(screen.getByText('The name "b.txt" is already taken.')).toBeVisible();
		await userEvent.fill(name, 'z.txt');
		await userEvent.keyboard('{Enter}');
		await entry('/z.txt');

		await userEvent.click(root.querySelector<HTMLElement>(':scope > .body')!, {
			button: 'right',
			position: { x: 600, y: 300 }
		});
		await userEvent.click(screen.getByRole('menuitem', { name: 'New folder…' }));
		await expect
			.element(screen.getByRole('textbox', { name: 'New folder' }))
			.toHaveValue('untitled folder');
		await userEvent.keyboard('{Enter}');
		await entry('/untitled folder');

		await userEvent.click(await entry('/docs'), { button: 'right' });
		await userEvent.click(screen.getByRole('menuitem', { name: 'Delete…' }));
		await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
		await expect.poll(() => root.querySelector('[data-path="/docs"]')).toBeNull();
	});

	test('menuitems adds the consumer items, and arrow keys walk them', async () => {
		const calls: [string | null, string][] = [];
		const { entry } = await mount({
			view: 'list',
			menuitems: (e, folder) => [
				{ label: 'Share', onselect: () => calls.push([e?.path ?? null, folder]) }
			]
		});
		await userEvent.click(await entry('/a.txt'), { button: 'right' });
		expect(items()).toEqual(['Rename…', 'Delete…', 'Copy path', 'Share']);
		expect(document.activeElement?.textContent?.trim()).toBe('Rename…');
		await userEvent.keyboard('{ArrowUp}{Enter}');
		expect(calls).toEqual([['/a.txt', '/']]);
		await expect.poll(() => document.querySelector('[role="menu"]:popover-open')).toBeNull();
	});
});

describe('navigation stays under root', () => {
	/** Resolves `..` itself, as a shell's or a server's filesystem does. */
	function resolving() {
		const inner = memoryFS({ home: { 'mine.txt': '' }, 'secret.txt': '' });
		return { list: (path: string) => inner.list(new URL(path, 'file:///').pathname) };
	}

	test.each(['/home/..', '/home/../', '/home/./../.', '/home//..'])('path="%s"', async (path) => {
		const { root, entry } = await mount({ view: 'list', fs: resolving(), root: '/home', path });
		await entry('/home/mine.txt');
		expect(root.querySelectorAll('[data-path]').length).toBe(1);
	});

	test('Go to folder', async () => {
		const { screen, root, entry } = await mount({ view: 'list', fs: resolving(), root: '/home' });
		await entry('/home/mine.txt');
		await screen.getByRole('button', { name: 'Go to folder' }).click();
		const combobox = screen.getByRole('combobox', { name: 'Go to folder', exact: true });
		await combobox.fill('/home/../');
		await userEvent.keyboard('{Enter}');
		await expect.element(screen.getByText('There is no folder /.')).toBeVisible();
		expect(screen.getByRole('option').elements().length).toBe(0);
		expect(root.querySelectorAll('[data-path]').length).toBe(1);
	});
});

describe('uploads', () => {
	function pick(root: HTMLElement, ...files: File[]) {
		const input = root.querySelector<HTMLInputElement>('input[type="file"]');
		if (!input) throw new Error('no file input');
		const data = new DataTransfer();
		for (const file of files) data.items.add(file);
		input.files = data.files;
		input.dispatchEvent(new Event('change', { bubbles: true }));
	}
	const text = async (fs: ReturnType<typeof memoryFS>, path: string) =>
		new TextDecoder().decode(await fs.read(path));

	test('asks before replacing a file the Finder has not listed yet', async () => {
		const fs = memoryFS(TREE);
		// no watch: the Finder can't know about the second file
		const { screen, root, entry } = await mount({ view: 'list', fs: { ...fs, watch: undefined } });
		await entry('/a.txt');
		fs.write('/late.txt', 'theirs');
		pick(root, new File(['mine'], 'late.txt'));
		await expect.element(screen.getByText('Replace "late.txt"?')).toBeVisible();
		await screen.getByRole('button', { name: 'Cancel' }).click();
		expect(await text(fs, '/late.txt')).toBe('theirs');

		pick(root, new File(['mine'], 'late.txt'));
		await screen.getByRole('button', { name: 'Replace' }).click();
		await expect.poll(() => text(fs, '/late.txt')).toBe('mine');
	});

	test('refuses to replace a folder, and uploads nothing', async () => {
		const writes: string[] = [];
		const fs = memoryFS(TREE);
		const { screen, root, entry } = await mount({
			view: 'list',
			fs: { ...fs, write: (path: string) => void writes.push(path) }
		});
		await entry('/a.txt');
		pick(root, new File(['x'], 'new.txt'), new File(['x'], 'docs'));
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent('Couldn\'t upload to /: "docs" is a folder there');
		expect(writes).toEqual([]);
	});
});

describe('the open folder and focus after a change', () => {
	async function menu(
		{ screen, entry }: Awaited<ReturnType<typeof mount>>,
		path: string,
		item: string
	) {
		await userEvent.click(await entry(path), { button: 'right' });
		await screen.getByRole('menuitem', { name: item }).click();
	}

	test('renaming the open folder keeps it open', async () => {
		const fs = memoryFS(TREE);
		const finder = await mount({
			view: 'columns',
			path: '/docs',
			fs: {
				...fs,
				// the change event, and the listing that fails after it, come before the move is done
				move: async (from: string, to: string) => {
					await fs.move(from, to);
					await new Promise((done) => setTimeout(done, 100));
				}
			}
		});
		await finder.entry('/docs/x.md');
		await menu(finder, '/docs', 'Rename…');
		await finder.screen.getByRole('textbox', { name: 'Rename "docs"' }).fill('papers');
		await userEvent.keyboard('{Enter}');
		await finder.entry('/papers/x.md');
		await expect
			.element(finder.screen.getByRole('group', { name: 'Folder /papers' }))
			.toBeInTheDocument();
	});

	test.each(['list', 'columns'] as const)(
		'deleting keeps focus in the Finder (%s)',
		async (view) => {
			const finder = await mount({ view });
			await menu(finder, '/a.txt', 'Delete…');
			await finder.screen.getByRole('button', { name: 'Delete' }).click();
			await expect.poll(() => finder.root.querySelector('[data-path="/a.txt"]')).toBeNull();
			await expect.element(page.elementLocator(finder.root)).toHaveFocus();
		}
	);

	test('a failed change shows its message and lists again', async () => {
		const fs = memoryFS(TREE);
		const finder = await mount({
			view: 'list',
			fs: {
				...fs,
				watch: undefined,
				remove: (path: string) => {
					fs.remove(`${path}/x.md`);
					throw new Error('disk full');
				}
			},
			path: '/'
		});
		await menu(finder, '/docs', 'Delete…');
		fs.write('/late.txt', '');
		await finder.screen.getByRole('button', { name: 'Delete' }).click();
		await expect
			.element(finder.screen.getByRole('alert'))
			.toHaveTextContent("Couldn't delete /docs: disk full");
		await finder.entry('/late.txt');
	});
});

test('a search result is renamed with the same name check as a listed entry', async () => {
	const { screen, entry } = await mount({
		view: 'list',
		tree: { docs: { 'x.md': '', 'y.md': '' } }
	});
	await screen.getByRole('searchbox').fill('x.md');
	await userEvent.click(await entry('/docs/x.md'), { button: 'right' });
	await screen.getByRole('menuitem', { name: 'Rename…' }).click();
	await screen.getByRole('textbox', { name: 'Rename "x.md"' }).fill('y.md');
	await userEvent.keyboard('{Enter}');
	await expect.element(screen.getByText('The name "y.md" is already taken.')).toBeVisible();
});

test('menuitems may repeat a label', async () => {
	const { screen, entry } = await mount({
		view: 'list',
		menuitems: () => ['Tag', 'Tag'].map((label) => ({ label, onselect: () => {} }))
	});
	await userEvent.click(await entry('/a.txt'), { button: 'right' });
	await expect.poll(() => screen.getByRole('menuitem', { name: 'Tag' }).elements().length).toBe(2);
});
