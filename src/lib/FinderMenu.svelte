<script module lang="ts">
	export interface FinderMenuItem {
		label: string;
		onselect: () => void;
		/** Shown in a warning style, as Delete is. */
		danger?: boolean;
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';

	/** The Finder's context menu: groups of items in a popover at the pointer, separated by rules. */
	const id = $props.id();
	let menu = $state<HTMLElement>();
	let groups = $state.raw<FinderMenuItem[][]>([]);
	let returnTo: HTMLElement | undefined;

	/** Open at the pointer, or under `from` when a key opened it (no pointer position). */
	export async function show(event: MouseEvent, items: FinderMenuItem[][], from: HTMLElement) {
		groups = items.filter((g) => g.length > 0);
		if (!menu || groups.length === 0) return;
		returnTo = from;
		let { clientX: x, clientY: y } = event;
		if (x === 0 && y === 0) {
			const r = from.getBoundingClientRect();
			[x, y] = [r.left, r.bottom];
		}
		menu.showPopover();
		await tick();
		// shortcut: clamped by hand, not anchor positioning, which Firefox lacks
		const { width, height } = menu.getBoundingClientRect();
		menu.style.left = `${Math.max(0, Math.min(x, innerWidth - width))}px`;
		menu.style.top = `${Math.max(0, y + height > innerHeight ? y - height : y)}px`;
		menu.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
	}

	function onkeydown(event: KeyboardEvent) {
		const items = [...(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
		const at = items.indexOf(document.activeElement as HTMLElement);
		const to =
			event.key === 'ArrowDown'
				? (at + 1) % items.length
				: event.key === 'ArrowUp'
					? (at - 1 + items.length) % items.length
					: event.key === 'Home'
						? 0
						: event.key === 'End'
							? items.length - 1
							: event.key === 'Tab'
								? -2
								: -1;
		if (to === -1) return;
		event.preventDefault();
		if (to === -2) menu?.hidePopover();
		else items[to]?.focus();
	}
</script>

<div
	bind:this={menu}
	{id}
	popover="auto"
	role="menu"
	aria-label="Actions"
	tabindex="-1"
	class="menu"
	{onkeydown}
	ontoggle={(event) => {
		// Escape and a click outside close it too: give focus back unless it went somewhere on purpose
		if (event.newState !== 'closed') return;
		const at = document.activeElement;
		if (!at || at === document.body || menu?.contains(at)) returnTo?.focus({ preventScroll: true });
	}}
>
	{#each groups as group, g (g)}
		{#if g > 0}<div role="separator" class="rule"></div>{/if}
		{#each group as item (item.label)}
			<button
				type="button"
				role="menuitem"
				tabindex="-1"
				class={{ danger: item.danger }}
				onclick={() => {
					menu?.hidePopover();
					item.onselect();
				}}
			>
				{item.label}
			</button>
		{/each}
	{/each}
</div>

<style>
	.menu {
		position: fixed;
		inset: auto;
		min-width: 10rem;
		margin: 0;
		padding: 0.25rem;
		border: 1px solid var(--_border);
		border-radius: var(--_radius);
		background: var(--_bg);
		color: var(--_fg);
		font-family: var(--_font);
		font-size: 0.8125rem;
		box-shadow: 0 0.25rem 1rem oklch(0 0 0 / 0.12);
	}

	.menu:popover-open {
		display: flex;
		flex-direction: column;
	}

	button {
		padding: 0.375rem 0.625rem;
		border: 0;
		border-radius: var(--_radius);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: default;
	}

	button:is(:hover, :focus-visible, :focus) {
		outline: none;
		background: var(--_sel-bg);
		color: var(--_sel-fg);
	}

	.danger:not(:hover, :focus) {
		color: var(--_danger);
	}

	.rule {
		margin: 0.25rem 0.375rem;
		border-top: 1px solid var(--_border);
	}
</style>
