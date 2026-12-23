"""Adds the fighting moves to one Nicktown character and exports the game's .glb.

  blender -b --factory-startup --python tools/blender/fight_anims.py -- <pack_dir> <out_dir> <name> [<sheet_dir>]

<pack_dir> is the unzipped Nicktown_Animatronics.zip. Poses are rotations about the
character's own axes: X- swings a limb forward, a torso X+ leans forward, a torso Z+
turns the right shoulder forward. 24 frames per second.
"""
import bpy, json, math, os, sys
import numpy as np
from mathutils import Matrix, Quaternion, Vector

PACK, OUT, NAME = sys.argv[sys.argv.index("--") + 1:][:3]
SHEETS = (sys.argv[sys.argv.index("--") + 1:] + [None])[3]
STUD = 0.28
KEEP = {"isaac": ["walk", "idle", "run", "jumpscare"], "luke": ["walk", "idle", "jumpscare"], "abe": ["walk", "idle", "kick", "jumpscare"],
        "nick": ["walk", "idle", "throw", "jumpscare"], "valentino": ["walk", "idle", "weave", "jumpscare"],
        "elliot": ["walk", "idle", "frenzy", "jumpscare"], "dele": ["walk", "idle", "glitch", "jumpscare"]}[NAME]
LOOPS = {"walk", "idle", "run", "weave", "frenzy", "glitch", "jump", "fall", "block", "stunned", "win", "charge", "slide"}
STYLE = {  # running: lean, stride, arm swing, arms held out, elbow bend
    "luke": (16, 44, 42, 10, -70), "abe": (14, 56, 52, 4, -85), "nick": (10, 54, 46, 4, -80), "valentino": (18, 56, 55, 5, -90),
    "elliot": (10, 42, 30, 14, -55), "dele": (20, 54, 18, 6, -20), "isaac": (24, 60, 0, 6, -6)}[NAME]

bpy.ops.wm.open_mainfile(filepath=os.path.join(PACK, "models", NAME, f"{NAME}.blend"))
scene = bpy.context.scene
arm, mesh = bpy.data.objects[f"{NAME}_rig"], bpy.data.objects[NAME]
pbs = arm.pose.bones
PROPS = [b.name for b in pbs if b.name in ("Ball", "Violin", "Bow")]
AXES = {"X": Vector((1, 0, 0)), "Y": Vector((0, 1, 0)), "Z": Vector((0, 0, 1))}
UNIT = max(v.co.z for v in mesh.data.vertices) / 7.0

# rest-pose points of every bone's rigid piece, to stand poses exactly on the floor
names = {g.index: g.name for g in mesh.vertex_groups}
pts = {}
for v in mesh.data.vertices:
    if v.groups:
        pts.setdefault(names[max(v.groups, key=lambda g: g.weight).group], []).append((*v.co, 1.0))
pts = {k: np.array(v).T for k, v in pts.items() if k not in PROPS}


def quat(pb, rots):
    M = pb.bone.matrix_local.to_3x3(); Mi = M.inverted(); q = Quaternion()
    for ax, deg in rots:
        q = (Mi @ Matrix.Rotation(math.radians(deg), 3, AXES[ax]) @ M).to_quaternion() @ q
    return q


def lowest():
    bpy.context.view_layer.update()
    return min(float((np.array(pbs[k].matrix @ pbs[k].bone.matrix_local.inverted())[2] @ p).min()) for k, p in pts.items())


def mirror(pose):
    out = {}
    for n, rots in pose.items():
        m = n.replace("Left", "@").replace("Right", "Left").replace("@", "Right")
        out[m] = [(a, d if a == "X" else -d) for a, d in rots] if isinstance(rots, list) else rots
    if "at" in pose:
        out["at"] = (-pose["at"][0], pose["at"][1], pose["at"][2])
    return out


