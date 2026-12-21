"""
Geometry helpers for the rig kit (tools/blender/rigkit/build.py).

Every part is written in three.js coordinates (metres, y up, the well centre
at x 0 z 0 on the rig floor, the doghouse toward +z, the V-door toward -z).
P() turns a point into Blender's (z up) once, and the glTF exporter turns it
back.

Two kinds of surface, because a phone draws both with no lighting maths:

  Builder("lm")   big, flat surfaces (decks, tanks, walls, the pad). Their
                  light is baked into a lightmap texture, so shadows land on
                  them sharply.
  Builder("vl")   thin steel (lattice members, handrails, ladders, pipes,
                  hoses). Too thin for lightmap texels, so their light is
                  baked into the vertices instead. Long pieces are cut into
                  short segments so the light can change along them.

Steel shapes are swept along a line: a square tube, an angle iron (L), an
I-beam, a round pipe. Sizes are real-world section sizes, rounded.
"""

from __future__ import annotations

import math
from typing import Iterable, Sequence

import bmesh
import bpy
from mathutils import Matrix, Vector

Vec = Sequence[float]


def P(x: float, y: float, z: float) -> Vector:
    """three.js (x, y up, z) to Blender (x, -z, y up)."""
    return Vector((x, -z, y))


def T(v: Vector) -> tuple[float, float, float]:
    """Blender back to three.js."""
    return (v.x, v.z, -v.y)


# --- Profiles: 2D outlines (metres) swept along a member ----------------------


def prof_square(t: float) -> list[tuple[float, float]]:
    h = t / 2
    return [(-h, -h), (h, -h), (h, h), (-h, h)]


def prof_rect(w: float, h: float) -> list[tuple[float, float]]:
    return [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]


def prof_angle(s: float, th: float) -> list[tuple[float, float]]:
    """An equal angle iron, legs s long and th thick, its heel at the centre."""
    c = s / 3  # roughly the centroid, so the member sits on its line
    pts = [(0, 0), (s, 0), (s, th), (th, th), (th, s), (0, s)]
    return [(x - c, y - c) for x, y in pts]


def prof_ibeam(h: float, w: float, tw: float, tf: float) -> list[tuple[float, float]]:
    """An I (wide-flange) beam, h deep and w wide."""
    a, b = w / 2, h / 2
    c = tw / 2
    return [
        (-a, -b), (a, -b), (a, -b + tf), (c, -b + tf), (c, b - tf), (a, b - tf),
        (a, b), (-a, b), (-a, b - tf), (-c, b - tf), (-c, -b + tf), (-a, -b + tf),
    ]


def prof_channel(h: float, w: float, th: float) -> list[tuple[float, float]]:
    b = h / 2
    return [(0, -b), (w, -b), (w, -b + th), (th, -b + th), (th, b - th), (w, b - th), (w, b), (0, b)]


def prof_circle(r: float, n: int) -> list[tuple[float, float]]:
    return [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]


