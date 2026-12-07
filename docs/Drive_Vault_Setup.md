# Google Drive backup of the WebNine Vault (V5.3.3.2)
Owner's folder: **PDF_To_Voice_JSON_Translation_VX_X** - https://drive.google.com/drive/folders/1clEr8INWyKXtzYuGtbs93SuA2GQf93NJ (Anyone with the link: Viewer).
The vault parts live in its sub-folder **Vault**. Settings: `config\vault-drive.properties`.

## Downloads (every PC, automatic when online)
`Build_all.bat` / `Run_All.bat` (hooks) and the idle task fetch newer vault parts from the folder:
- **with a read-only API key** in `config\vault-remote.properties` (`gdrive.apikey=...`): Drive API, every file MD5-checked - recommended;
- **without a key**: Google's public folder view - only parts that are missing on the PC are fetched.
Offline: the pendrive / the two local copies are used, as before.

## Uploads (the owner's PC only, automatic when online) - two ways
1. **Google Drive for desktop** (simplest): install it, sign in as the folder's owner (kiran.kiranmbmailbox@gmail.com). The app writes the vault into
   `My Drive\PDF_To_Voice_JSON_Translation_VX_X\Vault`; Drive uploads it. Nothing else to do.
2. **Without Drive for desktop - the sealed uploader**:
   1. console.cloud.google.com -> new project -> *APIs & Services* -> *Library* -> **Google Drive API** -> Enable.
   2. *OAuth consent screen*: External, app name "WebNine Vault", your e-mail; add the scope `.../auth/drive`; **Publishing status: In production**
      (in "Testing" Google ends the sign-in after 7 days). Google shows an "unverified app" notice to you once - continue (it is your own app).
   3. *Credentials* -> *Create credentials* -> **OAuth client ID** -> type **Desktop app** -> copy the client ID and secret into `config\vault-drive-oauth.json`.
   4. Next `Run_All.bat` (online): Edge opens Google's sign-in once - approve. The sign-in token is sealed with **Windows DPAPI**
      (`%LOCALAPPDATA%\PdfVoiceAndGames\gdrive-token.dpapi` - useless on any other PC or Windows user).
   5. From then on: before / after the application runs and when the PC is idle, changed parts are uploaded (MD5 compared, the same Drive file is
      updated so the links stay the same). Log: `%LOCALAPPDATA%\PdfVoiceAndGames\vault.log`.

By hand (optional): `powershell -File scripts\WebNine_Vault.ps1 -Mode DriveSignIn | DrivePull | DrivePush`.

## Safety
- The vault holds language / voice / OCR data, tools and libraries only - no passwords, no student data, no private signing key.
- `config\vault-remote.properties` and `config\vault-drive-oauth.json` are never copied into client editions (Make_Edition copies only named files) and are git-ignored.
- School PCs only ever **download**; they cannot write to the owner's Drive.
