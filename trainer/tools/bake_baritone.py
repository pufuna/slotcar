"""Generate the optional Russian baritone bank offline.

Run from trainer with python tools/bake_baritone.py path/to/ru_RU-dmitri-medium.onnx
and the matching .onnx.json beside it. Needs piper-tts, numpy, scipy,
onnxruntime, praat-parselmouth and ffmpeg with libopus. The game ships
only the resulting compressed audio, not the model or the synthesizer.
"""
from pathlib import Path
import json
import sys
import tempfile

import numpy as np
import onnxruntime as rt
from piper_tts import PiperVoice
from piper_tts.config import SynthesisConfig, PiperConfig
from scipy.signal import butter, sosfilt, resample_poly
import parselmouth as pm
from parselmouth.praat import call

from bake_judge import HZ, encode

INCIDENTS = {'pile', 'over', 'under', 'sensors', 'pilots'}
SOURCE_HZ = 22050

# These are Piper/eSpeak symbols for this speaker. Hold the tap before
# a consonant, separate 'с' and soft 'л', and keep the last vowel audible.
PRONUNCIATION = {
    'Маршалы!': 'mˈɑrrʃʌɭy,',
    'Чёрная!': 'tʃʲˈɵrrrnʌja!',
    'Последний круг!': 'pʌslʲˈednʲij krˈuk!'
}


def speaker(model):
    rt.disable_telemetry_events()
    rt.set_seed(233)
    opts = rt.SessionOptions()
    opts.intra_op_num_threads = 2
    opts.inter_op_num_threads = 1
    session = rt.InferenceSession(str(model), sess_options=opts, providers=['CPUExecutionProvider'])
    config = PiperConfig.from_dict(json.loads(Path(str(model)+'.json').read_text()))
    assert config.sample_rate == SOURCE_HZ
    return PiperVoice(session, config)


def parts(key, line, take, size):
    # Speak directions separately so Piper doesn't guess the pause,
    # particularly before a lane number. Budget the gap in samples.
    if key in ('practiceEnd', 'trialEnd'):
        # Keep the trailing "а" and the first vowel of "окончена" separate.
        subject, verdict = line.rsplit(' ', 1)
        pause = round(HZ * (.029, .040, .023)[take])
        left = round((size-pause) * (.505 if key == 'practiceEnd' else .577))
        return [(subject + '.', left), (None, pause), (verdict.capitalize(), size-left-pause)]
    if key.startswith('lane') or key in INCIDENTS:
        start, rest = line.split(' ', 1)
        pause = round(HZ * (.073, .093, .064)[take])
        left = round(HZ * ((.425, .444, .412) if key in INCIDENTS else (.451, .462, .445))[take])
        return [(start.rstrip('.,') + ('!' if key in INCIDENTS else '.'), left),
                (None, pause), (rest.capitalize(), size - left - pause)]
    return [(line, size)]


def synth(voice, text, take, size):
    # Fit the spoken material by controlling phoneme duration in the model.
    # Avoid cutting consonants to fit a fixed game clock.
    sounds = list(PRONUNCIATION[text]) if text in PRONUNCIATION else voice.phonemize(text)[0]
    ids = voice.phonemes_to_ids(sounds)
    length = (.97, 1., .94)[take]
    shift = (.908, .921, .895)[take]
    best = None
    target = size - round(HZ * (.025, .014, .038)[take])
    for attempt in range(5):
        cfg = SynthesisConfig(length_scale=length, noise_scale=(.39, .475, .435)[take],
                              noise_w_scale=(.24, .33, .29)[take])
        x = voice.phoneme_ids_to_audio(ids, cfg)
        x = sosfilt(butter(2, [80, 9800], fs=SOURCE_HZ, btype='bandpass', output='sos'), x)
        active = np.flatnonzero(abs(x) > .005 * max(abs(x)))
        x = x[max(0, active[0]-290):active[-1]+710]
        ideal = len(x) * HZ / (SOURCE_HZ * target)
        score = abs(np.log(ideal / shift))
        if best is None or score < best[0]:
            best = (score, x, ideal)
        if score < .035:
            break
        length *= np.clip(shift / ideal, .73, 1.33) ** 1.13
    score, x, ideal = best
    # Lower the vocal tract resonances slightly. Only the voiced regions
    # get the separate pitch edit below, to keep 'ф', 'ш' and 'с' distinct.
    ratio = max(len(x) * HZ / (SOURCE_HZ * (size - 12)), min(ideal, shift*1.012), shift*.972)
    x = resample_poly(x, 1600, int(np.ceil(1470 * ratio)))
    assert len(x) <= size
    x[:100] *= np.linspace(0, 1, 100)
    x[-260:] *= np.linspace(1, 0, 260)
    return x, ratio


