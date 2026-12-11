"""Serve the simulator and material notebook on the local machine."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

TOOLS = Path(__file__).resolve().parent.parent


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(TOOLS), **kwargs)

    @property
    def local_host(self):
        return f"127.0.0.1:{self.server.server_port}"

    def local_request(self):
        return self.headers.get("Host") == self.local_host

    def static_path(self):
        resolved = Path(self.translate_path(self.path)).resolve()
        return any(resolved.is_relative_to(TOOLS / folder) for folder in
                   ("wilds-skill-simulator", "wilds-material-notebook")) and (
            resolved.is_file() and resolved.suffix in {".html", ".js", ".css", ".png", ".jpg", ".svg", ".webp"})

    def do_GET(self):
        if not self.local_request():
            self.send_error(403)
        elif self.path == "/":
            self.send_response(302)
            self.send_header("Location", "/wilds-skill-simulator/index.html")
            self.send_header("Content-Length", "0")
            self.end_headers()
        elif self.static_path():
            super().do_GET()
        else:
            self.send_error(404)

    def do_HEAD(self):
        if self.local_request() and self.static_path():
            super().do_HEAD()
        else:
            self.send_error(404)

if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 8765), Handler) as server:
        print("ワイルズ 装備シミュレーター http://127.0.0.1:8765/", flush=True)
        server.serve_forever()
