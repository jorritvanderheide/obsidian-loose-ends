# Settings

The settings shape, defaults and loading are in `src/core/settings.ts`.

## Shape

| Key | Default | |
| --- | --- | --- |
| `version` | `1` | `SETTINGS_VERSION`, stamped on every save. |
| `notesFolder` | `''` | Where notes are made, and the scope. Empty is the whole vault. |
| `templateFolder` | `'Templates'` | Where templates are read from. |
| `rememberTemplate` | `true` | Offer the last picked template first. |
| `promptsInNotes` | `false` | Add note keeps the template's prompts in the note, as comments. |
| `closeWhenFiled` | `false` | File note and Finish note close the note's tab once it is filed and not in the inbox (`closesWhenFiled`). |
| `editInbox` | `false` | A note in the inbox opens in editing, whatever the vault's default view (`opensForEditing`). |
| `axes` | `[]` | `{ namespace, values }` for each axis. |
| `unfiledTag` | `''` | The mirror tag. Empty writes none. |
| `inboxTag` | `''` | The tag of unfinished notes, put on by Add note and by Put back in inbox, and taken off by Finish note. Empty, or equal to `unfiledTag`, means no inbox (`inboxActive`). |

## Loading

`loadSettings` builds a fresh object from the keys it knows, rather than editing
the saved one:

- A missing or wrongly typed key falls back to its default.
- A key nothing reads is dropped.
- Strings are trimmed, and a leading `#` is taken off the unfiled tag.

`readAxes` drops an axis without a namespace or without values, rather than
repairing it. An axis that can't be answered would make every note unfiled
forever, with no way out. Namespaces are normalised (`normaliseNamespace`: no
`#`, no trailing slash, spaces become `-`), values too (`normaliseValue`), and
duplicates are dropped.

A namespace typed in the settings tab goes through `typedNamespace`, which
also takes off a leading slash and refuses one inside it. The axis then says
why (`namespaceAdvice`), and the namespace in effect stays as it was. The
field is applied when you leave it, or when the settings close, never on a
keystroke: every other field saves as you type, but a half-typed namespace
would be an axis, with a Set command, for as long as it was in effect. A
field that still says what is saved changes nothing (`namespaceOnLeave`), so
a `/domain` saved by 1.6.2 keeps its slash until you edit it. Loading
doesn't refuse one, because an earlier release could save it, and dropping or
changing it would change which tags answer the axis. The tab says so under
such an axis.

`activeAxes` is the axes as a reload would keep them. The settings tab edits
`axes` in place, so an axis being added sits in the list with no namespace or
values until it's typed out. Everything that decides filing reads `activeAxes`,
never `settings.axes` directly, or pressing **Add axis** would unfile every note.

## Changing the shape

Settings written by a released version exist in other people's vaults.

- **Adding** a key with a default needs nothing: an absent key falls back to
  its default.
- **Removing** a key needs nothing: the loader drops keys it doesn't know.
- **Renaming** a key, or changing what it means, needs the old key read and
  carried over in `loadSettings`, and `SETTINGS_VERSION` bumped. Otherwise
  existing vaults lose the setting. Add a test in `tests/settings.test.ts` that
  loads the old shape.

## What may be a setting

Settings are addresses, not opinions: a folder, a tag, the values an axis takes.
A preference is allowed when it only changes how a picker offers things, or
what happens to a note's tab, never what is written or when a note counts as
filed, and its default is how the plugin behaved without it. **Remember the
last template**, **Close a note once it's done** and **Open inbox notes for
editing** are the examples.
**Write prompts into notes** is the one exception to "never what is written":
it writes the template's own comments as they are, and off is how the plugin
behaved without it.
