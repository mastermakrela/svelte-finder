---
'svelte-finder': patch
---

Fixes files lost over modern-monaco and just-bash (deleting a folder took siblings whose names start with its name, some names replaced another file, a file could replace a folder), uploads that replaced a file without asking, a `path` with `..` leaving `root`, a build error on Svelte before 5.56, the type of `modernMonacoFS`, and focus lost after a delete or rename.
