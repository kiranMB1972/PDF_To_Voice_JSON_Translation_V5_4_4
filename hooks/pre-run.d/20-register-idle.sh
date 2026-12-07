# @mode foreground  @priority low  @timeout 30  @throttle 7d
# Registers the idle hooks once in cron (every 15 minutes, only when the load is low).
sh "$WEBNINE_ROOT/scripts/hooks.sh" --install-cron "$WEBNINE_ROOT"
exit 0