def inflect(x, key, take, second):
    pad = round(.08 * HZ)
    source = np.pad(x, pad)
    sound = pm.Sound(source, HZ)
    edit = call(sound, 'To Manipulation', .007, 78, 340)
    tier = call(edit, 'Extract pitch tier')
    indices = range(1, call(tier, 'Get number of points')+1)
    times = np.array([call(tier, 'Get time from index', i) for i in indices])
    f = np.array([call(tier, 'Get value at index', i) for i in indices])
    # Keep the original inflection and some natural variation in register.
    # A stop and a location are distinct calls, as are a change and number.
    mean = np.median(f)
    base = (108, 116, 102)[take] + .23 * (mean - 174)
    if key in ('ready', 'start', 'stop', 'finish') or key.startswith('marshal'):
        base += 6
    if key in INCIDENTS:
        base += 2 if second else 9
    if key.startswith('lane') and second:
        base += 4
    pos = (times - times[0]) / (times[-1] - times[0])
    curve = [(0, 1., 0, -.55), (.45, .05, -.7, .35), (-.55, .4, .75, -.15)][take]
    if key in ('last', 'ten'):
        curve = (0, -.4, 1.7, .15)
    pitch = f * (base / mean) * 2 ** (np.interp(pos, [0, .28, .71, 1], curve) / 12)
    call(tier, 'Remove points between', 0, sound.duration)
    mask = np.zeros(len(source))
    for t, hz in zip(times, pitch):
        call(tier, 'Add point', t, np.clip(hz, 72, 185))
        at = round(t * HZ)
        mask[at-330:at+330] = 1
    call([tier, edit], 'Replace pitch tier')
    shifted = call(edit, 'Get resynthesis (overlap-add)').values[0]
    win = np.hanning(361)
    y = source + (shifted-source) * np.convolve(mask, win/win.sum(), 'same')
    return y[pad:-pad].copy()


def line_audio(voice, key, line, take, size):
    out = np.zeros(size)
    start = 0
    for text, n in parts(key, line, take, size):
        if text:
            x, ratio = synth(voice, text, take, n)
            y = inflect(x, key, take, start > 0)
            rms = np.mean(y*y) ** .5
            gain = .232 if start else .215
            out[start:start+len(y)] = .8 * np.tanh(gain * y/rms)
            print(key, take, text, round(ratio, 3), round((n-len(y))/HZ, 3), flush=True)
        start += n
    # A short 'Старт!' has little voiced material. Match the announcement
    # levels without flattening the attack or boosting the motors.
    target = {'ready': .157, 'start': .148, 'stop': .142, 'marshals': .145}.get(key)
    if target:
        out *= min(.883 / max(abs(out)), target / np.mean(out*out)**.5)
    assert .115 < np.mean(out*out)**.5 < .21 and max(abs(out)) < .9
    return out


def bake(model, folder):
    bank = json.loads(Path('referee-ru.json').read_text())
    voice = speaker(model)
    segments = {'open': [], 'opus': []}
    for key, (start, duration, line) in bank['cues'].items():
        for take, (at, length) in enumerate([(start, duration), *bank['takes'][key]]):
            samples = line_audio(voice, key, line, take, round(length * HZ))
            name = 'open' if at < bank['split'] else 'opus'
            offset = at if name == 'open' else at - bank['split']
            segments[name].append((round(offset*HZ), samples))
    out = {}
    for name, entries in segments.items():
        end = max(i+len(x) for i, x in entries)
        n = round(bank['split']*HZ) if name == 'open' else end + 1960
        data = np.zeros(n)
        for i, x in entries:
            assert not data[i:i+len(x)].any()
            data[i:i+len(x)] = x
        out[name] = encode(data, folder / (name+'.wav'))
    Path('referee-baritone.json').write_text(json.dumps(out, indent=1) + '\n')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as output:
        bake(Path(sys.argv[1]), Path(output))
