# Cenas do video (molde Caderno de Lendas 3D). Uma funcao por tomada + lista TOMADAS (t0, t1, funcao).
# uso: blender -b --factory-startup -P cenas.py -- <n> still <arq.jpg> [t]   (n=0: acha a tomada pelo tempo t)
#      blender -b --factory-startup -P cenas.py -- <n> anim <pasta>        (n=0: todas)
#      blender -b --factory-startup -P cenas.py -- 0 lista -              (cortes e duracao)
import sys, math, os
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from kit import *
TEX = os.path.join(AQUI, 'tex')  # depois do import (o kit tem TEX vazio)
A = sys.argv[sys.argv.index('--') + 1:]; N, MODO, OUT = int(A[0]), A[1], A[2]
R = math.radians
GAR = [dict(roupa=(0.85, 0.3, 0.4), cabelo='rabo', cor_cab=(0.32, 0.18, 0.1), laco=(1, .85, .2)),
       dict(roupa=(0.3, 0.55, 0.85), cabelo='marias', cor_cab=(0.9, 0.7, 0.3)),
       dict(roupa=(0.95, 0.75, 0.25), cabelo='longo', cor_cab=(0.1, 0.07, 0.05), laco=(.9, .2, .3))]

def garotas(xs=(-.8, 0, .8), y=0, rot=0, expr='neutro'):
    return [boneco(f'g{i}', (x, y, 0), rot=rot, saia=True, expr0=expr, **GAR[i]) for i, x in enumerate(xs)]

def terreno(mato=True, longe=True, cl='dia'):
    chao(); clima(cl)
    capim((-10, 10, -8, 14), 500, (.15, .4))
    if mato: capim((-3, 3, 1.4, 5), 420, (.7, 1.4), seco=.6, nome='mato')
    if longe:
        casa((-7, 16, 0), R(15)); casa((5, 19, 0), R(-10), cor=(0.8, 0.88, 0.92)); arvore((9, 12, 0), 1.4, 2); arvore((-11, 10, 0), 1.2, 5)
        poste((-4, 13, 0)); poste((3, 14, 0))

def vila(cl='dia'):
    chao(); clima(cl)
    rua((-2.2, 2.2, -12, 45))
    capim((-14, -2.3, -12, 45), 150, (.1, .3)); capim((2.3, 14, -12, 45), 150, (.1, .3))
    cores = [(0.95, 0.9, 0.75), (0.75, 0.86, 0.92), (0.96, 0.78, 0.7), (0.85, 0.92, 0.75), (0.98, 0.95, 0.9)]
    for i, y in enumerate(range(0, 42, 7)):
        casa((-5.2, y, 0), R(90), cor=cores[i % 5]); casa((5.2, y + 3, 0), R(-90), cor=cores[(i + 2) % 5])
        if i % 2: poste((-2.6, y + 2, 0))
    arvore((-8, 46, 0), 1.6, 3); arvore((7, 44, 0), 1.4, 8)

# ---------------- tomadas ----------------
def t1():  # 0-2.25 gancho: camera rasante no capim, ET sobe do mato
    terreno()
    e = et('et', (0, 3, 0), R(-5), 1.1)
    kf(e, 'location', 0, (0, 3, -.15)); kf(e, 'location', .6, (0, 3, 0))
    c = camera(40, 1.8)
    cam(c, 0, (0, .5, 1.1), (0, 3, 1.0)); cam(c, 2.25, (0, 1.3, 1.2), (0, 3, 1.2))
    tremor(c, 0, 2.25, .012, 8); return 0, 2.25

def t2():  # 2.25-3.5 "criatura estranha": garotas levam susto
    terreno(mato=False)
    gs = garotas()
    for g in gs: expressao(g, 2.25, 'neutro'); expressao(g, 2.55, 'susto'); pose(g, 2.5, (0, 20), (0, 20)); pose(g, 2.7, (0, 150), (0, 150))
    for g in gs: tremer(g, 2.6, 3.5, .01)
    c = camera(35, 3); cam(c, 2.25, (0, -4.2, 1.2), (0, 0, 1.15)); cam(c, 3.5, (0, -3.2, 1.2), (0, 0, 1.2))
    return 2.25, 3.5

