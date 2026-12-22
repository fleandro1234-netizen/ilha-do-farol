# -*- coding: utf-8 -*-
"""Grava todas as falas da Ilha do Farol com a voz do jogo (ElevenLabs) e confere cada uma.

Uso:
  node extrair_falas.js                 # atualiza catalogo.json a partir do código do jogo
  python gravar_eleven.py piloto        # 8 falas de amostra, com medidas
  python gravar_eleven.py tudo          # grava o que falta, confere, regrava o que sair errado
  python gravar_eleven.py publicar      # trata o áudio e grava docs/jogo/audio (mp3 + falas.json)

Resumível: o bruto de cada fala fica em bruto/<chave>.wav; apague um para regravar só aquela fala.
A chave da API fica fora do repositório: quem a lê é o eleven_tts.py, numa pasta só desta máquina (ELEVEN_DIR).
"""
import concurrent.futures as cf
import json
import os
import re
import subprocess
import sys
import time
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, os.environ["ELEVEN_DIR"])  # pasta do eleven_tts.py, só nesta máquina, fora do repositório
sys.path.insert(0, str(Path(__file__).parent))
import alinhar  # noqa: E402
import eleven_tts  # noqa: E402

RAIZ = Path(__file__).parent
BRUTO = RAIZ / "bruto"
BRUTO.mkdir(exist_ok=True)
JOGO = Path(r"C:\Users\filipe.leandro\GitHub\ilha-do-farol\docs\jogo")
FFMPEG = (r"C:\Users\filipe.leandro\AppData\Local\Microsoft\WinGet\Packages"
          r"\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1.2-full_build\bin\ffmpeg.exe")

