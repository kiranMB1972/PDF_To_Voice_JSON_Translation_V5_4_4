#!/bin/sh
# V5.4.4 - "until the user says stop the services must be on": a service that keeps stopping is paused and then started AGAIN (never given up for ever);
# a robot killed from outside leaves the "alive" marker (scripts\Revive.ps1 revives only then). Needs a JDK 21.
R="$(cd "$(dirname "$0")/.." && pwd)"; T=$(mktemp -d); mkdir -p "$T/home/config" "$T/die"
javac -d "$T/die" "$R/test/Die.java" && printf 'Main-Class: Die\n' > "$T/m.txt" && (cd "$T/die" && jar cfm "$T/die.jar" "$T/m.txt" Die.class)
cp "$T/die.jar" "$T/home/d.jar"; cp "$R/robot.jar" "$T/home/"
printf 'services=d:18521\nopen.browser=false\nmax.restarts=1\nretry.pause.minutes=0\nstart.timeout.seconds=3\n' > "$T/home/config/robot.properties"
cd "$T/home" && { java -jar robot.jar > out.txt 2>&1 & }; sleep 25
grep -q "keeps stopping" out.txt && echo "ok   a service that keeps stopping is paused (V5.4.4)" || echo "FAIL pause"
grep -q "is started again" out.txt && echo "ok   ...and started AGAIN, not given up for ever (V5.4.4)" || echo "FAIL retry"
[ -f "$T/home/logs/darcl.alive" ] && echo "ok   alive marker present while the robot runs (V5.4.4)" || echo "FAIL marker"
java -jar robot.jar stop >/dev/null 2>&1; sleep 2
[ ! -f "$T/home/logs/darcl.alive" ] && echo "ok   a stop on purpose removes the marker (V5.4.4)" || echo "FAIL marker after stop"