def clip(name, keys, interp="LINEAR"):
    """keys: [(frame, pose)]. pose["at"] moves the body (studs); pose["air"] skips standing it on the floor."""
    old = bpy.data.actions.get(name)
    if old:
        bpy.data.actions.remove(old)
    act = bpy.data.actions.new(name); act.use_fake_user = True
    arm.animation_data_create(); arm.animation_data.action = act
    for pb in pbs:
        pb.rotation_mode = "QUATERNION"; pb.location = (0, 0, 0); pb.rotation_quaternion = Quaternion()
    last = {}
    for f, pose in keys:
        for pb in pbs:
            q = quat(pb, pose.get(pb.name, []))
            if pb.name in last and last[pb.name].dot(q) < 0:
                q.negate()
            last[pb.name] = q
            pb.rotation_quaternion = q
            if pb.name == "Root":
                at = Vector(pose.get("at", (0, 0, 0))) * UNIT
                toB = pb.bone.matrix_local.to_3x3().transposed()
                pb.location = toB @ at
                if not pose.get("air"):
                    at.z -= lowest() - at.z * 0
                    pb.location = toB @ at
            elif pb.name == "Ball" and "ball" in pose:
                pb.location = pb.bone.matrix_local.to_3x3().transposed() @ (Vector(pose["ball"]) * UNIT)
            pb.keyframe_insert("rotation_quaternion", frame=f)
            if pb.name in ("Root", *PROPS):
                pb.keyframe_insert("location", frame=f)
        if not pose.get("air"):  # now every limb is posed: settle on the floor for real
            root = pbs["Root"]; toB = root.bone.matrix_local.to_3x3().transposed()
            at = toB.transposed() @ root.location
            at.z -= lowest(); root.location = toB @ at
            root.keyframe_insert("location", frame=f)
    for fc in act.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = interp
    root = pbs["Root"]; toB = root.bone.matrix_local.to_3x3().transposed()
    for f in range(keys[0][0], keys[-1][0] + 1):  # nothing may dip through the floor between keys
        scene.frame_set(f)
        low = lowest()
        if low < -0.01:
            at = toB.transposed() @ root.location
            at.z -= low; root.location = toB @ at
            root.keyframe_insert("location", frame=f)
    act.use_frame_range = True
    act.frame_start, act.frame_end = keys[0][0], keys[-1][0]
    return act


def X(*d):
    return [("X", d[0])] + ([("Y", d[1])] if len(d) > 1 and d[1] else []) + ([("Z", d[2])] if len(d) > 2 and d[2] else [])


def pose(torso=(0, 0), hips=(0, 0), la=None, ra=None, legs=(-8, 14, -6, 8, 14, -8), head=(0, 0), jaw=0, **kw):
    """la/ra: (upper X, upper Y, upper Z, elbow X[, hand X]); legs: left thigh, knee, foot, right thigh, knee, foot."""
    la, ra = la or (-10, -6, 0, -20), ra or (-10, 6, 0, -20)
    p = {"UpperTorso": X(torso[0], torso[2] if len(torso) > 2 else 0, torso[1]), "LowerTorso": X(hips[0], 0, hips[1]),
         "LeftUpperArm": X(*la[:3]), "LeftLowerArm": X(la[3]), "RightUpperArm": X(*ra[:3]), "RightLowerArm": X(ra[3]),
         "Head": X(head[0], head[2] if len(head) > 2 else 0, head[1]), "Jaw": X(jaw)}
    for i, b in enumerate(("LeftUpperLeg", "LeftLowerLeg", "LeftFoot", "RightUpperLeg", "RightLowerLeg", "RightFoot")):
        p[b] = X(legs[i])
    p.update(kw)
    return p


STANCE = (-20, 30, -10, 16, 26, -16)
GL, GR = (-45, -6, 0, -100), (-45, 6, 0, -100)           # fists up
guard = pose(torso=(8, -8), la=GL, ra=GR, legs=STANCE, head=(-6, 6))

# ---------------------------------------------------------------- getting around
lean, st, sw, out, elbow = STYLE
if NAME != "isaac":
    def stride(k):
        carry = NAME == "nick"
        return pose(torso=(lean, 9 * k), hips=(4, -6 * k), la=(sw * k, -out, 0, elbow), ra=((-20 if carry else -sw * k), out, 0, -95 if carry else elbow),
                    legs=(-st, 22, 10, st * 0.55, 48, -18) if k > 0 else (st * 0.55, 48, -18, -st, 22, 10), head=(-lean + 2, -4 * k), ball=(0, -1.6, 0))
    def tuck(k):
        carry = NAME == "nick"
        return pose(torso=(lean, 0), hips=(4, 0), la=(0, -out, 0, elbow), ra=(-20 if carry else 0, out, 0, -95 if carry else elbow),
                    legs=(-6, 26, -4, -st * 0.9, 92, -8) if k > 0 else (-st * 0.9, 92, -8, -6, 26, -4), head=(-lean + 2, 0), ball=(0, -0.5, 0))
    a, b, c, d = stride(1), tuck(1), stride(-1), tuck(-1)
    clip("run", [(1, a), (5, b), (9, c), (13, d), (17, a)], "BEZIER")

