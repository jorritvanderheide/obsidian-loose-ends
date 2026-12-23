# Changelog

What changed in each release of Loose Ends, newest first. What counts as
breaking is in [Compatibility](docs/compatibility.md).

## Unreleased

- **A place of its own on a note's menu.** **Finish note**, **File note** and
  the **Set** items now sit together in a note's right-click menu, right under
  Make a copy and Move file. They used to be near the bottom, among other
  plugins' items.

- **The last section's prompt sits like the others.** A note ends on one line
  break, so under its last heading there was only one empty line, and the
  prompt sat tight under the heading. It now gets a blank line's room above
  it, as every other prompt has, until you write there.

## 2.4.0

- **Finishing or filing a note can close it.** A new setting, **Close a note
  once it's done**, off by default. With it on, File note and Finish note
  close the note when nothing is left to do with it: every answer is in, and
  it isn't in your inbox any more. A pinned tab stays open, and so does a
  note that isn't the one in front of you, like one you file from the inbox
  block.

- **Inbox notes can open for editing.** A new setting, **Open inbox notes for
  editing**, off by default. With it on, a note in your inbox opens in
  editing even when Obsidian's default view for new tabs is reading.

- **Add note opens the new note for editing.** With Obsidian's **Default view
  for new tabs** set to reading, a new note opened in reading view, where you
  couldn't type and the cursor wasn't where the template put it. It now opens
  in editing whatever that setting is.

- **A prompt under a note's title is drawn as a prompt.** With **Write prompts
  into notes** on, a template with no heading besides its title, like a plain
  idea note, left its prompt in the new note as a raw comment in live preview.
  It's now shown faintly while nothing is written under the title, and hidden
  after, like the prompts under other headings.

- **Add note shows the name the note will really get.** The line under the
  name follows the template you highlight, so with a template that adds the
  date it shows the name with the date. It also says straight away when a
  note with that name already exists.

- **The title bar pill says what it does.** It was named after your inbox tag
  or your unfiled tag, and clicking it finished or filed the note. It now
  reads **Finish note** or **File note**, with the icon the inbox block uses
  for that step.

- **Put back in inbox.** A finished note has this in its right-click menu. It
  puts your inbox tag on the note again, for a note you finished too soon.

- **An inbox block can leave Recently filed out.** Write `recently filed: hide`
  on a line inside the block, for a note where you only want to see what's
  still waiting. An empty block shows the list, as before.

- **Recently done is called Recently filed again.** With an inbox tag the
  list was headed Recently done. It's Recently filed either way now, and
  still lists a note once you've finished and filed it.

- **Unfiled has one icon.** The Unfiled list in the inbox block, and **File
  note** on a row, in a note's menu and in the title bar, all show the
  archive with a cross. Recently filed keeps the plain archive.

## 2.3.0

- **An inbox for unfinished notes.** Set the new **Inbox tag**, and every
  note **Add note** makes starts in your inbox, even when its template
  already answered every axis. It stays there until you run the new **Finish
  note** command, from the palette, the note's right-click menu, its title bar
  pill or a row in the inbox block. Being unfiled stays separate: it still
  means an axis has no answer, worked out from the tags as before. The inbox
  block and the title bar pill go by each note's next step: finishing first,
  then filing, so a note moves down the block as you work on it. Finish note
  says when a note still needs filing, and filing a note that's still in your
  inbox says that too. With an inbox, **Recently filed** becomes **Recently
  done**: the notes you finished and filed. The setting is empty by default,
  so nothing changes until you set it.

## 2.2.0

- **Write prompts into notes.** A new setting, off by default. When it's on,
  Add note keeps each prompt in the new note as the HTML comment it is in the
  template, so you can read and edit it in source mode. Live preview still
  shows it faintly while the section is empty, and hides it once you've
  written there.

- **A subheading counts as writing under a heading.** When the first thing
  under a template heading was a heading of your own, like a `###` step under
  `## Notes`, the prompt was still shown above it. Now it disappears, as it does
  when you write text there. A heading at the same level or higher, or one from
  the template, still ends the section.

## 2.1.0