def t3():  # 3.5-4.65 "pele marrom": macro na pele do ET
    terreno(mato=False, longe=False); capim((-3, 3, 3.3, 5), 420, (.7, 1.4), seco=.6, nome='mato')
    et('et', (0, 3, 0), R(-5), 1.1)
    c = camera(60, 2.0)
    cam(c, 3.5, (-.8, 1.5, 1.45), (0, 3, 1.3)); cam(c, 4.65, (.7, 1.6, 1.3), (0, 3, 1.15))
    return 3.5, 4.65

def t4():  # 4.65-6.0 "olhos enormes": close extremo nos olhos
    terreno(longe=False)
    et('et', (0, 3, 0), R(-5), 1.1)
    c = camera(45, 2.2)
    cam(c, 4.65, (0, 1.2, 1.2), (0, 3, 1.2)); cam(c, 6.0, (0, 1.9, 1.22), (0, 3, 1.2))
    tremor(c, 4.65, 6, .004, 10); return 4.65, 6.0

def t5():  # 6.0-7.65 "aparencia assustadora": close na garota, soco de zoom
    terreno(mato=False)
    g = garotas()[1]
    expressao(g, 6.0, 'medo'); expressao(g, 6.54, 'susto'); pose(g, 6.0, (0, 20), (0, 20)); pose(g, 6.6, (0, 150), (0, 150))
    tremer(g, 6.54, 7.65, .012)
    c = camera(35, 2.4); cam(c, 6.0, (0, -2.2, 1.35), (0, 0, 1.3), lente=35)
    cam(c, 6.5, (0, -2.0, 1.35), (0, 0, 1.3), lente=35); cam(c, 6.62, (0, -2.0, 1.35), (0, 0, 1.3), lente=52)
    cam(c, 7.65, (0, -1.9, 1.35), (0, 0, 1.3), lente=55)
    tremor(c, 6.54, 7.65, .008, 12); return 6.0, 7.65

def t6():  # 7.65-9.95 "o mais bizarro": camera gira em volta do ET, que inclina a cabeca
    terreno()
    e = et('et', (0, 3, 0), R(-5), 1.1); cb = bpy.data.objects[e['cab']]
    kf(cb, 'rotation_euler', 7.65, (0, 0, 0)); kf(cb, 'rotation_euler', 8.5, (0, R(18), 0)); kf(cb, 'rotation_euler', 9.5, (0, R(-12), R(10)))
    c = camera(32, 2.5)
    for i, a in enumerate((-125, -95, -65)):
        t = 7.65 + i * 1.15; cam(c, t, (math.cos(R(a)) * 2.8, 3 + math.sin(R(a)) * 2.8, 1.1), (0, 3, 1.05))
    return 7.65, 9.95

def t7():  # 9.95-11.85 "aconteceu no Brasil!": bandeira, contra-plongee, soco no "Brasil"
    chao(); sol(); capim((-8, 8, -6, 8), 400, (.15, .35))
    bandeira((0, 2, 0), 1.0); arvore((-6, 10, 0), 1.3, 1); casa((7, 14, 0), R(-20))
    c = camera(24, 4)
    cam(c, 9.95, (-.5, -6, .5), (0, 2, 3.4)); cam(c, 10.7, (-.4, -4.8, .7), (0, 2, 3.6))
    cam(c, 10.75, (-.4, -4.8, .7), (0, 2, 3.6), lente=34); cam(c, 11.85, (-.3, -4.4, .8), (0, 2, 3.7), lente=36)
    tremor(c, 10.72, 11.85, .01, 12); return 9.95, 11.85