UP = pose(torso=(4, 0), la=(-120, -22, 0, -40), ra=(-105, 22, 0, -45), legs=(-58, 80, -10, 6, 34, -26), head=(-10, 0), air=True)
clip("jump", [(1, UP), (7, {**UP, "LeftUpperArm": X(-128, -26), "RightUpperArm": X(-112, 26)}), (13, UP)], "BEZIER")
FALL = pose(torso=(10, 0), la=(-60, -62, 0, -20), ra=(-60, 62, 0, -20), legs=(-30, 40, -20, 10, 48, -26), head=(8, 0), jaw=6, air=True)
clip("fall", [(1, FALL), (5, {**FALL, "LeftUpperArm": X(-72, -76), "RightUpperArm": X(-72, 76)}), (9, FALL)], "BEZIER")
clip("land", [(1, pose(torso=(28, 0), hips=(10, 0), la=(24, -30, 0, -20), ra=(24, 30, 0, -20), legs=(-62, 94, -34, -46, 92, -40), head=(-22, 0))),
              (6, pose(legs=STANCE))], "BEZIER")
clip("dash", [(1, pose(torso=(34, 14), hips=(16, 0), la=(60, -14, 0, -20), ra=(-70, 8, 0, -70), legs=(-66, 40, 10, 44, 20, -30), head=(-36, 0))),
              (6, pose(torso=(38, 10), hips=(18, 0), la=(66, -14, 0, -14), ra=(-60, 8, 0, -80), legs=(-72, 46, 10, 50, 14, -34), head=(-40, 0)))])

# ---------------------------------------------------------------- fists
def jab(k):  # k = 1 throws the right
    wind = pose(torso=(6, -30), la=GL, ra=(10, 14, 0, -115), legs=STANCE, head=(-6, 20))
    punch = pose(torso=(14, 38), hips=(4, 12), la=(-30, -8, 0, -110), ra=(-92, 4, -26, -4), legs=(-34, 38, -8, 26, 12, -26), head=(-12, -26), at=(0, -0.25, 0))
    ks = [(1, wind), (3, punch), (5, {**punch, "UpperTorso": X(13, 0, 34)}), (10, guard)]
    return ks if k > 0 else [(f, mirror(p)) for f, p in ks]
clip("punch_l", jab(-1)); clip("punch_r", jab(1))
clip("uppercut", [(1, pose(torso=(22, -34), hips=(6, -8), la=GL, ra=(30, 10, 0, -80), legs=(-40, 62, -22, 0, 58, -34), head=(-16, 20))),
                  (4, pose(torso=(-8, 34), hips=(0, 10), la=(-20, -8, 0, -110), ra=(-150, 4, -10, -40), legs=(-12, 12, -4, 20, 8, -20), head=(-14, -20), jaw=6)),
                  (6, pose(torso=(-10, 38), hips=(0, 10), la=(-20, -8, 0, -110), ra=(-164, 4, -10, -24), legs=(-10, 10, -4, 20, 8, -20), head=(-14, -20), jaw=6)),
                  (11, guard)])
kick0 = pose(torso=(6, 24), la=GL, ra=(-10, 24, 0, -70), legs=(-10, 24, -12, 40, 74, -20), head=(-4, -16))
kick1 = pose(torso=(-22, -30), hips=(-8, -12), la=(20, -40, 0, -40), ra=(40, 34, 0, -30), legs=(4, 12, -10, -98, 6, 10), head=(20, 20), jaw=8, at=(0, -0.3, 0))
clip("kick_finish", [(1, kick0), (4, {**kick0, "RightUpperLeg": X(-50), "RightLowerLeg": X(100)}), (6, kick1), (9, kick1), (15, guard)])

