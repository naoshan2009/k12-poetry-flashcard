const http = require('http');
const fs = require('fs');
const path = require('path');
const dir = 'C:\\Users\\PC\\Desktop\\记诵卡-重构版';
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json'};
http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const dark = req.url.includes('?dark');
  let fp = path.join(dir, url === '/' ? 'index.html' : url);
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    if (dark && fp.endsWith('index.html')) {
      data = Buffer.from(data.toString('utf8').replace('<html lang="zh-CN">', '<html lang="zh-CN" class="dark">'));
    }
    res.writeHead(200, {'Content-Type': mime[path.extname(fp)] || 'application/octet-stream'});
    res.end(data);
  });
}).listen(9877, () => console.log('ready'));
