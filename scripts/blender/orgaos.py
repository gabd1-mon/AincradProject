# Órgãos do raio X no Blender: as mesmas formas da peça (Orgao em graficos/moldes/livre/Animal3D.tsx), encaixadas
# no tronco medido do próprio animal. Contas no espaço do grupo do three.js (x frente, y alto, z lado); quem chama
# converte para o Blender (empty que segue o animal: x frente, y = -lado, z alto).
import math
import bpy
from mathutils import Euler, Matrix, Vector


def perfil(u, k):
    for i in range(1, len(k)):
        if u <= k[i][0]:
            a, ra = k[i - 1]
            b, rb = k[i]
            t = (u - a) / (b - a)
            return ra + (rb - ra) * (t * t * (3 - 2 * t))
    return k[-1][1]


def _catmull(pts, u):
    n = len(pts) - 1
    x = u * n
    i = min(int(x), n - 1)
    t = x - i
    p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n)]
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)


def tubo(pts, raio, seg=80, lados=18):
    """Tubo de raio variável ao longo de uma curva: forma de órgão (estômago, intestino, aorta, coluna)."""
    P = [Vector(p) for p in pts]
    c = [_catmull(P, i / seg) for i in range(seg + 1)]
    vs, fs = [], []
    n_ant = None
    for i in range(seg + 1):
        t = (c[min(i + 1, seg)] - c[max(i - 1, 0)]).normalized()
        if n_ant is None:
            ref = Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0))
            n_ant = t.cross(ref).normalized()
        n = (n_ant - t * n_ant.dot(t)).normalized()  # transporte paralelo: o tubo não torce
        b = t.cross(n)
        n_ant = n
        r = raio(i / seg)
        for j in range(lados):
            a = j / lados * math.pi * 2
            vs.append(c[i] + (n * math.cos(a) + b * math.sin(a)) * r)
    for i in range(seg):
        for j in range(lados):
            a, b2 = i * lados + j, i * lados + (j + 1) % lados
            fs.append((a, a + lados, b2 + lados, b2))
    return vs, fs


def bolha(fn, seg=48):
    """Esfera deformada (pulmão, cérebro, coração): fn recebe o ponto da esfera unitária e devolve o novo ponto."""
    an = max(6, int(seg * 0.75))
    vs, fs = [], []
    for i in range(an + 1):
        th = i / an * math.pi
        for j in range(seg):
            ph = j / seg * math.pi * 2
            vs.append(fn(Vector((math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph)))))
    for i in range(an):
        for j in range(seg):
            a, b = i * seg + j, i * seg + (j + 1) % seg
            fs.append((a, b, b + seg, a + seg))
    return vs, fs


def _material(nome, hexa, emissao=0.3):
    # forte o bastante para aparecer através do vidro azul do corpo (o mesmo brilho da peça saía lavado aqui)
    emissao = emissao * 1.6
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    # cor do site (sRGB) → linear do Blender; sem isso tudo sai desbotado
    cor = (*[(c / 255) ** 2.2 for c in bytes.fromhex(hexa[1:])], 1)
    b.inputs["Base Color"].default_value = cor
    b.inputs["Roughness"].default_value = 0.38
    for k in ("Coat Weight", "Clearcoat"):
        if k in b.inputs:
            b.inputs[k].default_value = 1.0
    b.inputs["Emission Color"].default_value = cor
    b.inputs["Emission Strength"].default_value = emissao
    return m


def _malha(nome, vs, fs, mat, pai, matriz):
    """Cria o objeto: vértices no espaço do grupo three (x, y, z) passam pela matriz e viram (x, -z, y) do empty."""
    me = bpy.data.meshes.new(nome)
    me.from_pydata([(lambda w: (w.x, -w.z, w.y))(matriz @ v) for v in vs], [], fs)
    me.update()
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(mat)
    o.parent = pai
    return o


