import http.server
import json
import os
import pathlib
import subprocess
import threading
import webbrowser
import urllib.parse

PORT = 8765
BASE_DIR = pathlib.Path(__file__).resolve().parent

def contar_editais():
    try:
        arq = BASE_DIR / "frontend" / "historico_editais.json"
        if not arq.exists():
            arq = BASE_DIR / "historico_editais.json"
        if arq.exists():
            data = json.loads(arq.read_text(encoding="utf-8"))

class PublicadorHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        parsed_url = urllib.parse.urlparse(self.path)
        if parsed_url.path == "/" or parsed_url.path == "":
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            total_editais = contar_editais()
            self.wfile.write(f"<html><body><h1>Radar CAIS - {total_editais} editais</h1></body></html>".encode("utf-8"))
            return

            if isinstance(data, list):
                return len(data)
            elif isinstance(data, dict):
                return len(data.get("editais", data.get("oportunidades", [])))
    except Exception:
        pass
    return 56