def t8():  # 11.85-14.85 Varginha MG: drone desce sobre a cidade ate a placa
    vila()
    p = placa_estrada((1.6, -6, 0), R(-15), 1.0); pop(p, 12.98, .35)
    c = camera(30, 6)
    cam(c, 11.85, (0, -9, 16), (0, 14, 0)); cam(c, 13.2, (-.5, -14, 5), (1.2, -6, 2.4))
    cam(c, 14.85, (-.2, -11.5, 2.4), (1.4, -6, 2.6))
    return 11.85, 14.85

def t9():  # 14.85-17.25 "1996": calendario na parede, camera empurra ate o dia 20 circulado
    chao(); sol(elev=35)
    cubo((0, .6, 2), (4, .2, 2), pbr((0.65, 0.3, 0.2), .9, 'tijolo', 3, .25, .4, nome='tijolo', cor2=(0.5, 0.22, 0.15)), bevel=0)
    cal = objeto_img((0, .38, 1.6), 'calendario.png', 1.0, 1.2); pop(cal, 14.9, .3)
    cil((0, .36, 2.25), .02, .06, pbr((0.3, 0.3, 0.3), .3, metal=1, nome='prego'), rot=(R(90), 0, 0))
    c = camera(35, 2.8)
    cam(c, 14.85, (0, -3.2, 1.6), (0, .4, 1.6)); cam(c, 15.6, (0, -2.2, 1.6), (0, .4, 1.62))
    cam(c, 16.4, (.3, -1.0, 1.75), (.41, .4, 1.75)); cam(c, 17.25, (.36, -.75, 1.75), (.41, .4, 1.75))
    return 14.85, 17.25

def t10():  # 17.25-19.45 "rapidamente ficou conhecido": senhor le o jornal e se assusta
    vila()
    b = boneco('seu', (0, -3, 0), 0, 1, roupa=(0.45, 0.3, 0.2), chapeu='palha', expr0='neutro')
    pose(b, 17.25, (-70, 25), (-70, 25))
    j = objeto_img((0, -.5, .92), 'jornal.png', .62, .78, b)
    expressao(b, 17.25, 'desconfiado'); expressao(b, 18.34, 'susto')
    kf(j, 'location', 18.34); kf(j, 'rotation_euler', 18.34)
    kf(j, 'location', 18.9, (.9, -.9, 2.4)); kf(j, 'rotation_euler', 18.9, (R(140), R(40), R(30)))
    pose(b, 18.3, (-70, 25), (-70, 25)); pose(b, 18.5, (0, 150), (0, 150)); tremer(b, 18.34, 19.45, .008)
    c = camera(40, 2.4)
    cam(c, 17.25, (0, -5.0, .95), (0, -3.5, .92)); cam(c, 18.2, (0, -4.8, 1.0), (0, -3.5, .95))
    cam(c, 18.45, (0, -6.2, 1.5), (0, -3, 1.4)); cam(c, 19.45, (0, -5.9, 1.5), (0, -3, 1.4))
    return 17.25, 19.45

def t11():  # 19.45-21.95 "o caso do ET de Varginha": OVNI passa por cima, moradores se assustam
    vila()
    bs = [boneco('m1', (-.6, -3, 0), R(10), 1, roupa=(0.3, 0.5, 0.3), chapeu='bone', expr0='neutro'),
          boneco('m2', (.6, -3, 0), R(-10), 1, roupa=(0.45, 0.3, 0.2), chapeu='palha', expr0='neutro')]
    for b in bs: expressao(b, 20.25, 'susto'); pose(b, 20.3, (0, 150), (0, 150)); tremer(b, 20.3, 21.95, .01)
    o = ovni((-14, 2, 6.5), 1.8); kf(o, 'location', 19.45, (-9, 3, 6)); kf(o, 'location', 21.95, (6, 2, 6.8))
    c = camera(22, 4)
    cam(c, 19.45, (0, -6.2, .7), (0, -2, 2.4)); cam(c, 21.95, (0, -5.8, .6), (0, -2, 2.8))
    tremor(c, 20.2, 21.95, .012, 10); return 19.45, 21.95

