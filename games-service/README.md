# games-service (Entertainment Games microservice)

Spring Boot 3.3 / Java 21, port **8095**. `RunGames.bat` or `mvn spring-boot:run`.

* `GET /api/games[?character=all|hotstuff|charmaine]`, `/api/games/{id}` - catalogue (async, CompletableFuture on virtual threads)
* `GET /api/characters`, `/api/characters/hotstuff|charmaine`
* `GET /api/ai/recommend?mood=brave|puzzle|magic|smart|race|bike|fun`
* `GET /api/health`
* `/` lists the games; `/games/<file>.html` are the playable games (offline, no external scripts)

Tests: `mvn test` and `cd js-tests && npm install && npm test` (headless play-through of all nine games).

## V4.4.4.5 - new game
`LittleKirana & Karmalina - Sunset Coast Quest` (`games/kirana-karmalina-quest.html`, id `coast-quest`): an original HD side-scrolling adventure. LittleKirana (sunbeam, double jump) and Karmalina (swim, glide, bubble shield) beat the Storm Crab. Keys: Left/Right, Up = jump, Space/Shift = power, 1 = swap, M = sound.

## V4.4.4.4.2

Five new original games (Star Pilot Rescue, Orbit Lander, Galaxy Gem Run, LittleKirana - Jungle Temple Quest, Karmalina - Ocean Pearl Dive); 15 games now. Games with sound have the shared mute button (or M).
