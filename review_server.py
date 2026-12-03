#!/usr/bin/env python3
"""Explicit opt-in read-only local review; never enabled by the synthetic demo server."""
import json
import argparse
from http.server import ThreadingHTTPServer
from urllib.parse import urlsplit
from pathlib import Path
import server
class ReviewHandler(server.DemoPortalHandler):
 def do_GET(self):
  if urlsplit(self.path).path=='/api/aban-review':
   if not self._same_origin():self._send(403,'Forbidden','text/plain');return
   # Prevent another website from reading local private data via a cross-origin fetch.
   origin=self.headers.get('Origin');host=self.headers.get('Host')
   if origin and origin!='http://'+host:self._send(403,'Forbidden','text/plain');return
   p=server.PROJECT_ROOT/'.local/aban-review.json'
   if not p.exists():self._send(503,'{}','application/json');return
   self._send(200,p.read_bytes(),'application/json; charset=utf-8',{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return
  super().do_GET()
 def log_message(self,*args):pass
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=8002);args=parser.parse_args()
 s=ThreadingHTTPServer(('127.0.0.1',args.port),ReviewHandler)
 print(f'Local Aban review: http://localhost:{args.port}/?aban=1405-08#overview',flush=True)
 try:s.serve_forever()
 except KeyboardInterrupt:pass
 finally:s.server_close()
