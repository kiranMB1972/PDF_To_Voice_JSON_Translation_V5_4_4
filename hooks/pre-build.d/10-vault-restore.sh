# @mode foreground  @priority low  @timeout 600
# Before a build: what is missing on this PC but kept in the WebNine Vault is put back (works with no internet).
sh "$WEBNINE_ROOT/scripts/webnine_vault.sh" restore "$WEBNINE_ROOT"
exit 0
