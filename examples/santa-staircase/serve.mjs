// A small static server for dist/. It serves files and nothing else: no API, no model, no keys.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.mp3': 'audio/mpeg' };

export function serve(port) {
  return http.createServer((req, res) => {
    let name = path.normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (name.endsWith('/')) name += 'index.html';
    const file = path.join(ROOT, name);
    if (name === '/favicon.ico') { res.writeHead(204); return res.end(); }
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  }).listen(port, '127.0.0.1');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8080);
  serve(port).on('listening', () => console.log(`http://localhost:${port}/`));
}
