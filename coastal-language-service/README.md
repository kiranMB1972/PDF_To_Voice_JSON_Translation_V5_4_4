# Coastal Language microservice (port 8097)

Tulu, Sanskrit, Konkani, Arabic and Persian for the "PDF / File to Voice" application. Spring Boot 3.3, Java 21, virtual threads.
The reader reaches it through the main application (`/api/v1/coastal/...`); Kong also exposes it at `/coastal/...`.

| Call | What it does |
|---|---|
| `GET  /api/v1/coastal/languages` | the five languages: scripts, Indian-accent voices, which engines serve each and whether they are set up |
| `GET  /api/v1/coastal/status` | every engine: configured or not and what to set |
| `POST /api/v1/coastal/translate` `{text, source, target, engine?}` | translation with automatic hand-over between engines; long text is cut at sentence ends |
| `POST /api/v1/coastal/script` `{text, from, to}` | Devanagari <-> Kannada letter for letter (`deva`, `knda`) |
| `POST /api/v1/coastal/detect` `{text}` | script; for Arabic script: Arabic / Persian / Urdu |

Engine order per language: Tulu: your own service -> Google -> Ollama (experimental) -> Kannada. Sanskrit: Sarvam -> Google -> Ollama. Konkani: Sarvam -> Azure -> Google -> Ollama.
Arabic, Persian: Azure -> Google. The mode the child chose in the reader (Sarvam / Azure / Ollama) is tried first when it can serve the language.
Keys: `config/cloud-secret.properties` (same file as the main application, template `config/cloud-secret.properties.example`) or the environment.

Run: `mvn -f coastal-language-service/pom.xml spring-boot:run` (or `ApplicationRun.bat`). Test: `mvn -f coastal-language-service/pom.xml test`.
Design: `core/` and `engine/` use no framework (testable with a plain JDK); `web/` is the thin Spring layer.
