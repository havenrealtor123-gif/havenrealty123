import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(process.env.HAVEN_BASELINE_DIR ?? 'tests/reference');
const types = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html; charset=utf-8', '.png':'image/png', '.svg':'image/svg+xml', '.mp4':'video/mp4' };
http.createServer(async (req,res) => {
  const relative = new URL(req.url, 'http://localhost').pathname.replace(/^\//, '') || 'index.html';
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  try {
    const data = await fs.readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' }).end(data);
  } catch { res.writeHead(404).end(); }
}).listen(39173, '127.0.0.1');
