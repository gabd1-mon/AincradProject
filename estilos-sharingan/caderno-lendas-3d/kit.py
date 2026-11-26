# Caderno de Lendas 3D (molde Nozzy): bonecos de desenho com rosto expressivo num mundo 3D realista.
# Tudo procedural (bpy). Tempo sempre em segundos absolutos do video.
import bpy, math, random
from mathutils import Vector

FPS = 24
PRETO = (0.02, 0.02, 0.025)
TEX = ''  # pasta de texturas (definida pela cena)

def F(t): return int(round(t * FPS)) + 1
def lin(c): return tuple(x ** 2.2 for x in c[:3]) + (1,)

# ================= cena =================
def clima(tipo):
    """Troca ceu + luz: 'dia' | 'tarde' (por do sol) | 'noite' (lua azulada)."""
    if tipo == 'dia': ceu(); return sol()
    if tipo == 'tarde': ceu(1.0, .6, 'tarde'); return sol(12, -60, 3.0, (1, .62, .38))
    ceu(1.0, .65, 'noite'); return sol(35, 40, 1.4, (.6, .7, 1))

def limpar(tex=''):
    global TEX; TEX = tex; _mats.clear(); _INTER.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'BLENDER_EEVEE'
    s.render.resolution_x, s.render.resolution_y = 1080, 1920
    s.render.fps = FPS
    s.view_settings.view_transform = 'Standard'
    s.render.use_motion_blur = True
    try: s.render.motion_blur_shutter = .35
    except Exception: pass
    ceu()
    return s

CEUS = {'dia': ((0.78, 0.86, 0.95), (0.22, 0.48, 0.88), (1, 1, 1)),
        'tarde': ((1.0, 0.62, 0.35), (0.35, 0.3, 0.55), (1, .8, .7)),
        'noite': ((0.12, 0.14, 0.28), (0.02, 0.03, 0.09), (.25, .27, .35))}

def ceu(forca=1.0, nuvens=.55, tipo='dia'):
    """Ceu com nuvens (gradiente + ruido), sem imagem externa. tipo: dia|tarde|noite"""
    hz_c, top_c, nuv_c = CEUS[tipo]
    w = bpy.data.worlds.new('ceu'); bpy.context.scene.world = w; w.use_nodes = True
    nt = w.node_tree; n = nt.nodes; L = nt.links; n.clear()
    out = n.new('ShaderNodeOutputWorld'); bg = n.new('ShaderNodeBackground'); bg.inputs[1].default_value = forca
    tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sep.inputs[0])
    gr = n.new('ShaderNodeValToRGB'); c = gr.color_ramp
    c.elements[0].position = 0; c.elements[0].color = lin(hz_c)
    c.elements[1].position = .45; c.elements[1].color = lin(top_c)
    L.new(sep.outputs['Z'], gr.inputs[0])
    mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.2, 1.2, 4)
    L.new(tc.outputs['Generated'], mp.inputs[0])
    nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3; nz.inputs['Detail'].default_value = 8
    nz.inputs['Roughness'].default_value = .62; L.new(mp.outputs[0], nz.inputs[0])
    nr = n.new('ShaderNodeValToRGB'); nr.color_ramp.elements[0].position = nuvens; nr.color_ramp.elements[1].position = nuvens + .2
    L.new(nz.outputs['Fac'], nr.inputs[0])
    hz = n.new('ShaderNodeMapRange'); hz.inputs[1].default_value = .02; hz.inputs[2].default_value = .2
    L.new(sep.outputs['Z'], hz.inputs[0])
    m1 = n.new('ShaderNodeMath'); m1.operation = 'MULTIPLY'
    L.new(nr.outputs[0], m1.inputs[0]); L.new(hz.outputs[0], m1.inputs[1])
    mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['B'].default_value = lin(nuv_c)
    L.new(m1.outputs[0], mx.inputs['Factor']); L.new(gr.outputs[0], mx.inputs['A'])
    L.new(mx.outputs['Result'], bg.inputs[0]); L.new(bg.outputs[0], out.inputs[0])

def sol(elev=48, azim=-35, forca=3.2, cor=(1, .95, .85)):
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(90 - elev), 0, math.radians(azim)))
    l = bpy.context.object; l.data.energy = forca; l.data.angle = math.radians(3); l.data.color = cor
    return l

# ================= materiais =================
_mats = {}
def _novo(nome):
    m = bpy.data.materials.new(nome); m.use_nodes = True; m.node_tree.nodes.clear(); return m

def flat(cor, nome=None, sombra=.8):
    """Material de desenho (bonecos): cor chapada com sombra suave curta."""
    k = nome or ('flat' + str(cor) + str(sombra))
    if k in _mats: return _mats[k]
    m = _novo(k); n = m.node_tree.nodes; L = m.node_tree.links
    out = n.new('ShaderNodeOutputMaterial'); dif = n.new('ShaderNodeBsdfDiffuse')
    s2r = n.new('ShaderNodeShaderToRGB'); bw = n.new('ShaderNodeRGBToBW'); rp = n.new('ShaderNodeValToRGB')
    c = lin(cor); rp.color_ramp.interpolation = 'EASE'
    rp.color_ramp.elements[0].position = .0; rp.color_ramp.elements[0].color = tuple(x * sombra for x in c[:3]) + (1,)
    rp.color_ramp.elements[1].position = .35; rp.color_ramp.elements[1].color = c
    em = n.new('ShaderNodeEmission')
    L.new(dif.outputs[0], s2r.inputs[0]); L.new(s2r.outputs[0], bw.inputs[0]); L.new(bw.outputs[0], rp.inputs[0])
    L.new(rp.outputs[0], em.inputs[0]); L.new(em.outputs[0], out.inputs[0])
    _mats[k] = m; return m

def preto():
    if 'preto' in _mats: return _mats['preto']
    m = _novo('preto'); n = m.node_tree.nodes
    e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = lin(PRETO)
    o = n.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(e.outputs[0], o.inputs[0])
    m.use_backface_culling = True; _mats['preto'] = m; return m

