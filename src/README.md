# The reader's code

`app.js` is built from the files here, joined in name order:

    node scripts/build_app.mjs          # build app.js
    node scripts/build_app.mjs --check  # does app.js match? (the plugin build and the Tests workflow run this)

Edit these files, never `app.js` itself. The files share one block scope (the first opens `{`, the last closes
it), so each is a slice of one script rather than a module: anything defined in one is visible in the others.

| File | What's in it |
|---|---|
| 01-core.js | helpers, layers and settings, data loading, references, Bible Numbers, state, the text-offset engine |
| 02-ink.js | highlighter and pen colours, brush-style highlights, drawing marks and note boxes on the text (`applyMarks`) |
| 03-chapter.js | which notes show and their colours, drawing a chapter: verses, layers, notes in the text |
| 04-books.js | other books (ePub, PDF, Gutenberg, free books), their account copies |
| 05-menu.js | the menu, panels (sheet), toast, the address picker |
| 06-panels.js | the verse panel, lexicon and concordance, search, studies |
| 07-saved.js | Highlights & notes (search, filters), offline reading, journal, backup and restore |
| 08-markup.js | selecting and marking text, the toolbar, the pen |
| 09-notes.js | notes written in place, dictation, read aloud |
| 10-settings.js | Settings, Credits, the iPad view |
| 11-notetree.js | NoteTrees |
| 12-resources.js | translations, topics, places, dictionary, reading plans |
| 13-clicks.js | the page-wide click handler |
| 14-accounts.js | reader accounts and syncing |
| 15-store.js | commentary packs, Load Resources, Thru the Bible audio, devotionals |
| 16-start.js | start-up |
