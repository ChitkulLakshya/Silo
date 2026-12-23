// Serves the exported web app the way GitHub Pages does: from /Silo/, sending unknown paths to the app.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const root = path.resolve('dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf' };

createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const file = path.join(root, path.normalize(decodeURIComponent(pathname.replace(/^\/Silo/, '')) || '/'));
  const found = file.startsWith(root) && existsSync(file) && statSync(file).isFile();
  const served = found ? file : path.join(root, 'index.html');
  response.writeHead(200, { 'content-type': types[path.extname(served)] ?? 'application/octet-stream' });
  createReadStream(served).pipe(response);
}).listen(4173);
