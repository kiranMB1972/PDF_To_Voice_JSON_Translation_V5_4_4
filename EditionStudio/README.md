# PDF Voice - Edition Studio (V1.0) - the ADMIN application
Creates plug-and-play CLIENT EDITIONS of "PDF Voice And Games": pick Audience modes, narrator Styles, languages and blocked words, press **Build ZIP**, give the client the ZIP. The client double-clicks `Application_run.bat` (Windows) or runs `sh run.sh` (Linux/Mac): the edition installs what it needs by itself (Java 21 in the user's own folder; Node/Maven only if the edition's `config/prerequisites.properties` says so; weekly Edge update check).
Studio is never shipped to clients.

## Start (admin PC)
1. In the main project run `Build_all.bat`, then `Make_Edition.bat general` -> `dist\PDF_Voice_general` is the TEMPLATE.
2. Set `STUDIO_ADMIN_PASSWORD` (8+ characters; Studio refuses to start without it) and `STUDIO_TEMPLATE_DIR` to that folder.
3. `mvn -q package` then `java -jar target\edition-studio-1.0.0.jar`, open http://localhost:8100 in Microsoft Edge.
Works at once with a built-in H2 file database; no MySQL, RabbitMQ, Kong or Twilio needed.

## Safety rules built in (cannot be bypassed from the form)
- The family-friendly filter is always on, on the server.
- Only the 11 existing languages (+English) can be ticked. The 22-language plan: the other Eighth-Schedule languages are already listed as greyed FUTURE entries (`core/Languages.java`); flipping one to active is a one-line change plus its voice/translation pack.
- Bad ids, unknown styles, wrong defaults, missing template files: each shown in plain words, all at once.
- ZIPs are written to a temp file then moved: no half-built ZIP. Download is limited to the output folder.

## Scaling in folds (all optional, switch on only when needed)
| Need | Switch | What changes |
|---|---|---|
| One admin | nothing | H2 + in-process virtual threads |
| Cloud database / team | `STUDIO_DB_URL` = Aiven MySQL (`config/db-secret.properties.example`) | same code |
| Many builds / many copies | `STUDIO_QUEUE=rabbit` + `RABBIT_HOST` | builds travel through RabbitMQ; any copy can build; two copies cannot build the same job (optimistic lock) |
| Several copies behind one door | `kong/kong.yml` | rate limit + load balance; every copy must share the same MySQL, RabbitMQ and `STUDIO_OUTPUT_DIR` (a shared/network folder) |
| Notices | `config/studio-secret.properties.example` | Twilio SMS and e-mail on build finish; failures never break a build |
| More clients/editions | nothing | an edition is a database row, not code |
Spring AI is deliberately NOT added: nothing here needs a model, and each extra technology makes the project harder to debug. It can later sit behind a small "suggest blocked words" endpoint.

## Honest limits
- Spring/Maven layer (REST, JPA, RabbitMQ, Twilio, e-mail, login page) was written but NOT built or run in the workspace (no Maven Central there). The core (validation, config writer, ZIP packager) compiles with plain javac and passes 30 checks (`src/test/java/.../CoreCheck.java`).
- Main-app side: it reads `app.edition.audiences/default-audience/force-filter/styles/default-style/blocked-words-file`. The `app.edition.languages` line is written for the future; the main app does not yet restrict languages by it.
- No cloud accounts (Aiven, Twilio, RabbitMQ) were available to test against.