- **File a note from its title bar.** A note that is still missing an answer
  now shows a pill in its title bar, named after your unfiled tag, like Inbox,
  or Unfiled if you have none. Click it to file the note. Hover over it to see
  what is still missing.

- **A renamed unfiled tag no longer leaves the old one behind.** When you
  changed **Unfiled tag**, from `unfiled` to `inbox` for example, notes that
  were waiting got the new tag and kept the old one, so they carried both.
  Now the old tag comes off every note in your notes folder when you close
  the settings, on the device where you changed it, also where you typed it
  yourself. If your notes already
  carry both from before, or another device wrote the old tag again before
  the new settings reached it, remove the old tag by hand or with a search
  and replace.

## 2.0.0

2.0.0 changes which notes get the unfiled tag in two cases. As soon as the
update is installed, Loose Ends checks every note in your notes folder, as it
does whenever it starts, and brings the tag in line. In most vaults that
changes nothing. What it can change comes first.

**What changes when you update:**

- **With no axes, the unfiled tag comes off.** If **Unfiled tag** is set and
  you have no axes with values, every note counts as filed, so the tag comes
  off every note in your notes folder. That includes notes where you typed the
  tag yourself. An axis with no values or no top-level tag counts as none.
  Each of those notes gets its `tags` property written back as a plain list,
  with repeated tags merged and any `#` taken off. When the unfiled tag was
  its only tag, the property is removed. Before, removing your last axis left
  the tag on every note that had it, and **Refresh tags** said every note was
  already up to date. To keep the tag where it is, empty **Unfiled tag**
  before you update. Updating reloads Loose Ends, and the check runs straight
  away.
- **A folder setting with a doubled slash or a backslash finds its folder.**
  A notes folder like `Notes//Daily` or `Notes\Daily` now means the folder
  Obsidian finds there. Before, it matched no note, so the notes in it never
  got the unfiled tag. Now the ones still missing an answer get it. A notes
  folder of just `\` now means the whole vault, the way `/` already did. A
  template folder typed like that is now left out, as a template folder
  should be. If a template in it already has the unfiled tag, take it off
  once by hand, and it won't come back. A non-breaking space in a folder
  setting now counts as an ordinary space, and an accented letter like é
  matches however it was typed, as it does in Obsidian.

**Fixed:**

- **File note** now says "Filed." when the last answer is in, also when
  **Unfiled tag** is empty. Before, it only said so when it took the unfiled
  tag off.
- A top-level tag can't get a slash in it any more, like `domain/phd`,
  whether you add an axis or change one. With the axes `domain` and
  `domain/phd`, answering `domain` takes the `domain/phd` answers off your
  notes. When you type one, the settings say why and don't save it, and a
  leading slash is taken off. An axis you saved with a slash before, like
  `domain/phd` or `/domain`, keeps working as it did until you change it.
  The settings say under it what that means.
- An axis's top-level tag is saved when you leave the field or close the
  settings. Before, it was saved on every keystroke, so a half-typed name was
  an axis, with its own Set command, until you finished typing.

## 1.6.2

- File note now says "Filed." when your answer files the note. It read the note's tags before Obsidian had caught up with the answer, so the note still looked unfiled and the message was skipped.
- Filing a note takes the unfiled tag off in the same change as your answer. Before, the tag came off in a second change a moment later. Until then the note had both the answer and the unfiled tag, and the sidebar could flicker.
- Recently filed now lists the notes you file with File note or a Set command on this device. It used to log every note that stopped owing an answer. A note filed on another device turned up as soon as a sync or a git pull brought it in, and notes Obsidian read again after starting turned up as if you had just filed them. A tag you type into a note by hand no longer counts as filing it there.
- Add note no longer accepts `#`, `^`, `[` or `]` in a name. Obsidian made the note, but a link to it didn't work. `[[C#]]`, for example, points at a heading in a note called C. The name check now says so before the note is made.

## 1.6.1

