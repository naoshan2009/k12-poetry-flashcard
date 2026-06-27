const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const url = require('url');
const dir = 'C:\\Users\\PC\\Desktop\\记诵卡-重构版';
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json'};

// WebDAV 代理：/webdav-proxy/* -> 转发到坚果云
function proxyWebDAV(req, res) {
  const targetUrl = req.url.substring('/webdav-proxy/'.length);
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch (e) {
    res.writeHead(400);
    res.end('Invalid proxy URL');
    return;
  }

  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (k !== 'host' && k !== 'origin' && k !== 'referer') {
      headers[k] = v;
    }
  }
  // 确保 Host 头正确
  headers['host'] = parsed.hostname;

  const opts = {
    hostname: parsed.hostname,
    port: parsed.port || 443,
    path: parsed.pathname + parsed.search,
    method: req.method,
    headers: headers
  };

  console.log(`[WebDAV Proxy] ${req.method} ${parsed.hostname}${parsed.pathname}`);

  const proxyReq = https.request(opts, (proxyRes) => {
    console.log(`[WebDAV Proxy] Response: ${proxyRes.statusCode}`);
    // 移除可能引起问题的头
    const respHeaders = { ...proxyRes.headers };
    delete respHeaders['transfer-encoding'];
    res.writeHead(proxyRes.statusCode, respHeaders);
    proxyRes.pipe(res);
  });

  proxyReq.on('error', (e) => {
    console.error('[WebDAV Proxy] Error:', e.message);
    res.writeHead(502);
    res.end('Proxy error: ' + e.message);
  });

  // 收集请求体再发送，确保完整性
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    if (body.length > 0) {
      proxyReq.write(body);
    }
    proxyReq.end();
  });
  req.on('error', (e) => {
    console.error('[WebDAV Proxy] Request read error:', e.message);
    proxyReq.destroy();
  });
}

http.createServer((req, res) => {
  // CORS 头（用于本地开发）
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, DELETE, PROPFIND, MKCOL, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Depth');

  // 处理 OPTIONS 预检请求
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // WebDAV 代理路由
  if (req.url.startsWith('/webdav-proxy/')) {
    return proxyWebDAV(req, res);
  }

  const urlPath = req.url.split('?')[0];
  const dark = req.url.includes('?dark');
  let fp = path.join(dir, urlPath === '/' ? 'index.html' : urlPath);
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    if (dark && fp.endsWith('index.html')) {
      data = Buffer.from(data.toString('utf8').replace('<html lang="zh-CN">', '<html lang="zh-CN" class="dark">'));
    }
    res.writeHead(200, {'Content-Type': mime[path.extname(fp)] || 'application/octet-stream'});
    res.end(data);
  });
}).listen(9877, () => console.log('ready on http://localhost:9877'));
