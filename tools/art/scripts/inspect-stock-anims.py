"""Read-only report of stock stacks and shared character scenes. Does not save blends."""

import json
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[3]


def report_file(relative: str) -> dict[str, object]:
    path = ROOT / "assets" / "source" / relative
    bpy.ops.wm.open_mainfile(filepath=str(path))
    scenes = []

    for scene in bpy.data.scenes:
        objects = []

        for obj in scene.objects:
            action = None

            if obj.animation_data is not None and obj.animation_data.action is not None:
                action = obj.animation_data.action.name

            objects.append(
                {
                    "name": obj.name,
                    "type": obj.type,
                    "parent": None if obj.parent is None else obj.parent.name,
                    "action": action,
                }
            )

        scenes.append({"name": scene.name, "objects": objects})

    actions = []

    for action in bpy.data.actions:
        actions.append(
            {
                "name": action.name,
                "range": [float(action.frame_range[0]), float(action.frame_range[1])],
            }
        )

    return {"file": relative, "scenes": scenes, "actions": actions}


def main() -> None:
    files = [
        "resources/stacks/log-stack/log-stack.blend",
        "characters/animations/common/enter-building.blend",
        "characters/animations/common/exit-building.blend",
        "characters/animations/common/pick-up.blend",
        "characters/animations/common/put-down.blend",
        "buildings/houses/house.blend",
    ]
    print("INSPECT_START")
    print(json.dumps([report_file(item) for item in files]))
    print("INSPECT_END")


if __name__ == "__main__":
    main()
