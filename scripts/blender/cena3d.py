# Render de uma cena do 3D Explicativo no Blender (qualidade "blender"): o mesmo animal, a mesma câmera e a mesma
# lógica da peça lv_animal3d do Remotion (graficos/moldes/livre/Animal3D.tsx), com luz, céu e sombras de verdade.
# uso: blender -b --factory-startup -P scripts/blender/cena3d.py -- trabalho.json
# O trabalho (feito por src/montagem/blender.ts) traz: modelo, ação, câmera, cenário, destaque, briga, filhote,
# tamanho, fps, quadros e a pasta de saída (PNGs numerados; o Node junta em mp4). Contas em coordenadas do three.js
# (y para cima) e convertidas para o Blender (z para cima) só na hora de pôr no lugar, para bater com a peça.
import bpy, bmesh, json, math, os, sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import orgaos  # noqa: E402  (formas dos órgãos do raio X, iguais às da peça)
from mathutils import Vector

J = json.load(open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8"))
FPS, N = J["fps"], J["quadros"]
ANG = J.get("angulo", -0.5)

def t2b(v):  # three (x, y, z) → blender (x, -z, y)
    return Vector((v[0], -v[2], v[1]))

def b2t(v):
    return Vector((v[0], v[2], -v[1]))

F3 = (math.cos(-ANG), math.sin(-ANG))      # frente do animal no chão do three (x, z)
S3 = (-F3[1], F3[0])                         # lado (de quem assiste)

def no_mundo(p, base):  # [frente, lado, altura] do animal → three
    return Vector((base[0] + F3[0] * p[0] + S3[0] * p[1], p[2], base[1] + F3[1] * p[0] + S3[1] * p[1]))

def do_mundo(w, base):  # three → [frente, lado, altura]
    dx, dz = w[0] - base[0], w[2] - base[1]
    return Vector((dx * F3[0] + dz * F3[1], dx * S3[0] + dz * S3[1], w[1]))

# ---------- cena limpa
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
cena.render.fps = FPS
cena.frame_start, cena.frame_end = 1, N
cena.render.resolution_x, cena.render.resolution_y = J["largura"], J["altura"]
for motor in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try:
        cena.render.engine = motor
        break
    except TypeError:
        pass
try:
    cena.eevee.taa_render_samples = J.get("amostras", 32)
    cena.eevee.use_shadows = True
    cena.eevee.use_raytracing = True
except AttributeError:
    pass
cena.render.image_settings.file_format = "PNG"
cena.render.filepath = J["saida"].rstrip("/\\") + "/q_"
cena.view_settings.view_transform = "AgX"
cena.view_settings.exposure = -0.9  # céu físico + sol forte estouravam o chão claro

# ---------- céu físico e sol (hora: dia, tarde, noite)
hora = J.get("hora", "dia")
mundo = bpy.data.worlds.new("ceu")
cena.world = mundo
mundo.use_nodes = True
nt = mundo.node_tree
ceu = nt.nodes.new("ShaderNodeTexSky")
for tipo in ("MULTIPLE_SCATTERING", "NISHITA", "HOSEK_WILKIE"):
    try:
        ceu.sky_type = tipo
        break
    except TypeError:
        pass
elev = {"dia": 55, "tarde": 9, "noite": 2, "dia_para_noite": 20}.get(hora, 55)
try:
    ceu.sun_elevation = math.radians(elev)
    ceu.sun_rotation = math.radians(140)
except AttributeError:
    pass
fundo = nt.nodes["Background"]
fundo.inputs["Strength"].default_value = 0.2 if hora == "noite" else 0.45
nt.links.new(ceu.outputs["Color"], fundo.inputs["Color"])
sol = bpy.data.objects.new("sol", bpy.data.lights.new("sol", "SUN"))
cena.collection.objects.link(sol)
sol.data.energy = 1.0 if hora == "noite" else 4.0
sol.data.angle = math.radians(1.2)  # sombra macia, mas marcada (sem ela o bicho parece flutuar)
sol.data.use_shadow = True
for k, v in (("use_contact_shadow", True), ("shadow_jitter", True)):
    if hasattr(sol.data, k):
        setattr(sol.data, k, v)
sol.data.color = (1.0, 0.82, 0.62) if hora in ("tarde", "dia_para_noite") else (1.0, 0.97, 0.92)
sol.rotation_euler = (math.radians(90 - elev), 0, math.radians(140 + 180))

# ---------- chão com a textura do cenário (CC0) e morros ao longe
def material_chao():
    m = bpy.data.materials.new("chao")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    bsdf = n["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.95
    if J.get("textura"):
        coord, mapa = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeMapping")
        mapa.inputs["Scale"].default_value = (22, 22, 22)
        l.new(coord.outputs["UV"], mapa.inputs["Vector"])
        cor = n.new("ShaderNodeTexImage")
        cor.image = bpy.data.images.load(J["textura"]["cor"])
        l.new(mapa.outputs["Vector"], cor.inputs["Vector"])
        # textura tingida com a cor do cenário (sertão quente, neve fria): a foto CC0 sozinha sai cinza
        tinta = n.new("ShaderNodeMix")
        tinta.data_type = "RGBA"
        tinta.blend_type = "MULTIPLY"
        tinta.inputs["Factor"].default_value = 0.85
        tinta.inputs["B"].default_value = (*[min(1, 1.25 * c / 255) for c in bytes.fromhex(J.get("cor_chao", "#D2A56C")[1:])], 1)
        l.new(cor.outputs["Color"], tinta.inputs["A"])
        l.new(tinta.outputs["Result"], bsdf.inputs["Base Color"])
        if J["textura"].get("relevo"):
            rel = n.new("ShaderNodeTexImage")
            rel.image = bpy.data.images.load(J["textura"]["relevo"])
            rel.image.colorspace_settings.name = "Non-Color"
            l.new(mapa.outputs["Vector"], rel.inputs["Vector"])
            nm = n.new("ShaderNodeNormalMap")
            l.new(rel.outputs["Color"], nm.inputs["Color"])
            l.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    else:
        bsdf.inputs["Base Color"].default_value = (*[(c / 255) ** 2.2 for c in bytes.fromhex(J.get("cor_chao", "#D2A56C")[1:])], 1)
    return m

bpy.ops.mesh.primitive_plane_add(size=140)
chao = bpy.context.object
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.subdivide(number_cuts=60)
bpy.ops.object.mode_set(mode="OBJECT")
# relevo leve perto e subindo longe (como na peça)
import random
random.seed(7)
for v in chao.data.vertices:
    d = math.hypot(v.co.x, v.co.y)
    # plano perto do animal (o casco encosta de verdade) e subindo longe
    v.co.z = 0 if d < 12 else (random.random() - 0.5) * 0.08 + (max(0, d - 16) * 0.18 * random.random())
chao.data.materials.append(material_chao())
bpy.ops.object.shade_smooth()

def mat_cor(nome, hexa, rug=0.85):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*[(c / 255) ** 2.2 for c in bytes.fromhex(hexa[1:])], 1)
    b.inputs["Roughness"].default_value = rug
    return m

def caixa(pos3, tam, mat, rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=t2b(pos3))
    o = bpy.context.object
    o.scale = (tam[0], tam[2], tam[1])
    o.rotation_euler = (0, 0, rot)
    o.data.materials.append(mat)
    return o

# árvores (copa redonda) no campo e na fazenda; cerca, celeiro e feno só na fazenda
cen = J.get("cenario", "deserto")
if cen in ("campo", "fazenda"):
    copa, tronco = mat_cor("copa", "#3F7F35"), mat_cor("tronco", "#6B4A2E")
    for i in range(14):
        a = random.random() * math.pi * 2
        d = 18 + random.random() * 22
        x, z = math.cos(a) * d, -abs(math.sin(a)) * d - 4
        h = 2.2 + random.random() * 2
        bpy.ops.mesh.primitive_cylinder_add(radius=0.18, depth=h, location=t2b((x, h / 2, z)))
        bpy.context.object.data.materials.append(tronco)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.2 + random.random() * 0.8, location=t2b((x, h + 0.6, z)))
        bpy.context.object.data.materials.append(copa)
        bpy.ops.object.shade_smooth()
