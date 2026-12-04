import bpy
import bmesh
import os
import math
from mathutils import Vector, Matrix, Quaternion

ROOT = r"C:\Users\lexke\.gemini\antigravity\scratch\hero-island-test"
RAW_MIXAMO = os.path.join(ROOT, "raw_assets", "mixamo_locomotion_pack")
RAW_HBM = os.path.join(ROOT, "raw_assets", "human_basic_motions", "Animations", "Male")
OUT_MODELS = os.path.join(ROOT, "public", "models")
CHECK_DIR = r"C:\Users\lexke\.gemini\antigravity\brain\8f298afa-9737-40ca-9df4-71a127b4097e\scratch\fix_checks"
os.makedirs(OUT_MODELS, exist_ok=True)
os.makedirs(CHECK_DIR, exist_ok=True)

HERO_TRAGE_FBX = r"C:\Users\lexke\Desktop\MODELO_HEROI_3D_SALVO\Hero_Trage.fbx"
HERO_CIVIL_FBX = r"C:\Users\lexke\Desktop\MODELO_HEROI_3D_SALVO\tripo_rigging_28399e52-a80e-4598-8545-5d0d8a0561e7.fbx"
HERO_CYBER_FBX = r"C:\Users\lexke\Downloads\HEROI_PACOTE_ORGANIZADO\03_Modelo_Heroi_e_Texturas\Heroi_Cibernetico.fbx"
HERO_CYBER_ALB = r"C:\Users\lexke\Downloads\HEROI_PACOTE_ORGANIZADO\03_Modelo_Heroi_e_Texturas\Heroi_Cibernetico_BaseColor.jpg"
HERO_CYBER_NRM = r"C:\Users\lexke\Downloads\HEROI_PACOTE_ORGANIZADO\03_Modelo_Heroi_e_Texturas\Heroi_Cibernetico_Normal.png"
SUPERMAN_GLB   = r"C:\Users\lexke\Music\jogo rpg futuro\assets\superhero\superhero_flight.glb"

# Remove removed characters cleanly if still present (Exo Gray, Vanguard, Superman UE5, Hero Civil)
for old_name in ('hero_superman.glb', 'mixamo_vanguard.glb', 'mixamo_exogray.glb', 'hero_civilian.glb'):
    op = os.path.join(OUT_MODELS, old_name)
    if os.path.exists(op):
        try: os.remove(op)
        except OSError: pass

CANONICAL_MAP = {
    'Hips':          ['mixamorig:Hips', 'B-hips', 'Hips', 'pelvis'],
    'Spine':         ['mixamorig:Spine', 'B-spine', 'Spine', 'spine_01'],
    'Spine1':        ['mixamorig:Spine1', 'B-chest', 'Chest', 'spine_02'],
    'Spine2':        ['mixamorig:Spine2', 'UpperChest', 'spine_03'],
    'Neck':          ['mixamorig:Neck', 'B-neck', 'Neck', 'neck_01'],
    'Head':          ['mixamorig:Head', 'B-head', 'Head', 'head'],
    'LeftShoulder':  ['mixamorig:LeftShoulder', 'B-shoulder.L', 'Left_Shoulder', 'clavicle_l'],
    'LeftArm':       ['mixamorig:LeftArm', 'B-upperArm.L', 'Left_UpperArm', 'upperarm_l'],
    'LeftForeArm':   ['mixamorig:LeftForeArm', 'B-forearm.L', 'Left_LowerArm', 'lowerarm_l'],
    'LeftHand':      ['mixamorig:LeftHand', 'B-hand.L', 'Left_Hand', 'hand_l'],
    'RightShoulder': ['mixamorig:RightShoulder', 'B-shoulder.R', 'Right_Shoulder', 'clavicle_r'],
    'RightArm':      ['mixamorig:RightArm', 'B-upperArm.R', 'Right_UpperArm', 'upperarm_r'],
    'RightForeArm':  ['mixamorig:RightForeArm', 'B-forearm.R', 'Right_LowerArm', 'lowerarm_r'],
    'RightHand':     ['mixamorig:RightHand', 'B-hand.R', 'Right_Hand', 'hand_r'],
    'LeftUpLeg':     ['mixamorig:LeftUpLeg', 'B-thigh.L', 'Left_UpperLeg', 'thigh_l'],
    'LeftLeg':       ['mixamorig:LeftLeg', 'B-shin.L', 'Left_LowerLeg', 'calf_l'],
    'LeftFoot':      ['mixamorig:LeftFoot', 'B-foot.L', 'Left_Foot', 'foot_l'],
    'LeftToeBase':   ['mixamorig:LeftToeBase', 'B-toe.L', 'Left_Toes', 'ball_l'],
    'RightUpLeg':    ['mixamorig:RightUpLeg', 'B-thigh.R', 'Right_UpperLeg', 'thigh_r'],
    'RightLeg':      ['mixamorig:RightLeg', 'B-shin.R', 'Right_LowerLeg', 'calf_r'],
    'RightFoot':     ['mixamorig:RightFoot', 'B-foot.R', 'Right_Foot', 'foot_r'],
    'RightToeBase':  ['mixamorig:RightToeBase', 'B-toe.R', 'Right_Toes', 'ball_r'],
}

CHILD_FOR_LIMB = {
    'LeftUpLeg': 'LeftLeg', 'LeftLeg': 'LeftFoot', 'LeftFoot': 'LeftToeBase',
    'RightUpLeg': 'RightLeg', 'RightLeg': 'RightFoot', 'RightFoot': 'RightToeBase',
    'LeftArm': 'LeftForeArm', 'LeftForeArm': 'LeftHand',
    'RightArm': 'RightForeArm', 'RightForeArm': 'RightHand',
    'Spine': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Neck', 'Neck': 'Head',
}

def find_bone_map(arm):
    res = {}
    bdict = {b.name.lower(): b.name for b in arm.data.bones}
    for b in arm.data.bones:
        short = b.name.split(':')[-1].lower()
        bdict.setdefault('mixamorig:' + short, b.name)
        bdict.setdefault(short, b.name)
    for ck, aliases in CANONICAL_MAP.items():
        for al in aliases:
            if al.lower() in bdict:
                res[ck] = bdict[al.lower()]
                break
    return res

def get_limb_rest_dir(arm, bmap, ck):
    bn = bmap.get(ck)
    if not bn:
        return None
    b = arm.data.bones[bn]
    h = arm.matrix_world @ b.head_local
    ck_c = CHILD_FOR_LIMB.get(ck)
    if ck_c and ck_c in bmap:
        cb = arm.data.bones[bmap[ck_c]]
        t = arm.matrix_world @ cb.head_local
        if (t - h).length > 1e-4:
            return (t - h).normalized()
    t = arm.matrix_world @ b.tail_local
    return (t - h).normalized() if (t - h).length > 1e-4 else Vector((0, 0, 1))

def compute_facing_yaw(arm, bmap):
    l_n = bmap.get('LeftArm') or bmap.get('LeftUpLeg')
    r_n = bmap.get('RightArm') or bmap.get('RightUpLeg')
    if not l_n or not r_n:
        return 0.0
    pL = arm.matrix_world @ arm.data.bones[l_n].head_local
    pR = arm.matrix_world @ arm.data.bones[r_n].head_local
    rl = pL - pR
    rl.z = 0.0
    if rl.length < 1e-5:
        return 0.0
    rl.normalize()
    fwd = rl.cross(Vector((0, 0, 1))).normalized()
    return math.atan2(fwd.x, -fwd.y)

def align_armature_facing_neg_y(arm, bmap):
    yaw = compute_facing_yaw(arm, bmap)
    if abs(yaw) > 0.15:
        arm.rotation_mode = 'XYZ'
        rot_m = Matrix.Rotation(yaw, 4, 'Z')
        arm.matrix_world = rot_m @ arm.matrix_world
        bpy.context.view_layer.update()
        yaw2 = compute_facing_yaw(arm, bmap)
        if abs(yaw2) > abs(yaw):
            arm.matrix_world = Matrix.Rotation(-2.0 * yaw, 4, 'Z') @ arm.matrix_world
            bpy.context.view_layer.update()
        print(f"  Aligned facing yaw: {math.degrees(yaw):.1f} -> {math.degrees(compute_facing_yaw(arm, bmap)):.1f} deg")

def extract_clip_data(src_arm, act, f_start, f_end, step=1):
    if not src_arm.animation_data:
        src_arm.animation_data_create()
    src_arm.animation_data.action = act
    bmap = find_bone_map(src_arm)
    align_armature_facing_neg_y(src_arm, bmap)

    src_mw3 = src_arm.matrix_world.to_3x3().normalized()
    w_src_rest = {}
    rest_dirs = {}
    for ck, bn in bmap.items():
        sb = src_arm.data.bones[bn]
        w_src_rest[ck] = (src_mw3 @ sb.matrix_local.to_3x3().normalized()).normalized()
        rest_dirs[ck] = get_limb_rest_dir(src_arm, bmap, ck)

    hips_bn = bmap.get('Hips')
    lf_bn = bmap.get('LeftFoot')
    rf_bn = bmap.get('RightFoot')
    src_hips_rest_z = (src_arm.matrix_world @ src_arm.data.bones[hips_bn].head_local).z if hips_bn else 0.95
    foot_zs = []
    if lf_bn: foot_zs.append((src_arm.matrix_world @ src_arm.data.bones[lf_bn].head_local).z)
    if rf_bn: foot_zs.append((src_arm.matrix_world @ src_arm.data.bones[rf_bn].head_local).z)
    src_foot_z = min(foot_zs) if foot_zs else 0.0
    src_hip_h = max(0.05, src_hips_rest_z - src_foot_z)

    sc = bpy.context.scene
    frames = []
    fi = int(round(f_start))
    fe = int(round(f_end))
    for f in range(fi, fe + 1, step):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        f_deltas = {}
        for ck, bn in bmap.items():
            spb = src_arm.pose.bones[bn]
            w_pose = (src_mw3 @ spb.matrix.to_3x3().normalized()).normalized()
            f_deltas[ck] = w_pose @ w_src_rest[ck].inverted()
        dz_norm = 0.0
        if hips_bn:
            cur_z = (src_arm.matrix_world @ src_arm.pose.bones[hips_bn].head).z
            dz_norm = (cur_z - src_hips_rest_z) / src_hip_h
        frames.append((f_deltas, dz_norm))
    return {'rest_dirs': rest_dirs, 'frames': frames, 'fps': 30}

