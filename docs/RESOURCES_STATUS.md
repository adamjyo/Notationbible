# Study resources: import status (paused 2026-11-24)

Resource importing is **paused**. The importer (`scripts/build_resources.py`) and its workflow
(`.github/workflows/import-resources.yml`, now manual-only) are kept as they are.

## Imported and live in the app
| Resource | Source | License | Result |
|---|---|---|---|
| KJV, ASV, YLT (Compare layer, verse panel) | scrollmapper/bible_databases `formats/csv` | MIT repo; texts public domain | 66 books each, ~31,100 verses |
| Jamieson-Fausset-Brown commentary | HelloAO Free Use Bible API (`/api/c/jamieson-fausset-brown/...`) | Public domain | 17,055 verse comments; 2 chapters unavailable |
| Easton's Bible Dictionary | garydavenport73/eastons-bible-dictionary-json | MIT; text public domain | 3,961 terms |
| Nave's + Torrey's topical Bibles | j86schroeder/topical-bible-search `dist/` | MIT; texts public domain | 5,941 topics, 181,879 verse links |
| Bible places | openbibleinfo/Bible-Geocoding-Data `data/` | CC BY 4.0 (attribution shown in the app) | 1,342 places, 1,335 with coordinates |

## Resources packs: Bible versions
| Version | Source | License | Result |
|---|---|---|---|
| KJV | javascripture/javascripture `bibles/KJV.json` (CrossWire KJV module) | Public domain | 31,102 verses, 348,153 Strong's-tagged phrases; 2.0 MB zipped |
| ESV (2011 text) | lguenth/mdbible `json/ESV.json` (Javascripture, from the CrossWire ESV2011 module) | © Crossway, all rights reserved; the source repo has no license. Publish only with Crossway's permission | 31,086 verses, 368,444 tagged phrases; 2.1 MB zipped. Source has lost the ESV's quotation marks and has no ESV footnotes or headings |
| WEB | text: eBible.org USFX via seven1m/open-bibles `eng-web.usfx.xml`; Strong's: javascripture `bibles/WEB.json` | Public domain | 31,098 verses, 333,088 tagged words (NT ~68%, OT ~39% in the source); 23 verses untagged; own paragraph breaks |

| ASV | `data/tr/asv.json` (scrollmapper) | Public domain | 31,086 verses; Strong's inferred from KJV/WEB/BSB, 90% of words |
| YLT | `data/tr/ylt.json` (scrollmapper); `...'` quotes and `--` converted | Public domain | 31,102 verses; Strong's inferred, 62% of words (wording far from the KJV) |
| Darby (DBY) | seven1m/open-bibles `eng-darby.zefania.xml`; `[ ]`, `{ }`, `*` removed | Public domain | 31,102 verses; Strong's inferred, 83% of words |
| Literal Text (ULT) | unfoldingWord `en_ult` USFM (git.door43.org, or the openbible-io/en_ult `upstream` mirror) | CC BY-SA 4.0; derivative, so named without the unfoldingWord® trademark, with the required attribution and list of changes | 31,103 verses; Strong's from the hand alignment (exact); own paragraphs |

Built by `scripts/build_version.py` in the **Build commentary packs** workflow and published with the commentary packs (`resources` branch and pre-release, `kind: "bible"` in packs.json).
Javascripture's WEB is damaged in places (Zechariah 2 is mixed with Haggai, Romans 16:25-27 missing, curly quotes lost), so eBible's text is the master and Strong's numbers are copied only onto identical words.
Other candidates: unfoldingWord ULT (CC BY-SA, word-aligned to Hebrew/Greek, USFM on git.door43.org), OEB (CC0, unfinished OT), OET (CC BY-SA, unfinished), ASV/YLT/Darby/BBE as full versions (public domain, no Strong's). Not free to redistribute: LEB, NET, GW, JUB (and the ESV above, without permission).

## Where it stopped / next steps

Note: after any import, `scripts/pack_data.py` merges small per-book folders into single files (the workflows run it). Artifacts hold at most 512 files; the app is ~313.
1. **WEB translation missing**: `formats/csv/WEB.csv` doesn't exist in scrollmapper. Check the real file name in their translation list (data/RESOURCES_REPORT.md was cut off before "W"), add it to `translations()` and rerun.
2. **More commentaries not yet imported**: Matthew Henry (complete), Adam Clarke, John Gill and Keil-Delitzsch are available from HelloAO (`helloao_commentary('<id>')`). Calvin, Gaebelein and F. B. Meyer are available in pillar-commentary-data. Watch the size: JFB alone is ~5 MB.
3. **Considered, not imported**: theographic-bible-metadata (people, places and events; CC BY-SA, share-alike), MACULA Greek/Hebrew syntax (CC BY 4.0), public-domain BSB audio (Barry Hays narration), chronological reading-plan data.
4. **Reports**: `data/RESOURCES_REPORT.md` (what each candidate repo contains) and `data/RESOURCES_IMPORT.md` (counts from the last import).

## Also pending (not a resource import)
- WordPress plugin: **done** (`wordpress/`, updates itself from GitHub releases; see README → WordPress plugin).
