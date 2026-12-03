# Servidor local da Ilha do Farol V2, só para teste no computador (127.0.0.1).
# Igual ao http.server do Python, mais: Cache-Control: no-store (o navegador nunca reaproveita um módulo velho depois
# de uma mudança), os tipos certos de .js, .mjs, .webmanifest e .woff2, só as pastas ilha/ e testes/ (nada de .git ou
# de outro arquivo do repositório) e só o Host localhost ou 127.0.0.1 (um site de fora não lê nada por DNS trocado).
#   py -3 -I ferramentas/servidor.py [porta]
import functools
import http.server
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PERMITIDAS = ('ilha', 'testes')
# fora dessas pastas, só este módulo: o robô de aceite toca as frases de fábrica a partir dele
ARQUIVOS = ('ferramentas/frases_de_fabrica.mjs',)


class Manipulador(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
        '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.webp': 'image/webp',
    }

    def _permitido(self):
        host = (self.headers.get('Host') or '').rsplit(':', 1)[0].strip('[]')
        if host not in ('localhost', '127.0.0.1'):
            return False
        # confere o arquivo que seria servido (já decodificado e com os .. resolvidos), não o texto do pedido:
        # /ilha/%2e%2e/.git/config passa num teste de texto e cai fora da pasta
        alvo = os.path.realpath(self.translate_path(self.path))
        for pasta in PERMITIDAS:
            base = os.path.realpath(os.path.join(RAIZ, pasta))
            if alvo == base:
                return True
            if alvo.startswith(base + os.sep):
                return not any(p.startswith('.') for p in os.path.relpath(alvo, base).split(os.sep))
        return any(alvo == os.path.realpath(os.path.join(RAIZ, *a.split('/'))) for a in ARQUIVOS)

    def do_GET(self):
        if not self._permitido():
            self.send_error(403, 'Fora da Ilha')
            return
        super().do_GET()

    def do_HEAD(self):
        if not self._permitido():
            self.send_error(403, 'Fora da Ilha')
            return
        super().do_HEAD()

    def list_directory(self, path):
        self.send_error(403, 'Sem listagem')
        return None

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


if __name__ == '__main__':
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8830
    servidor = http.server.ThreadingHTTPServer(('127.0.0.1', porta), functools.partial(Manipulador, directory=RAIZ))
    print(f'Ilha do Farol em http://localhost:{porta}/ilha/ (Ctrl+C para parar)', flush=True)
    servidor.serve_forever()
