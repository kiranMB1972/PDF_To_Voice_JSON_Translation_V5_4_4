# Mobile app (Android) - developer notes and Google Play release guide
*Written 3 Dec 2026 for PDF_To_Voice_JSON_Translation (WebNine Technology). Planned from V5.4 onwards. Play rules change every year - check the links at the end before each release.*

## 1. What the mobile version is (two phases)
| Phase | What it is | Offline? | Effort |
|---|---|---|---|
| **A - Companion app** | The existing web screens packed as an Android app (Trusted Web Activity / PWA wrapper). The phone talks to the application running on a school / lab PC over Wi-Fi, or to an online server. | Works on the school LAN without internet; nothing works without a reachable server | Small - same code as the PC |
| **B - Full offline app** | A native Android app that carries its own engines (below). | Yes - reads, converts, speaks and translates with no internet once the language packs are on the phone | Large - a separate Android project |

Recommendation: release **A** first (fast, proves demand), build **B** for V5.5+.

## 2. Phase B - which engine replaces what on the phone
| PC (today) | Phone (Phase B) | Notes |
|---|---|---|
| PDFBox | PdfBox-Android (TomRoush port) | same API family |
| Nudi / Shree-Dev converters, LegacyFontRegistry, TextQuality, ReadableText | **reused unchanged** - they are pure Java; move them into a shared `core` module used by the PC build and the Android build | the V5.3.3.1 fixes then hold on the phone too (no drifting behaviour) |
| Edge Natural voices | Android TextToSpeech (Google speech services) - install the offline voice packs of Kannada, Tamil, Telugu, Malayalam, Hindi, Marathi, Urdu, English (India) | the English-accent rule stays: South Indian or Philippines only, never US |
| Edge translator | Google ML Kit on-device translation where the pair exists; otherwise the school PC / online hub | check ML Kit's language list for each of the 15 chips before promising a pair |
| Tesseract OCR | Tesseract4Android with the vault's `tessdata_best_int` files (Indic scripts); ML Kit text recognition for Latin / Devanagari | OCR data comes from the WebNine Vault part ZIPs |
| WebNine Vault | the same part ZIPs, downloaded over Wi-Fi only, checksum-verified | user chooses which languages to keep |

## 3. Offline / online sync (PC and phone, the same rules)
- **Local first**: every action is saved on the device first (PC: H2 file database, phone: Room / SQLite). The app never waits for the network.
- **Outbox**: changes that the cloud must know (logins, test results, activations, usage counters) go into an outbox table with a version number and a time stamp.
- **When online**: a background job (PC: Sentinel / idle hook; phone: WorkManager, Wi-Fi + charging preferred) sends the outbox to Aiven MySQL and pulls changes; the last change wins per record, a conflict is kept in a "conflicts" list for the admin.
- **Vault**: online -> newer parts are pulled and checksum-verified; offline -> the device keeps working from what it has.
- **Activation**: one academic year, N devices per institution, signed with the owner's Ed25519 key (phone/WhatsApp request channel). The phone stores only the public key.

## 4. Google Play - one-time setup
1. Create a **Google Play Console** developer account (one-time USD 25 fee). Choose **Organization** if WebNine Technology has a D-U-N-S number (business verification takes longer, but the 12-tester rule below does not apply); otherwise **Personal**.
2. Verify identity, phone and contact address; add a **privacy policy URL** (a simple page on the WebNine site).
3. Create a **keystore** for the upload key (keep two copies: the vault + an offline pendrive). Turn on **Play App Signing** (Google keeps the app-signing key; losing the upload key is recoverable).

## 5. Building the release
- Android Studio, **target API level 36 (Android 16)** - required for new apps and updates from **31 Aug 2026**. Keep minSdk low (e.g. 24) for old school phones.
- Build an **Android App Bundle (.aab)**, not an APK. versionCode +1 every upload; versionName = the PC version (5.4.0 ...).
- 64-bit and 32-bit (armeabi-v7a) native libraries both included - many school phones are old 32-bit devices.

## 6. Testing tracks and the 12-tester rule
- **Internal testing** (up to 100 testers, no review) for your own quick checks.
- **Personal accounts created after 13 Nov 2023**: before production you must run a **closed test with at least 12 testers opted in continuously for 14 days**. Recruit 15-20 (teachers, staff) so drop-outs do not reset the clock; testers must install from the Play test link, not a copied APK.
- Then **apply for production access** in Play Console and answer the questions about the test.

## 7. Store listing and policy forms
- Listing: name, short + full description, icon 512x512, feature graphic 1024x500, phone screenshots; the WebNine logo and address.
- **Data safety** form: say exactly what is stored (login, test results), that it is encrypted, and that nothing is sold.
- **Content rating** questionnaire.
- **Target audience**: if children are a target audience the **Families policy** applies (no ads SDKs that are not family-certified, strict data rules) - read it before choosing the age groups.
- Countries: India first; staged rollout 10% -> 50% -> 100%.

## 8. Every release (checklist)
1. All JUnit + browser tests pass; the bug traceability table (CHANGES.md) has no reopened bug.
2. versionCode +1, versionName = PC version, release notes in English + Kannada.
3. Upload the .aab to internal -> closed -> production (staged rollout).
4. Watch Android vitals (crashes, ANRs) for 48 hours before going to 100%.

## 9. Links (check before each release)
- Target API level requirements: https://developer.android.com/google/play/requirements/target-sdk
- Testing requirements for new personal accounts: https://support.google.com/googleplay/android-developer/answer/14151465
