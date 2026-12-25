import { render } from 'svelte/server';
import { expect, it, vi } from 'vitest';
import { Finder, type FinderEntry, type FinderView } from './index.js';

it.each<FinderView>(['icons', 'list', 'columns'])(
	'renders the %s view on the server as a skeleton, without listing',
	async (view) => {
		const list = vi.fn(async (): Promise<FinderEntry[]> => []);
		const { body } = await render(Finder, {
			props: { fs: { list }, view, path: '/src', query: view === 'icons' ? 'x' : '' }
		});
		expect(body).toContain(`data-view="${view}"`);
		expect(body).toContain(view === 'icons' ? 'Searching…' : 'aria-busy="true"');
		expect(list).not.toHaveBeenCalled();
	}
);