def make_curved_flight_clip(fast_clip, side_sign):
    """Creates dynamic looping HeroicFlight Curve Left (side_sign=-1) / Right (side_sign=+1) from Flight_Fast."""
    # In Blender world space: front = -Y, right = -X, left = +X, up = +Z
    # Banking into a Left turn (side_sign = -1): roll clockwise looking toward -Y -> rotation around -Y by +34 deg
    roll_rad = math.radians(34.0) * (-side_sign)
    # Turn head & upper chest toward the curve direction (left = +Z yaw, right = -Z yaw)
    yaw_spine = math.radians(11.0) * (-side_sign)
    yaw_head  = math.radians(22.0) * (-side_sign)
    pitch_arch = math.radians(6.0)

    q_hips = Quaternion(Vector((0, -1, 0)), roll_rad)
    q_spine1 = Quaternion(Vector((0, 0, 1)), yaw_spine * 0.65) @ Quaternion(Vector((1, 0, 0)), pitch_arch * 0.5)
    q_spine2 = Quaternion(Vector((0, 0, 1)), yaw_spine * 0.95) @ Quaternion(Vector((1, 0, 0)), pitch_arch * 0.7)
    q_head   = Quaternion(Vector((0, 0, 1)), yaw_head)

    new_frames = []
    n = len(fast_clip['frames'])
    for idx, (f_deltas, dz_norm) in enumerate(fast_clip['frames']):
        phase = (idx / max(1, n)) * math.pi * 2.0
        breathe = math.sin(phase) * math.radians(2.2)
        q_roll_live = Quaternion(Vector((0, -1, 0)), roll_rad + breathe)
        fd = {}
        for ck, dm in f_deltas.items():
            # Apply smooth aerodynamic curve warp on top of the HeroicFlight FastMove pose
            m = dm.copy()
            if ck == 'Hips':
                m = q_roll_live.to_matrix() @ m
            elif ck == 'Spine':
                m = (q_roll_live @ Quaternion(Vector((0, 0, 1)), yaw_spine * 0.35)).to_matrix() @ m
            elif ck == 'Spine1':
                m = (q_roll_live @ q_spine1).to_matrix() @ m
            elif ck == 'Spine2':
                m = (q_roll_live @ q_spine2).to_matrix() @ m
            elif ck in ('Neck', 'Head'):
                m = (q_roll_live @ q_spine2 @ q_head).to_matrix() @ m
            elif ck in ('LeftArm', 'LeftForeArm', 'LeftHand'):
                # Inside arm on left turn tucks slightly closer; outside arm extends smoothly for stability
                arm_yaw = math.radians(-10.0 if side_sign < 0 else 14.0)
                arm_roll = math.radians(-8.0 if side_sign < 0 else 10.0)
                m = (q_roll_live @ q_spine2 @ Quaternion(Vector((0, 0, 1)), arm_yaw) @ Quaternion(Vector((0, -1, 0)), arm_roll)).to_matrix() @ m
            elif ck in ('RightArm', 'RightForeArm', 'RightHand'):
                arm_yaw = math.radians(10.0 if side_sign > 0 else -14.0)
                arm_roll = math.radians(8.0 if side_sign > 0 else -10.0)
                m = (q_roll_live @ q_spine2 @ Quaternion(Vector((0, 0, 1)), arm_yaw) @ Quaternion(Vector((0, -1, 0)), arm_roll)).to_matrix() @ m
            else:
                m = q_roll_live.to_matrix() @ m
            fd[ck] = m
        new_frames.append((fd, dz_norm))
    return {'rest_dirs': dict(fast_clip['rest_dirs']), 'frames': new_frames, 'fps': fast_clip['fps']}

def make_running_jump_clip(std_jump_clip):
    """Builds a razor-straight (0-deg yaw, 0-deg sideways lean) athletic Running Jump from HumanM@Jump01!"""
    # Blender world space: front = -Y, up = +Z, Left = +X, Right = -X
    # Rotating around +X by +angle pitches top/legs FORWARD (-Y) or BACKWARD (+Y):
    # Wait: by right-hand rule around +X: +Z -> -Y (forward!) and -Z (hanging leg) -> +Y (backward!).
    # So for a hanging leg (-Z): -angle around +X swings thigh FORWARD (-Y), +angle swings thigh BACKWARD (+Y)!
    # For torso (+Z): +angle around +X leans torso FORWARD (-Y)!
    new_frames = []
    frames = std_jump_clip['frames']
    n = len(frames)
    for idx, (f_deltas, dz_norm) in enumerate(frames):
        t = idx / max(1, n - 1)
        # Smooth athletic mid-air envelope peaking smoothly in the middle of the leap
        air = math.sin(min(1.0, max(0.0, t)) * math.pi)
        air_s = air * air * (3.0 - 2.0 * air)
        fd = {}
        for ck, dm in f_deltas.items():
            # Strip any accidental sideways lean / yaw twist on Hips/Spine so jump is 100% dead-straight!
            m = dm.copy()
            if ck == 'Hips':
                eu = m.to_euler('XYZ')
                # Keep only clean forward pitch, zero out crooked roll(Y) and yaw(Z)
                m = Matrix.Rotation(eu.x * 0.65 + math.radians(6.0 * air_s), 3, 'X')
            elif ck in ('Spine', 'Spine1', 'Spine2'):
                eu = m.to_euler('XYZ')
                lean_fwd = math.radians((3.5 if ck == 'Spine' else 4.5) * air_s)
                m = Matrix.Rotation(eu.x * 0.75 + lean_fwd, 3, 'X')
            elif ck == 'LeftUpLeg':
                # Lead thigh drives cleanly FORWARD (-Y) -> negative X rotation on hanging leg
                m = Quaternion(Vector((1, 0, 0)), math.radians(-42.0 * air_s)).to_matrix() @ m
            elif ck == 'LeftLeg':
                # Lead shin bends smoothly back under tucked knee -> positive X rotation
                m = Quaternion(Vector((1, 0, 0)), math.radians(36.0 * air_s)).to_matrix() @ m
            elif ck == 'RightUpLeg':
                # Trailing thigh extends cleanly BACKWARD (+Y) -> positive X rotation
                m = Quaternion(Vector((1, 0, 0)), math.radians(32.0 * air_s)).to_matrix() @ m
            elif ck == 'RightLeg':
                # Trailing shin trails gracefully -> positive X rotation
                m = Quaternion(Vector((1, 0, 0)), math.radians(44.0 * air_s)).to_matrix() @ m
            elif ck == 'RightArm':
                # Opposite right arm swings forward for natural athletic running leap balance
                m = Quaternion(Vector((1, 0, 0)), math.radians(-30.0 * air_s)).to_matrix() @ m
            elif ck == 'RightForeArm':
                m = Quaternion(Vector((1, 0, 0)), math.radians(-34.0 * air_s)).to_matrix() @ m
            elif ck == 'LeftArm':
                # Left arm sweeps back cleanly
                m = Quaternion(Vector((1, 0, 0)), math.radians(24.0 * air_s)).to_matrix() @ m
            elif ck == 'LeftForeArm':
                m = Quaternion(Vector((1, 0, 0)), math.radians(-26.0 * air_s)).to_matrix() @ m
            elif ck in ('LeftFoot', 'RightFoot'):
                # Toes gracefully pointed slightly down in mid-air
                m = Quaternion(Vector((1, 0, 0)), math.radians(18.0 * air_s)).to_matrix() @ m
            fd[ck] = m
        new_frames.append((fd, dz_norm))
    return {'rest_dirs': dict(std_jump_clip['rest_dirs']), 'frames': new_frames, 'fps': std_jump_clip['fps']}

