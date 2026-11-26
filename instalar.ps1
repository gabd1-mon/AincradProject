# Instala tudo o que o AINCRAD precisa no Windows. Antes de instalar, faz uma varredura do PC (o que já tem e o que
# falta) e instala só o que falta: pelo winget quando dá, senão baixa a versão portátil do site oficial para a pasta
# .ferramentas do AINCRAD (não precisa de administrador nem de mexer no PATH do Windows).
# Uso: clique duas vezes em "Instalar AINCRAD.bat" (ou: powershell -ExecutionPolicy Bypass -File .\instalar.ps1)
# Pode rodar de novo quantas vezes quiser: o que já está instalado é pulado.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Set-Location $PSScriptRoot
$FERR = Join-Path $PSScriptRoot '.ferramentas'
$BIN = Join-Path $FERR 'bin'
New-Item -ItemType Directory -Force $BIN | Out-Null

function Passo($t) { Write-Host "`n== $t" -ForegroundColor Cyan }
function Ok($t) { Write-Host "  [OK]    $t" -ForegroundColor Green }
function Falta($t) { Write-Host "  [FALTA] $t" -ForegroundColor Yellow }
function Aviso($t) { Write-Host "  [AVISO] $t" -ForegroundColor DarkYellow }
function Tem($cmd) { $null -ne (Get-Command $cmd -ErrorAction SilentlyContinue) }
# o PATH desta janela: o do Windows (com o que o winget acabou de instalar) + as ferramentas portáteis
function Recarregar {
  $env:Path = "$FERR\node;$FERR\ffmpeg\bin;$BIN;$env:USERPROFILE\.local\bin;" + [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function VersaoNode { if (Tem node) { try { return [int]((node -v) -replace '^v(\d+).*', '$1') } catch { return 0 } } return 0 }
function Baixar($url, $destino) { Write-Host "  baixando $url"; Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $destino }
function TentarWinget($id) {
  if (-not (Tem winget)) { return $false }
  try { winget install --id $id -e --accept-source-agreements --accept-package-agreements --silent | Out-Host; Recarregar; return $true } catch { return $false }
}
Recarregar

# ---------------------------------------------------------------- varredura
Passo 'Varredura do seu PC (o que já tem e o que falta)'
$so = (Get-CimInstance Win32_OperatingSystem)
if ([Environment]::Is64BitOperatingSystem) { Ok "Windows 64 bits ($($so.Caption))" } else { throw 'O AINCRAD precisa do Windows 64 bits.' }
$disco = (Get-PSDrive -Name ($PSScriptRoot.Substring(0, 1))).Free / 1GB
if ($disco -ge 10) { Ok ("Espaço livre no disco: {0:N0} GB" -f $disco) } else { Aviso ("Só {0:N1} GB livres neste disco: o AINCRAD precisa de uns 10 GB" -f $disco) }
$internet = $true
try { Invoke-WebRequest -UseBasicParsing -Uri 'https://nodejs.org/dist/index.json' -Method Head -TimeoutSec 15 | Out-Null; Ok 'Internet' } catch { $internet = $false; Falta 'Internet (preciso dela para baixar o que falta)' }
if (Tem winget) { Ok 'winget (instalador do Windows)' } else { Aviso 'winget não tem: baixo as versões portáteis direto do site oficial' }
$precisa = @()
if ((VersaoNode) -ge 24) { Ok "Node.js $(node -v)" } else { Falta ("Node.js 24 ou mais novo" + $(if (Tem node) { " (tem $(node -v))" } else { '' })); $precisa += 'node' }
foreach ($c in 'ffmpeg', 'yt-dlp', 'uv', 'git') { if (Tem $c) { Ok $c } else { Falta $c; $precisa += $c } }
if (Tem claude) { Ok 'Claude Code' } else { Falta 'Claude Code (a IA do AINCRAD)'; $precisa += 'claude' }
$gpu = (Get-CimInstance Win32_VideoController | Where-Object { $_.Name -match 'NVIDIA' } | Select-Object -First 1).Name
if ($gpu) { Ok "Placa de vídeo $gpu (transcrição rápida)" } else { Aviso 'Sem placa NVIDIA: a transcrição roda no processador (funciona, só mais devagar)' }
if (-not $precisa.Count) { Write-Host "`n  Tudo o que o AINCRAD precisa já está no PC." -ForegroundColor Green }
elseif (-not $internet) { throw 'Falta instalar programas e o PC está sem internet. Conecte e rode de novo.' }
else { Write-Host "`n  Vou instalar: $($precisa -join ', ')" -ForegroundColor Cyan }

# ---------------------------------------------------------------- instalar o que falta
if ($precisa -contains 'node') {
  Passo 'Node.js'
  if (-not (TentarWinget 'OpenJS.NodeJS.LTS') -or (VersaoNode) -lt 24) {
    # portátil: a última versão 24 (ou mais nova) do site oficial
    # (no PowerShell 5.1 a lista chega como um bloco só: guardar numa variável antes faz ela andar item por item)
    $lista = Invoke-RestMethod 'https://nodejs.org/dist/index.json'
    $v = ($lista | Where-Object { [int](([string]$_.version) -replace '^v(\d+).*', '$1') -ge 24 -and $_.lts -and $_.files -contains 'win-x64-zip' } | Select-Object -First 1).version
    if (-not $v) { throw 'Não achei a versão do Node para baixar. Confira a internet e rode de novo.' }
    $zip = Join-Path $env:TEMP "node-$v.zip"
    Baixar "https://nodejs.org/dist/$v/node-$v-win-x64.zip" $zip
    Remove-Item -Recurse -Force "$FERR\node" -ErrorAction SilentlyContinue
    Expand-Archive $zip $FERR -Force
    Rename-Item (Join-Path $FERR "node-$v-win-x64") 'node'
    Remove-Item $zip -Force
  }
  Recarregar
  if ((VersaoNode) -lt 24) { throw 'O Node não ficou instalado. Rode este instalador de novo.' }
  Ok "Node.js $(node -v)"
}
if ($precisa -contains 'ffmpeg') {
  Passo 'FFmpeg'
  if (-not (TentarWinget 'Gyan.FFmpeg') -or -not (Tem ffmpeg)) {
    $zip = Join-Path $env:TEMP 'ffmpeg.zip'
    Baixar 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip' $zip
    $tmp = Join-Path $env:TEMP 'ffmpeg-sharingan'
    Remove-Item -Recurse -Force $tmp, "$FERR\ffmpeg" -ErrorAction SilentlyContinue
    Expand-Archive $zip $tmp -Force
    Move-Item (Get-ChildItem $tmp -Directory | Select-Object -First 1).FullName "$FERR\ffmpeg"
    Remove-Item -Recurse -Force $tmp, $zip -ErrorAction SilentlyContinue
  }
  Recarregar
  if (-not (Tem ffmpeg)) { throw 'O FFmpeg não ficou instalado. Rode este instalador de novo.' }
  Ok 'FFmpeg'
}
if ($precisa -contains 'yt-dlp') {
  Passo 'yt-dlp (baixa as lives)'
  if (-not (TentarWinget 'yt-dlp.yt-dlp') -or -not (Tem yt-dlp)) { Baixar 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe' (Join-Path $BIN 'yt-dlp.exe') }
  Recarregar; Ok 'yt-dlp'
}
if ($precisa -contains 'uv') {
  Passo 'uv (Python do Whisper)'
  if (-not (TentarWinget 'astral-sh.uv') -or -not (Tem uv)) {
    $zip = Join-Path $env:TEMP 'uv.zip'
    Baixar 'https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-pc-windows-msvc.zip' $zip
    Expand-Archive $zip $BIN -Force
    Remove-Item $zip -Force
  }
  Recarregar; Ok 'uv'
}
if ($precisa -contains 'git') {
  Passo 'Git (atualizações do AINCRAD)'
  if (TentarWinget 'Git.Git') { Ok 'Git' } else { Aviso 'Git não instalou (não é obrigatório: só serve para atualizar o AINCRAD pelo git)' }
}
if ($precisa -contains 'claude') {
  Passo 'Claude Code (a IA do AINCRAD)'
  try { Invoke-RestMethod 'https://claude.ai/install.ps1' | Invoke-Expression; Recarregar } catch { Aviso "Não consegui instalar o Claude Code sozinho: $($_.Exception.Message)" }
  if (Tem claude) { Ok 'Claude Code (depois abra o terminal e digite claude para entrar na sua conta)' } else { Aviso 'Instale o Claude Code em https://claude.com/claude-code e rode este instalador de novo' }
}
foreach ($c in 'node', 'npm', 'ffmpeg', 'ffprobe', 'uv', 'yt-dlp') { if (-not (Tem $c)) { throw "$c não ficou disponível. Feche esta janela e rode o instalador de novo." } }
# guarda onde ficou cada programa: o "Abrir AINCRAD" usa (o PATH do Windows só vale nas janelas novas)
$dirs = foreach ($c in 'node', 'ffmpeg', 'uv', 'yt-dlp', 'git', 'claude') { $g = Get-Command $c -ErrorAction SilentlyContinue; if ($g) { Split-Path $g.Source } }
[IO.File]::WriteAllText((Join-Path $FERR 'caminho.txt'), ((($dirs | Select-Object -Unique) -join ';') + "`r`n"), (New-Object Text.UTF8Encoding $false))

# ---------------------------------------------------------------- o AINCRAD
Passo 'Bibliotecas JavaScript (npm)'
if (Test-Path 'package-lock.json') { npm ci } else { npm install }
if ($LASTEXITCODE) { throw 'O npm não conseguiu instalar as bibliotecas. Confira a internet e rode de novo.' }

Passo 'Navegador do Remotion (render dos gráficos)'
npx remotion browser ensure

Passo 'Modelos de detecção (YuNet + YOLOX)'
node scripts/baixar-modelos.ts

Passo 'Python: Whisper (transcrição) e rembg (recorte do jogador)'
$env:UV_CACHE_DIR = Join-Path $PSScriptRoot '.cache\uv'
uv sync --directory ajudantes-py
if ($LASTEXITCODE) { throw 'O uv não conseguiu instalar o Python do Whisper. Rode de novo.' }

Passo 'Modelo de recorte (BiRefNet-lite, ~200 MB)'
try {
  $env:U2NET_HOME = Join-Path $PSScriptRoot 'modelos\rembg'
  New-Item -ItemType Directory -Force '.cache' | Out-Null
  ffmpeg -v error -y -f lavfi -i 'testsrc=size=320x240' -frames:v 1 '.cache\teste-recorte.png'
  uv run --directory ajudantes-py python recortar.py (Resolve-Path '.cache\teste-recorte.png') (Join-Path $PSScriptRoot '.cache\teste-recorte-saida.png') | Out-Null
  Ok 'recorte'
} catch { Aviso "O modelo de recorte baixa depois, na primeira vez que for usado ($($_.Exception.Message))" }

Passo 'Efeitos sonoros (feitos por código, sem direito autoral)'
if (-not (Get-ChildItem 'graficos\public\sons\*.wav' -ErrorAction SilentlyContinue)) { node scripts/gerar-sons.ts }

Passo 'Pastas de trabalho'
New-Item -ItemType Directory -Force 'projetos' | Out-Null

Passo 'Configuração: a IA é o Claude Code'
# sem BOM (o JSON.parse do Node não aceita BOM)
if (-not (Test-Path 'sharingan.json')) { [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'sharingan.json'), "{`n  `"ia`": `"claude-code`",`n  `"projetos`": `"projetos`"`n}`n", (New-Object Text.UTF8Encoding $false)) }

Passo 'Skills do Claude (análise de vídeo, roteiro, motion, Laestro...)'
$skills = Join-Path $env:USERPROFILE '.claude\skills'
if (Test-Path 'skills-claude') {
  New-Item -ItemType Directory -Force $skills | Out-Null
  foreach ($s in Get-ChildItem 'skills-claude' -Directory) { Copy-Item $s.FullName $skills -Recurse -Force; Write-Host "  skill $($s.Name)" }
}

Passo 'Conector AINCRAD no Claude Code'
if ((Tem claude) -and (Test-Path 'mcp-sharingan\server\index.js')) {
  $mcp = (Resolve-Path 'mcp-sharingan\server\index.js').Path
  $trab = (Resolve-Path 'projetos').Path
  try { claude mcp remove sharingan --scope user 2>$null | Out-Null } catch {}
  try { claude mcp add sharingan --scope user --env "SHARINGAN_WORKSPACE=$trab" -- node "$mcp"; Ok 'conector' } catch { Aviso 'Não liguei o conector agora: rode o instalador de novo depois de entrar no Claude Code' }
} else { Aviso 'Claude Code não encontrado: instale em https://claude.com/claude-code e rode este instalador de novo para ligar o conector.' }

Passo 'Conferindo a instalação'
npx vitest run --reporter=dot 2>&1 | Select-Object -Last 4
if ($LASTEXITCODE) { Aviso 'Algum teste falhou: o AINCRAD abre mesmo assim; mande a mensagem acima para o suporte se algo não funcionar.' } else { Ok 'testes' }

# marca de instalado: o "Abrir AINCRAD" só roda o instalador de novo se faltar algo
[IO.File]::WriteAllText((Join-Path $PSScriptRoot '.instalado'), (Get-Date -Format s), (New-Object Text.UTF8Encoding $false))
Write-Host "`nPronto. Para abrir: clique duas vezes em 'Abrir AINCRAD.bat'. O modelo do Whisper (~1,6 GB) baixa sozinho na primeira transcrição." -ForegroundColor Green
if (-not (Tem claude)) { Write-Host 'Falta o Claude Code: sem ele a IA do AINCRAD não funciona (https://claude.com/claude-code).' -ForegroundColor Yellow }
