# V5.4.4 (7 Dec 2026) - owner's screenshot 11:46: "Idle guard - The server does not answer", DARCL not responding; an idle application must never show as a weakness
Built on V5.4.3. NO new server, port or process: everything runs inside the existing 8089 application and page. Voice, player, language list, previews and screens are NOT changed.
1. **AWAKE GUARD** (NEW package `com.org.pdfplatform.awake`, `/api/v1/awake`, JUnit `AwakeServiceTest`): REST = page hidden 5 min / unused 20 min -> this application drops to
   BelowNormal priority and hands its memory back to Windows (Edge gets the PC); the port stays open, nothing is stopped. WAKE = a mouse move, key, click, tab switch or any
   `/api/` request -> Normal priority at once, every Camel service (8098, 8099, 8101-8104) and Kong (8000) checked in parallel. Everything goes to `logs/awake-guard.log` (Log check lists it).
2. **Page side** (NEW `js/v544-awake.js`): keep-awake lock from the first second (V5.3.1 took it only after Analyze), one-minute heartbeat, patient wake (3/6/10/15/20 s tries, no
   message), no lost clicks (page calls wait for a running wake). The robot waves with bright eyes = the "awakened response". Idle / sleep words are no longer shown.
3. **Instant refresh + resume** (NEW `js/v544-resume.js`): the user's place (PDF name, page, language, mode, voice, reading) is kept in the TAB only. If the server misses the first quick
   check after a window switch, the page refreshes once by itself and puts the lists back; the same PDF chosen again jumps to the saved page. A new launch starts fresh as before.
4. **Idle guard V5.3.1 fixed**: one card instead of two, no 4-second verdict, neutral words. **DARCL chip** shows "waking" instead of Off during a wake.
5. **Robot**: console writes can no longer freeze the watch loop (a click into the black window stopped the heartbeat); QuickEdit off for that window.
6. **Kong 24/7**: `restart: always` + 30 s health check in both compose files (Docker Desktop must start with Windows).
7. **DARCL probes** (robot): a service that listens but never answers (frozen) is restarted after about 90 s; after a Windows sleep the counters start again; `actions` / `hung` in `/api/v1/darcl/status`.
8. **Servers stay on until the user stops them** (owner, 7 Dec 2026, after "localhost refused to connect"): (a) the robot never gives up for ever on a service that keeps stopping - it pauses
   `retry.pause.minutes` (5) and starts it again, again and again; (b) the robot writes `logs/darcl.alive` with every beat and removes it ONLY on a stop on purpose (a key in the Run_All window /
   `robot.jar stop`); (c) NEW small user task "WebNine PDF Voice - revive" (every 3 min, no window, no administrator; `scripts/Revive.vbs` -> `scripts/Revive.ps1`, registered by
   `hooks/pre-run.d/30-register-revive.ps1`): marker present + port 8089 closed + no robot (or a robot silent for 2 min) -> starts the robot again from `logs/revive.cmd` (written by Run_All.bat),
   `ROBOT_NO_BROWSER=1` so no new window opens, at most 6 times an hour, written to `%LOCALAPPDATA%\PdfVoiceAndGames\revive.log`. Costs about 100 ms every 3 minutes and writes nothing when all is well.
   (d) when the robot is closed from outside (its console, log-off, Ctrl+C) `logs/robot.log` now says so.
10. **FLICKER / REFRESH LOOP FIXED (owner, 13:22, screenshots: screen frozen, window refreshing again and again, "The voice could not speak")**: the instant-refresh of item 3 also fired when the
   server was only SLOW to answer its first try (busy translating / reading on a slow PC) - the page reloaded, the voice was cut, and it repeated. Now the page refreshes ONLY when the server process
   was really gone for the whole patient minute and came back, never while reading aloud, at most once in 10 minutes and 3 times per tab. A mouse move starts a wake only after 150 s of silence
   (the 60 s heartbeat keeps it fresh). JUnit/JS test `slow first answer does NOT refresh` added.
9. **No Administrator**: `Run_All.bat` runs as the normal user (`Run_All.bat admin` = the old machine-wide setup). Tesseract is installed as the user into `runtime\tesseract`. The revive task, the tools,
   PATH and the language models are all per user. Still needing Windows rights (skipped, logged, never blocking): Docker Desktop for Kong, machine-wide PATH, and (on some PCs) the idle Task Scheduler hook.

# V5.4.3 (6 Dec 2026) - owner's screenshots 21:19-21:22: "Loading page N in Hindi / Persian..." while the Original text was already on screen
Built on V5.4.2. Voice, player, language list, previews and screens are NOT changed. The edited line in app.js keeps the old lines as a comment.
1. **PAGE-AHEAD microservice** (NEW package `com.org.pdfplatform.pageahead`, `/api/v1/page-ahead`): Java CompletableFuture + virtual threads, 4 pages in parallel,
   content-addressed (SHA-256 of source|target|text) so a page is never translated twice - a page that was started ahead is JOINED. Engine: the language hub
   (Google Cloud key if set, else the free Google web translator). Offline / hub down / rate limit: it steps aside in 0 ms for a cool-down and Edge works as before.
2. **The page speaks at once** (NEW `js/v543-page-ahead.js`, hook in `ensureTranslation`): when page N is shown, pages N+1..N+3 and N-1 start on the server;
   Edge starts only if the online answer is not there in 2.5 s, then the first good answer wins (Edge is cancelled for that page). Modes: Edge and Auto only.
3. **Kong route** `/page-ahead` (kong/kong.yml), 15 s timeout, no retries.
4. **Read-only PC check** (`/api/v1/pc-check`): Edge version, GPU driver, sound devices, OS/RAM written to the log at start, warning for an old Edge or no
   working sound device. Installs nothing (driver installs on school PCs belong to Windows Update).