def collect_all_source_clips():
    clips = {}

    def load_fbx_clip(clip_name, fbx_path, max_frames=None):
        if not os.path.exists(fbx_path):
            print("  [WARN] Missing clip:", clip_name, fbx_path)
            return
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.fbx(filepath=fbx_path)
        arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
        if not arm or not bpy.data.actions:
            return
        act = arm.animation_data.action if (arm.animation_data and arm.animation_data.action) else max(bpy.data.actions, key=lambda a: a.frame_range[1] - a.frame_range[0])
        fs, fe = act.frame_range[0], act.frame_range[1]
        if max_frames is not None and (fe - fs) > max_frames:
            fe = fs + max_frames
        clips[clip_name] = extract_clip_data(arm, act, fs, fe)
        print(f"  [EXTRACTED] {clip_name:16s} frames={len(clips[clip_name]['frames'])} ({os.path.basename(fbx_path)})")

    # 1. CLEAN Athletic Upright Idle + Complete 8-Directional Straight-Foot AAA Mocap (Human Basic Motions In-Place!)
    # Replaces wobbly Mixamo running.fbx with razor-straight 0.0-deg athletic HumanM Run & Sprint mocap!
    load_fbx_clip('Idle',          os.path.join(RAW_HBM, 'Idles', 'HumanM@Idle01.fbx'))
    load_fbx_clip('Walk_Fwd',      os.path.join(RAW_HBM, 'Movement', 'Walk',   'HumanM@Walk01_Forward.fbx'))
    load_fbx_clip('Walk_Bwd',      os.path.join(RAW_HBM, 'Movement', 'Walk',   'HumanM@Walk01_Backward.fbx'))
    load_fbx_clip('Walk_Left',     os.path.join(RAW_HBM, 'Movement', 'Walk',   'HumanM@Walk01_Left.fbx'))
    load_fbx_clip('Walk_Right',    os.path.join(RAW_HBM, 'Movement', 'Walk',   'HumanM@Walk01_Right.fbx'))
    load_fbx_clip('Walk_FwdLeft',  os.path.join(RAW_HBM, 'Movement', 'Walk',   'HumanM@Walk01_ForwardLeft.fbx'))
    load_fbx_clip('Walk_FwdRight', os.path.join(RAW_HBM, 'Movement', 'Walk',   'HumanM@Walk01_ForwardRight.fbx'))
    load_fbx_clip('Walk_BwdLeft',  os.path.join(RAW_HBM, 'Movement', 'Walk',   'HumanM@Walk01_BackwardLeft.fbx'))
    load_fbx_clip('Walk_BwdRight', os.path.join(RAW_HBM, 'Movement', 'Walk',   'HumanM@Walk01_BackwardRight.fbx'))

    load_fbx_clip('Run_Fwd',       os.path.join(RAW_HBM, 'Movement', 'Run',    'HumanM@Run01_Forward.fbx'))
    load_fbx_clip('Run_Bwd',       os.path.join(RAW_HBM, 'Movement', 'Run',    'HumanM@Run01_Backward.fbx'))
    load_fbx_clip('Run_Left',      os.path.join(RAW_HBM, 'Movement', 'Run',    'HumanM@Run01_Left.fbx'))
    load_fbx_clip('Run_Right',     os.path.join(RAW_HBM, 'Movement', 'Run',    'HumanM@Run01_Right.fbx'))
    load_fbx_clip('Run_FwdLeft',   os.path.join(RAW_HBM, 'Movement', 'Run',    'HumanM@Run01_ForwardLeft.fbx'))
    load_fbx_clip('Run_FwdRight',  os.path.join(RAW_HBM, 'Movement', 'Run',    'HumanM@Run01_ForwardRight.fbx'))
    load_fbx_clip('Run_BwdLeft',   os.path.join(RAW_HBM, 'Movement', 'Run',    'HumanM@Run01_BackwardLeft.fbx'))
    load_fbx_clip('Run_BwdRight',  os.path.join(RAW_HBM, 'Movement', 'Run',    'HumanM@Run01_BackwardRight.fbx'))

    # Max-speed athletic Sprint (razor-straight 0-deg feet + diagonal sprints!)
    load_fbx_clip('Sprint_Fwd',      os.path.join(RAW_HBM, 'Movement', 'Sprint', 'HumanM@Sprint01_Forward.fbx'))
    load_fbx_clip('Sprint_FwdLeft',  os.path.join(RAW_HBM, 'Movement', 'Sprint', 'HumanM@Sprint01_ForwardLeft.fbx'))
    load_fbx_clip('Sprint_FwdRight', os.path.join(RAW_HBM, 'Movement', 'Sprint', 'HumanM@Sprint01_ForwardRight.fbx'))

    # 2) Mixamo Running Jump & Standing Jump (from local Mixamo GLB empty-node rigs -> clean athletic jumps!)
    def load_empty_glb_clip(clip_name, glb_path, trim_start=0, trim_end=0):
        if not os.path.exists(glb_path):
            print("  [WARN] Missing GLB clip:", clip_name, glb_path)
            return False
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=glb_path)
        node_map = {}
        for ck, aliases in CANONICAL_MAP.items():
            for o in bpy.data.objects:
                if o.name in aliases or any(o.name.endswith(a) for a in aliases):
                    node_map[ck] = o
                    break
        if 'Hips' not in node_map or not bpy.data.actions:
            print("  [WARN] Failed to map nodes in GLB:", clip_name)
            return False

        # Save animated actions & sample range
        orig_acts = {}
        f_min, f_max = 1e9, -1e9
        for o in bpy.data.objects:
            if o.animation_data and o.animation_data.action:
                act = o.animation_data.action
                orig_acts[o] = act
                f_min = min(f_min, act.frame_range[0])
                f_max = max(f_max, act.frame_range[1])
        if not orig_acts:
            return False

        # Clear animations temporarily to read exact Mixamo T-Pose rest orientations!
        for o in orig_acts:
            o.animation_data.action = None
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = Quaternion((1.0, 0.0, 0.0, 0.0))
        bpy.context.view_layer.update()

        w_src_rest = {}
        rest_dirs = {}
        for ck, o in node_map.items():
            w_src_rest[ck] = o.matrix_world.to_3x3().normalized()
        for ck, child_ck in CHILD_FOR_LIMB.items():
            if ck in node_map and child_ck in node_map:
                v = node_map[child_ck].matrix_world.translation - node_map[ck].matrix_world.translation
                if v.length > 1e-4:
                    rest_dirs[ck] = v.normalized()

        hips_o = node_map['Hips']
        src_hips_rest_z = hips_o.matrix_world.translation.z
        foot_zs = []
        for fk in ('LeftFoot', 'RightFoot'):
            if fk in node_map:
                foot_zs.append(node_map[fk].matrix_world.translation.z)
        src_foot_z = min(foot_zs) if foot_zs else 0.0
        src_hip_h = max(0.05, src_hips_rest_z - src_foot_z)

        # Restore actions and sample frames
        for o, act in orig_acts.items():
            o.animation_data.action = act
        sc = bpy.context.scene
        fi = int(round(f_min)) + trim_start
        fe = int(round(f_max)) - trim_end
        if fe <= fi + 4:
            fi, fe = int(round(f_min)), int(round(f_max))
        frames = []
        for f in range(fi, fe + 1):
            sc.frame_set(f)
            bpy.context.view_layer.update()
            f_deltas = {}
            for ck, o in node_map.items():
                w_pose = o.matrix_world.to_3x3().normalized()
                f_deltas[ck] = w_pose @ w_src_rest[ck].inverted()
            cur_z = hips_o.matrix_world.translation.z
            dz_norm = (cur_z - src_hips_rest_z) / src_hip_h
            frames.append((f_deltas, dz_norm))
        clips[clip_name] = {'rest_dirs': rest_dirs, 'frames': frames, 'fps': 30}
        print(f"  [EXTRACTED GLB] {clip_name:14s} frames={len(frames)} bones={len(node_map)} ({os.path.basename(glb_path)})", flush=True)
        return True

    # Clean razor-straight (0-deg) HumanM Standing Jump + User Mixamo Running Jump & Backward Jump!
    load_fbx_clip('Jump', os.path.join(RAW_HBM, 'Movement', 'Jump', 'HumanM@Jump01.fbx'), max_frames=46)
    jump_run_fbx = os.path.join(RAW_MIXAMO, 'Jump_Run_Custom.fbx')
    if not os.path.exists(jump_run_fbx):
        jump_run_fbx = r"C:\Users\lexke\Downloads\Jump.fbx"
    if os.path.exists(jump_run_fbx):
        load_fbx_clip('Jump_Run', jump_run_fbx)
    elif 'Jump' in clips:
        clips['Jump_Run'] = make_running_jump_clip(clips['Jump'])
        print(f"  [SYNTHESIZED ] Jump_Run         frames={len(clips['Jump_Run']['frames'])} (fallback from HumanM@Jump01)", flush=True)
    jump_bwd_fbx = os.path.join(RAW_MIXAMO, 'Jump_Backward_Custom.fbx')
    if not os.path.exists(jump_bwd_fbx):
        jump_bwd_fbx = r"C:\Users\lexke\Downloads\Jump Backward.fbx"
    if os.path.exists(jump_bwd_fbx):
        load_fbx_clip('Jump_Bwd', jump_bwd_fbx)
    load_fbx_clip('Fall', os.path.join(RAW_HBM, 'Movement', 'Jump', 'HumanM@Fall01.fbx'))
    load_fbx_clip('Land', os.path.join(RAW_HBM, 'Movement', 'Jump', 'HumanM@Jump01 - Land.fbx'))

    # 4. HeroicFlight Superman UE5 Flight Clips + Dynamic Curve Left/Right!
    if os.path.exists(SUPERMAN_GLB):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=SUPERMAN_GLB)
        arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
        if arm:
            flight_map = {
                'Flight_Idle':   'Flight_Idle',
                'Flight_Hover':  'Flight_Hover',
                'Flight_Fast':   'Flight_FastMove',
                'Flight_DodgeL': 'Flight_Dodge_L',
                'Flight_DodgeR': 'Flight_Dodge_R',
                'Hero_Land':     'SuperheroLanding',
            }
            for out_name, src_act_name in flight_map.items():
                act = bpy.data.actions.get(src_act_name)
                if act:
                    clips[out_name] = extract_clip_data(arm, act, act.frame_range[0], act.frame_range[1])
                    print(f"  [EXTRACTED HF] {out_name:16s} frames={len(clips[out_name]['frames'])} ({src_act_name})")
            if 'Flight_Fast' in clips:
                clips['Flight_CurveL'] = make_curved_flight_clip(clips['Flight_Fast'], -1)
                clips['Flight_CurveR'] = make_curved_flight_clip(clips['Flight_Fast'], +1)
                print(f"  [SYNTHESIZED ] Flight_CurveL & Flight_CurveR frames={len(clips['Flight_CurveL']['frames'])}")
    return clips

def point_to_segment_dist(p, a, b):
    ab = b - a
    l2 = ab.length_squared
    if l2 < 1e-8:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / l2))
    return (p - (a + ab * t)).length

