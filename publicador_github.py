import http.server
import webbrowser
import threading
import time

PORT = 8765

class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        html = """<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <title>Radar CAIS - Publicador Local</title>
</head>
<body style="font-family: sans-serif; background: #0A1128; color: white; text-align: center; padding-top: 50px;">
    <h1>🚀 Radar CAIS - Servidor na Porta 8765 Ativo!</h1>
    <p>O servidor local está rodando corretamente.</p>
</body>
</html>"""
        self.wfile.write(html.encode('utf-8'))

if __name__ == '__main__':
    threading.Thread(target=lambda: http.server.HTTPServer(('127.0.0.1', PORT), Handler).serve_forever(), daemon=True).start()
    print(f"Servidor rodando em http://127.0.0.1:{PORT}/")
    webbrowser.open(f"http://127.0.0.1:{PORT}/")
    while True:
        time.sleep(1)