if cen == "fazenda":
    madeira, ripa = mat_cor("cerca", "#7A5230"), mat_cor("ripa", "#8C6239")
    for i in range(26):
        a = -math.pi * 0.95 + (i / 25) * math.pi * 0.9
        x, z = math.cos(a) * 15, math.sin(a) * 15
        caixa((x, 0.6, z), (0.16, 1.2, 0.16), madeira, -a)
        for y in (0.45, 0.95):
            caixa((x + math.cos(a + math.pi / 2) * 1.85, y, z + math.sin(a + math.pi / 2) * 1.85), (0.08, 0.12, 3.7), ripa, -a)
    caixa((-11, 2.2, -24), (8, 4.4, 6), mat_cor("celeiro", "#A8322D"), 0.4)
    teto = caixa((-11, 5.2, -24), (3.1, 3.1, 6.2), mat_cor("telhado", "#5B2A22"), 0.4)
    teto.rotation_euler = (math.radians(45), 0, 0.4)
    feno = mat_cor("feno", "#D9B65E")
    for i, (x, z) in enumerate([(-6, -12), (4, -15), (9, -9)]):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.6, depth=1.1, location=t2b((x, 0.6, z)), rotation=(0, math.pi / 2, i))
        bpy.context.object.data.materials.append(feno)