def pbr(cor, rough=.7, tipo='liso', esc=8, var=.25, bump=.3, metal=0, nome=None, cor2=None):
    """Material realista procedural. tipo: liso|ruido|pedra|madeira|telha|tijolo|grama|terra|pele"""
    k = nome or f'pbr{cor}{tipo}{esc}{rough}{metal}'
    if k in _mats: return _mats[k]
    m = _novo(k); n = m.node_tree.nodes; L = m.node_tree.links
    out = n.new('ShaderNodeOutputMaterial'); b = n.new('ShaderNodeBsdfPrincipled')
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    tc = n.new('ShaderNodeTexCoord'); c1 = lin(cor); c2 = lin(cor2) if cor2 else tuple(x * (1 - var) for x in c1[:3]) + (1,)
    if tipo == 'pedra' or tipo == 'tijolo':
        tx = n.new('ShaderNodeTexVoronoi') if tipo == 'pedra' else n.new('ShaderNodeTexBrick')
        if tipo == 'pedra':
            tx.inputs['Scale'].default_value = esc; tx.feature = 'DISTANCE_TO_EDGE'
            L.new(tc.outputs['Object'], tx.inputs['Vector'])
            fac = tx.outputs['Distance']
        else:
            tx.inputs['Scale'].default_value = esc; tx.inputs['Color1'].default_value = c1; tx.inputs['Color2'].default_value = c2
            tx.inputs['Mortar'].default_value = lin((0.75, 0.72, 0.66))
            mpb = n.new('ShaderNodeMapping'); mpb.inputs['Rotation'].default_value = (math.radians(90), 0, 0)
            L.new(tc.outputs['Object'], mpb.inputs[0]); L.new(mpb.outputs[0], tx.inputs['Vector'])
            fac = tx.outputs['Fac']
        rp = n.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].color = lin((0.3, 0.29, 0.27)) if tipo == 'pedra' else (1, 1, 1, 1)
        rp.color_ramp.elements[1].position = .08; rp.color_ramp.elements[1].color = c1
        L.new(fac, rp.inputs[0])
        if tipo == 'tijolo': L.new(tx.outputs['Color'], b.inputs['Base Color'])
        else: L.new(rp.outputs[0], b.inputs['Base Color'])
        bm = n.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = bump
        L.new(fac, bm.inputs['Height']); L.new(bm.outputs[0], b.inputs['Normal'])
    else:
        nz = n.new('ShaderNodeTexWave') if tipo in ('madeira', 'telha') else n.new('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = esc
        if tipo == 'madeira': nz.inputs['Distortion'].default_value = 6; nz.inputs['Detail'].default_value = 3
        elif tipo == 'telha': nz.wave_profile = 'SAW'
        else: nz.inputs['Detail'].default_value = 10
        L.new(tc.outputs['Object'], nz.inputs['Vector'])
        rp = n.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].color = c2; rp.color_ramp.elements[1].color = c1
        rp.color_ramp.elements[0].position = .3; rp.color_ramp.elements[1].position = .7
        L.new(nz.outputs['Fac'], rp.inputs[0]); L.new(rp.outputs[0], b.inputs['Base Color'])
        bm = n.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = bump
        if tipo == 'pele':
            nz2 = n.new('ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = esc * 6; nz2.inputs['Detail'].default_value = 4
            L.new(tc.outputs['Object'], nz2.inputs['Vector']); L.new(nz2.outputs['Fac'], bm.inputs['Height'])
            try:
                b.inputs['Subsurface Weight'].default_value = .25; b.inputs['Subsurface Radius'].default_value = (.4, .15, .08)
                b.inputs['Coat Weight'].default_value = .2; b.inputs['Coat Roughness'].default_value = .3
            except Exception: pass
        else:
            L.new(nz.outputs['Fac'], bm.inputs['Height'])
        L.new(bm.outputs[0], b.inputs['Normal'])
    L.new(b.outputs[0], out.inputs[0]); _mats[k] = m; return m

def imagem(arq, rough=.6, emis=0):
    k = 'img' + arq
    if k in _mats: return _mats[k]
    m = _novo(k); n = m.node_tree.nodes; L = m.node_tree.links
    out = n.new('ShaderNodeOutputMaterial'); b = n.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = rough
    t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX + '/' + arq)
    L.new(t.outputs[0], b.inputs['Base Color'])
    if emis:
        L.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emis
    L.new(b.outputs[0], out.inputs[0]); _mats[k] = m; return m

def emissor(cor, forca=5):
    k = f'emi{cor}{forca}'
    if k in _mats: return _mats[k]
    m = _novo(k); n = m.node_tree.nodes; e = n.new('ShaderNodeEmission')
    e.inputs[0].default_value = lin(cor); e.inputs[1].default_value = forca
    o = n.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(e.outputs[0], o.inputs[0]); _mats[k] = m; return m

# ================= geometria basica =================
def _sel(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o

def _fin(o, mat, pai=None, liso=True, linha=0, apl=True):
    if apl: _sel(o); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat)
    if liso and hasattr(o.data, 'polygons'):
        for p in o.data.polygons: p.use_smooth = True
    if linha: contorno(o, linha)
    if pai: o.parent = pai
    return o

def contorno(o, esp=.012):
    o.data.materials.append(preto())
    md = o.modifiers.new('contorno', 'SOLIDIFY'); md.thickness = -esp; md.use_flip_normals = True
    md.use_rim = False; md.material_offset = len(o.data.materials) - 1
    return o

def esfera(loc, esc, mat, pai=None, linha=0, seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=loc)
    o = bpy.context.object; o.scale = esc if isinstance(esc, (tuple, list)) else (esc,) * 3
    return _fin(o, mat, pai, True, linha)

def cubo(loc, esc, mat, pai=None, rot=(0, 0, 0), linha=0, bevel=0):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.object; o.scale = esc; _fin(o, mat, pai, False, linha)
    if bevel:
        md = o.modifiers.new('bv', 'BEVEL'); md.width = bevel; md.segments = 2
        o.modifiers.move(len(o.modifiers) - 1, 0)
    return o

def cil(loc, r, h, mat, pai=None, rot=(0, 0, 0), v=24, linha=0, liso=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=v, radius=r, depth=h, location=loc, rotation=rot)
    return _fin(bpy.context.object, mat, pai, liso, linha)

