import http.server
import os
import socketserver

DIST = "/home/antigravity/reader-app/dist"
PORT = 4173


class SPAHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIST, **kwargs)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        fs_path = os.path.join(DIST, path.lstrip("/"))
        if not os.path.exists(fs_path) or os.path.isdir(fs_path):
            if not path.startswith("/_expo/") and not path.startswith("/assets/"):
                self.path = "/index.html"
        return super().do_GET()

    def log_message(self, format, *args):
        pass


class ThreadedServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    with ThreadedServer(("0.0.0.0", PORT), SPAHandler) as httpd:
        print(f"Serving Lamplight dist on http://0.0.0.0:{PORT}", flush=True)
        httpd.serve_forever()