# ---------- animal (e o rival na briga, o filhote)
ACOES = {"andar": ["walk"], "galopar": ["gallop", "run"], "comer": ["eating", "eat"], "parado": ["idle"], "pular": ["jump"], "atacar": ["attack", "headbutt"], "bater": ["hammer"], "sentar": ["sit"], "olhar": ["look"]}
RUIM = ("hit", "react", "death", "die")

def acao_do(nome_acao):
    nomes = ACOES.get(nome_acao, ACOES["andar"])
    acts = list(bpy.data.actions)
    curto = lambda a: a.name.lower().split("|")[-1]
    for n in nomes:
        for a in acts:
            if curto(a) == n:
                return a
        for a in acts:
            if n in curto(a) and not any(r in a.name.lower() for r in RUIM):
                return a
    return next((a for a in acts if not any(r in a.name.lower() for r in RUIM)), acts[0] if acts else None)

def importar(arq, nome_acao, taxa, altura=2.7, comprimento=5.0):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.import_scene.gltf(filepath=arq)
    # só o que o importador criou (fica selecionado); comparar listas pegava objeto do cenário junto
    objs = list(bpy.context.selected_objects)
    raiz = bpy.data.objects.new("animal", None)
    cena.collection.objects.link(raiz)
    for o in objs:
        if o.parent is None:
            o.parent = raiz
    malhas = [o for o in objs if o.type == "MESH"]
    arm = next((o for o in objs if o.type == "ARMATURE"), None)
    for o in malhas:
        for p in o.data.polygons:
            p.use_smooth = True
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in malhas for c in o.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    tam = mx - mn
    esc = min(altura / tam.z, comprimento / max(tam.x, tam.y))
    raiz.scale = (esc, esc, esc)
    base = -mn.z * esc
    # animação em laço (NLA), na velocidade da peça (parado/comendo a 0,75)
    act = acao_do(nome_acao)
    if arm and act:
        ad = arm.animation_data or arm.animation_data_create()
        ad.action = None
        faixa = ad.nla_tracks.new()
        tira = faixa.strips.new(act.name, 1, act)
        if hasattr(tira, "action_slot") and getattr(act, "slots", None):
            tira.action_slot = act.slots[0]
        tira.repeat = 200
        tira.scale = 1 / taxa
        tira.extrapolation = "HOLD"
    return raiz, malhas, base

PASSO = {"andar": 0.036, "galopar": 0.11, "pular": 0.09}
camera_nome = J["camera"]["nome"]
acao = J.get("acao", "andar")
taxa = 0.75 if acao in ("parado", "comer") else 1.0
briga = J.get("briga", False)
passo = PASSO.get(acao, 0) * (1.3 if camera_nome == "disparada" else 1)
tem_animal = not J["camera"].get("semAnimal") and J.get("modelo")
def por(obj, pos3, angulo, base_z):
    obj.location = t2b(pos3) + Vector((0, 0, base_z))
    obj.rotation_euler = (0, 0, angulo + math.pi / 2)  # frente do modelo (-y no Blender) para a frente do animal