# ---------------------------------------------------------------- taking it
B = pose(torso=(16, 0), hips=(6, 0), la=(-88, 0, -24, -112), ra=(-84, 0, 24, -116), legs=(-34, 52, -18, 6, 46, -30), head=(14, 0))
clip("block", [(1, B), (13, {**B, "UpperTorso": X(18)}), (25, B)], "BEZIER")
H = pose(torso=(-24, 22), hips=(-6, 0), la=(-40, -40, 0, -30), ra=(-20, 40, 0, -40), legs=(-26, 20, -4, 20, 30, -20), head=(-30, 30, 14), jaw=18, at=(0, 0.2, 0))
clip("hit", [(1, pose(torso=(-8, 8), legs=STANCE, head=(-10, 12), jaw=8)), (3, H), (6, {**H, "UpperTorso": X(-18, 0, 16)}), (10, guard)])
def daze(a, k):
    return pose(torso=(20 + 6 * k, 0, 12 * a), hips=(6, 0, 0), la=(-8, -8 - 6 * a, 0, -12), ra=(-8, 8 - 6 * a, 0, -12), legs=(-20, 40, -20, -4, 38, -22), head=(16, 0, 26 * a), jaw=12)
clip("stunned", [(1, daze(1, 0)), (9, daze(0, 1)), (17, daze(-1, 0)), (25, daze(0, 1)), (33, daze(1, 0))], "BEZIER")
FLAT = dict(Root=X(-88))
air = pose(torso=(20, 0), hips=(10, 0), la=(-110, -30, 0, -20), ra=(-100, 30, 0, -20), legs=(-60, 30, 0, -48, 40, 0), head=(24, 0), jaw=26, at=(0, -0.8, 1.0), air=True, Root=X(-46))
lie = pose(torso=(-2, 0), la=(-20, -70, 0, -10), ra=(-10, 60, 0, -20), legs=(-14, 24, 0, 2, 6, 0), head=(-8, 24), jaw=16, at=(0, -3.2, 0), **FLAT)
clip("down", [(1, pose(torso=(-20, 10), legs=STANCE, head=(-20, 0), jaw=16)), (4, air), (9, lie), (11, {**lie, "at": (0, -3.2, 0.25), "air": True, "UpperTorso": X(14), "LeftUpperLeg": X(-34)}), (14, lie), (20, lie)])
clip("getup", [(1, lie), (5, pose(torso=(50, 0), hips=(30, 0), la=(40, -20, 0, -10), ra=(40, 20, 0, -10), legs=(-70, 110, -30, -60, 112, -30), head=(-20, 0), at=(0, -1.6, 0), Root=X(-30))),
               (9, pose(torso=(30, 0), hips=(12, 0), la=GL, ra=GR, legs=(-60, 92, -30, -40, 88, -36), head=(-20, 0))), (13, guard)], "BEZIER")
knees = pose(torso=(20, 0), hips=(6, 0), la=(0, -8, 0, -6), ra=(0, 8, 0, -6), legs=(-6, 104, 30, 2, 102, 30), head=(30, 0, 20), jaw=20)
prone = pose(torso=(-2, 0), la=(-150, -30, 0, -20), ra=(20, 24, 0, -10), legs=(4, 10, 40, -4, 16, 40), head=(-6, 50), jaw=20, at=(0, 3.0, 0), Root=X(88))
clip("ko", [(1, pose(torso=(-24, 20), legs=STANCE, head=(-34, 0, 20), jaw=26)), (5, pose(torso=(-10, -14), legs=(-20, 40, -20, 4, 40, -24), head=(10, 30, -20), jaw=6)),
            (12, knees), (17, {**knees, "UpperTorso": X(26, 6), "Head": X(34, -16)}), (23, prone), (25, {**prone, "at": (0, 3.0, 0.15), "air": True}), (27, prone), (36, prone)])
def cheer(k):
    return pose(torso=(-8, 8 * k), la=(-168 + 14 * k, -16, 0, -24), ra=(-168 - 14 * k, 16, 0, -24), legs=(-26, 46, -20, -18, 46, -26) if k > 0 else (-6, 8, -2, 4, 8, -4), head=(-14, 8 * k), jaw=20)
clip("win", [(1, cheer(1)), (7, {**cheer(-1), "at": (0, 0, 0.8), "air": True}), (13, cheer(1)), (19, {**mirror(cheer(-1)), "at": (0, 0, 0.8), "air": True}), (25, cheer(1))], "BEZIER")