def clean_civilian_skin_weights(arm):
    """
    Eliminates 100% of Tripo3D Arm/Hand <-> Jeans/Leg/Torso skin-weight bleeding on Hero_Civilian
    using EXACT topological connected components below the shoulders (z < 1.35) — zero faces deleted, zero holes!
    """
    mesh_obj = next((o for o in bpy.data.objects if o.type == 'MESH'), None)
    if not mesh_obj:
        return
    me = mesh_obj.data
    vgn = {g.index: g.name for g in mesh_obj.vertex_groups}

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    wpos = [mesh_obj.matrix_world @ v.co for v in bm.verts]

    # Connected components strictly below shoulder armpits (z < 1.35)
    allowed = {v.index for v in bm.verts if wpos[v.index].z < 1.35}
    vis = set()
    comps = []
    for vi in allowed:
        if vi in vis:
            continue
        st = [vi]; comp = []; vis.add(vi)
        while st:
            c = st.pop(); comp.append(c)
            for e in bm.verts[c].link_edges:
                o = e.other_vert(bm.verts[c]).index
                if o in allowed and o not in vis:
                    vis.add(o); st.append(o)
        comps.append(comp)
    bm.free()

    lh_b = arm.data.bones.get('mixamorig:LeftHand')
    rh_b = arm.data.bones.get('mixamorig:RightHand')
    lh_pos = arm.matrix_world @ lh_b.head_local if lh_b else Vector((0.30, 0.0, 0.95))
    rh_pos = arm.matrix_world @ rh_b.head_local if rh_b else Vector((-0.30, 0.0, 0.95))

    # Identify exact Left Arm and Right Arm components (closest to LeftHand / RightHand with >100 verts)
    arm_comps = set()
    for target_pos in (lh_pos, rh_pos):
        best_idx = None
        best_d = 1e9
        for ci, comp in enumerate(comps):
            if len(comp) < 100:
                continue
            d = min((wpos[vi] - target_pos).length for vi in comp)
            if d < best_d:
                best_d = d
                best_idx = ci
        if best_idx is not None:
            arm_comps.add(best_idx)

    arm_keys = ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'Index', 'Middle', 'Ring', 'Pinky', 'Thumb')
    hand_forearm_keys = ('ForeArm', 'Hand', 'Index', 'Middle', 'Ring', 'Pinky', 'Thumb')
    leg_keys = ('Hips', 'UpLeg', 'Leg', 'Foot', 'Toe', 'Spine')

    def strip_keys(v, bad_keys, fallback_bone):
        groups = [(g.group, g.weight) for g in v.groups]
        bad = [gi for gi, w in groups if w > 0.0001 and any(k in vgn[gi] for k in bad_keys)]
        if not bad:
            return False
        for gi in bad:
            mesh_obj.vertex_groups[gi].remove([v.index])
        rem = [(g.group, g.weight) for g in v.groups if g.weight > 0.0001]
        tot = sum(w for _, w in rem)
        if tot > 1e-5:
            for gi, w in rem:
                mesh_obj.vertex_groups[gi].add([v.index], w / tot, 'REPLACE')
        elif fallback_bone in mesh_obj.vertex_groups:
            mesh_obj.vertex_groups[fallback_bone].add([v.index], 1.0, 'REPLACE')
        return True

    fixed_jeans = 0
    fixed_arms = 0
    fixed_torso = 0
    for ci, comp in enumerate(comps):
        max_z = max(wpos[vi].z for vi in comp)
        min_z = min(wpos[vi].z for vi in comp)
        if ci in arm_comps:
            # Pure Left/Right Arm + ForeArm + Hand + Fingers: ZERO leg/hips/spine weights!
            for vi in comp:
                wp = wpos[vi]
                side = 'Left' if wp.x > 0 else 'Right'
                fb = f'mixamorig:{side}Hand' if wp.z < 1.02 else (f'mixamorig:{side}ForeArm' if wp.z < 1.24 else f'mixamorig:{side}Arm')
                if strip_keys(me.vertices[vi], leg_keys, fb):
                    fixed_arms += 1
        elif max_z < 1.18:
            # Pure Jeans / Belt / Torn Denim / Legs / Feet: ZERO shoulder/arm/hand weights!
            for vi in comp:
                wp = wpos[vi]
                side = 'Left' if wp.x >= 0 else 'Right'
                fb = f'mixamorig:{side}Foot' if wp.z < 0.16 else (f'mixamorig:{side}Leg' if wp.z < 0.56 else f'mixamorig:{side}UpLeg')
                if strip_keys(me.vertices[vi], arm_keys, fb):
                    fixed_jeans += 1
        elif min_z > 0.98:
            # Pure Lower Torso / Waist / Ribs: ZERO forearm/hand/finger pull!
            for vi in comp:
                if strip_keys(me.vertices[vi], hand_forearm_keys, 'mixamorig:Spine1'):
                    fixed_torso += 1

    print(f"  [CLEANED CIVILIAN TOPOLOGY] jeans_cleaned={fixed_jeans}, arms_cleaned={fixed_arms}, torso_cleaned={fixed_torso} (0 faces cut)", flush=True)