class Builder:
    """Collects faces for one baked object; each face carries its material index."""

    def __init__(self, kind: str, materials: list[str], seg_len: float = 0.0) -> None:
        self.kind = kind
        self.materials = materials
        self.bm = bmesh.new()
        # Thin steel is cut every seg_len metres so its vertex light can vary.
        self.seg_len = seg_len

    # -- low level -------------------------------------------------------------

    def _mat(self, faces: Iterable[bmesh.types.BMFace], mat: str) -> None:
        i = self.materials.index(mat)
        for f in faces:
            f.material_index = i

    def _verts_faces(self, verts: list[bmesh.types.BMVert]) -> set[bmesh.types.BMFace]:
        return {f for v in verts for f in v.link_faces}

    def poly(self, pts: list[Vec], mat: str) -> None:
        """One face through three.js points, in order (counter-clockwise seen from its front)."""
        vs = [self.bm.verts.new(P(*p)) for p in pts]
        f = self.bm.faces.new(vs)
        self._mat([f], mat)

    # -- boxes -----------------------------------------------------------------

    def box(self, w: float, h: float, d: float, x: float, y: float, z: float, mat: str, rot_y: float = 0.0, skip_bottom: bool = False) -> None:
        """A box w (x) by h (y) by d (z), centred at (x, y, z); rot_y turns it about the vertical (radians)."""
        res = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = res["verts"]
        m = Matrix.Translation(P(x, y, z)) @ Matrix.Rotation(-rot_y, 4, "Z") @ Matrix.Diagonal((w, d, h, 1))
        bmesh.ops.transform(self.bm, matrix=m, verts=verts)
        faces = self._verts_faces(verts)
        if skip_bottom:
            gone = [f for f in faces if f.normal.z < -0.99]
            bmesh.ops.delete(self.bm, geom=gone, context="FACES")
            faces = self._verts_faces([v for v in verts if v.is_valid])
        self._mat(faces, mat)

    def slab(self, x0: float, x1: float, y0: float, y1: float, z0: float, z1: float, mat: str, **kw) -> None:
        """A box between two corners."""
        self.box(abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, **kw)

    # -- swept members ---------------------------------------------------------

    def sweep(self, prof: list[tuple[float, float]], a: Vec, b: Vec, mat: str, up: Vec | None = None, roll: float = 0.0, caps: bool = True, segments: int | None = None) -> None:
        """Sweeps a 2D profile from a to b. `up` (three.js) picks which way the profile's y points."""
        pa, pb = P(*a), P(*b)
        d = pb - pa
        length = d.length
        if length < 1e-6:
            return
        d.normalize()
        upv = P(*up) if up is not None else Vector((0, 0, 1))
        if abs(d.dot(upv.normalized())) > 0.98:
            upv = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))
        u = d.cross(upv).normalized()
        v = u.cross(d).normalized()
        if roll:
            c, s = math.cos(roll), math.sin(roll)
            u, v = u * c + v * s, v * c - u * s
        n = segments if segments is not None else (max(1, math.ceil(length / self.seg_len)) if self.seg_len else 1)
        rings = []
        for k in range(n + 1):
            o = pa + d * (length * k / n)
            rings.append([self.bm.verts.new(o + u * px + v * py) for px, py in prof])
        faces = []
        m = len(prof)
        for k in range(n):
            r0, r1 = rings[k], rings[k + 1]
            for i in range(m):
                j = (i + 1) % m
                faces.append(self.bm.faces.new((r0[i], r0[j], r1[j], r1[i])))
        if caps:
            faces.append(self.bm.faces.new(list(reversed(rings[0]))))
            faces.append(self.bm.faces.new(rings[-1]))
        self._mat(faces, mat)

    def tube(self, a: Vec, b: Vec, t: float, mat: str, **kw) -> None:
        self.sweep(prof_square(t), a, b, mat, **kw)

    def angle(self, a: Vec, b: Vec, s: float, mat: str, th: float | None = None, **kw) -> None:
        self.sweep(prof_angle(s, th or max(0.008, s * 0.12)), a, b, mat, **kw)

    def ibeam(self, a: Vec, b: Vec, h: float, w: float, mat: str, **kw) -> None:
        self.sweep(prof_ibeam(h, w, max(0.008, h * 0.05), max(0.01, h * 0.07)), a, b, mat, **kw)

    def pipe(self, a: Vec, b: Vec, r: float, mat: str, n: int = 0, caps: bool = True, **kw) -> None:
        n = n or (6 if r < 0.04 else 8 if r < 0.12 else 12 if r < 0.4 else 20)
        self.sweep(prof_circle(r, n), a, b, mat, caps=caps, **kw)

    def path(self, pts: list[Vec], r: float, mat: str, n: int = 0) -> None:
        """A round pipe or hose along a polyline (no caps at the joints)."""
        for i in range(len(pts) - 1):
            self.pipe(pts[i], pts[i + 1], r, mat, n=n, caps=(i == 0 or i == len(pts) - 2))

    def hose(self, a: Vec, b: Vec, sag: float, r: float, mat: str, steps: int = 10) -> None:
        """A hose or cable hanging between two points, sagging `sag` metres at the middle."""
        pts = []
        for k in range(steps + 1):
            t = k / steps
            p = [a[i] + (b[i] - a[i]) * t for i in range(3)]
            p[1] -= sag * 4 * t * (1 - t)
            pts.append(p)
        self.path(pts, r, mat)

    # -- round things ----------------------------------------------------------

    def cylinder(self, r: float, length: float, x: float, y: float, z: float, mat: str, axis: str = "y", n: int = 0, r2: float | None = None) -> None:
        """A capped cylinder (or cone with r2) along a three.js axis, centred at (x, y, z)."""
        n = n or (8 if r < 0.1 else 12 if r < 0.3 else 20 if r < 1.0 else 28)
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=length)
        verts = res["verts"]
        rot = {"y": Matrix.Identity(4), "x": Matrix.Rotation(math.pi / 2, 4, "Y"), "z": Matrix.Rotation(math.pi / 2, 4, "X")}[axis]
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(P(x, y, z)) @ rot, verts=verts)
        self._mat(self._verts_faces(verts), mat)

    def sphere(self, r: float, x: float, y: float, z: float, mat: str, n: int = 12, squash: float = 1.0) -> None:
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=n, v_segments=max(4, n // 2), radius=r)
        verts = res["verts"]
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(P(x, y, z)) @ Matrix.Diagonal((1, 1, squash, 1)), verts=verts)
        self._mat(self._verts_faces(verts), mat)

    def vessel(self, r: float, length: float, x: float, y: float, z: float, mat: str, axis: str = "y", n: int = 16) -> None:
        """A tank with rounded (2:1 elliptical) heads, length overall."""
        straight = max(0.0, length - r)
        self.cylinder(r, straight, x, y, z, mat, axis=axis, n=n)
        off = straight / 2
        for s in (-1, 1):
            c = [x, y, z]
            i = {"x": 0, "y": 1, "z": 2}[axis]
            c[i] += s * off
            res = bmesh.ops.create_uvsphere(self.bm, u_segments=n, v_segments=max(4, n // 2), radius=r)
            verts = res["verts"]
            # Keep the half that points outward, squashed to a 2:1 head.
            keep_sign = s
            bm_axis = {"x": 0, "y": 2, "z": 1}[axis]
            sign_fix = -1 if axis == "z" else 1
            gone = [v for v in verts if v.co[bm_axis] * keep_sign * sign_fix < -1e-6]
            bmesh.ops.delete(self.bm, geom=gone, context="VERTS")
            verts = [v for v in verts if v.is_valid]
            scale = [1.0, 1.0, 1.0]
            scale[bm_axis] = 0.5
            bmesh.ops.transform(self.bm, matrix=Matrix.Translation(P(*c)) @ Matrix.Diagonal((*scale, 1)), verts=verts)
            self._mat(self._verts_faces(verts), mat)

    def torus(self, r: float, tube_r: float, x: float, y: float, z: float, mat: str, axis: str = "y", n: int = 16, m: int = 6) -> None:
        """A ring (a hand wheel, a sheave groove)."""
        rot = {"y": Matrix.Identity(3), "x": Matrix.Rotation(math.pi / 2, 3, "Y"), "z": Matrix.Rotation(math.pi / 2, 3, "X")}[axis]
        rings = []
        for i in range(n):
            a = 2 * math.pi * i / n
            ring = []
            for j in range(m):
                b = 2 * math.pi * j / m
                p = Vector(((r + tube_r * math.cos(b)) * math.cos(a), (r + tube_r * math.cos(b)) * math.sin(a), tube_r * math.sin(b)))
                ring.append(self.bm.verts.new(rot @ p + P(x, y, z)))
            rings.append(ring)
        faces = []
        for i in range(n):
            for j in range(m):
                a0, a1 = rings[i], rings[(i + 1) % n]
                faces.append(self.bm.faces.new((a0[j], a0[(j + 1) % m], a1[(j + 1) % m], a1[j])))
        self._mat(faces, mat)

    # -- assemblies used all over the rig --------------------------------------

    def handrail(self, pts: list[Vec], mat: str, post_every: float = 1.6, toe: str | None = None, heights: tuple[float, ...] = (0.53, 1.07), r: float = 0.024) -> None:
        """Two-rail pipe handrail along a polyline at deck level, posts every post_every m, an optional toe board."""
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            for h in heights:
                self.pipe((a[0], a[1] + h, a[2]), (b[0], b[1] + h, b[2]), r, mat, n=6, caps=False)
            seg = math.dist(a, b)
            k = max(1, round(seg / post_every))
            for j in range(k + (1 if i == len(pts) - 2 else 0)):
                t = j / k
                p = [a[q] + (b[q] - a[q]) * t for q in range(3)]
                self.pipe(p, (p[0], p[1] + heights[-1], p[2]), r * 1.15, mat, n=6)
            if toe:
                d = Vector(b) - Vector(a)
                ang = math.atan2(d[0], d[2])
                self.box(0.006, 0.1, seg, (a[0] + b[0]) / 2, a[1] + 0.05, (a[2] + b[2]) / 2, toe, rot_y=ang)

    def ladder(self, x: float, y0: float, y1: float, z: float, facing: float, mat: str, cage: bool = True, width: float = 0.45, cage_r: float = 0.36, cage_top: float | None = None) -> None:
        """A fixed steel ladder from y0 to y1, its rungs facing `facing` (radians about y; 0 = climber faces -z).
        The cage is `cage_r` round and stops at `cage_top` (the ladder's own top if not given)."""
        c, s = math.cos(facing), math.sin(facing)

        def at(lx: float, y: float, lz: float) -> tuple[float, float, float]:
            return (x + lx * c + lz * s, y, z - lx * s + lz * c)

        for lx in (-width / 2, width / 2):
            self.sweep(prof_rect(0.012, 0.065), at(lx, y0, 0), at(lx, y1, 0), mat, up=(s, 0, c))
        k = int((y1 - y0) / 0.3)
        for i in range(1, k + 1):
            y = y0 + i * 0.3
            self.pipe(at(-width / 2, y, 0), at(width / 2, y, 0), 0.011, mat, n=5, caps=False)
        if cage and y1 - y0 > 3.0:
            r = cage_r
            hoop_from = y0 + 2.3
            n_hoops = int(((cage_top or y1) - hoop_from) / 0.9) + 1
            for i in range(n_hoops):
                y = hoop_from + i * 0.9
                pts = [at(-width / 2 - 0.02, y, 0)] + [at(r * math.sin(a), y, r + r * math.cos(a)) for a in (math.pi * (j / 6 - 0.5) for j in range(7))] + [at(width / 2 + 0.02, y, 0)]
                for p0, p1 in zip(pts[:-1], pts[1:]):
                    self.sweep(prof_rect(0.05, 0.008), p0, p1, mat, caps=False, segments=1)
            for a in (math.pi * (j / 4 - 0.5) for j in range(5)):
                lx, lz = r * math.sin(a), r + r * math.cos(a)
                self.sweep(prof_rect(0.04, 0.008), at(lx, hoop_from, lz), at(lx, y0 + 2.3 + (n_hoops - 1) * 0.9, lz), mat, caps=False)

    def stairs(self, top: Vec, bottom: Vec, width: float, mat: str, rail: str, tread: str) -> None:
        """A stair from `top` (the landing edge) down to `bottom`, both at the stair's centre line."""
        top_v, bot_v = Vector(top), Vector(bottom)
        rise = top_v[1] - bot_v[1]
        k = max(2, round(rise / 0.2))
        d = bot_v - top_v
        ang = math.atan2(d[0], d[2])
        c, s = math.cos(ang), math.sin(ang)
        side = Vector((c, 0, -s))
        for sx in (-1, 1):
            off = side * (sx * width / 2)
            self.sweep(prof_channel(0.25, 0.07, 0.01), top_v + off + Vector((0, -0.12, 0)), bot_v + off + Vector((0, -0.12, 0)), mat, up=(s, 0, c), roll=math.pi / 2 if sx > 0 else -math.pi / 2)
        for i in range(k):
            t = (i + 0.5) / k
            p = top_v + d * t
            self.box(width, 0.03, 0.26, p[0], p[1] - 0.05, p[2], tread, rot_y=ang)
        self.handrail([tuple(top_v + side * (-width / 2 - 0.03)), tuple(bot_v + side * (-width / 2 - 0.03))], rail, post_every=1.2, heights=(0.5, 0.95))
        self.handrail([tuple(top_v + side * (width / 2 + 0.03)), tuple(bot_v + side * (width / 2 + 0.03))], rail, post_every=1.2, heights=(0.5, 0.95))

    def valve(self, x: float, y: float, z: float, axis: str, size: float, mat: str, wheel: str) -> None:
        """A gate valve body on a line along `axis`, its hand wheel on top."""
        self.box(size * 1.4 if axis == "x" else size, size, size * 1.4 if axis == "z" else size, x, y, z, mat)
        self.cylinder(size * 0.18, size * 1.4, x, y + size * 0.9, z, mat)
        self.torus(size * 0.6, size * 0.06, x, y + size * 1.6, z, wheel, axis="y", n=12, m=4)

    # -- output ----------------------------------------------------------------

    def to_object(self, name: str) -> bpy.types.Object:
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
        # The ground's boxes have no undersides, and an open box gives Blender
        # nothing to tell inside from outside (some of the heavy's pad tiles
        # came out face down and didn't draw). They are made facing out: leave them.
        ground = {self.materials.index(m) for m in ("pad", "berm", "mats", "hullDeck")}
        bmesh.ops.recalc_face_normals(self.bm, faces=[f for f in self.bm.faces if f.material_index not in ground])
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        for n in self.materials:
            me.materials.append(bpy.data.materials[n])
        ob["bake"] = self.kind
        return ob

    def tris(self) -> int:
        return sum(len(f.verts) - 2 for f in self.bm.faces)