- Loose Ends no longer adds the unfiled tag to your templates. With the notes folder left empty, it treated the template folder like any other, so each template got the tag and showed up in the inbox block as a note to file. The template folder is now always left out, even when it's inside the notes folder. If a template already has the tag, take it off once by hand, and it won't come back.
- A number in a note's tags is no longer lost when Loose Ends writes the tags. With `tags: [2024, project]`, adding the unfiled tag or an answer used to drop the `2024`. The number is now kept, written as text.
- When a note's tags property holds something that isn't a tag, like a link or `status: done` typed into the list, Loose Ends now leaves the tags alone. Writing them back used to drop that entry without a word. File note and the Set commands say why instead of writing your answer.
- Settings changed on another device now take effect as soon as Obsidian Sync brings them over. Before, a device that was already open kept tagging by the old axes, and undid the tags the other device had written, until you restarted Obsidian there.
- Closing the settings after changing the unfiled tag, the notes folder or the template folder now checks every note again, the way it already did after changing the axes. Before, that waited for the next time Obsidian started.

## 1.6.0

- Loose Ends now needs Obsidian 1.13.1. The **Axes** setting shows how many
  axes you have beside it, and that came with 1.13.1. On 1.13.0 it was missing.

## 1.5.2

- File note and the Set commands no longer say a note is outside the notes folder when no note is open at all. That case now says "There's no note open to file.", and a note outside the folder says so in its own message.
- The Unfiled tag setting suggests `inbox`, the tag the README uses, instead of `status/unfiled`.
- Plainer wording in the settings tab, the question about a stray tag, the inbox block's tooltips, the README, the FAQ and the security policy.

## 1.5.1

- Recently filed says when a note was filed without Obsidian's bundled moment library, and always in English, like the rest of the inbox block.
- The README and FAQ now say that a note made any other way, such as with Obsidian's new note button, as a daily note, or with Templater or QuickAdd, gets the unfiled tag too, as long as it's in your notes folder.
- How releases are built, and how to check the file you installed, is now under "Network and file disclosure" in the README.
- The install step and the development docs are worded the same way as the other plugins.

## 1.5.0

- Friendlier wording in the commands, notices and the settings tab.
- A clearer plugin description: "Write notes now and tag them later, with an inbox of the notes still waiting for tags."
- Removed the funding link from the manifest.
- The README has been restructured and now has screenshots, and there's a new FAQ.
- Added issue forms and a security policy.

## 1.4.0

### Added

- {{date}} can be shortened. {{date:YYYY-MM}} writes 2026-09 and {{date:YYYY}} writes 2026. It’s the same date cut short, so it still sorts. {{date:YYYY-MM-DD}} is the same as {{date}}. Case and spacing don’t matter, so {{ date : yyyy }} works.
- Month and year dates in note names. A title heading like # {{title}} {{date:YYYY-MM}} names the note after the month, so Month becomes Month 2026-09.
- Typed months and years replace today’s date. With a month heading, typing Month 2026-10 keeps that name, which helps when a month is written up after it ended. A full typed day is cut to its month, so Month 2026-10-31 becomes Month 2026-10. A year heading takes a typed year the same way.

### Fixed

- Only real dates are read from a typed name. A month has to exist, and a day has to exist in that month, so 2026-13 and 2026-02-30 are no longer taken as dates. With a year heading, a bare number only counts as a year between 1900 and 2099, so Top 1000 papers stays Top 1000 papers 2026 instead of becoming Top papers 1000. If something only looks like a date, the rest of the name is still checked, so Top 1000 papers 2027 is dated 2027.

## 1.3.0

- {{date}} in templates. In a title heading it also dates the note’s name, and a date you type takes priority.
- An empty template section gets its prompt on a line of its own, between blank lines.
- The inbox block is named after your unfiled tag, so it reads “Inbox”.
- Fixes: a $ in names, a date pattern that would break loading on older iOS, and silent errors when a template can’t be read.

## 1.2.0

### New

- Inbox block. Put a loose-ends code block in any note of your own and it lists every unfiled note in the notes folder, newest first. The tooltip on each row shows what that note is still missing. Click a row to open the note in a new tab, press its tag to file it where it is, or right-click it to file it or set one axis. The block uses the same nav markup as Paper Trail’s reading list, so the two look alike.
- Recently filed. Under the inbox, a collapsed section lists in grey the notes filed in the last seven days. When a note was filed is kept in local storage on that device only, because no tag records it. A note that became filed because the axes changed, rather than its tags, is not logged.
- Context menu filing. Right-clicking a note in the notes folder offers File note while it is still missing an answer, and Set <axis> for every axis always. This works in the file explorer and anywhere else Obsidian shows a note’s menu. File note and Set <axis> now accept any note, not just the open one, and name the note in the question when it isn’t the one open.
- Remember the last template setting. It is on by default, which keeps the old picker behaviour. When it is off, Add note offers Default first and the other templates by name.

