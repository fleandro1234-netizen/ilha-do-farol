# Servidor local da Ilha do Farol V2, só para teste no computador (127.0.0.1).
# Igual ao http.server do Python, mais Cache-Control: no-store (o navegador nunca reaproveita um módulo velho
# depois de uma mudança) e os tipos certos de .js, .mjs, .webmanifest e .woff2.
#   py -3 -I ferramentas/servidor.py [porta]
import functools
import http.server
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Manipulador(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
        '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.webp': 'image/webp',
    }

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


if __name__ == '__main__':
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8830
    servidor = http.server.ThreadingHTTPServer(('127.0.0.1', porta), functools.partial(Manipulador, directory=RAIZ))
    print(f'Ilha do Farol em http://localhost:{porta}/ilha/ (Ctrl+C para parar)', flush=True)
    servidor.serve_forever()