def plano(loc, esc, mat, pai=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(location=loc, rotation=rot)
    o = bpy.context.object; o.scale = (*esc, 1); return _fin(o, mat, pai, False)

def vazio(nome, loc=(0, 0, 0), pai=None):
    o = bpy.data.objects.new(nome, None); o.location = loc
    bpy.context.collection.objects.link(o)
    if pai: o.parent = pai
    return o

def traco(pai, pts, esp=.012, mat=None, nome='traco'):
    """Linha 3D (curva com espessura) passando pelos pontos (local do pai)."""
    cu = bpy.data.curves.new(nome, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = esp
    cu.bevel_resolution = 3; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts): p.co = (*c, 1)
    o = bpy.data.objects.new(nome, cu); bpy.context.collection.objects.link(o); o.parent = pai
    cu.materials.append(mat or preto()); return o

def texto(loc, txt, mat, tam=1, pai=None, rot=(math.radians(90), 0, 0), ext=.05, fonte='C:/Windows/Fonts/arialbd.ttf'):
    bpy.ops.object.text_add(location=loc, rotation=rot); t = bpy.context.object
    t.data.body = txt; t.data.align_x = 'CENTER'; t.data.align_y = 'CENTER'; t.data.size = tam; t.data.extrude = ext
    t.data.font = bpy.data.fonts.load(fonte); t.data.materials.append(mat)
    if pai: t.parent = pai
    return t

# ================= animacao =================
def _fcurves(act):
    try: return list(act.fcurves)
    except AttributeError:
        out = []
        for ly in act.layers:
            for st in ly.strips:
                for cb in st.channelbags: out += list(cb.fcurves)
        return out

def kf(o, attr, t, val=None, interp='BEZIER'):
    if val is not None: setattr(o, attr, val)
    o.keyframe_insert(attr, frame=F(t))
    for fc in _fcurves(o.animation_data.action):
        if fc.data_path == attr:
            for k in fc.keyframe_points:
                if abs(k.co.x - F(t)) < .5: k.interpolation = interp

def pop(o, t, dur=.25):
    e = tuple(o.scale)
    kf(o, 'scale', 0, (.0001,) * 3, 'CONSTANT'); kf(o, 'scale', t, (.0001,) * 3)
    kf(o, 'scale', t + dur * .6, tuple(x * 1.15 for x in e)); kf(o, 'scale', t + dur, e)

def mostrar(o, t0, t1=None):
    """Visivel so entre t0 e t1 (escala 0 fora)."""
    e = tuple(o.scale) if min(o.scale) > .001 else (1, 1, 1)
    kf(o, 'scale', 0, (.0001,) * 3, 'CONSTANT'); kf(o, 'scale', t0, e, 'CONSTANT')
    if t1 is not None: kf(o, 'scale', t1, (.0001,) * 3, 'CONSTANT')

def tremor(o, t0, t1, forca=.01, freq=6, attr='rotation_euler'):
    """Camera na mao / tremor: ruido nas curvas de rotacao entre t0 e t1."""
    if not o.animation_data or not o.animation_data.action: kf(o, attr, t0)
    for fc in _fcurves(o.animation_data.action):
        if fc.data_path == attr:
            md = fc.modifiers.new('NOISE'); md.strength = forca * 2; md.scale = FPS / freq
            md.phase = random.random() * 50; md.use_restricted_range = True
            md.frame_start, md.frame_end = F(t0), F(t1)
            md.blend_in = md.blend_out = 2

# ================= camera =================
def camera(lente=35, f=2.8):
    bpy.ops.object.camera_add(); c = bpy.context.object; c.data.lens = lente
    c.data.dof.use_dof = True; c.data.dof.aperture_fstop = f
    c.data.clip_start = .02; bpy.context.scene.camera = c; return c

def mirar(c, loc, alvo):
    # to_euler compativel com o angulo anterior: sem isso, olhar para tras (giro ~180) faz a camera
    # dar uma volta de 360 entre dois keyframes (quadro todo borrado)
    c.location = loc; c.rotation_euler = (Vector(alvo) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler('XYZ', c.rotation_euler)

def cam(c, t, loc, alvo, foco=None, lente=None, interp='BEZIER'):
    mirar(c, loc, alvo); kf(c, 'location', t, None, interp); kf(c, 'rotation_euler', t, None, interp)
    c.data.dof.focus_distance = foco or (Vector(alvo) - Vector(loc)).length
    c.data.keyframe_insert('dof.focus_distance', frame=F(t))
    if lente: c.data.lens = lente; c.data.keyframe_insert('lens', frame=F(t))

def planos(c, lista):
    """lista de planos [(t0, t1, loc0, alvo0, loc1, alvo1, lente)] com corte seco entre eles."""
    for (t0, t1, l0, a0, l1, a1, *lt) in lista:
        lt = lt[0] if lt else None
        cam(c, t0, l0, a0, lente=lt, interp='BEZIER'); cam(c, t1 - 1 / FPS, l1, a1, lente=lt, interp='CONSTANT')

# ================= bonecos (estilo Nozzy) =================
R_CAB = .34; Z_CAB = 1.28

def _sup(x, z, d=.004, R=R_CAB):
    return (x, -math.sqrt(max(R * R - x * x - z * z, 1e-4)) - d, z)

def _ponto(pai, x, z, w, h, mat=None):
    p = _sup(x, z, .0); o = esfera(p, (w, .012, h), mat or preto(), pai, 0, 16); return o

def _arco(pai, cx, cz, r, a0, a1, esp=.011, n=10, ry=1):
    pts = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n); x, z = cx + r * math.cos(a), cz + r * ry * math.sin(a)
        pts.append(_sup(x, z))
    return traco(pai, pts, esp)

def _lin(pai, pts, esp=.011):
    return traco(pai, [_sup(x, z) for x, z in pts], esp)

EXPRS = ('neutro', 'feliz', 'sarcastico', 'medo', 'susto', 'raiva', 'desconfiado', 'falando')

def _rosto(pai, nome, lado=0):
    e = vazio('rosto_' + nome, (0, 0, 0), pai); X = lado
    if nome in ('neutro', 'falando'):
        for s in (-1, 1): _ponto(e, s * .1 + X, .03, .026, .038)
        if nome == 'neutro': _arco(e, X, -.02, .07, 240, 300)
        else: _ponto(e, X, -.11, .045, .03)
    elif nome == 'feliz':
        for s in (-1, 1): _arco(e, s * .1 + X, .01, .045, 20, 160, .012)
        _arco(e, X, -.05, .085, 200, 340, .013)
    elif nome == 'sarcastico':
        for s in (-1, 1):
            _lin(e, [(s * .1 - .05, .055 + s * .005), (s * .1 + .05, .05)], .012)
            _ponto(e, s * .1 + .02, .03, .022, .02)
        _lin(e, [(-.06, -.12), (.03, -.115), (.075, -.085)], .011)
    elif nome == 'medo':
        for s in (-1, 1):
            _ponto(e, s * .1 + X, .03, .032, .048)
            _lin(e, [(s * .14, .13), (s * .06, .15)], .01)
        _ponto(e, X, -.12, .035, .045)
        gota = esfera(_sup(.27, .2, -.03), (.035, .025, .05), flat((0.55, 0.8, 1.0)), e, .006, 12)
    elif nome == 'susto':
        for s in (-1, 1):
            _ponto(e, s * .11, .04, .04, .06)
            _arco(e, s * .11, .1, .06, 30, 150, .01)
        _ponto(e, 0, -.13, .06, .075)
    elif nome == 'raiva':
        for s in (-1, 1):
            _lin(e, [(s * .15, .07), (s * .07, .03), (s * .15, -.01)], .013)
            _lin(e, [(s * .17, .14), (s * .05, .09)], .015)
        _lin(e, [(-.08, -.13), (-.04, -.11), (0, -.13), (.04, -.11), (.08, -.13)], .011)
    elif nome == 'desconfiado':
        for s in (-1, 1): _ponto(e, s * .1 + .035, .03, .024, .03)
        _lin(e, [(-.15, .1), (-.05, .1)], .011); _lin(e, [(.05, .12), (.15, .09)], .011)
        _lin(e, [(-.03, -.12), (.06, -.12)], .011)
    return e

def boneco(nome, loc=(0, 0, 0), rot=0, esc=1.0, roupa=(0.75, 0.2, 0.2), chapeu=None, cabelo=None,
           cor_cab=(0.3, 0.18, 0.1), laco=None, exprs=EXPRS, expr0='neutro', saia=False):
    """Boneco Nozzy: cabeca branca de figurinha com rosto 2D, corpo feijao, membros de palito.
    chapeu: None|'capacete'|'militar'|'palha'|'bone'  cabelo: None|'curto'|'rabo'|'marias'|'longo'"""
    r = vazio(nome, loc); r.rotation_euler.z = rot; r.scale = (esc,) * 3
    r['exprs'] = {}
    # corpo
    cor = esfera((0, 0, .72), (.2, .17, .27), flat(roupa), r, .012)
    if saia:
        bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=.3, radius2=.15, depth=.32, location=(0, 0, .55))
        _fin(bpy.context.object, flat(roupa), r, True, .012)
    # cabeca
    cab = vazio('cabeca', (0, 0, Z_CAB), r)
    esfera((0, 0, 0), (R_CAB,) * 3, flat((1, 1, 1), 'pele_branca', .86), cab, .014, 48)
    roxo = esfera((0, 0, 0), (R_CAB + .002,) * 3, flat((0.55, 0.3, 0.75), 'roxo', .85), cab, 0, 48); mostrar(roxo, 999)
    r['roxo'] = roxo.name
    for nm in exprs:
        f = _rosto(cab, nm); f.scale = (1, 1, 1) if nm == expr0 else (.0001,) * 3
    # cabelo / chapeu
    cc = flat(cor_cab)
    if cabelo:
        esfera((0, .07, .1), (R_CAB * 1.07, R_CAB * .98, R_CAB * .86), cc, cab, .012)
        esfera((0, -.17, .23), (.25, .12, .09), cc, cab, .01)  # franja
        if cabelo == 'rabo': esfera((0, .32, .05), (.09, .12, .22), cc, cab, .01)
        if cabelo == 'marias':
            for s in (-1, 1): esfera((s * .34, .08, -.05), (.08, .08, .17), cc, cab, .01)
        if cabelo == 'longo': esfera((0, .12, -.12), (.33, .2, .32), cc, cab, .012)
        if laco:
            for s in (-1, 1): esfera((s * .07 + .12, .02, .33), (.06, .03, .045), flat(laco), cab, .008, 12)
    if chapeu == 'militar':
        esfera((0, 0, .1), (.37, .37, .3), flat((0.33, 0.37, 0.2)), cab, .012)
        cubo((0, -.3, .1), (.22, .1, .015), flat((0.25, 0.28, 0.15)), cab, linha=.008)
    elif chapeu == 'capacete':
        esfera((0, 0, .12), (.36, .36, .28), flat((1, .78, .1)), cab, .012)
        cil((0, 0, .12), .42, .03, flat((1, .78, .1)), cab, linha=.008)
    elif chapeu == 'palha':
        cil((0, 0, .27), .5, .03, flat((0.88, 0.75, 0.45)), cab, linha=.01)
        cil((0, 0, .37), .26, .2, flat((0.88, 0.75, 0.45)), cab, linha=.01)
        cil((0, 0, .31), .265, .05, flat((0.25, 0.15, 0.1)), cab)
    elif chapeu == 'bone':
        esfera((0, .02, .14), (.35, .35, .24), flat(roupa), cab, .012)
        cubo((0, -.33, .1), (.16, .14, .015), flat(roupa), cab, linha=.008)
    # membros com pivo (bracos e pernas)
    mb = {}
    for lado, s in (('e', -1), ('d', 1)):
        p = vazio('ombro_' + lado, (s * .19, -.02, .86), r); _palito(p, .42, .015); mb['b' + lado] = p
        p.rotation_euler.y = -s * math.radians(28)
        q = vazio('quadril_' + lado, (s * .08, 0, .48), r); _palito(q, .47, .014); mb['p' + lado] = q
    r['mb'] = {k: v.name for k, v in mb.items()}
    return r