# Voz do jogo desde 21/12/2026: clone instantâneo criado na conta do ElevenLabs a partir de uma leitura de 2 min 25 s,
# usado com autorização da dona da voz (o identificador fica fora do repositório, na variável ILHA_VOZ). Antes, desde
# 04/10/2026: clone de uma amostra de 25 s.
# Antes: hgTbkcw2ddnzYh66cwCI (voz de biblioteca, versões 0.4 e 0.4.1; gravação guardada em bruto-aninha-v100).
VOZ = os.environ["ILHA_VOZ"]
MODELO = "eleven_multilingual_v2"
# Clone instantâneo: semelhança moderada (alta demais copia o chiado da amostra) e estabilidade média para as
# 346 falas saírem iguais. Velocidade: em 28/09/2026 a psicóloga achou 1,86 palavra/s lento e cansativo e 2,15 ficou
# bom; o alvo é esse ritmo, nunca abaixo da velocidade natural da voz.
# Medido em 04/10/2026 na voz anterior: 1,0 = 3,32 palavras/s e nenhuma pausa entre frases; 0,85 = 2,68; 0,75 = 2,50;
# 0,70 = 2,28. Fica 0,75 mais uma pausa marcada entre as frases da mesma fala.
# Voz de 21/12/2026: 1,0 = 2,95 palavras/s; 0,95 = 2,86; 0,85 = 2,45; 0,75 = 2,19. Fica 0,80.
AJUSTES = {"stability": 0.55, "similarity_boost": 0.75, "style": 0.0, "use_speaker_boost": True, "speed": 0.80}
# Desaceleração do áudio pronto, sem mudar o tom (filtro atempo). Na voz de 21/12/2026 as 346 falas a 0,80 saíram em 2,47
# palavras/s (duas frases de calibragem tinham dado 2,3); com 0,95 ficam em 2,35, o ritmo da voz anterior (2,34).
RITMO = 0.95
PAUSA_ENTRE_FRASES = 0.45  # a voz quase emenda uma frase na outra: o respiro entre elas é alongado no tratamento
PAUSA_MAXIMA = 0.55  # teto da pausa entre frases dentro da mesma fala, em segundos
# Falas que precisam de ajuste próprio (só entra aqui o que a transcrição provou que a voz muda). Em 04/10/2026, com
# o ajuste padrão, a voz dizia "pedi e funciona", "e isso a Tuca...", "e isso a Gigi..." e "a Tuca na tartaruga".
AJUSTE_POR_FALA = {
    "Você pediu e a Gigi mudou. Pedir funciona.": {"stability": 0.8},
    "Isso. A Tuca está triste.": {"stability": 0.8},
    "Isso. A Gigi está triste.": {"stability": 0.4},
    "Foi a Tuca, a tartaruga.": {"stability": 0.8},
}
SEMENTE_POR_FALA = {
    "Você pediu e a Gigi mudou. Pedir funciona.": 31, "Isso. A Tuca está triste.": 41,
    "Isso. A Gigi está triste.": 54, "Foi a Tuca, a tartaruga.": 62,
}
# pontuação diferente só no texto ENVIADO à voz (as palavras e a legenda são as mesmas)
TEXTO_PARA_VOZ = {"Foi a Tuca, a tartaruga.": "Foi a Tuca: a tartaruga."}
# Palavras soltas (só na Ilha V2), voz de 21/12/2026: sem ponto a voz embolava ("Tchau" virava "Nham"). Escolhidas entre
# 9 gravações de cada, transcritas pelo large-v3-turbo; o small ouve "Bye" até quando a pessoa de verdade diz "Pai".
TEXTO_PARA_VOZ.update({"Pai": "Pai.", "Tchau": "Tchau."})
SEMENTE_POR_FALA.update({"Pé": 23, "Tchau": 11, "Achocolatado": 23})
# Falas regravadas uma a uma na voz de 21/12/2026: palavras que a voz embolava sem ponto ("Bolom", "Salam"), que ganhavam um
# som inventado depois do fim ("Chá", "Balanço") ou afirmações que terminavam subindo, como pergunta (na leitura real a
# dona da voz desce no fim). O texto enviado e a semente são os da gravação escolhida; a legenda não muda.
ESCOLHIDAS = {
    "A Tuca se perdeu da mãe dela na praia.": ("A Tuca se perdeu da mãe dela na praia.", 102),
    "A Tuca tem uma bola. Pede a bola.": ("A Tuca tem uma bola. Pede a bola.", 101),
    "A Tuca tem uma concha. Monta a frase para pedir.": ("A Tuca tem uma concha. Monta a frase para pedir.", 101),
    "A Tuca tem uma concha. Pede a concha.": ("A Tuca tem uma concha. Pede a concha.", 101),
    "A Tuca tem uma estrela. Pede a estrela.": ("A Tuca tem uma estrela. Pede a estrela.", 103),
    "A fila está muito longa. Estou ficando no 3.": ("A fila está muito longa. Estou ficando no 3.", 101),
    "A fila está muito longa. Estou ficando no 4.": ("A fila está muito longa. Estou ficando no 4.", 101),
    "A fila está muito longa. Estou ficando no 5.": ("A fila está muito longa. Estou ficando no 5.", 105),
    "A onda desce...": ("A onda desce.", 20260928),
    "A onda sobe...": ("A onda sobe.", 23),
    "A tela já brincou bastante hoje. Até amanhã!": ("A tela já brincou bastante hoje. Até amanhã!", 101),
    "Agora: camiseta.": ("Agora. Camiseta.", 23),
    "Agora: cuspir.": ("Agora: cuspir.", 101),
    "Agora: dormir.": ("Agora: dormir.", 101),
    "Agora: ir à escola.": ("Agora: ir à escola.", 103),
    "Agora: lanchar.": ("Agora: lanchar.", 101),
    "Agora: meias.": ("Agora: meias.", 105),
    "Agora: rosa.": ("Agora: rosa!", 402),
    "Agora: se vestir.": ("Agora: se vestir.", 101),
    "Agora: secar.": ("Agora: secar.", 101),
    "Amiga": ("Amiga.", 101),
    "Animado": ("Animado.", 503),
    "Apertar": ("Apertar.", 20260928),
    "Aperte o botão e segure, como se fosse uma massinha. Três vezes.": ("Aperte o botão e segure, como se fosse uma massinha. Três vezes.", 101),
    "Arroz": ("Arroz.", 101),
    "Avó": ("Avó!", 204),
    "Avô": ("Avô.", 206),
    "Balanço": ("Balanço.", 20260928),
    "Banana": ("Banana.", 23),
    "Banheiro": ("Banheiro.", 20260928),
    "Barriga": ("Barriga.", 11),
    "Beber água": ("Beber água.", 501),
    "Bermuda": ("Bermuda.", 101),
    "Biscoito": ("Biscoito.", 20260928),
    "Blocos": ("Blocos.", 20260928),
    "Boa escolha. A mudança chegou e a gente achou outro jeito.": ("Boa escolha. A mudança chegou e a gente achou outro jeito.", 101),
    "Bola": ("Bola!", 11),
    "Bolo": ("Bolo.", 20260928),
    "Cabeça": ("Cabeça.", 101),
    "Calor": ("Calor.", 20260928),
    "Caminhar": ("Caminhar.", 20260928),
    "Carne": ("Carne!", 23),
    "Carrinho": ("Carrinho.", 101),
    "Carro": ("Carro.", 11),
    "Casa": ("Casa!", 23),
    "Casinha": ("Casinha.", 20260928),
    "Celular": ("Celular.", 502),
    "Chocolate": ("Chocolate.", 101),
    "Chá": ("Chá!", 203),
    "Clínica": ("Clínica!", 23),
    "Com medo": ("Com medo.", 20260928),
    "Comida": ("Comida.", 101),
    "Como Estou": ("Como Estou.", 103),
    "Consultório": ("Consultório.", 503),
    "Copo": ("Copo.", 503),
    "Cuidador": ("Cuidador.", 23),
    "De novo": ("De novo.", 101),
    "Depois, posso jogar de novo ou escolher outra brincadeira.": ("Depois, posso jogar de novo ou escolher outra brincadeira.", 101),
    "Depois: se vestir.": ("Depois: se vestir.", 504),
    "Depois: tomar café.": ("Depois: tomar café.", 102),
    "Desenhar": ("Desenhar.", 20260928),
    "Dor": ("Dor!", 301),
    "Ele usou o fone.": ("Ele usou o fone.", 107),
    "Escovar": ("Escovar.", 101),
    "Esfregar": ("Esfregar.", 502),
    "Eu": ("Eu.", 11),
    "Eu Preciso": ("Eu Preciso.", 101),
    "Eu escolho blocos.": ("Eu escolho blocos.", 101),
    "Eu escolho bola.": ("Eu escolho bola.", 101),
    "Eu estou calmo.": ("Eu estou calmo.", 101),
    "Eu estou feliz.": ("Eu estou feliz.", 101),
    "Eu faço assim: eu quero o peixe.": ("Eu faço assim: eu quero o peixe.", 503),
    "Feito.": ("Feito.", 102),
    "Feliz": ("Feliz.", 20260928),
    "Frango": ("Frango.", 11),
    "Frio": ("Frio.", 102),
    "Garrafa": ("Garrafa.", 501),
    "Hoje a gente vai:": ("Hoje a gente vai:", 107),
    "Iogurte": ("Iogurte!", 11),
    "Irmão": ("Irmão.", 502),
    "Isso. A Gigi está alegre.": ("Isso. A Gigi está alegre.", 101),
    "Isso. A Tuca está alegre.": ("Isso. A Tuca está alegre.", 101),
    "Isso. Respirar com a onda acalma.": ("Isso. Respirar com a onda acalma.", 23),
    "Lanche": ("Lanche.", 402),
    "Legal": ("Legal.", 11),
    "Livro": ("Livro.", 101),
    "Macarrão": ("Macarrão.", 502),
    "Machucado": ("Machucado.", 20260928),
    "Mais": ("Mais!", 11),
    "Mais tempo": ("Mais tempo.", 101),
    "Massinha": ("Massinha.", 23),
    "Me ajuda": ("Me ajuda.", 101),
    "Meu Tesouro": ("Meu Tesouro.", 101),
    "Molhar as mãos": ("Molhar as mãos.", 20260928),
    "Mudaram a mesa de lugar. Estou ficando no 4.": ("Mudaram a mesa de lugar. Estou ficando no 4.", 101),
    "Muito bem. Você respirou com a onda.": ("Muito bem. Você respirou com a onda.", 104),
    "Mãe": ("Mãe.", 20260928),
    "Não sei": ("Não sei.", 20260928),
    "O Caco ganhou um presente.": ("O Caco ganhou um presente.", 101),
    "O Caco tem conchas de três cores. O Lume quer a amarela. Monta a frase.": ("O Caco tem conchas de três cores. O Lume quer a amarela. Monta a frase.", 11),
    "O Caco tem um peixe. Monta a frase para pedir.": ("O Caco tem um peixe. Monta a frase para pedir.", 101),
    "O Caco tem uma bola. Pede a bola.": ("O Caco tem uma bola. Pede a bola.", 101),
    "O Caco tem uma estrela. Pede a estrela.": ("O Caco tem uma estrela. Pede a estrela.", 101),
    "O brinquedo quebrou.": ("O brinquedo quebrou.", 103),
    "O brinquedo quebrou. Estou ficando no 3.": ("O brinquedo quebrou. Estou ficando no 3.", 102),
    "O farol acendeu mais um pouco.": ("O farol acendeu mais um pouco.", 101),
    "OI! QUER UMA CONCHA?": ("Oi! Quer uma concha?", 11),
    "Obrigada! Agora eu sei o que vem.": ("Obrigada! Agora eu sei o que vem.", 103),
    "Oi": ("Oi.", 20260928),
    "Olha": ("Olha.", 20260928),
    "Onde": ("Onde.", 20260928),
    "Os olhos estão bem abertos. É medo.": ("Os olhos estão bem abertos. É medo.", 107),
    "Ouvido": ("Ouvido!", 405),
    "Ovo": ("Ovo.", 206),
    "Pare": ("Pare!", 11),
    "Passar sabão": ("Passar sabão.", 20260928),
    "Pausa": ("Pausa.", 101),
    "Peixe": ("Peixe.", 405),
    "Pipoca": ("Pipoca.", 20260928),
    "Posso respirar devagar, pedir uma pausa ou dizer como estou.": ("Posso respirar devagar, pedir uma pausa ou dizer como estou.", 103),
    "Primeiro: dormir.": ("Primeiro: dormir.", 101),
    "Psicóloga": ("Psicóloga.", 503),
    "Pão": ("Pão.", 20260928),
    "Pé": ("Pé.", 206),
    "Quando isso acontece, a gente fica alegre.": ("Quando isso acontece, a gente fica alegre.", 101),
    "Quando isso acontece, a gente fica com medo.": ("Quando isso acontece, a gente fica com medo.", 101),
    "Quando isso acontece, a gente fica triste.": ("Quando isso acontece, a gente fica triste.", 101),
    "Quanto isso incomoda o Bolota? Toca no termômetro.": ("Quanto isso incomoda o Bolota? Toca no termômetro.", 101),
    "Quebra-cabeça": ("Quebra-cabeça!", 23),
    "Queijo": ("Queijo.", 403),
    "Quem": ("Quem.", 20260928),
    "Quer uma alga?": ("Quer uma alga?", 11),
    "Refrigerante": ("Refrigerante.", 20260928),
    "Rua": ("Rua!", 11),
    "Sala": ("Sala.", 101),
    "Salgadinho": ("Salgadinho.", 20260928),
    "Secar": ("Secar!", 11),
    "Sim": ("Sim!", 404),
    "Sono": ("Sono.", 402),
    "Suco": ("Suco.", 20260928),
    "Tablet": ("Tablet.", 102),
    "Tchau! Agora a tela vai dormir. Agora é hora de: banho.": ("Tchau! Agora a tela vai dormir. Agora é hora de: banho.", 101),
    "Tchau! Agora a tela vai dormir. Agora é hora de: dormir.": ("Tchau! Agora a tela vai dormir. Agora é hora de: dormir.", 101),
    "Tchau! Agora a tela vai dormir. Agora é hora de: lanche.": ("Tchau! Agora a tela vai dormir. Agora é hora de: lanche.", 101),
    "Tem barulho alto no mercado. Estou ficando no 4.": ("Tem barulho alto no mercado. Estou ficando no 4.", 103),
    "Tio": ("Tio.", 403),
    "Toca aqui.": ("Toca aqui.", 101),
    "Tênis": ("Tênis.", 20260928),
    "Você": ("Você.", 20260928),
    "Você ganhou 15 conchas hoje.": ("Você ganhou 15 conchas hoje.", 101),
    "Você ganhou 18 conchas hoje.": ("Você ganhou 18 conchas hoje.", 101),
    "Você ganhou 22 conchas hoje.": ("Você ganhou vinte e duas conchas hoje.", 101),
    "Você ganhou 26 conchas hoje.": ("Você ganhou 26 conchas hoje.", 103),
    "Você ganhou 3 conchas hoje.": ("Você ganhou 3 conchas hoje.", 103),
    "Você ganhou 32 conchas hoje.": ("Você ganhou trinta e duas conchas hoje.", 101),
    "Você ganhou 33 conchas hoje.": ("Você ganhou 33 conchas hoje.", 501),
    "Você ganhou 34 conchas hoje.": ("Você ganhou 34 conchas hoje.", 502),
    "Você ganhou 41 conchas hoje.": ("Você ganhou quarenta e uma conchas hoje.", 101),
    "Você ganhou 46 conchas hoje.": ("Você ganhou 46 conchas hoje.", 101),
    "Você ganhou 47 conchas hoje.": ("Você ganhou 47 conchas hoje.", 101),
    "Você ganhou 49 conchas hoje.": ("Você ganhou 49 conchas hoje.", 101),
    "Você ganhou 53 conchas hoje.": ("Você ganhou 53 conchas hoje.", 101),
    "Você ganhou 54 conchas hoje.": ("Você ganhou 54 conchas hoje.", 101),
    "Você ganhou 57 conchas hoje.": ("Você ganhou 57 conchas hoje.", 101),
    "Você ganhou 58 conchas hoje.": ("Você ganhou 58 conchas hoje.", 101),
    "Você ganhou 7 conchas hoje.": ("Você ganhou 7 conchas hoje.", 501),
    "Você ganhou 9 conchas hoje.": ("Você ganhou 9 conchas hoje.", 101),
    "Você montou a frase inteira. A Tuca entendeu!": ("Você montou a frase inteira. A Tuca entendeu!", 101),
    "Você pediu a bola. A Tuca deu!": ("Você pediu a bola. A Tuca deu!", 102),
    "Você pediu a estrela. A Tuca deu!": ("Você pediu a estrela. A Tuca deu!", 501),
    "Você pediu a estrela. O Caco deu!": ("Você pediu a estrela. O Caco deu!", 102),
    "dizer como você está,": ("dizer como você está,", 101),
    "ir ao Mercado das Histórias,": ("ir ao Mercado das Histórias,", 106),
    "ir à Oficina dos Passos,": ("ir à Oficina dos Passos,", 101),
    "ver o tesouro,": ("ver o tesouro.", 11),
    "Às vezes eu vou ao médico. Um adulto que eu conheço vai comigo.": ("Às vezes eu vou ao médico. Um adulto que eu conheço vai comigo.", 101),
}
TEXTO_PARA_VOZ.update({t: v for t, (v, _) in ESCOLHIDAS.items()})
SEMENTE_POR_FALA.update({t: s for t, (_, s) in ESCOLHIDAS.items()})
CONTEXTO_POR_FALA = {"Dor": {"previous_text": "Estou sentindo"}}  # sozinha, a voz dizia "Do" ou "Dois"
# com o número em algarismo a voz diz "um concha", "dois conchas", "vinte e um conchas": o feminino vai por extenso
_DEZ = {0: "", 20: "vinte e ", 30: "trinta e ", 40: "quarenta e ", 50: "cinquenta e "}
TEXTO_PARA_VOZ.update({f"Você ganhou {d + u} concha{'s' if d + u > 1 else ''} hoje.":
                       f"Você ganhou {nome}{p} concha{'s' if d + u > 1 else ''} hoje."
                       for d, nome in _DEZ.items() for u, p in ((1, "uma"), (2, "duas"))})
