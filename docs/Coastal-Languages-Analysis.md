# Tulu, Sanskrit, Konkani, Arabic, Persian - analysis for "PDF / File to Voice" (V4.4.3)

Client need: children (fishermen's families, South Canara) read **Tulu, Sanskrit, Arabic and Konkani**; Persian is added. Rule kept from the start of the project:
**the voice accent must be strictly South Indian / Indian.** This report says what exists for each language - translation, voice ("play"), script for preview, free sources -
what was checked, what could not be checked, and what the application now does.

Checked on 13 November 2026 with the public documentation named in each line. "Not found" means: not in the pages I could read - verify before you promise it to the client.

## 1. Summary table

| | Tulu | Sanskrit | Konkani | Arabic | Persian |
|---|---|---|---|---|---|
| Script(s) | Kannada script (today); Tulu-Tigalari (historic, Unicode 16, 2024) | Devanagari (also Kannada script, Tigalari) | Devanagari (Goa), Kannada script (South Canara), Roman | Arabic (right to left) | Persian alphabet (right to left) |
| Translate - Sarvam | no | **yes** (sa-IN) | **yes** (kok-IN) | no | no |
| Translate - Azure Translator | not found | not found | **yes** (gom) | **yes** (ar) | **yes** (fa) |
| Translate - Google Cloud Translation (key) | Google Translate web has Tulu since June 2024; Cloud API list: checked live by the service | **yes** (sa) | **yes** (gom) | **yes** (ar) | yes (fa) |
| Translate - Microsoft Edge on this PC (Translator API) | not expected | not expected | not expected | asked live (`availability()`) | asked live |
| Voice (Edge Natural, free) - native | **none** | **none** | **none** | exists (many Arab locales) - **not used: not an Indian accent** | exists (fa-IR) - **not used: not an Indian accent** |
| Voice used (Indian accent only) | Kannada (India) | Kannada (India) with Kannada script, or Hindi (India) with Devanagari | Kannada (India) with Kannada script, or Marathi (India) with Devanagari | Urdu (India) | Urdu (India) |
| Script preview | Kannada script | Devanagari <-> Kannada, letter for letter | Devanagari <-> Kannada, letter for letter | Arabic, right to left | Persian, right to left |
| Reading PDF by picture (OCR, Tesseract) | `kan` | `san` | `mar` (Devanagari) / `kan` | `ara` | `fas` |

## 2. What was found, source by source

**Microsoft Azure AI Translator** (Microsoft "Translator language support" table): lists Arabic (ar), Persian (fa) and Konkani (gom). I did not see Sanskrit or Tulu in the parts of the table I could read.

**Microsoft Edge / Azure neural voices** (Azure Speech "language and voice support", voice lists): Persian (Iran) has fa-IR Dilara and Farid; Arabic has voices for many Arab locales (ar-SA, ar-EG, ar-AE ...). No Tulu, Sanskrit or Konkani voice was found. These Arabic / Persian voices have Saudi / Egyptian / Iranian accents - **they are not used**, because of the Indian-accent rule.

**Microsoft Edge built-in Translator API** (Microsoft Edge documentation): a developer preview (Edge Canary / Dev 143 or later, flag `edge://flags/#edge-translation-api`); the models are downloaded by Edge itself on first use; Microsoft publishes no language list - the page asks `Translator.availability()` per language pair. So the reader tries Edge first for English -> Arabic / Persian and falls back to the service when Edge says "unavailable".

**Sarvam AI** (docs.sarvam.ai): Sarvam-Translate covers all 22 scheduled languages incl. Konkani (kok-IN) and Sanskrit (sa-IN). Bulbul v3 voices (text to speech) are listed only for bn, en, gu, hi, kn, ml, mr, od, pa, ta, te: **no Konkani, Sanskrit, Tulu** - so the Kannada / Hindi / Marathi voices are used. The speech recogniser (Saaras) lists kok-IN and sa-IN (not used here).

**Google Cloud Translation** (Google Cloud docs and release notes): the language list has Konkani (gom), Sanskrit (sa) and Arabic; Persian is a standard language. Tulu: Google announced Tulu for Google Translate (web) on 27 June 2024 among 110 new languages (Udayavani, South First). I could **not** confirm that the paid / free-quota Cloud API lists Tulu - so `GoogleEngine` asks `GET .../languages` once and uses Tulu only if the answer contains `tcy`. Cloud Translation has a monthly free quota (check the current amount on your Google Cloud billing page). The unofficial web endpoint of Google Translate is not used (against the terms of service, may stop at any time).

**Tulu research and archives** (all found, none downloaded - this environment cannot reach them):
* Tulu is written in the Kannada script today; Tulu-Tigalari was added to Unicode 16.0 in 2024 (80 characters); Tulu Wikipedia is written in the Kannada script. No Edge voice or common font reads Tigalari, so it is **not used** for reading; Kannada script is.
* "A Tulu Resource for Machine Translation" (Narayanan and Aepli, LREC-COLING 2024): first English-Tulu parallel data (extension of FLORES-200) and a research translation model (code: github.com/manunarayanan/Tulu-NMT). "KT2: Kannada-Tulu Parallel Corpus" (Hegde and Shashirekha, Mangalore University, ICON 2023).
* Internet Archive: Brigel, *A Grammar of the Tulu Language* (1872) - `archive.org/details/grammaroftululan00briguoft`; Manner, *Tulu-English and English-Tulu Dictionary* (1886) - `archive.org/details/tuluenglishengli02mnuoft`. Also the Basel Mission Archives (bmarchives.org), the Tubingen OpenDigi copy, and the online dictionary tuluworld.org (cited by Omniglot). These are 19th-century works (old spellings): good to **build a teacher-checked school glossary**, not a modern translator.
* Conclusion: **no free, reliable machine-translation service for Tulu exists today.** The application therefore (1) uses your own Tulu service if you host one (`coastal.custom.url`), (2) Google if its API lists Tulu, (3) a local AI (Ollama) marked "experimental - a teacher must check", and (4) otherwise translates to Kannada (the script and voice of Tulu) and tells the child why.

**Sanskrit / Konkani archives:** not researched in depth in this round. Wikimedia has Sanskrit and Konkani (Goa) Wikipedias and Wikisource that can supply checked text; verify licences before bundling any text.

## 3. Voices - the accent rule

Edge's Natural voices have **no** Tulu, Sanskrit or Konkani voice. Nothing in the application speaks with a foreign accent:

* Tulu -> Kannada (India) voice (Tulu shares Kannada's script and most of its sounds).
* Sanskrit and Konkani -> the child chooses the script. **Kannada script + Kannada voice** is the default for South Canara (it keeps the final -a of Sanskrit words, which the Hindi voice often drops). **Devanagari + Hindi voice** (Sanskrit) or **Marathi voice** (Konkani) is the alternative.
* Arabic and Persian -> **Urdu (India)** voice, which reads the Arabic script with Indian sounds. It is **not** a Quran-recitation (tajweed) voice and some Arabic letters are pronounced the Urdu way. Say this to the client.
All five are approximations. Honest limit: I could not listen to the Edge voices in this environment.

## 4. What the child sees

* The language list has a new group **"Coastal Karnataka, Sanskrit, Arabic, Persian (new)"**; the nine existing languages and their groups are unchanged.
* **"This PDF is written in"** - Tulu, Konkani, Sanskrit cannot be told from Kannada / Hindi / Marathi by the writing system alone. The page makes a *suggestion* (for example "looks like Sanskrit: verse marks, no Hindi words") and the child / teacher confirms. Arabic, Persian and Urdu are told apart automatically from their letters.
* **"Script for reading"** (Sanskrit, Konkani): the "Reading now" box and the voice use the chosen script; the "Original" box keeps the PDF as it is.
* Arabic and Persian text is shown right to left.

## 5. Analyze: what happens to a PDF in each language (server)

1. Text is taken from the PDF; Arabic / Persian letters stored as *presentation forms* are turned into plain letters; the Arabic elongation stroke is removed; Indic text is put in the composed Unicode form (so Marathi, Konkani, Tulu, Sanskrit spell the same word the same way).
2. A page with a damaged legacy-font text layer is not read; it gets the right picture-reading language: `ara`, `fas`, `urd`, `kan`, `hin+mar`.
3. Page numbers in Devanagari, Kannada, Arabic-Indic or Persian digits are dropped; the end of a Sanskrit verse (double danda) and the Urdu full stop end a paragraph.
4. Language: Arabic script -> Arabic / Persian / Urdu from the letters (Urdu stays Urdu when the letters do not say); Devanagari -> Hindi / Marathi (as before); Kannada script -> Kannada (Tulu, Konkani are chosen by the user).
Marathi PDFs were already supported; the changes above (digits, verse ends, composed text, picture-reading) apply to them too.

## 6. What could not be tested here
No Maven (the Spring layer is only compile-checked against stubs; the framework-free core, the engines with fake networks, the proxy and the browser page were run), no Edge browser (voices, on-device translator), no keys (Sarvam, Azure, Google, Ollama were never called), PDFBox was not available (PDF text-layer behaviour of the samples was checked with poppler's pdftotext). Please run `AutoBuild.bat`, set the keys and try the files in `samples/` once on the school PC.

## 7. Recommended set-up for the client
1. Sarvam key (Sanskrit, Konkani) and Azure key (Arabic, Persian, Konkani) or one Google key (all four) in `config/cloud-secret.properties`.
2. Tulu: ask Mangalore University / Karnataka Tulu Sahitya Academy about a hosted Tulu model; until then Google (if listed) and Ollama are experimental - **a Tulu-speaking teacher must check pages before children use them**.
3. For Arabic as a religious school subject, add a recitation voice only with the client's religious teacher's approval - outside the Indian-accent rule, so it is not built in.
