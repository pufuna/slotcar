"""Make the lower voice from the two 24 kHz mono PCM masters, before Opus.

Run in trainer with python tools/bake_judge.py <directory-with-open.wav-and-opus.wav>.
Requires numpy, scipy, praat-parselmouth and ffmpeg with libopus. Never stretch
the calls: the announcer reserves short, fixed windows before the green light.
"""

from pathlib import Path
import base64
import json
import subprocess
import sys

import numpy as np
import parselmouth as pm
from parselmouth.praat import call
from scipy.io import wavfile
from scipy.interpolate import PchipInterpolator

HZ = 24000


def f0(x):
    pitch = pm.Sound(x, HZ).to_pitch_ac(pitch_floor=60, pitch_ceiling=315)
    f = pitch.selected_array['frequency']
    return f[f > 0]


# Landmarks within the three Russian takes. Shape the stress in the
# original pitch tier, before the one overlap-add pass. The times of
# the consonants, the green signal and the end of the clip stay fixed.
def delivery(key, take, duration, times):
    # Each contour is relative to the low voice, in semitones. A short
    # projected call carries its energy up front. Avoid an identical
    # downward slide at the end of every take.
    if key in ('start', 'finish', 'stop'):
        position = (times - times[0]) / (times[-1] - times[0])
        steps = {
            'start': [(1.0, 1.9, .8, -.9, -1.1), (1.8, 1.3, .1, -1.4, -1.6), (.1, 1.2, 1.5, .2, -.8)],
            'finish': [(1., 1.55, .4, -.7, -1.), (-.2, .8, .2, -1., -.8), (.9, .6, -.4, -.6, .2)],
            'stop': [(.7, 1., .3, -.9, -.6), (1., .4, -.5, -1.1, -.4), (-.4, .3, .7, .1, -.5)]
        }[key][take]
        return PchipInterpolator([0, .23, .48, .8, 1], steps)(position)
    if key in ('over', 'under', 'pile', 'sensors', 'pilots'):
        # "Стоп" has its own vowel at the start of these two-part calls.
        return PchipInterpolator([0, .15, .235, .38, .52, duration],
                                 [(0, .4, .9, -.7, 0, 0), (0, 1., .3, -.9, 0, 0),
                                  (0, -.2, .65, .1, 0, 0)][take])(times)
    if key == 'ready' or key.startswith('marshal'):
        # Centre the lift on the stressed vowel (кра́сная vs фиоле́товая).
        stress = {'ready': .37, 'marshal1': .17, 'marshal2': .27, 'marshal3': .34,
                  'marshal4': .20, 'marshal5': .24, 'marshal6': .21,
                  'marshal7': .35, 'marshal8': .24, 'marshals': .20}[key]
        steps = [(.15, .8, -.5, .45, .6), (-.55, -.25, .6, 1.3, 1.),
                 (.75, 1.05, .25, -.2, .2)][take]
        return PchipInterpolator([0, stress, stress + .21, .74, 1], steps)(times / duration)
    if key in ('last', 'ten'):
        return PchipInterpolator([0, .26, .52, .73, .9, 1],
                                 [(-.4, .35, -.45, 1.55, .85, 0), (.1, -.6, -.4, .9, .45, 0),
                                  (-.7, .45, -.25, 1.2, .2, 0)][take])(times / duration)
    if key in LANE_STRESS:
        # "Смена. Первая дорожка." Reset at the pause and land on the
        # ordinal, whose stressed vowel moves by up to a quarter second.
        accent = LANE_STRESS[key][take]
        steps = [(-.6, -.2, -1.3, .45, -.8, .2, -.55, 0),
                 (.15, .55, -.95, -.45, -1.55, .4, -.35, 0),
                 (-1.35, -.55, -.35, .9, -.35, -.6, -1., 0)][take]
        return PchipInterpolator([0, .13, .26, accent, .59, .73, .86, 1], steps)(times / duration)
    if key in ('practiceEnd', 'trialEnd', 'runEnd', 'qualEnd'):
        # Separate the subject from the verdict. The accent comes earlier
        # in "окончена" than in "завершена" and the last vowel is creaky.
        head, end = {'practiceEnd': (.27, .61), 'trialEnd': (.40, .68),
                     'runEnd': (.18, .77), 'qualEnd': (.35, .80)}[key]
        steps = [(-1., -.75, -1.35, .85, -.6, 0),
                 (-.45, .2, -1.55, .15, -1., 0),
                 (-.8, -1.2, -.55, 1.15, -.3, 0)][take]
        return PchipInterpolator([0, head, end - .13, end, .92, 1], steps)(times / duration)
    # The short calls have no "Смена" pause. Carry the main stress
    # through the word without lifting the weak last syllable.
    accent = {'practice': .45, 'trial': .63, 'quali': .5, 'change': .58, 'session': .49}.get(key)
    if accent is None:
        return None
    steps = [(-1.3, -.9, -1.6, .35, -1.05, 0),
             (-.45, .25, -1., .85, -.85, 0),
             (-.8, -1.55, -.55, -.35, -1.45, 0)][take]
    return PchipInterpolator([0, .12, accent - .16, accent, .82, 1], steps)(times / duration)


