"""Fit adult CC0 head and hand meshes to the in-game joints.

See docs/pilots-01420/ASSETS.md for the source revision and inputs.
Build tool only. The game loads the baked tables offline.
"""

import argparse
import base64
import struct
import zlib
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from fast_simplification import simplify
from scipy.interpolate import CubicSpline, RBFInterpolator
from scipy.optimize import linear_sum_assignment
from scipy.spatial.distance import cdist
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree, Delaunay


def bake(source, output_dir):
    verts = []
    fs = defaultdict(list)
    for row in (source / "base.obj").open():
        p = row.split()
        if not p:
            continue
        if p[0] == "v":
            verts.append(list(map(float, p[1:])))
        if p[0] == "g":
            g = p[1]
        if p[0] == "f":
            fs[g].append([int(k.split("/")[0]) - 1 for k in p[1:]])
    v0 = np.array(verts) * 100

    def target(name):
        a = np.loadtxt(source / (name + ".target"), ndmin=2)
        v = np.zeros_like(v0)
        v[a[:, 0].astype(int)] = a[:, 1:] * 100
        return v

    v = v0 + target("caucasian-male-young")
    F = np.array(fs["body"])

    def joint(k, v=v):
        return v[np.unique(np.array(fs[k]))].mean(0)

    def head():
        def relative(raw):
            eye = joint("joint-l-eye", raw)
            x, y, z = (raw - [0, eye[1], eye[2]]).T
            return np.stack((x * 30 / eye[0], 104 + 0.928 * y, 64 + z * 0.991), 1)

        B = relative(v)
        # Cut below the jaw. Keep the ring at the nape under the collar.
        ids = F[np.mean(v[F, 1], 1) > 699]
        index, faces = np.unique(ids, return_inverse=True)
        faces = faces.reshape((-1, 4))
        tris = np.concatenate([faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]], 0)
        p, t = simplify(B[index], tris.astype(np.int32), target_count=4840, agg=5)
        print("Simplified", len(p), len(t))
        # Transfer offsets at decimated points with an inverse distance kernel.
        d, K = cKDTree(B[index]).query(p, 4)
        wt = 1 / (0.003 + d**3)
        wt /= wt.sum(1)[:, None]

        def interp(x):
            return (x[index[K]] * wt[:, :, None]).sum(1)

        def shape(name):
            return interp(relative(v0 + target(name)) - B)

        def offset(name):
            return interp(relative(v + target(name)) - B)

        old = shape("caucasian-male-old")
        second = shape("asian-male-young")
        third = shape("african-male-young")
        fourth = shape("caucasian-female-young")
        smile = offset("mouth-corner-puller")
        volume = offset("universal-male-young-averagemuscle-maxweight")
        blink = offset("eye-left-closure") + offset("eye-right-closure")
        brow = offset("eyebrows-left-down") + offset("eyebrows-right-down")
        for a in (old, second, third, fourth, volume, smile, blink, brow):
            print(np.round(a.min(0), 2), np.round(a.max(0), 2))

        # Short-range hemispheric occlusion from projected neighbour triangles.
        def normalise(a):
            return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 0.00001)

        def ambient(p, t):
            a, b, c = p[t].transpose(1, 0, 2)
            tn = np.cross(b - a, c - a)
            pos = (a + b + c) / 3
            normals = np.zeros_like(p)
            for ids in t.T:
                np.add.at(normals, ids, tn)
            normals = normalise(normals)
            weights = np.linalg.norm(tn, axis=1) * 0.5
            tn = normalise(tn)
            tree = cKDTree(pos)
            result = []
            for i, pt in enumerate(p):
                near = tree.query_ball_point(pt, 32)
                ray = pos[near] - pt
                dist = (ray * ray).sum(1)
                ray = normalise(ray)
                view = (ray @ normals[i] - 0.07).clip(0, 1)
                other = -(ray * tn[near]).sum(1).clip(-1, 0)
                solid = weights[near] / (dist + weights[near] * 0.45 + 0.32)
                shade = (view * other * solid * (1 - dist / 1024)).sum()
                result.append(max(0.18, np.exp(-0.58 * shade)))
            return np.array(result)

        ao = ambient(p, t)
        # Continue the cut ring down to the underside of the shirt. Preserve
        # the anatomical angle at the mandible instead of stretching it.
        edges = [(i, j) for a, b, c in t for i, j in [(a, b), (b, c), (c, a)]]
        cnt = Counter(tuple(sorted(q)) for q in edges)
        boundary = {i: j for i, j in edges if cnt[tuple(sorted((i, j)))] == 1}
        loop = [next(iter(boundary))]
        while boundary[loop[-1]] != loop[0]:
            loop.append(boundary[loop[-1]])
        assert len(loop) == len(boundary) == 38
        angles = np.unwrap(np.arctan2(p[loop, 0], p[loop, 2] + 21))
        last = loop
        for y, rad in [(-27, 43), (-57, 51)]:
            ang = 0.25 * np.roll(angles, 1) + 0.25 * np.roll(angles, -1) + 0.5 * angles
            ang[0] = angles[0]
            ang[-1] = angles[-1]
            ring = np.c_[rad * np.sin(ang), np.full(len(loop), y), rad * np.cos(ang) - 18]
            nextloop = len(p) + np.arange(len(ring))
            p = np.vstack([p, ring])
            ext = []
            for a, b, c, d in zip(last, np.roll(last, -1), nextloop, np.roll(nextloop, -1)):
                ext.extend([[b, a, c], [d, b, c]])
            t = np.vstack([t, ext])
            ao = np.r_[ao, np.full(len(loop), 0.6 if rad == 43 else 0.42)]
            last = nextloop
            angles = ang
        old, second, third, fourth, volume, smile, blink, brow = [
            np.vstack([u, np.zeros((2 * len(loop), 3))])
            for u in (old, second, third, fourth, volume, smile, blink, brow)
        ]

        # Expression deltas are stored once for all rig and outfit variants.
        # The skin uses the same head indices at both rendering distances.
        def motion(name):
            return np.vstack([offset(name), np.zeros((2 * len(loop), 3))])

        def pair(feature, action):
            return sum(motion(f"{feature}-{side}-{action}") for side in ("left", "right"))

        def directions(x):
            a, b, c = x[t].transpose(1, 0, 2)
            v = np.zeros_like(x)
            weighted = np.cross(b - a, c - a)
            for column in t.T:
                np.add.at(v, column, weighted)
            return normalise(v)

        slit = pair("eye", "slit")
        raised = pair("eyebrows", "up")
        focus = 0.73 * brow + 0.23 * slit + 0.31 * motion("mouth-compression")
        notice = (
            0.63 * raised + 0.42 * pair("eyebrows", "inner-up") + 0.17 * motion("mouth-depression")
        )
        notice += 0.27 * pair("nose", "dilatation")
        relax = 0.83 * smile + 0.12 * slit + 0.18 * raised
        base_normals = directions(p)
        changes = np.zeros((len(p), 8, 4))
        for i, key in enumerate((focus, notice, relax)):
            changes[:, i * 2, :3] = key * 8
            changes[:, i * 2 + 1, :3] = (directions(p + key) - base_normals) * 63
        changes[:, 6, :3] = (directions(p + blink) - base_normals) * 63
        shifts = (np.rint(changes).clip(-127, 127) + 128).astype("u1")
        encoded = base64.b64encode(zlib.compress(shifts.tobytes(), 9)[2:-4]).decode()
        with open(output_dir / "driver-face-data.js", "w") as f:
            f.write(
                "// CC0 MakeHuman facial motion. See docs/expression-01440/ASSETS.md.\nexport default "
                + repr(encoded)
                + ";\n"
            )

        p0 = np.rint(p * 128).astype("<i2")
        # 6 position bytes, an AO byte and eight signed XYZ displacements.
        a = np.column_stack(
            [p0.view("u1"), np.rint(ao * 255).astype("u1")]
            + [
                np.rint(m * 6).clip(-127, 127).astype("i1").view("u1")
                for m in (old, second, third, fourth, volume, smile, blink, brow)
            ]
        )
        if len(t) % 2:
            raise ValueError("face pairs")
        data = struct.pack("<HH", len(p), len(t)) + t.astype("<u2").tobytes() + a.tobytes()
        packed = base64.b64encode(zlib.compress(data, 9)[2:-4]).decode()
        with open(output_dir / "driver-head-data.js", "w") as f:
            f.write(
                "// Cropped CC0 MakeHuman mesh and adult shape keys. See docs/pilots-01420/ASSETS.md.\nexport default "
                + repr(packed)
                + ";\n"
            )
        print(len(packed), ao.min(), ao.mean())

    def wrist_edges(faces):
        # Both index buffers must leave exactly one anatomically ordered ring.
        edges = Counter((i, j) for row in faces for i, j in zip(row, np.roll(row, -1)))
        if any(n != 1 for n in edges.values()):
            raise ValueError("Non-manifold hand")
        return {(i, j) for i, j in edges if (j, i) not in edges}

    def grips():
        def unit(a):
            return a / np.linalg.norm(a, axis=-1, keepdims=True)

        origin = joint("joint-l-hand")
        bones = np.array(
            [[joint(f"joint-l-finger-{i}-{j}") for j in range(1, 5)] for i in range(1, 6)]
        )
        D = unit(np.mean(bones[1:, 0], 0) - origin)
        X = unit(np.cross(D, bones[4, 0] - bones[1, 0]))
        if X[0] < 0:
            X = -X
        Y = unit(np.cross(D, X))
        A = np.stack([X, Y, D], 1)
        local = (v - origin) @ A
        J = (bones - origin) @ A
        ids0 = np.where((v[:, 0] > 390) & (np.arange(len(v)) < 13380))[0]
        ids = ids0[local[ids0, 2] > -30]
        faces = F[np.isin(F, ids).all(1)]
        index, quads = np.unique(faces, return_inverse=True)
        quads = quads.reshape((-1, 4))
        tri = np.vstack([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
        L = local[index]

        def step(a, b, t):
            u = np.clip((t - a) / (b - a), 0, 1)
            return u * u * (3 - 2 * u)

        # Locate natural digit segments and local transverse sections.
        fields = []
        scores = []
        for j, b in enumerate(J):
            a = unit(b[-1] - b[0])
            y = unit(np.cross(a, [1, 0, 0]))
            x = np.cross(y, a)
            f = np.stack([x, y, a], 1)
            rel = (L - b[0]) @ f
            o = (b - b[0]) @ f
            d = o[:, 2]
            h = rel[:, 2]
            # Approximate centre line of the skin on each side of the interphalangeal joints.
            cx = np.interp(h, d, [0, -6, -2, 0] if j == 0 else [-8, -2, 0, 0])
            cy = np.interp(h, d, [0, 3, 4, 0] if j == 0 else [0, -0.8, 0, 0])
            x = rel[:, 0] - cx
            y = rel[:, 1] - cy
            score = np.sqrt(
                (x * 0.65) ** 2 + y * y + np.minimum(h, 0) ** 2 + np.maximum(0, h - d[-1]) ** 2
            )
            scores.append(score)
            fields.append((x, y, h, d, b[0], f))
        selected = np.argmin(scores, axis=0)
        # Actual recessed nail plates include two extra loops on each long finger.
        nails = np.zeros(len(v), np.uint8)
        for j, start in enumerate((8736, 8928, 9120, 9312, 9434)):
            nails[start : start + 12] = 1
            nails[start + np.array([1, 8, 9])] = 2
            if j < 4:
                for k in (9490, 9646):
                    nails[k + 39 * j : k + 39 * j + 3] = 1
        output = bytearray()
        for side in [-1, 1]:
            left = side == -1
            wrist = np.array([-43, -12, -43] if left else [65, 28, -43])
            # Wrist and metacarpal anchors. The index tip rests on the brass lever.
            B = np.array(
                [[-36, 10, 2], [-38, -11, 0], [-38, -31, -3], [-37, -49, -8]]
                if left
                else [[45, 65, 21], [48, 47, 24], [49, 29, 21], [50, 12, 14]]
            )
            thumb = np.array(
                [[-34, 5, -36], [-11, 14, -37], [16, 18, -23], [26, 19, 10]]
                if left
                else [[58, 40, -32], [43, 54, -34], [34, 75, -25], [32, 99, -9]]
            )
            src = []
            dest = []
            for z in [-22, 0, 27, 64]:
                center = wrist + ([-0.11, -0.0, 0.62] if left else [-0.11, 0.1, 0.76]) * np.array(z)
                for X, Y in [(0, 0), (17, 0), (-20, 0), (0, 26), (0, -26)]:
                    src.append([X, Y, z])
                    dest.append(center + np.array([side * X * 1.04, Y * 0.96, 0]))
            for j, b in enumerate(B):
                for X in [-13, 0, 8]:
                    src.append(J[j + 1, 0] + [X - 5, 0, 0])
                    dest.append(b + [side * X, 0, 0])
            for b, d0 in zip(J[0], thumb):
                src.append(b)
                dest.append(d0)
            P = RBFInterpolator(np.array(src), np.array(dest), smoothing=68.0)(L)
            D = np.full(len(P), 89.0)
            phi = np.zeros(len(P))
            weights = np.zeros(len(P))
            part = np.zeros(len(P), int)
            for j, (x, y, h, d, base, f) in enumerate(fields):
                if j == 0:
                    controls = thumb
                elif left:
                    if j == 1:
                        controls = np.array(
                            [B[0], [-28.42, 9.07, 39.225], [-10, 7, 56], [14, 7, 56]]
                        )
                    else:
                        yy = B[j - 1, 1]
                        z = -(j - 2) * 4
                        controls = np.array(
                            [B[j - 1], [-20, yy - 1, 25 + z], [9, yy, 27 + z], [24, yy + 1, 6 + z]]
                        )
                else:
                    yy = B[j - 1, 1] + 2
                    z = -(j - 1) * 3
                    controls = np.array(
                        [B[j - 1], [31, yy, 44 + z], [26, yy, 61 + z], [25, yy, 78 + z]]
                    )
                spline = CubicSpline(d, controls, bc_type="natural")
                s = h.clip(d[0], d[-1])
                at = spline(s)
                tangent = unit(spline(s, 1))
                axis = np.array([0, 1, 0]) if j else np.array([0, 1, 0] if left else [1, 0, 0])
                dor = unit(np.cross(axis, tangent)) * side
                across = unit(np.cross(tangent, dor)) * side
                if j == 0:
                    dor = -dor
                    across = -across
                radius = 0.92 if j > 0 else 0.96
                pos = at + (dor * x[:, None] + across * y[:, None]) * radius
                k = step(-13, 15, h) if j else step(16, 54, h)
                mask = (selected == j) & (k > 0)
                P[mask] += k[mask, None] * (pos[mask] - P[mask])
                active = mask & (h > (20 if j == 0 else -2))
                part[active] = j + 1
                D[active] = np.interp(h[active], d, [74, 44, 20, 0])
                # The natural thumbnail faces across the palm.
                ang = np.arctan2(y, x)
                phi[active] = ang[active]
                if j == 1 and left:
                    weights[active] = (
                        0.95 * step(-6, 13, h)
                        + 1.05 * step(d[1] - 10, d[1] + 10, h)
                        + step(d[2] - 10, d[2] + 9, h)
                    )[active]
            # Fair the web between the thumb and first knuckle. Preserve bone
            # anchors and the profile of the far end of each pad.
            a, b = quads.ravel(), np.roll(quads, 1, 1).ravel()
            M = coo_matrix((np.ones(len(a)), (a, b)), shape=(len(P), len(P))).tocsr()
            M = M + M.T
            M = M.multiply(1 / M.sum(1))
            palm = step(21, 72, D)
            blend = palm.copy()
            blend[(L[:, 1] > 25) & (L[:, 0] < -10)] = 1
            for n in range(14):
                amount = 0.66 * blend if n < 10 else 0.4 - 0.27 * (1 - blend)
                damp = n % 2 == 1
                if damp:
                    amount *= -0.61 if n < 10 else -0.55
                P += np.asarray(M @ P - P) * amount[:, None]
            # The last 25 mm disappear under the strap. Extend the cut ends of
            # the anatomical mesh to a regular ring in the forearm frame.
            # Smooth its correction into the palm, keeping fingers and nails
            # rigid in their original grip and trigger coordinates.
            border = np.array(sorted(i for i, _ in wrist_edges(tri)))
            azimuth = np.arctan2(P[border, 0] - wrist[0], P[border, 1] - wrist[1])
            roll = side * 0.60
            n = len(border)
            phase = np.arange(n) * (2 * np.pi / n) + roll
            ring = border[np.argsort((azimuth - roll + np.pi / n) % (2 * np.pi))]
            target = wrist + np.stack([24 * np.sin(phase), 24 * np.cos(phase), np.full(n, -25)], 1)
            offset = np.zeros_like(P)
            movable = (D == 89) & (weights == 0)
            for _ in range(34):
                offset = (M @ offset) * (movable * 0.93)[:, None]
                offset[ring] = target - P[ring]
            P += offset
            # Relax creases caused by closing the fingers against the handle.
            # Exclude the pads, nails and the attachment to the forearm.
            smooth = step(48, 82, D) * step(-50, -9, P[:, 2])
            for _ in range(10):
                P += (M @ P - P) * (smooth * 0.39)[:, None]
            # Keep the transition near the thumb gradual even where the
            # folded thumb and the underside of the wrist share the same Z.
            u = np.clip((-P[:, 2] - 6) / 62, 0, 1)
            weight_goal = movable * (0.25 * step(0, 1, u) + 0.75 * u)
            wrist_weight = weight_goal.copy()
            for _ in range(24):
                wrist_weight = movable * (0.88 * (M @ wrist_weight) + 0.12 * weight_goal)
                wrist_weight[ring] = 1.0
            # Ease into joints which are locked to the controller. A sharp
            # switch here forms a spike at the base of the extended thumb.
            fixed = (~movable).astype(float)
            for _ in range(4):
                fixed = np.maximum(fixed, M @ fixed)
            wrist_weight *= (1 - step(-32, -4, P[:, 2])) * (1 - step(0, 0.79, fixed))
            print("max edge", np.linalg.norm(P[a] - P[b], axis=1).max())
            # Driver index vertices are last so the rig can append three bones.
            order = np.lexsort((-D, np.where(part == 2, 6, part)))
            remap = np.argsort(order)
            P = P[order]
            D = D[order]
            phi = phi[order]
            weights = weights[order]
            t = remap[tri]
            if left:
                t = t[:, ::-1]
            # A one-to-one assignment avoids collapsing two simplified
            # vertices onto the same source point and losing a triangle.
            q, tt = simplify(P, t.astype("i4"), target_count=440, agg=7, preserve_border=True)
            _, nearest = linear_sum_assignment(cdist(q, P))
            tt = nearest[tt]
            if left:
                # The decimator spans the entire trigger pad with three broad
                # faces. Restore its centre line from the detailed hand. Both
                # levels use the same vertices, joint weights and nail data.
                patch = ((weights > 2.4) & (D < 22) & (np.cos(phi) < -0.3))[tt].all(axis=1)
                pad = np.flatnonzero((weights == 3) & (abs(P[:, 0]) < 4) & (np.cos(phi) < -0.78))
                region = np.union1d(tt[patch], pad)
                # The pad faces -Z. Keep the existing concave perimeter by
                # discarding the outer triangle behind the middle phalanx.
                cells = region[Delaunay(P[region, :2]).simplices[:, ::-1]]
                cells = cells[np.isin(cells, pad).any(axis=1)]
                if len(cells) != patch.sum() + 2 * len(pad):
                    raise ValueError("Invalid index pad triangulation")
                tt = np.vstack((tt[~patch], cells))
            ring = remap[ring]
            boundary = set(zip(np.roll(ring, -1), ring))
            for faces in [t, tt]:
                if len(faces) % 2 or wrist_edges(faces) != boundary:
                    raise ValueError("Invalid wrist boundary or odd triangle count")
            t, tt = t.astype("<u2"), tt.astype("<u2")
            # In the palm (distance marker 89) the trigger weight byte
            # is free for the blend towards the wrist.
            packed_weights = np.where(D == 89, wrist_weight[order] * 255, weights * 85)
            # positions, longitudinal, angular and animation weight
            raw = np.column_stack(
                [
                    np.rint(P * 128).astype("<i2").view("u1"),
                    np.rint(D * 2).astype("u1"),
                    np.rint((phi + np.pi) * 255 / (2 * np.pi)).astype("u1"),
                    np.rint(packed_weights).astype("u1"),
                    nails[index[order]],
                ]
            )
            output.extend(
                struct.pack("<HHHH", len(P), len(t), len(tt), len(ring))
                + ring.astype("<u2").tobytes()
                + raw.tobytes()
                + t.tobytes()
                + tt.tobytes()
            )
            print(
                side,
                len(P),
                len(t),
                len(tt),
                P.min(0).round(),
                P.max(0).round(),
                np.sum(weights == 3),
            )
        packed = base64.b64encode(zlib.compress(output, 9)[2:-4]).decode()
        with open(output_dir / "driver-grip-data.js", "w") as f:
            f.write(
                "// Fitted CC0 MakeHuman hands. See docs/pilots-01420/ASSETS.md.\nexport default "
                + repr(packed)
                + ";\n"
            )

    output_dir.mkdir(parents=True, exist_ok=True)
    head()
    grips()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="directory with base.obj and .target files")
    parser.add_argument("output", type=Path, help="output folder for driver-*-data.js")
    args = parser.parse_args()
    bake(args.source, args.output)
