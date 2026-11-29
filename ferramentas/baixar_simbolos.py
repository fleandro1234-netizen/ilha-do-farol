#!/usr/bin/env python3
"""Baixa e prepara os pictogramas ARASAAC da lista local.

Uso: py -3 -I ferramentas/baixar_simbolos.py <pasta-de-baixados> [--so-indice]
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
import time
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

from PIL import Image


RAIZ = Path(__file__).resolve().parent.parent
LISTA = Path(__file__).resolve().with_name('simbolos.txt')
DESTINO = RAIZ / 'ilha' / 'simbolos'
MAPA_ARQUIVO = 'arasaac.json'
TEMPO_LIMITE = 20
PAUSA = 0.3
CABECALHO = {'User-Agent': 'ilha-do-farol-simbolos'}
ultimo_pedido = 0.0


def ler_lista():
    itens = []
    ids = set()
    for numero, linha in enumerate(LISTA.read_text(encoding='utf-8').splitlines(), 1):
        if not linha.strip() or linha.lstrip().startswith('#'):
            continue
        partes = [parte.strip() for parte in linha.split(';')]
        if len(partes) not in (3, 4) or not all(partes[:3]):
            raise ValueError(f'Linha {numero} inválida em simbolos.txt')
        ident, palavra, categoria = partes[:3]
        if ident in ids:
            raise ValueError(f'Id repetido: {ident}')
        if any(c not in 'abcdefghijklmnopqrstuvwxyz0123456789-' for c in ident):
            raise ValueError(f'Id inválido: {ident}')
        arasaac = None
        if len(partes) == 4:
            if not partes[3].isdigit():
                raise ValueError(f'Número ARASAAC inválido na linha {numero}')
            arasaac = int(partes[3])
        ids.add(ident)
        itens.append({'id': ident, 'palavra': palavra, 'categoria': categoria, 'arasaac': arasaac})
    return itens


def ler_mapa(pasta):
    arquivo = pasta / MAPA_ARQUIVO
    try:
        bruto = json.loads(arquivo.read_text(encoding='utf-8'))
        return {str(k): int(v) for k, v in bruto.items() if str(v).isdigit()}
    except (OSError, ValueError, TypeError):
        return {}


def gravar_mapa(pasta, mapa):
    (pasta / MAPA_ARQUIVO).write_text(json.dumps(mapa, ensure_ascii=False, indent=2, sort_keys=True) + '\n', encoding='utf-8')


def abrir_url(pedido):
    global ultimo_pedido
    espera = PAUSA - (time.monotonic() - ultimo_pedido)
    if espera > 0:
        time.sleep(espera)
    ultimo_pedido = time.monotonic()
    return urlopen(pedido, timeout=TEMPO_LIMITE)


def pedir_json(url):
    pedido = Request(url, headers=CABECALHO)
    with abrir_url(pedido) as resposta:
        return json.load(resposta)


def baixar(url, destino):
    pedido = Request(url, headers=CABECALHO)
    with abrir_url(pedido) as resposta, destino.open('wb') as saida:
        shutil.copyfileobj(resposta, saida)


def png_valido(arquivo):
    try:
        return arquivo.read_bytes()[:8] == b'\x89PNG\r\n\x1a\n'
    except OSError:
        return False


def converter(origem, destino):
    with Image.open(origem) as imagem:
        imagem.load()
        imagem = imagem.convert('RGBA')
        imagem.thumbnail((256, 256), Image.Resampling.LANCZOS)
        quadro = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
        x = (256 - imagem.width) // 2
        y = (256 - imagem.height) // 2
        quadro.alpha_composite(imagem, (x, y))
        quadro.save(destino, 'WEBP', quality=82)


def main():
    parser = argparse.ArgumentParser(description='Baixa e reduz os símbolos ARASAAC.')
    parser.add_argument('pasta_de_baixados')
    parser.add_argument('--so-indice', action='store_true')
    args = parser.parse_args()
    baixados = Path(args.pasta_de_baixados).expanduser().resolve()
    baixados.mkdir(parents=True, exist_ok=True)
    DESTINO.mkdir(parents=True, exist_ok=True)
    itens = ler_lista()
    mapa = ler_mapa(baixados)
    sem_resultado = []
    prontos = []

    for posicao, item in enumerate(itens):
        numero = item['arasaac'] or mapa.get(item['id'])
        if not numero and not args.so_indice:
            numero = None
            # primeiro a busca do melhor resultado; sem resultado (404), a busca comum, que acha mais palavras
            for tipo in ('bestsearch', 'search'):
                try:
                    encontrados = pedir_json(f'https://api.arasaac.org/v1/pictograms/pt/{tipo}/' + quote(item['palavra'], safe=''))
                    numero = int(encontrados[0]['_id']) if encontrados and str(encontrados[0].get('_id', '')).isdigit() else None
                except Exception as erro:
                    print(f'Aviso: {tipo} falhou para {item["palavra"]}: {erro}', file=sys.stderr)
                    numero = None
                if numero:
                    break
            if numero:
                mapa[item['id']] = numero
            else:
                sem_resultado.append(item['palavra'])
        if not numero:
            if args.so_indice:
                sem_resultado.append(item['palavra'])
            continue
        mapa[item['id']] = numero
        png = baixados / f'{numero}.png'
        if not png.exists() and not args.so_indice:
            try:
                baixar(f'https://static.arasaac.org/pictograms/{numero}/{numero}_500.png', png)
            except Exception as erro:
                print(f'Aviso: download falhou para {item["palavra"]}: {erro}', file=sys.stderr)
                continue
        if not png_valido(png):
            print(f'Aviso: PNG ausente ou inválido para {item["palavra"]}', file=sys.stderr)
            continue
        arquivo = item['id'] + '.webp'
        try:
            converter(png, DESTINO / arquivo)
        except Exception as erro:
            print(f'Aviso: PNG ilegível para {item["palavra"]}: {erro}', file=sys.stderr)
            continue
        prontos.append({'id': item['id'], 'palavra': item['palavra'], 'categoria': item['categoria'], 'arquivo': arquivo, 'arasaac': numero})

    gravar_mapa(baixados, mapa)
    (baixados / 'sem-resultados.txt').write_text('\n'.join(sem_resultado) + ('\n' if sem_resultado else ''), encoding='utf-8')
    prontos.sort(key=lambda item: item['id'])
    (DESTINO / 'indice.json').write_text(json.dumps(prontos, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    arquivos = {item['arquivo'] for item in prontos}
    for webp in DESTINO.glob('*.webp'):
        if webp.name not in arquivos:
            webp.unlink()
    total = sum((DESTINO / item['arquivo']).stat().st_size for item in prontos)
    print(f'{len(prontos)} símbolos, {total // 1024} KB no total')
    print('Palavras sem resultado: ' + (', '.join(sem_resultado) if sem_resultado else 'nenhuma'))


if __name__ == '__main__':
    main()
