#!/usr/bin/env bash
# Disposable Linux CI VM only: verify transient systemd supervision and cleanup.
set -euo pipefail
proof=${1:?provide fresh absolute proof directory}
runid=${2:?provide numeric runner ID}
[[ "$runid" =~ ^[0-9]+$ ]]
unit="av2-pilot-${runid}.service"
python3 example/setup.py "$proof"
cleanup() {
  sudo systemctl stop "$unit" 2>/dev/null || true
  sudo systemctl reset-failed "$unit" 2>/dev/null || true
}
trap cleanup EXIT
sudo systemd-run --unit "$unit" --uid "$(id -u)" --gid "$(id -g)" \
  --property 'Restart=on-failure' --property 'RestartSec=2s' --property 'NoNewPrivileges=yes' \
  "$(command -v python3)" "$PWD/av2.py" \
  --repo "$proof/checkout" --state "$proof/state" --policy "$proof/policy.json" \
  watch --seconds 2 --ollama no-model-for-systemd-test
status_pid() {
  python3 - "$proof/state/worker-status.json" <<'PY'
import json,sys
from pathlib import Path
try:
    x=json.loads(Path(sys.argv[1]).read_text())
    if x["health"] in ("ANALYSING","DEGRADED"):
        print(x["pid"])
except (OSError,ValueError,KeyError):
    pass
PY
}
wait_pid() {
  for _ in {1..35}; do
    local p; p=$(status_pid)
    if [[ "$p" =~ ^[0-9]+$ && "$p" != "$1" ]]; then printf '%s\n' "$p"; return; fi
    sleep 1
  done
  sudo journalctl -u "$unit" -n 20 --no-pager >&2
  return 1
}
before=$(wait_pid 0)
sudo systemctl kill --signal=SIGKILL --kill-whom=main "$unit"
after=$(wait_pid "$before")
[[ "$before" != "$after" ]]
[[ ! -d "$proof/state/runs" ]]
cleanup
if sudo systemctl is-active --quiet "$unit"; then exit 1; fi
echo "systemd restarted a killed worker, preserved state and stopped cleanly: $before -> $after."
