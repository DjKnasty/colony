"""Tiny local stand-in for Supabase's API gateway: forwards /rest/v1/* to a
PostgREST server (which serves at /). Test-only; stdlib only.
    python3 rest_v1_proxy.py <listen_port> <postgrest_port>"""
import http.server, sys, urllib.request, urllib.error

LISTEN, UPSTREAM = int(sys.argv[1]), int(sys.argv[2])

class H(http.server.BaseHTTPRequestHandler):
    def _fwd(self):
        if not self.path.startswith("/rest/v1/"):
            self.send_response(404); self.end_headers(); return
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n) if n else None
        hdrs = {k: v for k, v in self.headers.items() if k.lower() in ("authorization", "content-type", "prefer", "accept")}
        req = urllib.request.Request("http://127.0.0.1:%d%s" % (UPSTREAM, self.path[len("/rest/v1"):]),
                                     data=body, headers=hdrs, method=self.command)
        try:
            r = urllib.request.urlopen(req, timeout=15); code, data, ctype = r.status, r.read(), r.headers.get("Content-Type", "application/json")
        except urllib.error.HTTPError as e:
            code, data, ctype = e.code, e.read(), e.headers.get("Content-Type", "application/json")
        self.send_response(code); self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
    do_GET = do_POST = do_PATCH = do_DELETE = _fwd
    def log_message(self, *a): pass

http.server.ThreadingHTTPServer(("127.0.0.1", LISTEN), H).serve_forever()
