"""
filename: server/flowserve.py  (FlowCore)
The static dev server shared by every Flow app (no Go needed).

Each app keeps a tiny serve.py at its repo root that calls run() with its own
name, port and served folders. This module does the rest: serves only the
app's own files over HTTP so the ES-module app loads in a browser (file://
blocks modules), pins MIME types, and walks to the next free port.

    python serve.py                         # 127.0.0.1:<port>, this machine only
    python serve.py --host 0.0.0.0          # share on the LAN
    python serve.py --port 9000             # first port to try
"""
import argparse
import functools
import http.server
import posixpath
import socket
import urllib.parse

# Pin the types the apps depend on. On Windows, Python's mimetypes can pick up a
# registry entry that maps .js to text/plain, and browsers refuse to run module
# scripts served that way (the app loads blank).
TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.md': 'text/markdown; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
    '.png': 'image/png',
    '.txt': 'text/plain; charset=utf-8',
}


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **TYPES}

    def __init__(self, *a, root, roots, slug, **kw):
        self.roots = roots
        self.slug = slug
        super().__init__(*a, directory=root, **kw)

    def send_head(self):
        # Only the app's own files are served — not .git, README, serve.py, data/, tools/, etc.
        path = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
        top = posixpath.normpath(path).lstrip('/').split('/', 1)[0]
        if top not in ('', '.') and top not in self.roots:
            self.send_error(404, 'Not found')
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, fmt, *args):  # quieter logs
        print('[%s] %s %s' % (self.slug, self.address_string(), fmt % args))


class Server(http.server.ThreadingHTTPServer):
    # Off on purpose: on Windows SO_REUSEADDR lets two servers share a busy port,
    # which would defeat the "next free port" search below.
    allow_reuse_address = False
    daemon_threads = True


def lan_ips():
    ips = set()
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('10.255.255.255', 1))  # no packet is sent; just picks the outbound interface
        ips.add(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        ips.update(i for i in socket.gethostbyname_ex(socket.gethostname())[2] if not i.startswith('127.'))
    except OSError:
        pass
    return sorted(ips)


def run(*, name, slug, port, roots, root, saves='Work saves in each browser.', argv=None):
    """Serve one Flow app.

    name  -- shown to the user, e.g. 'RailFlow'
    slug  -- log prefix, e.g. 'railflow'
    port  -- first port to try
    roots -- top-level files/folders that may be served, e.g. {'index.html', 'js', 'vendor'}
    root  -- the app's repo root (absolute path)
    saves -- one line telling the user where their work is kept
    """
    ap = argparse.ArgumentParser(description='Serve the %s web app.' % name)
    ap.add_argument('--host', default='127.0.0.1', help='127.0.0.1 = this machine only (default); 0.0.0.0 = share on the LAN')
    ap.add_argument('--port', type=int, default=port, help='first port to try (default %d)' % port)
    args = ap.parse_args(argv)

    handler = functools.partial(Handler, root=root, roots=frozenset(roots), slug=slug)
    last = None
    for p in range(args.port, args.port + 50):
        try:
            httpd = Server((args.host, p), handler)
        except OSError as e:
            last = e
            continue  # port busy, try the next one
        print('\n%s (static) on port %d' % (name, p))
        print('  local:  http://localhost:%d/' % p)
        if args.host in ('0.0.0.0', ''):
            for ip in lan_ips():
                print('  LAN:    http://%s:%d/' % (ip, p))
        else:
            print('  (bound to %s only - use --host 0.0.0.0 to share it on the LAN)' % args.host)
        print('  %s Ctrl+C to stop.\n' % saves)
        with httpd:
            try:
                httpd.serve_forever()
            except KeyboardInterrupt:
                print('\nStopped.')
        return
    print('No free port found near %d: %s' % (args.port, last))
    raise SystemExit(1)
