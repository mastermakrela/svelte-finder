# Changelog

## 0.4.0

- A right-click menu on entries and empty space: Open, Rename…, Delete…, New folder…, Upload files… and Copy path, each shown only when the filesystem can do it. It replaces the browser's menu: add your own items with `menuitems`, or turn it off with `menu={false}`.
- `FinderFS` has three optional methods for the menu, `mkdir`, `remove` and `write`, and every adapter implements them.
- New `onfoldercontextmenu(folder, event)`: a right-click in a listing reports the folder it landed in (the column under the pointer in the columns view, otherwise the open folder), so a context menu can create or upload there.
- In the columns view a folder opened from a resized column is as wide as that column.
- In the columns view a cut-off name scrolls to show its end while hovered or focused (not with reduced motion).
- The preview pane in the columns view is at most 32rem wide and stays at the right edge.

## 0.3.0

- The arrow keys move focus between entries in every view and in search results, following the layout (also right to left), without changing the selection; arrows with a modifier key are left alone.
- Focus stays in the Finder when navigating removes the focused entry or disables Back or Forward, so Cmd/Ctrl+Shift+G keeps working.
- Go to folder: its field is named "Go to folder" for screen readers, and Enter and the arrow keys no longer act while an input method is composing.

## 0.2.0

- Columns in the columns view can be resized by dragging their right edge, as in Finder: Option-drag resizes all of them, a double-click resets, and the arrow keys work on the focused edge.

## 0.1.0

- First release: Finder-style icons, list and columns views over any `FinderFS`, with adapters for in-memory trees, modern-monaco and just-bash.
