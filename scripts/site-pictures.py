"""
The website's own pictures: the home page's art, the act pictures, the screenshots, the link preview and the icons.

Everything comes from the game: its captures (no picture is painted or edited beyond a crop, a mirror and a darker left
side under the logo), its title logo and its Play Store icon. Written into apps/web/public:

    img/home/hero-<w>.webp      the home page's top picture, 800, 1200 and 1600 px wide (2:1)
    img/home/act-<n>-<w>.webp   one picture an act, 480 and 960 px wide (16:9)
    img/shots/<name>-<w>.webp   the Play Store's screenshots, 480, 960 and 1600 px wide (16:9)
    img/share.jpg               the link preview, 1200x630 (Open Graph, Twitter)
    favicon.ico                 16, 32 and 48 px
    icon-<n>.png                48, 96, 192 and 512 px, apple-touch-icon.png (180) and icon-maskable-512.png

The icons keep their names: Google wants a favicon at an address that does not change.

    python3 scripts/site-pictures.py --stills ~/ai/m5-scratch/store160/stills_nohud --game ~/repos/bloodline-docs

Needs Pillow with WebP, and numpy.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

PUBLIC = Path(__file__).resolve().parent.parent / "apps/web/public"
GOLD = (232, 200, 140)

# (still, left, top, width) of the crop, in the still's own pixels; mirrored first when `mirror`.
SHARE = ("1_dragon_a.jpg", 300, 0, 2100, True)
HERO = ("1_dragon_a.jpg", 100, 20, 2300, True)

ACTS = {
    1: "2_kriso_b.jpg",
    2: "4_cantor_a.jpg",
    3: "3_lucan_a.jpg",
    4: "3_king_a.jpg",
    5: "1_dragon_c.jpg",
    6: "5_storm_a.jpg",  # after the story
}

SHOTS = {
    "bound-dragon": "01-bound-dragon.jpg",
    "storm-and-frost": "02-storm-and-frost.jpg",
    "kriso-gravelord": "03-kriso-gravelord.jpg",
    "nave-saints": "04-nave-saints-fight.jpg",
    "lucan-on-the-ice": "05-lucan-on-the-ice.jpg",
    "forked-lance": "06-huntress-forked-lance.jpg",
    "loot-great-hall": "07-loot-great-hall.jpg",
    "town-ashfall": "08-town-ashfall.jpg",
}


def crop(path, x, y, width, mirror, out_w, out_h):
    im = Image.open(path).convert("RGB")
    if mirror:
        im = ImageOps.mirror(im)
    height = round(width * out_h / out_w)
    assert x + width <= im.width and y + height <= im.height, (path, im.size, x, y, width, height)
    return im.crop((x, y, x + width, y + height)).resize((out_w, out_h), Image.LANCZOS)


def darken_left(im, reach, depth):
    a = np.asarray(im).astype(np.float32)
    xx = np.mgrid[0 : a.shape[0], 0 : a.shape[1]][1]
    left = np.clip((im.width * reach - xx) / (im.width * reach), 0, 1) ** 0.8 * depth
    a *= (1 - left)[..., None] * 1.12
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def with_logo(im, logo, width, x, y, line, font, size):
    logo = logo.resize((width, round(logo.height * width / logo.width)), Image.LANCZOS)
    im = im.convert("RGBA")
    shade = Image.new("RGBA", im.size, (0, 0, 0, 0))
    alpha = Image.new("RGBA", logo.size, (0, 0, 0, 0))
    alpha.putalpha(logo.getchannel("A").point(lambda p: int(p * 0.8)))
    shade.paste(alpha, (x + 4, y + 6), alpha)
    im.alpha_composite(shade.filter(ImageFilter.GaussianBlur(8)))
    im.alpha_composite(logo, (x, y))
    if line is not None:
        f = ImageFont.truetype(str(font), size)
        at = (x + width // 2, y + logo.height + size)
        ImageDraw.Draw(im).text((at[0] + 1, at[1] + 2), line, font=f, fill=(0, 0, 0, 230), anchor="mm")
        ImageDraw.Draw(im).text(at, line, font=f, fill=GOLD + (255,), anchor="mm")
    return im.convert("RGB")


def webp(im, path, quality=80):
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, quality=quality, method=6)
    print(path.relative_to(PUBLIC), im.size, path.stat().st_size)


def pictures(stills, game):
    brand = game / "game/Assets/Gravoth/Game/Resources/Gravoth/Brand/TitleLogo.png"
    logo = Image.open(brand).convert("RGBA")
    logo = logo.crop(logo.getbbox())
    font = game / "game/Assets/Gravoth/Art/UI/Fonts/Cinzel-Bold.ttf"

    src, x, y, w, mirror = SHARE
    share = darken_left(crop(stills / src, x, y, w, mirror, 1200, 630), 0.62, 0.85)
    share = with_logo(share, logo, 520, 56, 180, "A dark-fantasy action RPG for Android", font, 23)
    (PUBLIC / "img").mkdir(parents=True, exist_ok=True)
    share.save(PUBLIC / "img/share.jpg", quality=86, optimize=True, progressive=True)
    print("img/share.jpg", share.size, (PUBLIC / "img/share.jpg").stat().st_size)

    src, x, y, w, mirror = HERO
    hero = darken_left(crop(stills / src, x, y, w, mirror, 1600, 800), 0.6, 0.8)
    hero = with_logo(hero, logo, 640, 80, 250, None, font, 0)
    for width in (800, 1200, 1600):
        webp(hero.resize((width, width // 2), Image.LANCZOS), PUBLIC / f"img/home/hero-{width}.webp")

    for act, name in ACTS.items():
        im = Image.open(stills / name).convert("RGB")
        for width in (480, 960):
            webp(im.resize((width, width * 9 // 16), Image.LANCZOS), PUBLIC / f"img/home/act-{act}-{width}.webp", 78)

    shots = game / "store/graphics/screenshots-v0160"
    for name, file in SHOTS.items():
        im = Image.open(shots / file).convert("RGB")
        for width in (480, 960, 1600):
            webp(im.resize((width, width * 9 // 16), Image.LANCZOS), PUBLIC / f"img/shots/{name}-{width}.webp", 78)


def icons(game):
    icon = Image.open(game / "store/graphics/icon-512.png").convert("RGB")
    # Under 100 px only the crown and the eyes can be read, so the small ones are cut closer.
    close = icon.crop((96, 4, 416, 324))
    for size in (192, 512):
        icon.resize((size, size), Image.LANCZOS).save(PUBLIC / f"icon-{size}.png", optimize=True)
    icon.resize((180, 180), Image.LANCZOS).save(PUBLIC / "apple-touch-icon.png", optimize=True)
    # A maskable icon keeps its subject inside the middle 80%: the icon a fifth smaller, feathered into its own blur.
    mask = icon.filter(ImageFilter.GaussianBlur(48))
    inner = icon.resize((430, 430), Image.LANCZOS)
    feather = Image.new("L", inner.size, 0)
    ImageDraw.Draw(feather).rectangle((26, 26, 403, 430), fill=255)
    feather = feather.filter(ImageFilter.GaussianBlur(12))
    mask.paste(inner, (41, 60), feather)
    mask.save(PUBLIC / "icon-maskable-512.png", optimize=True)
    small = {}
    for size in (16, 32, 48, 96):
        im = close.resize((size, size), Image.LANCZOS)
        a = np.asarray(im).astype(np.float32) / 255
        a = a ** (0.72 if size < 48 else 0.85)  # lifted, or a tab shows a black square
        small[size] = Image.fromarray((a * 255).clip(0, 255).astype(np.uint8))
    for size in (48, 96):
        small[size].save(PUBLIC / f"icon-{size}.png", optimize=True)
    small[48].save(PUBLIC / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=[small[16], small[32]])
    print("icons written")


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--stills", type=Path, required=True, help="the store captures without the interface, 2400x1350")
    args.add_argument("--game", type=Path, required=True, help="a checkout of the game's repository")
    given = args.parse_args()
    pictures(given.stills, given.game)
    icons(given.game)
