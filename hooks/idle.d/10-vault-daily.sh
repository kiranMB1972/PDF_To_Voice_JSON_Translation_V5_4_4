# @mode foreground  @priority low  @when online  @throttle 24h  @timeout 7200
# The machine is idle and online: the daily vault refresh.
sh "$WEBNINE_ROOT/scripts/webnine_vault.sh" idle "$WEBNINE_ROOT"
exit 0