animal = malhas = None
if tem_animal:
    animal, malhas, base = importar(J["modelo"], acao, taxa)
    if briga:
        rival, malhas_r, base_r = importar(J["modelo"], "atacar", 1.0)
    bando = []
    if J.get("bando"):
        # outros do mesmo bicho pastando ao fundo (mesmas posições da peça)
        for x, z, a in [(-7, -9, 0.6), (6, -12, -1.9), (-12, -16, 2.4), (11, -19, 0.2)]:
            o, ms, b = importar(J["modelo"], "comer", 0.75)
            por(o, (x, 0, z), a, b)
            bando.append((o, ms))
    if J.get("filhote"):
        filhote, malhas_f, base_f = importar(J["modelo"], "comer" if acao == "parado" else acao, taxa, 1.35, 2.5)

# ---------- partes do corpo achadas na hora pela malha (mesma regra de partes3d.ts)
def vertices_grupo(base):
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in malhas:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        for v in me.vertices:
            w = b2t(ev.matrix_world @ v.co)
            out.append((o, v.index, do_mundo(w, base)))
        ev.to_mesh_clear()
    return out

# modelo com material da parte ("Horns", "Hooves"): pinta só ele (igual a partes3d.ts)
import re
PELO_MATERIAL = {"chifres": r"horn|chifre|antler", "cascos": r"hoo(f|ves)|casco"}

def do_material(nome, vs):
    padrao = PELO_MATERIAL.get(nome)
    if not padrao:
        return []
    ok = {}
    for o in malhas:
        idx = set()
        for p in o.data.polygons:
            m = o.data.materials[p.material_index] if p.material_index < len(o.data.materials) else None
            if m and re.search(padrao, m.name, re.I):
                idx.update(p.vertices)
        ok[o] = idx
    return [v for v in vs if v[1] in ok.get(v[0], ())]

def regiao(nome, vs):
    nome = {"patas": "cascos", "cupim": "costas", "chifre": "chifres", "orelha": "orelhas"}.get(nome, nome)
    exatos = do_material(nome, vs)
    if exatos:
        return exatos
    xs = [p[2].x for p in vs]; ys = [p[2].z for p in vs]; zs = [p[2].y for p in vs]
    x0, x1, y0, y1, z0, z1 = min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)
    norm = [((p[2].x - x0) / (x1 - x0), (p[2].z - y0) / (y1 - y0), (p[2].y - z0) / (z1 - z0)) for p in vs]
    def topo(a, b):
        return max((n[1] for n in norm if a < n[0] < b), default=1)
    t_cab, t_tr = topo(0.7, 1), topo(0.3, 0.72)
    R = {
        "cabeca": lambda n: n[0] > 0.8 and n[1] > 0.45,
        "chifres": lambda n: n[0] > 0.7 and n[1] > 0.5 and n[1] > t_cab - 0.1 and abs(n[2] - 0.5) > 0.11,
        "orelhas": lambda n: n[0] > 0.7 and n[1] > 0.5 and n[1] > t_cab - 0.13,
        "pescoco": lambda n: 0.62 < n[0] < 0.82 and 0.5 < n[1] < 0.85,
        "costas": lambda n: 0.3 < n[0] < 0.72 and n[1] > t_tr - 0.1,
        "barriga": lambda n: 0.3 < n[0] < 0.7 and 0.36 < n[1] < 0.5,
        "pernas": lambda n: n[1] < 0.42,
        "cascos": lambda n: n[1] < 0.09,
        "maos": lambda n: n[0] > 0.55 and n[1] < 0.3,
        "rabo": lambda n: n[0] < 0.07 and n[1] > 0.15,
    }
    r = R.get({"patas": "cascos", "cupim": "costas", "chifre": "chifres", "orelha": "orelhas", "mao": "maos"}.get(nome, nome))
    return [vs[i] for i, n in enumerate(norm) if r and r(n)]

