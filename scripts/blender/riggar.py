# -*- coding: utf-8 -*-
"""
riggar.py - esqueleto, pesos e animacoes procedurais para um animal 3D ESTATICO (glb), no padrao dos animais do SHARINGAN.

uso:
  blender -b --factory-startup -P scripts/blender/riggar.py -- estatico.glb marcos.json saida.glb
          [--blend cena.blend] [--pesos calor|proprio] [--acoes Idle,Walk,...]

O que faz (tudo em Python, sem passo manual):
  1. importa o glb, junta as malhas, solda os vertices (low-poly exportado com cada face solta) e, se o JSON pedir,
     subdivide a cauda (mais aneis = curva macia);
  2. gira o modelo para a frente ficar em -Y do Blender (= +Z do glTF, como os animais Quaternius do catalogo),
     poe o ponto mais baixo em z = 0 e o corpo (meio entre ombros e quadris) na origem;
  3. monta o esqueleto pelos marcos do JSON (quadril, coluna, peito, pescoco, cabeca, mandibula, cauda, 4 membros com
     3 ossos) e um osso "Pedra" (filho da mao) com uma pedra low-poly cinza presa a ele;
  4. pesa a malha (calor do Blender, com reserva por distancia) e limpa os pesos: cada vertice so fica com o osso
     dominante, o pai e os filhos dele (braco nao puxa peito, cauda nao puxa perna), no maximo 4 influencias;
  5. cria as acoes em laco (30 fps, primeiro quadro = ultimo, no lugar) com contas de seno/cosseno e chaves suaves,
     IK analitico de 2 ossos para maos e pes e compensacao do passo do motor (a pata apoiada nao escorrega quando o
     motor anda com o bicho; passo 0 no JSON = acao parada no lugar);
  6. exporta glb (+Y para cima, pele com 4 influencias, uma animacao por acao, canal de escala da Pedra em todas)
     e confere o arquivo (nomes, duracoes, canais, juntas).

Marcos (JSON): coordenadas do Blender logo depois de importar o glb estatico, antes de girar/centralizar.
  frente: eixo para onde a cabeca aponta ("-y", "+y", "+x", "-x"); escala; solda; subdividir_cauda; pesos;
  motor: {altura, comprimento, fps, passo: {Acao: unidades do motor por quadro}};
  pedra: {tamanho: [x, y, z], mao: "R"|"L", cor: [r, g, b]};
  marcos: quadril, lombar, torax, pescoco, cabeca, cabeca_ponta, [mandibula, mandibula_ponta], cauda: [pontos],
          braco_L {ombro, cotovelo, pulso, ponta}, perna_L {quadril, joelho, tornozelo, ponta} (R = espelho em x).
"""
import bpy, bmesh, json, math, os, random, struct, sys
from mathutils import Vector, Matrix, Quaternion

# ------------------------------------------------------------------ argumentos
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def opcao(nome, padrao=None):
    if nome in argv:
        i = argv.index(nome)
        valor = argv[i + 1]
        del argv[i:i + 2]
        return valor
    return padrao


ARQ_BLEND = opcao("--blend")
PESOS_CLI = opcao("--pesos")
SO_ACOES = opcao("--acoes")
if len(argv) < 3:
    raise SystemExit("uso: blender -b --factory-startup -P riggar.py -- estatico.glb marcos.json saida.glb")
ENTRADA, ARQ_MARCOS, SAIDA = argv[:3]
J = json.load(open(ARQ_MARCOS, encoding="utf-8"))
MOTOR = J.get("motor", {})
FPS = int(MOTOR.get("fps", 30))
AVISOS = []


def log(*a):
    print("[riggar]", *a, flush=True)


# ------------------------------------------------------------------ contas
def T(v):
    return Matrix.Translation(Vector(v))


def R4(q):
    return q.to_matrix().to_4x4()


def rot_em(h, q):
    """Gira q em torno do ponto h (eixos do esqueleto em repouso)."""
    return T(h) @ R4(q) @ T(-Vector(h))


def qeixo(eixo, graus):
    return Quaternion(Vector(eixo).normalized(), math.radians(graus))