def _palito(pai, L, raio=.012):
    o = cil((0, 0, -L / 2), raio, L, preto(), pai, v=8)
    esfera((0, 0, -L), (raio * 2.6,) * 3, preto(), pai, 0, 12)

def parte(b, k): return bpy.data.objects[b['mb'][k]]

def expressao(b, t, nome, roxo=False):
    """Troca o rosto do boneco no tempo t (corte seco, como na referencia)."""
    cab = [c for c in b.children if c.name.startswith('cabeca')][0]
    for f in cab.children:
        if f.name.startswith('rosto_'):
            v = f.name.split('.')[0][6:] == nome
            f.scale = (1, 1, 1) if v else (.0001,) * 3; kf(f, 'scale', t, None, 'CONSTANT')
    ro = bpy.data.objects[b['roxo']]
    ro.scale = (1, 1, 1) if roxo else (.0001,) * 3; kf(ro, 'scale', t, None, 'CONSTANT')

def pose(b, t, be=None, bd=None, interp='BEZIER'):
    """Angulos (graus) dos bracos: be/bd = (frente, lado). lado+ = abre pra fora/levanta."""
    for k, v, s in (('be', be, 1), ('bd', bd, -1)):
        if v is None: continue
        p = parte(b, k); p.rotation_euler = (math.radians(v[0]), s * math.radians(v[1]), 0)
        kf(p, 'rotation_euler', t, None, interp)

