#!/bin/bash
# The website's game database, from a released version of the game: apps/web/src/content/database/*.json, in the words of
# the game's own cards (scripts/database/Program.cs, built against its Core in the .NET SDK image, as e2e/savegen is), and
# the game's icons in apps/web/public/img/database (scripts/database/icons.py, needs Pillow).
#
# Run it at every release, with the release's tag, so the site never tells of a version nobody can play:
#
#   scripts/database.sh ~/repos/bloodline v0.16.0
set -euo pipefail
cd "$(dirname "$0")/.."
GAME=${1:?the repository of the game}
TAG=${2:?the tag of the release, v0.16.0}
OUT=$PWD/apps/web/src/content/database
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
git -C "$GAME" archive "$TAG" dotnet/Directory.Build.props dotnet/Gravoth.Core.Headless game/Assets/Gravoth/Core \
  game/Assets/Gravoth/Art/UI/Icons | tar -x -C "$TMP"
mkdir -p "$OUT"
docker run --rm -v "$TMP:/game:ro" -v "$PWD/scripts/database:/gen:ro" -v "$OUT:/out" --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e DOTNET_CLI_HOME=/tmp -e DOTNET_NOLOGO=1 mcr.microsoft.com/dotnet/sdk:10.0 sh -c '
    set -e; mkdir -p /tmp/work/gen
    cp -r /game/dotnet /game/game /tmp/work/
    cp /gen/Program.cs /gen/Database.csproj /tmp/work/gen/
    cd /tmp/work/gen && dotnet run -c Release -v q -- "$0" /out' "${TAG#v}"
bunx oxfmt "$OUT" >/dev/null
python3 -I scripts/database/icons.py "$TMP/game/Assets/Gravoth/Art/UI/Icons" "$OUT" apps/web/public/img/database
