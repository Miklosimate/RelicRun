#!/bin/zsh
cd "${0:A:h}"
for runner in "$HOME"/.nvm/versions/node/v{26,24,22,20,18}.*/bin/node(NOn) /opt/homebrew/bin/node /usr/local/bin/node "$(command -v node)"; do
  if [[ -x "$runner" ]] && "$runner" -e 'process.exit(+process.versions.node.split(".")[0] >= 18 ? 0 : 1)' ; then
    exec "$runner" server.js --open
  fi
done
echo "Install a current Node.js LTS from https://nodejs.org and open Start.command again."
read "?Press Return to close. "
