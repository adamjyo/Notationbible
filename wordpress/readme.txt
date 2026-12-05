=== Notation Bible ===
Contributors: notationbible
Tags: bible, scripture, strongs, interlinear, commentary
Requires at least: 5.8
Tested up to: 6.8
Requires PHP: 7.4
Stable tag: 1.33.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

The complete Berean Standard Bible reader with Strong's numbers, interlinear, commentaries, highlighting, notes and NoteTrees.

== Description ==

Notation Bible adds a full Bible reader to your site at /bible/ (you can change the address).

* All 66 books of the Berean Standard Bible (BSB), with its headings, paragraphs and footnotes
* Strong's numbers and a Greek and Hebrew concordance
* Greek and Hebrew interlinear for every verse
* Cross-references, the Jamieson-Fausset-Brown commentary, KJV, ASV and YLT to compare
* Easton's Bible Dictionary, Nave's and Torrey's topics, Bible places
* Highlighters, pens, sticky notes and NoteTrees (with Apple Pencil support)
* Read aloud and dictation

Readers can sign in with a username and password to a Notation Bible account (separate from WordPress users; no email is used) so their highlights, notes, NoteTrees and settings follow them to every device. Without an account, notes are saved in the reader's own browser. Manage reader accounts under Notation Bible → Readers.

Put the reader in any page or post with the shortcode:

`[notation_bible]` or `[notation_bible ref="John 3:16" height="80vh"]`

= Updates =

