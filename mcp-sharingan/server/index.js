#!/usr/bin/env node
'use strict';

// SHARINGAN Claude Desktop MCP extension — local alpha.
// Protocol implementation uses only Node built-ins; FFmpeg/ffprobe are external requirements.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const readline = require('node:readline');
const { spawnSync } = require('node:child_process');

const DEFAULT_ROOT = path.join(os.homedir(), 'Documents', 'SHARINGAN');
const root = path.resolve(process.env.SHARINGAN_WORKSPACE || DEFAULT_ROOT);
fs.mkdirSync(root, { recursive: true });

function send(message) {
  process.stdout.write(JSON.stringify(message) + '\n');
}
function textResult(text, extra = []) {
  return { content: [{ type: 'text', text: String(text) }, ...extra] };
}
function errResult(error) {
  return { isError: true, content: [{ type: 'text', text: String(error?.message || error) }] };
}
function safeName(value) {
  const slug = String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64);
  if (!slug) throw new Error('Informe um nome com letras ou números.');
  return slug;
}
function assertInsideRoot(target) {
  const resolved = path.resolve(root, target);
  const rel = path.relative(root, resolved);
  if (!rel || rel === '.' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    throw new Error('O caminho precisa apontar para um arquivo dentro da pasta de trabalho SHARINGAN.');
  }
  return resolved;
}
function inputFile(input) {
  if (!input || typeof input !== 'string') throw new Error('Informe o caminho de um arquivo.');
  const candidate = path.isAbsolute(input) ? path.resolve(input) : path.resolve(root, input);
  const rel = path.relative(root, candidate);
  if (rel.startsWith('..' + path.sep) || rel === '..' || path.isAbsolute(rel)) {
    throw new Error('Por segurança, use arquivos dentro da pasta de trabalho SHARINGAN.');
  }
  let real;
  try { real = fs.realpathSync(candidate); } catch { throw new Error(`Arquivo não encontrado: ${path.relative(root, candidate)}`); }
  const realRel = path.relative(root, real);
  if (realRel.startsWith('..' + path.sep) || realRel === '..' || path.isAbsolute(realRel)) {
    throw new Error('O arquivo está fora da pasta permitida.');
  }
  if (!fs.statSync(real).isFile()) throw new Error('O caminho precisa ser um arquivo.');
  return real;
}
function relative(file) { return path.relative(root, file).split(path.sep).join('/'); }
function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: options.encoding ?? 'utf8',
    maxBuffer: options.maxBuffer ?? 12 * 1024 * 1024,
    timeout: options.timeout ?? 120000,
    windowsHide: true,
  });
  if (result.error) {
    if (result.error.code === 'ENOENT') throw new Error(`${command} não encontrado. Instale o FFmpeg e deixe ffmpeg e ffprobe no PATH.`);
    throw result.error;
  }
  if (result.status !== 0 && !options.allowFailure) {
    throw new Error(`${command} falhou: ${(result.stderr || result.stdout || 'sem detalhes').toString().slice(-1800)}`);
  }
  return result;
}
function probe(file) {
  const raw = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,r_frame_rate', '-of', 'json', file]).stdout;
  const data = JSON.parse(raw);
  const duration = Number(data.format?.duration || 0);
  const video = data.streams?.find(s => s.codec_type === 'video');
  if (!duration || !video) throw new Error('Não consegui encontrar duração e faixa de vídeo válidas.');
  return { duration, width: video.width, height: video.height, fps: video.r_frame_rate, hasAudio: data.streams?.some(s => s.codec_type === 'audio') || false };
}
function parseSilences(stderr, duration) {
  const starts = [...stderr.matchAll(/silence_start:\s*([\d.]+)/g)].map(m => Number(m[1]));
  const ends = [...stderr.matchAll(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/g)].map(m => ({ end: Number(m[1]), length: Number(m[2]) }));
  return starts.map((start, i) => {
    const next = ends[i];
    const end = next?.end ?? duration;
    return { start: Number(start.toFixed(2)), end: Number(end.toFixed(2)), duration: Number((next?.length ?? Math.max(0, duration - start)).toFixed(2)) };
  }).filter(s => s.duration >= 0.18);
}
function sceneCuts(file) {
  const result = run('ffmpeg', ['-hide_banner', '-i', file, '-vf', "select='gt(scene,0.30)',showinfo", '-an', '-f', 'null', '-'], { allowFailure: true, timeout: 180000 });
  const output = result.stderr || '';
  return [...output.matchAll(/pts_time:([\d.]+)/g)].map(m => Number(m[1])).filter(Number.isFinite).map(n => Number(n.toFixed(2))).slice(0, 100);
}
function sampleTimes(duration, cuts) {
  const candidates = [0.35, duration * 0.2, duration * 0.4, duration * 0.6, duration * 0.8, Math.max(0.1, duration - 0.35), ...cuts.map(c => c + 0.12)];
  const filtered = [...new Set(candidates.map(n => Math.max(0.05, Math.min(duration - 0.05, Number(n.toFixed(2))))))].sort((a, b) => a - b);
  if (filtered.length <= 8) return filtered;
  const chosen = [];
  for (let i = 0; i < 8; i++) chosen.push(filtered[Math.round(i * (filtered.length - 1) / 7)]);
  return [...new Set(chosen)];
}
function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(temp, file);
}
function toolDefinitions() {
  return [
    { name: 'inspect_video', description: 'Use FFprobe/FFmpeg localmente para analisar duração, resolução, cortes de cena, silêncios e quadros-chave. Depois examine os quadros e descreva o estilo com cautela; até 8 imagens são devolvidas para controlar contexto/tokens.', inputSchema: { type: 'object', properties: { video_path: { type: 'string', description: 'Caminho relativo à pasta SHARINGAN; copie a referência para essa pasta.' } }, required: ['video_path'], additionalProperties: false } },
    { name: 'save_style', description: 'Salva um perfil de estilo após analisar a referência. Inclua regras concretas e intervalos observados; não invente elementos que não aparecem.', inputSchema: { type: 'object', properties: { name: { type: 'string' }, reference_path: { type: 'string' }, profile: { type: 'object', description: 'Perfil estruturado: rhythm, cuts, silence_policy, captions, transitions, motion, visual_identity, color, sound_design, music, timeline_beats, notes.' } }, required: ['name', 'profile'], additionalProperties: false } },
    { name: 'list_styles', description: 'Lista perfis de estilo já salvos.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
    { name: 'create_briefing', description: 'Cria um briefing pendente para revisão. O usuário deve aprovar antes de qualquer render. A timeline contém cortes da fonte; efeitos anotados no briefing ainda podem não ser reproduzidos pelo render alpha.', inputSchema: { type: 'object', properties: { title: { type: 'string' }, style_name: { type: 'string' }, source_video: { type: 'string' }, audio_file: { type: 'string', description: 'Opcional: áudio final/voiceover. Se omitido, preserva o áudio do vídeo original.' }, script: { type: 'string' }, target_duration: { type: 'number' }, timeline: { type: 'array', items: { type: 'object', properties: { start: { type: 'number' }, end: { type: 'number' }, note: { type: 'string' } }, required: ['start', 'end'], additionalProperties: false }, minItems: 1, maxItems: 80 }, creative_notes: { type: 'string' } }, required: ['title', 'style_name', 'source_video', 'timeline'], additionalProperties: false } },
    { name: 'approve_briefing', description: 'Marca briefing como aprovado. Só invoque depois de o usuário digitar exatamente APROVAR no chat.', inputSchema: { type: 'object', properties: { project_id: { type: 'string' }, confirmation: { type: 'string', description: 'Precisa ser exatamente APROVAR, digitado pelo usuário.' } }, required: ['project_id', 'confirmation'], additionalProperties: false } },
    { name: 'render_video', description: 'Renderiza o briefing aprovado como MP4 vertical 1080x1920 com FFmpeg. Não chama modelos de IA; aplica cortes da timeline e preserva o áudio fonte, ou usa áudio externo se fornecido.', inputSchema: { type: 'object', properties: { project_id: { type: 'string' } }, required: ['project_id'], additionalProperties: false } },
  ];
}

async function handleTool(name, args) {
  switch (name) {
    case 'inspect_video': {
      const file = inputFile(args.video_path);
      const meta = probe(file);
      const cuts = sceneCuts(file);
      const audio = run('ffmpeg', ['-hide_banner', '-i', file, '-af', 'silencedetect=noise=-35dB:d=0.18', '-f', 'null', '-'], { allowFailure: true, timeout: 180000 });
      const silences = parseSilences(audio.stderr || '', meta.duration);
      const images = [];
      for (const t of sampleTimes(meta.duration, cuts)) {
        const frame = run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=480:-1', '-q:v', '5', '-f', 'image2pipe', 'pipe:1'], { encoding: null, maxBuffer: 5 * 1024 * 1024, timeout: 30000 });
        if (frame.stdout?.length) images.push({ type: 'image', data: Buffer.from(frame.stdout).toString('base64'), mimeType: 'image/jpeg' });
      }
      const result = {
        video: relative(file), duration_seconds: Number(meta.duration.toFixed(2)), resolution: `${meta.width}x${meta.height}`, fps: meta.fps,
        has_audio: meta.hasAudio, scene_change_times_seconds: cuts, silence_ranges_seconds: silences,
        sampled_frames_seconds: sampleTimes(meta.duration, cuts).slice(0, images.length), sampled_frame_count: images.length,
        next_step: 'Use os tempos e quadros para inferir regras específicas do estilo; diferencie observação de hipótese.'
      };
      return textResult(JSON.stringify(result, null, 2), images);
    }
    case 'save_style': {
      const name = String(args.name || '').trim();
      const slug = safeName(name);
      let reference = null;
      if (args.reference_path) reference = relative(inputFile(args.reference_path));
      const profileText = JSON.stringify(args.profile ?? {});
      if (profileText.length > 50000) throw new Error('Perfil muito grande (limite 50 KB). Resuma as regras do estilo.');
      const record = { name, slug, version: 1, created_at: new Date().toISOString(), reference_path: reference, profile: args.profile };
      const out = assertInsideRoot(path.join('styles', `${slug}.json`));
      writeJson(out, record);
      return textResult(`Estilo salvo: ${relative(out)}\nReutilize o nome “${name}” ao criar briefings.`);
    }
    case 'list_styles': {
      const dir = path.join(root, 'styles');
      if (!fs.existsSync(dir)) return textResult('Nenhum estilo salvo ainda.');
      const styles = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => {
        try { const item = readJson(path.join(dir, f)); return { name: item.name, reference_path: item.reference_path, file: `styles/${f}` }; } catch { return null; }
      }).filter(Boolean);
      return textResult(JSON.stringify(styles, null, 2));
    }
    case 'create_briefing': {
      const styleSlug = safeName(args.style_name);
      const styleFile = path.join(root, 'styles', `${styleSlug}.json`);
      if (!fs.existsSync(styleFile)) throw new Error(`Estilo “${args.style_name}” não encontrado. Salve-o antes ou use o nome exato de um perfil existente.`);
      const source = inputFile(args.source_video);
      const meta = probe(source);
      let audio = args.audio_file ? inputFile(args.audio_file) : null;
      const timeline = args.timeline;
      if (!Array.isArray(timeline) || timeline.length < 1 || timeline.length > 80) throw new Error('A timeline precisa ter de 1 a 80 trechos.');
      let total = 0;
      for (const [i, part] of timeline.entries()) {
        const start = Number(part.start), end = Number(part.end);
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > meta.duration + 0.1) throw new Error(`Trecho ${i + 1} inválido ou fora da duração da fonte (${meta.duration.toFixed(2)}s).`);
        total += end - start;
      }
      const projectId = `${safeName(args.title)}-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}`;
      const projectDir = assertInsideRoot(path.join('projects', projectId));
      const record = {
        project_id: projectId, title: String(args.title), status: 'pending_approval', created_at: new Date().toISOString(),
        style_name: args.style_name, style_file: relative(styleFile), source_video: relative(source), audio_file: audio ? relative(audio) : null,
        source_duration_seconds: Number(meta.duration.toFixed(2)), target_duration_seconds: Number((Number(args.target_duration) || total).toFixed(2)),
        script: args.script || '', creative_notes: args.creative_notes || '', timeline: timeline.map(p => ({ start: Number(p.start), end: Number(p.end), note: p.note || '' })),
        render_scope: 'Esta alpha renderiza cortes, enquadramento vertical e áudio. Legendas, transições elaboradas, motion graphics, correção de cor e sound design ainda ficam como notas para futuras versões.'
      };
      writeJson(path.join(projectDir, 'briefing.json'), record);
      return textResult(`Briefing criado e aguardando aprovação explícita.\nID: ${projectId}\nDuração estimada: ${total.toFixed(2)}s\nArquivo: ${relative(path.join(projectDir, 'briefing.json'))}\n\nNão renderizei nada. Para autorizar, revise o briefing e digite exatamente APROVAR.`);
    }
    case 'approve_briefing': {
      if (args.confirmation !== 'APROVAR') throw new Error('Aprovação recusada. O campo confirmation precisa ser exatamente APROVAR.');
      const id = safeName(args.project_id);
      const file = assertInsideRoot(path.join('projects', id, 'briefing.json'));
      if (!fs.existsSync(file)) throw new Error('Briefing não encontrado.');
      const brief = readJson(file);
      if (brief.status !== 'pending_approval') throw new Error(`Briefing está no estado “${brief.status}”; não pode ser aprovado novamente.`);
      brief.status = 'approved';
      brief.approved_at = new Date().toISOString();
      writeJson(file, brief);
      return textResult(`Briefing ${id} aprovado. A renderização ainda não começou; chame render_video quando o usuário pedir para criar o vídeo.`);
    }
    case 'render_video': {
      const id = safeName(args.project_id);
      const dir = assertInsideRoot(path.join('projects', id));
      const briefFile = path.join(dir, 'briefing.json');
      if (!fs.existsSync(briefFile)) throw new Error('Briefing não encontrado.');
      const brief = readJson(briefFile);
      if (brief.status !== 'approved') throw new Error('Render bloqueado: o briefing ainda não está aprovado. Peça ao usuário para revisar e digitar APROVAR.');
      const src = inputFile(brief.source_video);
      const audio = brief.audio_file ? inputFile(brief.audio_file) : null;
      const meta = probe(src);
      const filters = [];
      brief.timeline.forEach((seg, i) => {
        const start = Number(seg.start), end = Number(seg.end);
        if (start < 0 || end <= start || end > meta.duration + 0.1) throw new Error(`Trecho ${i + 1} não é válido para a fonte.`);
        filters.push(`[0:v:0]trim=start=${start}:end=${end},setpts=PTS-STARTPTS,scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v${i}]`);
        if (!audio && meta.hasAudio) filters.push(`[0:a:0]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`);
        else if (!audio) filters.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${(end - start).toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`);
      });
      if (audio) {
        filters.push(`${brief.timeline.map((_, i) => `[v${i}]`).join('')}concat=n=${brief.timeline.length}:v=1:a=0[vout]`);
      } else {
        const concatInputs = brief.timeline.map((_, i) => `[v${i}][a${i}]`).join('');
        filters.push(`${concatInputs}concat=n=${brief.timeline.length}:v=1:a=1[vout][aout]`);
      }
      const out = path.join(dir, 'SHARINGAN-output.mp4');
      const ffArgs = ['-hide_banner', '-y', '-i', src];
      if (audio) ffArgs.push('-i', audio);
      ffArgs.push('-filter_complex', filters.join(';'), '-map', '[vout]', '-map', audio ? '1:a:0' : '[aout]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-movflags', '+faststart');
      if (audio) ffArgs.push('-shortest');
      ffArgs.push(out);
      run('ffmpeg', ffArgs, { timeout: 600000, maxBuffer: 16 * 1024 * 1024 });
      const rendered = probe(out);
      brief.status = 'rendered';
      brief.rendered_at = new Date().toISOString();
      brief.output_video = relative(out);
      brief.output_duration_seconds = Number(rendered.duration.toFixed(2));
      writeJson(briefFile, brief);
      return textResult(`Render concluído: ${relative(out)}\nDuração: ${rendered.duration.toFixed(2)}s\nFormato: ${rendered.width}x${rendered.height}\n\nEsta versão aplicou cortes, enquadramento vertical e áudio; os outros elementos visuais do estilo ainda precisam ser adicionados em versões futuras.`);
    }
    default: throw new Error(`Ferramenta desconhecida: ${name}`);
  }
}

async function dispatch(msg) {
  if (!msg || typeof msg !== 'object') return;
  const id = msg.id;
  if (msg.method === 'notifications/initialized' || msg.method === 'notifications/cancelled') return;
  if (msg.method === 'initialize') {
    send({ jsonrpc: '2.0', id, result: { protocolVersion: msg.params?.protocolVersion || '2025-03-26', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'sharingan-video-editor', version: '0.1.0' } } });
    return;
  }
  if (msg.method === 'ping') { send({ jsonrpc: '2.0', id, result: {} }); return; }
  if (msg.method === 'tools/list') { send({ jsonrpc: '2.0', id, result: { tools: toolDefinitions() } }); return; }
  if (msg.method === 'tools/call') {
    try {
      const result = await handleTool(msg.params?.name, msg.params?.arguments || {});
      send({ jsonrpc: '2.0', id, result });
    } catch (error) {
      send({ jsonrpc: '2.0', id, result: errResult(error) });
    }
    return;
  }
  if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Método não suportado: ${msg.method}` } });
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity, terminal: false });
rl.on('line', line => {
  if (!line.trim()) return;
  try { void dispatch(JSON.parse(line)); }
  catch (error) { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: error.message } }); }
});
