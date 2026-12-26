"""Feed the game's optional Electron check from the real Pico encoder."""
import json

from CIRCUITPY.controls import Controller


controller = Controller()


def sample(trigger, *pins):
    mask = sum(1 << pin for pin in pins)
    # The firmware requires four consecutive scans to debounce a switch.
    for _ in range(4):
        packet = controller.report([trigger, 512, 665, 1023, 512, 512], mask)
    return packet.hex()


print(json.dumps({
    "rest": sample(819),
    "mid": sample(520),
    "full": sample(236),
    "soft": sample(520, 21),
    "chokeUp": sample(819, 14),
    "config": sample(819, 20, 21),
    "chokeDown": sample(819, 13),
    "release": sample(819),
    "turbo": sample(236, 20),
    "pause": sample(819, 17)
}))