def t12():  # 21.95-25 garotas passando pelo terreno baldio; olhos do ET no mato
    terreno()
    rua((-12, 12, -.6, .6), pbr((0.55, 0.45, 0.33), .95, 'ruido', 2, .3, .4, nome='terra'))
    gs = garotas(rot=R(55))
    for i, g in enumerate(gs):
        andar(g, 21.95, 26.3, (-3.6 + i * .8, -.1 * i, 0), (.6 + i * .8, -.1 * i, 0))
        expressao(g, 21.95, ['falando', 'feliz', 'neutro'][i])
    e = et('et', (2.2, 2.6, -.42), R(-20), 1.1)
    c = camera(30, 2.8)
    cam(c, 21.95, (-2.6, -4.6, 1.1), (-2.4, 1, 1.1)); cam(c, 26.3, (1.0, -4.4, 1.1), (1.3, 1, 1.15))
    return 21.95, 26.3


def t13():  # 26.3-28.3 "viram uma criatura agachada": por cima do ombro das garotas
    terreno()
    gs = garotas((-1.3, -.4, 1.4), -1.2, R(180))
    for g in gs: expressao(g, 26.3, 'neutro'); expressao(g, 26.84, 'susto'); pose(g, 26.8, (0, 20), (0, 20)); pose(g, 27.0, (0, 150), (0, 150)); tremer(g, 26.9, 28.3, .008)
    et('et', (0, 3, 0), R(-5), 1.1)
    c = camera(30, 2.5)
    cam(c, 26.3, (.5, -3.8, 2.3), (0, 3, .9), foco=7); cam(c, 28.3, (.4, -3.0, 2.2), (0, 3, .95), foco=6.2)
    return 26.3, 28.3

def t14():  # 28.3-30.0 "aparentemente ferida": ET treme, encolhido, luz baixa
    terreno(mato=False, longe=False, cl='tarde')
    e = et('et', (0, 3, 0), R(-5), 1.1); tremor(e, 28.3, 30, .01, 14, 'location')
    for k in ('be', 'bd'):
        b = bpy.data.objects[e['mb'][k]]; b.rotation_euler = (R(-70), 0, 0); kf(b, 'rotation_euler', 28.3)
    c = camera(40, 2.0)
    cam(c, 28.3, (-2.0, .1, .8), (0, 3, .9)); cam(c, 30.0, (-1.6, .5, .85), (0, 3, .95))
    return 28.3, 30.0

def t15():  # 30.0-32.4 "tres protuberancias na cabeca": cada calombo pulsa numa palavra
    terreno(longe=False)
    e = et('et', (0, 3, 0), R(-5), 1.1); cb = bpy.data.objects[e['cab']]
    cal = [o for o in cb.children if o.type == 'MESH' and abs(o.location.z) > .2][:3]
    cal.sort(key=lambda o: o.location.x)
    for o, t in zip(cal, (30.1, 30.44, 30.8)):
        e0 = tuple(o.scale); kf(o, 'scale', t - .05, e0); kf(o, 'scale', t + .12, tuple(x * 1.35 for x in e0)); kf(o, 'scale', t + .35, e0)
    c = camera(55, 2.2)
    cam(c, 30.0, (0, .6, 2.6), (0, 3, 1.7)); cam(c, 32.4, (.4, 1.2, 2.4), (0, 3, 1.75))
    return 30.0, 32.4

def t16():  # 32.4-34.3 "Assustadas, elas correram": correm em direcao a camera
    terreno(mato=False)
    gs = garotas((-.8, 0, .8), 3, R(180), 'susto')
    for i, g in enumerate(gs):
        pose(g, 32.4, (0, 150), (0, 150)); andar(g, 33.1, 34.3, (-.8 + i * .8, 3, 0), (-.8 + i * .8, -1.5, 0), .22, .07, True)
    c = camera(28, 3)
    cam(c, 32.4, (0, -3.0, .7), (0, 3, 1.1)); cam(c, 34.3, (0, -4.6, .8), (0, 0, 1.1))
    tremor(c, 33.0, 34.3, .012, 10); return 32.4, 34.3

