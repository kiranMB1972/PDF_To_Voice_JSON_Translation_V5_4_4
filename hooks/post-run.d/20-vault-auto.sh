# @mode background  @priority low  @throttle 30m
# After the start (V5.3.3.2 fix: never during the start): waits 3 minutes, then the light vault check.
sleep 180
sh "$WEBNINE_ROOT/scripts/webnine_vault.sh" auto "$WEBNINE_ROOT"