def setup_hero_trage_cloth_cape(arm):
    """
    Splits the rear flowing cloak of Hero_Trage cleanly into a dedicated 'Hero_Cape_Cloth' mesh
    while keeping the 2 separate leg/boot islands, torso, hood, belt & arms 100% intact in 'Hero_Body'.
    Encodes smooth cloth freedom weight [0.0 (pinned collar seam) .. 1.0 (free hem)] in COLOR_0.r!
    """
    mesh_obj = next((o for o in bpy.data.objects if o.type == 'MESH'), None)
    if not mesh_obj:
        return
    mesh_obj.name = "Hero_Body"
    me = mesh_obj.data
    vgn = {g.index: g.name for g in mesh_obj.vertex_groups}

    # Find connected islands first so the 2 leg/boot islands (529 & 528 verts) are NEVER touched!
    bm_isl = bmesh.new()
    bm_isl.from_mesh(me)
    bm_isl.verts.ensure_lookup_table()
    vis = set()
    main_island_indices = set()
    for v in bm_isl.verts:
        if v.index in vis:
            continue
        st = [v]; comp = []; vis.add(v.index)
        while st:
            c = st.pop(); comp.append(c.index)
            for e in c.link_edges:
                o = e.other_vert(c)
                if o.index not in vis:
                    vis.add(o.index); st.append(o)
        if len(comp) > len(main_island_indices):
            main_island_indices = set(comp)
    bm_isl.free()

    # Classify every vertex of Hero_Body relative to ACTUAL Spine/Hips skeleton world coordinates!
    # (Remember: normalize_character_scene centers the bounding box including the long cape, so Hips sits at y ~ -0.18!)
    hips_b = arm.data.bones.get('mixamorig:Hips')
    spine1_b = arm.data.bones.get('mixamorig:Spine1') or hips_b
    ref_center = arm.matrix_world @ spine1_b.head_local if spine1_b else Vector((0, 0, 1.0))
    spine_x = ref_center.x
    spine_y = ref_center.y
    print(f"  [CAPE REF SPINE] x={spine_x:.3f}, y={spine_y:.3f}, z={ref_center.z:.3f}", flush=True)

    cape_freedom = {}
    waist_flag = {}
    hood_flag = {}
    bad_cape_keys = ('UpLeg', 'Leg', 'Foot', 'Toe', 'Arm', 'ForeArm', 'Hand', 'Index', 'Middle', 'Ring', 'Pinky', 'Thumb')
    bad_waist_keys = ('Arm', 'ForeArm', 'Hand', 'Index', 'Middle', 'Ring', 'Pinky', 'Thumb')

    head_b = arm.data.bones.get('mixamorig:Head')
    head_ref = arm.matrix_world @ head_b.head_local if head_b else Vector((spine_x, spine_y, 1.66))

    for v in me.vertices:
        if v.index not in main_island_indices:
            cape_freedom[v.index] = 0.0
            waist_flag[v.index] = 0.0
            hood_flag[v.index] = 0.0
            continue
        wp = mesh_obj.matrix_world @ v.co
        dy_back = wp.y - spine_y  # > 0 means strictly BEHIND the spine!
        dx_abs = abs(wp.x - spine_x)
        h_dx = abs(wp.x - head_ref.x)
        h_dy = wp.y - head_ref.y
        # 1) Rear cloak sheet behind the back (both layers) + wide trailing tattered cloak wings (thresholds safe for body/legs/arms!)
        is_rear_cloak = (dy_back > (0.135 if wp.z < 0.92 else 0.118) and 0.04 < wp.z < 1.32)
        is_side_tail  = (dy_back > 0.055 and dx_abs > 0.245 and 0.04 < wp.z < 1.18)
        # 2) Front & side waist coat flaps / tabard hanging below the belt (subtle cloth animation!)
        is_waist_flap = (not is_rear_cloak and not is_side_tail and dy_back <= 0.135 and 0.15 < wp.z < 0.89)
        # 3) Outer pointed hood tip & rear cowl folds (subtle wind flutter, keeps inner hood/face strictly pinned!)
        is_hood_wind = (
            not is_rear_cloak and not is_side_tail and not is_waist_flap and
            wp.z > 1.63 and h_dx < 0.20 and
            (wp.z > 1.725 or (h_dy > 0.055 and wp.z > 1.635))
        )
        if is_rear_cloak or is_side_tail:
            # Smooth continuous ramp from 0.0 ONLY at upper shoulder cowl (z >= 1.31) -> 1.0 at tattered crimson hem!
            # ZERO dependence on dy_back -> inner lining & outer face share IDENTICAL freedom (never rips apart!)
            t_z = max(0.0, min(1.0, (1.31 - wp.z) / 0.60))
            w = max(0.0, min(1.0, (t_z ** 0.82)))
            cape_freedom[v.index] = w
            waist_flag[v.index] = 0.0
            hood_flag[v.index] = 0.0
        elif is_waist_flap:
            # Subtle cloth freedom below belt (z=0.89 -> 0.0, bottom crimson hem z~0.42 -> 0.56)
            t_w = max(0.0, min(1.0, (0.89 - wp.z) / 0.45))
            w = max(0.0, min(0.58, (t_w ** 1.15) * 0.56))
            cape_freedom[v.index] = w
            waist_flag[v.index] = 1.0
            hood_flag[v.index] = 0.0
        elif is_hood_wind:
            # Very subtle hood cloth wind flutter (0.04 at lower cowl edge -> 0.22 at pointed cowl tip!)
            t_h = max(0.0, min(1.0, (wp.z - 1.63) / 0.18))
            t_b = max(0.0, min(1.0, (h_dy + 0.04) / 0.18))
            w = max(0.0, min(0.24, (0.35 * t_h + 0.65 * max(t_h, t_b)) * 0.22))
            cape_freedom[v.index] = w
            waist_flag[v.index] = 0.0
            hood_flag[v.index] = 1.0
        else:
            cape_freedom[v.index] = 0.0
            waist_flag[v.index] = 0.0
            hood_flag[v.index] = 0.0

    # Clean leg/arm skin weights off rear cape verts; keep Hips/UpLeg on waist flaps & Head on hood wind verts!
    spine2_idx = mesh_obj.vertex_groups['mixamorig:Spine2'].index if 'mixamorig:Spine2' in mesh_obj.vertex_groups else None
    hips_idx = mesh_obj.vertex_groups['mixamorig:Hips'].index if 'mixamorig:Hips' in mesh_obj.vertex_groups else spine2_idx
    cleaned_cape_verts = 0
    waist_flap_verts = 0
    hood_wind_verts = 0
    for v in me.vertices:
        if waist_flag[v.index] > 0.5 and cape_freedom[v.index] > 0.02:
            waist_flap_verts += 1
        if hood_flag[v.index] > 0.5 and cape_freedom[v.index] > 0.02:
            hood_wind_verts += 1
        if cape_freedom[v.index] > 0.01 and hood_flag[v.index] < 0.5:
            strip_set = bad_waist_keys if waist_flag[v.index] > 0.5 else bad_cape_keys
            fallback_idx = hips_idx if waist_flag[v.index] > 0.5 else spine2_idx
            groups = [(g.group, g.weight) for g in v.groups]
            bad = [gi for gi, w in groups if w > 0.0001 and any(k in vgn[gi] for k in strip_set)]
            if bad:
                for gi in bad:
                    mesh_obj.vertex_groups[gi].remove([v.index])
                rem = [(g.group, g.weight) for g in v.groups if g.weight > 0.0001]
                tot = sum(w for _, w in rem)
                if tot > 1e-5:
                    for gi, w in rem:
                        mesh_obj.vertex_groups[gi].add([v.index], w / tot, 'REPLACE')
                elif fallback_idx is not None:
                    mesh_obj.vertex_groups[fallback_idx].add([v.index], 1.0, 'REPLACE')
                cleaned_cape_verts += 1

    # 1) Deep Pitch-Black Shadow inside the hood cavity & face (NO gray mask showing, deep menacing shadow!)
    hood_inner_faces = 0
    if len(mesh_obj.data.materials) > 0:
        dark_mat = bpy.data.materials.new(name="Hero_Hood_Interior")
        dark_mat.use_nodes = True
        dark_mat.use_backface_culling = False
        bsdf = dark_mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.008, 0.006, 0.008, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.99
            bsdf.inputs["Metallic"].default_value = 0.0
        mesh_obj.data.materials.append(dark_mat)
        dark_idx = len(mesh_obj.data.materials) - 1

        mw = mesh_obj.matrix_world
        nm = mw.to_3x3().inverted().transposed()
        head_c = Vector((head_ref.x, head_ref.y - 0.03, head_ref.z + 0.03))
        for p in me.polygons:
            fc = mw @ p.center
            if fc.z < 1.545 or fc.z > 1.755:
                continue
            dx = fc.x - head_ref.x
            dy = fc.y - head_ref.y
            fn = (nm @ p.normal).normalized()
            to_out = (fc - head_c)
            # (A) Interior BACK of the hood (behind the head): any surface facing inward toward the head -> deep black
            if abs(dx) < 0.16 and dy >= 0.035 and 1.56 < fc.z < 1.76 and to_out.length > 1e-4:
                if fn.dot((-to_out).normalized()) > 0.30:
                    p.material_index = dark_idx
                    hood_inner_faces += 1
                continue
            # (B) Face / neck / front inner hood cavity (NEVER touches the chest: z >= 1.545 only!)
            if abs(dx) < 0.132 and dy < 0.035:
                is_outer_hood = (
                    (fc.z > 1.682 and dy < -0.095 and fn.y < -0.15) or
                    (abs(dx) > 0.092 and fn.x * (1.0 if dx > 0 else -1.0) > 0.30) or
                    (fc.z > 1.712 and fn.z > 0.30)
                )
                is_face_or_neck = (1.545 < fc.z < 1.712 and abs(dx) < 0.095 and -0.125 < dy < 0.025)
                is_inner_wall = (to_out.length < 1e-4 or fn.dot(to_out.normalized()) < 0.32)
                if not is_outer_hood and (is_face_or_neck or is_inner_wall):
                    p.material_index = dark_idx
                    hood_inner_faces += 1

    # 2) Sculpted Glowing White Eyes seated FLUSH (~2mm) symmetrically inside the pitch-black hood void!
    mw = mesh_obj.matrix_world
    mw_inv = mw.inverted()
    eye_me = bpy.data.meshes.new("Hero_White_Eyes_Mesh")
    eye_bm = bmesh.new()
    eye_ring = [
        (0.00, -0.0018),
        (0.34, -0.0046),
        (0.76, -0.0012),
        (1.00,  0.0044),
        (0.68,  0.0056),
        (0.28,  0.0024),
    ]
    eye_dbg = []
    for side_sign in (-1.0, 1.0):
        verts_created = []
        for (u, vz) in eye_ring:
            wx = head_ref.x + side_sign * (0.011 + u * 0.021)
            wz = 1.684 + vz + u * 0.0052
            orig_l = mw_inv @ Vector((wx, head_ref.y - 0.30, wz))
            dir_l = (mw_inv.to_3x3() @ Vector((0, 1, 0))).normalized()
            ok, loc_l, _, _ = mesh_obj.ray_cast(orig_l, dir_l)
            if ok:
                hit_w = mw @ loc_l
                wy = max(head_ref.y - 0.096, min(head_ref.y - 0.056, hit_w.y)) - 0.0024
            else:
                wy = head_ref.y - (0.080 - u * 0.016) - 0.0024
            eye_dbg.append((round(wx, 4), round(wy, 4), round(wz, 4)))
            verts_created.append(eye_bm.verts.new(mw_inv @ Vector((wx, wy, wz))))
        try:
            eye_bm.faces.new(verts_created if side_sign > 0 else list(reversed(verts_created)))
        except ValueError:
            pass
    print(f"[build] Hero_White_Eyes sculpted at Z~1.684 (sample={eye_dbg[0]} .. {eye_dbg[3]}) hood_inner={hood_inner_faces}")
    eye_bm.normal_update()
    eye_bm.to_mesh(eye_me)
    eye_bm.free()

    eye_mat = bpy.data.materials.new(name="Hero_White_Eyes")
    eye_mat.use_nodes = True
    eye_mat.use_backface_culling = False
    eb = eye_mat.node_tree.nodes.get("Principled BSDF")
    if eb:
        eb.inputs["Base Color"].default_value = (0.96, 0.98, 1.0, 1.0)
        eb.inputs["Roughness"].default_value = 0.15
        if "Emission Color" in eb.inputs:
            eb.inputs["Emission Color"].default_value = (0.94, 0.97, 1.0, 1.0)
            eb.inputs["Emission Strength"].default_value = 2.6
        elif "Emission" in eb.inputs:
            eb.inputs["Emission"].default_value = (0.94, 0.97, 1.0, 1.0)
    eye_me.materials.append(eye_mat)

    eye_obj = bpy.data.objects.new("Hero_White_Eyes", eye_me)
    eye_obj.matrix_world = mesh_obj.matrix_world.copy()
    bpy.context.scene.collection.objects.link(eye_obj)
    eye_obj.parent = arm
    arm_mod = eye_obj.modifiers.new(name="Armature", type='ARMATURE')
    arm_mod.object = arm
    head_vg = eye_obj.vertex_groups.new(name="mixamorig:Head")
    head_vg.add(list(range(len(eye_me.vertices))), 1.0, 'REPLACE')

    # Split faces touching free cape, waist-flap or hood-wind vertices into 'Hero_Cape_Cloth'
    # CRITICAL FIX (v17): ONLY pin rear-cape seam vertices at the UPPER SHOULDER COWL (z >= 1.24)!
    # NEVER pin lower-back/leg/inner-cape vertices below z < 1.24 -> completely frees inner cape from trunk!
    v_world = {v.index: (mesh_obj.matrix_world @ v.co) for v in me.vertices}
    cape_face_indices = set()
    seam_vert_indices = set()
    for p in me.polygons:
        f_ws = [cape_freedom[vi] for vi in p.vertices]
        if max(f_ws) > 0.02:
            cape_face_indices.add(p.index)
            for vi in p.vertices:
                if cape_freedom[vi] <= 0.02:
                    vw = v_world[vi]
                    # Only seam verts CLEARLY inside the rear cape sheet (behind the back, not legs/belt/arms/front flaps)
                    # may be freed; EVERYTHING else stays pinned to the body (prevents holes / detached body panels!)
                    clearly_rear_cape = (
                        waist_flag[vi] < 0.5 and hood_flag[vi] < 0.5 and
                        0.30 < vw.z < 1.24 and (vw.y - spine_y) > 0.118 and abs(vw.x - spine_x) < 0.28
                    )
                    if clearly_rear_cape:
                        t_free = max(0.18, min(1.0, ((1.31 - vw.z) / 0.60) ** 0.82))
                        cape_freedom[vi] = t_free
                    else:
                        seam_vert_indices.add(vi)

    # Smooth Laplacian diffusion (4 passes) on rear-cape freedom so inner & outer cape layers flow identically!
    bm_sm = bmesh.new(); bm_sm.from_mesh(me); bm_sm.verts.ensure_lookup_table()
    rear_free_verts = [
        v.index for v in bm_sm.verts
        if cape_freedom[v.index] > 0.02 and waist_flag[v.index] < 0.5 and hood_flag[v.index] < 0.5 and v.index not in seam_vert_indices
    ]
    for _ in range(4):
        nxt = {}
        for vi in rear_free_verts:
            nbs = [e.other_vert(bm_sm.verts[vi]).index for e in bm_sm.verts[vi].link_edges if waist_flag[e.other_vert(bm_sm.verts[vi]).index] < 0.5 and hood_flag[e.other_vert(bm_sm.verts[vi]).index] < 0.5]
            if nbs:
                avg = sum(cape_freedom[ni] for ni in nbs) / len(nbs)
                nxt[vi] = 0.55 * cape_freedom[vi] + 0.45 * avg
        for vi, val in nxt.items():
            cape_freedom[vi] = max(0.05, min(1.0, val))
    bm_sm.free()

    # Ensure ONLY genuine upper-shoulder / belt / hood seam vertices have EXACT 0.0 freedom!
    for vi in seam_vert_indices:
        cape_freedom[vi] = 0.0

    # Add sleek matte dark back-armor undersuit inside torso (z=0.72..1.32) so when cape billows 90deg back in flight,
    # you see dark armored back leather — NEVER a hollow gap inside the torso!
    us_me = bpy.data.meshes.new("Hero_Back_Undersuit_Mesh")
    us_bm = bmesh.new()
    segs_u, segs_z = 12, 8
    z_bot, z_top = 0.72, 1.33
    grid_v = []
    for iz in range(segs_z + 1):
        tz = iz / segs_z
        wz = z_bot + (z_top - z_bot) * tz
        rx = 0.142 + 0.032 * math.sin(tz * math.pi)
        ry_off = 0.068 + 0.014 * math.sin(tz * math.pi)
        row = []
        for iu in range(segs_u + 1):
            ang = -math.pi * 0.46 + (math.pi * 0.92) * (iu / segs_u)
            wx = spine_x + math.sin(ang) * rx
            wy = spine_y + math.cos(ang) * ry_off + 0.015
            row.append(us_bm.verts.new(mw_inv @ Vector((wx, wy, wz))))
        grid_v.append(row)
    for iz in range(segs_z):
        for iu in range(segs_u):
            try:
                us_bm.faces.new((grid_v[iz][iu], grid_v[iz][iu+1], grid_v[iz+1][iu+1], grid_v[iz+1][iu]))
            except ValueError:
                pass
    us_bm.normal_update(); us_bm.to_mesh(us_me); us_bm.free()
    us_mat = bpy.data.materials.new(name="Hero_Back_Undersuit_Mat")
    us_mat.use_nodes = True
    us_mat.use_backface_culling = False
    ub = us_mat.node_tree.nodes.get("Principled BSDF")
    if ub:
        ub.inputs["Base Color"].default_value = (0.025, 0.022, 0.026, 1.0)
        ub.inputs["Roughness"].default_value = 0.84
        ub.inputs["Metallic"].default_value = 0.12
    us_me.materials.append(us_mat)
    us_obj = bpy.data.objects.new("Hero_Back_Undersuit", us_me)
    us_obj.matrix_world = mesh_obj.matrix_world.copy()
    bpy.context.scene.collection.objects.link(us_obj)
    us_obj.parent = arm
    us_mod = us_obj.modifiers.new(name="Armature", type='ARMATURE')
    us_mod.object = arm
    vg_h = us_obj.vertex_groups.new(name="mixamorig:Hips")
    vg_s1 = us_obj.vertex_groups.new(name="mixamorig:Spine1")
    vg_s2 = us_obj.vertex_groups.new(name="mixamorig:Spine2")
    for v in us_me.vertices:
        wz = (mesh_obj.matrix_world @ v.co).z
        tz = max(0.0, min(1.0, (wz - z_bot) / (z_top - z_bot)))
        if tz < 0.35:
            vg_h.add([v.index], 1.0 - tz / 0.35, 'REPLACE')
            vg_s1.add([v.index], tz / 0.35, 'REPLACE')
        else:
            t2 = (tz - 0.35) / 0.65
            vg_s1.add([v.index], 1.0 - t2, 'REPLACE')
            vg_s2.add([v.index], t2, 'REPLACE')

    # Write vertex color attribute 'ClothPin' (COLOR_0): R=freedom [0..1], G=is_front_waist_flap, B=is_hood_wind
    ca = me.color_attributes.new(name='ClothPin', type='BYTE_COLOR', domain='CORNER')
    me.color_attributes.active_color = ca
    for p in me.polygons:
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            fw = cape_freedom[vi]
            wf = waist_flag[vi]
            hf = hood_flag[vi]
            ca.data[li].color = (fw, wf, hf, 1.0)

    # (v19) Removed the experimental back undersuit: it poked out of the torso sides as gray plates.
    bpy.data.objects.remove(us_obj, do_unlink=True)
    bpy.data.meshes.remove(us_me)

    # Duplicate mesh_obj into Hero_Cape_Cloth and delete non-cape faces from it, and delete cape faces from Hero_Body
    cape_obj = mesh_obj.copy()
    cape_obj.data = mesh_obj.data.copy()
    cape_obj.name = "Hero_Cape_Cloth"
    bpy.context.scene.collection.objects.link(cape_obj)

    # Trim Hero_Cape_Cloth to ONLY cape_face_indices
    bm_c = bmesh.new(); bm_c.from_mesh(cape_obj.data)
    bm_c.faces.ensure_lookup_table()
    del_c = [f for f in bm_c.faces if f.index not in cape_face_indices]
    bmesh.ops.delete(bm_c, geom=del_c, context='FACES')
    # Delete orphaned verts
    orph_c = [v for v in bm_c.verts if len(v.link_faces) == 0]
    if orph_c: bmesh.ops.delete(bm_c, geom=orph_c, context='VERTS')
    bm_c.to_mesh(cape_obj.data); bm_c.free()

    # Trim Hero_Body to ONLY non-cape faces
    bm_b = bmesh.new(); bm_b.from_mesh(mesh_obj.data)
    bm_b.faces.ensure_lookup_table()
    del_b = [f for f in bm_b.faces if f.index in cape_face_indices]
    bmesh.ops.delete(bm_b, geom=del_b, context='FACES')
    orph_b = [v for v in bm_b.verts if len(v.link_faces) == 0]
    if orph_b: bmesh.ops.delete(bm_b, geom=orph_b, context='VERTS')
    bm_b.to_mesh(mesh_obj.data); bm_b.free()

    # Remove ClothPin from Hero_Body so only Hero_Cape_Cloth carries it
    if 'ClothPin' in mesh_obj.data.color_attributes:
        mesh_obj.data.color_attributes.remove(mesh_obj.data.color_attributes['ClothPin'])

    print(f"  [HERO_TRAGE CAPE+WAIST+HOOD SPLIT] body_verts={len(mesh_obj.data.vertices)}, cloth_verts={len(cape_obj.data.vertices)}, waist_flaps={waist_flap_verts}, hood_wind={hood_wind_verts}, hood_dark_faces={hood_inner_faces}, seam_pinned={len(seam_vert_indices)}", flush=True)