def t17():  # 34.3-36.65 "para casa e contaram": mae na porta, garotas gesticulam
    chao(); clima('dia'); capim((-10, 10, -6, 4), 300, (.15, .35))
    casa((0, 3, 0)); arvore((-4, 6, 0), 1.2, 4)
    mae = boneco('mae', (.2, .9, 0), 0, 1.1, roupa=(0.5, 0.25, 0.55), cabelo='longo', cor_cab=(0.25, 0.15, 0.08), saia=True, expr0='neutro')
    pose(mae, 34.3, (-30, 40), (-30, 40)); expressao(mae, 35.1, 'desconfiado'); expressao(mae, 35.92, 'susto')
    gs = garotas((-1.6, -.9, 1.5), -.3, 0, 'medo')
    for i, g in enumerate(gs):
        g.rotation_euler.z = R([150, 180, 210][i])
        for j, t in enumerate((34.6, 34.9, 35.2, 35.5, 35.8, 36.1)):
            a = 150 if (j + i) % 2 else 70; pose(g, t, (0, a), (0, 220 - a))
    c = camera(30, 3); cam(c, 34.3, (1.5, -4.6, 1.3), (0, .3, 1.1)); cam(c, 36.65, (.8, -3.6, 1.3), (0, .3, 1.15))
    return 34.3, 36.65

def t18():  # 36.65-39.5 "mas a historia ficou mais estranha": cai a tarde, camera sobe
    vila('tarde')
    c = camera(30, 8)
    cam(c, 36.65, (0, -6, 1.2), (0, 8, 1.6)); cam(c, 39.5, (0, -4, 7), (0, 18, 6))
    return 36.65, 39.5

def t19():  # 39.5-42.45 "relatos de outras pessoas": fila de moradores, cada um aparece numa palavra
    vila('tarde')
    cfg = [((0.3, 0.5, 0.3), 'bone', None), ((0.7, 0.3, 0.3), None, 'curto'), ((0.45, 0.3, 0.2), 'palha', None),
           ((0.25, 0.35, 0.6), None, 'longo'), ((0.6, 0.5, 0.2), 'capacete', None)]
    for i, (rp, ch, cb) in enumerate(cfg):
        b = boneco(f'm{i}', (-2.0 + i, -2, 0), 0, 1, roupa=rp, chapeu=ch, cabelo=cb, saia=cb == 'longo', expr0=['falando', 'medo', 'desconfiado', 'susto', 'falando'][i])
        pop(b, 39.9 + i * .42, .3)
        if i % 2: pose(b, 40, (-40, 30), (0, 20))
    c = camera(32, 4); cam(c, 39.5, (-2.2, -5.2, 1.3), (-1.4, -2, 1.1)); cam(c, 42.45, (1.6, -5.4, 1.3), (1.2, -2, 1.1))
    return 39.5, 42.45

def t20():  # 42.45-45.6 "objetos voadores": OVNI grande e lento sobre a cidade, luz no chao
    vila('tarde')
    bs = [boneco(f'v{i}', (x, -3, 0), R(180), 1, roupa=c_, expr0='neutro') for i, (x, c_) in enumerate(((-.7, (0.3, 0.5, 0.3)), (.7, (0.7, 0.3, 0.3))))]
    for b in bs: expressao(b, 44.14, 'susto'); pose(b, 44.2, (0, 150), (0, 150)); tremer(b, 44.2, 45.6, .008)
    o = ovni((0, 8, 7), 2.4); kf(o, 'location', 42.45, (-6, 10, 8)); kf(o, 'location', 45.6, (2, 6, 6.5))
    kf(o, 'rotation_euler', 42.45, (0, 0, 0)); kf(o, 'rotation_euler', 45.6, (0, 0, R(120)))
    c = camera(22, 6); cam(c, 42.45, (0, -6.5, .6), (0, 4, 4)); cam(c, 45.6, (0, -5.5, .5), (0, 4, 5))
    tremor(c, 44.14, 45.6, .01, 10); return 42.45, 45.6