# ---------------------------------------------------------------- one of a kind
if NAME == "isaac":
    low = pose(torso=(46, -40), hips=(20, 0), la=(50, -10, 0, -10), ra=(70, 20, 0, -40), legs=(-80, 60, 10, 50, 20, -30), head=(-60, 10), jaw=20)
    slash = pose(torso=(40, 48), hips=(18, 10), la=(60, -20, 0, -10), ra=(-96, -50, 20, -6), legs=(40, 20, -30, -80, 60, 10), head=(-56, -30), jaw=34)
    clip("slash", [(1, low), (3, slash), (7, mirror(slash)), (10, {**slash, "Head": X(-50, 30)}), (13, guard)])
    loom = pose(torso=(-6, 0), la=(-160, -20, 0, -40), ra=(-160, 20, 0, -40), legs=(-6, 8, -2, 4, 8, -4), head=(10, 0, 40), jaw=30)
    clip("ambush", [(1, pose(torso=(50, 0), hips=(20, 0), la=(-60, 0, 0, -110), ra=(-60, 0, 0, -110), legs=(-80, 120, -36, -70, 120, -40), head=(10, 0))), (4, loom), (6, loom),
                    (8, pose(torso=(40, 0), hips=(14, 0), la=(-70, 0, -14, -8), ra=(-70, 0, 14, -8), legs=(-50, 50, 0, 20, 30, -24), head=(-36, 0, -30), jaw=40, at=(0, -0.5, 0))), (16, guard)])
if NAME == "luke":
    raised = pose(torso=(-20, 0), hips=(-6, 0), la=(-190, -14, 0, -30), ra=(-190, 14, 0, -30), legs=(-10, 18, -6, 8, 18, -8), head=(-20, 0), jaw=10)
    smash = pose(torso=(64, 0), hips=(28, 0), la=(-88, 0, -8, -6), ra=(-88, 0, 8, -6), legs=(-86, 104, -20, -70, 104, -30), head=(-50, 0), jaw=34)
    clip("pound", [(1, guard), (7, raised), (9, {**raised, "UpperTorso": X(-26)}), (11, smash), (15, {**smash, "UpperTorso": X(60)}), (21, guard)])
    def ram(k):
        return pose(torso=(52, 30), hips=(20, 10), la=(20, -30, 0, -70), ra=(-60, 0, 40, -110), legs=(-70, 50, 10, 40, 60, -24) if k > 0 else (40, 60, -24, -70, 50, 10), head=(-46, -30), jaw=24)
    clip("charge", [(1, ram(1)), (4, ram(-1)), (7, ram(1))])
if NAME == "abe":
    s = pose(torso=(-10, -20), la=(30, -50, 0, -30), ra=(40, 60, 0, -20), legs=(-60, 96, -20, -104, 8, 20), head=(34, 14), jaw=8, at=(0, -1.2, 0), Root=X(-44))
    clip("slide", [(1, s), (3, {**s, "Head": X(30, 4, 10)}), (5, s)])
if NAME == "nick":
    load = pose(torso=(-10, -20), la=(-120, -20, 0, -30), ra=(-120, 14, 0, -90), legs=(-80, 100, -10, -10, 70, -30), head=(-10, 10), air=True)
    top = pose(torso=(-24, -10), la=(-60, -40, 0, -30), ra=(-196, 6, 0, -14), legs=(-90, 110, -10, 20, 80, -30), head=(-4, 0), jaw=20, air=True)
    slam = pose(torso=(58, 24), hips=(24, 0), la=(40, -40, 0, -20), ra=(-70, 0, -6, -4), legs=(-90, 104, -20, -40, 100, -40), head=(-44, -10), jaw=36)
    clip("dunk", [(1, load), (6, top), (10, top), (13, slam), (20, guard)])
if NAME == "valentino":
    aim = pose(torso=(4, -30), la=(-88, 0, 26, -10), ra=(-20, 12, 0, -90), legs=STANCE, head=(-2, 26), jaw=4)
    clip("spray", [(1, pose(torso=(4, 10), la=(-40, 0, 0, -110), ra=(-40, 0, 0, -110), legs=STANCE)), (5, aim)] +
         [(f, {**aim, "LeftLowerArm": X(-10 if i % 2 else -24), "UpperTorso": X(4, 0, -30 + (6 if i % 2 else 0))}) for i, f in enumerate(range(7, 18, 2))] + [(22, guard)])
    spin = pose(torso=(10, 60), hips=(4, 20), la=(-90, 0, 60, -4), ra=(-90, 0, -60, -4), legs=(-40, 50, -10, 30, 30, -26), head=(-8, 0), jaw=20)
    clip("counter", [(1, {**spin, "Root": [("Z", -170)]}), (2, {**spin, "Root": [("Z", -90)]}), (4, {**spin, "Root": [("Z", 0)]}), (7, spin), (12, guard)])