# com o texto vizinho a voz embolava o começo destes itens da agenda ("e da Vila Conversa", "feiro tesouro")
SEM_CONTEXTO = {"ir à Vila Conversa,", "ir à Clareira do Encontro,", "ver o tesouro,"}
# o transcritor erra estas, a voz acerta: aceitas quando o transcritor ouve exatamente a variante conhecida
ACEITA_SE_OUVIR = {"Você ganhou 2 conchas hoje.": "voce ganhou duas conchas hoje",
                   "Agora: enxaguar.": "agora em xaguar", "ir à Clareira do Encontro,": "ira clareira do encontro"}
SEMENTE = 20260928
TAXA = 44100
NOTA_MINIMA = 0.85
DICA = ("Lume, Gigi, Tuca, Caco, Fifi, Bolota, Ilha do Farol, concha, termômetro. Casa do Farol, Enseada Calma, "
        "Vila Conversa, Praia das Caras, Oficina dos Passos, Mercado das Histórias, Clareira do Encontro, "
        "Mirante dos Tesouros. Enxaguar.")  # só nomes e palavra rara: frase inteira aqui viciaria a conferência
REL = RAIZ / "relatorio.json"


def catalogo():
    return json.loads((RAIZ / "catalogo.json").read_text(encoding="utf-8"))


