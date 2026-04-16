/**
 * TMDB API 反向代理示例（可部署在香港/海外服务器）
 * 用法：在服务器上安装 Node.js，执行 node tmdb-proxy-example.js
 * 扩展里「TMDB 代理 URL」填：http://你的服务器IP:3199/tmdb  或 https://你的域名/tmdb（若前面挂了 Nginx 反代）
 */
const http = require('http');
const https = require('https');

const PORT = Number(process.env.PORT) || 3199;
const TMDB_BASE = 'api.themoviedb.org';

const server = http.createServer((req, res) => {
  if (req.method !== 'GET') {
    res.writeHead(405);
    res.end();
    return;
  }
  const basePath = '/tmdb';
  if (!req.url || !req.url.startsWith(basePath)) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const path = req.url.slice(basePath.length) || '/';
  const opts = {
    hostname: TMDB_BASE,
    path: path,
    method: 'GET',
    headers: { Accept: 'application/json' }
  };
  const proxy = https.request(opts, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 200, {
      'Content-Type': proxyRes.headers['content-type'] || 'application/json',
      'Access-Control-Allow-Origin': '*'
    });
    proxyRes.pipe(res);
  });
  proxy.on('error', () => {
    res.writeHead(502);
    res.end('Bad Gateway');
  });
  proxy.end();
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('TMDB proxy listening on http://0.0.0.0:' + PORT + '/tmdb');
});
