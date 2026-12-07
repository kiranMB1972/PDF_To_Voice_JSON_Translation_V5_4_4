# @mode background  @priority low
# After a build: the vault is checked / refreshed (online) / restored (offline).
sleep 300
sh "$WEBNINE_ROOT/scripts/webnine_vault.sh" auto "$WEBNINE_ROOT"
