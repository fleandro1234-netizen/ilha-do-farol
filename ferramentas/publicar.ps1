# Publica a Ilha do Farol V2 no Cloudflare Pages (projeto ilha-do-farol, pasta ilha/).
# Sem -Subir, só confere: gera o recursos.json, roda os testes e a varredura dos 20 itens, e exige ilha/ commitada.
# Com -Subir: manda a pasta ilha/ ao Cloudflare (wrangler fixado) e confere o que ficou no ar.
# Uso: pwsh ferramentas/publicar.ps1 [-Subir] [-Mensagem "texto"]
param([switch]$Subir, [string]$Mensagem = "Ilha do Farol V2")
$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot
Push-Location $raiz
try {
  node ferramentas/lista_recursos.mjs
  if ($LASTEXITCODE -ne 0) { throw "lista_recursos falhou: nada publicado." }
  npm test
  if ($LASTEXITCODE -ne 0) { throw "testes com falha: nada publicado." }
  # varredura dos 20 itens no repositório inteiro; a única falha aceita é a do item 15 apontando para fora de ilha/:
  # a 0.4.2 em docs/jogo e o script dela em arte/ (integrar_v3.py remenda o docs/jogo), que não vão nesta publicação.
  # A varredura mostra só 6 provas, e a ordem delas muda de uma cópia para outra: por isso ilha/ é conferida aqui por
  # inteiro, além do teste da casca (que proíbe innerHTML em ilha/).
  $json = Join-Path ([IO.Path]::GetTempPath()) "varre-ilha-v2.json"
  Remove-Item $json -ErrorAction SilentlyContinue   # nunca ler o resultado de uma rodada velha
  py -3 -I "$HOME\.claude\skills\protocolo-criacao-sistema\scripts\varre_20_itens.py" --pasta "$raiz" --sem-rede --json $json
  if ($LASTEXITCODE -gt 1 -or -not (Test-Path $json)) { throw "a varredura dos 20 itens não rodou." }
  $falhas = @(Get-Content $json -Raw | ConvertFrom-Json | Where-Object {
    $_.status -eq 'FALHA' -and -not ($_.num -eq 15 -and @($_.evid | Where-Object { $_ -like 'ilha/*' }).Count -eq 0) })
  if ($falhas.Count) { throw "varredura dos 20 itens com falha na V2: item(ns) $($falhas.num -join ', ')." }
  $cru = @(Get-ChildItem ilha -Recurse -File -Force | Where-Object { $_.Extension -in '.js', '.mjs', '.cjs', '.html', '.htm', '.svg' } |
    Select-String -Pattern 'innerHTML|outerHTML\s*=|insertAdjacentHTML|dangerouslySetInnerHTML|document\.write|setHTMLUnsafe|createContextualFragment|srcdoc')
  if ($cru.Count) { throw "HTML cru em ilha/: nada publicado.`n$($cru -join "`n")" }
  # o wrangler sobe a pasta inteira: nem mudança nem arquivo solto (não rastreado) em ilha/
  # --ignored: o wrangler sobe também o que o .gitignore esconde (.env, chave): nada disso pode estar em ilha/
  $sujo = git status --porcelain --ignored -- ilha
  if ($sujo) { throw "há mudança, arquivo solto ou arquivo ignorado em ilha/: commit e etiqueta antes de publicar.`n$sujo" }
  if ($Subir) {
    $env:WRANGLER_SEND_METRICS = "false"
    npx -y wrangler@4.152.0 pages deploy ilha --project-name ilha-do-farol --branch main --commit-dirty=true --commit-message $Mensagem
    if ($LASTEXITCODE -ne 0) { throw "wrangler falhou." }
    Start-Sleep -Seconds 15
    py -3 -I ferramentas/confere_no_ar.py
    if ($LASTEXITCODE -ne 0) { throw "o que está no ar não confere com a pasta ilha/: ver as falhas acima." }
  }
} finally { Pop-Location }
