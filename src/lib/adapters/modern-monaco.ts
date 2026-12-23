import { joinPath, parentPath, type FinderEntry, type FinderFS } from '../fs.js';

/** The slice of modern-monaco's `FileSystem` the adapter uses (no dependency on the package). */
export interface ModernMonacoFileSystem {
	readDirectory(path: string): Promise<[string, number][]>;
	stat(path: string): Promise<{ type: number; size: number; mtime: number }>;
	readFile?(path: string): Promise<Uint8Array>;
	rename?(from: string, to: string): Promise<void>;
	createDirectory?(path: string): Promise<void>;
	delete?(path: string, options?: { recursive: boolean }): Promise<void>;
	writeFile?(path: string, content: Uint8Array): Promise<void>;
	watch(path: string, options: { recursive: boolean }, handle: () => void): () => void;
}

/** modern-monaco keys files by URL, so it lists `my file` as `my%20file`. An escaped slash stays escaped. */
const decodeName = (name: string) =>
	name.replace(/(%[\da-f]{2})+/gi, (escaped) => {
		try {
			const text = decodeURIComponent(escaped);
			return text.includes('/') ? escaped : text;
		} catch {
			return escaped;
		}
	});

/** Escapes what its URL parser would drop or read as something else: `what?` would overwrite `what`. */
const encodeName = (name: string) =>
	name.replace(/%(?=[\da-f]{2})|[?\\\t\n\r]|\s+$/gi, encodeURIComponent);

export function modernMonacoFS(fs: ModernMonacoFileSystem): FinderFS {
	/** The backend's own spelling of each path listed so far. */
	const stored = new Map([['/', '/']]);
	const at = (path: string): string =>
		stored.get(path) ??
		joinPath(at(parentPath(path)), encodeName(path.slice(path.lastIndexOf('/') + 1)));

	// one by one: modern-monaco's recursive delete takes every path that starts with the folder's,
	// so deleting /app would delete /app.css and /app2 too
	const removeAll = async (path: string, remove: (path: string) => Promise<void>) => {
		const { type } = await fs.stat(path);
		if (type & 2 && !(type & 64))
			for (const [name] of await fs.readDirectory(path))
				await removeAll(joinPath(path, name), remove);
		await remove(path);
	};

	const { rename } = fs;
	const remove = fs.delete?.bind(fs);
	return {
		async list(path) {
			const entries = await fs.readDirectory(at(path));
			return Promise.all(
				entries.map(async ([storedName, type]): Promise<FinderEntry> => {
					const name = decodeName(storedName);
					const entry: FinderEntry = {
						name,
						path: joinPath(path, name),
						// VS Code's FileType bits: 2 directory, 64 symbolic link (66 = a link to a folder)
						kind: type & 2 ? 'directory' : 'file',
						symlink: (type & 64) !== 0
					};
					stored.set(entry.path, joinPath(at(path), storedName));
					try {
						const s = await fs.stat(at(entry.path));
						entry.size = s.size;
						entry.modified = s.mtime;
					} catch {
						// size/modified stay omitted
					}
					return entry;
				})
			);
		},
		watch: (path, onChange) => fs.watch(at(path), { recursive: true }, () => onChange()),
		read: fs.readFile && (async (path) => fs.readFile!(at(path))),
		move:
			rename &&
			(async (from, to) => {
				// modern-monaco would lose the folder's contents, or never finish
				if (to.startsWith(`${from}/`)) throw new Error(`Can't move ${from} into itself`);
				// rejects when the target exists unless asked to overwrite, which this never does
				await rename.call(fs, at(from), at(to));
			}),
		mkdir: fs.createDirectory && (async (path) => fs.createDirectory!(at(path))),
		remove: remove && ((path) => removeAll(at(path), remove)),
		write: fs.writeFile && (async (path, content) => fs.writeFile!(at(path), content))
	};
}