The plugin updates itself from its GitHub releases (https://github.com/adamjyo/notationbible/releases). WordPress shows new versions on the Plugins and Updates screens like any other plugin, and automatic updates are switched on when the plugin is first activated. Notation Bible → Settings shows the installed and latest versions and has a "Check for updates now" button.

== Changelog ==

= 1.33.0 =
* Study groups (with reader accounts on): start a group or join one with its 8-letter code. Each member chooses whether to share their notes with the group (off until they turn it on; only notes are shared, never highlights or anything else). Shared notes on the chapter you're reading appear in the text with the writer's name. The person who started a group can rename it and take someone out; anyone can leave.
* Faster start: the 4 MB Greek and Hebrew lexicons no longer hold up the first chapter. They load a moment later, or when you first tap a word.

= 1.32.0 =
* Easier to see: Settings › Look has High contrast (brighter text, stronger lines) and Bigger buttons (larger menu items, buttons and labels). Text size now goes up to 40, and commentary, notes and other boxes in the text grow with it. Every control has a name for VoiceOver.
* Welcome tour: four short cards for someone new (highlighting by dragging, writing a note, the menu). Settings can show it again.
* Search everything: after the Bible, search looks in your books, your devotionals and the commentary you've chosen on the book you're reading.
* Read for me: a sleep timer (15 or 30 minutes, an hour, or the end of the chapter). The page follows the reading, and waits if you scroll away yourself.

= 1.31.0 =
* Simpler menus. The menu has Tools (Read for me, Highlights & notes, Devotionals, My books, Reading plans, NoteTrees, Load Resources), Show (Commentary, Studies, My notes, Footnotes, Cross refs, Strong's, Interlinear, Compare) and one Settings button.
* Settings is one short page in groups: Text, Look, Read aloud and Offline; how each layer shows is folded away underneath, and Credits fold away too. Dark mode and Bible Numbers moved from the menu into Settings.
* Removed: the Preset row, the second commentary picker and the Typeface choice (Sofia Sans throughout). Reading plans is a menu item; a plan can be paused and resumed from it.

= 1.30.0 =
* Highlights & notes: a search box finds any note or highlight by its words or its place (the words you searched for are underlined), colour dots show one colour at a time, and Sort lists them newest first or in Bible order with book headings.

= 1.29.0 =
* Home-screen app: added to a phone's or tablet's home screen, the reader now opens full screen like an app, without the browser bar, under your site's name. The top bar and panels keep clear of the notch, and the status bar matches dark or light mode. (If you added it before, remove it and add it again from Safari's Share menu to get this.)

= 1.28.0 =
* Offline reading: the reader keeps itself and the whole Bible text on the device, so it opens and reads with no internet. Commentary, devotionals and books you've opened are kept too. Notes made offline stay on the device and sync when you're back online. Settings shows when it's ready.

= 1.27.0 =
* Books follow you: when you're signed in, a copy of each book you open (ePub, PDF text, Gutenberg import) is saved to your account, so it opens on your other devices too. Books opened before signing in are copied up when you sign in. Removing a book removes its copy. A PDF's original page images stay on the device you opened it on.
* Resources: everything you've added has a clear Remove button (Bibles, commentaries, devotionals, audio and free books), with Undo. Your highlights and notes made in it are kept.

= 1.26.0 =
* Notes are written right in the text, in the same box a saved note shows in. After you highlight, a note box opens under the verse; write in it and Save, or Close to keep just the highlight. The floating note card is gone.
* Notes in commentary, devotionals, studies and footnotes now sit in the text as boxes too (no more small note icons), and are written and edited in place.
* Highlights & notes: Save journal makes a page of your highlights and notes in Bible order, to read or print. Back up saves everything you've marked to a file; Restore a backup brings it back on this or another device without overwriting anything.

= 1.25.9 =
* Automatic browser tests: 23 test files now live in the repository and run on GitHub with every change, so a broken feature is caught before it reaches your site.

= 1.25.8 =
* New commentary in Load Resources: SIL Open Translator's Notes, verse-by-verse notes that follow the BSB's wording (36 books so far; CC BY-SA 4.0, SIL International, via Bible Aquifer).

= 1.25.7 =
* The version in the top bar is plain text (no arrow); click it to pick another version.

= 1.25.6 =
* The version in the top bar is a dropdown: its full name (its abbreviation on a phone). Pick another version from it, or Get more versions.

= 1.25.5 =
* The version, (BSB), sits on the left of the top bar.

= 1.25.4 =
* The version now sits in the top bar as (BSB), left of search; tap it to switch versions. It's gone from the chapter heading.
* No Notation Bible name or icon in the top left.

= 1.25.3 =
* The chapter heading is tighter: "Chapter N" sits right under the book's name.

= 1.25.2 =
* New "iPad view" switch in Layers & settings (on computer screens): shows the app at iPad size inside a device frame, so the mobile layout can be seen on the web. Rotate and Exit buttons sit above the frame.

= 1.25.1 =
* Eraser: rubbing it over highlighted words now erases them as it passes (before, only a tap did, and a rub left slivers of colour). Erasing a word also clears the spaces and punctuation beside it.
* Highlighting over words that are already highlighted now replaces the old highlight instead of stacking a second one under it.

= 1.25.0 =
* Read for me now plays a real human recording of the Berean Standard Bible (free, public domain) instead of the computer voice, highlighting each verse as it is read. Pause, previous/next verse, speed and lock-screen controls work; the computer voice remains as an option in Settings and as the fallback.
* Fixed: reading stopped at the end of a chapter instead of carrying on to the next one.

= 1.24.6 =
* Read for me on iPhone: the page now declares it plays audio (so the silent switch no longer mutes it) and the reading bar shows live status (speaking, no sound, or the error).

= 1.24.5 =
* Read for me: more reliable start in Safari and Chrome (a language is set on every utterance, a new one waits a moment after a stop, the spoken text is kept so reading does not stall), and a message appears if nothing starts speaking.

= 1.24.4 =
* Touch screens: a quick tap no longer highlights a word (with the Highlighter or Select in hand it just toggles the note on highlighted words), a drag across the text selects and highlights, and press-and-hold shows the word's Strong's number, also with the Highlighter in hand.

= 1.24.3 =
* The pen and eraser no longer select text: a drag draws (or erases), and any text selected before is cleared when you pick the pen. (Fix aimed at Safari.)

= 1.24.2 =
* Section headings are now larger, bold and italic, bigger than the verse text.

= 1.24.1 =
* With the Commentary layer off, the key icons stay at the start of verses that have commentary, so you can still open one verse's commentary on its own.

= 1.24.0 =
* A key icon at the start of each verse that has commentary opens and closes that commentary in the text. The Commentary switch still shows or hides all of it (and clears the individual choices).

= 1.23.2 =
* Showing, hiding or editing a note (or highlighting, or changing a setting) no longer jumps the page: it stays where you are. Opening a different chapter or verse still scrolls to it.

= 1.23.1 =
* Press and hold a word to open its Strong's number and lexicon entry, even when the Strong's layer is off.

= 1.23.0 =
* Notes no longer open a side panel. Click a note's words to write in it right there; click away to save, Esc to cancel. Dictate and Delete sit under the note while you edit.
* Click the highlighted words a note hangs on to hide or show that note in the text.
* The Notes switch (menu and Settings) shows or hides all notes at once; each note can still be toggled on its own either way.

= 1.22.2 =
* No post-it icons in the text beside notes: notes show as boxes with their own pencil. (A note on commentary or a study keeps its icon.)
* Settings: the version dropdown is labelled Version.

= 1.22.1 =
* Note boxes are tighter: less space around the writing.

= 1.22.0 =
* Books: read, highlight, write notes, draw and make NoteTrees in books other than the Bible. My books in the menu lists them.
* Import from Gutenberg: search Project Gutenberg's 70,000 free books inside the app and import one in a tap. The site fetches the book (browsers can't download from gutenberg.org themselves) and keeps a copy, so each book is fetched once.
* Open your own PDF or ePub. ePubs keep their chapters; PDFs are reflowed into paragraphs (chapters from the PDF's outline) with an Original pages button to see the real pages. Your files stay on your device.
* Creeds, confessions and catechisms in Load Resources: the ecumenical creeds, Westminster Confession and Catechisms, 1689 London Baptist Confession, Heidelberg Catechism, Belgic Confession, Canons of Dort and more, with Scripture proofs linked to the Bible.
* PDF reading by pdf.js 4.10 (Mozilla), loaded only when a PDF is opened.

= 1.21.1 =
* Real brush ends on highlights: bristle fingers, a split start, a dry stepped edge, and ends that feather out or finish with a lip of paint, all drawn with soft curves. Each highlight gets its own mix.
* Fixed: when a highlight ended where a line wraps, its end could show as a block in the margin.

= 1.21.0 =
* Smoother highlights: one even coat across the words with soft, rounded ends (no seams or streaks between words).
* Pressure-sensitive highlighting: with an Apple Pencil or stylus, how hard you press sets how thick and how deep the highlight is. With a finger or mouse each highlight varies a little (80–100%), like a real highlighter.

= 1.20.2 =
* Highlights are the same colour as their swatch, laid on nearly solid like real highlighter, with dark text on them in dark mode too. A note's box is the colour of its highlight. Note text is smaller.

= 1.20.1 =
* My notes always sit in the text when they're on. Switching them off and on in the menu used to bring them back as markers that opened a separate panel; the Markers option for notes is gone and anyone on it is moved back to notes in the text.

= 1.20.0 =
* Highlights look like real brush highlighter: soft pastel paint with wandering edges and dry-brush gaps, a ragged start and a tail that feathers out. New pastel highlighter colours to match.

= 1.19.1 =
* Home-screen icon: the [N] logo over the highlighted "Notation" over "Bible", as a PNG touch icon (iPhones ignore SVG icons and showed a plain "N"), plus a web app manifest for Android.

= 1.19.0 =
* New look: Sofia Sans Extra Condensed for the Bible text and the whole interface, and a blue accent colour. Notes keep their own handwriting and text fonts. Source Serif is still available under Typeface.

= 1.18.0 =
* Commentary, Studies and Reading plans are each one menu row with a dropdown and a toggle. Commentary: pick which one, switch it on or off. Studies: open a study, show studies in the text. Reading plans: pick a plan; the toggle pauses it and keeps your progress.

= 1.17.4 =
* One Devotionals item in the menu. It opens the devotional you read last, with a switch at the top between Morning & Evening and Faith's Checkbook (when both are in your library).

= 1.17.3 =
* Menu labels stay on one line; long descriptions beside them are cut short instead of overlapping.

= 1.17.2 =
* Menu labels: Read for me, Studies, Devotionals (Morning & Evening), Load Resources.

= 1.17.1 =
* Bible Numbers also cover references inside section headings, commentary, studies, devotionals, footnotes and notes (Joh 1:2 shows as 43:001:002). The author's wording is kept underneath, so highlights in that text stay put.

= 1.17.0 =
* Verse addresses: a Bible Numbers switch in the menu (and Settings → Verse addresses) shows every address in the app as 43:003:016 instead of John 3:16 — passage bar, verse panels, cross references, commentary, search and copied verses. Traditional addresses are the default.

= 1.16.0 =
* Bible Numbers: numeric verse addresses from the new standard at github.com/adamjyo/biblenumbers (John 3:16 = 43:003:016). Links like #43:003:016 or #43003016 open the verse; search accepts them; a verse's panel shows its Bible Number with a Copy button; the chapter heading shows the chapter's (43:003); copied verses end with theirs. Settings → Bible Numbers shows or hides them. Credits name the standard.

= 1.15.0 =
* Thru the Bible with Dr. J. Vernon McGee, in Resources under Audio: once added, the radio episodes that teach a chapter show under its heading (and on a verse's panel) and play in a small player, straight from Thru the Bible's own podcast feed, with a link to the episode on OnePlace. About 1,280 episodes; the index is rebuilt weekly.
* Settings → Credits: every translator, author, editor, data source and font the app uses, with licences and links.

= 1.14.0 =
* Spurgeon in Resources: Spurgeon's Expositions (his verse-by-verse comments as he read Scripture to his congregation, with his Matthew commentary, The Gospel of the Kingdom), and Spurgeon's Sermons (2,231 sermons from the New Park Street and Metropolitan Tabernacle Pulpit, each under the verse it preaches on, loaded a chapter at a time).
* A second devotional: Spurgeon's Faith's Checkbook, a promise for every day of the year. Each devotional added from Resources gets its own menu item.
* Study resources: packs split by chapter install correctly, also as private packs.

= 1.13.1 =
* Private packs: Notation Bible → Study resources can upload a pack .zip that only logged-in WordPress users can read, for a staging site behind a login. The files are kept in a hidden folder and handed out by the plugin only to logged-in users, and the reader lists the pack only for them.

= 1.13.0 =
* Bible versions: the KJV, WEB, ASV, YLT, Darby and the Literal Text (ULT) are downloads in Resources, and settings has a Bible version menu. Strong's numbers, the concordance and search work in each version; the interlinear lines up the Greek or Hebrew under that version's own words; commentary, cross references, studies and notes follow the verse in any version. Highlights stay with the version they were made in.
* Resources and settings list Bible versions and commentaries separately.
* Install the Bible versions for the whole site from Notation Bible → Study resources.

= 1.12.1 =
* Switching Commentary on shows the comments in the text, in full, instead of as icons. Readers who had it on as icons are moved over once; Markers can still be chosen in settings.

= 1.12.0 =
* Store: a new menu item lists free commentaries and devotionals; a Free button adds one to the reader's library. Eleven new commentaries: Matthew Henry, Tyndale Open Study Notes, John Calvin, Barnes' Notes, Geneva Bible notes (1599), F. B. Meyer, Spurgeon's Treasury of David, Matthew Poole, the Pulpit Commentary, Ellicott and MacLaren's Expositions. Devotional: Spurgeon's Morning and Evening.
* A Commentary dropdown (in the menu, the verse panel and settings) picks which commentary from the library is shown. Long comments fold behind Read all.
* Devotionals added from the Store appear in the menu; Morning and Evening opens on today's reading.
* Cross references now come from the Treasury of Scripture Knowledge, grouped by the words in the verse they explain (OpenBible.info can still be chosen in settings).
* Abbreviated references in commentaries (Psa 23:1, Jn 6:33, 1 Cor. 13:4) are now links.
* New admin page, Notation Bible → Study resources: optionally install the commentary packs on this site so they are served from it instead of GitHub.

= 1.11.4 =
* Removed the down arrow beside the passage name.

= 1.11.3 =
* Menu: removed "Go to book and chapter" (the passage name at the top opens the picker) and the Reading / Study / Original preset buttons.

= 1.11.2 =
* Removed the leftover "Preview commentary" from the early demo. Jamieson-Fausset-Brown is the commentary.

= 1.11.1 =
* Removed the Scofield Reference Notes commentary.

= 1.11.0 =
* Search opens out of the search icon as a floating field, with results in a window that grows under it (no side panel). Enter opens the first result; Escape or a click outside closes it.
* Search removed from the menu, since its icon sits beside the menu button. The icon now stays visible on the smallest phones.
* A Strong's number shows a lookup button instead of opening the lexicon while you type.

= 1.10.0 =
* New address picker: three spinning wheels, Book, Chapter and Verse, with Cancel and Go. Type a letter to jump to a book; arrow keys step a wheel.
* Psalm 119 section headings show their Hebrew letters (they showed codes like &#1488;).

= 1.9.3 =
* A note's box now always takes the colour of the highlight it sits on (older notes saved with an ink colour showed grey).

= 1.9.2 =
* Verse markers: commentary is a small book icon, cross references a chain link.

= 1.9.1 =
* Removed the BSB badge and the "Berean Standard Bible" label under chapter titles (until more translations are offered).
* Phones: the passage bar is centred at the top; long book names are shortened there (Song 8, 1 Thess 5).

= 1.9.0 =
* The pen draws freely on the page: circle words, underline, scribble in the margins, with a finger, Apple Pencil or mouse. Each drawing is tied to the word nearest its middle, so it stays in place when the text size or screen width changes. On phones and tablets two fingers scroll while the pen is in hand. The eraser rubs drawings out (only its colour, when it has one). Drawings sync with reader accounts.

= 1.8.3 =
* One toolbar for everything: selecting text no longer opens a second bar. The toolbar comes out and says what's selected; a colour highlights it, a tool (pen, highlighter, eraser, select to copy) acts on it once, and NoteTree makes a NoteTree from it.

= 1.8.2 =
* Highlights look hand-drawn: a chisel-tip marker stroke with an angled start, a blotted end, uneven edges, a second darker pass and faint streaks.
* Notes on long passages no longer get gold [ ] brackets; their words are highlighted like any other.

= 1.8.1 =
* Menus, buttons and the toolbar use IBM Plex Sans.

= 1.8.0 =
* The Bible text and chapter titles use Source Sans 3. Readers can switch to Source Serif in the reading settings (Typeface).

= 1.7.5 =
* The pop-up Post-it uses the same handwriting as saved notes.

= 1.7.4 =
* Notes under verses are written in a handwriting font (Architects Daughter).

= 1.7.3 =
* Phones and tablets: drag a finger sideways across the text to select it, in place of press-and-hold. Up-and-down drags still scroll.

= 1.7.2 =
* Select tool: selecting text pops up a Copy button. It copies the Bible text (no verse numbers, markers or interlinear rows) with its reference.

= 1.7.1 =
* The note that pops up after highlighting looks like a Post-it in the highlight's colour, with handwriting.

= 1.7.0 =
* Highlighting pops up a note card under the highlight (close it with the X to keep just the highlight). A note takes its highlight's colour, and erasing that colour removes the note too.
* The toolbar's third button makes a NoteTree from the selected verses (or tap a verse).
* New Select tool, for selecting text to copy without marking it.

= 1.6.1 =
* Notes have their own colour (the highlighter colours), separate from the pen: with Note in hand, the Colour button sets the note's colour. The note's box and sticky marker are tinted with it.
* Notes under a verse show only what you wrote (no "My note" label).

= 1.6.0 =
* New markup toolbar with three buttons: the current tool, its colour, and Note. Tool swaps the bar for Pen, Highlighter and Eraser; Colour swaps it for that tool's colours; picking one brings the three buttons back. The bar stays the same size, and each tool keeps its own colour. Tucked away, it shows the current tool over a line in its colour.

= 1.5.1 =
* Safari: the tab shows the title (NotationBible.Com) instead of "Untitled" after moving between chapters.

= 1.5.0 =
* Notes and markup are kept reliably: reader-account answers are never cached by the host or a caching plugin, an old cached copy can never remove notes, reopening the app never clears notes from the device, and the reader always opens at the site's own address (www and non-www keep notes separately).
* Readers who aren't signed in get a one-time reminder to sign in so their notes are saved in the site's database.
* A small pencil at the end of a note edits it.
* The eraser can be set to one colour, to erase only that colour; set to All colours, rubbing over a note deletes it (with Undo).

= 1.4.5 =
* Fix: a note shown under its verse no longer covers the whole page with a gold tint; it sits in its own row beneath the verse it belongs to.

= 1.4.4 =
* Account screens: the icon sits over NotationBible.Com on one line.

= 1.4.3 =
* Logo on the account screens: the purple highlighter is on Notation, with Bible.Com beneath.

= 1.4.2 =
* Logo on the account screens: the word Notation no longer has brackets around it.

= 1.4.1 =
* The collapsed markup toolbar is a highlighter button centred at the bottom of the page.

= 1.4.0 =
* New NotationBible.Com logo: the icon is the menu button and the browser-tab icon, and the sign-in, create-account and password screens show the icon over the stacked name.

= 1.3.1 =
* The browser tab shows "NotationBible.Com" (changeable in Notation Bible → Settings → Browser tab title).

= 1.3.0 =
* Reader accounts use a username instead of an email address, and nothing is emailed. To set up an account or reset a password, make a password link on the Readers page and send it to the reader yourself. Existing readers get a username made from their email name.

= 1.2.1 =
* Interlinear: highlights and selections cover only the English words, not the Greek and Hebrew rows beneath them, and no slivers of colour appear between word blocks.

= 1.2.0 =
* The Bible can be the site's home page (Notation Bible → Settings → Home page). Sites whose home page is still WordPress's empty default switch to it automatically.

= 1.1.1 =
* Forms no longer move the cursor back to the first box after you start typing.

= 1.1.0 =
* Reader accounts, separate from WordPress users: readers sign in from the Bible's menu and their highlights, notes, NoteTrees and settings sync across devices.
* New Notation Bible admin menu with a Readers page (add, disable, delete, send password links, sign out everywhere) and switches for accounts and sign-ups.

= 1.0.1 =
* Updates still arrive when the site cannot reach WordPress.org.

= 1.0.0 =
* First WordPress release: full-page reader, shortcode, settings page and automatic updates from GitHub.
