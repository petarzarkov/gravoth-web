"""
The game's own item icons for the website's inventory (apps/web/src/components/inventory.tsx).

The game bakes one 256 px icon per item look from each base's model into one atlas (Gravoth.EditorTools.ItemIconBaker:
game/Assets/Gravoth/Game/Resources/Gravoth/ItemIcons.png, its cells in ItemIcons.asset). This cuts every gear cell into
apps/web/public/img/items/<key>.webp (128 px) and <key>@2x.webp (256 px), and writes apps/web/src/item-icons.json, which
maps what a build snapshot names to an icon: a base's name (GearItem.base) to its icon and whether it is two-handed, and
a unique's name to its own icon. The names and keys come from the game's Core itself (scripts/item-icons/, a small
program built against Gravoth.Core in the .NET SDK image, as e2e/savegen is), so nothing here reads C#.

Re-run it when a game release adds bases, uniques or icons:

    python3 -I scripts/item-icons.py --game ~/repos/bloodline

Needs Docker (mcr.microsoft.com/dotnet/sdk:10.0) and Pillow with WebP. `--names <file>` reuses a names list written
before (the program's output) instead of building it again.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parent.parent
OUT_DIR = REPO / "apps/web/public/img/items"
MANIFEST = REPO / "apps/web/src/item-icons.json"
SDK_IMAGE = "mcr.microsoft.com/dotnet/sdk:10.0"
ATLAS = "game/Assets/Gravoth/Game/Resources/Gravoth/ItemIcons"
# Icon parts that are not gear: a build's gear never names them.
NOT_GEAR = ("currency/",)


def file_of(key: str) -> str:
    """`weapon2h/rusted_greataxe#0` -> `weapon2h-rusted_greataxe` (every baked key is variant #0)."""
    part, _, rest = key.partition("/")
    name, _, variant = rest.partition("#")
    stem = f"{part}-{name}" if variant in ("", "0") else f"{part}-{name}-{variant}"
    if not re.fullmatch(r"[a-z0-9_-]+", stem):
        raise SystemExit(f"an icon key the website cannot name a file after: {key}")
    return stem


def atlas_cells(asset: Path) -> dict:
    """ItemIcons.asset's entries: key -> (x, y, width, height), y from the texture's bottom (Unity's)."""
    text = asset.read_text(encoding="utf-8")
    cells = {}
    pattern = re.compile(
        r"- key: (\S+)\s+rect:\s+x: (\d+)\s+y: (\d+)\s+width: (\d+)\s+height: (\d+)", re.MULTILINE
    )
    for m in pattern.finditer(text):
        cells[m.group(1)] = tuple(int(v) for v in m.group(2, 3, 4, 5))
    if not cells:
        raise SystemExit(f"no cells read from {asset}")
    return cells


def names_from_core(game: Path, work: Path) -> dict:
    """The game's bases and uniques with their icon keys, from its Core (scripts/item-icons/Program.cs, in Docker)."""
    ctx = work / "ctx"
    for sub in ("dotnet/Gravoth.Core.Headless", "game/Assets/Gravoth/Core"):
        shutil.copytree(game / sub, ctx / sub, ignore=shutil.ignore_patterns("bin", "obj", "*.meta"))
    shutil.copy(game / "dotnet/Directory.Build.props", ctx / "dotnet/Directory.Build.props")
    gen = REPO / "scripts/item-icons"
    script = (
        "set -e; mkdir -p /tmp/work/gen; cp -r /game/dotnet /game/game /tmp/work/; "
        "cp /gen/Program.cs /gen/ItemNames.csproj /tmp/work/gen/; "
        "cd /tmp/work/gen && dotnet run -c Release -v q -- /out/names.json"
    )
    subprocess.run(
        [
            "docker", "run", "--rm",
            "-v", f"{ctx}:/game:ro", "-v", f"{gen}:/gen:ro", "-v", f"{work}:/out",
            "--user", f"{os.getuid()}:{os.getgid()}",
            "-e", "HOME=/tmp", "-e", "DOTNET_CLI_HOME=/tmp", "-e", "DOTNET_NOLOGO=1",
            SDK_IMAGE, "sh", "-c", script,
        ],
        check=True,
    )
    return json.loads((work / "names.json").read_text(encoding="utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--game", default=os.environ.get("GAME_REPO", str(REPO.parent / "bloodline")))
    parser.add_argument("--names", help="a names list written before (the Core program's output)")
    parser.add_argument("--save-names", help="also keep the Core program's names list here")
    args = parser.parse_args()
    game = Path(args.game).expanduser().resolve()

    cells = atlas_cells(game / f"{ATLAS}.asset")
    with tempfile.TemporaryDirectory() as tmp:
        names = (
            json.loads(Path(args.names).read_text(encoding="utf-8"))
            if args.names
            else names_from_core(game, Path(tmp))
        )
    if args.save_names:
        Path(args.save_names).write_text(json.dumps(names, indent=2) + "\n", encoding="utf-8")

    gear = {key: rect for key, rect in cells.items() if not key.startswith(NOT_GEAR)}
    bases, uniques, missing = {}, {}, []
    for b in sorted(names["bases"], key=lambda b: b["name"]):
        entry = {"kind": b["kind"]}
        if b["visual"] in gear:
            entry["icon"] = file_of(b["visual"])
        else:
            missing.append(f"base {b['name']} ({b['visual']})")
        if b["twoHanded"]:
            entry["twoHanded"] = True
        bases[b["name"]] = entry
    for u in sorted(names["uniques"], key=lambda u: u["name"]):
        own = f"unique/{u['id']}#0"
        key = own if own in gear else u["visual"] if u["visual"] in gear else None
        if key is not None:
            uniques[u["name"]] = file_of(key)

    sheet = Image.open(game / f"{ATLAS}.png").convert("RGBA")
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True)
    used = {entry["icon"] for entry in bases.values() if "icon" in entry} | set(uniques.values())
    written = 0
    for key, (x, y, w, h) in sorted(gear.items()):
        stem = file_of(key)
        if stem not in used:
            continue
        top = sheet.height - y - h
        cell = sheet.crop((x, top, x + w, top + h))
        cell.resize((256, 256), Image.LANCZOS).save(OUT_DIR / f"{stem}@2x.webp", "WEBP", quality=82, method=6)
        cell.resize((128, 128), Image.LANCZOS).save(OUT_DIR / f"{stem}.webp", "WEBP", quality=85, method=6)
        written += 1

    manifest = {
        "note": "Generated by scripts/item-icons.py from the game's Core and its baked icon atlas; do not edit.",
        "bases": bases,
        "uniques": uniques,
    }
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(
        f"{written} icons; {sum('icon' in e for e in bases.values())} of {len(bases)} bases and "
        f"{len(uniques)} of {len(names['uniques'])} uniques have their own"
    )
    for line in missing:
        print(f"no icon: {line}", file=sys.stderr)


if __name__ == "__main__":
    main()
