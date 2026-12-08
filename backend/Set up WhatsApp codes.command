#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
node scripts/setup-whatsapp.mjs
echo
echo "You can close this window."