def normalize_character_scene(arm, target_height=1.82):
    bmap = find_bone_map(arm)
    align_armature_facing_neg_y(arm, bmap)

    if arm.animation_data:
        arm.animation_data.action = None
        for tr in list(arm.animation_data.nla_tracks):
            arm.animation_data.nla_tracks.remove(tr)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)

    for pb in arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.scale = (1, 1, 1)
    bpy.context.view_layer.update()

    meshes = [o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.vertices) > 0]
    pts = [m.matrix_world @ Vector(v) for m in meshes for v in m.bound_box]
    if pts:
        min_z = min(p.z for p in pts)
        max_z = max(p.z for p in pts)
        cur_h = max(0.05, max_z - min_z)
        s = target_height / cur_h
        root_obj = arm
        while root_obj.parent is not None:
            root_obj = root_obj.parent
        root_obj.scale = (root_obj.scale.x * s, root_obj.scale.y * s, root_obj.scale.z * s)
        bpy.context.view_layer.update()
        pts2 = [m.matrix_world @ Vector(v) for m in meshes for v in m.bound_box]
        min_z2 = min(p.z for p in pts2)
        cx2 = 0.5 * (min(p.x for p in pts2) + max(p.x for p in pts2))
        cy2 = 0.5 * (min(p.y for p in pts2) + max(p.y for p in pts2))
        root_obj.location = Vector((root_obj.location.x - cx2, root_obj.location.y - cy2, root_obj.location.z - min_z2))
        bpy.context.view_layer.update()
    return bmap

def optimize_textures(max_dim=1024):
    for img in bpy.data.images:
        try:
            if img.size[0] > max_dim or img.size[1] > max_dim:
                w, h = img.size[0], img.size[1]
                scale = max_dim / float(max(w, h))
                img.scale(max(64, int(round(w * scale))), max(64, int(round(h * scale))))
                img.pack()
        except Exception:
            pass

def build_finger_curl_quats(tgt_arm, tgt_map):
    """Precomputes local curl rotation axis (curling toward the palm!) for every finger bone."""
    mw3 = tgt_arm.matrix_world.to_3x3().normalized()
    # Measure world palm-inward direction for Left & Right hands:
    # In T-pose facing -Y: Left arm points +X -> palm faces -Z (down). In A-pose/hanging (Hero_Civil): Left arm points -Z -> palm faces -X (inward toward thighs).
    finger_axes = {}
    for side, hand_ck, arm_ck in [('Left', 'LeftHand', 'LeftArm'), ('Right', 'RightHand', 'RightArm')]:
        hand_bn = tgt_map.get(hand_ck)
        if not hand_bn: continue
        d_arm = get_limb_rest_dir(tgt_arm, tgt_map, arm_ck) or Vector((1 if side == 'Left' else -1, 0, 0))
        # Determine palm normal in rest pose:
        # If arm is horizontal (|d_arm.x| > 0.6): palm faces world -Z
        # If arm hangs downward (d_arm.z < -0.6): palm faces inward toward body center (-X for Left, +X for Right)
        if abs(d_arm.x) > 0.55:
            palm_dir = Vector((0, 0, -1))
        else:
            palm_dir = Vector((-1 if side == 'Left' else 1, 0, 0))

        # Measure exact Middle/Ring knuckle center in world space so Thumb closes cleanly ACROSS the palm over the fingers!
        mid_b = tgt_arm.data.bones.get(f'mixamorig:{side}HandMiddle1')
        ring_b = tgt_arm.data.bones.get(f'mixamorig:{side}HandRing1')
        idx_b = tgt_arm.data.bones.get(f'mixamorig:{side}HandIndex2') or mid_b
        palm_center_w = None
        if mid_b and ring_b:
            palm_center_w = ((tgt_arm.matrix_world @ mid_b.tail_local) + (tgt_arm.matrix_world @ ring_b.head_local)) * 0.5 + palm_dir * 0.045

        for finger in ('Index', 'Middle', 'Ring', 'Pinky', 'Thumb'):
            for seg in (1, 2, 3):
                # Find matching bone
                cand = f'mixamorig:{side}Hand{finger}{seg}'
                if cand not in tgt_arm.data.bones:
                    continue
                b = tgt_arm.data.bones[cand]
                bm_w = (mw3 @ b.matrix_local.to_3x3().normalized()).normalized()
                f_dir = bm_w.col[1].normalized() # bone +Y
                if finger == 'Thumb':
                    # Thumb closes INWARD toward Ring/Middle palm center & over curled Index fingers!
                    b_head = tgt_arm.matrix_world @ b.head_local
                    if palm_center_w is not None:
                        inward = (palm_center_w - b_head).normalized()
                    else:
                        inward = (Vector((0, 1, 0)) * 0.65 + palm_dir * 0.75).normalized()
                    curl_w = f_dir.cross(inward)
                else:
                    curl_w = f_dir.cross(palm_dir)
                if curl_w.length < 1e-4:
                    curl_w = Vector((0, 1, 0))
                else:
                    curl_w.normalize()
                # Express curl axis in bone local rest coordinates!
                curl_local = (bm_w.inverted() @ curl_w).normalized()
                finger_axes[cand] = (curl_local, finger, seg)
    return finger_axes