def andar(b, t0, t1, a, b2, passo=.32, alt=.04, corre=False):
    """Anda/corre de a ate b2: pernas e bracos balancam, corpo quica."""
    a, b2 = Vector(a), Vector(b2); n = max(2, int((t1 - t0) / (passo * (.6 if corre else 1))))
    amp = 45 if corre else 28
    for i in range(n + 1):
        t = t0 + (t1 - t0) * i / n; p = a.lerp(b2, i / n); p.z += alt if i % 2 else 0
        kf(b, 'location', t, tuple(p), 'LINEAR' if i not in (0, n) else 'BEZIER')
        s = 1 if i % 2 else -1
        for k, sg in (('pe', 1), ('pd', -1)):
            q = parte(b, k); q.rotation_euler.x = math.radians(amp * s * sg); kf(q, 'rotation_euler', t)
        for k, sg, ld in (('be', -1, 1), ('bd', 1, -1)):
            q = parte(b, k); q.rotation_euler = (math.radians(amp * s * sg * .8), ld * math.radians(20), 0); kf(q, 'rotation_euler', t)

def tremer(b, t0, t1, forca=.015):
    tremor(b, t0, t1, forca, 18, 'location')

def respirar(b, t0, t1):
    """Leve sobe-desce de idle (boneco nunca fica 100% parado)."""
    z = b.location.z; s = b.scale.copy(); i = 0; t = t0
    while t <= t1:
        b.scale = (s.x * (1 + .015 * (i % 2)), s.y, s.z * (1 - .012 * (i % 2))); kf(b, 'scale', t)
        t += .7; i += 1

# ================= ET (o unico "real") =================
def et(nome='et', loc=(0, 0, 0), rot=0, esc=1.0, agachado=True):
    PELE = pbr((0.5, 0.32, 0.18), .4, 'pele', 4, .35, .25, nome='pele_et')
    OLHO = pbr((0.6, 0.02, 0.02), .05, 'liso', 2, .2, 0, nome='olho_et')
    r = vazio(nome, loc); r.rotation_euler.z = rot; r.scale = (esc,) * 3
    zc = .5 if agachado else .9
    corpo = esfera((0, 0, zc), (.24, .2, .34), PELE, r, 0, 48)
    cab = vazio('cabeca_et', (0, 0, zc + .6), r)
    esfera((0, 0, 0), (.36, .33, .36), PELE, cab, 0, 48)
    for x, z, ry in ((-.17, .28, .3), (0, .36, 0), (.17, .28, -.3)):  # 3 calombos
        o = esfera((x, .03, z), (.09, .1, .17), PELE, cab, 0, 24); o.rotation_euler.y = ry
    for s in (-1, 1):
        o = esfera((s * .15, -.27, -.02), (.12, .07, .15), OLHO, cab, 0, 32); o.rotation_euler = (0, s * .5, s * .35)
    esfera((0, -.31, -.2), (.035, .02, .01), preto(), cab, 0, 12)
    bpy.ops.object.light_add(type='POINT', location=(0, -.6, 0)); lz = bpy.context.object
    lz.data.energy = 8; lz.data.color = (1, .2, .1); lz.data.shadow_soft_size = .3; lz.parent = cab
    mb = {}
    for lado, s in (('e', -1), ('d', 1)):
        p = vazio('ombro_et_' + lado, (s * .2, 0, zc + .15), r)
        cil((0, 0, -.32), .04, .64, PELE, p, v=12); esfera((0, 0, -.66), (.06, .05, .07), PELE, p, 0, 16)
        for k in (-1, 0, 1):
            o = cil((k * .03, -.03, -.74), .012, .14, PELE, p, (math.radians(10), k * .3, 0), 8)
        p.rotation_euler = (math.radians(-35), s * math.radians(10), 0); mb['b' + lado] = p
        if agachado:
            q = vazio('perna_et_' + lado, (s * .1, 0, zc - .25), r)
            cil((0, -.15, -.07), .055, .38, PELE, q, (math.radians(-65), 0, 0), 12)
            cil((0, -.25, -.25), .05, .36, PELE, q, (math.radians(30), 0, 0), 12)
        else:
            q = vazio('perna_et_' + lado, (s * .1, 0, zc - .25), r); cil((0, 0, -.33), .055, .66, PELE, q, v=12)
        mb['p' + lado] = q
    r['mb'] = {k: v.name for k, v in mb.items()}; r['cab'] = cab.name
    return r

# ================= mundo realista =================
def chao(tam=200, mat=None, z=0):
    bpy.ops.mesh.primitive_plane_add(size=tam, location=(0, 0, z)); o = bpy.context.object
    o.data.materials.append(mat or pbr((0.35, 0.42, 0.18), .9, 'ruido', .6, .35, .3, nome='grama_chao')); return o