def criar(tipo, corpo, pai):
    """corpo: {'tronco': (min, max), 'cabeca': (min, max) ou None, 'patas': [Vector], 'chao': y} no espaço three."""
    t0, t1 = corpo["tronco"]
    ts = t1 - t0
    cz = (t0.z + t1.z) / 2

    def pedaco(x0, x1, y0, y1, z0=0.15, z1=0.85):
        return (Vector((t0.x + ts.x * x0, t0.y + ts.y * y0, t0.z + ts.z * z0)), Vector((t0.x + ts.x * x1, t0.y + ts.y * y1, t0.z + ts.z * z1)))

    def encaixe(caixa, tam, meio=(0, 0, 0), giro=(0, 0, 0)):
        a, b = caixa
        s, c = b - a, (a + b) / 2
        e = min(s.x / tam[0], s.y / tam[1], s.z / tam[2])
        return Matrix.Translation(c - Vector(meio) * e) @ Euler(giro, "XYZ").to_matrix().to_4x4() @ Matrix.Scale(e, 4)

    if tipo == "coracao":
        M = encaixe(pedaco(0.68, 0.92, 0.12, 0.55, 0.3, 0.7), (1.7, 2.85, 1.5), (0, 0.17, 0), (0.25, 0, -0.35))
        def corpo_cor(v):
            r = 1 - (-v.y) ** 1.6 * 0.75 if v.y < 0 else 1
            return Vector((v.x * r * 0.85, v.y * (1.25 if v.y < 0 else 0.9), v.z * r * 0.75))
        _malha("coracao", *bolha(corpo_cor), _material("coracao", "#A3142A", 0.35), pai, M)
        _malha("aorta", *tubo([(0.05, 0.75, 0), (0.1, 1.25, 0), (-0.25, 1.45, 0), (-0.55, 1.2, 0), (-0.6, 0.6, 0)], lambda u: perfil(u, [(0, 0.17), (0.6, 0.15), (1, 0.12)]), 50, 16), _material("aorta", "#C8343E"), pai, M)
        _malha("veia", *tubo([(0.35, 0.6, 0.15), (0.55, 1.05, 0.2), (0.5, 1.35, 0.1)], lambda u: 0.1, 30, 14), _material("veia", "#4A5FB8"), pai, M)
    elif tipo == "pulmao":
        M = encaixe(pedaco(0.55, 0.95, 0.3, 0.92, 0.1, 0.9), (2.5, 2.6, 2.5), (0, 0.3, 0))
        def lobo(v):
            r = (1 - (v.y + 1) * 0.32) * (1 - max(0, -v.y - 0.6) * 0.8)
            fis = math.exp(-(((v.y + v.x * 0.6) / 0.08) ** 2)) * 0.12
            return Vector((v.x * 1.15 * r * (1 - fis) - v.y * 0.2, v.y * 1.3 + v.x * 0.25, (v.z * 0.15 if v.z < 0 else v.z * 0.6) * r * (1 - fis)))
        rosa = _material("pulmao", "#E58C99")
        for l in (-1, 1):
            _malha("pulmao", *bolha(lobo, 64), rosa, pai, M @ Matrix.Translation((0, 0, l * 0.18)) @ Matrix.Diagonal((1, 1, l, 1)))
        cart = _material("traqueia", "#F2D4D0", 0.25)
        _malha("traqueia", *tubo([(0.9, 1.6, 0), (0.4, 1.3, 0), (0.1, 0.9, 0)], lambda u: 0.09 + abs(math.sin(u * math.pi * 9)) * 0.015, 60, 14), cart, pai, M)
        for l in (-1, 1):
            _malha("bronquio", *tubo([(0.1, 0.9, 0), (-0.05, 0.7, 0.35), (-0.2, 0.3, 0.55)], lambda u: 0.07 * (1 - u * 0.5), 30, 12), cart, pai, M @ Matrix.Diagonal((1, 1, l, 1)))
    elif tipo == "cerebro" and corpo.get("cabeca"):
        a, b = corpo["cabeca"]
        s, c = b - a, (a + b) / 2
        centro = c + Vector((-s.x * 0.12, s.y * 0.08, 0))
        M = encaixe((centro - s * 0.21, centro + s * 0.21), (2.75, 1.9, 1.9), (-0.07, 0, 0))
        def cortex(v):
            sulco = math.exp(-((v.z / 0.12) ** 2)) * 0.12 * max(0, v.y)
            gir = 0.045 * math.sin(v.x * 17 + math.sin(v.y * 9) * 2) * math.sin(v.y * 15 + v.z * 11) + 0.025 * math.sin(v.z * 23 + v.x * 7)
            r = 1 + gir - sulco
            return Vector((v.x * 1.3 * r, v.y * 0.85 * r, v.z * 0.95 * r))
        _malha("cerebro", *bolha(cortex, 96), _material("cerebro", "#E7A3B1"), pai, M)
        _malha("cerebelo", *bolha(lambda v: Vector((v.x * 0.45, v.y * 0.32, v.z * 0.75)) * (1 + 0.05 * math.sin(v.y * 40))), _material("cerebelo", "#D98597"), pai, M @ Matrix.Translation((-1.0, -0.55, 0)))
    elif tipo == "intestino":
        M = encaixe(pedaco(0.08, 0.55, 0.08, 0.6), (2.2, 0.95, 1.35))
        pts = []
        for i in range(40):
            a, r = i * 0.9, 0.25 + (i % 8) * 0.07
            pts.append((math.cos(a) * r * 1.4, math.sin(i * 0.37) * 0.35 - i * 0.004, math.sin(a) * r * 0.8))
        _malha("intestino", *tubo(pts, lambda u: 0.075 + math.sin(u * 140) * 0.008, 600, 12), _material("intestino", "#E0957A"), pai, M)
    elif tipo == "ossos":
        osso = _material("osso", "#EEE7D6", 0.4)
        r = ts.y * 0.035
        topo, baixo = t1.y - ts.y * 0.14, t0.y + ts.y * 0.08
        cab = (sum(corpo["cabeca"], Vector()) / 2) if corpo.get("cabeca") else Vector((t1.x + ts.x * 0.3, t1.y, cz))
        I = Matrix.Identity(4)
        _malha("coluna", *tubo([(t0.x - ts.x * 0.08, topo - ts.y * 0.1, cz), (t0.x + ts.x * 0.2, topo, cz), (t1.x - ts.x * 0.1, topo, cz), (t1.x + ts.x * 0.08, topo + ts.y * 0.1, cz), (cab.x - ts.x * 0.08, cab.y, cab.z)], lambda u: r * (0.8 + abs(math.sin(u * math.pi * 34)) * 0.5), 300, 10), osso, pai, I)
        for i in range(12):
            x, alto = t0.x + ts.x * (0.3 + i * 0.055), 1 - abs(i - 7) / 12
            for l in (-1, 1):
                _malha("costela", *tubo([(x, topo, cz), (x, topo - ts.y * 0.2, cz + l * ts.z * 0.4), (x + ts.x * 0.02, baixo + ts.y * (0.4 - alto * 0.3), cz + l * ts.z * 0.36), (x + ts.x * 0.05, baixo + ts.y * (0.25 - alto * 0.2), cz + l * ts.z * 0.08)], lambda u: r * 0.55 * (1 - u * 0.4), 24, 8), osso, pai, I)
        for p in corpo["patas"]:
            y0, y1 = t0.y + ts.y * 0.3, corpo["chao"] + r
            _malha("perna", *tubo([(p.x, y0, p.z), (p.x + ts.x * 0.02, (y0 * 2 + y1) / 3, p.z), (p.x - ts.x * 0.02, (y0 + y1 * 2) / 3, p.z), (p.x, y1, p.z)], lambda u: r * (0.7 + math.exp(-(((u - 0.5) / 0.07) ** 2)) * 0.6 + math.exp(-((u / 0.08) ** 2)) * 0.8), 50, 10), osso, pai, I)
    else:
        # estômago de ruminante: esôfago → rúmen → retículo → omaso → abomaso
        M = encaixe(pedaco(0.22, 0.72, 0.08, 0.78), (2.65, 1.9, 1.2), (0, -0.15, 0.1))
        pts = [(1.05, 0.75, 0), (0.75, 0.35, 0), (0.2, 0.25, 0), (-0.55, 0.2, 0), (-0.85, -0.25, 0), (-0.45, -0.6, 0), (0.25, -0.6, 0), (0.75, -0.4, 0.12), (1.05, -0.1, 0.2), (1.25, 0.15, 0.2)]
        k = [(0, 0.06), (0.1, 0.07), (0.2, 0.36), (0.45, 0.5), (0.62, 0.42), (0.7, 0.26), (0.78, 0.3), (0.86, 0.2), (0.95, 0.12), (1, 0.06)]
        _malha("estomago", *tubo(pts, lambda u: perfil(u, k) * (1 + math.sin(u * 60) * 0.025), 140, 28), _material("estomago", "#D9826A"), pai, M)