def t21():  # 45.6-47.75 "criaturas desconhecidas pela cidade": vulto do ET cruza a rua
    vila('noite')
    e = et('et', (0, 4, 0), R(90), 1.1, agachado=False); kf(e, 'location', 45.6, (-4, 4, 0)); kf(e, 'location', 47.75, (3, 4, 0))
    c = camera(35, 2.4); cam(c, 45.6, (-1, -3, .4), (-1, 4, 1.2)); cam(c, 47.75, (1.2, -3, .4), (1.6, 4, 1.2))
    return 45.6, 47.75

def t22():  # 47.75-50.85 "ganhou proporcoes gigantescas": jornal girando ate encher a tela
    chao(mat=pbr((0.3, 0.2, 0.15), .7, 'madeira', 2, .3, .3, nome='mesa')); clima('dia')
    j = objeto_img((0, 0, 1.5), 'jornal.png', 1.2, 1.5)
    kf(j, 'rotation_euler', 47.75, (R(90), 0, R(-720))); kf(j, 'scale', 47.75, (.05, .05, .05))
    kf(j, 'rotation_euler', 48.9, (R(90), 0, R(-8))); kf(j, 'scale', 48.9, (1, 1, 1))
    c = camera(35, 8); cam(c, 47.75, (0, -3.2, 1.5), (0, 0, 1.5)); cam(c, 49.0, (0, -3.0, 1.5), (0, 0, 1.5))
    cam(c, 49.94, (0, -2.4, 1.55), (0, 0, 1.55)); cam(c, 50.85, (0, -2.3, 1.55), (0, 0, 1.55))
    tremor(c, 49.94, 50.85, .006, 12); return 47.75, 50.85

def t23():  # 50.85-53.4 "militares": caminhao militar chega com soldados
    terreno(mato=False, cl='tarde'); rua((-30, 30, -1.4, 1.4), pbr((0.55, 0.45, 0.33), .95, 'ruido', 2, .3, .4, nome='terra'))
    cm = caminhao((-14, 0, 0)); kf(cm, 'location', 50.85, (-14, 0, 0)); kf(cm, 'location', 53.4, (-1, 0, 0))
    for i, y in enumerate((-.45, .45)):
        b = boneco(f's{i}', (-1.4 + i * .7, y, 1.17), R(-90), .9, roupa=(0.35, 0.38, 0.22), chapeu='militar', expr0='raiva', exprs=('raiva', 'desconfiado')); b.parent = cm
    c = camera(30, 4); cam(c, 50.85, (2, -7, 1.0), (-6, 0, 1.6)); cam(c, 53.4, (1.5, -6, 1.1), (-.5, 0, 1.8))
    return 50.85, 53.4

def t24():  # 53.4-55.7 "capturado uma dessas criaturas": ET na jaula, soldados em volta
    terreno(mato=False, longe=False, cl='tarde')
    et('et', (0, 3, 0), R(-5), 1.0); j = jaula((0, 3, 0), 1.0)
    kf(j, 'location', 53.4, (0, 3, 4)); kf(j, 'location', 53.88, (0, 3, 0), 'LINEAR')
    for i, x in enumerate((-1.5, 1.5)):
        b = boneco(f's{i}', (x, 2.2, 0), 0, 1, roupa=(0.35, 0.38, 0.22), chapeu='militar', expr0='raiva', exprs=('raiva', 'desconfiado'))
        interage(b, j, 53.4, 55.7)
    c = camera(30, 3); cam(c, 53.4, (0, -2.5, 1.2), (0, 3, 1.2)); cam(c, 55.7, (0, -1.8, 1.3), (0, 3, 1.2))
    tremor(c, 53.88, 55.7, .012, 10); return 53.4, 55.7

