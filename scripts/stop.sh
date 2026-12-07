#!/bin/sh
cd "$(dirname "$0")" || exit 1
RT="${PDFVOICE_HOME:-$HOME/.pdfvoice}/runtime"; [ -f "$RT/env.sh" ] && . "$RT/env.sh"
"${JAVA_EXE:-java}" -jar robot.jar stop