def contexto(f):
    """A agenda falada em partes: o texto vizinho dá a entonação de lista a cada item."""
    if f["id"].startswith("chegada.item."):
        return {"previous_text": "Hoje a gente vai:", "next_text": "e dar tchau."}
    if f["id"].startswith("chegada.fim."):
        return {"previous_text": "Hoje a gente vai: dizer como você está, aquecer,"}
    if f["id"] == "chegada.hoje":
        return {"next_text": "dizer como você está, aquecer, e dar tchau."}
    return {}


def frases_do_texto(texto):
    """As frases de uma fala ("Você pediu ajuda. Pedir ajuda funciona." tem duas)."""
    return [p for p in re.split(r"(?<=[.!?])\s+", texto) if p.strip()]


def gravar(f, semente=SEMENTE):
    # O texto vai igual ao da legenda. 🪤 A marca <break> do ElevenLabs foi testada em 04/10/2026 e esta voz inventou
    # som e palavra no lugar da pausa ("agora a toca", "agora que não toca"): a pausa é alongada depois, no áudio.
    destino = BRUTO / f"{f['chave']}.wav"
    if semente == SEMENTE:
        semente = SEMENTE_POR_FALA.get(f["texto"], SEMENTE)
    corpo = {"text": TEXTO_PARA_VOZ.get(f["texto"], f["texto"]), "model_id": MODELO,
             "voice_settings": {**AJUSTES, **AJUSTE_POR_FALA.get(f["texto"], {})},
             "seed": semente, "apply_text_normalization": "auto",
             **CONTEXTO_POR_FALA.get(f["texto"], {} if f["texto"] in SEM_CONTEXTO else contexto(f))}
    pcm = eleven_tts.chamar("POST", f"/text-to-speech/{VOZ}?output_format=pcm_{TAXA}", corpo, aceita="*/*")
    with wave.open(str(destino), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(TAXA); w.writeframes(pcm)
    return destino


def segundos_de_fala(f):
    x, taxa = alinhar.ler_wav(BRUTO / f"{f['chave']}.wav")
    ativo = trecho_ativo(x, taxa)
    return (ativo[1] - ativo[0]) / taxa if ativo else 0.0


def avaliar_palavras(f, palavras, fala_s):
    """Compara as palavras ouvidas [(palavra, início, fim)] com o texto da fala. Os tempos são do arquivo bruto.
    Devolve também onde cada frase termina e a seguinte começa, para a pausa entre elas ser alongada no tratamento."""
    ouvidos = [p[0] for p in palavras]
    esperados = alinhar.normalizar(f["texto"])
    pares = alinhar.alinhar_tokens(esperados, ouvidos)
    casado = {i: j for i, j in pares if i is not None and j is not None}
    iguais = sum(1 for i, j in casado.items() if alinhar.parecido(esperados[i], ouvidos[j]) >= 0.75)
    extras = sum(1 for i, j in pares if i is None)
    nota = max(0.0, (iguais - extras) / max(1, len(esperados)))
    fronteiras, soma = [], 0
    partes = frases_do_texto(f["texto"])
    for parte in partes[:-1]:
        soma += len(alinhar.normalizar(parte))
        if soma - 1 in casado and soma in casado:
            fronteiras.append([round(palavras[casado[soma - 1]][2], 3), round(palavras[casado[soma]][1], 3)])
    return {"nota": round(nota, 3), "ouvido": " ".join(ouvidos), "fala_s": round(fala_s, 2),
            "extras": extras, "faltam": len(esperados) - iguais, "palavras": len(esperados),
            "frases": len(partes), "fronteiras": fronteiras,
            "letras_por_s": round(len(f["texto"]) / fala_s, 1) if fala_s else 0.0}


def conferir(f, feixe=5):
    """Transcreve UMA fala gravada e mede o quanto bate com o texto esperado."""
    palavras = alinhar.palavras_ouvidas(BRUTO / f"{f['chave']}.wav", DICA, feixe)
    return avaliar_palavras(f, palavras, segundos_de_fala(f))


def conferir_lote(falas, feixe=1):
    """Transcreve várias falas de uma vez (o transcritor gasta o mesmo com 2 s ou com 30 s de áudio): as falas vão
    em fila, separadas por 1 s de silêncio, e cada palavra ouvida volta para a fala pelo tempo em que foi dita."""
    from faster_whisper.audio import decode_audio
    sr, pos, pedacos, faixas = 16000, 0.0, [], []
    silencio = np.zeros(sr, np.float32)
    for f in falas:
        a = decode_audio(str(BRUTO / f"{f['chave']}.wav"), sampling_rate=sr)
        faixas.append((pos, pos + len(a) / sr))
        pedacos += [a, silencio]
        pos += len(a) / sr + 1.0
    palavras = alinhar.palavras_ouvidas(np.concatenate(pedacos), DICA, feixe)
    saida = []
    for f, (ini, fim) in zip(falas, faixas):
        minhas = [(t, a - ini, b - ini) for t, a, b in palavras if ini - 0.4 <= (a + b) / 2 <= fim + 0.4]
        saida.append(avaliar_palavras(f, minhas, segundos_de_fala(f)))
    return saida


def aprovada(r, aceita):
    """Fala aprovada: bate com o texto, sem palavra a mais (um sopro na pausa vira "a" na transcrição), e num ritmo
    plausível. Fala de uma ou duas palavras sai naturalmente mais arrastada, por isso o piso de ritmo dela é menor."""
    if aceita:
        return True
    piso = 2.5 if r["palavras"] <= 2 else 4
    return r["nota"] >= NOTA_MINIMA and r["extras"] == 0 and piso <= r["letras_por_s"] <= 24


def trecho_ativo(x, taxa, limiar_db=-42):
    """Primeira e última amostra com fala (janelas de 10 ms acima do limiar relativo ao pico)."""
    jan = int(0.01 * taxa)
    if len(x) < jan:
        return None
    n = len(x) // jan
    energia = np.sqrt(np.mean(x[:n * jan].reshape(n, jan) ** 2, axis=1)) + 1e-9
    db = 20 * np.log10(energia / energia.max())
    ativos = np.where(db > limiar_db)[0]
    if not len(ativos):
        return None
    return int(ativos[0] * jan), int((ativos[-1] + 1) * jan)


def encurtar_pausas(x, taxa, limiar_db=-40):
    """Pausa entre frases acima de PAUSA_MAXIMA vira PAUSA_MAXIMA: guarda as duas metades das bordas do silêncio
    (a respiração e o fim da palavra ficam) e tira o meio. As palavras não mudam de velocidade."""
    jan = int(0.01 * taxa)
    n = len(x) // jan
    energia = np.sqrt(np.mean(x[:n * jan].reshape(n, jan) ** 2, axis=1)) + 1e-9
    quieto = 20 * np.log10(energia / energia.max()) <= limiar_db
    manter = int(PAUSA_MAXIMA * 100)
    pedacos, ini, k = [], 0, 0
    while k < n:
        if quieto[k]:
            fim = k
            while fim < n and quieto[fim]:
                fim += 1
            if fim - k > manter and k > 0 and fim < n:  # só pausa interna, nunca as pontas
                meio_a = (k + manter // 2) * jan
                meio_b = (fim - (manter - manter // 2)) * jan
                pedacos.append(x[ini:meio_a])
                ini = meio_b
            k = fim
        else:
            k += 1
    pedacos.append(x[ini:])
    return np.concatenate(pedacos) if len(pedacos) > 1 else x


PAUSAS = {"alongadas": 0, "sem_respiro": 0}  # contagem do último tratamento, para o relatório


def alongar_pausas(x, taxa, fronteiras):
    """Entre uma frase e a seguinte, a pausa vira PAUSA_ENTRE_FRASES. O silêncio entra NO MEIO do respiro que a voz já
    faz ali (trecho pelo menos 30 dB abaixo do pico), então nenhuma palavra é cortada. Se a voz emendou as duas frases
    sem respiro nenhum, a fala fica como está: cortar no meio da fala soaria picotado."""
    jan = int(0.005 * taxa)
    pico = float(np.abs(x).max()) + 1e-9
    for t_fim, t_ini in sorted(fronteiras, reverse=True):  # de trás para frente, para os tempos seguirem valendo
        a = max(0, int((t_fim - 0.10) * taxa))
        b = min(len(x), int((t_ini + 0.10) * taxa))
        n = (b - a) // jan
        if n < 6:
            PAUSAS["sem_respiro"] += 1
            continue
        energia = np.sqrt(np.mean(x[a:a + n * jan].reshape(n, jan) ** 2, axis=1))
        quieto = 20 * np.log10(energia / pico + 1e-9) < -30
        melhor, ini, k = (0, 0), None, 0
        for k in range(n + 1):
            if k < n and quieto[k]:
                ini = k if ini is None else ini
            elif ini is not None:
                if k - ini > melhor[1]:
                    melhor = (ini, k - ini)
                ini = None
        ini, tam = melhor
        if tam * jan < 0.03 * taxa:
            PAUSAS["sem_respiro"] += 1
            continue
        falta = PAUSA_ENTRE_FRASES - tam * jan / taxa
        if falta > 0:
            meio = a + (ini + tam // 2) * jan
            antes, depois = x[:meio].copy(), x[meio:].copy()
            antes[-jan:] *= np.linspace(1, 0, jan)
            depois[:jan] *= np.linspace(0, 1, jan)
            x = np.concatenate([antes, np.zeros(int(falta * taxa), np.float32), depois])
        PAUSAS["alongadas"] += 1
    return x


def tratar(f, fronteiras=None):
    """Alonga a pausa entre frases, apara o silêncio das pontas, suaviza as bordas e nivela o volume."""
    x, taxa = alinhar.ler_wav(BRUTO / f"{f['chave']}.wav")
    x = alongar_pausas(x, taxa, fronteiras or [])
    a, b = trecho_ativo(x, taxa)
    antes, depois = int(0.06 * taxa), int(0.2 * taxa)
    ini, fim = trecho_ativo(x, taxa, -30)  # a palavra em si: em -42 dB o chiado de fundo já conta como fala
    falta_antes, falta_depois = max(0, antes - ini), max(0, fim + depois - len(x))
    x = x[max(0, a - antes):min(len(x), b + depois)].copy()
    x = encurtar_pausas(x, taxa)
    # a voz às vezes começa ou acaba grudada na borda do arquivo: ali a descida é maior e o respiro entra em silêncio
    ent, sai = int(0.008 * taxa), int((0.07 if falta_depois > depois // 2 else 0.04) * taxa)
    x[:ent] *= np.linspace(0, 1, ent)
    x[-sai:] *= np.linspace(1, 0, sai)
    x = np.concatenate([np.zeros(falta_antes, np.float32), x, np.zeros(falta_depois, np.float32)])
    # volume: a fala ativa em -20 dBFS de RMS (a frase "alta" da Gigi fica 3,5 dB acima), pico no máximo -1,5 dBFS
    jan = int(0.02 * taxa)
    n = len(x) // jan
    rms = np.sqrt(np.mean(x[:n * jan].reshape(n, jan) ** 2, axis=1))
    ativo = rms[rms > 0.1 * rms.max()]
    alvo = 10 ** ((-20 + (3.5 if f.get("alto") else 0)) / 20)
    ganho = alvo / float(np.sqrt(np.mean(ativo ** 2)))
    pico = float(np.abs(x).max()) * ganho
    if pico > 10 ** (-1.5 / 20):
        ganho *= 10 ** (-1.5 / 20) / pico
    return np.clip(x * ganho, -1, 1), taxa


def carregar_rel():
    return json.loads(REL.read_text(encoding="utf-8")) if REL.exists() else {}


def salvar_rel(rel):
    REL.write_text(json.dumps(rel, ensure_ascii=False, indent=1), encoding="utf-8")


def rodar(lista, tentativas=3):
    rel = carregar_rel()
    faltam = [f for f in lista if not (BRUTO / f"{f['chave']}.wav").exists()]
    print(f"{len(lista)} falas; {len(faltam)} para gravar", flush=True)
    inicio = time.time()
    with cf.ThreadPoolExecutor(max_workers=4) as ex:
        for k, _ in enumerate(ex.map(gravar, faltam), 1):
            if k % 25 == 0:
                print(f"  gravadas {k}/{len(faltam)} em {time.time() - inicio:.0f} s", flush=True)
    # Conferência em lotes de até 26 s de áudio, salvando a cada lote: interrompida, a próxima execução retoma daqui.
    # O que reprovar no lote é conferido de novo sozinho, com a transcrição cuidadosa, e só então regravado.
    def completar(f, r):
        aceita = ACEITA_SE_OUVIR.get(f["texto"]) == r["ouvido"]
        r.update({"texto": f["texto"], "quem": f["quem"], "id": f["id"], "ok": aprovada(r, aceita)})
        if aceita:
            r["aceita_por"] = "o transcritor escreve outra grafia com o mesmo som"
        return r

    def sozinha(f):
        tent = 0
        while True:
            r = completar(f, conferir(f, 5))
            r["tentativa"] = tent
            if r["ok"] or tent >= tentativas - 1:
                r["esgotada"] = not r["ok"]
                return r
            print(f"  regravando ({tent + 2}ª vez): {f['texto'][:60]}  (ouvido: {r['ouvido'][:60]})", flush=True)
            tent += 1
            gravar(f, SEMENTE + tent)

    def duracao(f):
        with wave.open(str(BRUTO / f"{f['chave']}.wav"), "rb") as w:
            return w.getnframes() / w.getframerate()

    pendentes = [f for f in lista if not (rel.get(f["chave"], {}).get("texto") == f["texto"]
                                          and (rel[f["chave"]].get("ok") or rel[f["chave"]].get("esgotada")))]
    lotes, atual, soma = [], [], 0.0
    for f in pendentes:
        d = duracao(f) + 1.0
        if atual and soma + d > 26:
            lotes.append(atual); atual, soma = [], 0.0
        atual.append(f); soma += d
    if atual:
        lotes.append(atual)
    feitas, inicio = 0, time.time()
    for n, lote in enumerate(lotes, 1):
        for f, r in zip(lote, conferir_lote(lote)):
            r = completar(f, r)
            rel[f["chave"]] = r if r["ok"] else sozinha(f)
        feitas += len(lote)
        salvar_rel(rel)
        if n % 5 == 0 or n == len(lotes):
            print(f"  conferidas {feitas}/{len(pendentes)} em {time.time() - inicio:.0f} s", flush=True)
    salvar_rel(rel)
    ruins = [r for r in rel.values() if not r.get("ok")]
    print(f"conferência completa: {len(rel) - len(ruins)} aprovadas, {len(ruins)} fora do padrão", flush=True)
    return rel


def publicar(lista):
    rel = carregar_rel()
    destino = JOGO / "audio" / "v"
    destino.mkdir(parents=True, exist_ok=True)
    mapa, fora = {}, []
    for f in lista:
        r = rel.get(f["chave"])
        if not r or not r.get("ok") or r.get("texto") != f["texto"]:
            fora.append(f["texto"]); continue
        x, taxa = tratar(f, r.get("fronteiras"))
        tmp = RAIZ / "tmp.wav"
        with wave.open(str(tmp), "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(taxa); w.writeframes((x * 32767).astype(np.int16).tobytes())
        mp3 = destino / f"{f['chave']}.mp3"
        subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(tmp), "-af", f"atempo={RITMO}", "-ac", "1", "-ar", str(TAXA), "-b:a", "56k", str(mp3)], check=True)
        mapa[f["chave"]] = {"f": f"v/{f['chave']}.mp3", "t": f["texto"], "q": f["quem"], "d": round(len(x) / taxa / RITMO, 2)}
    # apaga mp3 que não está mais no catálogo
    validos = {Path(v["f"]).name for v in mapa.values()}
    for velho in destino.glob("*.mp3"):
        if velho.name not in validos:
            velho.unlink()
    (JOGO / "audio" / "falas.json").write_text(json.dumps(mapa, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    tam = sum(p.stat().st_size for p in destino.glob("*.mp3"))
    print(f"publicadas {len(mapa)} falas, {tam / 1e6:.1f} MB, {sum(v['d'] for v in mapa.values()) / 60:.1f} min; fora: {len(fora)}")
    print(f"pausas entre frases: {PAUSAS['alongadas']} alongadas para {PAUSA_ENTRE_FRASES} s, "
          f"{PAUSAS['sem_respiro']} deixadas como estão (a voz emendou sem respiro)")
    for t in fora:
        print("  fora:", t)


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "piloto"
    lista = catalogo()
    if modo == "piloto":
        ids = ["chegada.hoje", "chegada.item.comoEstou", "comoestou.pergunta", "ajs.gigi.alto", "tesouro.12",
               "hist.festa.2", "aj.elogio", "onda.sobe",
               # falas de uma ou duas palavras: é onde clone costuma embolar
               "facil.elogio", "chegada.vamos", "ajuda.tocaaqui", "morador.caco.aqui", "morador.tuca.ajudo", "rec.tuca.tudobem"]
        amostra = [f for f in lista if f["id"] in ids]
        rel = rodar(amostra, tentativas=1)
        for f in amostra:
            r = rel[f["chave"]]
            print(f"{r['nota']:.2f} {r['letras_por_s']:5.1f} letras/s {r['fala_s']:5.2f}s | {f['texto']}\n      ouvido: {r['ouvido']}")
    elif modo == "tudo":
        rodar(lista)
        rel = carregar_rel()
        ruins = [r for r in rel.values() if not r.get("ok")]
        print(f"fim: {len(lista) - len(ruins)} ok, {len(ruins)} fora do padrão")
        for r in ruins:
            print(f"  {r['nota']:.2f} | {r['texto']}\n        ouvido: {r['ouvido']}")
    elif modo == "publicar":
        publicar(lista)


if __name__ == "__main__":
    main()