if NAME == "elliot":
    gather = pose(torso=(20, 0), hips=(6, 0), la=(-70, 0, -30, -100), ra=(-70, 0, 30, -100), legs=(-50, 76, -26, -36, 74, -34), head=(24, 0))
    burst = pose(torso=(-20, 0), hips=(-4, 0), la=(-90, -20, 84, -6), ra=(-90, 20, -84, -6), legs=(-20, 16, -4, 18, 14, -14), head=(-26, 0), jaw=34)
    clip("blast", [(1, guard), (6, gather), (8, gather), (10, burst), (16, burst), (20, guard)])
if NAME == "dele":
    j = pose(torso=(-10, 0, 14), la=(-90, 0, 30, -6), ra=(-90, 0, -30, -6), legs=STANCE, head=(10, 0, 40), jaw=26)
    clip("burst", [(1, pose(torso=(26, 0), la=(-60, 0, 0, -120), ra=(-60, 0, 0, -120), legs=(-40, 60, -20, -20, 60, -30), head=(20, 0))), (6, pose(torso=(30, 0, -10), la=(-70, 0, -10, -110), ra=(-70, 0, 10, -110), legs=(-40, 60, -20, -20, 60, -30), head=(20, 0, -30)))] +
         [(f, {**j, "Head": X(10, -40 if i % 2 else 40), "UpperTorso": X(-10, -14 if i % 2 else 14)}) for i, f in enumerate((7, 9, 11, 13))] + [(18, guard)])

# ---------------------------------------------------------------- tidy, check, export
for act in list(bpy.data.actions):
    n = act.name
    if n.startswith(NAME + "_"):
        short = n[len(NAME) + 1:]
        if short not in KEEP:
            bpy.data.actions.remove(act); continue
        act.name = n = short
        if n in LOOPS:
            act.use_frame_range = True
            act.frame_end = act.frame_end + 1  # include the frame that matches the first
report = {}
for act in bpy.data.actions:
    arm.animation_data.action = act
    f0, f1 = (int(v) for v in act.frame_range); low = 9; pos = []
    for f in range(f0, f1 + 1):
        scene.frame_set(f); low = min(low, lowest())
        pos.append(np.concatenate([np.array(pb.matrix.translation) for pb in pbs if pb.name not in PROPS]))
    report[act.name] = {"frames": f1 - f0, "low": round(low * STUD, 3), "seam": round(float(np.abs(pos[0] - pos[-1]).max()) * STUD, 3) if act.name in LOOPS else None}

if SHEETS:
    scene.render.engine = "BLENDER_WORKBENCH"; sh = scene.display.shading; sh.light = "STUDIO"; sh.color_type = "TEXTURE"
    scene.render.resolution_x, scene.render.resolution_y = 200, 220
    for o in list(bpy.data.objects):
        if o.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(o)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); scene.collection.objects.link(cam); scene.camera = cam
    cam.location = (13, -13, 6); cam.rotation_euler = (Vector((0, 0, 3.4)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    for act in bpy.data.actions:
        if act.name in ("walk", "idle", "jumpscare"):
            continue
        arm.animation_data.action = act; f0, f1 = act.frame_range
        for i in range(12):
            scene.frame_set(int(round(f0 + (f1 - f0) * i / 11)))
            scene.render.filepath = os.path.join(SHEETS, f"{NAME}__{act.name}__{i}.png"); bpy.ops.render.render(write_still=True)

arm.animation_data.action = bpy.data.actions["idle"]; scene.frame_set(1)
arm.scale = (STUD,) * 3
if mesh.parent != arm:
    mesh.scale = (STUD,) * 3
for o in bpy.data.objects:
    o.select_set(o in (arm, mesh))
bpy.context.view_layer.objects.active = arm
path = os.path.join(OUT, f"{NAME}.glb")
bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_animations=True, export_animation_mode="ACTIONS",
                          export_force_sampling=True, export_anim_slide_to_zero=True, export_optimize_animation_size=True, export_def_bones=False, export_skins=True, export_yup=True)
print("FIGHT_RESULT " + json.dumps({"name": NAME, "bytes": os.path.getsize(path), "clips": report}))