# Per-take locations on the uncompressed masters (fractions of the line).
LANE_STRESS = {
    'lane1': (.35, .39, .37), 'lane2': (.48, .48, .50),
    'lane3': (.40, .40, .39), 'lane4': (.42, .43, .43),
    'lane5': (.33, .34, .34), 'lane6': (.48, .48, .48),
    'lane7': (.49, .49, .46), 'lane8': (.46, .46, .46)
}


def emphasis(key, take, y):
    # Reduce masking of the last word by the motors. Preserve the
    # contrast between syllables and normalise each complete line below.
    shapes = {
        'practice': [(0, -1.5), (.25, -.9), (.45, 1), (.67, .6), (1, 0)],
        'trial': [(0, -2.2), (.14, -2.2), (.37, .1), (.63, 2.8), (.82, 1), (1, 0)],
        'quali': [(0, -.85), (.21, -.6), (.48, .4), (.71, 1.25), (1, 0)],
        'session': [(0, -.6), (.14, -1), (.48, 1.3), (.72, .6), (1, 0)],
        'change': [(0, .4), (.22, .3), (.4, -1.5), (.58, 1.5), (.73, .3), (1, 0)],
        'practiceEnd': [(0, -.9), (.28, 0), (.46, -2), (.61, 2), (.8, 1.3), (1, 0)],
        'trialEnd': [(0, -2), (.12, -2), (.39, 1), (.54, -1), (.68, 2.2), (.87, 1), (1, 0)],
        'runEnd': [(0, -2), (.07, -2), (.18, 1), (.38, -.4), (.65, 1.75), (.8, 2), (1, 0)],
        'qualEnd': [(0, -1), (.14, -1), (.35, -1.8), (.58, .6), (.8, 2.7), (1, .2)],
        'last': [(0, -2), (.09, -2), (.28, 1), (.53, 0), (.72, 3), (1, 1)],
        'ten': [(0, 0), (.16, -.9), (.45, 0), (.71, 2.4), (1, .6)],
        'marshal1': [(0, -.6), (.2, -.6), (.51, 2.2), (.75, 1), (1, 0)],
        'marshal4': [(0, -1), (.09, -1), (.22, 1.7), (.63, .8), (1, 0)],
        'marshal7': [(0, 0), (.17, -1.4), (.35, 2.1), (.61, .8), (1, 0)]
    }
    if key in LANE_STRESS:
        accent = LANE_STRESS[key][take]
        shapes[key] = [(0, -.7), (.22, -.7), (accent, 2), (.55, 1), (.63, -1.8),
                       (.73, .25), (.88, .2), (1, 0)]
    if key in shapes:
        db = PchipInterpolator(*zip(*shapes[key]))(np.linspace(0, 1, len(y)))
        y *= 10 ** (db / 20)


# End of "Смена" on each take in milliseconds, before the next
# consonant. In "восьмая" the voiced transition has no silence.
BOUNDARY = {
    'lane1': (383, 420, 374), 'lane2': (434, 444, 410),
    'lane3': (423, 463, 412), 'lane4': (395, 400, 423),
    'lane5': (375, 414, 383), 'lane6': (395, 408, 424),
    'lane7': (431, 448, 394), 'lane8': (407, 405, 380)
}


def lane_pause(y, key, take):
    # Shorten just the first word with waveform-matched overlaps.
    # Move the remaining words as a unit without resampling them.
    end = round(BOUNDARY[key][take] * HZ / 1000)
    head = y[:end].copy()
    size = round(.023 * HZ)
    fade = .5 - .5 * np.cos(np.linspace(0, np.pi, size))
    for pos in (.848, .465):
        i = round(pos * end) - size
        a = head[i:i+size]
        candidates = np.lib.stride_tricks.sliding_window_view(head[i:], size)
        lo, hi = round(.012 * HZ), round(.022 * HZ)
        b = candidates[lo:hi]
        match = (b @ a) / (np.dot(a, a) + np.einsum('ij,ij->i', b, b) + 1e-12)
        cut = lo + int(np.argmax(match))
        head = np.concatenate((head[:i], a + (head[i+cut:i+cut+size] - a) * fade, head[i+cut+size:]))
    f = round(.009 * HZ)
    ramp = .5 - .5 * np.cos(np.linspace(0, np.pi, f))
    head[-f:] *= ramp[::-1]
    y[:len(head)] = head
    y[len(head):end] = 0
    # Move up to 50 ms of trailing silence into the pause. Leave
    # at least 29 ms after the last peak above -40 dBFS to allow
    # for the 14 ms fade applied at playback.
    quiet = len(y) - 1 - np.flatnonzero(np.abs(y) > .01)[-1]
    extra = max(0, min(round(.05 * HZ), quiet - round(.029 * HZ)))
    if extra:
        y[end+extra:] = y[end:-extra].copy()
        y[end:end+extra] = 0
    y[end+extra:end+extra+f] *= ramp
    y[-f:] *= ramp[::-1]