def t25():  # 55.7-58.5 "instalacao secreta": caminhao entra na base, noite
    chao(mat=pbr((0.35, 0.34, 0.32), .9, 'ruido', 2, .2, .3, nome='asfalto')); clima('noite')
    predio_secreto((0, 6, 0))
    cm = caminhao((-1, -6, 0), R(90)); kf(cm, 'location', 55.7, (0, -9, 0)); kf(cm, 'location', 58.5, (0, 4, 0))
    c = camera(26, 8); cam(c, 55.7, (5, -10, 6), (0, 4, 2)); cam(c, 58.5, (3, -7, 3), (0, 6, 2.5))
    return 55.7, 58.5

def t26():  # 58.5-61.4 "ate hoje existem pessoas que acreditam": grupo desconfiado
    vila('dia')
    for i, (rp, ch, cb) in enumerate((((0.3, 0.5, 0.3), 'bone', None), ((0.25, 0.35, 0.6), None, 'longo'), ((0.45, 0.3, 0.2), 'palha', None))):
        b = boneco(f'p{i}', (-1.1 + i * 1.1, -3, 0), 0, 1, roupa=rp, chapeu=ch, cabelo=cb, saia=cb == 'longo', expr0='neutro')
        expressao(b, 60.68, 'desconfiado'); pose(b, 60.6, (-60, 20), None) if i == 1 else None
    c = camera(35, 2.8); cam(c, 58.5, (0, -6.5, 1.3), (0, -3, 1.2)); cam(c, 61.4, (0, -5.0, 1.3), (0, -3, 1.25))
    return 58.5, 61.4

def t27():  # 61.4-64.85 "exercito escondeu provas": soldado fecha a caixa TOP SECRET com luz verde
    chao(mat=pbr((0.35, 0.34, 0.32), .9, 'ruido', 2, .2, .3, nome='asfalto')); clima('noite')
    cubo((0, 2.5, 2), (5, .2, 2), pbr((0.5, 0.52, 0.5), .9, 'ruido', 3, .2, .4, nome='concreto_base'))
    cx = caixa((0, 0, 0), 'TOP SECRET'); tp = bpy.data.objects[cx['tampa']]
    tp.rotation_euler.x = R(-100); kf(tp, 'rotation_euler', 62.0); tp.rotation_euler.x = 0; kf(tp, 'rotation_euler', 62.5, None, 'LINEAR')
    s_ = boneco('sold', (1.25, .35, 0), 0, 1, roupa=(0.35, 0.38, 0.22), chapeu='militar', expr0='desconfiado', exprs=('desconfiado', 'sarcastico'))
    interage(s_, cx, 61.4, 62.6)  # vira para a caixa e fecha a tampa
    expressao(s_, 63.1, 'sarcastico'); virar_para(s_, (0, -3), 63.0); pose(s_, 63.0, (0, 28), (0, 28))  # depois olha pra camera
    c = camera(30, 2.4); cam(c, 61.4, (-.5, -3.4, 1.7), (.3, 0, .8)); cam(c, 64.85, (0, -3.0, 1.3), (.5, 0, .9))
    return 61.4, 64.85

def t28():  # 64.85-69.0 "sera que Varginha recebeu a visita": ET no morro olhando a cidade, OVNI atras
    vila('tarde')
    e = et('et', (0, -8, 0), R(180), 1.3, agachado=False)
    o = ovni((3, -12, 5), 2.0); kf(o, 'location', 64.85, (3, -12, 5)); kf(o, 'location', 69, (2, -12, 5.6))
    c = camera(30, 6)
    for i, a in enumerate((60, 80, 100, 120)):
        cam(c, 64.85 + i * 1.38, (math.cos(R(a)) * 4.5, -8 + math.sin(R(a)) * 4.5 - 0, 1.4 + i * .2), (0, -8, 1.6))
    return 64.85, 69.0