def ypr(yaw=0.0, pitch=0.0, roll=0.0):
    """Graus. yaw + = vira para a esquerda do bicho (+x); pitch + = nariz para baixo (o que aponta para tras sobe);
    roll + = tomba para a esquerda."""
    return qeixo((0, 0, 1), yaw) @ qeixo((1, 0, 0), pitch) @ qeixo((0, 1, 0), roll)


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def suave(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def acelera(t):
    t = clamp(t)
    return t * t * t


def freia(t):
    t = clamp(t)
    return 1 - (1 - t) ** 3


def sen(u, k=1.0, fase=0.0):
    return math.sin(2 * math.pi * (k * u + fase))


def cos_(u, k=1.0, fase=0.0):
    return math.cos(2 * math.pi * (k * u + fase))


def mistura(a, b, t):
    return a + (b - a) * t


def _tempo(chaves, k):
    n = len(chaves)
    return chaves[k % n][0] + (k // n)


def trilha(chaves, u):
    """Valor periodico em u (0..1) passando pelas chaves [(u, valor[, modo])]. Hermite com tangente automatica
    (movimento continuo, sem parada em cada chave); modo "parar" zera a velocidade na chave; modo = funcao
    (acelera, freia, suave) troca a curva do trecho que comeca na chave. valor: numero ou Vector."""
    n = len(chaves)
    u = u % 1.0
    if u < chaves[0][0]:
        u += 1.0
    i = max(k for k in range(n) if chaves[k][0] <= u)
    t0, t1 = _tempo(chaves, i), _tempo(chaves, i + 1)
    x0, x1 = chaves[i][1], chaves[(i + 1) % n][1]
    s = (u - t0) / (t1 - t0)
    modo = chaves[i][2] if len(chaves[i]) > 2 else None
    if callable(modo):
        return mistura(x0, x1, modo(s))

    def tang(k):
        c = chaves[k % n]
        if len(c) > 2 and c[2] == "parar":
            return c[1] * 0
        xp, xn = chaves[(k - 1) % n][1], chaves[(k + 1) % n][1]
        return (xn - xp) / (_tempo(chaves, k + 1) - _tempo(chaves, k - 1))

    m0, m1 = tang(i), tang(i + 1)
    d = t1 - t0
    h00 = 2 * s ** 3 - 3 * s ** 2 + 1
    h10 = s ** 3 - 2 * s ** 2 + s
    h01 = -2 * s ** 3 + 3 * s ** 2
    h11 = s ** 3 - s ** 2
    return x0 * h00 + m0 * (h10 * d) + x1 * h01 + m1 * (h11 * d)


def rot_quadros(d0, n0, d1, n1):
    """Giro que leva a direcao d0 (e o lado n0) para d1 (e n1)."""
    def q(d, n):
        d = Vector(d).normalized()
        z = d.cross(Vector(n)).normalized()
        y = z.cross(d)
        return Matrix((d, y, z)).transposed()
    return (q(d1, n1) @ q(d0, n0).transposed()).to_quaternion()


def hermite(p0, p1, m0, m1, s):
    h00 = 2 * s ** 3 - 3 * s ** 2 + 1
    h10 = s ** 3 - 2 * s ** 2 + s
    h01 = -2 * s ** 3 + 3 * s ** 2
    h11 = s ** 3 - s ** 2
    return p0 * h00 + m0 * h10 + p1 * h01 + m1 * h11


# ------------------------------------------------------------------ 1) malha
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
cena.render.fps = FPS
bpy.ops.import_scene.gltf(filepath=ENTRADA)
malhas = [o for o in cena.objects if o.type == "MESH"]
if not malhas:
    raise SystemExit("o glb nao tem malha")
for o in malhas:
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
for o in list(cena.objects):
    if o.type != "MESH":
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action="DESELECT")
for o in malhas:
    o.select_set(True)
bpy.context.view_layer.objects.active = malhas[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(malhas) > 1:
    bpy.ops.object.join()
corpo = bpy.context.view_layer.objects.active
corpo.name = J.get("nome", "Animal") + "_malha"
me = corpo.data
log("malha original:", len(me.vertices), "vertices,", len(me.polygons), "faces")

# solda (faces soltas -> malha ligada; UV fica por canto de face, nao se perde)
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=float(J.get("solda", 0.001)))
bm.to_mesh(me)
bm.free()
for nome in ("custom_normal", "sharp_face", "sharp_edge"):
    a = me.attributes.get(nome)
    if a is not None:
        me.attributes.remove(a)
log("depois da solda:", len(me.vertices), "vertices")

# giro para a frente em -Y, escala, centro
GIRO = {"-y": 0, "+x": -90, "-x": 90, "+y": 180}
frente = J.get("frente", "-y")
if frente not in GIRO:
    raise SystemExit("frente deve ser -y, +y, +x ou -x")
M_pre = Matrix.Scale(float(J.get("escala", 1.0)), 4) @ Matrix.Rotation(math.radians(GIRO[frente]), 4, "Z")
MK = J["marcos"]


def P_pre(p):
    return M_pre @ Vector(p)


pts = [M_pre @ v.co for v in me.vertices]
zmin = min(p.z for p in pts)
cx = (min(p.x for p in pts) + max(p.x for p in pts)) / 2
cy = (P_pre(MK["braco_L"]["ombro"]).y + P_pre(MK["perna_L"]["quadril"]).y) / 2
M_norm = T((-cx, -cy, -zmin)) @ M_pre
me.transform(M_norm)
me.update()
log("transformacao aplicada: giro", GIRO[frente], "graus, desloc", (-round(cx, 4), -round(cy, 4), -round(zmin, 4)))


def mk(p):
    return M_norm @ Vector(p)


# marcos no sistema final (R = espelho de L em x)
M = {k: mk(MK[k]) for k in ("quadril", "lombar", "torax", "pescoco", "cabeca", "cabeca_ponta")}
TEM_MAND = "mandibula" in MK and "mandibula_ponta" in MK
if TEM_MAND:
    M["mandibula"], M["mandibula_ponta"] = mk(MK["mandibula"]), mk(MK["mandibula_ponta"])
CAUDA = [mk(p) for p in MK.get("cauda", [])]


def espelho(v):
    return Vector((-v.x, v.y, v.z))


MEMB = {}
for lado in ("L", "R"):
    for tipo, chaves in (("braco", ("ombro", "cotovelo", "pulso", "ponta")), ("perna", ("quadril", "joelho", "tornozelo", "ponta"))):
        nome = f"{tipo}_{lado}"
        if nome in MK:
            MEMB[nome] = [mk(MK[nome][c]) for c in chaves]
        else:
            MEMB[nome] = [espelho(mk(MK[f"{tipo}_L"][c])) for c in chaves]


# subdivide a cauda: aneis extras entre os aneis do modelo (curva macia com os mesmos ossos)
def dist_polilinha(p, linha):
    melhor = (1e9, 0, 0.0)
    for k in range(len(linha) - 1):
        a, b = linha[k], linha[k + 1]
        ab = b - a
        t = clamp((p - a).dot(ab) / ab.length_squared)
        d = (p - (a + ab * t)).length
        if d < melhor[0]:
            melhor = (d, k, t)
    return melhor


cortes_cauda = int(J.get("subdividir_cauda", 0))
if cortes_cauda > 0 and len(CAUDA) >= 3:
    bm = bmesh.new()
    bm.from_mesh(me)
    d0 = (CAUDA[1] - CAUDA[0])

    def na_cauda(co):
        if (co - CAUDA[0]).dot(d0.normalized()) < 0.2 * d0.length:
            return False
        d, k, t = dist_polilinha(co, CAUDA)
        return d < 0.45

    faces = [f for f in bm.faces if all(na_cauda(v.co) for v in f.verts)]
    bmesh.ops.join_triangles(bm, faces=faces, angle_face_threshold=math.radians(40), angle_shape_threshold=math.radians(60),
                             cmp_seam=False, cmp_sharp=False, cmp_uvs=False, cmp_vcols=False, cmp_materials=True)
    arestas = []
    for e in bm.edges:
        a, b = e.verts[0].co, e.verts[1].co
        if not (na_cauda(a) and na_cauda(b)):
            continue
        _, k, _ = dist_polilinha((a + b) / 2, CAUDA)
        eixo = (CAUDA[k + 1] - CAUDA[k]).normalized()
        if abs((b - a).normalized().dot(eixo)) > 0.85 and (b - a).length > 0.3:
            arestas.append(e)
    if arestas:
        bmesh.ops.subdivide_edges(bm, edges=arestas, cuts=cortes_cauda, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(me)
    bm.free()
    me.update()
    log("cauda subdividida:", len(arestas), "arestas,", cortes_cauda, "cortes ->", len(me.vertices), "vertices")
me.shade_smooth()

# ------------------------------------------------------------------ 2) esqueleto
arm_dados = bpy.data.armatures.new(J.get("nome", "Animal") + "_esqueleto")
arm = bpy.data.objects.new(J.get("nome", "Animal"), arm_dados)
cena.collection.objects.link(arm)
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = arm
arm.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
eb = arm_dados.edit_bones


def osso(nome, cab, ponta, pai=None, deforma=True):
    b = eb.new(nome)
    b.head, b.tail = Vector(cab), Vector(ponta)
    b.roll = 0.0
    if pai:
        b.parent = eb[pai]
        b.use_connect = False
    b.use_deform = deforma
    return b


osso("Raiz", (0, 0, 0), (0, -0.5, 0), deforma=False)
osso("Quadril", M["quadril"], M["lombar"], "Raiz")
osso("Coluna", M["lombar"], M["torax"], "Quadril")
osso("Peito", M["torax"], M["pescoco"], "Coluna")
osso("Pescoco", M["pescoco"], M["cabeca"], "Peito")
osso("Cabeca", M["cabeca"], M["cabeca_ponta"], "Pescoco")
if TEM_MAND:
    osso("Mandibula", M["mandibula"], M["mandibula_ponta"], "Cabeca")
NOMES_CAUDA = []
pai = "Quadril"
for k in range(len(CAUDA) - 1):
    n = f"Cauda{k + 1}"
    osso(n, CAUDA[k], CAUDA[k + 1], pai)
    NOMES_CAUDA.append(n)
    pai = n
LIMBS = {}  # nome -> (sup, inf, ponta, pai, polo padrao)
for lado, sx in (("L", 1), ("R", -1)):
    s, e, w, f = MEMB[f"braco_{lado}"]
    osso(f"Braco.{lado}", s, e, "Peito")
    osso(f"Antebraco.{lado}", e, w, f"Braco.{lado}")
    osso(f"Mao.{lado}", w, f, f"Antebraco.{lado}")
    LIMBS[f"braco_{lado}"] = (f"Braco.{lado}", f"Antebraco.{lado}", f"Mao.{lado}", "Peito", (0.2 * sx, 1, 0))
    s, e, w, f = MEMB[f"perna_{lado}"]
    osso(f"Coxa.{lado}", s, e, "Quadril")
    osso(f"Canela.{lado}", e, w, f"Coxa.{lado}")
    osso(f"Pe.{lado}", w, f, f"Canela.{lado}")
    LIMBS[f"perna_{lado}"] = (f"Coxa.{lado}", f"Canela.{lado}", f"Pe.{lado}", "Quadril", (0.25 * sx, -1, 0.1))
PJ = J.get("pedra", {})
TAM_PEDRA = Vector(PJ.get("tamanho", [0.9, 0.8, 0.7]))
MAO_PEDRA = "Mao." + PJ.get("mao", "R")
# pedra em repouso: no chao entre as maos (dentro da caixa do bicho parado)
_wl, _wr = MEMB["braco_L"][2], MEMB["braco_R"][2]
_fl, _fr = MEMB["braco_L"][3], MEMB["braco_R"][3]
CENTRO_PEDRA = Vector((0.0, ((_wl + _fl) / 2).y, TAM_PEDRA.z / 2 + 0.01))
osso("Pedra", CENTRO_PEDRA, CENTRO_PEDRA + Vector((0, 0, max(0.3, TAM_PEDRA.z * 0.6))), MAO_PEDRA)
bpy.ops.object.mode_set(mode="OBJECT")
log("ossos:", len(arm_dados.bones))

# ------------------------------------------------------------------ 3) pesos
NAO_CALOR = {"Raiz", "Pedra"}


def grupos_por_vertice(obj):
    nomes = {g.index: g.name for g in obj.vertex_groups}
    return [{nomes[g.group]: g.weight for g in v.groups if g.weight > 1e-6} for v in obj.data.vertices]


def gravar_pesos(obj, pesos):
    for g in list(obj.vertex_groups):
        obj.vertex_groups.remove(g)
    grupos = {}
    for i, ws in enumerate(pesos):
        for n, w in ws.items():
            if n not in grupos:
                grupos[n] = obj.vertex_groups.new(name=n)
            grupos[n].add([i], w, "REPLACE")


def dist_segmento(p, a, b):
    ab = b - a
    t = clamp((p - a).dot(ab) / max(1e-9, ab.length_squared))
    return (p - (a + ab * t)).length, t


def pesos_proprios(obj):
    """Reserva (e metodo 'proprio'): 3 ossos mais perto (distancia ao segmento), queda suave 1/d^5."""
    ossos = [(b.name, b.head_local, b.tail_local) for b in arm.data.bones if b.use_deform and b.name not in NAO_CALOR]
    out = []
    for v in obj.data.vertices:
        ds = sorted(((dist_segmento(v.co, h, t)[0], n) for n, h, t in ossos))[:3]
        d0 = max(ds[0][0], 0.02)
        ws = {n: (d0 / max(d, 0.02)) ** 5 for d, n in ds}
        s = sum(ws.values())
        out.append({n: w / s for n, w in ws.items()})
    return out


metodo = PESOS_CLI or J.get("pesos", "calor")
for b in arm.data.bones:
    if b.name in NAO_CALOR:
        b.use_deform = False
ok_calor = False
if metodo == "calor":
    bpy.ops.object.select_all(action="DESELECT")
    corpo.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    pesos = grupos_por_vertice(corpo)
    vazios = sum(1 for ws in pesos if not ws)
    sem_peso = [b.name for b in arm.data.bones if b.use_deform and not any(b.name in ws for ws in pesos)]
    log("calor: vertices sem peso", vazios, "| ossos sem vertice", sem_peso)
    ok_calor = vazios < 0.02 * len(pesos)
    if not ok_calor:
        AVISOS.append("pesos por calor falharam; usando distancia")
    else:
        reserva = None
        for i, ws in enumerate(pesos):
            if not ws:
                reserva = reserva or pesos_proprios(corpo)
                pesos[i] = reserva[i]
if not ok_calor:
    pesos = pesos_proprios(corpo)
    if corpo.parent != arm:
        corpo.parent = arm
    if not any(m.type == "ARMATURE" for m in corpo.modifiers):
        corpo.modifiers.new("Armature", "ARMATURE").object = arm

# mandibula: so o queixo (abaixo da linha da boca, na frente da dobradica); o resto da cabeca e rigido
if TEM_MAND:
    H, Q = M["mandibula"], M["mandibula_ponta"]
    eixo = (Q - H)
    Lm = eixo.length
    for i, v in enumerate(corpo.data.vertices):
        ws = pesos[i]
        cab = ws.pop("Mandibula", 0.0)
        if not ws:
            ws = {"Cabeca": 1.0}
            cab = 0.0
        s = (v.co - H).dot(eixo) / (Lm * Lm)
        linha = H + eixo * clamp(s, 0, 1.2)
        e = v.co.z - linha.z
        dom = max(ws, key=ws.get) if ws else "Cabeca"
        if dom in ("Cabeca", "Pescoco", "Mandibula") and s > 0.0 and -0.3 < e < 0.08 and abs(v.co.x) < 0.75:
            wm = suave(s / 0.35) * (1 - suave((e + 0.02) / 0.1))
            tot = sum(ws.values()) or 1.0
            ws = {n: w / tot * (1 - wm) for n, w in ws.items()}
            if wm > 0.01:
                ws["Mandibula"] = wm
        else:
            ws["Cabeca"] = ws.get("Cabeca", 0.0) + cab
        pesos[i] = ws

# limpeza: osso dominante + pai + filhos, no maximo 4, soma 1
pai_de = {b.name: (b.parent.name if b.parent else None) for b in arm.data.bones}
filhos_de = {}
for n, p in pai_de.items():
    filhos_de.setdefault(p, []).append(n)
deforma = {b.name for b in arm.data.bones if b.use_deform}
limpos = []
for ws in pesos:
    ws = {n: w for n, w in ws.items() if n in deforma and w > 0}
    if not ws:
        limpos.append({"Quadril": 1.0})
        continue
    dom = max(ws, key=ws.get)
    ok = {dom, pai_de.get(dom)} | set(filhos_de.get(dom, []))
    ws = {n: w for n, w in ws.items() if n in ok}
    top = sorted(ws.items(), key=lambda kv: -kv[1])[:4]
    top = [(n, w) for n, w in top if w >= 0.02] or top[:1]
    s = sum(w for _, w in top)
    limpos.append({n: w / s for n, w in top})
gravar_pesos(corpo, limpos)
for b in arm.data.bones:
    if b.name == "Pedra":
        b.use_deform = True
cont = {}
for ws in limpos:
    d = max(ws, key=ws.get)
    cont[d] = cont.get(d, 0) + 1
log("vertices por osso dominante:", dict(sorted(cont.items())))

# ------------------------------------------------------------------ 4) pedra
def criar_pedra():
    mp = bpy.data.meshes.new("Pedra")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.5)
    rnd = random.Random(11)
    for v in bm.verts:
        n = v.co.normalized()
        f = 1 + rnd.uniform(-0.07, 0.07)
        v.co = Vector((n.x * TAM_PEDRA.x, n.y * TAM_PEDRA.y, n.z * TAM_PEDRA.z)) * 0.5 * f
        if v.co.z < -TAM_PEDRA.z * 0.3:  # base mais chata
            v.co.z = -TAM_PEDRA.z * 0.3 + (v.co.z + TAM_PEDRA.z * 0.3) * 0.35
    # facetas de rocha: amassa alguns vertices
    for v in bm.verts:
        if rnd.random() < 0.25:
            v.co *= 0.9
    bmesh.ops.translate(bm, verts=bm.verts, vec=CENTRO_PEDRA)
    bm.to_mesh(mp)
    bm.free()
    for p in mp.polygons:
        p.use_smooth = False
    mat = bpy.data.materials.new("Pedra_mat")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    cor = PJ.get("cor", [0.42, 0.4, 0.37])
    bsdf.inputs["Base Color"].default_value = (cor[0], cor[1], cor[2], 1)
    bsdf.inputs["Roughness"].default_value = 0.92
    mat.diffuse_color = (cor[0], cor[1], cor[2], 1)
    mp.materials.append(mat)
    ob = bpy.data.objects.new("Pedra", mp)
    cena.collection.objects.link(ob)
    ob.parent = arm
    g = ob.vertex_groups.new(name="Pedra")
    g.add(list(range(len(mp.vertices))), 1.0, "REPLACE")
    ob.modifiers.new("Armature", "ARMATURE").object = arm
    return ob


pedra_obj = criar_pedra()

# ------------------------------------------------------------------ 5) solucionador de pose
class Alvo:
    def __init__(self, pulso, rot=None, polo=None):
        self.pulso = Vector(pulso)
        self.rot = rot if rot is not None else Quaternion()
        self.polo = Vector(polo) if polo is not None else None


class Pose:
    def __init__(self):
        self.corpo = Matrix.Identity(4)   # transformacao rigida do quadril (mundo)
        self.coluna = Quaternion()       # giros relativos (eixos de repouso)
        self.peito = Quaternion()
        self.cabeca = Quaternion()       # orientacao da cabeca NO MUNDO (giro a partir do repouso)
        self.parte_pescoco = 0.45        # quanto do giro (peito -> cabeca) fica no pescoco
        self.mandibula = 0.0             # graus (+ = abre)
        self.cauda = []                  # giros relativos por segmento
        self.cauda_chao = 0.13           # z minimo do eixo da cauda (None = atravessa o chao)
        self.membros = {}                # nome -> Alvo
        self.pedra = None                # (posicao, quat, escala) no mundo; None = escondida na mao


class Rig:
    def __init__(self, arm):
        bones = arm.data.bones
        self.arm = arm
        self.Mr = {b.name: b.matrix_local.copy() for b in bones}
        self.Mri = {n: m.inverted() for n, m in self.Mr.items()}
        self.h = {b.name: b.head_local.copy() for b in bones}
        self.t = {b.name: b.tail_local.copy() for b in bones}
        self.pai = {b.name: (b.parent.name if b.parent else None) for b in bones}
        prof = {}

        def pr(n):
            if n not in prof:
                prof[n] = 0 if self.pai[n] is None else pr(self.pai[n]) + 1
            return prof[n]
        self.ordem = sorted(self.h, key=pr)
        self.polo_rep = {}
        for m, (a, b, c, p, padrao) in LIMBS.items():
            S, E, W = self.h[a], self.h[b], self.h[c]
            d = (W - S).normalized()
            q = (E - S) - d * (E - S).dot(d)
            self.polo_rep[m] = q.normalized() if q.length > 0.02 else Vector(padrao).normalized()
        self.estirados = 0
        self.est_m = {}

    def tronco(self, P):
        A = {"Raiz": Matrix.Identity(4), "Quadril": P.corpo}
        A["Coluna"] = A["Quadril"] @ rot_em(self.h["Coluna"], P.coluna)
        A["Peito"] = A["Coluna"] @ rot_em(self.h["Peito"], P.peito)
        q_peito = A["Peito"].to_quaternion()
        q_pesc = q_peito.slerp(P.cabeca, P.parte_pescoco)
        hp = A["Peito"] @ self.h["Pescoco"]
        A["Pescoco"] = T(hp) @ R4(q_pesc) @ T(-self.h["Pescoco"])
        hc = A["Pescoco"] @ self.h["Cabeca"]
        A["Cabeca"] = T(hc) @ R4(P.cabeca) @ T(-self.h["Cabeca"])
        if "Mandibula" in self.h:
            A["Mandibula"] = A["Cabeca"] @ rot_em(self.h["Mandibula"], qeixo((1, 0, 0), P.mandibula))
        return A

    def resolver(self, P):
        A = self.tronco(P)
        pai = "Quadril"
        for k, nome in enumerate(NOMES_CAUDA):
            q = P.cauda[k] if k < len(P.cauda) else Quaternion()
            Ab = A[pai] @ rot_em(self.h[nome], q)
            if P.cauda_chao is not None:
                H = Ab @ self.h[nome]
                Tt = Ab @ self.t[nome]
                if Tt.z < P.cauda_chao:
                    L = (Tt - H).length
                    d = (Tt - H) / L
                    hz = Vector((d.x, d.y, 0.0))
                    hz = hz.normalized() if hz.length > 1e-4 else Vector((0, 1, 0))
                    dz = clamp((P.cauda_chao - H.z) / L, -1, 1)
                    d2 = hz * math.sqrt(1 - dz * dz) + Vector((0, 0, dz))
                    Ab = T(H) @ R4(d.rotation_difference(d2)) @ T(-H) @ Ab
            A[nome] = Ab
            pai = nome
        for m, alvo in P.membros.items():
            self.ik(A, m, alvo)
        for n in self.ordem:  # o que ninguem mexeu segue o pai
            if n not in A:
                A[n] = A[self.pai[n]] if self.pai[n] else Matrix.Identity(4)
        mao = MAO_PEDRA
        if P.pedra is None:
            centro_mao = (self.h[mao] + self.t[mao]) / 2 + Vector((0, 0, 0.08))
            pos = A[mao] @ centro_mao
            A["Pedra"] = T(pos) @ R4(A[mao].to_quaternion()) @ Matrix.Scale(0.001, 4) @ T(-self.h["Pedra"])
        else:
            pos, q, s = P.pedra
            A["Pedra"] = T(pos) @ R4(q) @ Matrix.Scale(s, 4) @ T(-self.h["Pedra"])
        return A

    def ik(self, A, m, alvo):
        a, b, c, pai, _ = LIMBS[m]
        S0, E0, W0 = self.h[a], self.h[b], self.h[c]
        L1, L2 = (E0 - S0).length, (W0 - E0).length
        S = A[pai] @ S0
        polo = alvo.polo if alvo.polo is not None else A[pai].to_3x3() @ self.polo_rep[m]
        dv = alvo.pulso - S
        d = dv.length
        dmax = (L1 + L2) * 0.9995
        dmin = abs(L1 - L2) + 0.05
        if d > dmax + 0.01:
            self.estirados += 1
            self.est_m[m] = round(max(self.est_m.get(m, 0.0), d - dmax), 3)
        d = clamp(d, dmin, dmax)
        u = dv.normalized()
        W = S + u * d
        aa = (L1 * L1 - L2 * L2 + d * d) / (2 * d)
        hh = math.sqrt(max(0.0, L1 * L1 - aa * aa))
        p = polo - u * polo.dot(u)
        if p.length < 1e-5:
            p = u.orthogonal()
        p.normalize()
        E = S + u * aa + p * hh
        u0 = (W0 - S0).normalized()
        n0 = u0.cross(self.polo_rep[m]).normalized()
        n1 = u.cross(p).normalized()

        def quadro(x, n):
            x = x.normalized()
            z = x.cross(n).normalized()
            y = z.cross(x)
            return Matrix((x, y, z)).transposed()
        Rs = quadro(E - S, n1) @ quadro(E0 - S0, n0).transposed()
        Ri = quadro(W - E, n1) @ quadro(W0 - E0, n0).transposed()
        A[a] = T(S) @ Rs.to_4x4() @ T(-S0)
        A[b] = T(E) @ Ri.to_4x4() @ T(-E0)
        A[c] = T(W) @ R4(alvo.rot) @ T(-W0)

    def bases(self, A):
        out = {}
        for n in self.ordem:
            p = self.pai[n]
            L = A[n] if p is None else A[p].inverted() @ A[n]
            out[n] = (self.Mri[n] @ L @ self.Mr[n]).decompose()
        return out


rig = Rig(arm)
H0 = rig.h
T0 = rig.t

# ------------------------------------------------------------------ 6) medidas e posturas
OMBROS = (H0["Braco.L"] + H0["Braco.R"]) / 2
QUADS = (H0["Coxa.L"] + H0["Coxa.R"]) / 2
NC = len(NOMES_CAUDA)


def caixa_repouso():
    pts = [v.co for v in corpo.data.vertices] + [v.co for v in pedra_obj.data.vertices]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx


_mn, _mx = caixa_repouso()
_tam = _mx - _mn
ESC_MOTOR = min(MOTOR.get("altura", 2.7) / _tam.z, MOTOR.get("comprimento", 5.0) / max(_tam.x, _tam.y))
PASSOS = MOTOR.get("passo", {})


def vel(acao):
    """Quanto o motor anda por quadro nesta acao, em unidades do modelo (a pata apoiada recua isso por quadro)."""
    return PASSOS.get(acao, 0.0) / ESC_MOTOR


log("caixa em repouso", tuple(round(c, 3) for c in _tam), "escala do motor", round(ESC_MOTOR, 4),
    "| passo por quadro (modelo):", {k: round(vel(k), 4) for k in PASSOS})


def corpo_em(pivo, destino, yaw=0.0, pitch=0.0, roll=0.0):
    return T(destino) @ R4(ypr(yaw, pitch, roll)) @ T(-Vector(pivo))


def pata(m, contato, rot=None, polo=None):
    """Mao/pe pelo ponto de contato (ponta dos dedos): rot gira a mao/pe em torno da ponta."""
    a, b, c, _, _ = LIMBS[m]
    rot = rot if rot is not None else Quaternion()
    W = Vector(contato) + rot @ (H0[c] - T0[c])
    return Alvo(W, rot, polo)


def polo_braco(lado, x=0.25, y=1.0, z=0.0):
    s = 1 if lado == "L" else -1
    return Vector((x * s, y, z))


def polo_perna(lado, x=0.3, y=-1.0, z=0.1):
    s = 1 if lado == "L" else -1
    return Vector((x * s, y, z))


# postura de quatro (Q): tronco gira em torno dos ombros, quadril sobe e vai para tras
Q_PITCH = float(J.get("postura_quatro", {}).get("inclinacao", 36.0))
Q_DESL = Vector(J.get("postura_quatro", {}).get("desloc_ombros", [0.0, -0.1, -0.25]))


def corpo_Q(dx=0.0, dy=0.0, dz=0.0, yaw=0.0, pitch=0.0, roll=0.0):
    return corpo_em(OMBROS, OMBROS + Q_DESL + Vector((dx, dy, dz)), yaw, Q_PITCH + pitch, roll)


def neutros(Acorpo, frente_mao=0.3, frente_pe=0.1, abre_mao=0.0, abre_pe=0.0):
    """Pontos de contato (ponta dos dedos) com a pata embaixo do ombro/quadril na postura Acorpo."""
    out = {}
    for lado, s in (("L", 1), ("R", -1)):
        a, b, c, _, _ = LIMBS[f"braco_{lado}"]
        omb = Acorpo @ H0[a]
        pulso_y = omb.y - frente_mao
        out[f"braco_{lado}"] = Vector((T0[c].x + s * abre_mao, pulso_y - (H0[c] - T0[c]).y, T0[c].z))
        a, b, c, _, _ = LIMBS[f"perna_{lado}"]
        qd = Acorpo @ H0[a]
        torn_y = qd.y - frente_pe
        out[f"perna_{lado}"] = Vector((T0[c].x + s * abre_pe, torn_y - (H0[c] - T0[c]).y, T0[c].z))
    return out


def polos_Q():
    return {"braco_L": polo_braco("L"), "braco_R": polo_braco("R"), "perna_L": polo_perna("L"), "perna_R": polo_perna("R")}


def apoiar(P, contatos, polos=None, rots=None):
    polos = polos or polos_Q()
    for m, c in contatos.items():
        P.membros[m] = pata(m, c, (rots or {}).get(m), polos.get(m))


def cauda_curva(pitches, yaws=None, rolls=None):
    yaws = yaws or [0.0] * NC
    rolls = rolls or [0.0] * NC
    return [ypr(yaws[k] if k < len(yaws) else 0, pitches[k] if k < len(pitches) else 0, rolls[k] if k < len(rolls) else 0) for k in range(NC)]


_d1 = T0[NOMES_CAUDA[0]] - H0[NOMES_CAUDA[0]] if NOMES_CAUDA else Vector((0, 1, 0))
ANG_CAUDA0 = math.degrees(math.atan2(_d1.z, max(1e-6, _d1.y)))  # angulo do 1o segmento em repouso (+ = sobe para tras)


def pitch_cauda(angulo_mundo, pitch_corpo):
    """Giro relativo do 1o segmento para ele ficar com o angulo pedido no mundo (graus acima da horizontal, para tras)."""
    return angulo_mundo - (ANG_CAUDA0 + pitch_corpo)


def onda_cauda(u, amp, k=1.0, atraso=0.1, base=0.4):
    """Balanco lateral que corre pela cauda (ponta atrasada e mais solta)."""
    return [amp * (base + (1 - base) * i / max(1, NC - 1)) * sen(u, k, -atraso * i) for i in range(NC)]


# ------------------------------------------------------------------ 7) acoes
QN = corpo_Q()
CONT_Q = neutros(QN)


def idle(u):
    P = Pose()
    resp = sen(u, 2)
    P.corpo = corpo_Q(dz=-0.06 + 0.025 * resp, pitch=0.8 * resp)
    P.coluna = ypr(0, -0.6 * resp, 0)
    P.peito = ypr(0, -1.0 * resp, 0)
    olhar = trilha([(0.0, 0.0), (0.12, 30.0, "parar"), (0.38, 30.0, "parar"), (0.5, 0.0), (0.62, -30.0, "parar"), (0.88, -30.0, "parar")], u)
    P.cabeca = ypr(olhar, 4 + 3 * sen(u, 1, 0.25), -0.12 * olhar)
    P.parte_pescoco = 0.45
    sw = onda_cauda(u, 12, 1, 0.08)
    P.cauda = cauda_curva([pitch_cauda(-12, Q_PITCH + 0.8 * resp), -28, -14, 0, 0], [sw[0], sw[1], 8 + sw[2], 18 + sw[3], 26 + sw[4]])
    apoiar(P, CONT_Q)
    return P


def walk(u, N=36):
    P = Pose()
    v = vel("Walk")
    duty = 0.64
    exc = v * N * duty
    fases = {"perna_L": 0.0, "braco_R": 0.18, "perna_R": 0.5, "braco_L": 0.68}
    dz = -0.05 * cos_(u, 2, 0.1)
    P.corpo = corpo_Q(dz=dz - 0.02, yaw=3.0 * sen(u, 1, 0.0), pitch=1.2 * sen(u, 2, 0.15), roll=2.5 * sen(u, 1, 0.25))
    P.coluna = ypr(-2.0 * sen(u, 1, 0.0), 0, 0)
    P.peito = ypr(-2.0 * sen(u, 1, 0.0), 0, -1.5 * sen(u, 1, 0.25))
    P.cabeca = ypr(0, 6 + 2.0 * sen(u, 2, 0.3), 0)
    P.parte_pescoco = 0.5
    sw = onda_cauda(u, 7, 1, 0.1)
    P.cauda = cauda_curva([pitch_cauda(45, Q_PITCH), 12, -10, -24, -28], sw)
    alvos = {}
    for m, fase in fases.items():
        base = CONT_Q[m]
        p = (u - fase) % 1.0
        ts = (1 - duty) * N
        if p < duty:
            s = p / duty
            y = base.y - exc / 2 + exc * s
            z = base.z
            alfa = (40 if "braco" in m else 32) * suave((s - 0.72) / 0.28)
        else:
            q = (p - duty) / (1 - duty)
            y = hermite(base.y + exc / 2, base.y - exc / 2, v * ts, v * ts, q)
            z = base.z + (0.42 if "braco" in m else 0.36) * math.sin(math.pi * q)
            alfa = (40 if "braco" in m else 32) * (1 - suave(q / 0.7))
        c = Vector((base.x, y, z))
        alvos[m] = pata(m, c, qeixo((1, 0, 0), alfa), polos_Q()[m])
    P.membros = alvos
    return P


def gallop(u, N=18):
    P = Pose()
    v = vel("Gallop")
    duty = 0.3
    exc = v * N * duty
    fases = {"perna_L": 0.0, "perna_R": 0.05, "braco_L": 0.5, "braco_R": 0.56}
    # galope saltado (bound): costas dobradas quando as patas de tras pousam embaixo da barriga (u~0.05),
    # esticadas quando as maos pousam la na frente (u~0.55); dois voos curtos
    flex = cos_(u, 1, -0.06)
    pitch = 9 * sen(u, 1, 0.32)
    P.corpo = corpo_Q(dz=-0.08 + 0.2 * max(0.0, sen(u, 2, 0.18)), pitch=pitch)
    P.coluna = ypr(0, 15 * flex, 0)
    P.peito = ypr(0, 7 * flex, 0)
    P.cabeca = ypr(0, 6 - 4 * sen(u, 1, 0.3), 0)
    P.parte_pescoco = 0.55
    P.cauda = cauda_curva([pitch_cauda(22 + 8 * sen(u, 1, 0.15), Q_PITCH + pitch), 6, 0, -5, -8], onda_cauda(u, 3, 1, 0.1))
    cont = neutros(corpo_Q(dz=-0.08), frente_mao=0.55, frente_pe=0.75)
    for m, fase in fases.items():
        base = cont[m]
        p_ = (u - fase) % 1.0
        ts = (1 - duty) * N
        if p_ < duty:
            s = p_ / duty
            y = base.y - exc / 2 + exc * s
            z = base.z
            alfa = 50 * suave((s - 0.55) / 0.45)
        else:
            q = (p_ - duty) / (1 - duty)
            y = hermite(base.y + exc / 2, base.y - exc / 2, v * ts, v * ts, q)
            z = base.z + 0.6 * math.sin(math.pi * q)
            alfa = 50 * (1 - suave(q / 0.55))
        P.membros[m] = pata(m, Vector((base.x, y, z)), qeixo((1, 0, 0), alfa), polos_Q()[m])
    return P


def jump(u, N=30):
    P = Pose()
    v = vel("Jump")
    # 0-0.1 amortece a queda | 0.1-0.22 agachado | 0.22-0.33 impulso (maos saem 0.28, pes 0.33)
    # 0.33-0.88 no ar (apice 0.6) | maos tocam 0.88, pes 0.93
    dz = trilha([(0.0, -0.32), (0.12, -0.58, "parar"), (0.22, -0.5), (0.31, 0.25), (0.6, 1.4, "parar"), (0.86, 0.15), (0.93, -0.12)], u)
    pitch = trilha([(0.0, 8.0), (0.15, 10.0), (0.28, -14.0), (0.42, -10.0), (0.6, 0.0), (0.8, 10.0), (0.9, 12.0)], u)
    P.corpo = corpo_Q(dz=dz, pitch=pitch)
    P.coluna = ypr(0, trilha([(0.0, -4.0), (0.18, -9.0), (0.32, 8.0), (0.6, 0.0), (0.88, -6.0)], u), 0)
    P.cabeca = ypr(0, trilha([(0.0, 12.0), (0.2, 14.0), (0.33, -10.0), (0.6, -2.0), (0.86, 14.0)], u), 0)
    P.parte_pescoco = 0.5
    P.cauda = cauda_curva([pitch_cauda(trilha([(0.0, 0.0), (0.3, 20.0), (0.6, 40.0), (0.85, 15.0)], u), Q_PITCH + pitch), 12, 4, -10, -15])
    A = rig.tronco(P)
    toques = {"braco_L": (0.875, 0.28), "braco_R": (0.885, 0.285), "perna_L": (0.925, 0.33), "perna_R": (0.935, 0.335)}
    cont = neutros(corpo_Q(), frente_mao=0.3, frente_pe=0.15)
    for m, (pousa, sai) in toques.items():
        a, b, c, pai, _ = LIMBS[m]
        base = cont[m]
        dur = (sai - pousa) % 1.0
        exc = v * N * dur
        p_ = (u - pousa) % 1.0
        polo = polos_Q()[m]
        if p_ < dur:  # no chao: recua com o motor; o calcanhar sobe no fim
            s = p_ / dur
            P.membros[m] = pata(m, Vector((base.x, base.y - exc / 2 + exc * s, base.z)), qeixo((1, 0, 0), 50 * suave((s - 0.75) / 0.25)), polo)
            continue
        q = (p_ - dur) / (1 - dur)
        y = hermite(base.y + exc / 2, base.y - exc / 2, v * (1 - dur) * N, v * (1 - dur) * N, q)
        chao = pata(m, Vector((base.x, y, base.z + 0.25 * math.sin(math.pi * q))), qeixo((1, 0, 0), 50 * (1 - suave(q / 0.4))), polo)
        # no ar: pata dobrada junto do corpo (de tras) ou esticada para a frente (maos)
        raiz_m = A[pai] @ H0[a]
        if "perna" in m:
            ar_ = raiz_m + Vector((0.08 if m.endswith("L") else -0.08, trilha([(0.0, 0.6), (0.5, -0.2), (0.9, -0.5)], q), -1.05))
            rot_ar = qeixo((1, 0, 0), 35 * (1 - q))
        else:
            ar_ = raiz_m + Vector((0.0, trilha([(0.0, 0.3), (0.5, -1.0), (0.9, -0.9)], q), -1.55))
            rot_ar = qeixo((1, 0, 0), -10)
        w = math.sin(math.pi * q) ** 0.6
        P.membros[m] = Alvo(chao.pulso.lerp(ar_, w), chao.rot.slerp(rot_ar, w), polo)
    return P


def attack(u):
    P = Pose()
    # 0-0.22 prepara (recua e abaixa) | 0.22-0.4 bote para frente, peito sobe, bracos golpeiam | 0.4-0.6 bate no chao
    # | 0.6-1 volta
    dy = trilha([(0.0, 0.0), (0.2, 0.3, "parar"), (0.36, -0.95), (0.5, -0.8, "parar"), (0.75, -0.1)], u)
    dz = trilha([(0.0, 0.0), (0.2, -0.18, "parar"), (0.34, 0.4), (0.46, 0.05, "parar"), (0.75, 0.0)], u)
    pitch = trilha([(0.0, 0.0), (0.2, 4.0, "parar"), (0.33, -22.0), (0.46, 2.0, "parar"), (0.75, 0.0)], u)
    P.corpo = corpo_Q(dy=dy, dz=dz, pitch=pitch)
    P.peito = ypr(0, trilha([(0.0, 0.0), (0.2, 4.0), (0.33, -10.0), (0.46, 0.0), (0.75, 0.0)], u), 0)
    P.cabeca = ypr(0, trilha([(0.0, 5.0), (0.2, 18.0, "parar"), (0.34, -12.0), (0.5, -6.0, "parar"), (0.75, 5.0)], u),
                   3 * sen(u, 4) * suave((u - 0.36) / 0.05) * (1 - suave((u - 0.56) / 0.06)))
    P.mandibula = trilha([(0.0, 0.0), (0.24, 0.0, "parar"), (0.36, 22.0, "parar"), (0.54, 22.0, "parar"), (0.7, 0.0, "parar")], u)
    P.cauda = cauda_curva([trilha([(0.0, -30.0), (0.3, 35.0), (0.6, 35.0), (0.85, -30.0)], u), 10, 0, -5, -5])
    apoiar(P, {m: CONT_Q[m] for m in ("perna_L", "perna_R")})
    for lado, s in (("L", 1), ("R", -1)):
        m = f"braco_{lado}"
        base = CONT_Q[m]
        atraso = 0.0 if lado == "R" else 0.03
        uu = u - atraso
        fy = trilha([(0.0, 0.0), (0.22, 0.05, "parar"), (0.33, -1.0), (0.42, -1.05, "parar"), (0.58, -1.05, "parar"), (0.8, 0.0, "parar")], uu)
        fz = trilha([(0.0, 0.0), (0.22, 0.0, "parar"), (0.32, 1.0), (0.41, 0.0, "parar"), (0.58, 0.0, "parar"), (0.8, 0.0, "parar")], uu)
        alfa = trilha([(0.0, 0.0), (0.22, 0.0, "parar"), (0.3, -60.0), (0.41, 0.0, "parar"), (0.8, 0.0, "parar")], uu)
        c = base + Vector((0.0, fy, fz))
        P.membros[m] = pata(m, c, qeixo((1, 0, 0), alfa), polo_braco(lado, 0.6, 1.0, -0.2))
    return P


def look(u):
    P = Pose()
    resp = sen(u, 2)
    vira = trilha([(0.0, -10.0), (0.14, -58.0, "parar"), (0.82, -58.0, "parar")], u)
    inclina = trilha([(0.0, 0.0), (0.2, 0.0, "parar"), (0.32, -14.0, "parar"), (0.48, -14.0, "parar"), (0.58, 10.0, "parar"),
                      (0.7, 10.0, "parar"), (0.8, 0.0, "parar")], u)
    P.corpo = corpo_Q(dz=-0.04 + 0.02 * resp, yaw=0.18 * vira, roll=0.06 * vira)
    P.coluna = ypr(0.12 * vira, -0.5 * resp, 0)
    P.peito = ypr(0.18 * vira, -0.8 * resp, 0)
    P.cabeca = ypr(vira, trilha([(0.0, 2.0), (0.3, -6.0), (0.5, 6.0), (0.75, -4.0)], u), inclina)
    P.parte_pescoco = 0.5
    sw = onda_cauda(u, 9, 1, 0.08)
    P.cauda = cauda_curva([pitch_cauda(-10, Q_PITCH), -28, -14, 0, 0], [sw[0], sw[1], -8 + sw[2], -18 + sw[3], -24 + sw[4]])
    apoiar(P, CONT_Q)
    return P


# sentado (S): perto do repouso, tronco um pouco mais em pe girando em torno do assento
ASSENTO = Vector((0.0, H0["Quadril"].y + 0.1, 0.1))


def corpo_S(dy=0.0, dz=0.0, yaw=0.0, pitch=0.0, roll=0.0):
    return corpo_em(ASSENTO, ASSENTO + Vector((0, dy, dz)), yaw, -12.0 + pitch, roll)


def contatos_S(Ac=None):
    """Sentado: pes como no repouso."""
    return {f"perna_{lado}": T0[LIMBS[f"perna_{lado}"][2]].copy() for lado in ("L", "R")}


def mao_no_joelho(lado, frente=0.7, alto=0.22, caida=35.0):
    """Antebraco apoiado no joelho, mao caida na frente dele (sentado com o tronco em pe)."""
    s = 1 if lado == "L" else -1
    joelho = H0[LIMBS[f"perna_{lado}"][1]]
    W = joelho + Vector((-0.08 * s, -frente, alto))
    return Alvo(W, qeixo((1, 0, 0), caida), Vector((0.25 * s, 0.6, -1.0)))


def polos_S():
    return {"perna_L": None, "perna_R": None}


def sit(u):
    P = Pose()
    resp = sen(u, 2)
    P.corpo = corpo_S(pitch=0.8 * resp, dz=0.01 * resp)
    P.peito = ypr(0, -1.0 * resp, 0)
    olhar = trilha([(0.0, 0.0), (0.1, 38.0, "parar"), (0.32, 38.0, "parar"), (0.45, 5.0, "parar"), (0.55, -32.0, "parar"),
                    (0.78, -32.0, "parar"), (0.9, 0.0, "parar")], u)
    tilt = trilha([(0.0, 0.0), (0.18, -8.0), (0.3, -8.0), (0.45, 0.0), (0.62, 9.0), (0.76, 9.0), (0.9, 0.0)], u)
    P.cabeca = ypr(olhar, 2 + 4 * sen(u, 1, 0.1), tilt)
    P.parte_pescoco = 0.4
    P.cauda = cauda_curva([0, 0, 0, 0, 0], [6, 10, 12, 14, 14 + 6 * sen(u)])
    apoiar(P, contatos_S(), polos_S())
    for lado in ("L", "R"):
        P.membros[f"braco_{lado}"] = mao_no_joelho(lado, caida=35 + 4 * resp)
    return P


def eating(u):
    P = Pose()
    # mao direita leva comida a boca: sobe 0-0.25, boca 0.25-0.5 (mordida), desce 0.5-0.72, pega 0.72-1
    leva = trilha([(0.0, 0.0, "parar"), (0.25, 1.0, "parar"), (0.5, 1.0, "parar"), (0.72, 0.0, "parar")], u)
    mastiga = sen(u, 6)
    P.corpo = corpo_S(pitch=-3.0 * leva + 0.6 * mastiga, dz=0.0)
    P.peito = ypr(-4.0 * leva, -2.0 * leva, 0)
    P.cabeca = ypr(-6 * leva, 8 - 6 * leva + 2.5 * mastiga, 4 * leva)
    P.parte_pescoco = 0.4
    P.mandibula = 4.0 + 4.0 * mastiga
    P.cauda = cauda_curva([0, 0, 0, 0, 0], [6, 10, 12, 14, 14 + 5 * sen(u)])
    apoiar(P, contatos_S(), polos_S())
    P.membros["braco_L"] = mao_no_joelho("L")
    # boca: ponta do queixo da pose atual
    A = rig.tronco(P)
    boca = A["Cabeca"] @ (H0["Mandibula"].lerp(T0["Mandibula"], 0.95) if "Mandibula" in H0 else T0["Cabeca"])
    # mao direita: embaixo apoiada no joelho; em cima com os dedos na boca (pulso abaixo da boca)
    baixo = mao_no_joelho("R")
    rot_cima = qeixo((0, 0, 1), -25) @ qeixo((1, 0, 0), -95)
    a_, b_, c_, _, _ = LIMBS["braco_R"]
    W_cima = boca + Vector((-0.12, 0.2, -0.1)) + rot_cima @ (H0[c_] - T0[c_])
    k = suave(leva)
    W = baixo.pulso.lerp(W_cima, k) + Vector((0, -0.25, 0.15)) * math.sin(math.pi * k)
    rot = baixo.rot.slerp(rot_cima, k)
    P.membros["braco_R"] = Alvo(W, rot, Vector((-0.6, 0.5, -1.0)))
    return P


def hammer(u):
    P = Pose()
    # bipede: quadril sobe, tronco em pe; pedra sobe acima da cabeca (0-0.45), segura (0.45-0.55),
    # desce com forca (0.55-0.64), bate e assenta (0.64-0.82), comeca a subir de novo
    up = trilha([(0.0, 0.0, "parar"), (0.45, 1.0), (0.54, 1.03, acelera), (0.63, -0.04, "parar"), (0.69, 0.03), (0.8, 0.0, "parar")], u)
    upc = clamp(up, -0.05, 1.05)
    pitch_corpo = 8.0 - 44.0 * upc
    P.corpo = corpo_em(H0["Quadril"], H0["Quadril"] + Vector((0, -0.05 + 0.1 * upc, 0.35 + 0.72 * upc)), 0, pitch_corpo, 0)
    P.coluna = ypr(0, 8 - 12 * upc, 0)
    P.peito = ypr(0, 8 - 10 * upc, 0)
    P.cabeca = ypr(0, 32 - 46 * upc, 0)
    P.parte_pescoco = 0.5
    # cauda: desce para tras e deita no chao (apoio de tripe); a ponta chicoteia na batida
    P.cauda = cauda_curva([pitch_cauda(-48, pitch_corpo), -8, 0, 4, 6 + 10 * upc])
    quad = H0["Quadril"]
    pes = {}
    for lado, s in (("L", 1), ("R", -1)):
        a, b, c, _, _ = LIMBS[f"perna_{lado}"]
        torn = Vector((H0[c].x + s * 0.05, quad.y - 0.35, H0[c].z))
        pes[f"perna_{lado}"] = torn + (T0[c] - H0[c])
    apoiar(P, pes, {"perna_L": polo_perna("L", 0.45, -1, 0), "perna_R": polo_perna("R", 0.45, -1, 0)})
    # pedra: embaixo = batendo na frente dos dedos (onde o motor desenha a castanha); em cima = acima da cabeca
    A = rig.tronco(P)
    cab = A["Cabeca"] @ H0["Cabeca"]
    dedos = (pes["perna_L"] + pes["perna_R"]) / 2
    baixo = Vector((0.0, dedos.y - 0.3 - TAM_PEDRA.y / 2, TAM_PEDRA.z / 2 + 0.12))
    cima = Vector((0.0, cab.y - 0.55, cab.z + 1.2 + TAM_PEDRA.z / 2))
    centro = baixo.lerp(cima, upc) + Vector((0, -0.95 * math.sin(math.pi * clamp(upc)), 0.15 * math.sin(math.pi * clamp(upc))))
    q_pedra = qeixo((1, 0, 0), -25 * upc)
    P.pedra = (centro, q_pedra, 1.0)
    # maos nos lados de baixo da pedra: palma virada para a pedra, dedos para cima abracando o lado
    for lado, s in (("L", 1), ("R", -1)):
        m = f"braco_{lado}"
        a, b, c, _, _ = LIMBS[m]
        d0 = T0[c] - H0[c]
        rot = rot_quadros(d0, Vector((0, 0, -1)), q_pedra @ Vector((0, -1.0, 0.25)), q_pedra @ Vector((-s, 0, 0)))
        pulso = centro + q_pedra @ Vector((s * (TAM_PEDRA.x / 2 + 0.09), TAM_PEDRA.y * 0.42, -TAM_PEDRA.z * 0.12))
        P.membros[m] = Alvo(pulso, rot, polo_braco(lado, 1.0, 0.5, -0.7))
    return P


ACOES = {
    "Idle": (90, idle),
    "Walk": (36, walk),
    "Gallop": (18, gallop),
    "Eating": (60, eating),
    "Jump": (30, jump),
    "Attack": (30, attack),
    "Hammer": (42, hammer),
    "Sit": (90, sit),
    "Look": (75, look),
}
if SO_ACOES:
    ACOES = {k: v for k, v in ACOES.items() if k in SO_ACOES.split(",")}

# ------------------------------------------------------------------ 8) chaves
ad = arm.animation_data_create()
arm.rotation_mode = "XYZ"
for pb in arm.pose.bones:
    pb.rotation_mode = "QUATERNION"
resumo = {}
for nome, (N, func) in ACOES.items():
    act = bpy.data.actions.new(nome)
    act.use_fake_user = True
    ad.action = act
    rig.estirados = 0
    rig.est_m = {}
    prev = {}
    for f in range(N + 1):
        u = (f % N) / N
        P = func(u)
        A = rig.resolver(P)
        B = rig.bases(A)
        for nb, (loc, rot, esc) in B.items():
            pb = arm.pose.bones[nb]
            if nb in prev and prev[nb].dot(rot) < 0:
                rot = -rot
            prev[nb] = rot
            pb.location = loc
            pb.rotation_quaternion = rot
            pb.scale = esc
            pb.keyframe_insert("location", frame=f, group=nb)
            pb.keyframe_insert("rotation_quaternion", frame=f, group=nb)
            pb.keyframe_insert("scale", frame=f, group=nb)
    slot = ad.action_slot
    # conferencia: chao por quadro (malha deformada)
    zs = []
    trilhas_pata = {}
    pior = (1e9, -1, -1)
    for f in range(0, N + 1):
        cena.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        ev = corpo.evaluated_get(dg)
        mm = ev.to_mesh()
        iv = min(range(len(mm.vertices)), key=lambda k: mm.vertices[k].co.z)
        for mb in ("Mao.L", "Mao.R", "Pe.L", "Pe.R"):
            ponta = arm.pose.bones[mb].tail + Vector((0, -vel(nome) * f, 0))
            trilhas_pata.setdefault(mb, []).append(ponta.copy())
        zs.append(mm.vertices[iv].co.z)
        if zs[-1] < pior[0]:
            pior = (zs[-1], f, iv)
        ev.to_mesh_clear()
    _g = {g.index: g.name for g in corpo.vertex_groups}
    _dom = max(corpo.data.vertices[pior[2]].groups, key=lambda g: g.weight)
    log(f"-> mais baixo: z {pior[0]:.3f} no quadro {pior[1]} (osso {_g[_dom.group]})")
    deslize = 0.0
    for mb, pts_ in trilhas_pata.items():
        z_apoio = T0[mb].z + 0.04
        ini_ = None
        for k_, q_ in enumerate(pts_):
            if q_.z <= z_apoio:
                if ini_ is None:
                    ini_ = q_
                deslize = max(deslize, (q_.xy - ini_.xy).length)
            else:
                ini_ = None
    log(f"-> deslize maximo de pata apoiada (mundo, com o passo do motor): {deslize:.3f}")
    resumo[nome] = {"deslize": round(deslize, 3), "quadros": N, "dur_s": round(N / FPS, 3), "estirados": rig.estirados,
                    "zmin": round(min(zs), 3), "zmin_max": round(max(zs), 3)}
    log(f"acao {nome}: {N} quadros ({N / FPS:.2f} s), IK no limite {rig.estirados}x {rig.est_m}, chao min {min(zs):.3f} / max {max(zs):.3f}")
    trk = ad.nla_tracks.new()
    trk.name = nome
    st = trk.strips.new(nome, 0, act)
    if hasattr(st, "action_slot") and st.action_slot is None:
        st.action_slot = slot if slot is not None else act.slots[0]
    trk.mute = True
    ad.action = None
for pb in arm.pose.bones:
    pb.location = (0, 0, 0)
    pb.rotation_quaternion = (1, 0, 0, 0)
    pb.scale = (1, 1, 1)
cena.frame_set(0)

if ARQ_BLEND:
    bpy.ops.wm.save_as_mainfile(filepath=ARQ_BLEND)
    log("cena salva em", ARQ_BLEND)

# ------------------------------------------------------------------ 9) exporta
kw = dict(filepath=SAIDA, export_format="GLB", use_selection=False, export_yup=True, export_apply=False,
          export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True,
          export_optimize_animation_size=False, export_optimize_animation_keep_anim_armature=True,
          export_frame_range=False, export_anim_slide_to_zero=True, export_def_bones=False,
          export_influence_nb=4, export_all_influences=False, export_skins=True, export_morph=False,
          export_reset_pose_bones=True, export_bake_animation=False, export_rest_position_armature=True,
          export_cameras=False, export_lights=False, export_extras=False, export_image_format="AUTO",
          export_leaf_bone=False, export_hierarchy_flatten_bones=False)
validos = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
ignorados = [k for k in kw if k not in validos]
if ignorados:
    log("opcoes do exportador que esta versao nao tem:", ignorados)
os.makedirs(os.path.dirname(os.path.abspath(SAIDA)), exist_ok=True)
bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in validos})


