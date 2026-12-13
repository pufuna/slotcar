"""Pure report encoder. The PC calibrates the usable part of the trigger."""
import struct

# GPIO: zero-based USB button, except for the two local choke keys
KEYS = {15: 0, 16: 1, 17: 9, 18: 2, 19: 3, 20: 23, 21: 24,
        22: 8, 26: 10, 27: 4, 28: 5}


class Controller:
    def __init__(self):
        self.step = 0
        self.last = self.stable = self.count = 0

    def report(self, sample, pressed):
        # Four consecutive scans per transition. Buttons 13/14 work on edges.
        self.count = min(4, self.count + 1) if self.last == pressed else 1
        self.last = pressed
        if self.count == 4:
            new = pressed & ~self.stable
            self.stable = pressed
            if (pressed & (3 << 13)) != 3 << 13:
                self.step = min(6, max(0, self.step + ((new >> 14) & 1) - ((new >> 13) & 1)))
        bits = (1 << (16 + self.step)) | (1 << 25)
        for pin, button in KEYS.items():
            if self.stable & (1 << pin):
                bits |= 1 << button
        # Both endpoints of the signed HID logical range are valid.
        axes = [round(sample[i] * (65534 / 1023)) - 32767 for i in (4, 5, 0, 1, 2, 3)]
        return struct.pack('<hhhhhhI', *axes, bits)