def _lamina():
    if 'lamina' in bpy.data.objects: return bpy.data.objects['lamina']
    me = bpy.data.meshes.new('lamina')
    me.from_pydata([(-.01, 0, 0), (.01, 0, 0), (.006, 0, .5), (-.006, 0, .5), (0, .02, 1)], [], [(0, 1, 2, 3), (3, 2, 4)])
    o = bpy.data.objects.new('lamina', me); bpy.context.collection.objects.link(o); o.hide_render = True; o.hide_viewport = True
    m = _novo('mat_lamina'); n = m.node_tree.nodes; L = m.node_tree.links
    b = n.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = .6
    try: b.inputs['Subsurface Weight'].default_value = .1
    except Exception: pass
    tc = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sp.inputs[0])
    at = n.new('ShaderNodeObjectInfo')
    rp = n.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].color = lin((0.12, 0.2, 0.05)); rp.color_ramp.elements[1].color = lin((0.55, 0.62, 0.25))
    L.new(sp.outputs['Z'], rp.inputs[0])
    hue = n.new('ShaderNodeHueSaturation'); L.new(rp.outputs[0], hue.inputs['Color'])
    mr = n.new('ShaderNodeMapRange'); mr.inputs[3].default_value = .9; mr.inputs[4].default_value = 1.15
    L.new(at.outputs['Random'], mr.inputs[0]); L.new(mr.outputs[0], hue.inputs['Value'])
    L.new(hue.outputs[0], b.inputs['Base Color'])
    o2 = n.new('ShaderNodeOutputMaterial'); L.new(b.outputs[0], o2.inputs[0])
    m.name = 'mat_lamina'; me.materials.append(m); _mats['mat_lamina'] = m
    return o

def capim(area, dens=300, alt=(.15, .35), seco=0.0, z=.001, nome='capim'):
    """Capim realista por Geometry Nodes. area=(x0,x1,y0,y1). seco 0..1 amarela as pontas."""
    x0, x1, y0, y1 = area
    bpy.ops.mesh.primitive_plane_add(location=((x0 + x1) / 2, (y0 + y1) / 2, z)); pl = bpy.context.object
    pl.name = nome; pl.scale = ((x1 - x0) / 2, (y1 - y0) / 2, 1); _sel(pl); bpy.ops.object.transform_apply(scale=True)
    lam = _lamina()
    if seco:
        m = _mats['mat_lamina'].copy(); rp = [n for n in m.node_tree.nodes if n.type == 'VALTORGB'][0]
        rp.color_ramp.elements[1].color = lin((0.55 + .3 * seco, 0.6 - .05 * seco, 0.25 - .1 * seco))
    else: m = None
    ng = bpy.data.node_groups.new(nome, 'GeometryNodeTree')
    ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N = ng.nodes; L = ng.links
    gi = N.new('NodeGroupInput'); go = N.new('NodeGroupOutput')
    dist = N.new('GeometryNodeDistributePointsOnFaces'); dist.inputs['Density'].default_value = dens
    inst = N.new('GeometryNodeInstanceOnPoints'); obi = N.new('GeometryNodeObjectInfo'); obi.inputs[0].default_value = lam
    rr = N.new('FunctionNodeRandomValue'); rr.data_type = 'FLOAT_VECTOR'
    rr.inputs['Min'].default_value = (-.25, -.25, 0); rr.inputs['Max'].default_value = (.25, .25, 6.28)
    rs = N.new('FunctionNodeRandomValue'); rs.data_type = 'FLOAT_VECTOR'
    rs.inputs['Min'].default_value = (.8, .8, alt[0]); rs.inputs['Max'].default_value = (1.4, 1.4, alt[1])
    rs.inputs['Seed'].default_value = 3
    L.new(gi.outputs[0], dist.inputs['Mesh']); L.new(dist.outputs['Points'], inst.inputs['Points'])
    L.new(obi.outputs['Geometry'], inst.inputs['Instance'])
    L.new(rr.outputs['Value'], inst.inputs['Rotation']); L.new(rs.outputs['Value'], inst.inputs['Scale'])
    fin = inst.outputs['Instances']
    if m:
        sm = N.new('GeometryNodeSetMaterial'); sm.inputs['Material'].default_value = m
        rl = N.new('GeometryNodeRealizeInstances'); L.new(fin, rl.inputs[0]); L.new(rl.outputs[0], sm.inputs[0]); fin = sm.outputs[0]
    L.new(fin, go.inputs[0])
    md = pl.modifiers.new(nome, 'NODES'); md.node_group = ng
    return pl

def arvore(loc, esc=1.0, seed=0, cor=(0.2, 0.42, 0.12)):
    R = random.Random(seed); r = vazio('arvore', loc); r.scale = (esc,) * 3
    cil((0, 0, 1.3), .16, 2.6, pbr((0.32, 0.22, 0.14), .9, 'madeira', 3, .3, .6, nome='casca'), r, v=12)
    folha = pbr(cor, .8, 'ruido', 6, .4, .8, nome='folhagem')
    for i in range(9):
        a = i / 9 * 6.28; rr = R.uniform(.4, 1)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, location=(math.cos(a) * rr, math.sin(a) * rr, 2.8 + R.uniform(0, 1.2)))
        o = bpy.context.object; s = R.uniform(.8, 1.2); o.scale = (s, s, s * .85)
        md = o.modifiers.new('d', 'DISPLACE'); tx = bpy.data.textures.new('nz', 'CLOUDS'); tx.noise_scale = .4; md.texture = tx; md.strength = .3
        _fin(o, folha, r, True, apl=False)
    return r

def casa(loc, rot=0, cor=(0.92, 0.88, 0.78), larg=4, prof=4, alt=2.8, telhado=(0.6, 0.27, 0.16), porta=(0.35, 0.22, 0.12)):
    r = vazio('casa', loc); r.rotation_euler.z = rot
    cubo((0, 0, alt / 2), (larg / 2, prof / 2, alt / 2), pbr(cor, .9, 'ruido', 3, .12, .4, nome=f'reboco{cor}'), r, bevel=.03)
    cubo((0, 0, .15), (larg / 2 + .02, prof / 2 + .02, .15), pbr((0.5, 0.48, 0.45), .9, 'ruido', 5, .2, .3, nome='rodape'), r)
    tel = pbr(telhado, .7, 'telha', 6, .3, .5, nome=f'telha{telhado}')
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=(larg + prof) / 2.6, depth=1.2, location=(0, 0, alt + .6), rotation=(0, 0, .785))
    o = bpy.context.object; o.scale = (larg / prof * 1.05 if larg > prof else 1.05, 1.05, 1); _fin(o, tel, r, False)
    cubo((0, -prof / 2 - .01, .95), (.45, .03, .95), pbr(porta, .6, 'madeira', 6, .3, .3, nome=f'porta{porta}'), r)
    vid = pbr((0.15, 0.2, 0.25), .05, 'liso', 1, .1, 0, nome='vidro')
    for x in (-larg / 3.2, larg / 3.2):
        cubo((x, -prof / 2 - .01, 1.6), (.42, .04, .42), pbr((0.95, 0.95, 0.92), .5, 'liso', 1, .1, 0, nome='batente'), r)
        cubo((x, -prof / 2 - .03, 1.6), (.36, .03, .36), vid, r)
    return r

