"""Copy unmodified files from the supplied Ninja Adventure archive and record their origins."""
from pathlib import Path
from zipfile import ZipFile
import json, hashlib
root = Path(__file__).resolve().parents[1]
out = root / "assets/floor2"
out.mkdir(exist_ok=True)
paths = {
    "kunai": "Items/Projectile/Kunai", "katana": "Items/Weapons/Katana/Sprite",
    "caltrop": "Items/Projectile/Caltrop", "mapGuide": "Items/Scroll/Scroll",
    "riftling": "Actor/Monster/Spirit2/SpriteSheet", "bigChest": "Items/Treasure/BigTreasureChest",
    "cartographer": "Actor/Boss/TenguBlue/Idle", "cartHit": "Actor/Boss/TenguBlue/Hit",
    "cartCast": "Actor/Boss/TenguBlue/Attack", "drift": "FX/Particle/Snow",
    "burst": "FX/Elemental/RockSpike/SpriteSheet",
    "blade": "Actor/CharacterAnimated/Weapon/Katana",
    "attack": "Actor/CharacterAnimated/NinjaGreen/Separate/Attack",
    "sword": "Audio/Sounds/Whoosh & Slash/Sword2",
    "gem": "Items/Resource/GemPurple",
    "i21": "Items/Scroll/ScrollRock", "i22": "Items/Scroll/ScrollFire",
    "i23": "Items/Scroll/ScrollPlant", "i24": "Items/Scroll/ScrollIce",
}
manifest = {}
pack = "Ninja Adventure - Asset Pack"
with ZipFile(root.parent / (pack + ".zip")) as archive:
    for key, path in paths.items():
        ext = ".wav" if key == "sword" else ".png"
        name = f"{pack}/{path}{ext}"
        data = archive.read(name)
        (out / (key + ext)).write_bytes(data)
        manifest[key] = dict(source=name, sha256=hashlib.sha256(data).hexdigest())
(out / "provenance.json").write_text(json.dumps(manifest, indent=2) + "\n")
