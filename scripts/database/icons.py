"""
The game's own icons for the website's game database: one per skill and support in the lists scripts/database/Program.cs
wrote, as apps/web/public/img/database/<skills|supports>/<id>-<64|128>.webp. scripts/database.sh runs it.

    python3 -I scripts/database/icons.py <the game's Art/UI/Icons> <the lists' folder> <the pictures' folder>

The names are those of the game's screens (Gravoth.Game.UI.UiTheme.SkillIconId, SkillPanel): `skill_<key>`, the potions
their own, `support_<id>`. A support without a picture shows there as the support stone in its category's tint
(SupportRow.CategoryTint), so it does here. Needs Pillow with WebP.
"""

import json
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageChops

SIZES = (64, 128)
POTIONS = {"potion_health": "life_flask", "potion_mana": "potion_mana", "potion_compound": "potion_compound"}
# SupportCategory in the enum's order, and the six tints it goes through again and again.
CATEGORIES = ("Area", "Damage", "Speed", "Pierce", "Projectiles", "Range", "Ailment", "Resource", "Sustain", "Echo", "Rhythm", "Cooldown")
TINTS = ((255, 184, 115), (255, 128, 115), (153, 255, 179), (166, 204, 255), (255, 235, 140), (217, 179, 255))


def picture(icons: Path, kind: str, entry: dict) -> Image.Image:
    key = entry["id"]
    name = f"support_{key}" if kind == "supports" else POTIONS.get(key, f"skill_{key}")
    file = icons / f"{name}.png"
    if file.exists():
        return Image.open(file).convert("RGBA")
    if kind == "skills":
        raise SystemExit(f"the game has no icon {name}.png")
    print(f"{entry['name']} has no icon in the game: the support stone in its tint")
    stone = Image.open(icons / "stone_support.png").convert("RGBA")
    tint = TINTS[CATEGORIES.index(entry["category"]) % len(TINTS)]
    return ImageChops.multiply(stone, Image.new("RGBA", stone.size, (*tint, 255)))


def main() -> None:
    icons, lists, out = (Path(arg) for arg in sys.argv[1:4])
    addresses = json.loads((lists / "addresses.json").read_text(encoding="utf-8"))
    for kind in ("skills", "supports"):
        folder = out / kind
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)
        for entry in json.loads((lists / f"{kind}.json").read_text(encoding="utf-8"))[kind]:
            image = picture(icons, kind, entry)
            for size in SIZES:
                small = image if image.size == (size, size) else image.resize((size, size), Image.Resampling.LANCZOS)
                small.save(folder / f"{addresses.get(entry['id'], entry['id'].replace('_', '-'))}-{size}.webp", "WEBP", quality=82, method=6)


main()