def medir_corpo(pontos):
    """pontos: Vector(x frente, y alto, z lado) do animal parado. Mesma regra de corpoDe (partes3d.ts)."""
    mn = Vector((min(p.x for p in pontos), min(p.y for p in pontos), min(p.z for p in pontos)))
    mx = Vector((max(p.x for p in pontos), max(p.y for p in pontos), max(p.z for p in pontos)))
    t = mx - mn
    nx = lambda q: (q.x - mn.x) / t.x
    ny = lambda q: (q.y - mn.y) / t.y
    def caixa(ps):
        return (Vector((min(p.x for p in ps), min(p.y for p in ps), min(p.z for p in ps))), Vector((max(p.x for p in ps), max(p.y for p in ps), max(p.z for p in ps)))) if ps else None
    tronco = caixa([q for q in pontos if 0.2 < nx(q) < 0.72 and ny(q) > 0.4])
    cabeca = caixa([q for q in pontos if nx(q) > 0.82 and ny(q) > 0.45])
    baixos = [q for q in pontos if ny(q) < 0.12]
    meio_x, meio_z = (tronco[0].x + tronco[1].x) / 2, (mn.z + mx.z) / 2
    patas = []
    for a in (1, -1):
        for b in (1, -1):
            g = [q for q in baixos if (q.x > meio_x) == (a > 0) and (q.z > meio_z) == (b > 0)]
            if g:
                patas.append(sum(g, Vector()) / len(g))
    return {"tronco": tronco, "cabeca": cabeca, "patas": patas, "chao": mn.y}
