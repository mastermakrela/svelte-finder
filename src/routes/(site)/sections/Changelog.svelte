<script lang="ts">
	import changelog from '../../../../CHANGELOG.md?raw';
	import Prose from '../Prose.svelte';
	import Section from '../Section.svelte';
	import Subheading from '../Subheading.svelte';

	// changesets also writes `### Minor Changes` headings; only the version and its bullets are shown
	const RELEASES = changelog
		.split(/^## /m)
		.slice(1)
		.map((block) => {
			const [version, ...lines] = block.trim().split('\n');
			return { version, notes: lines.filter((l) => l.startsWith('- ')).map((l) => l.slice(2)) };
		});
</script>

<Section
	id="changelog"
	title="Changelog"
	lead="What changed in each release, newest first. The same notes are in `CHANGELOG.md` in the repository."
>
	{#each RELEASES as release (release.version)}
		<Subheading>{release.version}</Subheading>
		<ul
			class="mt-4 flex max-w-[68ch] list-disc flex-col gap-2 pl-5 text-pretty marker:text-muted-foreground"
		>
			{#each release.notes as note, index (index)}
				<li><Prose text={note} /></li>
			{/each}
		</ul>
	{/each}
</Section>
