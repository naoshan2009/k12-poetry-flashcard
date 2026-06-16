const http = require('http');
const fs = require('fs');
const path = require('path');
const dir = 'C:\\Users\\PC\\Desktop\\记诵卡-重构版';
const mime = {'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json'};
http.createServer((req, res) => {
  let fp = path.join(dir, req.url === '/' ? 'index.html' : req.url);
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {'Content-Type': mime[path.extname(fp)] || 'text/plain'});
    res.end(data);
  });
}).listen(9876, () => console.log('ready'));
