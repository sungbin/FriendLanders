"""List named empties in the building blends. Does not save them."""

import json
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[3]
FILES = [
    "buildings/lumbercamp/lumbercamp.blend",
    "buildings/sawmill/sawmill.blend",
    "buildings/storage/storage.blend",
    "buildings/farm/farm.blend",
    "buildings/builders-workshop/builders-workshop.blend",
    "buildings/quarry/quarry.blend",
    "buildings/houses/house.blend",
]


def main() -> None:
    found = []

    for relative in FILES:
        path = ROOT / "assets" / "source" / relative

        if not path.exists():
            found.append({"file": relative, "missing": True})
            continue

        bpy.ops.wm.open_mainfile(filepath=str(path))
        empties = [
            {"name": obj.name, "parent": None if obj.parent is None else obj.parent.name}
            for obj in bpy.context.scene.objects
            if obj.type == "EMPTY"
        ]
        found.append({"file": relative, "empties": empties})

    print("SLOTS_START")
    print(json.dumps(found))
    print("SLOTS_END")


if __name__ == "__main__":
    main()
