#!/bin/sh
# Needs a JDK 21. Uses harmless stand-in "services" that only open a port.
R="$(cd "$(dirname "$0")/.." && pwd)"; T=$(mktemp -d); mkdir -p "$T/fake" "$T/home/config"
javac -d "$T/fake" "$R/test/FakeSvc.java" && printf 'Main-Class: FakeSvc\n' > "$T/m.txt" && (cd "$T/fake" && jar cfm "$T/fake.jar" "$T/m.txt" FakeSvc.class)
for n in a b c; do cp "$T/fake.jar" "$T/home/$n.jar"; done; cp "$R/robot.jar" "$T/home/"
printf 'services=a:18501,b:18502,z:18509?,c:18503\nopen.browser=false\n' > "$T/home/config/robot.properties"
cd "$T/home" && { java -jar robot.jar > out.txt 2>&1 & }; sleep 6
[ -f "$T/home/logs/darcl.heartbeat" ] && grep -q "service=c:18503:UP" "$T/home/logs/darcl.heartbeat" && echo "ok   DARCL heartbeat written (V5.0.1)" || echo "FAIL heartbeat"
grep -q "z: not in this folder - skipped" out.txt && echo "ok   optional service without jar skipped (V5.0.1)" || echo "FAIL optional"
grep -q "READY" out.txt && echo "ok   starts all services" || echo "FAIL start"
[ -f "$T/home/logs/darcl.alive" ] && echo "ok   alive marker written while running (V5.4.4)" || echo "FAIL alive marker"
java -jar robot.jar 2>&1 | grep -q "already running" && echo "ok   second copy refused" || echo "FAIL second copy"
pkill -f "server.port=18502"; sleep 7; grep -q "restarting" out.txt && echo "ok   crashed service restarted" || echo "FAIL restart"
java -jar robot.jar stop >/dev/null 2>&1; sleep 2; [ "$(pgrep -f 'server.port=185' | wc -l)" = 0 ] && echo "ok   stop kills every service" || echo "FAIL stop"
[ ! -f "$T/home/logs/darcl.alive" ] && echo "ok   stop on purpose removes the alive marker - nothing is revived (V5.4.4)" || echo "FAIL marker after stop"

# ---- V5.4.4: a service that LISTENS but never answers (frozen) is noticed and restarted; the heartbeat says HUNG / action= ----
T2=$(mktemp -d); mkdir -p "$T2/fake" "$T2/home/config"
javac -d "$T2/fake" "$R/test/FakeHang.java" && printf 'Main-Class: FakeHang\n' > "$T2/m.txt" && (cd "$T2/fake" && jar cfm "$T2/hang.jar" "$T2/m.txt" FakeHang.class)
cp "$T2/hang.jar" "$T2/home/h.jar"; cp "$R/robot.jar" "$T2/home/"
printf 'services=h:18511\nopen.browser=false\nprobe.interval.seconds=1\nhung.restart.probes=2\nprobe.timeout.ms=500\n' > "$T2/home/config/robot.properties"
cd "$T2/home" && { java -jar robot.jar > out.txt 2>&1 & }; sleep 12
grep -q "listens on port 18511 but has not answered" out.txt && echo "ok   frozen service noticed (V5.4.4)" || echo "FAIL hung detect"
grep -q "restarting in" out.txt && echo "ok   frozen service restarted (V5.4.4)" || echo "FAIL hung restart"
grep -q "^action=" "$T2/home/logs/darcl.heartbeat" && echo "ok   heartbeat carries what DARCL did (V5.4.4)" || echo "FAIL action line"
java -jar robot.jar stop >/dev/null 2>&1; sleep 2; pkill -f "server.port=18511" 2>/dev/null; true
