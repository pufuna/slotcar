"""Run with python3 -B check.py from the controller folder."""
import sys
import struct
sys.path.insert(0, 'CIRCUITPY')
from controls import Controller, KEYS

c = Controller()
values = [0, 1023, 511.5, 0, 1023, 511.5]


def scan(*pins, n=4):
    mask = sum(1 << pin for pin in pins)
    for _ in range(n):
        data = c.report(values, mask)
    assert len(data) == 16
    *axes, bits = struct.unpack('<hhhhhhI', data)
    assert axes == [32767, 0, -32767, 32767, 0, -32767]
    assert bits & (1 << 25)
    assert ((bits >> 16) & 127) == 1 << c.step
    return bits


scan(14, n=3)
scan()
assert c.step == 0
for i in range(10):
    scan(14, n=30)
    assert c.step == min(6, i + 1)
    scan()
scan(13, 14)
assert c.step == 6
scan()
for i in range(10):
    scan(13)
    assert c.step == max(0, 5 - i)
    scan()
for pin, button in KEYS.items():
    assert scan(pin) & (1 << button)
    assert not scan() & (1 << button)
assert scan(20, 21, 17) & 0x1800200 == 0x1800200
print('PASS: 16-byte report, throttle axes, GPIO keys, profiles, stage limits, bounce and hold.')