def rua(area, mat=None):
    x0, x1, y0, y1 = area
    return plano(((x0 + x1) / 2, (y0 + y1) / 2, .003), ((x1 - x0) / 2, (y1 - y0) / 2), mat or pbr((0.55, 0.52, 0.48), .85, 'pedra', 6, .2, .5, nome='paralelepipedo'))

def poste(loc, alt=6):
    r = vazio('poste', loc); con = pbr((0.6, 0.6, 0.58), .8, 'ruido', 4, .2, .3, nome='concreto')
    cil((0, 0, alt / 2), .1, alt, con, r, v=10); cubo((.4, 0, alt - .2), (.5, .05, .05), con, r)
    return r

def placa_estrada(loc, rot=0, esc=1.0):
    r = vazio('placa', loc); r.rotation_euler.z = rot; r.scale = (esc,) * 3
    met = pbr((0.6, 0.6, 0.62), .4, 'ruido', 10, .1, .1, metal=1, nome='metal')
    for x in (-1.2, 1.2): cil((x, .05, 1.4), .06, 2.8, met, r, v=12)
    cubo((0, .02, 2.6), (1.62, .02, .58), met, r)
    plano((0, -.005, 2.6), (1.6, .56), imagem('placa.png', .4), r, (math.radians(90), 0, 0))
    return r

def ovni(loc, esc=1.0, luz=True):
    r = vazio('ovni', loc); r.scale = (esc,) * 3
    met = pbr((0.75, 0.77, 0.8), .2, 'ruido', 8, .1, .1, metal=1, nome='ovni_metal')
    esfera((0, 0, 0), (1.8, 1.8, .34), met, r, 0, 64)
    esfera((0, 0, .28), (.75, .75, .55), pbr((0.4, 0.9, 0.8), .05, 'liso', 1, .1, 0, nome='cupula'), r, 0, 32)
    for i in range(10):
        a = i / 10 * 6.28; esfera((math.cos(a) * 1.45, math.sin(a) * 1.45, -.15), .1, emissor((1, .85, .3), 20), r, 0, 12)
    if luz:
        bpy.ops.object.light_add(type='SPOT', location=(0, 0, -.3), rotation=(0, 0, 0)); sp = bpy.context.object
        sp.rotation_euler = (math.radians(180), 0, 0); sp.data.energy = 3000; sp.data.spot_size = math.radians(40)
        sp.data.color = (.6, 1, .8); sp.parent = r
    return r

def bandeira(loc, esc=1.0):
    r = vazio('bandeira', loc); r.scale = (esc,) * 3
    cil((-1.6, 0, 2.5), .05, 5, pbr((0.85, 0.85, 0.85), .3, metal=1, nome='mastro'), r, v=12)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=60, y_subdivisions=40, size=1, location=(0, 0, 4.0), rotation=(math.radians(90), 0, 0))
    g = bpy.context.object; g.scale = (3.0, 2.1, 1); _fin(g, imagem('bandeira.png', .8), r)
    md = g.modifiers.new('onda', 'WAVE'); md.use_normal = True; md.height = .1; md.width = .8; md.speed = .12
    md.narrowness = 1.2; md.start_position_x = -1.6
    return r

def objeto_img(loc, arq, larg, alt, pai=None, rotz=0):
    """Folha com imagem de frente para -Y (jornal, calendario)."""
    return plano(loc, (larg / 2, alt / 2), imagem(arq, .7), pai, (math.radians(90), 0, rotz))

# ================= conferencia automatica =================
# Boneco de costas para a camera PODE. Erro e boneco INTERAGINDO (bracos pra frente, mexendo, segurando)
# com um objeto/personagem sem estar virado para ele.
_INTER = []   # (boneco, alvo, t0, t1) registrados por interage()