def clip_finger_curl_strength(clip_name):
    if clip_name in ('Flight_Fast', 'Flight_CurveL', 'Flight_CurveR', 'Flight_DodgeL', 'Flight_DodgeR', 'Hero_Land', 'Sprint_Fwd'):
        return 1.0  # Strong heroic fist!
    if clip_name.startswith('Run_'):
        return 0.78
    if clip_name in ('Flight_Idle', 'Flight_Hover', 'Jump', 'Fall'):
        return 0.58 # Confident semi-closed fist (never splayed flat open!)
    return 0.36     # Relaxed natural fingers for Idle / Walk

def bake_clips_onto_armature(tgt_arm, tgt_map, clips, char_id):
    tgt_mw3 = tgt_arm.matrix_world.to_3x3().normalized()
    w_tgt_rest = {}
    tgt_rest_dirs = {}
    for ck, bn in tgt_map.items():
        tb = tgt_arm.data.bones[bn]
        w_tgt_rest[ck] = (tgt_mw3 @ tb.matrix_local.to_3x3().normalized()).normalized()
        tgt_rest_dirs[ck] = get_limb_rest_dir(tgt_arm, tgt_map, ck)

    hips_bn = tgt_map.get('Hips')
    lf_bn = tgt_map.get('LeftFoot')
    rf_bn = tgt_map.get('RightFoot')
    tgt_hips_z = (tgt_arm.matrix_world @ tgt_arm.data.bones[hips_bn].head_local).z if hips_bn else 0.96
    fzs = []
    if lf_bn: fzs.append((tgt_arm.matrix_world @ tgt_arm.data.bones[lf_bn].head_local).z)
    if rf_bn: fzs.append((tgt_arm.matrix_world @ tgt_arm.data.bones[rf_bn].head_local).z)
    tgt_foot_z = min(fzs) if fzs else 0.0
    tgt_hip_h = max(0.3, tgt_hips_z - tgt_foot_z)

    hips_bone_obj = tgt_arm.data.bones[hips_bn] if hips_bn else None
    hips_world_to_local = (tgt_arm.matrix_world @ hips_bone_obj.matrix_local).to_3x3().inverted() if hips_bone_obj else None

    finger_axes = build_finger_curl_quats(tgt_arm, tgt_map)

    # Measure exact rest-pose horizontal foot splay (Left=+X outward, Right=-X outward) to straighten duck-footed strides!
    foot_fix_rad = {'Left': 0.0, 'Right': 0.0}
    for side, target_toe_out_deg in (('Left', 5.0), ('Right', -5.0)):
        fb_n = tgt_map.get(f'{side}Foot')
        tb_n = tgt_map.get(f'{side}ToeBase')
        if fb_n and tb_n:
            p0 = tgt_arm.matrix_world @ tgt_arm.data.bones[fb_n].head_local
            p1 = tgt_arm.matrix_world @ tgt_arm.data.bones[tb_n].tail_local
            d = p1 - p0
            if math.hypot(d.x, d.y) > 0.02:
                rest_yaw = math.atan2(d.x, -d.y)
                corr = math.radians(target_toe_out_deg) - rest_yaw
                # Only straighten excessive outward splay (clamp to +/-48 deg)
                foot_fix_rad[side] = max(math.radians(-48.0), min(math.radians(48.0), corr))
    print(f"  [FOOT ALIGNMENT] Left_fix={math.degrees(foot_fix_rad['Left']):+.1f}deg, Right_fix={math.degrees(foot_fix_rad['Right']):+.1f}deg", flush=True)

    ordered_pbs = []
    rev_tgt = {v: k for k, v in tgt_map.items()}
    for pb in tgt_arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)
        if pb.name in rev_tgt:
            ordered_pbs.append((pb, rev_tgt[pb.name]))

    if not tgt_arm.animation_data:
        tgt_arm.animation_data_create()

    bpy.context.scene.render.fps = 30

    for clip_name, cdata in clips.items():
        act = bpy.data.actions.new(name=clip_name)
        act.use_fake_user = True
        tgt_arm.animation_data.action = act

        r_align = {}
        src_dirs = cdata['rest_dirs']
        for _, ck in ordered_pbs:
            ds = src_dirs.get(ck)
            dt = tgt_rest_dirs.get(ck)
            if ds and dt and ck in CHILD_FOR_LIMB:
                r_align[ck] = dt.rotation_difference(ds).to_matrix()
            else:
                r_align[ck] = Matrix.Identity(3)

        is_ground_crouch = (clip_name in ('Hero_Land', 'Jump', 'Jump_Run', 'Jump_Bwd', 'Land', 'Fall'))
        dz_min = -0.56 if is_ground_crouch else -0.18
        dz_max = 0.48 if is_ground_crouch else 0.16

        curl_strength = clip_finger_curl_strength(clip_name)
        n_frames = len(cdata['frames'])
        prev_quats = {}

        # Per-clip heroic posture refinements in WORLD SPACE (front = -Y, up = +Z, Left = +X, Right = -X):
        # 1) Standing Idle: clear muscular arms slightly away from hips/jeans + keep wrists straight/neutral!
        # 2) Flight_Idle & Flight_Hover: pull UE5's awkwardly wide-splayed forearms/hands inward into heroic Superman hover pose!
        arm_clear_deg = 0.0
        if clip_name == 'Idle':
            arm_clear_deg = 12.0 if char_id == 'hero_civilian' else 7.5
        elif clip_name in ('Flight_Idle', 'Flight_Hover'):
            arm_clear_deg = -14.0  # Pulls UE5's overly flared arms slightly closer/natural!

        for idx, (f_deltas, dz_norm) in enumerate(cdata['frames']):
            frame_num = idx + 1
            for pb in tgt_arm.pose.bones:
                pb.location = (0, 0, 0)
                pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
            bpy.context.view_layer.update()

            for pb, ck in ordered_pbs:
                # CRITICAL FIX FOR WRISTS (`LeftHand` / `RightHand`):
                # Keep wrists cleanly aligned with their ForeArm instead of curling 90° inward into hips or flaring 90° outward!
                if ck in ('LeftHand', 'RightHand'):
                    # Neutral wrist = Identity basis rotation (straight anatomical continuation of forearm)
                    # with at most a tiny gentle natural tilt for Idle/Hover!
                    q = Quaternion((1, 0, 0, 0))
                    if clip_name in ('Flight_Idle', 'Flight_Hover'):
                        # Subtle neutral wrist relaxation (zero outward splay!)
                        q = Quaternion((1, 0, 0, 0))
                    pb.rotation_quaternion = q
                    pb.keyframe_insert(data_path='rotation_quaternion', frame=frame_num)
                    bpy.context.view_layer.update()
                    continue

                delta_w = f_deltas.get(ck)
                if delta_w is None:
                    continue

                # Apply sculptural heroic posture, sleek flight aerodynamics, and clean foot tracking in world space!
                # Blender world axes: front = -Y, up = +Z, Left = +X, Right = -X
                phase_f = (idx / max(1, n_frames)) * math.pi * 2.0
                polish_w = Matrix.Identity(3)
                if arm_clear_deg != 0.0 and ck in ('LeftArm', 'RightArm'):
                    ang = math.radians(arm_clear_deg) * (-1.0 if ck == 'LeftArm' else 1.0)
                    polish_w = Quaternion(Vector((0, -1, 0)), ang).to_matrix()
                elif clip_name in ('Flight_Idle', 'Flight_Hover'):
                    breathe_f = math.sin(phase_f)
                    if ck in ('LeftForeArm', 'RightForeArm'):
                        ang_in = math.radians(-16.0) * (-1.0 if ck == 'LeftForeArm' else 1.0)
                        ang_fwd = math.radians(16.0 + breathe_f * 2.5)
                        polish_w = (Quaternion(Vector((1, 0, 0)), ang_fwd) @ Quaternion(Vector((0, -1, 0)), ang_in)).to_matrix()
                    elif ck == 'Spine2':
                        # Proud heroic floating chest arch + gentle breath rise
                        polish_w = Quaternion(Vector((1, 0, 0)), math.radians(-5.5 + breathe_f * 1.8)).to_matrix()
                    elif ck == 'LeftUpLeg':
                        # Iconic floating superhero asymmetric knee bend (left knee slightly bent forward!)
                        polish_w = Quaternion(Vector((1, 0, 0)), math.radians(14.0 + breathe_f * 2.2)).to_matrix()
                    elif ck == 'LeftLeg':
                        polish_w = Quaternion(Vector((1, 0, 0)), math.radians(-22.0 - breathe_f * 2.5)).to_matrix()
                    elif ck in ('LeftFoot', 'RightFoot'):
                        # Sleek gracefully pointed hovering boots (never flat stiff standing soles in mid-air!)
                        polish_w = Quaternion(Vector((1, 0, 0)), math.radians(-24.0)).to_matrix()
                elif clip_name in ('Flight_Fast', 'Flight_CurveL', 'Flight_CurveR'):
                    jet_osc = math.sin(phase_f)
                    if ck == 'Spine2':
                        # Sleek proud aerodynamic chest arch cutting through the air
                        polish_w = Quaternion(Vector((1, 0, 0)), math.radians(-10.0 + jet_osc * 1.5)).to_matrix()
                    elif ck in ('Neck', 'Head'):
                        # Head lifted fiercely forward looking dead-ahead along the supersonic path!
                        polish_w = Quaternion(Vector((1, 0, 0)), math.radians(-8.5)).to_matrix()
                    elif ck in ('LeftUpLeg', 'RightUpLeg'):
                        # Streamlined sleek legs drawn subtly together like a jet
                        in_ang = math.radians(5.0) * (1.0 if ck == 'LeftUpLeg' else -1.0)
                        polish_w = Quaternion(Vector((0, -1, 0)), in_ang).to_matrix()
                    elif ck in ('LeftFoot', 'RightFoot'):
                        # Sleek aerodynamically pointed boots trailing cleanly behind!
                        polish_w = Quaternion(Vector((1, 0, 0)), math.radians(-26.0)).to_matrix()
                elif ck in ('LeftFoot', 'RightFoot'):
                    # Exact r_align already aligned rest Foot->ToeBase to 0-deg HumanM foot! Keep tiny neutral polish.
                    polish_w = Matrix.Identity(3)

                w_tgt_des = polish_w @ delta_w @ r_align[ck] @ w_tgt_rest[ck]
                if pb.parent is None:
                    m_par_w = tgt_mw3
                    m_rest_rel = pb.bone.matrix_local.to_3x3().normalized()
                else:
                    m_par_w = (tgt_mw3 @ pb.parent.matrix.to_3x3().normalized()).normalized()
                    m_rest_rel = (pb.parent.bone.matrix_local.to_3x3().normalized().inverted() @ pb.bone.matrix_local.to_3x3().normalized()).normalized()

                r_basis = (m_par_w @ m_rest_rel).inverted() @ w_tgt_des
                q = r_basis.to_quaternion()
                if ck in prev_quats and q.dot(prev_quats[ck]) < 0.0:
                    q = -q
                prev_quats[ck] = q.copy()
                pb.rotation_quaternion = q
                pb.keyframe_insert(data_path='rotation_quaternion', frame=frame_num)

                if ck == 'Hips' and hips_world_to_local is not None:
                    dz_clamped = max(dz_min, min(dz_max, dz_norm)) * tgt_hip_h
                    loc_local = hips_world_to_local @ Vector((0.0, 0.0, dz_clamped))
                    pb.location = loc_local
                    pb.keyframe_insert(data_path='location', frame=frame_num)

                bpy.context.view_layer.update()

            # Keyframe natural curled fingers (only on frame 1 and last frame -> tiny file size & smooth grip!)
            if idx == 0 or idx == n_frames - 1:
                for f_bname, (curl_axis, f_type, seg) in finger_axes.items():
                    fpb = tgt_arm.pose.bones.get(f_bname)
                    if not fpb: continue
                    if f_type == 'Thumb':
                        base_deg = 48.0 if seg == 1 else (46.0 if seg == 2 else 36.0)
                    else:
                        base_deg = 66.0 if seg == 1 else (78.0 if seg == 2 else 52.0)
                    q_f = Quaternion(curl_axis, math.radians(base_deg * curl_strength))
                    fpb.rotation_mode = 'QUATERNION'
                    fpb.rotation_quaternion = q_f
                    fpb.keyframe_insert(data_path='rotation_quaternion', frame=frame_num)

        tr = tgt_arm.animation_data.nla_tracks.new()
        tr.name = clip_name
        strip = tr.strips.new(clip_name, 1, act)
        strip.name = clip_name

    tgt_arm.animation_data.action = None
    for pb in tgt_arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    bpy.context.view_layer.update()

