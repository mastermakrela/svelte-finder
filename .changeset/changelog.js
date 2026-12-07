// One bullet per changeset, without the commit hash the default generator adds, like the earlier entries.
export default {
	getReleaseLine: async (changeset) => `- ${changeset.summary.trim()}`,
	getDependencyReleaseLine: async () => ''
};
