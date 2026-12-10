import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { sourceHandler } from '../lib/sources.js';
import itemsHandler from '../lib/items.js';
import recentWinsHandler from '../lib/recent-wins.js';
import catalogHandler from '../lib/catalog.js';
import metaGuideHandler from '../api/meta-guide.js';
import dakGuideHandler from '../api/dak-guide.js';
const staticFiles = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/theme.css': ['theme.css', 'text/css'], '/theme-toggle.js': ['theme-toggle.js', 'text/javascript'], '/tools.css': ['tools.css', 'text/css'],
  '/deck-detail.css': ['deck-detail.css', 'text/css'],
  ...Object.fromEntries(['deck-detail.js', 'ui.js', 'units.js', 'builder.js', 'builder-core.js'].map(f => [`/${f}`, [f, 'text/javascript']])) };
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const source = path.match(/^\/api\/(metatft|academy|dakgg|qq|items|recent-wins|catalog|meta-guide|dak-guide)$/)?.[1];
  if (source) {
    res.status = code => { res.statusCode = code; return res; };
    res.json = value => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(value)); };
    return ({ 'recent-wins': recentWinsHandler, items: itemsHandler, catalog: catalogHandler, 'meta-guide': metaGuideHandler, 'dak-guide': dakGuideHandler }[source] || sourceHandler(source))(req, res);
  }
  if (!staticFiles[path]) { res.writeHead(404); return res.end('Not found'); }
  const [file, type] = staticFiles[path];
  res.setHeader('Content-Type', `${type}; charset=utf-8`);
  res.end(await readFile(new URL(`../${file}`, import.meta.url)));
}).listen(Number(process.env.PORT || 3000), '127.0.0.1', () => console.log(`http://localhost:${process.env.PORT || 3000}`));
