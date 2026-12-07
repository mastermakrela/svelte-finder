<script lang="ts">
	import { tick } from 'svelte';

	/** A small modal for the context menu's actions: a name to type (New folder, Rename) or a yes or no (Delete, Replace). */
	const id = $props.id();
	let dialog = $state<HTMLDialogElement>();
	let input = $state<HTMLInputElement>();
	let q = $state<{
		title: string;
		message?: string;
		confirm: string;
		danger?: boolean;
		/** Present for a name: an error for a bad one, else undefined. */
		validate?: (name: string) => string | undefined;
	}>();
	let value = $state('');
	let error = $state('');
	let answer: (value: string | null) => void = () => {};

	/** Resolves with the typed name (or '' for a yes), or null when dismissed. */
	export async function ask(question: NonNullable<typeof q>, initial = ''): Promise<string | null> {
		answer(null);
		q = question;
		value = initial;
		error = '';
		await tick();
		dialog?.showModal();
		// select the stem, as Finder does, so typing keeps the extension
		const dot = initial.lastIndexOf('.');
		input?.setSelectionRange(0, dot > 0 ? dot : initial.length);
		return new Promise((resolve) => (answer = resolve));
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const name = value.trim();
		const problem = q?.validate?.(name);
		if (problem) {
			error = problem;
			return;
		}
		const done = answer;
		answer = () => {};
		dialog?.close();
		done(q?.validate ? name : '');
	}
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="{id}-title"
	aria-describedby={q?.message ? `${id}-message` : undefined}
	onclose={() => answer(null)}
	onclick={(event) => {
		if (event.target === dialog) dialog.close();
	}}
>
	{#if q}
		<form class="body" onsubmit={submit}>
			<p id="{id}-title" class="title">{q.title}</p>
			{#if q.message}<p id="{id}-message" class="message">{q.message}</p>{/if}
			{#if q.validate}
				<input
					bind:this={input}
					type="text"
					aria-labelledby="{id}-title"
					aria-invalid={error ? 'true' : undefined}
					aria-describedby={error ? `${id}-error` : undefined}
					autocomplete="off"
					spellcheck="false"
					bind:value
					oninput={() => (error = '')}
				/>
				{#if error}<p id="{id}-error" class="error" role="alert">{error}</p>{/if}
			{/if}
			<div class="buttons">
				<button type="button" onclick={() => dialog?.close()}>Cancel</button>
				<!-- after Cancel: a yes or no has no input, so the dialog focuses Cancel and Enter doesn't delete -->
				<button type="submit" class={{ primary: true, danger: q.danger }}>{q.confirm}</button>
			</div>
		</form>
	{/if}
</dialog>

<style>
	dialog {
		width: min(24rem, calc(100vw - 2rem));
		margin: 15vh auto auto;
		padding: 0;
		border: 1px solid var(--_border);
		border-radius: var(--_radius);
		background: var(--_bg);
		color: var(--_fg);
		font-family: var(--_font);
		font-size: 0.875rem;
	}

	dialog::backdrop {
		background: oklch(0 0 0 / 0.2);
	}

	.body {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.75rem;
	}

	.title {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.message {
		margin: 0;
		color: var(--_muted);
		font-size: 0.8125rem;
	}

	input {
		height: 2rem;
		padding: 0 0.5rem;
		border: 1px solid var(--_border);
		border-radius: var(--_radius);
		background: var(--_bg);
		color: var(--_fg);
		font-family: var(--_mono);
		font-size: 0.75rem;
	}

	input:focus-visible,
	button:focus-visible {
		outline: 2px solid var(--_muted);
		outline-offset: 1px;
	}

	.error {
		margin: 0;
		font-size: 0.75rem;
	}

	.buttons {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.25rem;
	}

	button {
		height: 2rem;
		padding: 0 0.75rem;
		border: 1px solid var(--_border);
		border-radius: var(--_radius);
		background: var(--_bg);
		color: var(--_fg);
		font: inherit;
		font-size: 0.8125rem;
	}

	.primary {
		border-color: var(--_sel-bg);
		background: var(--_sel-bg);
		color: var(--_sel-fg);
	}

	.primary.danger {
		border-color: var(--_danger);
		background: var(--_danger);
	}
</style>
