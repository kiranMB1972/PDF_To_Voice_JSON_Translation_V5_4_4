# The Robot (robot.jar)
One cross-platform supervisor used by every client edition (Windows 10/11 first; Linux/macOS the same).
`java -jar robot.jar` start + watch + open Edge | `... stop` | `... doctor` (plain-words check).
Source: `src/com/org/robot/Robot.java`. Rebuild: `javac --release 21 -d out src/com/org/robot/Robot.java` then `jar cfe robot.jar com.org.robot.Robot -C out com`.
Test: `sh robot/test/run-robot-test.sh` (stand-in services: start order, second copy refused, crashed service restarted, crash loop gives up, stop kills all).

## V4.4.4.4.5 - light and balanced
Each service starts with capped memory (`-Xmx320m`, main 768m, SerialGC). Override in `config/robot.properties`: `jvm.opts=...` or `jvm.opts.<service>=...`. At start the robot stops stale java processes of this folder (zombies).