def anda_em(f):
    return -2.3 if briga else (f - N / 2) * passo

def base_em(f):
    a = anda_em(f)
    return (F3[0] * a, F3[1] * a)

# destaque: pinta de amarelo as faces da parte (nas malhas do animal)
# músculo: a parte (cupim/lombo) vermelha e opaca dentro do corpo de vidro
musculo = J.get("orgao") == "musculo"
destaque = J.get("destaque") or ("costas" if musculo else None)
if tem_animal and destaque:
    por(animal, (*[0, 0, 0],), ANG, base)
    bpy.context.view_layer.update()
    marcados = {}
    for o, i, _ in regiao(destaque, vertices_grupo((0, 0))):
        marcados.setdefault(o, set()).add(i)
    amarelo = bpy.data.materials.new("destaque")
    amarelo.use_nodes = True
    b = amarelo.node_tree.nodes["Principled BSDF"]
    cor = (0.62, 0.08, 0.1, 1) if musculo else (1.0, 0.75, 0.05, 1)
    b.inputs["Base Color"].default_value = cor
    b.inputs["Emission Color"].default_value = cor
    b.inputs["Emission Strength"].default_value = 0.6
    for o, idx in marcados.items():
        o.data.materials.append(amarelo)
        k = len(o.data.materials) - 1
        for p in o.data.polygons:
            if all(v in idx for v in p.vertices):
                p.material_index = k

# raio X: corpo de vidro azul; por dentro o chifre cor de osso (não é oco), o músculo vermelho ou o órgão
if tem_animal and J.get("orgao"):
    for o in malhas:
        for m in o.data.materials:
            if not m or not m.use_nodes:
                continue
            b = m.node_tree.nodes.get("Principled BSDF")
            if not b:
                continue
            if m.name.startswith("destaque"):
                continue
            if J.get("orgao") == "chifre" and re.search(PELO_MATERIAL["chifres"], m.name, re.I):
                b.inputs["Base Color"].default_value = (0.95, 0.92, 0.84, 1)
                b.inputs["Emission Color"].default_value = (0.95, 0.92, 0.84, 1)
                b.inputs["Emission Strength"].default_value = 0.8
            else:
                b.inputs["Base Color"].default_value = (0.5, 0.72, 1.0, 1)
                b.inputs["Emission Color"].default_value = (0.16, 0.42, 1.0, 1)
                b.inputs["Emission Strength"].default_value = 0.25
                b.inputs["Alpha"].default_value = 0.2
                b.inputs["Roughness"].default_value = 0.65  # vidro fosco: menos reflexo branco por cima do órgão
                if hasattr(m, "surface_render_method"):
                    m.surface_render_method = "BLENDED"
                elif hasattr(m, "blend_method"):
                    m.blend_method = "BLEND"

# ---------- câmera (mesmas contas do CameraPreset)
cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
cena.collection.objects.link(cam)
cena.camera = cam
cd = cam.data
cd.sensor_fit = "VERTICAL"
vertical = J["altura"] / J["largura"] > 1.2
fov = 42 if camera_nome.startswith("close") else (52 if vertical else 40)
cd.angle = math.radians(fov)
cd.clip_start, cd.clip_end = 0.05, 300
if vertical:  # centro da imagem no centro da área segura dos apps
    cd.shift_x = 0.037 * J["largura"] / J["altura"]
    cd.shift_y = -0.052
C = J["camera"]
AGUA = (7, -5)

def lerp(a, b, e):
    return [a[i] + (b[i] - a[i]) * e for i in range(3)]

# 1) animais no lugar em cada quadro
bichos = []
if tem_animal:
    bichos = [(animal, malhas)] + ([(rival, malhas_r)] if briga else []) + ([(filhote, malhas_f)] if J.get("filhote") else []) + bando
for f in range(N):
    base_xz = base_em(f)
    if tem_animal:
        por(animal, (base_xz[0], 0, base_xz[1]), ANG, base)
        if briga:
            por(rival, (F3[0] * 2.3, 0, F3[1] * 2.3), ANG + math.pi, base_r)
        if J.get("filhote"):
            a = anda_em(f)
            por(filhote, (F3[0] * a + S3[0] * 1.3, 0, F3[1] * a + S3[1] * 1.3), ANG, base_f)
        for obj, _ in bichos:
            obj.keyframe_insert("location", frame=f + 1)
            obj.keyframe_insert("rotation_euler", frame=f + 1)