def lower(x, key, take):
    pad = round(.08 * HZ)
    sound = pm.Sound(np.pad(x, pad), HZ)
    edit = call(sound, 'To Manipulation', .008, 65, 315)
    tier = call(edit, 'Extract pitch tier')
    count = call(tier, 'Get number of points')
    hz = np.array([call(tier, 'Get value at index', i + 1) for i in range(count)])
    times = np.array([call(tier, 'Get time from index', i + 1) for i in range(count)])
    scale = np.interp(np.median(hz), [108, 132, 155], [.956, .91, .891])
    steps = delivery(key, take, len(x) / HZ, times - pad / HZ)
    if steps is None:
        call(tier, 'Multiply frequencies', 0, sound.duration, scale)
    else:
        # Leave creaky low endings and isolated octave errors alone.
        weight = np.interp(hz * scale, [63, 80, 148, 181], [0, 1, 1, 0])
        contour = hz * scale * 2 ** (steps * weight / 12)
        call(tier, 'Remove points between', 0, sound.duration)
        for t, f in zip(times, contour):
            call(tier, 'Add point', t, f)
    call([tier, edit], 'Replace pitch tier')
    y = call(edit, 'Get resynthesis (overlap-add)').values[0, pad:-pad].copy()
    # Praat can move noise between adjacent unvoiced intervals. Retain the
    # original attacks, fricatives and pauses outside the voiced regions.
    centres = np.rint(times * HZ).astype(int) - pad
    edges = np.zeros(len(x) + 1)
    np.add.at(edges, np.clip(centres - 300, 0, len(x)), 1)
    np.add.at(edges, np.clip(centres + 300, 0, len(x)), -1)
    voiced = (np.cumsum(edges[:-1]) > 0).astype(float)
    window = np.hanning(337)
    weight = np.convolve(voiced, window / window.sum(), mode='same')
    y = x + (y - x) * weight
    emphasis(key, take, y)
    if key in LANE_STRESS:
        lane_pause(y, key, take)
    y *= np.linalg.norm(x) / np.linalg.norm(y)
    return y


def encode(pcm, path):
    wavfile.write(path, HZ, np.rint(pcm * 32768).astype('<i2'))
    ogg = path.with_suffix('.ogg')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(path),
                    '-c:a', 'libopus', '-b:a', '56k', '-application', 'audio',
                    '-vbr', 'on', '-map_metadata', '-1', str(ogg)], check=True)
    return base64.b64encode(ogg.read_bytes()).decode('ascii')


def main(folder):
    bank = json.loads(Path('referee-ru.json').read_text())
    out, before, after = {}, [], []
    for name in ['open', 'opus']:
        sr, master = wavfile.read(folder / (name + '.wav'))
        assert sr == HZ and master.ndim == 1 and master.dtype == np.int16
        data = master.astype(float) / 32768
        for key, (start, duration, _) in bank['cues'].items():
            for n, (at, length) in enumerate([(start, duration), *bank['takes'][key]]):
                if (at < bank['split']) != (name == 'open'):
                    continue
                i = round((at if name == 'open' else at - bank['split']) * HZ)
                region = slice(i, i + round(length * HZ))
                x = data[region]
                y = lower(x, key, n)
                a, b = f0(x), f0(y)
                before.extend(a)
                after.extend(b)
                peak = np.max(np.abs(y))
                print(key, n, len(x), round(np.median(a), 1), round(np.median(b), 1),
                      round(peak, 3), round(len(b) / len(a), 3))
                assert len(y) == len(x) == round(length * HZ) and peak < .99, key
                data[region] = y
        out[name] = encode(data, folder / ('low-' + name + '.wav'))
    print('Pitch percentiles', np.percentile(before, [10, 50, 90]), np.percentile(after, [10, 50, 90]))
    Path('referee-low.json').write_text(json.dumps(out, indent=1) + '\n')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
