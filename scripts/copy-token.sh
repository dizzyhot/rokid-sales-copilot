#!/usr/bin/env bash
set -euo pipefail
key=$("${1:?expected SSH wrapper path}" 'sudo -n cat /srv/rokid/sales-copilot/.env' | sed -n 's/^CONTROL_TOKEN=//p')
[[ "$key" =~ ^[a-f0-9]{64}$ ]] || exit 1
printf %s "$key" | pbcopy
echo 'Paste into your own HTTPS control panel only. Clear the clipboard afterwards.'
