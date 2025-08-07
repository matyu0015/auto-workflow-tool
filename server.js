const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 5555;

const server = http.createServer((req, res) => {
    console.log(`Request: ${req.url}`);
    
    // ルートパスの場合、web-index.htmlを返す
    let filePath = req.url === '/' ? '/web-index.html' : req.url;
    filePath = path.join(__dirname, filePath);
    
    // ファイルの拡張子を取得
    const extname = path.extname(filePath).toLowerCase();
    
    // MIMEタイプの設定
    const mimeTypes = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon'
    };
    
    const contentType = mimeTypes[extname] || 'application/octet-stream';
    
    // ファイルを読み込んで送信
    fs.readFile(filePath, (error, content) => {
        if (error) {
            if (error.code === 'ENOENT') {
                // ファイルが見つからない場合
                res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end('<h1>404 - ページが見つかりません</h1>', 'utf-8');
            } else {
                // サーバーエラー
                res.writeHead(500);
                res.end(`Server Error: ${error.code}`, 'utf-8');
            }
        } else {
            // 成功
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

server.listen(PORT, () => {
    console.log(`
╔════════════════════════════════════════════════╗
║                                                ║
║   🚀 作業自動化ツール サーバー起動完了！        ║
║                                                ║
║   ブラウザで以下のURLにアクセスしてください:   ║
║                                                ║
║   👉 http://localhost:${PORT}                      ║
║                                                ║
║   Ctrl+C でサーバーを停止できます              ║
║                                                ║
╚════════════════════════════════════════════════╝
    `);
});