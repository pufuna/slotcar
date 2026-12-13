"""No additional CircuitPython libraries needed. Copy boot.py last, then power cycle."""
import board
import busio
import digitalio
import time
import usb_hid
from controls import Controller, KEYS

STICK = False  # True only after wiring the optional analog XY stick
spi = busio.SPI(board.GP2, MOSI=board.GP3, MISO=board.GP4)
while not spi.try_lock():
    pass
spi.configure(baudrate=500000, polarity=0, phase=0)


def output(pin, value):
    obj = digitalio.DigitalInOut(getattr(board, 'GP' + str(pin)))
    obj.switch_to_output(value=value)
    return obj


cs = output(5, True)
leds = [output(n, n == 6) for n in range(6, 13)]
keys = {}
for pin in [13, 14] + list(KEYS):
    key = digitalio.DigitalInOut(getattr(board, 'GP' + str(pin)))
    key.switch_to_input(pull=digitalio.Pull.UP)
    keys[pin] = key
tx = bytearray((1, 128, 0))
rx = bytearray(3)


def read(channel):
    tx[1] = (8 + channel) << 4
    cs.value = False
    try:
        spi.write_readinto(tx, rx)
    finally:
        cs.value = True
    return ((rx[1] & 3) << 8) | rx[2]


hid = next(d for d in usb_hid.devices if d.usage_page == 1 and d.usage == 5)
ctrl = Controller()
values = [511.5] * 6
first = True
while True:
    for i in range(6 if STICK else 4):
        raw = read(i)
        values[i] = raw if first else values[i] + (.68 if i == 0 else .22) * (raw - values[i])
    first = False
    mask = 0
    for pin, key in keys.items():
        if not key.value:
            mask |= 1 << pin
    data = ctrl.report(values, mask)
    for i, led in enumerate(leds):
        led.value = ctrl.step == i
    try:
        hid.send_report(data)
    except OSError:
        time.sleep(.05)
    time.sleep(.002)
