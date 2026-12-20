"""Bake linear irradiance in world space. No ray tracing at play time."""
import json
import sys
import numpy as np
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh
from PIL import Image
from scipy.ndimage import gaussian_filter

venue = sys.argv[1] if len(sys.argv) > 1 else 'ufa'
d = json.load(sys.stdin if '--stdin' in sys.argv else open('/tmp/slotcar-'+venue+'.json'))
assert d['id'] == venue and d['lamps']
sx, sz, facing, apron = (d[k] for k in ('sx', 'sz', 'facing', 'apron'))
prefix = '' if venue == 'ufa' else venue+'-'
scene = rtcore_scene.EmbreeScene()
meshes = sorted(d.pop('meshes'), key=lambda m: not m['glass'])
parts = [np.array(m['vertices'], 'f').reshape(-1, 3, 3) for m in meshes]
glass_count = sum(len(p) for m, p in zip(meshes, parts) if m['glass'])
mesh = TriangleMesh(scene, np.concatenate(parts))
road = np.array([[p[k] for k in ['x', 'y', 'z', 'nx', 'nz']] for p in d['road']])
rng = np.random.default_rng(59)

# Art direction: a hazy afternoon. The direction is chosen per hall in
# world axes, not a reconstruction of the building's compass bearing.
sun = d['sun']
assert bool(glass_count) == bool(sun)
print(venue, len(d['lamps']), 'lights,', glass_count//12, 'windows', flush=True)


def norm(x):
    return np.sqrt(np.einsum('ij,ij->i', x, x))


def hemisphere(a, n, samples):
    # A cosine-weighted ray bundle integrates blocked sky and the shorter
    # ambient shadows next to rails, under bridges and against the walls.
    ambient = np.zeros(len(a), 'f')
    sky = np.zeros_like(ambient)
    for _ in range(samples):
        v = rng.standard_normal(a.shape, dtype='f')
        v /= norm(v)[:, None]
        v += n
        v /= norm(v)[:, None]
        t = scene.run(a, v, query='DISTANCE')
        ambient += 1 - np.exp(-1.68*t)
        if sun:
            hit = scene.run(a, v, query='INTERSECT')
            sky += (hit >= 0) & (hit < glass_count)
    return ambient/samples, sky/samples


def lighting(a, n):
    # Stratify over the actual panel array. Solid angle and cosine
    # falloff change with room size. Jitter inside each emitting square.
    lights = np.zeros(len(a), 'f')
    for centre, size in d['lamps']:
        v = np.empty_like(a)
        for k in (0, 2):
            v[:, k] = centre[k] + size[k]*(rng.random(len(a), dtype='f')-.5)
        v[:, 1] = centre[1] - .018
        v -= a
        dist = norm(v)
        v /= dist[:, None]
        visible = scene.run(a, v, query='DISTANCE') > dist
        cosine = np.maximum(0, v @ n)
        lights += size[0]*size[2] * cosine * np.maximum(0, v[:, 1]) * visible / (dist**2+.32)
    return lights


def sunshine(a, n):
    # An opening only transmits light when the first hit is glazing.
    # This includes the projected shadows of curtains, mullions and
    # equipment. The small penumbra is stable during camera motion.
    if not sun or np.dot(sun, n) <= 0:
        return np.zeros(len(a), 'f')
    direct = np.zeros(len(a), 'f')
    for i in range(13):
        theta = i*2.399963
        spread = np.sqrt(i/12)*.013
        v = np.tile(np.array(sun, 'f'), (len(a), 1))
        v[:, 0 if venue != 'ufa' else 2] += np.cos(theta)*spread
        v[:, 1] += np.sin(theta)*spread
        hit = scene.run(a, v, query='INTERSECT')
        direct += (hit >= 0) & (hit < glass_count)
    return direct/13*min(1.1, np.dot(sun, n)*3.35)


def bake(name, p, normal):
    a = p.reshape(-1, 3).astype('f')
    n = np.asarray(normal, 'f')
    a += n*.005
    shape = p.shape[:2]
    # The first and last rows of the track meet at the timing line.
    mode = ('wrap' if name == 'road' else 'nearest', 'nearest')

    def smooth(signal, sigma):
        return gaussian_filter(signal.reshape(shape), sigma, mode=mode)[:, :, None]

    env, sky = hemisphere(a, n, 56)
    ceiling = lighting(a, n)
    sunlit = sunshine(a, n)
    indirect = smooth(env, 1.12)
    diffuse = smooth(ceiling, 1.18)
    cool = smooth(sky, 3.8)
    beam = smooth(sunlit, .78)
    # Relative source strengths, not calibrated lux measurements. Keep
    # the warmer indirect light and daylight separate until the last step.
    base = indirect * [.238, .228, .221] + [.029, .028, .028]
    intensity = 1.88 if sun else 2.21
    light = base + diffuse*intensity*[1., .941, .875] + cool*[1.65, 2.17, 2.94]
    light += beam * (.55 if name == 'road' else .94) * [1., .94, .812]
    assert np.isfinite(light).all()
    pixels = np.rint(np.clip(light/2.5, 0, 1)*255).astype('uint8')
    print(name, shape, np.percentile(pixels[:, :, 1], [5, 50, 95, 99]).round(1), flush=True)
    if name == 'road':
        # The spare channel carries sun visibility independently of diffuse
        # brightness. Stay in [128,255] to retain RGB precision in Canvas.
        alpha = 255 - np.rint(127*np.clip(beam, 0, 1)).astype('uint8')
        pixels = np.concatenate((pixels, alpha), axis=2)
    Image.fromarray(pixels).save('maps/'+prefix+name+'.png')


def grid(w, h, start, u, v):
    return np.array([sx, 1, sz]) * (np.array(start) +
        ((np.arange(w)+.5)/w)[None, :, None]*np.array(u) +
        ((np.arange(h)+.5)/h)[:, None, None]*np.array(v))


# Centre each texel within the mesh UV strip, including the last one.
r = road[1::2]
width = 96
offset = ((np.arange(width)+.5)*2/width-1)*d['halfDeck']
deck = r[:, :3][:, None, :] + (r[:, [3, 1, 4]]*[1, 0, 1])[:, None, :]*offset[None, :, None]
bake('road', deck, [0, 1, 0])
extra = min(0, facing*apron)
bake('floor', grid(720, 704, [-9, -.76, -7+extra], [18, 0, 0], [0, 0, 14+apron]), [0, 1, 0])
bake('back', grid(576, 136, [-8, -.76, -4.67*facing], [16, 0, 0], [0, 3.55, 0]), [0, 0, facing])
for side, name in [(-1, 'left'), (1, 'right')]:
    wall = grid(584, 142, [side*facing*7.725, -.76, -5.5+extra], [0, 0, 11+apron], [0, 3.55, 0])
    bake(name, wall, [-side*facing, 0, 0])