### Changed

- On a fresh install the starter template is now Default.md instead of Unfiled.md. Existing installs keep their Unfiled.md.
- Add note no longer offers an empty note next to the templates. It only offers one when the template folder has no templates.

### Fixed

- A template picked before the note’s name was typed is no longer lost. Obsidian re-lists the suggestions on every keystroke, which moved the selection back to the first template. Typing now only checks the name.
- The inbox block’s filing log and redraws now stay in step:
- Notes the metadata cache hasn’t read yet are no longer counted as unfiled, so a new device or a rebuilt cache doesn’t log every filed note as just filed.
- The watch takes stock again on every settings save.
- A deleted note’s filing record is forgotten.
- The block only redraws for notes it could list, and also when a note is created.
- It cancels a pending redraw when it closes and no longer draws twice when opened.

## 1.1.1

### Fixed

- Removing an axis now refreshes the unfiled tag straight away. You no longer have to run **Refresh tags** yourself.
- Adding an axis, or editing its namespace or values, refreshes the tag once when you close settings, if the axes changed.
- An axis that is still missing its namespace or values no longer counts. Before, pressing **Add axis** meant any note edited before you finished typing it was tagged unfiled.
- **Set `<axis>`** commands now follow the axes as you change them. A removed axis no longer keeps its command until Obsidian restarts, and a new or renamed one shows up without a restart.

## 1.1.0

- Template prompts. An HTML comment right under a heading in a template is now that heading’s prompt. Add note leaves it out of the new note, and the editor draws it faintly on the empty line under the heading until you write something there.
- Stray tags are reported. When File note or Set asks about an axis, the question names any tag under that axis that isn’t one of its values, for example “Which domain? domain/work/job isn’t one of them, and picking one replaces it.”
- Nested values are cleaned up. Axis values like work/job work as before. Slashes at either end are now removed and doubled slashes collapsed, both when you type values and for values already saved.
- Clearer settings text. The Axes description now says a tag not in the list, nested or not, never counts as an answer. The Template folder description explains prompts.

## 1.0.0

### Loose Ends 1.0.0

The first release. Loose Ends lets you make a note without classifying it, and makes sure you classify it later. Until you do, the note carries one tag, such as `status/unfiled`, so a tag tree shows a folder of what is still owed.

### What it does

- **Axes.** You say what a note has to answer: a tag namespace and the values it accepts, such as `domain` with `phd, vault, personal`. A note that answers every axis is filed.
- **Add note** asks for a name and a template in one prompt, and nothing else. Templates take `{{title}}` and `{{cursor}}`.
- **File note** asks only what the open note is still missing, one axis at a time. Dismiss a question and what you already answered is kept.
- **Set `<axis>`** gives or changes one answer directly. One command per axis.
- **Refresh tags** checks every note in the notes folder, for after you change the axes.
- **The unfiled tag is derived.** It is read off the note's own tags every time: delete it by hand and it comes back, answer the last axis and it goes.
- **Values compare exactly.** `domain/phd/wp1` does not answer `domain`; only `domain/phd` does.

Recent picks are offered first. No command has a hotkey.

### Installation

Requires Obsidian 1.13 or later. Download `main.js`, `manifest.json` and `styles.css` below into `.obsidian/plugins/loose-ends/` in your vault, enable **Loose Ends** under Settings → Community plugins, then add your axes and an unfiled tag in its settings.

### What it writes

The answer you pick, which replaces any other tag under that axis's namespace, and the unfiled tag, both only inside the notes folder. Every other frontmatter key, tag and word is kept. The one exception is a starter template, `Unfiled.md`, added to the template folder on a fresh install unless a file by that name is already there. It talks to nothing.