5. **No page waits for ever** (owner's screenshot 22:19, "Loading page 29 in Hindi... 56 min 42 s", no voice): in the Edge / Auto modes a page that Edge does not
   answer is cut after 20 s (page on screen) / 45 s (pages ahead). That frees Edge's single lane (the hung page used to block every later page), the model keeps
   loading inside Edge, and the player tries the page again by itself - online first (Page-Ahead), then Edge.
6. Tests: `PageAheadServiceTest` (7), `js-tests/v543.test.js` (7). The JS suite: same 22 old failures as V5.4.2, no new ones.

# V5.4.2 (4 Dec 2026) - owner's screenshots 15:40: OCR button on top, location without a prompt, sun weather, richer Nature screen
Built on V5.4.1. Voice, player, translation, language list and previews are NOT changed. Every edited line keeps the old line as a comment.
1. **Location by default, no browser question** (`js/hud.js`): the page no longer calls the browser's location prompt ("localhost:8089 wants to know your location").
   The exact position is used only when Edge already allows it; otherwise the compass uses **Kollegal, Chamarajanagar**.
2. **Sun from a weather service** (`js/hud.js`): when online, today's sunrise, sunset and cloud cover for that place come from Open-Meteo (free, no key), are kept
   on this PC for the day (works offline afterwards) and shown beside the Sun's direction ("Sun 237 SW, 26 high - sunrise 06:20, sunset 18:00, clear sky").
   The Sun's direction itself stays calculated from place + clock. Not used: an IP look-up (Indian providers often place a PC in Bengaluru; `PDFVOICE_IP_PLACE = true` switches it on).
3. **OCR button on top of "Original"** (NEW `js/v542-ocr-top.js`, `css/v542.css`): "Read this page by picture (OCR)" (and the "read all" button) sit in the Original heading.
   The "Language of the page" list and its label are hidden (the language is still chosen by itself - file name / detected language). The card text is one short line, the
   guide's text tip and robot speech bubble are off, and a click glides the page to the top so both panels are in view (`js/v533-ocr-guide.js`).
4. **Bell 2 steps softer** (`js/v541-magic-top.js`, gain 0.5 -> 0.3).
5. **Nature screen** (`bg/nature-hd3.html`): 9 birds + a V-flock (were 4) flying towards the School Login strip and rising away before it; water bubbles rising from the bottom,
   drifting towards the strip and bursting (ring + droplets) before they get close; a shaded 3D **scarlet macaw** on a tree under the School Login marker - feathered
   body, separate tail and flight feathers, glossy eye, hooked beak, toes round the branch - that **flaps both wings** in a burst every 3-6 s, blinks, bobs and sways.
   The bird is drawn into a small picture (8 per second at rest) so the cost stays near the old scene; the scene now REALLY stops drawing while the app freezes it (typing / page loading).
6. **Volume and speed boxes under the School Login marker removed** (`index.html`, `js/v5332-speed.js`; logic commented out). Voices stay at 1.10x.
7. Version 5.4.2 (APPVER=V5_4_2). Tests: NEW `js-tests/v542.test.js` (5); `ui` (permission stub), `v53` / `v541` (version pattern) updated. Same 25 failures as V5.4 (they need no change here).

# V5.4.1 (4 Dec 2026) - owner's screenshot 14:00: cleaner screen, magic top bar, 8-second flash messages
Built on V5.4. Voice, player, translation, language list and previews are NOT changed. Every edited line keeps the old line as a comment.
1. **Top line**: Screen, Check voices, Messages and DARCL are no longer shown. Only the logo, Games and Log check stay.
2. **Magic top bar** (NEW `js/v541-magic-top.js`): hovering **Games** or **Log check** fills the top bar with a soft coloured gas and tiny twinkling stars and the
   3 hidden buttons (Screen, Check voices, DARCL) appear in their empty places; moving off both (and off the 3) makes them vanish the same way (gas drawn back, fades).
   The gas is a canvas INSIDE the top bar (overflow hidden): from the compass to the right end, between the top and the gold line - it cannot leak out.
   A very soft bell tinkle plays when the gas spreads. Draws only while shown (15 fps once settled), stops completely when gone; slow PCs get fewer stars,
   "less motion" PCs get a plain fade. Messages is gone for good (point 5). The buttons keep their ids, so one-tool-at-a-time (`js/v5333-top-one.js`) still works.
3. **Removed** the "Nature sounds: off" and "Watch the nature screen" buttons (`css/v541.css`); the splash sounds are always off (`js/screen-theme.js`).
   Nature screens stay under Screen settings; Esc still brings the reader back.
4. **Removed** the "This PDF looks like Sanskrit ... [Use Sanskrit]" bar from the main screen (`css/v541.css`). The suggestion flashes in the message panel instead;
   clicking that message does what the button did (`js/coastal-langs.js`).
5. **Messages flash** (`js/msg-window.js`, `js/v525-flash.js`): every main-screen action (any button, list, file, page number, language chip, top tool) flashes its
   message in the message panel at the top right for **8 seconds**, then the panel leaves in a confetti burst (the X does it at once; mouse over = it waits).
   Status lines are still mirrored but never open the panel by themselves. Side-lane cards now go into this panel. Warning AND error cards also close after 8 s
   (errors burst into E-X-C-E-P-T-I-O-N letters as before). No fold chip, no Messages button.
6. **"Original" / "Reading now" moved up** (26 px gap under the language chips -> 4 px).
7. **Choose file / Analyze block** is now a semi-transparent dark navy slab like the player block below it; its list headings are light gold.
8. Version 5.4.1 (APPVER=V5_4_1 in Run_All.bat / Vault_Language_Models.bat). Tests: NEW `js-tests/v541.test.js` (6); `v525` (8 s), `v501` (no Messages button), `v530` (version) updated.

# V5.4 (4 Dec 2026)

- NEW "Log check" (Admin / Developer): a sixth top tool beside the five, hidden from children and clients. Opens with `?studio=1` or Ctrl+Shift+L. Reads (never writes) the page activity log, every robot service log (logs/<service>.log), robot.log, Edition Studio, Cosmos, vault/hooks/junit/prereq logs and any `logcheck.extra-folders`. Every service in config/robot.properties is listed, even "not started" or "no log yet" - nothing is hidden.
- Day selector, service selector, Failures only / Everything, service status chips, Save report (.txt), Copy, E-mail (mailto summary) for offline sharing. Report file: WebNine_Log_<PC>_<day>.txt with PC / OS / Java / version header.
- New microservice: activity/LogCheckService + LogCheckController (/api/v1/logcheck/{days,sources,view,report}), loopback only. JUnit: LogCheckServiceTest.
- Run_All.bat now sends Edition Studio output to logs\edition-studio.log, Start_Cosmos.bat to logs\cosmos-service.log, so they appear in Log check.
- Only one of the top tools (Screen, Check voices, Games, Messages, DARCL, Log check) is open at a time.
- Version 5.4 (APPVER=V5_4); old version-name tests accept 5.4.

# V5.3.3.3 (round 2, 4 Dec 2026) - owner's QA list: the frozen voice after "Check voices", one top tool at a time, more human voices, Nature screens back
Same version name (owner's request). Every change keeps the old line as a comment beside it.
1. **SERIOUS - the voice froze after "Check voices" > Close** (owner's screenshots 12:14-12:21; only a restart of 8089 helped). CAUSE (since V4.4.4): Close called
   speechSynthesis.cancel() - it cut the page being read, and `js/speech.js` took that cut for its OWN Stop, so it never went on (the player still said "Pause").
   FIX: Close stops only a sample that is still playing (`js/voice-doctor.js`); while a sample plays the reader waits (`window.__wnVoiceHold`) and then continues
   the same sentence by itself; any cancel from outside the reader restarts the same sentence; a voice that never starts gets one engine "kick" (cancel + resume)
   before the next voice is tried; a paused engine is woken at every new reading. A closed panel plays no more audition samples.
2. **Kannada text under "Reading now - Spanish (quick-google)"**: the file was detected as English, page 6 is Kannada - Google, told "from English", sent it back
   untranslated. `js/v52-quick.js`: a page whose letters are not those of the stated source goes as `auto`; an answer not in the letters of the chosen language is
   refused (Edge's answer is used); `js/app.js`: such a page saved earlier in the page cache is translated again.
3. **ONE top tool at a time** (NEW `js/v5333-top-one.js`): Screen, Check voices, Games, Messages, DARCL - opening one closes the one that is open; Esc closes it.
   DARCL shows its details in the Messages panel only. **"Log" no longer opens a second Edge window** - today's log shows inside the page, in the Messages corner
   (newest first). Nothing in this file touches the voice, the player, the language list or the previews.
4. **Messages: the X now CLOSES the panel** (it only cleared the list); clearing has its own broom button (`js/msg-window.js`).
5. **More human voices**: Edge offers no "HD / Dragon" voice to a web page - the Microsoft Natural (neural) voices it already uses are its best. What made them sound
   machine-like is fixed in `js/speech.js`: a sentence printed over two lines was read as two sentences (a stop and a new tune mid-sentence) - now one sentence;
   the 1.5 % up/down pitch swing on every sentence (sing-song) is 0.4 % - the voice keeps its own natural pitch; questions / exclamations still rise.
6. **Tulu / Konkani read slower** (rate 0.88 -> 0.80, breath 260 -> 330 ms; male 0.85 -> 0.78) - `js/v531-human-voice.js`, `FemaleVoiceService`, `MaleVoiceService`.
7. **Arebhashe card leaves 2 s sooner** (10 s -> 8 s, confetti as before) - `js/v525-arebhashe.js`.
8. **"South Indian accent" list removed from the screen**, the lists below moved up; it stays as a hidden shadow control (Arebhashe chip, caches use it).
   The English accent choice (South Indian / Philippines) stays.
9. **"Loading page N in ..." card** moved: slimmer, outside the right edge of "Reading now" on wide screens (inside its top-right corner on narrow ones) - the text is not covered.
10. **"Play with bubbles" button removed** (IT tool bubbles screen itself stays).
11. **Nature screens move again** (`js/v52-saver.js`): they waited for 45 s with no mouse movement at all, so they never showed. Now they run; a key press or a page
    being prepared freezes them at once (paused, no CPU), they move again 3 s later (10 s on a slow PC); a hidden tab or a 1-minute freeze unloads them (memory freed).
12. **A click on the chip of the language already chosen** restarts the reading when the voice is not reading (it did nothing - looked "dead").
13. Tests: NEW `js-tests/v5333b.test.js` (6) with an Edge-like speech engine (cancel() interrupts, as in Edge) - the old tests' engine could not show this freeze.
    Full JS suite: no new failure (the same 22 older known ones). Chromium end-to-end run (real page, all 15 language chips each followed by a top tool open/close,
    audition cut mid-way, Log, Esc): 76 of 76 checks pass; the original V5.3.3.3 fails it (voice +0 sentences after Hear > Close, panels stacked). Old-Edge check clean.
    The Java changes are two number edits; Maven Central was not reachable from the authoring workspace - run Build_all.bat once.

# V5.3.3.3 - what is new on top of V5.3.3.2 - language in under a minute, OCR that reads only real language, Excel, and the project back to its real size
Owner's reports of 3 Dec 2026 evening (Telugu took 3+ minutes; BooksRepo samples; "use a dictionary - intelligence"; "the project crossed 1 GB"). IDs continue B10-B12.
1. **B13 - MANDATORY RULE: any of the 15 languages ready in under a minute, OFFLINE, from the backed-up model ZIP.** CAUSE (3 parts): (a) Models_Home.bat put
   the model ZIP back only when the WHOLE models folder was gone - one missing language (Telugu) was never restored; (b) in Auto mode a language whose Edge model
   was not loaded waited up to 60 s for the language hub per page ("COASTAL_TIMEOUT ... Edge is loading this language instead"), several pages in a row; (c) Auto
   mode never warmed Edge's translators (only the Edge mode did). FIX: the restore runs on EVERY start before Edge opens (adds only missing files, about a second)
   and also reads the vault part in the project folder / C:\Users\Public\WebNine\Vault (school PCs have no ZIP in the user folder); for Edge languages Edge's own
   model is loaded at once and the hub is only an 8-second stand-in; Auto mode warms the chosen and the two likely next languages like the Edge mode.
2. **B14 - OCR MEANING GATE** (NEW `language-service/.../ocr/OcrMeaning.java`): every line read from a picture is judged by the offline dictionary of the chosen
   picture language (Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi, Urdu, Spanish, French) + English; lines that are not language are never shown, translated
   or spoken: drawing capitals ("RR KK", "EEE", "AA" - even when the English list knows them as abbreviations), letters that cannot form a word (a halant on a
   halant), rows of tracing dots ("3 35 353434"), a stray letter on a busy page, tracing rows ("ರೆ ರೆ ರೆ ..." - a letter chart keeps each letter once).
   Real inflected words missing from a dictionary stay when they are correctly built ("ಅರಿಯುವರು"); sums, data lists ("6, 13, 20, 12") and page numbers stay.
   PROOF on 22 pages of the owner's books (LKG Kannada / Maths / English, 10th Maths / Social Science): 378 of 440 lines kept, every dropped line checked by hand
   to be noise; JUnit `OcrMeaningTest` (5).
3. **B15 - books with no text at all** (10th Kannada Maths and Social Science: 112 pages each of outlined letters): the picture language comes from the file name
   ("10th std Kannada Maths ...") - Kannada stays the last resort. OCR of these pages tested: clean Kannada.
4. **B16 - Excel (.xlsx) refused** ("cannot be read here"): NEW `doc/XlsxTextExtractor` - each sheet a page, each row a line, cells with a short pause, formulas
   read as their value, hidden sheets skipped; an old .xls is named as Excel (not Word). JUnit `XlsxTextExtractorTest` (3, with the owner's Book1.xlsx).
5. **B17 - Hindi voices that never start** (owner's screenshots: of 9 Hindi HD voices only Swara and Madhur speak): a voice that failed to start twice (online)
   goes to the end of the list for 7 days, so the next page starts at once with a voice that works.
6. **B18 - SIZE: the project folder grew over 1 GB.** CAUSE: V5.3.3.1/2's daily vault refresh made the raw offline-bundle\ (JDK, Maven, all libraries, npm
   cache) INSIDE the project and zipped it again into .webnine-vault (+ a _prev generation) - the same bytes three times, plus a copy of the Edge-model ZIP;
   every release also wrote a new full model ZIP into the user folder. FIX: big parts are kept ONCE per PC in C:\Users\Public\WebNine\Vault (and on Drive); the
   project folder keeps only the small language parts (about 85 MB); old copies move out by themselves (only after the store holds an equal copy); the raw
   bundle is removed after packing and unpacked only on request (Make_Edition ... offline); with no internet the Maven libraries go straight into the PC's own
   Maven repository; the build bundle is rebuilt only when a pom.xml / package-lock.json changed (or weekly), not daily; an unchanged model ZIP is renamed to the
   new version instead of copied, and only the newest two stay. The release ZIP no longer carries the vault (it comes from the store, Drive or the pendrive).
7. Tests: NEW js-tests `v5333.test.js` (7). Browser tests compared with V5.3.3.2: the same 23 known failures, no new one. Version 5.3.3.3.
8. **Screen (owner's screenshot 22:19): no text under Prev / Play / Stop / Next, the panels moved up, ONE games list.** `css/v5333.css` stops drawing the status
   lines under the player (#status, #skipInfo, #readInfo, #flowInfo, #lpLine, #jsonProgress, #bgProgress, #voiceInfo); every one of them still reaches the Messages
   panel at the top right (js/msg-window.js watches seven of them; the language-model line #lpLine is sent by js/lang-packs.js itself). The Original / Reading-now
   panels sit right under the language chips. The "Games V1.0" button is gone: its three games are a group inside the one games list (`js/v531-games.js`,
   `js/games-menu.js`). Checked in Chromium (the engine of Edge) at 1366x768: no script errors; old-Edge check (es-check ES2015) clean.
9. **Re-check before release (3 Dec 2026 night) - items 1-3 of the hand-over + size.**
   - **The "all 110 language pairs" test** failed only in the full run (always the round that starts from Hindi). PROOF it is not the new Arabic / Persian
     warm-up: with the warm-up lines put back to V5.3.3.2 it failed the same way. CAUSE: the test left its 11 page copies open until its end, so the later rounds
     ran beside 5-10 busy pages. FIX (test only): each round closes its page; a busy test PC gets up to 0.6 s more (the fake translator takes 5 ms - the test
     checks the RIGHT language, never the speed). Passed 4 of 4 full runs under double load (it failed 4 of 4 before).
   - **Vault tests** (`v53.test.js`): they expected the version name V5_3 / V5_3_0 / V5_3_1 only, so since V5.3.2 they stopped at line 1 and never checked the vault.
     Now any 5.3.x name - all vault checks run again and pass. Full JS suite: 21 known failures (all older than V5.3.3), was 23.
   - **package-lock.json** was out of step with package.json (fake-indexeddb 6.2.7 / 6.2.8): `npm ci` refused to install. Brought in step.
   - **Java**: all 381 Java files parse; the new `OcrMeaning` and `XlsxTextExtractor` compiled and their 8 JUnit checks pass. The full Maven build could not run in
     the authoring workspace (Maven Central blocked there) - run Build_all.bat once.
   - **B18 left the old 600+ MB `offline-bundle\` on the PC**: the clean-up kept every folder without the vault's marker, and the V5.3.2.x - V5.3.3.2 leftovers never
     had one; on days with no pom change it was not reached at all. FIX (`scripts/WebNine_Vault.ps1`, NEW `Slim-Bundle`, also called on every check): the folder is
     removed when the shared store holds at least as many Maven files as it (counted, newest vault version) - never lost; `offline-bundle\.keep` keeps it.
   - **SIZE of the ZIP contents: 40 MB -> 30 MB.** EditionStudio kept exact copies of the bubbles / nature backgrounds and the WebNine logo / footer (6.6 MB): removed,
     the build copies them from the main application into the Studio jar (`EditionStudio/pom.xml`, "share-main-app-pictures") - the Studio looks the same. The six
     background photos inside `bg/gold-bubbles.html` re-encoded (WebP quality 80, same size in pixels, no visible change): 6.2 MB -> 2.9 MB; nothing else in the
     page changed. games-service keeps its own logo (it is deployed alone on Render / Docker). Every remaining file was checked for a user: no dead code files.

# V5.3.3.2 - what is new on top of V5.3.3.1 - the owner's Google Drive as the online home of the WebNine Vault
1. **The owner's Drive folder is built in** (`config/vault-drive.properties`): PDF_To_Voice_JSON_Translation_VX_X (id 1clEr8INWyKXtzYuGtbs93SuA2GQf93NJ), parts in its sub-folder `Vault`.
2. **Downloads, every PC, automatic when online** (hooks: before / after the run, after the build, idle): newer parts are taken from the folder - with a read-only Google API key
   (`config/vault-remote.properties`) through the Drive API with an MD5 check, without a key through Google's public folder view (missing parts only). Windows and Linux.
3. **Uploads, the owner's PC only, automatic when online**: either Google Drive for desktop (the vault is written into the synced folder) or, without it, the sealed uploader:
   one Google sign-in (`config/vault-drive-oauth.json` + Edge), the sign-in token sealed with Windows DPAPI; only changed parts go up (MD5), the same Drive file is updated.
   Steps: `docs/Drive_Vault_Setup.md`. School PCs never write to the Drive.
4. **Start-up fix (owner's test, 3 Dec 2026 19:20: blank page at localhost:8089/?studio=1, "the application did not answer")**: the vault work that ran beside the
   starting application was too heavy for a school PC (downloads, Maven, a second copy of the Edge-model backup, the JUnit run - all at the same moment as the start).
   Now the start and the build only keep the vault copies in step and put OCR data / fonts back (seconds); downloads, Maven libraries, Edge models and Google Drive
   run ONLY when the PC is idle (Task Scheduler, 15 idle minutes, once a day); the Edge models are written only by the original V5.3 step before Edge starts;
   RunAllJUNIT waits 10 minutes after the start and then for a calm CPU (under 40 %). Linux the same.
5. **Slow start (owner's test 20:07, "Starting language-service ..." took long)**: the start now does no extra work at all - the 6 extra OCR languages are no
   longer downloaded at start (config/prerequisites.properties back to the V5.3.3 list; the vault puts them on the PC offline instead); the vault check runs 3-5 minutes
   AFTER the start; the JUnit compile after a build runs in the background 5 minutes later (logs/junit-compile.log).
6. **Voices slow**: NEW talking-speed bar beside the volume bar (`js/v5332-speed.js`): 0.85x - 1.35x, default 1.10x (a little quicker than before), remembered on the PC,
   for Edge and cloud voices. Short English pieces ("TB", "NCERT") inside an Indian-language sentence no longer switch voices (each switch cost a start-up pause):
   the page voice spells them in its own script; real English words still go to the South Indian / Philippine English voice.
7. **B10 - Class 10 Kannada Science book: "112 of 112 pages are pictures", Analyze error.** CAUSE: the book uses the UNICODE font "NudiUni01e" - V5.3.3.1 took it
   for the old Nudi font and "converted" text that was already right. FIX: fonts named "...Uni..." are never converted, and any text that already holds Indian / Arabic
   letters is never converted, whatever the font is called; the font logic can never break a page any more (any surprise = the plain text as before).
8. **B11 - doubled vowel signs** ("ಮುುನ್ನುು�ಡಿ" for ಮುನ್ನುಡಿ) that some Unicode fonts leave in the PDF: NEW `legacy/IndicTextRepair` (all Indian scripts) removes the
   broken character and writes each sign once. PROOF: the Science book - 112 / 112 pages readable, clean Kannada; the four Class 9 books unchanged (320 / 320).
9. **B12 - the OCR button was hard to click**: the guide's tip, hand, robot and bubble no longer catch the mouse. A book with no readable page now offers
   Kannada as the picture language (it guessed "Marathi").
10. Version 5.3.3.2. Nothing else changed from V5.3.3.1. NOTE: the Drive calls could not be run in the authoring workspace (Google was not reachable there) -
   the public-folder reader was tested on sample markup; run `Run_All.bat` online and read `%LOCALAPPDATA%\PdfVoiceAndGames\vault.log`.

# V5.3.3.1 - what is new on top of V5.3.3 (school edition) - bug-fix + offline release
Owner's report of 3 Dec 2026 (Class 9 Kannada books, KTBS 2026-27). Every bug has an ID, its cause, the fix and the proof (traceability; none may come back in a later version).
1. **B1 / B2 - Kannada books read as junk, only 1-2 pages, Analyze pressed Play on gibberish.** CAUSE: the books are typed in the government font Nudi 01e / 01k (non-Unicode: "PÀ£ÁðlPÀ" = ಕರ್ನಾಟಕ). FIX: NEW `legacy/NudiConverter` (Nudi / Baraha -> Unicode Kannada, also Tulu / Konkani / Arebhashe / Sanskrit in Kannada letters) + NEW `pdf/LegacyFontStripper` (looks at the FONT of every word: only Nudi words are converted, English is never touched; diagonal watermark "@KTBS NOT TO BE REPUBLISHED" skipped; letters of justified lines joined; stacked glyphs put back in typed order). PROOF: all 320 pages of the 4 books read as Unicode Kannada, 0 junk pages; Java converter = Python prototype; compared with Tesseract OCR on 40 pages / 6,000+ words.
2. **B3 - "Read 87 junk pages by picture" did nothing.** CAUSE: the picture job shared its cancel counter (st.bgRun) with the background translation, which cancelled it silently. FIX: own counter (st.ocrRun), one job at a time, progress on the button, a network hiccup is retried (app.js, old lines kept as comments).
3. **B4 - the word "junk" removed**: "Read N pages by picture". **B5 - Analyze forwards picture / old-font pages to OCR by itself** when they are the majority (no Play on them); the language list opens when the pictures are read (v530-core.js, v531-analyze-resume.js).
4. **B6 - all 15 languages**: NEW `legacy/LegacyFontRegistry` - the old fonts of Tamil, Telugu, Malayalam, Odia, Hindi / Marathi (Kruti Dev ...), Urdu / Arabic / Persian (InPage ...) are recognised by NAME; such a page goes to picture reading in ITS OWN language (it used to fall back to Kannada); real English is never hidden. The OCR language list gained Odia, Urdu/Arabic/Persian, Spanish, French.
5. **B9 - US accent on English inside Indian pages.** CAUSE: the Kannada / Tamil Natural voice switches to its own built-in US English for English words or broken pieces. FIX: `speech.js` cuts every piece into Indian-language runs and English runs; English goes ONLY to the chosen English accent - NEW list "English: South Indian / English: Philippines (female)" (`js/v5331-english-accent.js`). Philippines = Rosa (en-PH) in her own original accent (Blessica fil-PH next; never the male voice, never US / UK); her pace 0.88 / pitch 1.03 / pause 260 ms. No English voice on the PC: short pieces are spelled in the page's own script ("TB" -> "ಟಿ ಬಿ").
6. **Only two files to press**: Build_all.bat (now also compiles every JUnit test - BuildAllJUNIT.bat) and Run_All.bat (now also runs RunAllJUNIT.bat by itself after the start, hidden, low priority, only when Java changed). NEW life-cycle hooks (`scripts\Hooks.ps1`, folders `hooks\<phase>.d`: pre/post-build, pre/post-run, pre/post-stop, idle via the Task Scheduler) with Unix-style settings: @mode @priority @when @throttle @timeout @fail @retry.
7. **WebNine Vault (offline-first)**: OCR data of all 15 languages (fast + full), Noto fonts of every script, notes - in part ZIPs (`.webnine-vault`, SHA-256 manifests); on the PC the Edge models, Edge offline installers (x64/x86), Java, Maven, Node, every Maven library (95 MB parts), npm cache, OCR installer are added by itself when online (daily), restored when offline (missing Maven libraries are copied into the PC's own repository so an offline build works). Copies in the main folder, `C:\Users\Public\WebNine\Vault` and Google Drive (when Drive for desktop is installed) repair each other; a part is never replaced by one with fewer files; the replaced one is kept as _prev.
8. **Linux / macOS twins**: build_all.sh, run_all.sh, scripts/hooks.sh (+ cron idle hooks), scripts/webnine_vault.sh, hooks/*.d/*.sh.
9. Tests: NEW JUnit `NudiConverterTest`, `LegacyFontHintTest`; NEW js-tests `v5331.test.js` (8). Browser tests compared with V5.3.3: no test that passed before fails now. NOTE: Maven Central was not reachable in the authoring workspace - the Java was compiled with javac (PDFBox API stubs) and the converter was run on the real PDFs with PDFBox; run Build_all.bat once. The PowerShell scripts could not be run there (no Windows).

# V5.3.3 - what is new on top of V5.3.2 (school edition)
1. **Pictures (PNG, JPG, GIF, BMP, TIFF) can now be read by picture (OCR).** CAUSE of "Missing root object specification in trailer": Analyze turned the picture into a one-page PDF, but the "Read this page by picture (OCR)" button sent the ORIGINAL file to the server, which opened it as a PDF. FIX (`lang/PdfBoxPageImages`, `doc/ImageToPdf`): a chosen picture is read as a picture (also by the "read all pages" background job); a transparent PNG is put on white (it came out black); TIFF added; the file chooser accepts .tif/.tiff. Not handled: WebP / HEIC (save as PNG or JPG).
2. **Smart Analyze guide (new microservice `intake/`, `POST /api/v1/intake/advise`, with `IntakeAdvisorController`):** it judges the kind of file and the next step in plain words. New `js/v533-ocr-guide.js` + `css/v533.css`: when the OCR button appears the page scrolls to it by itself, the button breathes in / out, the DARCL robot walks next to it and a hand points at it with a mini text; everything stops at the first click, when the button goes away, or after 40 s. Nothing runs while no such button is on the page. If the microservice does not answer, the same words are used locally.
3. New JUnit: `IntakeAdvisorTest` (3), `PictureUploadOcrTest` (4). Browser-tested (scroll, breathing, hand, robot out and back, no errors).
4. Test housekeeping: the V5.3.0 index test accepts any 5.3.x badge.
NOTE: JS suite: 181 pass / 15 fail - the same 15 fail on the untouched V5.3.0 in the authoring environment (nothing new). Maven was not run there; run `RunAllJUNIT.bat`.

# V5.3.2 - what is new on top of V5.3.1 (school edition)
1. **Pictures of tables, spreadsheets, timetables and framed notice boards are read better** (language-service, `ocr/ImageVariants.layout` + `OcrEnsemble`): the grid lines and the outer frame are what confused Tesseract (a table came out column by column, or as "oe oe" when the photo was small / JPEG / coloured). NEW extra views: `grid-removed` (long ruling lines painted out, dark-theme sheets inverted), `frame-trimmed`, `grid-grey-soft`; table-friendly layouts (psm 6 / 4 / 11) are tried on them; a clean reading of a detected grid is re-read row by row; stray cell bars `|` are dropped. A plain page is NOT affected: the fast path (one reading, no extra work) is unchanged, grid detection runs only on a small copy of the picture.
2. Tested with real Tesseract on generated pictures: light and dark Excel-style sheets, small JPEG (quality 40), coloured gridlines, framed notice board - tables now read "Name Class Marks Result / Anitha Seven ..." row by row; small JPEG and coloured-grid sheets that read as nothing before now read fully. NEW JUnit class `OcrGridViewsTest` (5 tests) + the 6 existing `OcrEnsembleTest` tests pass.
3. Two stale JUnit expectations corrected (tests only, no logic change): `HubTest` (Tulu is served by web translators only since V5.3.0; new test checks the Kannada fallback) and `AccentControlServiceTest` (24 voices incl. the 2 Persian ones). `DocumentControllerTest.endToEnd...` (its one-page PDF said only "Gold text"; a page needs 20 letters and 4 words to count as readable, so the sentence was lengthened).
4. Nothing else changed from V5.3.1; no front-end change except the version badge.
NOTE: Maven was not run in the authoring environment; the new Java was compiled with plain javac and run with real Tesseract. Run `RunAllJUNIT.bat` once.

# V5.3.1 - what is new on top of V5.3.0 (school edition)
Every item is a NEW file / NEW microservice with its own controller endpoint; no working logic was changed or removed (old lines are kept as comments).
1. **Spanish and French rolled back**: they read with their own Spain / France voices again (Elvira, Ximena, Alvaro / Denise, Eloise, Henri). Arabic, Persian and Urdu keep the South Indian accent, unchanged (`js/app.js southEnglish`, `js/v53-hd.js MAP`).
2. **Sanskrit books (Shree-Dev, Shree Lipi 0706 / 0707 / 0709E) now read**: the pages were not pictures but old-font text, so the junk check tagged them GARBLED_FONT. NEW service `legacy/ShreeDevConverter` (+ `ShreeDevService`, `ShreeDevController` `POST /api/v1/legacy/shreedev`, `/pages`, `/check`): character table learned from 7,000+ words of the two Class 9 books (old text layer paired with OCR of the same page), reordering of the pre-base vowel sign i and the reph, joining of two-part vowels, visarga. 94 % of the words are identical to the OCR reading (most of the rest are OCR slips). `PdfReaderModel` (read and preview) converts such a page BEFORE the junk check; Sanskrit is shown in Devanagari and read by the Hindi voice. Pages that are true pictures still go to "Read N junk pages by picture" (OCR). English / Unicode pages are never touched.
3. **"Read N junk pages by picture"** moved to the top line beside "Translate JSON & speak" and no longer flickers (stable button, count in an attribute, click re-reads the page list).
4. **"Translate all pages in background"** is silent: `js/v531-silent-bg.js` + the `silentBackground` hook translate the remaining pages one at a time after "Translate JSON & speak" has started reading. **"Original JSON"** is a hidden shadow control (JSON Preview already shows it). **"Style"** list removed (code commented out; everything reads in the default style).
5. **Notices**: wait 7 s, then the panel explodes into confetti across its whole area; the close button and Dismiss do the same. Only exceptions need a click, then they burst into the letters E-X-C-E-P-T-I-O-N (`js/v530-core.js`, `js/v525-flash.js`, `css/v531.css`). The Arebhashe panel leaves after 10 s.
6. **Idle freeze (the zombie 8089 page after hours of non-use)**: Edge's sleeping tabs / memory saver freezes or discards the tab; the PDF in the page was gone ("Nothing to read yet"), the speech queue was half-alive and the connection to the server was dead. NEW `js/v531-idle-guard.js`: a Web Lock keeps the tab awake once a PDF is analysed, a wake-up check (after 60 s hidden) clears the speech queue, frees an Analyze button stuck on "Reading..." and asks the server (4 s) - a clear card appears when it is gone and the page re-checks every 5 s; if Edge reloaded the page, one clear card says so. No timer runs while the user works.
7. **Analyze while it is reading**: pressing Analyze during "Translate JSON & speak" reloaded the document silently (reader stopped, screen quiet). NEW `js/v531-analyze-resume.js` presses Play again by itself when the new pages are ready (Stop / Play by hand cancels it).
8. **Volume bar really works**: NEW service `volume/SystemVolumeService` (`GET/POST /api/v1/volume`, loopback only): Windows Core Audio (a persistent PowerShell process, latest value wins), macOS osascript. `js/v531-volume-system.js` wires the bar; the old browser-side scaling stays as the fallback.
9. **Activity log**: NEW service `activity/ActivityLogService` (`POST/GET /api/v1/activity`, loopback only) writes every INPUT / RESULT / ACTION / WARN / ERROR (Messages window, Entertainment / Games buttons, server calls with status and milliseconds, never contents) to `logs/activity-yyyy-MM-dd.log`; `js/v531-activity-log.js` collects them (one small call every 5 s, only when something happened; a "Log" link in the Messages window).
10. **Games V1.0** (`js/v531-games.js`): a button beside the Entertainment list; three browser games (no Java applet): Typing Racer, Akshara Catch, Memory Match; stars and confetti. Nothing runs until a game is opened; the only animation loop stops when the window closes or the tab is hidden.
11. **Human voices - separate female and male microservices** (`humanvoice/`): `FemaleVoiceService` + `FemaleVoiceController` (`/api/v1/voice/human/female/...`) and `MaleVoiceService` + `MaleVoiceController` (`/api/v1/voice/human/male/...`), each with `profiles`, `profile?lang=` and `plan`. The voices sounded like a machine because the default read at pitch 1.1, one speed, no breath. Women: the voice's own natural pitch, a speed per language (Spanish / French slower and melodic, Arabic / Persian / Urdu clear and unhurried), a breath between sentences, a rising question. Men: lower and slower (pitch 0.92-0.95), a firm falling tone at every full stop, a longer authoritative pause, a smaller rise on a question. `js/v531-human-voice.js` holds a built-in copy and uses the service values when it answers (`PDFVOICE_HUMAN_OFF = true` brings the old reading back). Honest limit: Edge accepts only speed, pitch and volume (no SSML) and the profiles are tuned by numbers - please listen and tell us which language needs more or less.
12. **Internal DARCL / non-blocking design**: every new service returns CompletableFuture and works on its own worker (volume, activity log) or the common pool (Shree-Dev pages in parallel, human-voice planning), with Java Streams instead of hand loops; Kong routes (`kong/`) and the Camel feed are unchanged and can front the new endpoints; the React-style non-blocking pieces are the page observers (MutationObserver, no polling loops while idle).
NOTE: the Java changes are not compiled with Maven in the authoring environment (no access to Maven Central there) - the new classes were compiled with plain javac against stubs and the Shree-Dev / activity-log / human-voice logic was run; the JUnit files are new and were not run. Run Build_all.bat once. The Windows volume call (Core Audio) could not be tried on a real Windows PC.

# V5.3.0 - what is new on top of V5.3 (same in both editions; PV adds only the 18+ "After Dark" Cosmos tab)
1. Upload auto-runs Analyze; only when readable text exists the "Read / translate to" list opens by itself and the chosen language starts the existing auto translation.
2. Language-chip "HD" corner removed; a gold flare with "HD" leaking out of the clicked chip instead. Notification auto-close = confetti.
3. DARCL robot arms/legs loop unconditionally while moving. Swish sound restored for School Login / Studio panels and live translation.
4. Heading "PDF/JSON to ..." has a light 3D effect. "Translate JSON & speak" highlights the text preview like Analyze.
5. EVERY language (incl. Spanish / French / English words) is read with a South Indian voice only.
6. COSMOS (off unless Admin enables it): astronomy tutorials, quiz and presenters in a hovering/sliding window and edge tab - never covers existing tools. Own light async server `cosmos-service` on 127.0.0.1:8106 (CompletableFuture, non-blocking, started by `Start_Cosmos.bat`, independent of the core app).
7. ALWAYS-AVAILABLE ADMIN LOGIN: Aiven first; if it is down, the BCrypt hash cached from the last good admin login is checked from a local cache file and a free online MySQL-compatible backup DB. Configure the backup DB with `Set_Backup_DB.bat` (you create the DB; nothing is hardcoded). Offline admin = Admin screens only.
NOTE: the Java changes are not compiled in the authoring environment - run Build_all.bat once.

# V5.3 (PDF_To_Voice_JSON_Translation_V5_3 school edition) - ONE tab, no "Edge language packs" window, HD voices on all 15 chips, language-model vault ZIP, DARCL robot moving, panels / volume / heading / marker strips (PV5_3 carries exactly the same changes)
1. **15 language chips - HD (Microsoft Natural, human-sounding) voices**: Kannada, Tamil, Telugu, Malayalam, Urdu, Hindi, Marathi, Spanish (Spain), French (France), Arabic, Persian have their own Natural voices in Edge;
   Sanskrit, Tulu, Konkani and Arebhashe have no voice of their own anywhere (Edge, Google, Azure, Sarvam) - they are read by the Kannada HD voice (Sapna / Gagan). In Edge an HD voice is always ranked first (`js/speech.js` + `js/hd-voice.js`, unchanged logic).
   NEW `js/v53-hd.js`: a tiny gold **HD** corner on every chip whose Natural voice is on this PC (tooltip names the voice) - the "Voice: ..." line that showed the HD badge has been hidden since 5.2.6. `js/hd-voice.js` checks all 15 (was 11; old list kept as a comment).
   Honest limit: Natural voices are Microsoft's ONLINE voices - with no internet Edge falls back to the PC's offline voices.
2. **"Administrator: Edge language packs" window closed / never kept open**: no launcher starts it (since 5.2.6). It stayed on screen from an EARLIER run (it looped for ever) and the old stop line could not match its
   "Administrator: ..." title. Now `Run_All.bat`, `Application_run.bat`, `Application_run_with_RabbitMQ.bat`, `ApplicationRun.bat`, `open 8089PortBrowserWindow.bat`, the edition `Application_run.bat` and `Stop_Application.bat` close it (both titles);
   `Models_Report.bat` (by hand only) prints one report and closes itself after 30 s (`Models_Report.bat /watch` = the old refresh, which now also ends when port 8089 stops).
3. **ONLY ONE TAB** (`http://localhost:8089/?studio=1` showed twice): (a) `robot/Robot.java` (+ rebuilt `robot/robot.jar` and `EditionStudio/robot.jar`) clears Edge's last-session files of the app's own profile before it opens the window - Edge was restoring the last run's tab beside the new one (Application_run.bat already did this, the robot did not);
   (b) `js/single-tab.js`: two tabs starting at the same moment both answered each other, so BOTH showed "already open in another tab"; now only the older tab answers, and when the newer tab may not close itself, a fresh older tab (under 90 s, nothing chosen/read) closes instead - one tab, nothing to click. A tab with work in it is never closed.
4. **Volume bar** (`css/v53.css`): a little lower (top 238 px, was 188), away from the School Login strip, both ends fully round (pill).
5. **The two marker strips ("School Login" bookmark, "Studio" handle) deeper 3D**: stacked thickness edge + cast shadow + curved lit face (drawn once - no CPU).
6. **"Test translation" button removed** from the screen (kept in the page hidden + disabled, like the retired background button, so app.js keeps working; the old line is a comment in `index.html`). Its "Edge translates to <Language>" (and cloud "... translates to ...") notices are commented out in `js/app.js`.
7. **"Original" board one inch (96 px) narrower, "Reading now" one inch wider towards the left** (48 px on screens under 1100 px; one column on phones). The JSON boards are unchanged.
8. **Heading "PDF/JSON to Voice Translator - Online" deeper 3D** (bevel, 9-step extrusion, cast shadow, gold glow). It is now kept in the slow-PC lite mode too: 5.2.6 dropped the 3D there, so on most school PCs the heading looked flat. A still shadow is painted once - no CPU.
9. **DARCL robot moves again**: on most PCs it stood still - the slow-PC lite mode (`js/v52-light.js`) and Windows "Animation effects = off" paused every animation. The robot picture now sits in its own layer (`.dr-body`, `js/darcl-robot.js`); bob + gentle sway, eye blink, arm wave and the walk while reading are GPU transforms that keep running there
   (the walk no longer animates `left` = no layout work per frame). Still paused while a page is being prepared and when the tab is hidden; antenna pulse / leg swing stay paused in lite mode. Windows "animations off" gets a calmer, slower version.
10. **LANGUAGE-MODEL VAULT outside every release folder** (NEW `scripts/Vault_Language_Models.ps1`, `scripts/Restore_From_Vault.ps1`): after every successful build (and when it stops) `Run_All.bat` saves ONE ZIP
    **`%USERPROFILE%\MS_Edge_VoiceModelsBackup_V5_3.ZIP`** (on the owner's PC `C:\Users\LENOVO\MS_Edge_VoiceModelsBackup_V5_3.ZIP`; the version is in the name, set by `APPVER` in Run_All.bat) holding the MS Edge translator models
    (EdgeTranslateKitLanguagePack: kn ta te ml ur hi mr es fr ar fa - Sanskrit / Tulu / Konkani / Arebhashe have no Edge model anywhere, so these cover all 15 chips), a safety copy of the Windows offline voices of those languages
    (Speech_OneCore files + registry .reg) and a manifest. Background, LOW priority, hidden window - the start is never delayed. Rebuilt only when a model changed (about 1 s when nothing changed), written to a temp file and swapped in,
    never replaced by a vault with fewer model files. `Models_Home.bat` restores from it by itself when the models AND the hidden backup are gone; `Restore_Language_Models.bat` uses it when no pack ZIP is beside it.
    `PDFVOICE_VAULT_ZIP` = another place. Log: `%LOCALAPPDATA%\PdfVoiceAndGames\vault.log`. Honest limit: the HD Natural voices are Microsoft online voices - no file exists for them on any PC, so no ZIP can hold them.
11. Version shown on screen: **5.3**. Tests: NEW `js-tests/v53.test.js`; the 5.2.6 version line in `js-tests/v525.test.js` is kept as a comment.

## V5.3 - round 2 (Dec 1; the same bundle) - the LATEST models into the vault after the application is closed
12. **Yes, Edge can get newer models while the application runs**: it downloads a model the first time a language is used, and its own updater replaces a pack with a newer version now and then.
    NEW **`Vault_Language_Models.bat`** (main folder): waits (max 60 s) until the application's Edge window is closed, then saves the newest state into `%USERPROFILE%\MS_Edge_VoiceModelsBackup_V5_3.ZIP`.
    It runs BY ITSELF (hidden, low priority) at the end of `Stop_Application.bat`, the client editions' `Stop_Edition.bat` (copied by `Make_Edition.bat`) and the stop of `Run_All.bat`; double-click it to refresh by hand. About 1 s when nothing changed.
13. **Updated packs now really replace old ones**: the 'never smaller' guard of `scripts/Vault_Language_Models.ps1` counted FILES - a newer pack with fewer files would have been refused. It now counts LANGUAGE PAIRS (an update keeps the pairs), old line kept as a comment.
    (Version of the vault name: `APPVER` in `Run_All.bat` and in `Vault_Language_Models.bat`.) Still true: the HD Natural voices are online voices - Edge never downloads them as files, so they can not be vaulted.

## V5.3 - round 3 (Dec 1; the same bundle) - Sanskrit in Devanagari, split English words
14. **Sanskrit preview now in Devanagari, like its chip** (संस्कृतम्): Sanskrit has no script of its own; the app showed it in Kannada letters (a valid way, used in Karnataka prayer books) and read it with the Kannada voice,
    while the chip was in Devanagari - confusing. Now Devanagari (its standard script) + the **Hindi HD voice (Swara)**. `js/coastal-langs.js` (`sa`: def `deva`; with the script list hidden since V5.2.2, an old saved Kannada choice is not used), `js/hd-voice.js`, `js/v53-hd.js`.
    A hub-down stand-in ("Kannada instead of Sanskrit") stays in Kannada and is read by the Kannada voice (`readSource()` in `js/app.js`). Tulu / Konkani / Arebhashe unchanged (Kannada letters, Kannada voice).
15. **English with broken spacing in the PDF** ("Is this y o ur wallet", "s t anding", "rig h t") stayed English inside every translation. NEW `js/v53-splitwords.js` rejoins such letters for the TRANSLATOR only (one guarded line in `anchoredText()`); the Original panel shows the PDF as it is.
    Careful: only around a lone lower-case letter (a / i only inside 3+ spelled letters), never capitals ("J K Rowling" stays), never into a common word ("the h ouse" -> "the house"). A few microseconds per page.



# V5.2.6 (V5_2_6 school edition) - messages in the side area, Analyze no longer "locked", School login password, 5-second reminders, Arebhashe
1. **"Analyze" disabled / "press twice" / "Translation was stopped" - found and fixed** (`js/app.js`, one read-only hook): since V5.2.3 the retired "Translate all pages in background" button sits in the page hidden AND disabled.
   `PDFVOICE_hooks.state().bgBusy` read "that button is disabled" as "a background translation is running", so `js/v501-ops.js` locked Analyze from the first second ("A translation is running - press twice"),
   and the second press "stopped" a translation that never ran. Nothing was reading or translating on its own. A retired (hidden) button is now never "busy" (new `retired()` / `bgRunning()`; the old line is kept as a comment). Analyze works with one click.
2. **Messages belong in the free side area, never on the action panel** (NEW `js/v525-flash.js` + `css/v525.css`, ES5): the "From the Camel page cache ... (Analyze is still reading this file)" box (`js/camel-doccache.js`) and the gold button toast (`#opToast`)
   now flash as small 3D cards in the empty side beside the panels (the side with more room; `window.PDFVOICE_FLASH_SIDE = 'left'|'right'` forces one), stay **5 seconds** (a thin bar runs out), then slide away. Mouse over a card = it waits. Same text twice = one card, at most 3 cards. The old in-panel box is kept in code as a fallback.
3. **Warnings / reminders close by themselves after 5 seconds** (`js/v525-flash.js`): the floating notice card (`#notice`) closes 5 s after it appears when it is an information or a warning (that includes the language-selection note shown on the first run). **Errors still wait for a click** (they say how to fix something).
   Everything is also kept in the Messages window. Hover = it waits.
4. **School login "Access denied for user 'avnadmin' (using password: NO)"** - the Aiven service is fine, DBeaver works because DBeaver keeps its own saved password; the app's process simply was never given one. NEW `dbsecret/DbSecretLocator` (own EnvironmentPostProcessor; `WindowsEnvFallback` unchanged) runs last and only when the password is still empty. It looks in: `%USERPROFILE%\.pdfvoice\db-secret.properties` (outside every release folder, survives every new zip), `config\db-secret.properties` next to the app and up to 3 folders above, the Windows registry (full path to reg.exe), then PowerShell. NEW `Set_School_DB_Password.bat` asks once for the password (hidden) and writes that file (readable by this Windows user only).
   NEW `GET /api/v1/dbcheck` and the School "not reachable" card list WHERE it looked (never the password). To fix this PC: double-click `Set_School_DB_Password.bat`, paste the Aiven password, restart `Application_run.bat`.
5. **"Original" and "Reading now" boards a quarter inch (24 px) lower** (`css/v525.css`) - they no longer touch the language chips above them (appearance only; the JSON boards are unchanged).
6. **Arebhashe (Are Bhashe, Sullia / Kodagu - Dakshina Kannada)**: honest answer - no translator or voice anywhere (Edge, Google, Azure, Sarvam) speaks it, so it cannot be a language of its own like Tulu. It is added as a local flavour of Kannada: new accent **Arebhashe** in the Kannada accent list (`RegionalAccent.AREBHASHE`), a chip **ಅರೆಭಾಷೆ** beside Tulu (one click = Kannada + Arebhashe), and the page is translated to Kannada as always and then the client's own word list is swapped in
   (`config/arebhashe-glossary.properties`, one line `Kannada word = Arebhashe word`, longest phrase first, re-read when saved, served by the NEW `arebhashe/ArebhasheGlossaryController` `GET /api/v1/arebhashe/glossary`). The Kannada voice reads it. With an empty list the chip says it is plain Kannada - the app never invents Arebhashe words. An Arebhashe speaker (a teacher from Sullia / Kodagu) must fill the list.
7. Tests: NEW `js-tests/v525.test.js` (+ Java `DbSecretLocatorTest`, `ArebhasheGlossaryControllerTest`). The one older test that pinned the `camel-doccache.js` script version still passes (the tag was left as it was). Version shown on screen: 5.2.5.


## V5.2.6 - second round (Dec 1; the same bundle)
8. **"Analyze is disabled / 'Translate all pages in background is still working'" - it was the old build** (screenshots showed Version 5.2.4). No phantom process: the retired background button was read as "busy". 5.2.5 fixes it, and `js/v501-ops.js` now also requires the button to be *visible* before it locks Analyze. If an OLD java.exe still answers on port 8089 the launcher says "already answers - using it": run `Stop_Application.bat` once, check Task Manager for java.exe, then start the new version.
9. **Only ONE Microsoft Edge window**: `robot/Robot.java` (+ rebuilt `robot.jar`) and the launchers (`Application_run.bat`, `Application_run_with_RabbitMQ.bat`, `open 8089PortBrowserWindow.bat`, via NEW `scripts/Edge_Window_Open.ps1`) do not open Edge when the application's window (profile `PdfVoiceAndGames`) is already open. `?studio=1` opens inside the same window.
10. **"Administrator: Edge language packs" window is no longer started** by `Run_All.bat` (old line kept as a comment; run `Models_Report.bat` by hand when you want that report).
11. **Wider vertical scroll bar** (22 px, gold) - `css/v525-look.css`.
12. **Nature screens (HD / IT tool Bubbles) change THIS window's background at once** like Classic blue / Plain Color (NEW `js/v525-nature.js`): no full-screen take-over, the panel stays open. A still nature / bubbles picture (free, zero CPU) shows immediately; the moving scene fades in only when the PC is idle (the V5.2.1 screensaver rule is unchanged). The gold "Watch the nature screen" button still gives the full-screen view on purpose.
13. **"Voice: Microsoft ... reads English with ..." text removed** from the top right (`#voiceInfo` is hidden, not deleted - scripts still write to it).
14. **Heading is deeper 3D**; **School Login bookmark and Studio handle are brushed-metal 3D**; **very soft swish** (Web Audio, no files, peak gain 0.035) when the door / Studio slab open and close (NEW `js/v525-swish.js`).
15. **Vertical volume bar under the School Login bookmark** (NEW `js/v525-volume.js`): drag, click, wheel or arrow keys; speaker icon mutes; remembered. It scales all voices; a sentence already being spoken finishes at its old level.
16. Tests: NEW `js-tests/v525b.test.js`.

# V5.2.4 (PDF_To_Voice_JSON_Translation_V5_2_4) - Sanskrit / Tulu / Konkani translate again (school edition; PV5_2_4 carries exactly the same changes)
1. **The missing plug found**: in V5.2.2 the language hub (coastal-language-service) had no engine that works without a paid key for Sanskrit, Tulu and Konkani - its only free-looking
   engine was the local AI (Ollama), which is usually not running. So every page failed at once and the screen retried for ever ("late" -> "Translating" -> "late" ...).
   The free online engines of the earlier V5.3 / V5.4 line are now back, as SEPARATE classes (additive; no existing engine changed): `GtxEngine` (Google Translate web, no key; Sanskrit, Tulu, Konkani, Arabic, Persian ...)
   and `MyMemoryEngine` (Sanskrit, free daily limit). Order: your own service / Sarvam / Azure / Google key first when they exist, then the free engines, the local AI last. Switch off with `coastal.gtx.enabled=false` / `coastal.mymemory.enabled=false`.
   (`CoastalCatalog`, `TranslationChain` generic order, `CoastalConfig` and `TranslationChainTest` updated; checked with a no-key chain: sa, tcy, kok all answered by gtx.)
2. **Safety net** (`js/app.js`): if the hub is down or every engine fails, Tulu / Sanskrit / Konkani pages are shown and read in Kannada by Edge's own translator, clearly labelled ("Kannada instead of ..."), and never stored as the real translation. No more endless loop.
3. **"Translation: Microsoft Edge (built-in, free)" chip hidden while all is well** (`css/v522.css`): it was only a status light (which engine works) - it gave no choice. It is still in the page and comes back by itself, red, if the engine is not ready (click = re-check), so a school PC with a problem is never silent. The rest of the row moves left automatically.
4. **Sanskrit chip** is now a plain language switch added by `js/v522-layout.js` (not a model entry, so nothing is downloaded for it).
5. **Nature screens looked disabled** (`js/screen-theme.js`): both are screensavers by design (they sleep while the PC is used, to cost no CPU), so choosing one showed nothing until 45 s of idle time. Choosing one now shows it at once ("Back to the reader" / Esc returns); the resting rule is unchanged and explained in the panel.
6. **DARCL robot animation back on the main screen** (`js/darcl-robot.js` + `css/v523.css`, from the V5.2 line - it was missing from the V5.2.2 line): bottom-left, bobs and blinks, waves now and then when DARCL is On, grey and asleep when Off, walks while the reader speaks, a speech bubble on click. CSS animation only (no CPU loop beyond a 1-second state check); stands still if the PC asks for less motion.
7. **Robot in 3D / HD depth**: vector gradients, rim light, glossy highlights, ground shadow, a soft 3D tilt on hover - all drawn once, so no extra CPU; animations pause by themselves on a slow PC (`wn-lite`), while a page is being prepared, and when the tab is hidden.
8. Tests: the old tests of the removed script list / moved rows were adapted (old lines kept as comments); new `js-tests/v523.test.js`. Whole JS suite: no test fails that did not fail before.
9. **"Translate all pages in background" retired** (screen only): it works only with a paid cloud engine (Azure / Sarvam) - with Edge it ended in "Choose a cloud mode first" - and "Translate JSON & speak" does not use it (separate code path). The button is kept hidden + disabled in `index.html` (app.js still binds to it) and its code is untouched. "Original JSON" now sits right beside "Translate JSON & speak" on the Analyze row, so the panels below move up.
10. **"N languages ready" chip hidden** (it only repeated the ticks; it still appears as "Get all N ready" when a model must be downloaded). **Sanskrit, Tulu and Konkani chips** added beside the others (`js/v522-layout.js`; plain switches, no model download) - 14 language chips.
11. **School login: "Access denied for user 'avnadmin' (using password: NO)"**: DBeaver reads Windows variables fresh at each start, but a program only sees the variables that existed when its parent (IntelliJ, a command window) was started - so AIVEN_PASSWORD was invisible to the app although set. NEW `config/WindowsEnvFallback` (an EnvironmentPostProcessor, Windows only): when AIVEN_PASSWORD / AIVEN_USER (and DB_* / SPRING_DATASOURCE_PASSWORD) are missing from the process, it reads the saved value from the Windows registry (user, then machine) as the LOWEST-priority source - nothing already set is overridden and values are never printed. The school message now says "NO password given - set AIVEN_PASSWORD" when that is the cause. Aiven itself is fine (it answered).
12. Everything from the V5.2.2 layout round stays (boards higher, hourglass inside "Reading now", Sanskrit chip and preview, visible "why it is late"). Visible version is now 5.2.4.

# V5.2.2 layout round (30 Nov 2026) - "Original" and "Reading now" boards higher, Sanskrit fixes; school edition only (the PV edition is untouched)
1. **Boards moved up** (appearance only, same element ids, no logic changed; new `css/v522.css`): "Script for reading" + its drop-down + the note line under it are switched off
   (`js/coastal-langs.js`, kept as comments, back with `window.PDFVOICE_SCRIPT_PICKER = true`); "Style" sits in the row of the other drop-downs (seven lists on one row);
   "Translate JSON & speak", "Translate all pages in background" and "Original JSON" follow "Test translation"; the "Voice: ..." line + gold HD badge sit beside the version numbers.
2. **Hourglass inside "Reading now"** (new `js/v522-layout.js`): the waiting card is moved into that board, so the board is never an empty frame.
3. **Sanskrit text preview**: while the Sanskrit page is translating, the page's own wording is shown (greyed, "NOT read aloud") under the hourglass; the translation replaces it on arrival.
4. **Sanskrit button** added to the language chips (`js/lang-packs.js`): quick language switch; Edge has no Sanskrit model, the language hub translates it.
5. **Sanskrit "reload loop" - most likely cause fixed** (`js/engine-gate.js`): Tulu / Sanskrit / Konkani are the only languages that depend on the language hub's status. A status call that merely
   failed (hub busy translating, slow answer, window regaining focus) was read as "no engine": the language in use was dimmed and the list moved back to Original, which reloads the page.
   The last good answer is now kept. Not reproduced on a PC with the hub + Edge.
6. **Sanskrit "keeps reloading" - found from the owner's screenshot** (`js/v52-light.js`, `js/v522-layout.js`): the hourglass could not read the language name from the "... translation of this page is late"
   text, so it said "your language", and on every retry (late <-> Translating to ...) it counted as a new page and the seconds restarted. The name is now read from both texts (the counter keeps running).
   The reason the page is late was hidden by css/v52.css; it is now shown inside "Reading now" ("Why it is late: ...") and in the Messages window.

# V5.2.2 SCHOOL EDITION (PDF_To_Voice_JSON_Translation_V5_2_2) - for schools and colleges
- Audience: Students, Elders, Youth only. The private-edition mode and its narrator style are switched off: the options are commented out in index.html,
  the mode is commented out in js/audience.js and app.js, a switch in index.html turns it off before app.js runs.
- Three switched-off scripts were moved OUT of the web folder into `disabled-private-edition/` (not served, not built).
- Server: the edition can never offer that mode, even if a properties file names it (EditionConfig filters it out) - the family-friendly page filter is always on.
- Edition Studio, edition files, README / HELPME / DeveloperInstructions (md + pdf) / CHANGES: no such wording left. Tests adapted (old lines kept as comments) + NEW js-tests/school522.test.js.

# V5.2.2 (PDF_To_Voice_JSON_Translation_V5_2_2) - first page at once, ONE Edge window, language switch without the long wait; additions only
1. **Two Edge windows fixed** - `Models_Report.bat` opened `edge://components` from the command line; Edge refuses edge:// addresses there and opened an EMPTY
   "New tab" window beside the app. That line is now a comment (`rem OLD V5.1.0`); the report window only prints the hint. Only the robot / Application_run.bat open Edge.
2. **Language switch stall fixed** (`js/edge-translate.js` + `js/v52-quick.js` + one line in `app.js` quickPage):
   - NEW `EdgeTranslate.isWarm(src, tgt)`: true once that model is loaded in memory in this window (read only).
   - A COLD model (a new language, the first page after a switch) no longer waits 3 s for Edge: the online engine (GOOGLE_API_KEY) is asked AT ONCE for the
     page being read (1.5 s for the next pages). A warm model keeps the old timing (Edge first). Edge keeps loading its model in the background as before.
   - The hourglass card (`js/v52-light.js`) now says WHY after 15 s: no online key on this PC, or the key was refused (code + message) - instead of counting minutes.
3. **"Reading now" shows THE page in concern** - the "Text of the next 3 pages (... NOT read aloud)" box (`js/v503-flow.js`) is OFF (code kept;
   `window.PDFVOICE_NEXT3_TEXT = true` brings it back). NEW `firstLines()` in `app.js`: on a cold model the first few sentences of the CURRENT page go to the online
   engine on their own, so the start of the page appears in the chosen language within a moment ("part 1 of 2"), the whole page follows.
4. **DARCL START-UP PRE-TRANSLATION** (the offline job) - NEW package `com.org.pdfplatform.prewarm` with its own controller `/api/v1/prewarm`:
   - When the application is up it starts by itself (ApplicationReadyEvent - no click, no batch file needed): the LAST file analysed (kept permanently), else the
     HEAVIEST of the 10 newest PDFs in Downloads; its first 2 readable pages; the last 2 languages chosen (Kannada when none yet).
   - Every page x language at the same time: CompletableFuture on Java 21 virtual threads (Semaphore: at most 4 calls in flight), Java Streams for the page /
     language loops, JDK HttpClient to the language hub (8097) -> the online engine with a key (Google, else Azure, else Sarvam). Pages already done are skipped.
   - Kept in `%LOCALAPPDATA%\PdfVoiceAndGames\prewarm` (permanent, outside every release folder, newest 5 books). Same fingerprint as the browser (SHA-256 of the
     first 256 KB + size), so when that file is opened `app.js` (fromCache -> fromDisk -> NEW fromPrewarm) shows page 1 at once.
   - NEW `js/v53-prewarm.js`: reads those pages (one request per file + language, never waits more than 0.7 s), tells the server the language chosen and the file analysed.
   - NEW `Prewarm_Last.bat` (+ `scripts/Prewarm_Last.ps1`) and `prewarm.sh`: print the result - and whether GOOGLE_API_KEY works. Called at the end of
     `Application_run.bat`, `Application_run_with_RabbitMQ.bat` (so also `ApplicationRun.bat`), `Run_All.bat`; `ApplicationRun.sh` starts `prewarm.sh` in the background.
   - Settings `app.prewarm.*` in application.yml (enabled, pages, languages, parallel, scan-downloads, ...). No key = nothing leaves the PC and the report says so.
   - Why not right after Build_all.bat: the pre-translation needs the language hub (8097) running; it runs the moment the app starts instead, never holding the start up.
   - Why not a separate JVM/port: one more JVM costs ~150-250 MB on the 8 GB school PCs; it is its own package + controller + endpoint inside the main app (no existing code folded in).
5. Tests: NEW `js-tests/v522.test.js` (5), NEW `src/test/java/.../prewarm/PrewarmStoreTest.java`, `PrewarmServiceTest.java`. Version badge 5.2.2.
Not changed: every service, list, button, screen and layout of V5.2.1. Edge stays the translator; Kong / RabbitMQ / Camel untouched.

# V5.2.0 (PDF_To_Voice_JSON_Translation_V5_2) - School Admin login kiran / Kiran@123 working; configuration only, NO Java / JS logic changed
1. `src/main/resources/application.yml`: the Aiven password can now also come from the Windows environment variable `AIVEN_PASSWORD` (and the user from `AIVEN_USER`) -
   the same variables DBeaver uses. Before, the app only looked at `SPRING_DATASOURCE_PASSWORD` / `config/db-secret.properties`, so on a PC without them the School door said
   "School database not reachable" and no login worked. Old ways still win in the same order (SPRING_DATASOURCE_PASSWORD > db-secret.properties > AIVEN_PASSWORD).
2. `config/school-seed.properties`: admin `kiran` password is now `Kiran@123` (was kiran@123). std1..std3 unchanged.
3. NEW `config/Kiran_Admin_Login_V5_2.sql` (git-ignored): run once in DBeaver - creates `kiran` (ADMIN, Kiran@123) or sets its password again if the row already exists
   (the start-up seed never changes an existing login). `config/school-seed-users.sql` carries the same new hash.
4. Version badge 5.2.0 (text only). The Maven version / jar name stays 5.1.0 so every .bat keeps working unchanged.
5. `Build_all.bat` (steps added only, the existing npm / Maven steps unchanged): **self-heal of a damaged node_modules**. A finished npm install leaves the marker
   `node_modules\.webnine-install-ok`. If the marker is missing (build window closed half-way) or acorn / es-check / jsdom / fake-indexeddb cannot be found
   (e.g. "Cannot find module ...node_modules\acorn\dist\acorn.js"), node_modules is deleted and installed fresh. The first build after this update reinstalls once
   (no marker yet). A locked folder stops with a clear message instead of a broken build. File saved with Windows (CRLF) line endings.
Not changed: every service, list, button, screen and layout of V5.1.0.

# V5.1.0 (PDF_To_Voice_JSON_Translation_V5_1) - language-pack report, button lock, quiet model messages; additions only
1. NEW `Models_Report.bat` (+ `scripts/Models_Report.ps1`): `Run_All.bat` starts it in its OWN window. It lists Edge's language packs (folder `EdgeTranslateKitLanguagePack`) with
   their sizes and versions, refreshed every minute, and warns when the disk has less than 3 GB free (a full disk stops Edge saving packs). Read only. It also opens a second
   TAB in the 8089 Edge window with `edge://components` (pack status / version). Stop_Application.bat / Run_All stop close the window.
   Note: Edge shares packs between languages (4 packs - en-ar, en-as, en-awa, en-ca - served all 11 languages on the test PC), so that list does not grow per language.
2. NEW `Pack_Language_Models.bat` (+ `scripts/Pack_Language_Models.ps1`): finds `EdgeTranslateKitLanguagePack` on the PC and zips it as `SouthIndianLanguages_Spanish_French.ZIP`
   in the main folder (to keep / upload to a PRIVATE GitHub repo as a Release asset). NEW `Restore_Language_Models.bat` puts the packs back (never overwrites existing ones;
   Edge may re-check them on another PC). The ZIP itself is NOT inside this release (it is made on the PC that downloaded the packs).
3. "Analyze" is switched off while "Translate JSON & speak" runs (the other way round already worked) and is switched on again when it ends (js/v503-flow.js).
4. Edge model wait / stall messages (EDGE_MODEL_DOWNLOAD, EDGE_MODEL_STALLED) are shown ONCE as a small information card, then kept quiet for 10 minutes - they flashed again and
   again before (js/visual-errors.js). All other messages unchanged.
5. Version badge 5.1.0. `Make_Edition.bat` copies the report files into editions. NEW js-tests/v510.test.js (2 tests).
Not changed: every service, list, button and layout of V5.0.3. Not done here: a separate online quick-translate service (needs your OK - it would leave "Edge only").

# V5.0.3 (PDF_To_Voice_JSON_Translation_V5) - screen tidy-up + re-open window; appearance only, no service / list / button logic changed
1. NEW `open 8089PortBrowserWindow.bat`: when the 8089 Edge window was closed by mistake while the servers still run, double-click it - it checks port 8089 answers and opens
   http://localhost:8089 again in Microsoft Edge with the SAME profile (language models re-used, nothing restarted). With Edition Studio running (port 8100) it opens /?studio=1.
   Make_Edition.bat copies it into every client edition.
2. Games drop-down: fixed width (measured on the PC by js/v503-tidy.js; 167 px fallback in css/v503.css).
3. One duplicate button taken out of the top line.
4. Compass area: "where your screen faces" removed - it now reads "No compass sensor on this PC - click to set" (js/hud.js, one line; js-tests/ui.test.js updated).
5. Header bar slimmer: 80 px -> 46 px (compass and logo 58 -> 40 px, compass and Sun lines share one line, tighter button padding) - css/v503.css.
6. "Nature" bubble-controls panel (Nature screen - IT tool bubbles): starts folded (tucked) at the right window edge, half an inch (48 px) below the School Login bookmark - js/v503-tidy.js.
Existing files changed: index.html (+1 css, +1 script, version 5.0.3), js/hud.js (1 line), js-tests/ui.test.js (1 line), Make_Edition.bat (+1 copy line).

**Round 2 (same V5.0.3 release, 25 Nov evening) - bugs reported on the running app:**
7. SPEED - the "Load time 7:59 / Edge sent nothing for the Kannada model for 60 seconds" LOOP (js/edge-translate.js). When a model is already downloaded, or has just finished
   downloading, Edge LOADS it into memory and sends no progress events. On a slow / 8 GB PC that takes longer than 60 s, so the old guard gave up, ABORTED the load, and the next
   try loaded it again from zero - for ever. Now the 60 s no-progress guard watches only a real download; loading gets up to 4 minutes and is never aborted (a new try joins the running
   load); the first piece of a just-loaded model gets 3x the time. Proven by js-tests/v503.test.js (both tests fail on the old file, pass on the new).
8. INSTANT TEXT: while "Reading now" waits for the chosen language, the text of the next 3 pages is shown at once under the waiting line, marked "the translation is coming,
   this text is NOT read aloud" - the translation replaces it as soon as it arrives (js/v503-flow.js). The voice never reads the original.
9. JSON boards: "JSON preview" + "JSON text" are shown ONLY after "Translate JSON & speak" (they now really hover over the dimmed Analyze boards - the press was held back by
   js/v501-ops.js before json-float.js could see it); a real Analyze tap or a new file hides them; the "Analyze boards" button is removed; the hovering boards sit 40 px higher.
10. LANGUAGE MODELS: they stay in the hidden .\language-models folder of the main folder. Updating to a new release: unzip OVER the existing folder (copy and replace files) -
   do NOT delete the old folder first, or the models are downloaded again (that caused the "Welcome to Microsoft Edge" tab and the long first load on 25 Nov).
Files (round 2): js/edge-translate.js (marked "V5.0.3"), NEW js/v503-flow.js, css/v503.css (+sections 4-5), index.html (+1 script, cache versions), NEW js-tests/v503.test.js, package.json (+test file).


# V5.0.2 (PDF_To_Voice_JSON_Translation_V5) - three NEW separate Camel microservices; additions only
Each is its own small Spring Boot + Apache Camel service (own folder under camel-json-services, own port, own endpoint). No new broker, no Eureka, no Kafka, no new Kong/RabbitMQ.
Kong and RabbitMQ are untouched and still do what they did; the Camel services take the LARGER / LONGER jobs and fall back to them when a service is not running.
1. camel-json-lane (8102) - LONG-JOB LANE. A big PDF (20 MB or more, camel-lane.min-mb) is queued in Camel and run one at a time (retried twice, handed back to the in-app queue if it fails).
   Normal PDFs never touch it - the first pages of a normal document appear exactly as fast as before. Main app: package com.org.pdfplatform.lane (loopback-only /api/v1/lane/run and /fallback).
2. camel-json-doccache (8103) - DOCUMENT PAGE CACHE. Analysed pages are kept on the local disk (not in memory), deleted when it starts and stops. Choosing the same file again shows its
   first pages at once above the JSON buttons while Analyze reads. Page: js/camel-doccache.js. Main app door: /api/v1/doccache/**.
3. camel-json-warmup (8104) - MODEL WARM-UP SCHEDULER. Picks ONE language whose Edge model is already on the PC (never a download) and loads it while the page is quiet; the PC must not be busy,
   at most 3 models in Edge, 20 s apart. Page: js/camel-warmup.js. Main app door: /api/v1/warmup/**.
Existing files changed (each carries the comment "Changes only for the new Camel microservices (V5.0.2)"): JobsConfig.java (+Environment, queue wrapped by LaneWiring - old lines kept as comments),
app.js (+ read-only docPages hook), index.html (+2 script tags, version 5.0.2), application.yml (+defaults), config/robot.properties, Application_run.bat, Stop_Application.bat,
Build_all.bat (message), Make_Edition.bat, make_edition.sh, camel-json-services/pom.xml (+3 modules).
4. MORE 3D for all contents (css/v502-3d.css, linked in the main page, the student screen and the three school pages): panels, tool rows, notices, chips, text windows, headings, text boxes, sliders and
   student / school cards get raised-slab or sunk-window depth. Appearance only - no size, margin, padding or position changes, so nothing moves.
5. HD translator voices, MS Edge only (js/hd-voice.js): the Microsoft "Online (Natural)" neural voices are ranked above older offline voices of the SAME first-choice country (speech.js, one marked
   line behind the switch PDFVOICE_HD_VOICE, which only Edge turns on); never another country's voice. A gold 3D "HD" badge on the Voice line; one message lists the languages without an HD voice yet.
Existing files changed also: speech.js (1 marked line), index.html (+3D css, +hd-voice.js), student/index.html and school/admin|live|test.html (+3D css).
New: BuildAllJUNIT.bat (compiles every JUnit test case) and RunAllJUNIT.bat (runs them all and prints one table).

# V5.0.1 (PDF_To_Voice_JSON_Translation_V5) - additions only; existing logic of Analyze / Prev / Play / Next / Test translation / the lists is unchanged
- **"Translate JSON & speak" / "Translate all pages in background" work:** the error "Nothing to translate yet - You pressed ... before choosing a file" appeared because these buttons only worked AFTER Analyze. Now a chosen (or newly chosen) file is analyzed first and the pressed button continues by itself (js/v501-ops.js). The original guard lines in app.js are untouched.
- **One at a time:** while Analyze reads, the JSON buttons are locked (a press is remembered and runs right after); while a JSON / background translation runs, Analyze is locked - pressing it twice within 6 s stops the translation and analyzes.
- **New board "JSON text - <language>":** beside the JSON preview, shows ONLY the chosen language's text of the translated pages, the page being read in gold. "JSON preview (first 3 readable pages, short)" now sits on a 3D sign board like Original / Reading now.
- **Camel JSON services (NEW folder camel-json-services):** camel-json-gateway 8098, camel-json-translator 8099, camel-json-cache 8101 (Apache Camel 4.8, SEDA routes) - used ONLY by the two JSON buttons: page on screen first, shared cache (pages appear instantly the second time), language-hub translation in parallel when the hub has an engine. Main app: FeedProxyController (/api/v1/feed/**). Optional: without them the buttons work as before with Edge.
- (private-edition item - not part of the school edition)
- **Natural voice translation:** PDF line breaks inside a sentence are joined before Edge translates (whole sentences, not line-by-line - js/edge-translate.js naturalJoin; off: PDFVOICE_NATURAL_JOIN=false). The voice rises on questions, lifts on exclamations, breathes after sentences / commas (js/speech.js prosody; off: PDFVOICE_NATURAL_VOICE=false).
- **Language pick starts Play** in that language; Play glows gold while reading; Stop flickers and vibrates when pressed.
- **Messages** button moved into the top line beside Screen / Check voices / Games; **DARCL On/Off** chip there too.
- **Darker list headings and "Voice: ..." line** on the nature screen.
- **Gold spray** on the JSON buttons (gold fill left to right like the Analyze row, plus a gold burst in the pressed button).
- **WebNine logo in the browser tab** (favicon) on every screen and game.
- **Fix - DARCL Off although Run_All.bat ran:** nothing told the app the robot was there. robot.jar now writes logs/darcl.heartbeat (every ~5 s) and passes -Ddarcl.home; GET /api/v1/darcl/status reads it. Robot test: 6/6 (2 new).
- **Fix - School Login door empty:** Run_All.bat runs the edition folder dist\PDF_Voice_general, which never gets config\db-secret.properties (secrets stay out of client templates) -> no DB password -> "database offline" -> the door's first check failed and nothing was drawn. Run_All.bat now points the services at the secret files of the main folder (SPRING_CONFIG_ADDITIONAL_LOCATION - nothing is copied), and the door always shows the login form, with the reason and Retry when the database is not reachable.
- **Run_All.bat rebuilds when the sources are newer than the built jar** (a new version unzipped over an old folder kept running the OLD jar).
- Tests: js-tests/v501.test.js 12 new (all pass); 4 older assertions updated for Deeper voice 1/2 (old lines kept as comments); the 21 known older failures are unchanged (same list as before).

# V5 (PDF_To_Voice_JSON_Translation_V5) - built on V4.4.4.4.4 NewImproved; appearance only, no translation / voice / queue logic changed
- **JSON buttons on top:** "Translate JSON & speak", "Translate all pages in background", "Original JSON" now sit on the same row as Style (the empty space beside it) and stretch to fill it. IDs unchanged.
- **Removed text:** "Pulling the whole PDF in the background: N of M pages (K waiting)" is switched off (commented out in js/app.js, the pull itself is unchanged).
- **Games button:** "Entertainment Games" words replaced by game icons in the gold pill (name kept in aria-label / tooltip; "start the games service" now in the tooltip and the message window).
- **Gold sequence:** after Analyze is clicked, "Translation: ...", "Non text contents view" and "Test translation" turn gold left to right (soft dissolve, one after the other) into solid gold 3D buttons (css/v5.css + js/v5-ui.js).
- **School Login bookmark + sliding door:** tab renamed "School Login", drawn as a gold ribbon bookmark on the left edge of the login door at the right of the screen. Pull it left = door opens, push right = door slides away (click, Enter/Space and arrow keys also work); the translation blocks converge slightly while it is open (js/school-door.js, school/panel.js).
- **Right-edge strip:** the browser scroll bar strip (painted with the plain page colour, not the nature scene) is switched off; a thin gold scroll marker replaces it. Wheel / keys / touch scrolling unchanged.
- **Narrower buttons:** "Screen" and "Check voices" (speaker icon removed).
- **Message window:** new floating, draggable, foldable window (js/msg-window.js) showing the file chosen, list changes, button presses and the app's status lines (read-only mirror, nothing in the logic changed). Error / notice cards now open at the TOP right instead of the bottom right.
- **Footer:** WebNine footer panel is 48 px (half an inch) lower in height and more see-through so it no longer covers the water.
- Tests: 5 new (js-tests/v5.test.js); 6 older assertions updated for the new markup. The 21 older failures listed in HELPME.md are unchanged.

# V4.4.4.4.4 (performance fix) - light, balanced, no zombies, text only
- Fix: language-service (8096) crashed at start-up on Windows with InvalidPathException in TesseractOcr.resolveBinary (a PATH entry with quotes / a stray character). Every path probe is now guarded (a bad PATH entry just counts as "not here") and the constructor can no longer stop the service from starting.
- **Text in pictures (kids' rhyme pictures) - "read it several ways, believe the dictionary":** `/api/v1/lang/ocr` reads the picture as it is; when that is not real language (coloured, outlined, shadowed letters on a busy picture) it re-reads the SAME picture in other views - colour-cluster "ink" views (k-means: the lettering colour becomes black), best colour channel, contrast stretch, adaptive local threshold (normal and inverted), saturation key, plus the sparse-text layout (psm 11) - and keeps the reading whose words the language's own spelling dictionary recognises most. Clean pages stop after the first reading (no extra time). Answer now also has `view`, `boosted`, `attempts`; `?boost=false` switches it off. Pure Java (java.awt) + Tesseract, no new service, port or library. Sandbox test: a red, white-outlined rhyme on a green busy background - plain Tesseract gave garbage, the ink-colour view read all 4 lines exactly (about 3 s).
- **Picture upload:** the file chooser now accepts PNG / JPG / GIF / BMP. A picture becomes a one-page PDF (PDFBox) and then follows the existing picture-page flow: "Read by picture (OCR)" -> translation -> voice. Nothing existing was changed.
- OCR fix: "Tesseract could not be started" - the PC check (Run_All.bat / Application_run_jar.bat) now installs Tesseract OCR when it is missing and downloads the language data (eng, kan, tam, tel, mal, hin, mar, urd) into %LOCALAPPDATA%\PdfVoiceAndGames\runtime\tessdata; the language service also finds Tesseract in the usual folders by itself, and the error message now tells a Windows user what to do. Settings: install.ocr / ocr.* in config\prerequisites.properties.
- NewImproved: right-hand strip behind the School tab (the browser scrollbar track) is now see-through (css/gold.css, ?v=4.4.4.4.4b).
- NewImproved: language-service /ocr cleans text read from a picture (OcrText) and answers textInPicture=true/false.
- Text only: js/text-only.js drops grids, borders, symbols, emoji, dot leaders and diagonal watermark fragments before translating or speaking (picture text via OCR is kept).
- Robot: memory-capped JVMs (jvm.opts), zombie reaper at start. Application_run*.bat: one JVM per service (spring-boot.run.fork=false), MAVEN_OPTS caps, scripts/Reap_Stale.ps1 stops stale leftovers first.
- Browser: big PDFs (>12 pages) are translated in an adaptive look-ahead window (3-12 pages by measured speed) instead of all pages at once; no model warm-up beside big PDFs; server-queue polling backs off. "Translate all pages" unchanged.
- Docker/RabbitMQ stays optional (the heaviest part); the in-app queue is the light default.

## V4.4.4.4.2 - merged with V4.4.4.4.1 (nothing of either line is lost) + speed for the 11 languages

- **Merge:** this release is built on **V4.4.4.4.1** (Persian-hang fix, RabbitMQ LOAD_PAGES job, load-time counter, no automatic English reading, engine-gate, fresh-start rules) plus everything of V4.4.4.4.2 listed below.
  The earlier V4_4_4_4_2 ZIP had been built without the V4.4.4.4.1 fixes - that is why a random language change showed the English original ("Reading now - original (not translated)") and felt slow. Use this ZIP, not the earlier one.
- **First 4 pages at once:** the quick preview now returns the first 4 readable pages (was 2). They are shown, translated and spoken at once; the rest of the book is read by the background queue (RabbitMQ when on).
  Two paths exist and are tried in this order: `/documents/preview` (4 pages + whole book in the queue) -> V4.4.4.4.1 `LOAD_PAGES` job -> direct read. The queue merge of the second path is `mergeFullQueue` (renamed so the two never shadow each other).
- **The robot's next-language guess:** the languages used most recently, then the neighbours of the current one (South Indian / North Indian / world groups), are guessed as the next click. While nothing is translated or spoken,
  the Edge translator of the 2 most likely languages is loaded into memory (only if its model is already on the PC - no download; never more than 2, because Edge keeps 4 sessions and old school PCs have little memory), so a sudden language change starts from a warm translator.
- **Any language to any language (11 x 10 = 110 pairs):** new tests switch every ordered pair, idle and while the voice reads, with two sudden changes in a row: screen and voice always end in the last language, never the old one, never the English original.
- **Not added on purpose:** Camel, Eureka/discovery and further servers/ports - RabbitMQ + Java 21 CompletableFuture + Kong already do this job; more pieces would only make debugging harder. 22 languages: later, same design (the language list drives everything).
- **More narrator styles (school and elders):** Style list now also has Lullaby voice (very soft and sweet), Mother's voice (warm and caring), Storyteller (expressive, for adventure stories), Female Leader (confident, inspiring) and
  Clear and Loud (for elders - strong, slow words, loudest volume). Same female narrator, different speed / pitch / loudness / pauses. Plain, school-friendly names only.
- **Indian accent everywhere:** every language is spoken by its own Indian voice (English words and numbers inside the text included); Spanish = Spain, French = France. English follows the region of the PDF: Hindi / Urdu PDF = North Indian voice,
  Marathi PDF = West Indian voice, otherwise South Indian (the voice of that language reads the English). Edge has no real "Bengali-accented English" voice; East / North-East join by adding a row in `EN_REGION` (app.js) when those languages join.

- **Known:** 21 older browser tests (js-tests/ui.test.js, v4444.test.js) already failed in the V4.4.4.4.1 ZIP you sent (they expect the pre-V4.4.4.4.1 behaviour: per-page Edge calls instead of queue jobs, original text read on failure). They are listed in HELPME.md; the app behaviour is the V4.4.4.4.1 one.

# V4.4.4.4.2 - South Indian English, page-as-in-PDF view, bedtime voices, logo/footer, 3D buttons, nature screen, mute, 5 more games

- **English only in a South Indian accent:** English text, numbers and English words inside other-language text use the South Indian English voices (en-IN list); no foreign (US/UK) voice is used as a fallback. Spanish/French keep their own accents.
- **Junk characters from old-font PDFs:** `LegacyAsciiFont` detects legacy-font text (garbled ASCII) so it is no longer read/translated as English.
- **Original panel = the PDF page as it is:** in Mode "Translate - Auto" the "Original - page N" panel shows the page picture (`GET /api/v1/documents/{id}/pages/{page}/image`), screenshots and junk included; "Show the text instead" switches back. Other modes unchanged.
- **WebNine logo** moved to the top bar beside "Check voices"; **footer** pushed down about half an inch and made shorter (all screens and games).
- **Persian:** the voice heading now reads "Shamma - Persian (India)" (fa-IR voice) with "Farid - Persian (India)" as the male voice.
- **Bedtime-story Style list:** Warm, Warmer, Deeper voice 1, Deeper voice 2, Bed Time Story voice, Soft and slow - each with a different speed, pitch and pause between sentences. The word "Private reading" is removed.
- **Bug fix:** the "Reading now" highlight no longer disappears when another language is chosen while reading.
- **3D buttons and dropdowns** (deeper, no black).
- **Screen settings:** Classic / Nature HD (bubbles that burst into petals and fruits) / Bubbles / Simple, 9 colour presets, and a mute for the nature splash sounds (off by default).
- **Games:** shared mute button (M key) in every game that makes sound; 5 new original games: Star Pilot Rescue, Orbit Lander, Galaxy Gem Run, LittleKirana - Jungle Temple Quest, Karmalina - Ocean Pearl Dive (15 games in total). Only original characters (LittleKirana, Karmalina); no Hot Stuff / Charmaine look-alikes were added.
- **Checked here:** main JS suite 305/305, games JS suite 60/60, ES2015 (old Edge) check clean. **Not run here:** Maven build (no Maven Central access from this workspace), real MS Edge voices, RabbitMQ. Please run `mvn test` once on your PC.

# V4.4.4.5 - fresh start every time, first 2 pages at once, the voice starts with the first lines

- **Fresh start:** opening the application again no longer brings back the last PDF, its page, its choices or its saved translations (the "27 page(s) from saved translations" line).
  At every start the page deletes what V4.4.4.3 / V4.4.4.4 kept in the browser (IndexedDB + localStorage) and empties the page cache on the hard drive (`DELETE /api/v1/page-cache`).
  The keep code is switched off, not deleted (`js/app.js`, marked `V4.4.4.5`); `window.PDFVOICE_KEEP_SESSION = true` brings it back.
- **First 2 pages at once (the PDF no longer has to be read whole before anything shows):** new `POST /api/v1/documents/preview` (`QuickPreviewController`) reads only the first readable pages
  (a 104-page book: about 0.05 s) and, in the SAME upload, hands the whole file to the background job queue - **RabbitMQ** when it is on, otherwise the in-app queue.
  Pages 1 and 2 are shown and translated straight away; the other pages show "still being read in the background" and fill in by themselves; the line under the player says
  "First pages ready in N s - the other N pages are being read by RabbitMQ". A voice that reaches the end of page 2 before the rest arrives waits and goes on by itself.
  Old servers / any problem with the preview = the V4.4.4.4 way, unchanged.
- **The whole PDF is read in parallel:** `PageTextExtractor` reads page ranges on up to 4 threads (each with its own copy of the PDF - PDFBox is not thread-safe), same text, same order
  (checked against the old loop on a 104-page PDF: identical; 2-core PC 620 ms -> 430 ms; 4-core PCs gain more). Files over 60 MB use at most 2 threads (memory of school-lab PCs).
- **Translation feels faster:**
  1. the page being read starts with a short first piece (about 2 sentences, `FIRST_PIECE = 280`) - its first lines appear in "Reading now" after one short call instead of after the first 900 characters;
  2. **early voice:** the voice starts speaking that first piece while the rest of the page is still being translated, then reads the rest (Edge translator + Edge voice; `window.PDFVOICE_EARLY_VOICE = false` switches it off);
  3. page 2 is queued right after page 1 (it used to wait for the background pull);
  4. the Edge translator for the chosen language is loaded while the PDF uploads (only when its model is already on the PC - never a download);
  5. the hard-drive page cache is waited for at most 1 s (was 4 s).
- Version 4.4.4.5 in the gold badge and the script addresses.
- **New game (games service, port 8095): "LittleKirana & Karmalina - Sunset Coast Quest"** (`games/kirana-karmalina-quest.html`, group "Coastal Adventures" in the Entertainment Games list).
  Two ORIGINAL characters: LittleKirana (a little sun-ray child - "Kiran" = ray of light: sunbeam + double jump) and Karmalina (a sea-shell girl: swims, glides under a seashell parasol, bubble shield).
  An HD side-scroller on the South Canara coast at sunset: beach, palm grove and lighthouse cliff, pearls, sun-gems (+1 heart), shell-flag checkpoints, gloom crabs, sea urchins, jellyfish, a gloom gate
  only the sunbeam opens, wide water only Karmalina can cross, and the Storm Crab boss (sunbeams hurt it, the bubble shield throws its waves back). Layered scenery, light rays, glow, particles,
  browser-made music and sounds (M = on/off). Everything is drawn by code - no picture or sound files, nothing from the internet. ES5 for old Edge; the effects step down by themselves on a slow PC.
  Keys: Left/Right move, Up/W jump, Space/Shift power, 1 or Down swap hero, P pause, Esc close; touch buttons on tablets. Tests: 43 game tests (4 new), catalog now 10 games.
- **WebNine Technology logo + footer on EVERY screen** (main app, student, school admin / live / test, school edu-games, games hub and all 9 arcade games): new `brand/` folder
  (`brand.css`, `brand.js`, `webnine-logo.png`, `webnine-footer.png`; a copy in `games-service/.../static/brand`). The black background and the logo's dark plate were cut out
  (see-through PNGs), so the screen's own sky blue shows through; a light/dark-edge shadow makes logo and banner look like a 3D carved sticker. No black anywhere: the footer band is the screen's sky blue.
  In the full-window arcade games the footer is pinned under the playfield and `games/common.js` makes the playfield that much shorter (one line, marked V4.4.4.5) - nothing of the game is covered.
- Tests: 299 browser tests (7 new, 4 updated with a comment: two tested the removed "keep after refresh", one counts page-cache calls, one counts translated parts), old-Edge (ES2015) check clean,
  new Java test `PageTextExtractorTest`. The new Java reader was compiled and run against PDFBox here; NOT run here: the Maven build (Maven Central is not reachable from where this was prepared),
  real Edge, real speakers, real RabbitMQ.
- **Honest limit:** with the free Edge translator the translating itself happens INSIDE Edge on the PC (that is what makes it free) - Java / RabbitMQ cannot do that part faster;
  they now take all the PDF reading off the screen's path. Edge translates one piece at a time per language.
# V4.4.4.4.1 - Persian no longer hangs, no automatic English reading, load-time counter with RabbitMQ hand-off, engines without IDs dimmed, 3D sign-board panels

- **Persian (any language) hung after quick language clicks - fixed.** Cause: Edge destroys a translator when the cancel signal used to CREATE it fires; the shared Persian translator was created with the first page's signal, so the next language click destroyed it and every later Persian page waited for ever. The translator now has its own signal, a cancelled page just stops waiting, a piece with no answer for 45 s is given up and retried on a fresh translator, and a language you come back to is retried at once.
- **"Translate JSON & speak" / "Translate all pages in background" / "Original JSON" work again.** The JSON button was frozen by the same dead translator. "Translate all pages in background" without an Azure / Sarvam key now translates every page with Edge in the background (live counter) instead of only showing a warning.
- **No uninstructed reading of the Original (English).** When the chosen language is late, the player waits and speaks only the translation; "Reading now" no longer fills with the English text. (Old behaviour: `window.PDFVOICE_READ_ORIGINAL_ON_FAIL = true`.)
- **Load-time counter** in "Reading now" ("Load time 0:42"). After **1 minute** the missing pages go to the server queue - **RabbitMQ** when it is on (Azure / Sarvam key needed), or the language hub's parallel CompletableFuture batch; without any server engine the panel says which ID to set.
- **First half of a page ASAP:** the first piece of every page is small, so its first half appears in a few seconds, the rest follows; table-of-contents dot leaders are squeezed (jdbc_tutorial.pdf).
- **Engines whose ID is not set are dimmed** in their own list: Mode (Azure, Sarvam, Ollama, Orate, Teach), Voice engine (Sarvam), the Coastal Karnataka languages (Tulu, Sanskrit, Konkani; Arabic / Persian when neither Edge's translator nor the hub can do them) and the OCR (Tesseract) languages. The tooltip says which ID to set.
- **"Version 4.4.4.4.1  Spring AI 1.1.7"** is on the same line as the heading.
- **"Original" and "Reading now" panels** look like 3D sign boards.
- **Every language, not only Persian:** the translator fix covers all language pairs (tested: Kannada, Tamil, Telugu, Malayalam, Hindi, Marathi, Urdu, Spanish, French, Arabic, Persian all hung on 4.4.4.4 after quick clicks and all work now).
- **Start fresh when the application is opened again** (new tab / window / Edge restarted): the last read document is no longer brought back. A refresh (F5) of the same tab within 30 s still continues the document. Old behaviour: `window.PDFVOICE_RESTORE_ON_OPEN = true`.
- **Common rule for every language:** the first 2 pages (the page on screen + the next) are translated at once on this PC; at the same moment all remaining pages go to the **RabbitMQ** queue and load in the background (needs `AZURE_TRANSLATOR_KEY` or `SARVAM_API_KEY`; the language hub for Tulu / Sanskrit / Konkani). Without a server engine Edge loads the rest in the background. Any page still late after **1 minute** (was 2) is handed to the queue too.
- **RabbitMQ loads the pages (no paid key needed).** Analyze now goes through the new background job `LOAD_PAGES` (RabbitMQ when it is on, otherwise the in-app queue): the first 2 pages are read and sent first - shown, previewed and translated at once - and the whole document follows and is merged in without losing the page, the language or translations already made. Pages still on their way show "still loading through the background queue". Azure / Sarvam are held back: the queue only uses them if their IDs ever exist; the free Edge translator on this PC translates the remaining pages in the background.
- Nothing that worked was removed; changed lines carry `V4.4.4.4.1` comments. Java: one new job type + endpoint on the existing job queue (no new server or port).

# V4.4.4.4 - female voices in every language, one gender through the whole narration, a shorter screen, a "Top" link, background translation sets its own Mode


## Round 2 (same version) - "everything is read in English" fixed, picture pages can be read
- **Build:** `Build_all.bat` no longer runs the browser tests (`npm run test:js`; the step was commented out in `pom.xml`) - its long output made the window slow to scroll. The old-Edge check still runs. Run the tests by hand with `npm run test:js`.
- **Build:** the main-app Maven line of `Build_all.bat` now has `-Dmaven.install.skip=true`: a damaged `maven-metadata-local.xml` in the PC's `.m2` folder (blank bytes) failed the last "install" step although the app was built. The app starts from this folder and does not need the copy in `.m2`.
- **What went wrong:** Mode was a cloud engine (Azure Translator) that had no key. Every page translation failed, the reader fell back to the ORIGINAL English text ("Reading the original text") and the English voice spoke it. Edge itself and the voices were fine.
- **Fix (`app.js`, marked `V4.4.4.4 (round 2)`):** a cloud Mode with no key (or a cloud call that fails with a key / network problem) now uses the Edge translator on this PC for that page, one calm notice says so, and the Mode list is left as the person set it. The engine chip adds "the Edge translator is used meanwhile". Old test "a cloud engine without a key" updated with a comment (it expected the English original).
- **Picture-only pages (slides, scans, School PDFs made of images):** now show the same "Read by picture (OCR)" button as old-font pages (`pictureCard`), starting at the document language. Needs the Language service (port 8096).
- English already uses only Indian-English (en-IN) voices when installed.

Rule of this round: nothing that worked was removed or rewritten. Where an existing line had to change, it carries a `V4.4.4.4` comment with the reason (and the old line where it fits).
The translators themselves (`edge-translate.js`, `flow.js`, `speech.js`, `cloud-voice.js`, `voice-router.js`, packages `translate` / `cloud`, the language hub) are untouched. New code is in new files:
`js/voice-gender.js`, `js/gender-anchor.js`, `js/top-link.js`, `css/top-link.css`.

- **The female voice was never played - cause and fix.** Edge on a PC whose Windows language is Kannada / Tamil / Hindi ... lists the Indian voices by their NATIVE-SCRIPT names
  (the screenshot's own message shows "Microsoft ಗಗನ್ Online (Natural)"). The page looked for the Latin names "Sapna" / "Gagan" inside those names, found nothing, then ranked the voices by name order - which put the
  male voice first. Spanish and French voices have Latin names (Elvira, Denise), so they always matched - that is why only they played female.
  Now `voice-gender.js` knows every voice by its Latin name AND its native-script spelling, and when a language has two voices and only one is recognised the other is the opposite gender (elimination).
- **Gender rules for every language** (Kannada, Tamil, Telugu, Malayalam, Hindi, Marathi, Urdu, English-India, Arabic and Persian - which are read with the Urdu (India) voice, the Indian-accent rule is unchanged - Spanish, French):
  1. the **Voice list shows female voices first, each marked ♀ / ♂**; the first female voice is the default until the person chooses (the person's own choice, male or female, is kept);
  2. the voice that reads is of the **chosen gender**; if it cannot start, **another voice of the same gender takes over first**, a voice of the other gender only when there is none (and the voice line says so);
  3. the same rules apply to the Sarvam Bulbul v3 speakers (female speakers first, marked).
- **More female voice options.** (a) Voices the browser really has for the language and the catalogue does not list (Windows "Kalpana", "Heera" ...) are added to the Voice list as extra choices - never invented.
  (b) `config`: `cloud.sarvam.tts-speakers` now lists 14 female bulbul:v3 speakers (priya, roopa, ritu, kavitha, neha, pooja, ishita, shreya, simran, kavya, shruti, suhani, rupali, tanya) - they work for Kannada, Tamil, Telugu, Malayalam, Hindi, Marathi, English
  (needs the Sarvam key). Honest limit: Microsoft's free Edge Natural voices have exactly ONE Indian-accent female voice per language (Sapna, Pallavi, Shruti, Sobhana, Swara, Aarohi, Gul, Neerja); more female voices come from Sarvam or from voices installed on the PC.
- **"Manasa" the girl became a boy in the middle of the narration - cause and fix.** The translator takes one sentence at a time and has no memory. "Manasa is a good girl" says *girl*; "Manasa respects her parents and teachers" carries only a NAME,
  which says nothing about gender, so the translator fell back to its default (masculine) - in Kannada the verb and the possessive then turn masculine (-ತ್ತಾನೆ instead of -ತ್ತಾಳೆ). The voice never changed the gender; the translation did.
  Now `gender-anchor.js` reads the whole document once, learns who is a girl / woman and who is a boy / man from plain evidence ("Manasa is a good girl", "Manasa respects her ..."), and before a page goes to ANY engine (Edge, Azure, Sarvam, Ollama, hub)
  a sentence that begins with that name gets the gender spelled out: "Manasa respects her parents." becomes "She respects her parents." (the first mention on a page keeps the name: "Manasa, she respects ..."), "Manasa's favorite food" becomes "Her favorite food".
  A sentence that already says it is left alone; names that are not learnt, and conflicting evidence, are never touched; the **Original** box still shows the unchanged text. English source text only. Switch off: `window.PDFVOICE_GENDER_ANCHOR = false`.
  Translations saved by an earlier version for such a document (browser store and hard-drive page cache) are not reused - they carry the wrong gender - the pages are translated once more.
- **Screen:** removed (commented out, not deleted) the drop-down **"This PDF is written in"** (`coastal-langs.js`; `window.PDFVOICE_DOC_PICKER = true` brings it back; the bar is hidden when it has nothing to show), the text **"Closest installed ... Sarvam Bulbul v3)"**
  (now only the tooltip of the voice line) and the line **"Best throughput · non-blocking · School friendly | ... South Indian accent."** (`index.html`). The player buttons move up; the scroll bar is not needed. The Java services have no such drop-down: nothing to comment out there.
- **"Top of the screen" link** (`js/top-link.js`): appears at the lower right while the "Reading now" boxes or the "Translate JSON & speak" buttons are on screen and jumps to the top at once.
- **"Translate JSON & speak" not working.** In the test page the button works for the normal case; what was found and fixed: (1) ONE page that could not be translated stopped the whole JSON with a warning - that page is now kept in its original language
  (`translated:false` + reason) and the others go on; only when no page at all can be translated is it an error; (2) the progress sat beside the button, often below the visible screen, so the button looked dead for minutes - it now shows on the button itself
  ("Translating JSON 7 / 40...") and in the player's status line; (3) the translated JSON preview was closed - it opens when the translation is ready. If it still misbehaves on your PC, send the red/yellow panel text.
- **"Translate all pages in background" with Edge / Ollama as the Mode:** the "Choose a cloud mode first ... Background translation uses a cloud engine" panel pops out briefly, the Mode is set to **"Translate - Sarvam"** (Indian language and the Sarvam key is set) or **"Translate - Azure Translator"** (its key is set),
  and the background translation starts by itself. An engine whose key is NOT set is never chosen; with neither key the Mode is left as it is and the panel names the file and the keys to set.
- Version 4.4.4.4 in the gold badge and in the script / style addresses (`?v=4.4.4.4`).
- Tests: 290 browser tests (27 new: `js-tests/voice-gender.test.js`, `js-tests/v4444.test.js`; the shared page harness is `js-tests/harness-4444.js`), old-Edge syntax check clean (ES2015).
  NOT run here: the Maven build (Maven Central is not reachable from where this was prepared; no Java source was changed - only `application.yml`), real Edge with Kannada Windows, real speakers, the real Edge translator (the gender anchoring is tested for what is SENT to the translator;
  how each engine words the answer cannot be tested outside your PC). The native-script voice names are the spellings Edge uses on Kannada / Tamil / Hindi ... Windows; if a voice is still not recognised on some PC, "Check voices" lists it and the elimination rule still picks the right gender for two-voice languages.

# V4.4.4.3 - update (same version name): fast random page jumps, hard-drive page cache, voice check as a link, npm installed by the build

- **A page chosen at random no longer "hangs" on "Translating to <language>..."** Cause (reproduced by a test that fails on the old code): Edge's translator answers one call at a time.
  The page you jumped to had to wait behind the background page AND behind every page clicked a moment earlier (click 10, 20, 30, 40 = page 40 waited for three whole pages).
  Now: 1) the page being read **pauses** that work (it is aborted through its abort signal and put back at the head of the queue - `js/flow.js`, "pre-emption");
  2) a paused page **continues where it stopped** (pieces already translated are remembered - `js/edge-translate.js`);
  3) the background pull works **forward from the page being read** (41, 42, 43 ... after a jump to 40) and only then the pages before it, so the next pages are in before you reach them;
  4) on a long page **the translated part is shown at once** ("part 1 of 4 is ready:") while the rest is still coming;
  5) cloud / Auto modes pull several pages at the same time (as many as the engine allows).
- **Page cache on the hard drive, emptied when the application stops:** every translated page is also kept by the application in `language-models/page-cache`
  (`PageCacheStore`, `PageCacheController`: `GET /api/v1/page-cache/{bucket}` = all pages of this PDF + language in ONE call, `PUT .../{bucket}/{page}`, `GET` / `DELETE /api/v1/page-cache`).
  It serves every browser window and every PC that uses this application. It is emptied at stop (normal shutdown), by `Stop_Application.bat` (which ends Java by force) and again at start.
  Limits: 512 MB (`app.page-cache-max-mb`); when full, pages are simply translated again. The browser's own store (IndexedDB) and the saved `.txt` / `.json` are unchanged.
- **The voice check ("screen reading" window) no longer pops out by itself and waits.** It is a **link at the top right** ("Check voices", beside Entertainment Games). When a voice needs attention the link
  glows and says "needs a look"; the check opens only when the link is clicked.
- **npm is installed by the build and used:** `Build_all.bat` / `AutoBuild.bat` run `mvn -Pnpm generate-resources`: Node.js 20 LTS + npm are downloaded once into the project folder `.node`
  (nothing installed on the PC, no admin rights), then `npm install`, `npm run check:oldedge` (new: every shipped script must stay readable by an old Edge - ES2015, tool `es-check`),
  `npm run test:js` (the browser tests) and `npm run build:web` (new: the React "Non text contents view" is built with Vite into `static/workbench`). `set SKIP_NPM=1` skips it (the ready-built workbench is shipped).
  `Application_run*.bat` do not run npm, so the start is as fast as before.
- **CRAN: not used, on purpose.** CRAN is the package archive of the R statistics language. This application is Java + browser JavaScript; nothing in it can load an R package, and adding an R runtime
  would only slow it. The same idea is already used with the archives of this project's own languages: **Maven Central** (Spring Boot, PDFBox, Spring AI, RabbitMQ client) and the **npm registry** (React, Vite, jsdom, es-check).
- Tests: 263 browser tests (13 new), workbench 10, old-Edge check clean, `PageCacheStore` checked with a plain JDK. NOT run here: the Maven build (Maven Central and nodejs.org are not reachable from
  where this was prepared - so the new `npm` Maven profile and `PageCacheController` compile for the first time on your PC), real Edge, real speakers.

# V4.4.4.3

- **One tab only**: Edge was bringing back the tabs of the last (force-closed) run, so 2-3 tabs of the same address appeared. The launcher now clears Edge's saved session before starting (language models and sign-ins are not touched), and a new `js/single-tab.js` makes a second tab of the application close itself (or say "already open in another tab"). Refresh is not a second tab. `?multi=1` allows more tabs.
- **Build_all.bat**: ". was unexpected at this time." came from a `)` inside an echo line (the optional Coastal service warning) that closed the block early - escaped. The same slip in the new "re-using the models" line of the start files is fixed too.
- **Ctrl+F5 / refresh keeps your work**: the analysed PDF and the PDF file itself (IndexedDB), the language, accent, mode, voice engine, voice, speed, style and the page (localStorage) come back after a refresh - no new upload, no new choices. (HTTP caching cannot do this: it only stores the program files, not your document.) `?fresh=1` starts clean. New: `js/session-keep.js`.
- **"Read by picture (OCR)"**: the message now says exactly which button to press ("Click the GLOWING button ...") and that button glows until pressed. It only glows when pages really have text in a picture (old Nudi/Baraha fonts); the "1 junk line removed" note needs no action. The button used to fail after a refresh because the PDF file was gone ("The PDF is no longer here"); the file is now kept, so it works after a refresh too. Reading by picture needs the Language service (port 8096, started by Application_run.bat).
- **All pages read**: the app goes back to the first page with text, a green flashing message says what to do next (Play again / another language / another PDF) until you click anywhere, and a soft female voice (an Indian-English Natural voice such as Neerja if Edge has it) says it twice.

# V4.4.4.2

- **Persian / Arabic (and any language whose Edge model is not on the PC yet) no longer hold the page**: a model is never downloaded inside the translation queue any more. The language chips fetch it in the background; meanwhile the hub answers at once if it has an engine, otherwise the page says "Persian is being downloaded to this PC in the background (NN%)" and translates itself the moment the model arrives. Flipping pages to and fro is instant. A hub that does not answer is given up after 120 s (before: 300 s).
- **The whole PDF is pulled in by itself**: once the first page of the chosen language is translated, every other page follows in the background (one at a time, the page being read keeps priority), pages that had to wait are tried again, nothing stops until all pages are in. Pages are kept in the browser (instant when you come back) and, when all are in, saved on this PC as `<uploaded file name>_<language>.txt` and `.json` in `language-models/saved-translations` (`POST /api/v1/translations/save`).
- **Start-up**: the profile of an earlier version is MOVED (instant, same drive) instead of copied (several GB made Edge start very slowly); on another drive it is used where it is.
- **Refresh while running**: the page now releases its running requests when it is refreshed or closed (the browser allows only 6 connections per host; hung ones made the new page load half-way), and the Coastal proxy is fully asynchronous (HttpClient.sendAsync + CompletableFuture), so slow translations never hold the threads that serve the page.
- Edge's own model downloads come from Microsoft: they are kept permanently in the shared profile, but their speed is the line's.

# V4.4.4.1

- **Female Kannada voice (Sapna) no longer lost to the male voice**: online Natural voices get 15 s (was 6 s) for their first connection; when a voice cannot start and another takes over, the voice line now says so; voices that Edge adds later are picked up (voiceschanged). If Sapna is not listed by this Edge at all, "Check voices" shows it and the Sarvam Bulbul v3 voice engine is the female alternative.
- **Language-pack stall**: the 60-second watchdog now asks Edge (availability) before giving up - a model that is "downloading" or already "available" is no longer aborted; only truly stuck ones turn to "try again" (patience: 10 periods).
- **Arabic and Persian** added to the language-pack chips (Edge on-device models). Tulu, Konkani and Sanskrit have no Edge models: they need the language hub with an Azure / Sarvam / Google key (Konkani: Azure free tier; Sanskrit: Sarvam; Tulu: Google only).
- **Auto mode**: when a hub engine is configured and the Edge model is not on the PC yet, the hub translates at once instead of waiting for the download (Edge keeps downloading in the background).
- Note: Edge's own model downloads come from Microsoft and cannot be sped up by RabbitMQ / CompletableFuture; those speed up the hub's multi-page translation.
- Chrome: still never launched; Edge only.
- **Language models downloaded once per PC**: Edge's profile (where it keeps the models) was inside each version's own folder, so every new version folder started empty and downloaded all models again. It now lives in ONE permanent folder shared by all versions: `%LOCALAPPDATA%\\PdfVoiceAndGames\\edge-profile` (set `PDFVOICE_PROFILE_DIR` for another drive). The first start also copies the models from an earlier version folder next to this one, so nothing is downloaded twice.

# V4.4.4 (fix round 2) - Windows 10 failure, Spain / France voices, voice doctor

- **Why Windows 10 behaved differently (root cause):** the PC was running the OLD Microsoft Edge (Edge Legacy, EdgeHTML). `edge-translate.js` contained a regular-expression look-behind
  (`(?<=...)`), which that engine cannot even parse - the whole script died, `EdgeTranslate` did not exist, start-up stopped half-way (empty "South Indian accent" list, "Translation engine: checking...",
  Analyze stuck on "Reading...", no translation preview) and the voice then read only symbols. The launcher also used the `microsoft-edge:` protocol, which on Windows 10 opens Edge Legacy (and extra tabs).
  The app itself never depended on Windows / Linux / macOS - only on the BROWSER ENGINE and the voices that browser offers. Node's test engine accepts look-behind, which is why the 238 tests could not see it.
- **Fixed:** look-behind removed; `Promise.finally` replaced by a compatible helper; every script re-checked to parse as ES2015 (`es-check`); `js/compat.js` shows a clear red banner on an engine that cannot run the page and installs a harmless translator stand-in if the script ever fails to load.
- **Launcher:** never uses the `microsoft-edge:` protocol; Microsoft Edge ONLY (never Chrome, no default-browser fallback); if the new Edge is missing the batch file opens the Edge download page; opens ONE window.
- **Spanish = Spain, French = France:** `es-ES` (Elvira, Alvaro, Ximena) and `fr-FR` (Denise, Henri, Eloise), female and male. Only these two languages changed; Indian languages and English stay Indian-accent only.
  The voice follows the language of the text really being spoken, and a voice that does not know that language is never used (no more symbol-only reading).
- **Symbols are not read:** pieces made only of `- . + * & ^ %` ... are skipped; decoration runs inside text are dropped.
- **Screen unchanged:** nothing in the existing layout moved. The "Check voices" button sits at the top right, beside the Entertainment Games drop-down. The check judges every language (an audition of one language no longer hides the others' problems) and tells a Google Chrome user that Edge has the Indian-language voices. Scripts / styles carry `?v=4.4.4r2` and static files are sent with `Cache-Control: no-cache`, so an old Edge can never keep a stale copy (that made fixes look "not working").
- **Reproduced and fixed:** with no `Promise.finally` (Edge Legacy) the ORIGINAL code leaves Analyze on "Reading..." - new test in `ui.test.js` fails on the old code, passes now.
- **"Check voices" (js/voice-doctor.js):** auditions every language in the current browser (started / finished / silent / error), shows what is missing and the shortest fix with one-click links (Windows Speech, Sound and Windows Update settings, new Edge / Chrome download). It opens by itself the first time a voice fails. Honest limit: no web page or Java program may silently install a Windows voice pack, a sound driver or a browser update - Windows / the browser ask the person; the links open the exact screen. If no Indian-accent voice exists for a language, a same-language voice of another country is used and flagged, instead of silence.
- Tests: 246 browser tests (8 new), Java voice catalogue checked with plain javac (Maven could not resolve Spring offline here - run `AutoBuild.bat`). NOT run here: real Windows 10, real old/new Edge, real speakers.

# V4.4.4 - stuck downloads, Word / RTF / TXT files, any language to any language, Spring AI, version badge

- **Frozen "Get all N ready" / "Urdu is packing its bag":** a model download with NO progress for 60 s is given up (chip: try again, line says why, "Get all ready" restarts the failed ones); a hanging availability check no longer blocks the page; the translator step gives up on a stalled download (`EDGE_MODEL_STALLED`) with advice to use another Mode. The "Dictionary service ... not running" tooltip is now calm (no URL, no alert colour). `Application_run*.bat` now also start the Language service (8096).
- **Files:** PDF, Word (.docx), RTF, TXT. Detected from the bytes (not the name), read without a library (`doc/` package: zip + StAX, RTF parser with unicode escapes and code pages, TXT with BOM / UTF-8 / Windows-1252), divided into reading pages (the file's own page breaks, else ~1,800 characters), then the SAME analysis as a PDF - so the background RabbitMQ job, translation and voice need no change. Old `.doc` is refused with "save as .docx". Spanish and French text is now recognised (`LatinLanguageDetector`; `detect()` itself unchanged).
- **Any language to any language:** new Mode **"Translate - Auto"**: Edge on this PC first (directly or through English), then the language hub. Hub (`coastal-language-service`): every pair of 15 languages; Sarvam -> Azure -> Google -> **through English** (two engines) -> local AI last; `GET /matrix` shows coverage; `POST /translate-batch` translates many pages in parallel (CompletableFuture + virtual threads + a semaphore); "Translate all pages in background" uses it.
- **Spring AI:** the main app is on Spring Boot 3.3.5, which Spring AI does not support (1.1.x needs Boot 3.5.x, 2.x needs Boot 4). So Spring AI **1.1.7** (`spring-ai-starter-model-ollama`, `ChatClient`) is used in the hub service, now on Spring Boot 3.5.6, as the local-AI engine; `coastal.ollama.use-spring-ai=false` switches to plain HTTP. Status page and home screen show it.
- **Home screen:** "Version 4.4.4" and "Spring AI 1.1.7" in gold 3D text.
- Tests: 238 browser tests; Java run here with a plain JDK: hub 36, document formats 13, Analyze 37. NOT run here: Maven build, the Spring layer (stub-compiled only), Spring AI itself, real Edge, real engines. `Build_all.bat` no longer stops if the optional hub fails to build.

# V4.4.3 - Tulu, Sanskrit, Konkani, Arabic, Persian (new microservice) + Analyze for Marathi / Arabic / Persian / Tulu / Konkani PDFs

Client need: children of South Canara (Tulu, Sanskrit, Arabic, Konkani) and Arabic / Persian readers. **The nine existing languages, their groups, voices and engines are unchanged.** Rule kept: **strictly Indian-accent voices.**
Full analysis (translation engines, Google, Edge, Azure, Sarvam, web archives, voices, scripts, honest limits): `docs/Coastal-Languages-Analysis.md`.

- **New microservice `coastal-language-service/` (port 8097, Spring Boot 3.3, Java 21, virtual threads):** `GET languages|status`, `POST translate|script|detect` under `/api/v1/coastal`.
  Translation engines with automatic hand-over: **Sarvam** (Sanskrit sa-IN, Konkani kok-IN), **Azure Translator** (Arabic, Persian, Konkani gom), **Google Cloud Translation** (all four; Tulu only if the API lists `tcy` - asked live),
  **your own Tulu service** (`coastal.custom.url`: POST {text,source,target} -> {translation}) and **Ollama** (experimental, marked so). No Tulu engine answers -> Kannada, the script and voice of Tulu, and the child is told.
  Long pages are cut at sentence ends and put back together. Letter-for-letter **Devanagari <-> Kannada** script conversion, **Arabic / Persian / Urdu** detection from letters. Keys: the same `config/cloud-secret.properties` (new template lines).
  `core/` and `engine/` use no framework (run and tested with a plain JDK); `web/` is the thin Spring layer. Kong route `/coastal`, compose service `coastal-service`, `Dockerfile`.
- **Through the main application:** `CoastalProxyController` (`/api/v1/coastal/...`) so the page talks to one address; when the service is not running the answer says how to start it and everything else keeps working.
- **Reader (`js/coastal-langs.js`, hooks in `app.js`):** new group "Coastal Karnataka, Sanskrit, Arabic, Persian (new)" in the language list; **"This PDF is written in"** (Tulu / Konkani / Sanskrit cannot be told apart by the writing system: the page SUGGESTS, the user confirms; Arabic / Persian / Urdu are told apart automatically);
  **"Script for reading"** for Sanskrit and Konkani (Kannada script by default for South Canara, or Devanagari - the "Reading now" box AND the voice follow it); Arabic / Persian shown right to left.
  Voices: Tulu -> Kannada (India); Sanskrit / Konkani -> Kannada (Kannada script) or Hindi / Marathi (Devanagari); Arabic / Persian -> **Urdu (India)**. Never a Gulf, Iranian or other foreign accent (also for the Sarvam cloud voice).
  Translation with a coastal language on either side (also Sanskrit PDF -> English) goes to the service; for English -> Arabic / Persian Edge's own on-device translator is tried first. "Translate all pages in background" and "Test translation" work for the new languages.
- **Analyze (server) for Marathi, Konkani, Tulu, Sanskrit, Arabic, Persian PDFs:**
  Arabic-script PDFs are no longer all "Urdu": `ScriptDetector.detectSource` tells Arabic / Persian / Urdu from the letters (Urdu stays Urdu when the letters do not say; `detect()` itself is unchanged);
  `ScriptNormalizer` turns Arabic presentation forms into plain letters, drops the tatweel stroke and composes Indic text (NFC); legacy-font pages get the right picture-reading language (`ara`, `fas`, `urd`, `kan`, `hin+mar`);
  page numbers in Devanagari / Kannada / Arabic-Indic / Persian digits are dropped like 1, 2, 3; the end of a Sanskrit verse (double danda) and the Urdu full stop end a paragraph; picture-reading list in the page: Marathi, Sanskrit, Konkani / Tulu, Arabic, Persian;
  language service: Tesseract `ara`, `fas`, `san` installed in the Docker image and mapped (`ar`, `fa`, `sa`, `tcy`, `kok`).
- **`samples/`:** seven small PDFs (Marathi, Sanskrit, Konkani Devanagari + Kannada script, Tulu in Kannada script, Arabic, Persian) with a guide. The Konkani and Tulu texts are test phrases - a native-speaking teacher must check them.
- **Scripts:** `ApplicationRun.bat` / `Application_run*.bat` start the new service in its own window; `Build_all.bat` / `AutoBuild.bat` build it; `Stop_Application.*` stop it (port 8097); `ApplicationRun.sh`; Kong and compose updated.
- Tests: **223 browser tests** (7 new unit tests in `coastal.test.js`, 11 new page tests incl. Marathi, Arabic, Persian, Sanskrit, Konkani, Tulu PDFs, service offline); **Java run here with a plain JDK:** 29 (service core + engines with a fake network), 11 new + 25 existing Analyze tests (detector, normalizer, readable text, text quality), 2 proxy tests.
  Not run here (no Maven / Edge / keys): the Spring layer was compile-checked against stubs only; PDFBox extraction of the samples was checked with poppler's pdftotext only; no cloud engine was called. Please run `AutoBuild.bat` and try `samples/` once.

# V4.4.2 - every language ready ahead of time, lighter reader screen

Translation, voice and all microservices are used AS IS: `edge-translate.js`, `speech.js`, `cloud-voice.js`, `voice-router.js`, `flow.js`, the `translate` / `cloud`
packages, `language-service/` and `games-service/` are byte-for-byte unchanged. New code only sits beside them.

- **All language models ahead of time (no more "Downloading the Spanish model for Edge..."):** new `js/lang-packs.js`. One chip per language (Kannada, Tamil, Telugu,
  Malayalam, Urdu, Hindi, Marathi, Spanish, French) in its own script. The first click or key press on the page starts the download of ALL missing Edge translator
  models together, the chosen language first; each chip fills with live progress and turns green; a model Edge refuses to start (it insists on a user gesture)
  simply continues on the next click; "Pause" / "Get all ready" button; a failed model never holds the others back. The waiting line is now lively
  ("Hola! Spanish is on its way... 40% - Spanish is spoken in more than 20 countries"). A chip is also a quick language switch.
  Honest limit: Edge downloads its models itself from Microsoft - no server (RabbitMQ, Kong) can carry or speed up that download; what is new is that they all
  start together, early, in the background, instead of one by one at the moment a child needs the language.
- **Server side through RabbitMQ + Kong + virtual threads:** new package `langpack` - `POST /api/v1/language-packs/warmup` starts ONE background job
  (`LANGUAGE_PACKS`, on RabbitMQ when it is on, else the in-app queue). `LanguagePackJobWorker` warms the dictionary of all ten languages in the Language Service in
  parallel (`CompletableFuture` on virtual threads, `langpack.parallel: 4`), through the existing gateway - so over the RabbitMQ worker queues with
  `LANG_TRANSPORT=rabbit`, or through Kong. Progress per language via the normal `GET /api/v1/jobs/{id}?since=N`; the chips get a small dot (green = dictionary
  ready, tooltip also says whether picture-reading data is installed). An offline Language Service is reported once, quietly - the reader keeps working.
  `kong/kong.yml`: own route `/api/v1/language-packs` with a rate limit (30 / minute) and correlation id.
- **Reader screen:** "Hear sample", "Voice check" and the "Speed" list are removed (the voice reads at the former default, "Easy" = 0.92; Style "Nila" keeps its slower pace).
  "Style" now sits on the same single row as the other lists, so Prev / Play / Stop / Next and the page numbers moved up - on a 1366 x 768 screen the player and both
  text boxes are visible without scrolling.
- **Top bar:** "Entertainment Games" is shown once (the heading is gone, the words stay on the drop-down). The link "Language Workbench" is now "Non text contents view".
- **Round 2 (this build):**
  - **Stuck "Downloading the Kannada model for Edge... 100%" line:** at 100% the line now says what really happens - the model is downloaded and is being *loaded into memory* (one time only) - and it is cleared as soon as the translation runs. It never stays on screen. The page also asks Edge to keep its stored data (`navigator.storage.persist()`), so the models are not cleaned up.
  - **Language models kept in the main folder:** Edge's own profile now lives in `language-models/PdfVoiceAndGames/edge-profile` INSIDE the project folder (`Application_run.bat`, `Application_run_with_RabbitMQ.bat`, and `app.browser-profile-dir` for the Java launcher; git-ignored). The models Edge downloads (all 9 languages, together, by the chips) are therefore stored with the project and are downloaded ONCE - not again at the next start. Honest limit: Edge's translator models come from Microsoft and only Edge can install them, so a zip cannot carry them; the first run fills the folder, every later run (and any copy of the folder) re-uses it. Copy `language-models/` into a newer version's folder to keep the models.
  - **"Hear sample", "Voice check", "Speed":** physically commented out in `index.html` (an HTML comment, easy to switch back on); no script uses them.
  - **Sarvam Bulbul v3 (cloud):** two real faults fixed - (1) `/text-to-speech` was sent `target_language_code`, but Sarvam's current API asks for `language_code`; (2) three of the six default speakers (abhilash, karun, hitesh) are bulbul:**v2** voices and are refused by v3 with HTTP 422 - the list now holds v3 speakers only and an old name falls back to the default. It also needs a key: new private file `config/cloud-secret.properties` (`sarvam.api-key=...`, template `cloud-secret.properties.example`) - no environment variable needed. Choosing "Sarvam Bulbul v3 (cloud)" now checks the server at once and, without a key, says so on the page (the Edge voice reads meanwhile, no useless requests).
  - Tests: 205 browser tests (2 new, 1 extended); `CloudPipelineTest` extended (not run here - no Maven in this environment).
- Tests (first V4.4.2 round): 204 browser tests (8 new in `lang-packs.test.js`, 3 new + 2 retired in `ui.test.js`); Java `LanguagePackJobWorkerTest` (4: parallel and bounded, one failing
  language, offline service, bad input) compiled and run.

# V4.4.1 - Analyze always works, games always reachable

- **Analyze:** always clickable ("Reading..." while working; clicking again starts over and the older reading is ignored). A background queue that never picks
  the job up (RabbitMQ running without a worker) or answers 5xx no longer hangs the page: after 15 s it reads the PDF directly. The main buttons are wired first
  at start-up, so a problem in an optional feature can never leave them dead. The fixed top bar pushes the page down by its REAL height (narrow / zoomed windows).
  Choosing a file marks Analyze as ready.
- **Entertainment Games:** open nearly full-window with a title bar (Full screen + Close always visible); the drop-down gives up the keyboard so the arrow keys
  reach the game; iframe allows full screen / gamepad / pointer lock.
- **School pop-outs** (games, tests, PDFs, live class): always sized and centred INSIDE the visible screen (taskbar excluded, any monitor / zoom).
- Edge opens maximized (`--start-maximized`, autoplay allowed for the cloud voice).
- Tests: 195 browser tests (6 new).

# V4.4 - compile fix, any Maven version, instant cloud -> Edge voice switch, text follows the voice

- **Fix:** `PdfReaderModel.java:111` unclosed string literal (closing `");` restored). All 176 Java files syntax-checked.
- **Maven:** uses the Maven in `MAVEN_HOME` / `M2_HOME` / PATH (3.6.3+, Maven 4 too) after a real test start; falls back to the bundled Maven Wrapper (Maven 3.9.9)
  when it is missing, too old or broken (`Guice/MissingImplementation ... ArtifactHandlerManager`). Enforcer rule in `pom.xml`. `scripts/select-maven.cmd`.
- **One click:** `AutoBuild.bat`, `ApplicationRun.bat` (Docker Desktop + RabbitMQ when available, all services, Edge), `StopApplication.bat` (RabbitMQ too).
- **Voice switch:** server `VoiceCircuitBreaker` (lock-free, epochs, one probe, RabbitMQ fanout to all instances, `CLOUD_VOICE_PAUSED`, `CLOUD_TIMEOUT`, `voiceBreaker` in status)
  and page `voice-router.js`; the Edge voice continues from the same sentence, also in the middle of a page; time limits and request abort in `cloud-voice.js`.
- **Reading along:** auto-scroll of the highlighted sentence, pauses while the child scrolls ("Back to reading"), click a sentence to read from there, Resume from the same sentence.
- Tests: 189 browser tests (19 new), `VoiceCircuitBreakerTest` (7).

# V4.3 - final: junk-text fix + OCR, dictionary microservices (Kong + RabbitMQ + Spring AI + React), Edge-balanced flow, sparkles

- **Junk text hidden:** `TextQuality` recognises legacy-font pages (wrong Indic letters mixed with Latin-1 symbols, boxes, private-use glyphs): they are never shown or read, a calm card explains, the JSON preview leaves them out. Lines with a few bad characters are dropped from otherwise good pages. 8 tests on real junk and 8 languages of clean text.
- **Read by picture (OCR):** one page or all junk pages in a background job (RabbitMQ when on), live progress, result checked against the dictionary. Real Tesseract in the tests (98.6-100% on rendered text for 7 languages).
- **Language Service (new microservice, `language-service/`):** pure-Java Hunspell engine (verified against the real Hunspell library), bundled dictionaries for kn ta te ml ur hi mr en es fr (Kannada merged with the Aspell list: 61,000 words), spell check, stems, suggestions, Tesseract OCR, AI proofreading with **Spring AI** (dictionary-grounded prompts, `ProofreadGuard` refuses translated / padded / number-changing answers), **RabbitMQ** worker queues with dead-letter queue for replicas, REST API, Dockerfile with Tesseract.
- **Kong + RabbitMQ + compose:** `kong/kong.yml` (routes, health-checked upstream, rate limit, size limits, correlation ids, Prometheus), `rabbitmq/definitions.json`, `docker-compose.microservices.yml` (scalable language workers, optional Ollama), `LANG_TRANSPORT=rabbit` sends OCR / spell / proofread requests over the queues.
- **React Language Workbench** (`workbench/`, Vite + React, 10 tests): check text, proofread, read a picture, service status, per-language online grammar helpers (Sariya, CorrectNow, LanguageTool, Rephrasely, GoMalayalam, NativeWriter, Scribens, Kuraly).
- **Edge-balanced flow** (`flow.js`): priority lanes, adaptive parallelism, abort of the old language's work, polite background (input / hidden tab / long tasks), LRU Translator sessions, saved translations in IndexedDB, rapid-change coalescing.
- **Student screen:** sparklers and firecracker bursts on every button (bigger on login), shake on a wrong password, staggered tiles, Sparkles on/off switch, honours "reduce motion".
- Tests: 68 reader tests, 12 student, 10 sparkle, 9 flow, 6 cache, 15 Edge translator, React 10; Java (run for real): language service 15, voices 18, seed 4, cloud 13, text quality 8, gateway + OCR job 6. SQL on MySQL 8.

# V4.1 - "PDF/JSON to Voice Translator - Online" (Best throughput, non-blocking, School friendly)

- **Cloud engines, non-blocking:** new package `cloud` - Azure Translator (batched), Sarvam-Translate and Sarvam Bulbul v3 voices through a `CompletableFuture` / virtual-thread pipeline with a parallelism gate, retries with back-off and per-page failure isolation. REST `/api/v1/cloud/{status,translate,translate-batch,tts,jobs}`. Keys stay on the server; everything is off until a key is set.
- **RabbitMQ where it pays off:** new job type `TRANSLATE_DOC` ("Translate all pages in background") on the existing queue (RabbitMQ or in-app fallback), incremental progress (`GET /api/v1/jobs/{id}?since=N`), pages are used by the reader as they arrive.
- **Reader:** new Modes (Azure, Sarvam), Voice engine list (Edge / Sarvam Bulbul v3 with automatic Edge fallback), parallel translation slots and a prefetch window for cloud engines (Edge/Ollama stay one-at-a-time), cloud voice pre-synthesises the next pieces while one plays.
- **South Indian accent only:** the voice picker never falls back to a foreign-accent voice (US/UK/Pakistani/Sri Lankan...); the server catalogue lists Indian voices only; Spanish/French are read by the Indian English voices.
- **Separate logins:** Admin user `kiran` and children `std1..std3` are created in the Aiven MySQL database on first use (`SchoolSeed`, `config/school-seed.properties`, BCrypt); SQL to validate directly in Aiven: `config/school-seed-users.sql` (tested on MySQL 8). Existing logins are never changed unless `school.seed.reset-passwords=true`.
- **Student screen:** `/student/` - child-friendly login and home (big tiles, language buttons in native scripts, kind messages, stars for marks); "Listen" opens the reader with the chosen book and language in a simple *kid mode*.
- **Messages are floating pop-overs** (never in the page flow), draggable, with *Pop out* to a real window; compact tool blocks, text boxes right under the player, collapsed JSON preview, reserved `#appSlots` for future tools.
- **Stop_Application.bat** now closes the two console windows (found by what they run, not by their changing titles) together with Maven and Java.
- **Deploy:** `Dockerfile`, `games-service/Dockerfile`, `render.yaml`, `Git commands.txt`, `Render - deploy from GitHub.txt`; secrets kept out of Git (`.gitignore`, `*.example` templates).
- **Earlier in this round (V4):** Ollama error handling (HTTP/1.1, timeout vs not-running), no more English fallback after dragging the progress bar (queue, debounce, session repair).
- Tests: 126 browser tests; Java tests for the cloud package (13), voices/languages (18), seed parser (4) were compiled and run; SQL run on MySQL 8.

# V3 fix round (Ollama modes + language stays put on big PDFs)

- **Ollama modes** (Translate - Ollama, Orate, Teach) reported "Ollama is not running" even when it was. Causes fixed: (1) the JDK HTTP client opened with an HTTP/2 upgrade that Ollama does not answer - now HTTP/1.1; (2) *every* failure, including a slow answer, was reported as "not running" - now a refused connection says "not running", a timeout says "running but did not finish" (new `TRANSLATION_TIMEOUT` card), a cut connection shows the real reason; (3) default address is `127.0.0.1` (Windows `localhost` can try IPv6 first; override with `OLLAMA_BASE_URL`, model with `OLLAMA_MODEL`); (4) the first call loads a ~5 GB model, so the per-piece read timeout is 5 min, a whole page may take 10 min, and the model is kept loaded (`keep_alive` 30 m); (5) the status chip says "running - model missing" with the `ollama pull` command when only the model is absent.
- **Big PDF, progress bar pulled far ahead (e.g. page 40 of 50): language fell back to English and stayed there until reload.** Cause: every tick of the slider started a translation, dozens ran at once, Edge's Translator dropped its session, and the dead session stayed cached. Fixed: the bar only moves the page number while dragging and the page loads when it settles; translations run one at a time through a queue (pages no longer wanted are skipped); the Edge session is shared, calls are serialised per language pair, a broken session is thrown away and rebuilt once; short hiccups are retried automatically (up to 3 times) before anything falls back; which language is read/spoken is worked out from the page being read every time, so one failed page can never leave the next pages on English; the voice you chose is remembered per language.
- Tests: 8 new browser tests (50-page drag flood, all nine languages after a far jump, broken session, hiccup retry, one failing page) and 3 new Java tests for the Ollama error classes.

# V3 (v5.1.0)

- **Translation = Microsoft Edge's built-in Translator API** (free, on-device, no quota): new `edge-translate.js`; pivot through English, model download with progress, visual guides `EDGE_TRANSLATOR_MISSING` / `EDGE_PAIR_UNAVAILABLE` / `EDGE_MODEL_DOWNLOAD`; *Test translation* downloads the model and lists the nine languages. Preview feature: Edge Dev/Canary 143+ with `edge://flags/#edge-translation-api`. **All Google / MyMemory / Bing web-translator code removed** (they returned HTTP 429). Mode list: Translate - Edge | Translate - Ollama | Orate | Teach (the last three use the local Ollama).
- **Only readable text is read** (`ReadableText`): dotted answer lines, watermark, running headers/footers, page numbers, scan prompts removed; inline blanks read as "blank"; broken sentences joined; pages with nothing left are skipped (real 104-page workbook: 196,132 -> 85,033 characters).
- **Dismiss now works** (the card's `display:flex` overrode the `hidden` attribute).
- **RabbitMQ background jobs**: `/api/v1/jobs/*`, durable queue + dead-letter queue, automatic fallback to an in-app queue, page shows Queued -> Reading -> Done; `docker-compose.rabbitmq.yml`, `StartRabbitMQ.bat`, `StopRabbitMQ.bat`, `Application_run_with_RabbitMQ.bat`.
- **Build tools Maven + npm**: root `package.json` (+ lock), `Build_all.bat` runs npm install + browser tests then Maven; `mvn -Pnpm verify` runs npm inside Maven.
- Fix: School start-up bean cycle (`static` password-encoder bean), test compile fix.
- From the reference V3 upload: the Dismiss CSS fix and the idea of an asynchronous upload with a job id were taken (re-implemented and tested); not taken: the Bing web translator, RabbitMQ pipeline stages for translation / voice, WebSocket, OpenAI/Spring AI starters, dictionary web calls.

# V2 (v5.0.0) - School module, visual errors, compass, JSON translation

- **School module** (Admin / Student): slide-out 🎓 panel that pushes the reader left, pop-out Admin Console (students, PDFs, tests, live class, results), student tests, live class, HD education games; Aiven MySQL; `Test<DD-MM-YYYY>.properties` + `.json`.
- **Visual exceptions:** coloured animated cards in the page and full-screen HD error pages (reason, numbered fix, out-of-the-box idea, what you were doing + your selection); JSON errors carry the guide; `/api/error-guides`; the Whitelabel page is gone.
- **Compass:** north-crossing spin bug fixed, sensor API added, manual "where my screen faces" and Sun calibration for PCs, dial ticks.
- **Translation / JSON:** wrong-language answers rejected, three online routes with reasons, *Test translation*, *Translate JSON & speak* (see round 5 below).
- Docs: README, HELPME, DeveloperInstructions (+ PDF) rewritten; `docs/school-schema.sql`; `config/` for the DB password.

# Round 5 changes (Hindi / Marathi / Spanish / French fix + JSON translation)

- **Why those four could look "not translated"** (found by testing every language through the page with a realistic server simulation - the page itself is fine for all nine languages): the local Ollama model (llama3.1) sometimes answers Hindi/Marathi in English or transliteration, or repeats the Spanish/French input, and that answer was shown and spoken as the "translation". Now the answer is checked (right script for Indic/Urdu targets, not an unchanged copy for Spanish/French); a wrong answer is rejected and the free online translator is used instead (or, with the online translator switched off, a clear error - never a fake translation).
- **Online translator hardened**: three routes (Google POST, Google GET in small pieces, MyMemory); when all fail the message lists exactly why each failed (HTTP code / blocked / quota).
- **New "Test translation" button** (next to the engine chip): shows which engine answers for the chosen language, or exactly which route fails and why. Also `GET /api/v1/translate/selftest?target=hi`.
- **New "Translate JSON & speak" button** (JSON preview): translates the document JSON - every readable page, up to 40 per click - into the chosen language, shows the translated JSON (`translatedTo`, `translatedPages`), then reads it aloud with the language's Natural voice (the South Indian voices for Kannada, Tamil, Telugu, Malayalam, Urdu; Swara/Aarohi/Elvira/Denise for Hindi/Marathi/Spanish/French). "Original JSON" switches back.
- Engine chip now names the engine that really answered ("free online translator" or the Ollama model).

# Round 4 changes

- **Translation works without Ollama.** If Ollama is not running, pages are translated by a free online translator
  (keyless public endpoints; internet needed). Ollama is still used first when it is running (`translate.prefer: auto`).
  Orate / Teach modes and accent wording need Ollama; the online translator translates faithfully.
  Privacy: with the online translator the page text is sent to that service. Set `translate.web.enabled: false` to keep everything local.
- A failed translation is retried (after 15 s, on Play, or by clicking the engine chip) instead of sticking on "original (not translated)".
- **Hindi and Marathi added** (text translation + Edge Natural voices Swara/Madhur and Aarohi/Manohar), group "Other Indian Languages".
- **Edge auto-open fixed for Windows 10 Pro**: tries msedge.exe at its real install paths, `start msedge`, the `microsoft-edge:` protocol, then the default browser; Application_run.bat also opens Edge itself once port 8089 answers.
- **Compass**: only north-referenced sensor data is used, tilt and screen rotation are handled. A desktop PC has no magnetometer: the rose stays North-up and a live Sun marker (true Sun direction from clock + browser location) is shown.
- **Layout**: all page content is left-aligned; the right-hand side is an empty `.right-dock` for future use.
- **Stop_Application.bat** stops the app (8089) and games service (8095), and closes only the Edge window this app opened.

# What was wrong in each uploaded zip, and what happened to it

(Found by reading the files. "Not run" = I could not run Maven here; see DeveloperInstructions.md "Verification".)

## The five pdf-voice-* zips
| Zip | Problem found | Now |
|-----|---------------|-----|
| pdf-voice-SARVAM-8091-FIXED-PDFBOX | `pom.xml` is not valid XML (a `</plugin>` is missing, line 13) so Maven cannot even read it; no `main` class | one valid pom, one `PdfPlatformApplication` |
| pdf-voice-FINAL-v2_0-SARVAM-AZURE | pom has **no dependencies and no build plugin**; no `main` class; `application.yml` needs `${AZURE_SPEECH_KEY}` so start-up fails when it is not set | keys optional (`${AZURE_SPEECH_KEY:}`) |
| pdf-voice-SARVAM-8091-FINAL-CLEAN-NILA | voice descriptors only; no PDF library | PDF + voices in one app |
| pdf-voice-SARVAM-8091-FULL-FINAL-BUILD-PASS-NILA | same voice-only skeleton; Nila SSML built from raw, unescaped text | text is XML-escaped |
| pdf-voice-merged-HD-ACCENT-GOLD | no `main` class (cannot start); `application.yml` mis-indented so the upload limits were ignored; JTE templates without JTE dev/precompile setup (page cannot render); Tika + POI unused; read **only the first 20 pages** while reporting the real page count; spoke the literal text "[Scanned]"; 5-minute timeout class never used; every male request returned the Kannada voice; the play button never paused and never set a voice | fixed each one (static gold page, all pages, picture pages skipped, timeout enforced, voice per language) |

Kept: gold look, 3D gold heading, upload / page slider / JSON preview / gold highlight, `/api/v1/documents/analyze-sync`,
`/api/v1/voice/health|sarvam|nila-private|ssml`, the Nila private style, port-free defaults.

## BharathaVani-FINAL-NO-FEMALE-HUMAN-GENERIC-PERFECT
| Problem found | Now |
|---------------|-----|
| **Audio:** the chosen voice was never set on the utterance (only `lang`), text cut to 600/800 characters, voice list read once before Edge had loaded it, no error handling, and the "sample" spoke placeholder text ("Translation ... Human generic ...") | new `speech.js` engine: voice set, chunked, waits for voices, watchdog + fallback voice, clear messages; 19 simulated-Edge tests + 11 page tests |
| Voice names were invented ("... Live - Human"), so no real voice could ever match | real Edge Natural voice ids (30 voices, 10 languages) |
| A blanket find-and-replace had turned "Female"/"Male" into "Human" everywhere (README before/after lines are identical, voice gender = "Human") | screens are gender-neutral as you asked (voice names only, no gender words); the catalogue keeps a hidden gender field so voices can be selected by type |
| Empty PDF pages were **filled with made-up sentences** ("Marusinchana ENGLISH 2026-2027 ...") which were then translated and read aloud | nothing is ever invented; picture pages are marked and skipped |
| When Ollama was down, the "translation" was a label + the first 280 English characters | engine offline = the original text is read, with a clear notice |
| Prompts hard-coded "10th Standard Marusinchana"; whole document translated at once and then split by paragraph count (pages misaligned) | generic prompts; translation per page, next page pre-translated while reading |
| Unknown language code silently became Telugu; `nativeScript` held the English name; Gulf accents produced tags like `ur-QA` that match no voice (browser fell back to a default voice); accents API returned bare enums | strict lookup, native names, valid voice locales, DTOs |
| Edge opened twice (CommandLineRunner **and** ApplicationReadyEvent) | opens once |
| Spring AI 1.0.0-M6 milestone dependency (needs a milestone repository; API changes between milestones) | plain REST call to the same local Ollama |
Not carried over (they only returned fixed text): OCR placeholder, translation-library and language-game stubs, "AI thinking" lines, "ignored images" tab, "next actions" box.

## New
Games corner with four original games (no internet needed), shared speech engine, honest translation status, tests.

## Round 3 (this version)
1. **Compass + clock** top-left (`HH:MM:SS DD/Mon/Year`); **dark-sky-blue** background, no black (also in every game page).
2. **South Indian accents only.** Removed Gulf, Mumbai/Pune, Mexican, Argentine, Quebec, Belgian, Spain/France accents and the Pakistani Urdu, Hindi and Marathi voices. Added Mangaluru, Hubballi-Dharwad, Coimbatore, Tirunelveli, Warangal, Kozhikode.
3. **Languages:** Kannada, Tamil, Telugu, Urdu, Malayalam + English (Indian PDF text to English) + International Languages Spanish and French. A Hindi/Marathi PDF can still be read and translated to English; it simply has no voice.
4. **Entertainment Games** drop-down top-right, served by the separate `games-service` microservice (port 8095) - my four car/bike games plus the attached Hotstuff / Princess Charmaine project.
5. **From the attached project** (Hotstuff_PrincessCharmaine_Games_1): the Maven poms had no `spring-boot-maven-plugin` (`mvn spring-boot:run` and the jar could not start); the AI service reassigned a lambda parameter (does not compile); four identical copies of the page; the 3D background loaded from unpkg.com (needs internet); the run script opened Chrome (not Edge); the maze had no win condition and the memory game no match detection. All games were rewritten on the offline game kit as real, scoreable games (maze, memory, runner + quiz and star catcher added).
6. Fixed my own failing test (`VoiceAndGamesControllerTest`, JsonPath filter returns a list).

## V4.4.4.4.2 build note

`mvn -Pnpm` / Build_all.bat no longer run "npm install" for the React workbench when the ready-built copy (static/workbench) exists - that step could hang on slow or virus-scanned drives. FORCE_WORKBENCH=1 rebuilds it.

`Build_all.bat` now deletes corrupted/stale `maven-metadata-local.xml` files of this project from the local Maven repository before building (a killed build left one full of null bytes: "Could not parse metadata").

`Build_all.bat` now uses the Node.js / npm already installed on the PC (version 18 or newer) for the npm steps; the private Node 20 download/unpack into `.node` happens only when node/npm are missing or too old.

### V4.4.4.4.2 - Audience modes and client editions (admin release tool)
- New **Audience** box: Students, Elders, Youth. Each picks a matching narrator Style (Mother, Clear and Loud, Female Leader) and skips pages with unsuitable words ("Page N is skipped in <mode> mode").
- New narrator Styles: Mother, Storyteller, Female Leader, Clear and Loud (elders / hearing difficulty), Bedtime, Lullaby. No suggestive voices were built.
- **Editions** (admin): `config/editions/{school,elders,youth,general}.properties` choose which Audience modes and Styles a client's build offers. The server always filters pages in the school edition.
- `Make_Edition.bat school` (or `./make_edition.sh school`) after Build_all.bat creates `dist\PDF_Voice_school\` with 4 JARs, `config\`, `Application_run.bat`, `Stop_Application.bat`. Client needs Java 21 only and double-clicks Application_run.bat.
- Admin word list: `config/blocked-words.txt` (any language, one word per line), served to the page at `/config/blocked-words.txt`, no rebuild needed.
- Limits: a word filter is imperfect - add the school's own words per language. Java code compiled here only against shims (no Maven Central); `Make_Edition.bat`/`Application_run.bat` not run on Windows here.

### V4.4.4.4.2 - Self-installing client editions (Windows + Linux/Mac)
- The client edition prepares its own prerequisites before it starts: **Java 21** (portable Temurin JRE, checksum-verified, installed in the user's own folder - no administrator), optional **Node.js + Maven** (`config/prerequisites.properties`, `install.build-tools=true`; OFF by default because a built edition does not need them), and a best-effort **Microsoft Edge update check** once a week (never blocks the start).
- Windows: `Application_run.bat` -> `Prepare_Prerequisites.ps1` (PowerShell 2+ safe, TLS 1.2 forced, offline = clear message). Linux/macOS: `sh run.sh` -> `prepare_prerequisites.sh`, `stop.sh`; opens `microsoft-edge` when installed.
- Tested here: the Linux script (Java found / not found / offline, JSON pairing of checksum+link). NOT tested here: the PowerShell script and the .bat files (no Windows) and the real downloads (workspace network is restricted). Edge cannot be force-updated without administrator rights, so that step is a request to Edge's own updater only.
- Java 21 needs Windows 10 or later; older labs get a clear message instead of a crash.

### V4.4.4.4.2 - The Robot + the PC check (Windows 10/11 first)
- `robot.jar` (source in `robot/`) replaces the fragile start/stop batch logic: starts the 4 services in order, waits for each port, restarts a crashed service (gives up after `max.restarts` instead of looping), refuses a second copy, `robot.jar stop` stops everything, `robot.jar doctor` explains problems in plain words. Settings: `config/robot.properties`. Tested with stand-in services (`sh robot/test/run-robot-test.sh`).
- **PC check before every start** (`Prepare_Prerequisites.ps1` / `prepare_prerequisites.sh`): Windows 10/11, Java 21+, Node.js + npm and Maven (only when `install.build-tools=true`), Docker (reported only - never installed behind your back), Microsoft Edge (must be version `edge.min.version`, default 143; an older Edge is updated, then refused if still old), disk space, folder writable, ports 8089/8095/8096/8097. **Anything already installed is used as it is - nothing is reinstalled.**
- Offline editions: run `Fetch_Runtimes.bat` once (admin PC), then `Make_Edition.bat` bundles the Windows Java 21 inside the edition; the client then needs no internet to start.
- Not tested here: the PowerShell script and .bat files (no Windows; PowerShell not available), real downloads, real Edge. The Linux script and the robot ARE tested.

### V4.4.4.4.2 - Offline bundle + optional Docker/Node/Maven setup by the Robot
- `Make_Offline_Bundle.bat` (Windows) / `./make_offline_bundle.sh` (Linux/macOS) - run ONCE on a PC with internet: reads the versions from `pom.xml` (`java.version`, `node.version`) and the Maven wrapper, then collects into `offline-bundle\`: Java 21 JRE + JDK, Maven, Node.js (with npm), every Maven dependency and plugin of the 4 poms (`m2-repo\`), the npm cache, optionally the Docker Desktop installer (`-WithDocker`), a `manifest.json` with checksums. `-Verify` rebuilds every module OFFLINE from the bundle to prove it is complete. curl is already part of Windows 10 (1803+) / 11.
- The client check (`Prepare_Prerequisites.ps1`) finds the bundle (`offline\` in the edition, or `offline-bundle\` next to it), installs from it before downloading, adds Node/npm/Maven to the user's PATH (`persist.path=true`), and points Maven/npm at the bundle when there is no internet.
- Docker Desktop: only with `install.docker=true`; asks Windows for administrator permission once, needs WSL2/virtualisation and may need a restart. Never installed by default (a built edition does not use it). Check Docker's licence terms for your clients.
- Not tested here (no Windows, PowerShell, Maven Central or Docker Hub access): every download, the Maven/npm collection, the Docker installer. Version reading and the plan (`--dry-run`) were tested. Run `Make_Offline_Bundle.bat -Verify` once on your admin PC - it is the proof.

### V4.4.4.4.2 - One admin file: Setup_Build_Environment.bat
- Double-click it (it asks Windows for administrator permission once). It reads the versions from `pom.xml`/the Maven wrapper, checks Java (JDK 21 with javac), Node.js + npm and Maven and installs ONLY what is missing (offline-bundle first, then internet), sets JAVA_HOME, MAVEN_HOME and the machine PATH, points Maven/npm at the offline bundle when there is no internet, then runs `Build_all.bat`. `docker` as a parameter also installs Docker Desktop; `nobuild` only prepares the PC.
- Maven fetches the pom.xml libraries itself during the build (or takes them from `offline-bundle\m2-repo`).
- Not run here (no Windows/PowerShell/network). Windows' administrator prompt cannot be skipped - one click on Yes.

### V4.4.4.4.2 - ONE FILE: Run_All.bat (combo release)
- The release is now ONE folder: the main application with **Edition Studio in the subfolder `EditionStudio\`**. Double-click `Run_All.bat` and it does the whole sequence by itself: administrator permission -> Java/Node/Maven check and PATH -> build the main app (4 services) -> build Edition Studio -> make the runnable `dist\PDF_Voice_general` -> start the main app (robot) -> start Edition Studio (admin password generated once, saved in `EditionStudio\config\studio-secret.properties`) -> open Edge -> wait -> press a key to stop everything. `Run_All.bat stop` stops from another window; `Run_All.bat rebuild` rebuilds; `Run_All.bat docker` also installs Docker Desktop.
- Builds already done are skipped, so the second start is fast. Client ZIPs made by Studio land in `dist\client-editions`.
- Not run here (no Windows/Maven Central): the whole .bat sequence. Its steps were reviewed and the robot, Studio core and Linux scripts were tested individually.

### Fix - "Template folder is missing: language-service.jar"
- Cause: `Build_all.bat` never built the Language service JAR (it used to be started by `Application_run.bat` through Maven), so `Make_Edition.bat` had no `language-service` JAR to copy. `Build_all.bat` now builds it too.
- `STUDIO_TEMPLATE_DIR` must be the edition folder `dist\PDF_Voice_general` (made by Make_Edition.bat), NOT the Studio folder. `Run_All.bat` sets it by itself; Studio's message now shows which folder it looked in.

### Windows environment variables are now saved by the build
- `Make_Edition.bat general` (and therefore `Build_all.bat`, which now ends by calling it) saves `STUDIO_TEMPLATE_DIR` (the edition folder `dist\PDF_Voice_general`) and `STUDIO_OUTPUT_DIR` in your Windows user variables with `setx` - no administrator needed. Open a NEW command window to see them. `Setup_Build_Environment.bat` / `Run_All.bat` additionally set JAVA_HOME, MAVEN_HOME and PATH (machine scope).

### Fix - Studio "Build ZIP" FAILED: "another process has locked a portion of the file"
- Cause: the running robot keeps `.robot.lock` locked (and the services keep `logs\*.log` open) inside `dist\PDF_Voice_general`; the packager tried to read them. Now the packager never packs `logs\`, `.robot.lock`, `robot.stop`, `*.log`, `*.lock`, `*.pid`; any other locked file is skipped; a locked REQUIRED file (jar, bat, robot.jar) stops the build with a clear message.

## V4.4.4.4.3
- **Run_All.bat: "press any key" now also closes Edition Studio (port 8100)** - found by port, by program name and by netstat, so it stops however it was started; the window says whether it really stopped.
- **Edition Studio screen redesigned**: WebNine header, glass cards, 3D buttons (press down like real buttons), the animated Nature screen and "Nature + brand bubbles" with *Play with bubbles* (the same scenes as the main app), a screen-colour picker, WebNine footer with address, Esc brings the Studio back. The choice is remembered in the browser. People whose PC asks for less motion get no animation.
- **After "Save edition" the page jumps to that edition's Build ZIP button and makes it breathe (glow + pulse)** until it is pressed (or 30 s); it keeps glowing through the automatic refresh. Test: `node js-tests/studio-ui.test.js`.
- Version labels / cache-busting of the screens set to 4.4.4.4.3.

## V4.4.4.4.4 - ONE Edge window: Edition Studio as a 3D metal slab
- **One window only.** `Run_All.bat` no longer opens a second Edge window for port 8100. The robot opens `http://localhost:8089/?studio=1` and Edition Studio is docked INSIDE that page as a **3D brushed-metal vertical slab** in the empty right side, top to bottom (screws, engraved "EDITION STUDIO" plate, bevelled edges, cast shadow). It starts OPEN; the metal handle on its left edge slides it away and back. On a narrow screen it starts slid away.
- Layering: top bar above the slab, the **School tab ON TOP of the slab**. The slab shows "Edition Studio is not running yet" when port 8100 does not answer.
- **Admin only:** it appears only with `?studio=1` (remembered for the tab). Client editions are opened without it, so clients never see it (Studio also needs its own admin password).
- Studio has a compact `?embed=1` mode for the slab (one column, no own animated scene/footer). Opened on its own at http://localhost:8100 it looks as before.
- The robot got an `open.path` setting (or the ROBOT_OPEN_PATH variable) for the address suffix. Tests: `node --test js-tests/studio-slab.test.js` (7 pass), robot test passes.
- Not seen here on a real screen: the metal look and exact width on your monitor (width = the free space to the right of the 1000 px reader, 300-560 px). Tell me if you want it wider/narrower.

### V5.0.2 - hovering JSON boards and scroll bar
* "Translate JSON & speak": the Analyze boards (Original / Reading now) are dimmed and locked, the "JSON preview" and "JSON text" boards hover in front of them (the Analyze boards peek out above and at the sides). Back with the "Analyze boards" chip, a real click on Analyze, or a new file. HTML/CSS/JS only (`js/json-float.js`, `css/v502-float.css`).
* The scroll bars of the main window are visible again (horizontal and vertical).

## V5.2.1 (V5.2 round 2) (smooth on slow PCs, no waiting, smarter login)  [every new file/change is marked "V5.2"]
- **DARCL is on by itself.** `Application_run.bat` now shows DARCL *On*: a small in-app watcher (`darcl/DarclShadow.java`, one light thread, every 5 s) writes the same heartbeat as the robot. A real robot (`Run_All.bat`) always takes over; the watcher never overwrites it. The badge re-checks at 1.5 / 4 / 8 s after the page opens (`darcl.js`).
- **Smart login.** Admin credentials typed under *Student Login* no longer end in the "Wrong door" card: the tab switches to *Admin Login* with a short animation and the person is logged in as Admin (`school/login-smart.js`). Wrong passwords behave exactly as before.
- **Quick lane - a page never waits for Edge's model.** Edge still tries first. After 3 s (page being read) / 5 s (next pages), or at once when Edge fails or is known to be slow, the same page goes through the existing Coastal service to the online engine that has a key (Google, then Azure, then Sarvam). First good answer wins and is stored by the existing page cache. **No key = no change, nothing leaves the PC.** (`js/v52-quick.js`, one hook `quickPage` in `app.js`; 10 tests in `js-tests/v52.test.js`.) The Coastal service now also reads `GOOGLE_API_KEY` when `GOOGLE_TRANSLATE_API_KEY` is empty.
- **Hourglass pop-in** floats between the School Login bookmark and the boards ("Loading page N in <language>", live seconds, close button). The "Translating to ..." text no longer shows in *Reading now* - that panel shows only what the voice reads (`js/v52-light.js`, `css/v52.css`).
- **Slow-PC governor** (`js/v52-light.js`): few cores / <=4 GB / measured low frame rate => endless decorative animations run once instead of for ever; everything animated pauses while the tab is hidden and for 1.2 s after each key press in a field, so typing stays smooth.
- **New Nature screen** `bg/nature-hd3.html`: layered realistic scene with parallax depth (sunrise, snow peaks, haze, trees, lake, flower meadow, clouds, birds, light shaft). Layers are painted once; each frame copies a few images at <=24 fps, drops to 12 fps / a still picture if the PC is slow, stops when hidden. Measured in a headless test: about 64 % of one core vs 143 % for the old scene. The old scene stays in `bg/nature-hd.html` (one line in `screen-theme.js` switches back).
- **IT-tool bubbles screen**: sharper picture settings, the right-edge blank strip and the seam are fixed by a style injected from `js/v52-bgtune.js` (the owner's 6 MB file is untouched).
- Not changed: login, tests, DB, voices, old screens. 14 JS test files fail both in V5.1 and here (same tests, environment-related); no new failures.
- Not verified here: Spring code could not be compiled (no Maven Central) - compile with `Build_all.bat`; behaviour on a real slow PC and a real Google key.

### V5.2.1 - additions after the first V5_2_1 build
- **Backgrounds are a screensaver now** (`js/v52-saver.js`): "Nature screen" / "IT tool bubbles" load only after 45 s idle (90 s on a weak PC), never while a page is loading or the tab is hidden, and unload completely at the first key / mouse / touch / scroll. Measured in a headless test: 1% of one core while the person is active (before: 86-143%). "Play with bubbles" is never interrupted.
- **Calm CPU** (`scripts/Calm_Cpu.ps1`, started by `Application_run.bat` and `Run_All.bat`): the helper services (Games, Language, Coastal, Camel JSON) run at below-normal priority so Edge and the main app always get the CPU first. Silent for 4 minutes; harmless if not allowed.
- **Smarter hourglass text**: after 20 s and 60 s the card explains what is happening; it closes itself when the page arrives.
