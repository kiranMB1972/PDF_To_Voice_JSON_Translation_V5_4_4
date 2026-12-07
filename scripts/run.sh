#!/bin/sh
# V4.4.4.4.2 - Linux / macOS one-click start (same job as Application_run.bat). Prepares Java 21 first, starts the 4 JARs, opens Microsoft Edge.
cd "$(dirname "$0")" || exit 1
sh ./prepare_prerequisites.sh "$(pwd)" || { echo "Java 21 is missing and could not be installed (no internet?). Connect and run ./run.sh again."; exit 1; }
RT="${PDFVOICE_HOME:-$HOME/.pdfvoice}/runtime"; . "$RT/env.sh"
[ -n "$JAVA_EXE" ] || JAVA_EXE=java
exec "$JAVA_EXE" -jar robot.jar