# 2) sempre no chão: com o quadro já avaliado, o casco mais baixo encosta no chão (a caixa do modelo parado mentia)
for f in range(N):
    cena.frame_set(f + 1)
    dg = bpy.context.evaluated_depsgraph_get()
    for obj, ms in bichos:
        baixo = 1e9
        for o in ms:
            ev = o.evaluated_get(dg)
            me = ev.to_mesh()
            baixo = min(baixo, min((ev.matrix_world @ v.co).z for v in me.vertices))
            ev.to_mesh_clear()
        obj.location.z -= baixo - 0.02
        obj.keyframe_insert("location", frame=f + 1)

# 2b) órgão do raio X dentro do corpo medido do animal (segue o animal: filho de um empty que anda com ele)
if tem_animal and J.get("orgao") and J["orgao"] not in ("chifre", "musculo"):
    cena.frame_set(1)
    pts = [Vector((p[2].x, p[2].z, p[2].y)) for p in vertices_grupo(base_em(0))]
    pai = bpy.data.objects.new("orgaos", None)
    cena.collection.objects.link(pai)
    pai.rotation_euler = (0, 0, ANG)
    orgaos.criar(J["orgao"], orgaos.medir_corpo(pts), pai)
    for f in range(N):
        bx, bz = base_em(f)
        pai.location = t2b((bx, 0, bz))
        pai.keyframe_insert("location", frame=f + 1)

# 3) câmera
for f in range(N):
    cena.frame_set(f + 1)
    base_xz = base_em(f)
    t = min(1, f / max(1, N))
    e = -(math.cos(math.pi * t) - 1) / 2
    base_cam = AGUA if C.get("mundo") else (((base_xz[0] + AGUA[0]) / 2, (base_xz[1] + AGUA[1]) / 2) if C.get("meioAgua") else base_xz)
    parte = None
    if C.get("perto") and tem_animal:
        vs = regiao(C["parte"], vertices_grupo(base_xz))
        if vs:
            centro = sum((p[2] for p in vs), Vector()) / len(vs)
            raio = max((p[2] - centro).length for p in vs)
            parte, raio_p = centro, raio
    if C.get("ceu"):
        p3 = Vector(lerp(C["de"], C["ate"], e)); p3 = Vector((p3[0], p3[2], p3[1]))
        a3 = Vector(lerp(C["alvo"], C.get("alvoAte", C["alvo"]), e)); a3 = Vector((a3[0], a3[2], a3[1]))
    elif parte is not None:
        dist = min(6, max(2, raio_p * 4.2)) * C.get("longe", 1) * (1.1 - 0.12 * e)
        d = Vector(lerp(C["perto"][0], C["perto"][1], e)).normalized() * dist
        q = parte + d
        q.z = max(0.3, q.z)
        p3, a3 = no_mundo(q, base_cam), no_mundo(parte, base_cam)
    else:
        p3 = no_mundo(lerp(C["de"], C["ate"], e), base_cam)
        a3 = no_mundo(lerp(C["alvo"], C.get("alvoAte", C["alvo"]), e), base_cam)
        p3 = a3 + (p3 - a3) * (1.15 if camera_nome.startswith("close") else 1.35)
    if J.get("tremor"):
        random.seed(f)
        p3 += Vector(((random.random() - 0.5) * J["tremor"], (random.random() - 0.5) * J["tremor"], 0))
    pb, ab = t2b(p3), t2b(a3)
    cam.location = pb
    cam.rotation_euler = (ab - pb).to_track_quat("-Z", "Y").to_euler()
    cam.keyframe_insert("location", frame=f + 1)
    cam.keyframe_insert("rotation_euler", frame=f + 1)

# borrão de movimento na disparada (como na peça)
if camera_nome == "disparada":
    cena.render.use_motion_blur = True

bpy.ops.render.render(animation=True)
print("BLENDER_OK", N)