def t29():  # 69.0-72.15 "ou tudo nao passou de um mal-entendido?": moradores dao de ombros
    vila('dia')
    for i, x in enumerate((-.85, .85)):
        b = boneco(f'd{i}', (x, -3, 0), 0, 1, roupa=[(0.3, 0.5, 0.3), (0.45, 0.3, 0.2)][i], chapeu=['bone', 'palha'][i], expr0='desconfiado')
        expressao(b, 70.6, 'sarcastico'); pose(b, 69.0, (0, 28), (0, 28)); pose(b, 70.4, (-10, 60), (-10, 60))
    c = camera(35, 2.8); cam(c, 69.0, (0, -6.6, 1.3), (0, -3, 1.15)); cam(c, 72.15, (0, -6.0, 1.3), (0, -3, 1.2))
    return 69.0, 72.15

def t30():  # 72.15-76.2 "Voce teria coragem de morar nessa cidade?": placa a noite, ET espia atras
    vila('noite')
    placa_estrada((0, -6, 0), 0, 1.0)
    e = et('et', (1.3, -5.6, 0), R(-10), 1.0, agachado=False)
    kf(e, 'location', 72.15, (2.6, -5.6, 0)); kf(e, 'location', 74.0, (2.6, -5.6, 0)); kf(e, 'location', 74.3, (1.45, -5.7, 0))
    c = camera(30, 4); cam(c, 72.15, (0, -14, 1.8), (0, -6, 2.4)); cam(c, 74.1, (0, -10.5, 2.1), (.5, -6, 2.3))
    cam(c, 74.35, (.4, -9.5, 1.9), (1.2, -6, 1.8)); cam(c, 76.2, (.5, -9.0, 1.9), (1.3, -6, 1.8))
    return 72.15, 76.2

TOMADAS = [(0, 2.25, t1), (2.25, 3.5, t2), (3.5, 4.65, t3), (4.65, 6.0, t4), (6.0, 7.65, t5), (7.65, 9.95, t6), (9.95, 11.85, t7), (11.85, 14.85, t8), (14.85, 17.25, t9), (17.25, 19.45, t10), (19.45, 21.95, t11), (21.95, 26.3, t12), (26.3, 28.3, t13), (28.3, 30.0, t14), (30.0, 32.4, t15), (32.4, 34.3, t16), (34.3, 36.65, t17), (36.65, 39.5, t18), (39.5, 42.45, t19), (42.45, 45.6, t20), (45.6, 47.75, t21), (47.75, 50.85, t22), (50.85, 53.4, t23), (53.4, 55.7, t24), (55.7, 58.5, t25), (58.5, 61.4, t26), (61.4, 64.85, t27), (64.85, 69.0, t28), (69.0, 72.15, t29), (72.15, 76.2, t30)]
if MODO == 'lista':  # cortes para o pos.py
    print(','.join(str(a) for a, b, f in TOMADAS[1:])); print(TOMADAS[-1][1]); sys.exit()
if MODO == 'conferir':  # so checa (bonecos de costas), sem render
    for k, (a_, b_, fn) in enumerate(TOMADAS):
        if N and k + 1 != N: continue
        limpar(TEX); fn(); r = conferir(a_, b_); print(f'tomada {k + 1}: {"OK" if not r else r}')
    sys.exit()
limpar(TEX)
if MODO == 'still':
    t = float(A[3]) if len(A) > 3 else None
    if N == 0: a_, b_, fn = next(x for x in TOMADAS if x[0] <= t < x[1])
    else: a_, b_, fn = TOMADAS[N - 1]
    fn(); render_still(OUT, t if t is not None else (a_ + b_) / 2, 16)
else:
    for k, (a_, b_, fn) in enumerate(TOMADAS):
        if N and k + 1 != N: continue
        if N == 0 and k: limpar(TEX)
        fn(); render_anim(OUT, a_, b_, 16)
