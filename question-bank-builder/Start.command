#!/bin/zsh
cd "${0:A:h}"
# Apple's Python comes first: the macOS firewall lets it accept phones without asking.
# It is only a placeholder until the Command Line Tools are installed.
runners=(/opt/homebrew/bin/python3 /usr/local/bin/python3 "$(command -v python3)")
xcode-select -p >/dev/null 2>&1 && runners=(/usr/bin/python3 $runners)
for runner in $runners; do
  if [[ -x "$runner" ]] && "$runner" -c 'import sys; sys.exit(sys.version_info < (3, 8))' 2>/dev/null; then
    "$runner" server.py --open "$@"
    read "?Press Return to close. "
    exit
  fi
done
echo "Install Python from https://www.python.org/downloads/ and open Start.command again."
read "?Press Return to close. "