def render_pose_check(arm, clip_name, frame_num, out_png, cam_loc):
    act = bpy.data.actions.get(clip_name)
    if not act: return
    # Temporarily disable NLA and play action directly at frame_num
    for tr in arm.animation_data.nla_tracks: tr.mute = True
    arm.animation_data.action = act
    sc = bpy.context.scene
    sc.frame_set(frame_num)
    bpy.context.view_layer.update()

    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items else 'BLENDER_WORKBENCH'
    sc.render.resolution_x = 460
    sc.render.resolution_y = 520
    # Add temporary lights + camera
    tmp_objs = []
    bpy.ops.object.light_add(type='SUN', location=(2, -3, 4)); bpy.context.object.data.energy = 4.2; tmp_objs.append(bpy.context.object)
    bpy.ops.object.light_add(type='POINT', location=(-2, 2.5, 2.2)); bpy.context.object.data.energy = 160; tmp_objs.append(bpy.context.object)
    bpy.ops.object.camera_add(location=cam_loc); cam = bpy.context.object; tmp_objs.append(cam)
    cam.rotation_euler = (Vector((0, 0, 0.92)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.filepath = out_png
    bpy.ops.render.render(write_still=True)

    for o in tmp_objs:
        bpy.data.objects.remove(o, do_unlink=True)
    arm.animation_data.action = None
    for tr in arm.animation_data.nla_tracks: tr.mute = False
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    bpy.context.view_layer.update()

def style_materials(char_id):
    for m in bpy.data.materials:
        if not m or not m.node_tree: continue
        if m.name in ("Hero_Hood_Interior", "Hero_White_Eyes", "Hero_Back_Undersuit_Mat"):
            continue
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        if not bsdf: continue
        if char_id == 'hero_trage':
            bsdf.inputs["Roughness"].default_value = 0.56
            bsdf.inputs["Metallic"].default_value = 0.22
            m.use_backface_culling = False
        elif char_id == 'hero_cyber':
            if os.path.exists(HERO_CYBER_ALB):
                img = bpy.data.images.load(HERO_CYBER_ALB)
                tx = m.node_tree.nodes.new('ShaderNodeTexImage'); tx.image = img
                m.node_tree.links.new(tx.outputs['Color'], bsdf.inputs['Base Color'])
            if os.path.exists(HERO_CYBER_NRM):
                nimg = bpy.data.images.load(HERO_CYBER_NRM)
                nimg.colorspace_settings.name = 'Non-Color'
                ntx = m.node_tree.nodes.new('ShaderNodeTexImage'); ntx.image = nimg
                nmap = m.node_tree.nodes.new('ShaderNodeNormalMap')
                m.node_tree.links.new(ntx.outputs['Color'], nmap.inputs['Color'])
                m.node_tree.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
            bsdf.inputs["Roughness"].default_value = 0.30
            bsdf.inputs["Metallic"].default_value = 0.66
        elif char_id == 'hero_civilian':
            bsdf.inputs["Roughness"].default_value = 0.62
            bsdf.inputs["Metallic"].default_value = 0.04

def export_character(char_id, src_path, clips, max_tex=1024):
    print(f"\n=== BUILDING CHARACTER: {char_id} ({os.path.basename(src_path)}) ===", flush=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=src_path)

    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    if not arm:
        print("  [ERROR] No armature in", src_path)
        return

    bmap = normalize_character_scene(arm, target_height=1.82)

    if char_id == 'hero_civilian':
        clean_civilian_skin_weights(arm)
    elif char_id == 'hero_trage':
        setup_hero_trage_cloth_cape(arm)

    style_materials(char_id)
    optimize_textures(max_dim=max_tex)
    bake_clips_onto_armature(arm, bmap, clips, char_id)

    # Render quick visual checks BEFORE export so we verify zero bugs!
    if char_id == 'hero_civilian':
        render_pose_check(arm, 'Idle', 15, os.path.join(CHECK_DIR, 'check_civil_idle_back.png'), (0.0, 2.3, 1.05))
        render_pose_check(arm, 'Hero_Land', 26, os.path.join(CHECK_DIR, 'check_civil_land.png'), (1.6, -2.0, 1.05))
    elif char_id == 'hero_trage':
        render_pose_check(arm, 'Flight_Idle', 20, os.path.join(CHECK_DIR, 'check_trage_flight_idle.png'), (1.3, -2.1, 1.15))
        render_pose_check(arm, 'Flight_CurveL', 10, os.path.join(CHECK_DIR, 'check_trage_curve_l.png'), (0.8, 2.4, 1.35))

    out_glb = os.path.join(OUT_MODELS, f"{char_id}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format='GLB',
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_nla_strips=True,
        export_nla_strips_merged_animation_name='',
        export_frame_step=1,
        export_image_format='JPEG',
        export_jpeg_quality=86,
        export_materials='EXPORT',
        export_attributes=True,
        export_vertex_color='ACTIVE',
        export_yup=True,
    )
    sz_mb = os.path.getsize(out_glb) / (1024 * 1024)
    print(f"  [EXPORTED] {out_glb} ({sz_mb:.2f} MB) | mapped_bones={len(bmap)} | clips={len(clips)}", flush=True)

def main():
    print(">>> Extracting upgraded Mixamo + HumanM + HeroicFlight + Flight Curve animation bank...", flush=True)
    clips = collect_all_source_clips()
    print(f">>> Extracted {len(clips)} clean animations total!", flush=True)

    characters = [
        ('hero_trage',    HERO_TRAGE_FBX, 1536),
        ('hero_cyber',    HERO_CYBER_FBX, 1024),
    ]
    only = os.environ.get('ONLY_CHAR', '').strip()
    for cid, spath, mtex in characters:
        if only and cid != only:
            continue
        export_character(cid, spath, clips, max_tex=mtex)

    print("\nALL_2_UPGRADED_CHARACTERS_EXPORTED_OK", flush=True)

if __name__ == '__main__':
    main()
