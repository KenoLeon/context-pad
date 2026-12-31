# Context Pad

**Read AI-written Markdown rendered, tag what's wrong inline, and hand it
back.** Plus a scratchpad for drafting long prompts. Three static files,
no build step, and your text never leaves your browser. Optional MCP
server for Claude Code.

**[Try it in your browser](https://kenoleon.github.io/context-pad/)** · MIT licensed

![Reviewing a Claude-written plan: double-click a block, insert a STALE tag, jump to it from the sidebar, send the doc to Notes](https://kenoleon.github.io/context-pad/screen_demo.gif)

## The review loop

Models hand back long Markdown: plans, specs, reports. Writing feedback
as a separate message ("in step 3 you said X, but…") loses track of
where each problem is. Context Pad lets you review the doc like a
document instead:

1. **Open** the Markdown (or let Claude Code push it in over MCP) and
   read it rendered.
2. **Tag** problems right where they are: double-click a block and press
   `Ctrl/⌘+Shift+A` to insert `[WRONG: …]`, `[INCOMPLETE: …]`,
   `[STALE: …]` and so on. The sidebar lists every tag by type.
3. **Hand it back** (Save, To Notes, or Copy) with one line:
   *"Address every [TAG: note] in this doc, then remove the tags."*

The tags are plain text, so this works with any model and survives any
copy-paste.

## Drafting prompts

Tired of talking to AIs via a single line input space?

![A tiny chat input box](https://kenoleon.github.io/context-pad/tinyspace.png)

Chat inputs are built for short messages, not for drafting a system
prompt, writing up a bug report, or assembling a wall of context before
you paste it in. The Notes tab is the scratchpad in between:

1. **Write** in a real textarea that autosaves as you type.
2. **Check the size**: the live token/word count tells you if it'll fit
   before you paste.
3. **Copy all** and hand it to whichever AI you're talking to.

![Drafting a prompt in Context Pad, with live token count before copying it out](https://kenoleon.github.io/context-pad/screen_workflow.png)

## Run it locally

Clone the repo and open `index.html` directly, or serve the folder so the
"view the README" sample link works too:

```
python3 -m http.server 8000
```

## Screenshots


![Context Pad — editing a block in place in the MD Reader, with the Annotate picker open](https://kenoleon.github.io/context-pad/screen_pad.png)


![Context Pad — MD Reader in the Paper theme, with a table, annotation tags and the outline sidebar](https://kenoleon.github.io/context-pad/screen_read.png)


## Features

Both tabs keep their actions in a row under the tabs, so they stay
visible while you scroll. Actions that can't be used yet stay visible
too — clicking one tells you why (for example "Open a file first").

### Tabs: up to 4 drafts and 4 docs
The **+** on the left of the tab row starts another notes draft; the
**+** on the right opens another `.md` file. Each side holds up to 4
documents. Notes tabs grow to the left of **Notes**, reader tabs to the
right of the first reader tab, so the two sides stay apart.
- Close a tab with its **×** or a middle-click. While a side has two or
  more tabs, any of them can close and the next one moves up. Closing the
  last reader doc leaves an empty **MD Reader** tab; the last notes tab
  stays.
- Closing a notes tab with text in it offers **Undo**. Closing a doc
  with unsaved changes asks first.
- Double-click a notes tab to rename it.
- `Ctrl/⌘+Alt+1`–`4` jumps between the tabs on the side you're on.
- All open drafts and docs, unsaved edits included, are kept in browser
  storage and come back after a reload.

### Notes pad
Where you draft. Auto-saves to browser storage as you type, so notes
survive between sessions — but the point is getting text out, not
storing it.
- **Copy all** to clipboard
- **Save** — save notes as a `.md` file under a name you choose. The
  suggested name comes from the tab (`notes.md`, `notes-2.md`, or the
  name you gave it), then from your last save. Chrome/Edge use the
  system save dialog; Safari/Firefox ask for the name, then download
- Live **token and word count** so you know it'll fit before you paste
- **Rendered / Source** toggle — read your notes formatted (headings,
  tables, annotation tags) without leaving the tab; double-click the
  rendered view to go back to editing
- **Annotate** `Ctrl/⌘+Shift+A` — picker that inserts an annotation tag
  (`[EDIT: ]`, `[WRONG: ]`, …) at the cursor
- **Markdown** `Ctrl/⌘+Shift+D` — picker with 14 CommonMark snippets
  (bold, italic, code, strikethrough, link, image, H1–H3, lists,
  blockquote, code block, divider); wraps selected text or inserts a
  placeholder
- **Clear** — can be undone with `Ctrl/⌘+Z`
- Spell check via browser (toggle in Settings)

### MD Reader
Open any local `.md` file and render it as formatted text — then mark
it up and edit it without leaving the tab.
- Headings, lists, bold, italic, inline code, links, images,
  blockquotes, fenced code blocks and **tables** (GitHub style, with
  column alignment; blank lines between rows are tolerated, as in
  tables pasted from AI chats)
- **Two modes:**
  - **Rendered** — double-click any block (paragraph, heading, list,
    table, quote, code block) to edit its Markdown right where it sits.
    `Esc`, `Ctrl/⌘+Enter` or clicking away finishes the edit. Only the
    block you edit changes; the rest of the file is kept exactly as it
    was. **+ New block** (or double-clicking empty space) adds one at
    the end.
  - **Source** — the whole file as plain Markdown.
- **Annotate** and **Markdown** pickers work in both modes
- **Undo / redo** — `Ctrl/⌘+Z` and `Ctrl/⌘+Shift+Z` step through block
  edits; a whole Source-mode session counts as one step
- **Save** (`Ctrl/⌘+S`) writes to disk, under a new name if you type
  one (the tab follows it); **• modified** shows
  unsaved changes, and the browser warns before closing with any
- **To Notes** — copies the document into the Notes tab (added below
  anything already there, never overwriting it)
- **Outline sidebar** (toggle in the action row) with collapsible
  sections:
  - **Jump to section** — highlights the section you're reading
  - **Annotations** — every tag in the document, grouped by type with a
    count; expand a type to see its notes and click one to jump to it
- Token and word count
- Nothing is uploaded — files are read locally via the FileReader API

### Annotation tags
Inline markers you insert into text to flag issues or changes needed.
Syntax: `[TYPE: your note here]` — e.g. `[WRONG: timeline is off]`.

Default tag types: `EDIT`, `WRONG`, `INCOMPLETE`, `SUPERFICIAL`,
`OVERSTATED`, `STALE`, `MOVE`, `CUT`.

Tags are colour-coded in the MD Reader and listed in the Annotations
sidebar. They are plain text, so they survive copy-paste into any AI
chat or text editor.

### Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl/⌘+Shift+A` | Annotate picker (in Notes, Source mode, or a block being edited) |
| `Ctrl/⌘+Shift+D` | Markdown picker (same places) |
| `↑` / `↓`, `Enter` | Move through and pick from either picker |
| `Ctrl/⌘+S` | Save the current tab |
| `Ctrl/⌘+Alt+1`–`4` | Switch between notes tabs / reader tabs |
| `Ctrl/⌘+Z`, `Ctrl/⌘+Shift+Z` | Undo / redo |
| `Esc` or `Ctrl/⌘+Enter` | Finish editing a block |

On a Mac, `Ctrl` also works for the two pickers, in case your browser
keeps the `⌘` version for itself.

### Theme picker
Ten themes, from lightest to darkest. Each square shows its theme's colour; the
choice persists across sessions.

| Theme | Look | Fonts |
|---|---|---|
| **White** | True white, black text, red accent | Libre Franklin |
| **Journal** | True white, blue accent, set like a printed page | Literata, Libre Franklin interface |
| **Paper** | Warm cream | Font setting |
| **Airmail** | Pale blue, navy text | Courier Prime |
| **Light** | Neutral grey | Font setting |
| **Dusk** | Mid-dark plum, gold accent | Fraunces headings, Karla text |
| **Semi-dark** (default) | Deep navy | Font setting |
| **Dark** | Neutral charcoal | Font setting |
| **Flexoki Dark** | Near-black, light orange headings | Font setting |
| **Black** | True black, near-white text, red accent | Schibsted Grotesk |

### Settings (⚙)
- **Content width** — slider from 400 to 1400 px controls whitespace on the sides
- **Font** — choose from Fira Sans (default), Source Serif 4, Alegreya, Newsreader, Montserrat, or IBM Plex Mono; applies to the themes without their own fonts (size applies to all)
- **Spell check** — toggle browser spell-check on the notes textarea
- **Table of Contents** — show/hide the outline sidebar in the MD reader
- **Annotations** — add or remove annotation tag types; changes take
  effect immediately in the picker and in the next MD Reader render

## MCP (optional)

Want an AI agent to read your notes and push formatted docs into the
Reader tab directly — no copy-paste, no save-then-open? See
[`mcp-server/`](mcp-server/) for a small local companion server
(`read_note`, `show_doc`) you can register with Claude Code. Opt-in only —
the plain static app above works exactly the same with or without it.

## Spell check notes

Spell check in the notes pad relies on the browser and OS:
- Works well in Chrome and Edge on Windows with language set to English
- Toggling the setting in ⚙ re-applies the `spellcheck` attribute, which can wake up a sluggish browser checker
- If underlines are not appearing, right-click the textarea → Check Spelling (Chrome) or enable spell check in browser settings
- Grammar checking is not available without a third-party API — the browser only flags spelling

## Files

| File | Purpose |
|---|---|
| `index.html` | App shell, tab panels, settings dialog |
| `theme.css` | Colour themes and all layout styles |
| `app.js` | All behaviour: topbar, tabs, theme, width, notes, MD reader, settings |
| `README.md` | This file |
| `mcp-server/` | Optional local MCP server — see [`mcp-server/README.md`](mcp-server/README.md) |

## Storage keys (localStorage)

| Key | What it stores |
|---|---|
| `contextPadTheme` | Active theme name |
| `contextPadTab` | Last active side: Notes or MD Reader |
| `contextPadNotes` | First notes tab's content |
| `contextPadNotesTabs` | Notes tab names and last saved filenames, the other notes tabs' content, active tab |
| `contextPadReaderDocs` | Open reader docs (text, unsaved edits, view mode), active doc |
| `contextPadWidth` | Content width preset |
| `contextPadSpellcheck` | Spell check on/off |
| `contextPadFont` | Selected font |
| `contextPadFontSize` | Selected font size |
| `contextPadTocVisible` | TOC sidebar shown/hidden in MD reader |
| `contextPadAnnotations` | User-configured annotation tag types |
| `contextPadNotesView` | Notes tab view: Source or Rendered |