def _frente(b): return (b.matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()

def virar_para(b, alvo, t=None):
    """Gira o boneco para o rosto (-Y) apontar para alvo (objeto ou (x, y))."""
    p = alvo.matrix_world.translation if hasattr(alvo, 'matrix_world') else Vector((*alvo[:2], 0))
    q = b.matrix_world.translation if b.parent else b.location
    d = Vector(p[:2]) - Vector(q[:2]); b.rotation_euler.z = math.atan2(d.x, -d.y)
    if t is not None: kf(b, 'rotation_euler', t)

def interage(b, alvo, t0, t1, bracos=True):
    """Boneco mexe/segura/abre o alvo entre t0 e t1: vira para ele, estica os bracos e registra para conferir."""
    virar_para(b, alvo); kf(b, 'rotation_euler', t0)
    if bracos: pose(b, t0, (-75, 15), (-75, 15))
    _INTER.append((b, alvo, t0, t1))

def _bracos_frente(b):
    try: return min(parte(b, 'be').rotation_euler.x, parte(b, 'bd').rotation_euler.x) < math.radians(-40)
    except Exception: return False

def erros_interacao(t, raio=2.2):
    """[(boneco, alvo, valor)] de quem interage de costas para o alvo no tempo t."""
    s = bpy.context.scene; s.frame_set(F(t)); out = []
    for b, a, t0, t1 in _INTER:
        if t0 <= t <= t1:
            v = (a.matrix_world.translation - b.matrix_world.translation); v.z = 0
            d = _frente(b).dot(v.normalized()) if v.length > 1e-3 else 1
            if d < .5: out.append((b.name, a.name, round(d, 2)))
    # sem registro: bracos esticados pra frente com um objeto perto, mas o objeto esta ATRAS do boneco
    reg = {x[0].name for x in _INTER}
    alvos = [o for o in s.objects if o.type == 'EMPTY' and o.parent is None and 'exprs' not in o.keys()
             and o.name.split('.')[0] in ('caixa', 'jaula', 'et', 'ovni', 'caminhao', 'placa', 'bandeira', 'casa', 'poste')]
    for b in [o for o in s.objects if o.type == 'EMPTY' and 'exprs' in o.keys() and o.name not in reg]:
        if not _bracos_frente(b) or min(b.matrix_world.to_scale()) < .01: continue
        perto = [(o, (o.matrix_world.translation - b.matrix_world.translation)) for o in alvos]
        perto = [(o, v) for o, v in perto if 0 < v.xy.length < raio]
        if perto:
            o, v = min(perto, key=lambda x: x[1].xy.length); v.z = 0
            d = _frente(b).dot(v.normalized())
            if d < 0: out.append((b.name, o.name, round(d, 2)))
    return out

def conferir(t0, t1):
    ruins = {}
    for i in range(6):
        for n, a, d in erros_interacao(t0 + (t1 - t0) * (i + .5) / 6): ruins[(n, a)] = min(d, ruins.get((n, a), 1))
    for (n, a), d in ruins.items():
        print(f'AVISO DE INTERACAO: {n} mexe em {a} sem olhar para ele (direcao {d}) entre {t0:.2f} e {t1:.2f} s')
    return ruins

# ================= render =================
def render_still(caminho, t, amostras=16):
    for n, a, d in erros_interacao(t): print(f'AVISO DE INTERACAO: {n} mexe em {a} sem olhar (direcao {d}) em {t:.2f} s')
    s = bpy.context.scene; s.frame_set(F(t))
    s.eevee.taa_render_samples = amostras
    s.render.filepath = caminho; s.render.image_settings.file_format = 'JPEG'
    bpy.ops.render.render(write_still=True)

def render_anim(pasta, t0, t1, amostras=16):
    conferir(t0, t1)
    s = bpy.context.scene; s.frame_start, s.frame_end = F(t0), F(t1) - 1
    s.eevee.taa_render_samples = amostras
    s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 92
    s.render.use_overwrite = False; s.render.use_placeholder = False
    s.render.filepath = pasta + '/f_'; bpy.ops.render.render(animation=True)


# ================= pecas extras =================
def caminhao(loc, rot=0, cor=(0.3, 0.36, 0.2)):
    """Caminhao militar (frente para +X)."""
    r = vazio('caminhao', loc); r.rotation_euler.z = rot
    ver = pbr(cor, .7, 'ruido', 4, .15, .3, nome='verde_militar'); lona = pbr((0.38, 0.4, 0.26), .95, 'ruido', 12, .2, .6, nome='lona')
    cubo((-.6, 0, 1.05), (1.9, 1.05, .12), pbr((0.35, 0.25, 0.15), .8, 'madeira', 4, .3, .4, nome='assoalho'), r)
    for y in (-1.02, 1.02): cubo((-.6, y, 1.4), (1.9, .04, .3), ver, r)
    cubo((-2.48, 0, 1.4), (.04, 1.05, .3), ver, r)
    cubo((2.0, 0, 1.55), (.7, 1.0, .75), ver, r, bevel=.06); cubo((2.72, 0, 1.0), (.08, 1.0, .3), ver, r)
    cubo((2.71, 0, 1.75), (.02, .8, .35), pbr((0.12, 0.16, 0.2), .05, nome='vidro'), r)
    pneu = pbr((0.08, 0.08, 0.08), .9, 'ruido', 20, .3, .4, nome='pneu')
    for x in (-1.6, -.4, 2.0):
        for y in (-1.0, 1.0): cil((x, y, .48), .48, .32, pneu, r, (math.radians(90), 0, 0), 32)
    cubo((.4, 0, .62), (2.4, .5, .1), pbr((0.15, 0.15, 0.15), .6, nome='chassi'), r)
    return r

def jaula(loc, esc=1.0):
    r = vazio('jaula', loc); r.scale = (esc,) * 3
    fe = pbr((0.25, 0.25, 0.27), .4, 'ruido', 20, .2, .2, metal=1, nome='ferro')
    for i in range(14):
        a = i / 14 * 6.28; cil((math.cos(a) * .7, math.sin(a) * .7, .8), .025, 1.6, fe, r, v=8)
    for z in (0.02, 1.6): cil((0, 0, z), .75, .05, fe, r, v=32)
    return r

def caixa(loc, txt='TOP SECRET', rot=0, esc=1.0):
    r = vazio('caixa', loc); r.rotation_euler.z = rot; r.scale = (esc,) * 3
    cubo((0, 0, .45), (.8, .55, .45), pbr((0.55, 0.4, 0.22), .8, 'madeira', 5, .35, .5, nome='caixote'), r, bevel=.02)
    t = texto((0, -.56, .5), txt, pbr((0.75, 0.08, 0.06), .8, nome='carimbo'), .2, r, ext=.005)
    t.rotation_euler.y = math.radians(-6)
    tampa = vazio('tampa', (0, .55, .9), r)
    cubo((0, -.55, .04), (.82, .57, .05), pbr((0.55, 0.4, 0.22), .8, 'madeira', 5, .35, .5, nome='caixote'), tampa)
    bpy.ops.object.light_add(type='POINT', location=(0, 0, .6)); l = bpy.context.object
    l.data.energy = 60; l.data.color = (.3, 1, .4); l.parent = r
    r['tampa'] = tampa.name
    return r

def predio_secreto(loc, rot=0):
    r = vazio('base', loc); r.rotation_euler.z = rot
    con = pbr((0.55, 0.56, 0.55), .9, 'ruido', 3, .2, .4, nome='concreto_base')
    cubo((0, 4, 2.5), (6, 3, 2.5), con, r, bevel=.05)
    cubo((0, .98, 1.5), (1.8, .05, 1.4), pbr((0.3, 0.32, 0.3), .5, 'ruido', 30, .2, .3, metal=1, nome='portao'), r)
    texto((0, .9, 3.4), 'ÁREA RESTRITA', pbr((0.85, 0.1, 0.08), .7, nome='vermelho_placa'), .55, r, ext=.02)
    fe = pbr((0.6, 0.6, 0.6), .5, metal=1, nome='cerca')
    for x in range(-12, 13, 2):
        if abs(x) > 3: cil((x, -1, 1.1), .04, 2.2, fe, r, v=8)
    for z in (.6, 1.3, 2.0):
        for sx in (-1, 1): cil((sx * 7.5, -1, z), .015, 9, fe, r, (0, math.radians(90), 0), 6)
    for sx in (-1, 1):
        bpy.ops.object.light_add(type='SPOT', location=(sx * 4, .5, 4.6)); sp = bpy.context.object
        sp.rotation_euler = (math.radians(35), 0, 0); sp.data.energy = 900; sp.data.spot_size = math.radians(60); sp.parent = r
    return r
