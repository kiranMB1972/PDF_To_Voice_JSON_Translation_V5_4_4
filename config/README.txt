config/db-secret.properties       PRIVATE (git-ignored). The Aiven MySQL password. Template: db-secret.properties.example. Or set the environment variable SPRING_DATASOURCE_PASSWORD.
config/school-seed.properties     PRIVATE (git-ignored). Logins created on the first School start when missing: Admin + children. Template: school-seed.properties.example. Or the environment variable SCHOOL_SEED_USERS.
config/school-seed-users.sql      PRIVATE (git-ignored). The same logins as SQL with BCrypt hashes, to check/validate the login directly in the Aiven database.
config/FIRST_ADMIN_LOGIN.txt      Only created when NO admin could be seeded: user "admin" with a random password - change it at the first login, then delete the file.
Host, port, database and user are in src/main/resources/application.yml (spring.datasource.url / username); override with DB_HOST, DB_PORT, DB_NAME, DB_USER.
Only the *.example files are meant for GitHub. Everything else in this folder stays on your computer (see .gitignore).
config/cloud-secret.properties    PRIVATE (git-ignored). Your Sarvam / Azure keys - THIS is what switches on "Sarvam Bulbul v3 (cloud)". Template: cloud-secret.properties.example. Or the environment variables SARVAM_API_KEY, AZURE_TRANSLATOR_KEY, AZURE_TRANSLATOR_REGION.
