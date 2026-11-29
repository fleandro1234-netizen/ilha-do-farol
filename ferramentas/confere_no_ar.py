# -*- coding: utf-8 -*-
"""Confere a Ilha do Farol V2 NO AR contra a pasta ilha/ publicada: cada arquivo do recursos.json idêntico byte a
byte, os 7 cabeçalhos de segurança do _headers, no-cache no sw.js e no recursos.json, http indo para https, e nada
injetado pelo Cloudflare (analytics, Rocket Loader, e-mail escondido).
Usa o curl.exe do Windows (a rede da empresa inspeciona TLS e o certificado dela está no repositório do Windows).
Uso: py -3 -I ferramentas/confere_no_ar.py [endereco]   (padrão: https://ilha-do-farol.pages.dev)
Sai 0 quando tudo confere.
"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ILHA = os.path.join(RAIZ, 'ilha')
BASE = (sys.argv[1] if len(sys.argv) > 1 else 'https://ilha-do-farol.pages.dev').rstrip('/')

CABECALHOS = {
    'content-security-policy': "frame-ancestors 'none'",
    'x-frame-options': 'DENY',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=()',
    'strict-transport-security': 'max-age=31536000',
    'cross-origin-opener-policy': 'same-origin',
}


def curl(url, destino=os.devnull):
    r = subprocess.run(['curl.exe', '-s', '-o', destino, '-D', '-', '-w', '\n%{http_code} %{redirect_url}', url],
                       capture_output=True, text=True, timeout=90)
    linhas = r.stdout.strip().splitlines()
    codigo, _, para = linhas[-1].partition(' ') if linhas else ('000', '', '')
    cab = {}
    for l in linhas[:-1]:
        if ':' in l:
            k, v = l.split(':', 1)
            cab[k.strip().lower()] = v.strip()
    return codigo, para, cab


def main():
    falhas = []
    rec = json.load(open(os.path.join(ILHA, 'recursos.json'), encoding='utf-8'))
    tmp = tempfile.mkdtemp(prefix='ilha-no-ar-')
    caminhos = [a['caminho'] for a in rec['arquivos']] + ['sw.js', 'recursos.json']
    iguais = 0
    for c in caminhos:
        alvo = os.path.join(tmp, 'f')
        codigo, _, cab = curl(f'{BASE}/{c}?confere=1', alvo)
        local = open(os.path.join(ILHA, c), 'rb').read()
        servido = open(alvo, 'rb').read() if os.path.exists(alvo) else b''
        if codigo != '200':
            falhas.append(f'{c}: {codigo}')
        elif hashlib.sha256(local).digest() != hashlib.sha256(servido).digest():
            falhas.append(f'{c}: no ar difere do local')
        else:
            iguais += 1
        if c == 'index.html':
            for marca in (b'cloudflareinsights', b'rocket-loader', b'email-protection'):
                if marca in servido and marca not in local:
                    falhas.append(f'index.html: o Cloudflare injetou {marca.decode()}')
        if c in ('sw.js', 'recursos.json') and 'no-cache' not in cab.get('cache-control', ''):
            falhas.append(f'{c}: sem Cache-Control no-cache')
    print(f'{iguais} de {len(caminhos)} arquivos no ar iguais aos locais')
    for pagina in ('/', '/js/principal.js'):
        codigo, _, cab = curl(f'{BASE}{pagina}')
        for nome, trecho in CABECALHOS.items():
            if trecho not in cab.get(nome, ''):
                falhas.append(f'{pagina}: cabeçalho {nome} ausente ou sem "{trecho}"')
    host = BASE.split('://', 1)[1]
    codigo, para, _ = curl(f'http://{host}/')
    if codigo not in ('301', '302', '307', '308') or not para.startswith('https://'):
        falhas.append(f'http não vai para https ({codigo} {para})')
    else:
        print(f'http:// responde {codigo} para {para}')
    for f in falhas:
        print('FALHA', f)
    print('tudo confere' if not falhas else f'{len(falhas)} falha(s)')
    return 1 if falhas else 0


if __name__ == '__main__':
    sys.exit(main())