# ------------------------------------------------------------------ 10) confere o glb
def ler_glb(arq):
    dados = open(arq, "rb").read()
    mag, ver, tot = struct.unpack_from("<III", dados, 0)
    assert mag == 0x46546C67, "nao e glb"
    clen, _ = struct.unpack_from("<II", dados, 12)
    js = json.loads(dados[20:20 + clen].decode("utf-8"))
    off = 20 + clen
    blen, _ = struct.unpack_from("<II", dados, off)
    return js, dados[off + 8:off + 8 + blen]


def ler_acessor(js, binario, i):
    ac = js["accessors"][i]
    bv = js["bufferViews"][ac["bufferView"]]
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[ac["type"]]
    fmt = {5126: "f", 5123: "H", 5121: "B", 5125: "I"}[ac["componentType"]]
    tam = struct.calcsize(fmt)
    passo = bv.get("byteStride", n * tam)
    base = bv.get("byteOffset", 0) + ac.get("byteOffset", 0)
    return [struct.unpack_from("<" + fmt * n, binario, base + k * passo) for k in range(ac["count"])]


js, binario = ler_glb(SAIDA)
nos = js["nodes"]
idx_pedra = [i for i, n in enumerate(nos) if n.get("name") == "Pedra"]
relatorio = {"glb": SAIDA, "bytes": os.path.getsize(SAIDA), "animacoes": [], "skins": [], "avisos": AVISOS}
for a in js.get("animations", []):
    dur = max(js["accessors"][s["input"]]["max"][0] for s in a["samplers"])
    ini = min(js["accessors"][s["input"]]["min"][0] for s in a["samplers"])
    canais_pedra = [c for c in a["channels"] if c["target"].get("node") in idx_pedra and c["target"]["path"] == "scale"]
    escalas = []
    for c in canais_pedra:
        vals = ler_acessor(js, binario, a["samplers"][c["sampler"]]["output"])
        escalas = [round(min(v[0] for v in vals), 4), round(max(v[0] for v in vals), 4)]
    relatorio["animacoes"].append({"nome": a["name"], "inicio_s": round(ini, 4), "duracao_s": round(dur, 4),
                                   "canais": len(a["channels"]), "pedra_escala": escalas, "tem_canal_pedra": bool(canais_pedra)})
for s in js.get("skins", []):
    relatorio["skins"].append({"juntas": len(s["joints"])})
prims = [p for m in js.get("meshes", []) for p in m["primitives"]]
relatorio["influencias_max"] = 4 * max(sum(1 for k in p["attributes"] if k.startswith("JOINTS_")) for p in prims)
relatorio["resumo_blender"] = resumo
print("RELATORIO_GLB " + json.dumps(relatorio, ensure_ascii=False))
for a in relatorio["animacoes"]:
    log(f"  {a['nome']:8s} {a['duracao_s']:6.3f} s  canais {a['canais']:4d}  pedra escala {a['pedra_escala']}")
log("skins", relatorio["skins"], "| influencias por vertice ate", relatorio["influencias_max"], "|", relatorio["bytes"] // 1024, "KB")
if AVISOS:
    log("AVISOS:", AVISOS)
log("FIM")
