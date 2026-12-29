#!/usr/bin/env bash
# Run from the Mac that owns the SSH wrapper. Never copy the wrapper or SSH credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
ssh_script=${1:?usage: bash scripts/deploy.sh /path/to/demo-ssh IPv4}
ip=${2:?expected public IPv4}
[[ -x "$ssh_script" && "$ssh_script" = /* ]] || { echo 'Expected an executable absolute path'; exit 1; }
[[ "$ip" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || exit 1
node -e 'if (+process.versions.node.split(".")[0]<24 || !require("node:net").isIPv4(process.argv[1])) process.exit(1)' "$ip"
remote() { "$ssh_script" "$1"; }
# Verify that the local helper forwards stdin (both tar and remote Bash need it).
printf 'rokid-transfer-check\n' | remote 'read -r marker && test "$marker" = rokid-transfer-check' || {
  echo 'SSH helper did not forward stdin. Check SSH access and non-TTY mode.' >&2
  exit 1
}
remote 'set -e; test -d /srv/rokid; sudo -n docker compose version; command -v openssl; command -v curl'
npm ci --ignore-scripts --no-audit --no-fund
npm test
umask 077
# Use a separate Compose project. The existing proxy, SSH and certificate setup stay untouched.
root=/srv/rokid/sales-copilot
release="$root/releases/$(date -u +%Y%m%d%H%M%S)-$(openssl rand -hex 4)"
remote "set -eu; sudo -n mkdir -p '$root/releases'; sudo -n mkdir -m 700 '$release'; if ! sudo -n test -f '$root/.env'; then sudo -n sh -ec 'umask 077; key=\$(openssl rand -hex 32); echo CONTROL_TOKEN=\$key > $root/.env'; fi"
COPYFILE_DISABLE=1 tar -cf - Dockerfile .dockerignore compose.yaml package.json package-lock.json apps/server/index.ts apps/simulator/index.html scripts/smoke.mjs | remote "sudo -n tar --no-same-owner -xf - -C '$release'"
remote "sudo -n bash -se -- '$root' '$release'" <<'REMOTE'
set -eu
root=$1
release=$2
exec 9>"$root/lock"
flock -n 9
previous=$(readlink "$root/current" || true)
compose() {
  docker compose -p rokid-sales-copilot --env-file "$root/.env" -f "$1/compose.yaml" "${@:2}"
}
compose "$release" build
if compose "$release" up -d --wait --wait-timeout 70 &&
   curl -fsS --max-time 5 http://127.0.0.1:8787/health | grep -q 'rokid-sales-copilot'; then
  ln -sfnT "$release" "$root/current"
else
  echo "Failed local health check."
  if [[ -n "$previous" ]]; then
    compose "$previous" up --build -d --wait
  else
    compose "$release" down
  fi
  exit 1
fi
REMOTE
remote "sudo -n cat '$root/.env'" | sed -n 's/^CONTROL_TOKEN=//p' | node scripts/smoke.mjs "https://$ip" 
output=$(mktemp -d "$PWD/rokid-aiui-XXXXXXXX")
cp -R apps/aiui/. "$output/"
entry=pages/index/index.ink
sed "s|ws://127.0.0.1:8787/ws|wss://$ip/ws|" "apps/aiui/$entry" > "$output/$entry"
grep -Fq "wss://$ip/ws" "$output/$entry"
echo "Studio local import: $output"
echo "Control panel: https://$ip"
if command -v open >/dev/null && [[ "$(uname)" = Darwin ]]; then
  open "$output"
  open "https://$ip"
fi
echo "Use scripts/copy-token.sh with the same SSH wrapper to copy the token."
