# Architecture

Loose Ends keeps one tag on a note in step with what the note's own tags say.
Everything else, the commands, the inbox block and the prompts, is built
around that.

## Layers

| Path | What it holds |
| --- | --- |
| `src/core/` | Every decision. Pure: no Obsidian imports except type-only ones, no filesystem. Every file has a test named after it. |
| `src/commands/` | **Add note** and **File note**, wired to Obsidian. |
| `src/ui/` | The prompts and pickers, the inbox block, the note menu, the File note pill in a note's title bar (`view-actions.ts`), the prompt drawing and the settings tab. |
| `src/mirror.ts` | Keeps the unfiled tag in step: one note, or every note in scope. |
| `src/inbox.ts` | The vault side of the inbox block, and the log of when notes were filed. |
| `src/templates.ts` | Reads the template folder. |
| `src/frontmatter.ts` | The one place `any` is allowed in. See below. |
| `src/context.ts` | `Context`: app, settings and `saveSettings`, which is all a command gets. |
| `src/main.ts` | Registers the commands, events, block and editor extension. |

### Core

| File | What it decides |
| --- | --- |
| `filing.ts` | What filed means, and what the unfiled tag should be. |
| `vocabulary.ts` | Axes and values, and the one place a value is read off a note's tags. |
| `tags.ts` | Reading the `tags` property in all its shapes, and writing an answer. |
| `inbox.ts` | What the inbox block lists, the option a block can carry, and the filing log. |
| `template.ts` | Filling a template in, dates in names, the cursor. |
| `prompts.ts` | Reading prompts from templates, taking them out of a new note, and where to draw them. |
| `recent.ts` | Ordering choices by what was picked last. |
| `note.ts` | Where a new note goes, and what's wrong with a name. |
| `scope.ts` | Which notes the plugin looks after. |
| `settings.ts` | The settings shape, defaults and loading. |
| `menu-groups.ts` | Where the plugin's items go on a note's right-click menu, and the order of the groups that Loose Ends, Paper Trail, Due Credit, Take the Floor and In the Open add to it. The same file in all five. |

**Every decision belongs in `core/`.** If something in `commands/` or `ui/` is
deciding rather than wiring, it is in the wrong file. A function there that
could be tested by passing it plain objects wants moving.

**Commands take a `Context`, never the plugin class.** Only the settings tab
needs the real `Plugin`.

## The write loop

The unfiled tag is written from a metadata listener, and writing it changes the
metadata. Without guards, the listener would see its own write, decide again,
and write again, forever. There are three:

```mermaid
flowchart TD
    A[metadataCache 'changed'] --> B{path in 'writing'?}
    B -- yes --> X[stop]
    B -- no --> C{mirrorIsCurrent<br/>on the cached tags?}
    C -- yes --> X
    C -- no --> D[processFrontMatter]
    D --> E{mirrorIsCurrent<br/>on the tags on disk?}
    E -- yes --> X
    E -- no --> F[write the tags]
    F --> A
```

1. **`writing` in `main.ts`**, a set of paths with a write in flight, so two
   changes in the same tick can't both open the same file.
2. **`mirrorIsCurrent` on the cached tags**, in `syncMirror`, so a note that is
   already right is never opened.
3. **`mirrorIsCurrent` again inside `processFrontMatter`**, against what is on
   disk, because the cache can be a moment behind.

`mirrorUpdate` in `core/filing.ts` makes checks 2 and 3. Besides
`mirrorIsCurrent`, it leaves a note alone when its `tags` property holds an
entry that isn't text (`canRewriteTags`), because the list it writes replaces
the property, and that entry would be lost.

After a write, the listener fires again, finds the tag current, and stops.

**Every write of the unfiled tag goes through `mirrorIsCurrent` first.** A new
code path that writes it without the check is the bug this section exists to
prevent.

The one exception is an answer. **File note** and **Set** write the answer and
the unfiled tag together, worked out from the tags on disk (`answerUpdate`), so
the note is already right when the listener fires and it stops at check 2.
They don't bring the tag in line afterwards with `syncMirror`: right after a
write the cache still holds the old tags, so that check would find nothing to
do, and the tag would only come off in a second write from the listener.
Whether the note is filed now is read off the tags that were written, for the
same reason.

### The inbox tag

The inbox tag is outside the loop. Nothing listens for it: **Add note** writes
it with the mirror in one write (`startNote` in `mirror.ts`), and **Finish
note** takes it off in its own write (`finishTag`), asking nothing: a finished
note still missing an answer is unfiled next. **Put back in inbox**, on a
finished note's menu, writes it again the way Add note does (`putBack`). The listener's
`mirrorIsCurrent` only looks at the unfiled tag, so these writes don't set it
off, and its own writes pass the inbox tag through. Renaming it moves it on
every note in scope when the settings close (`renameInbox`). The decisions are
in `core/finishing.ts`.

## Scope

`inScope` in `core/scope.ts` decides whether a note belongs to the plugin: it's
in the notes folder, or the notes folder is empty, and it isn't in the template
folder. A template folder inside the notes folder, or under an empty one, is
still left out. Otherwise a template would get the unfiled tag and pass it on
to every note made from it. The unfiled tag is only ever written in scope,
**File note** and **Set** only act in scope, the inbox block only lists notes
in scope, and prompts are only drawn in scope.

## `frontmatter.ts`

`processFrontMatter` hands its callback an `any`. It is narrowed once, in
`editFrontmatter` and `cachedTags`, so nothing else in the plugin reaches
through an untyped value. Read and write frontmatter through these two.

## The sweep

`sweepMirror` runs `syncMirror` over every note in scope. It runs:

- quietly on startup, once the metadata cache is ready,
- from **Refresh tags**, with a notice saying how many notes changed,
- when an axis is removed, and when the settings tab closes after something
  in `mirrorKey` changed (the axes in effect, the unfiled tag, the notes folder
  or the template folder), through `sweepIfChanged`. Not on every keystroke
  while an axis or a folder is being typed. When the unfiled tag is what
  changed, the sweep also takes the old one off. The settings tab keeps the
  tag as it was before the first keystroke (`tagBefore`) and hands it to
  `retireTag` when it closes; the next sweep with the mirror on passes it on
  as `formerTag`, then forgets it. Only in memory, on the device where the
  setting was changed: a restart before the tab closes, or a sync that brings
  notes tagged by the old settings, can leave the old tag on some notes.
Not when a sync brings settings saved on another device
(`onExternalSettingsChange`). Those are loaded into the same object, because
the inbox blocks hold the one they were drawn with, and `sweptFor` is set to
them. Without the reload, this device would go on tagging by the old axes and
undo what the other device wrote. The sweep is left to the device the change
was made on, whose writes arrive by the same sync: settings are saved on every
keystroke, and a sweep here could tag the vault with a half-typed tag or while
the notes folder was briefly empty.

## Prompts

Prompts are read from the templates into `main.ts` (`readPrompts`) whenever a
template is created, changed, renamed or deleted, because the editor extension
in `ui/ghost.ts` draws synchronously and can't wait for a file read. See
[Templates](templates.md).

## What is stored

- **Settings:** `data.json`, through `saveData`.
- **Local storage, per vault and device:** the order templates were last picked
  in (`loose-ends-recent-templates`), the same per axis
  (`loose-ends-recent-axis-<namespace>`), and when notes were filed
  (`loose-ends-filings`). Losing any of these costs an order or the Recently
  filed section, never an answer.
