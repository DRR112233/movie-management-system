# 在 Windows Server 上部署 TMDB 代理（一步步教程）

适合：Windows Server 2022 + 已安装 Node.js（香港或海外服务器效果更好）。

---

## 第一步：在服务器上建一个文件夹

1. 按 `Win + R`，输入 `cmd` 回车，打开命令提示符。
2. 输入下面命令并回车，建一个专用目录：

```cmd
mkdir C:\tmdb-proxy
cd C:\tmdb-proxy
```

---

## 第二步：创建代理脚本

1. 用记事本打开新文件：在 CMD 里输入 `notepad C:\tmdb-proxy\server.js` 回车。
2. 弹出“是否创建新文件”点 **是**。
3. 把下面**整段代码**复制，粘贴进记事本（Ctrl+V），然后 **文件 → 保存**，关闭记事本。

```javascript
const http = require('http');
const https = require('https');

const PORT = 3199;
const TMDB_BASE = 'api.themoviedb.org';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }
  if (req.method !== 'GET') {
    res.writeHead(405, CORS_HEADERS);
    res.end();
    return;
  }
  const basePath = '/tmdb';
  if (!req.url || !req.url.startsWith(basePath)) {
    res.writeHead(404, CORS_HEADERS);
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
      ...CORS_HEADERS,
      'Content-Type': proxyRes.headers['content-type'] || 'application/json',
    });
    proxyRes.pipe(res);
  });
  proxy.on('error', () => {
    res.writeHead(502, CORS_HEADERS);
    res.end('Bad Gateway');
  });
  proxy.end();
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('TMDB 代理已启动: http://0.0.0.0:' + PORT + '/tmdb');
});
```

---

## 第三步：确认 Node.js 能用

在 CMD 里输入（还是在 `C:\tmdb-proxy` 目录下）：

```cmd
node -v
```

如果显示类似 `v18.x.x` 或 `v20.x.x` 就说明 Node 已装好。  
如果提示“不是内部或外部命令”，说明 Node 没装好或没加入环境变量，需要先正确安装 Node.js 再继续。

---

## 第四步：启动代理

在 CMD 里输入：

```cmd
node server.js
```

看到一行：**TMDB 代理已启动: http://0.0.0.0:3199/tmdb** 就说明运行成功了。

**不要关这个 CMD 窗口**，关掉代理就停了。先保持开着，去配扩展和防火墙。

---

## 第五步：放行服务器防火墙端口（重要）

否则你电脑访问不到服务器的 3199 端口。

1. 按 `Win + R`，输入 `wf.msc` 回车，打开 **高级安全 Windows 防火墙**。
2. 左侧点 **入站规则** → 右侧点 **新建规则**。
3. 选 **端口** → 下一步。
4. 选 **TCP**，下面选“特定本地端口”，填 **3199** → 下一步。
5. 选 **允许连接** → 下一步。
6. 三个勾都选上（域、专用、公用）→ 下一步。
7. 名称填 **TMDB代理3199** → 完成。

---

## 第六步：记下服务器的公网 IP

- 在云服务商控制台（阿里云/腾讯云/AWS 等）里看你这台 Windows 服务器的 **公网 IP**。
- 记下来，例如：`43.123.45.67`。

---

## 第七步：在扩展里填代理地址

1. 打开 Chrome，打开你的 **观影助手** 扩展的 **影视库** 页面。
2. 点 **设置**。
3. 找到 **TMDB 代理 URL**，填（把 IP 换成你自己的）：

   ```
   http://你的服务器公网IP:3199/tmdb
   ```

   例如：`http://154.21.200.155:3199/tmdb`  
   **不要**在末尾加 `/`。
4. **TMDB API Key** 填你在 themoviedb.org 申请的 Key。
5. **元数据提供方** 选 **仅 TMDB**（或 **混合**）。
6. 点 **保存**。

---

## 第八步：测试是否走通

1. 在扩展设置里点 **测试 TMDB 连接**。
2. 若提示成功，说明浏览器 → 你的服务器 → TMDB 这条链路是通的，可以点 **TMDB 匹配** 用代理拉取元数据。

若失败：  
- 确认 CMD 里 `node server.js` 还在跑、没关窗口。  
- 确认防火墙 3199 已放行。  
- 确认填的 IP 是这台 Windows 服务器的 **公网 IP**，且没写错。

---

## 常见问题：CORS 报错（Access-Control-Allow-Origin）

**现象**：扩展里点 TMDB 匹配时，控制台报错：

```text
Access to fetch at 'http://你的IP:3199/tmdb/...' from origin 'chrome-extension://...'
has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

**原因**：浏览器要求“跨域”请求时，**代理服务器必须在响应里带上 CORS 头**，否则会拦截。  
若你部署时代码里没有 CORS，或没有处理浏览器的 **OPTIONS 预检请求**，就会报这个错。

**解决**：

1. 用本文 **第二步** 里**当前最新**的 `server.js` 代码覆盖服务器上的 `C:\tmdb-proxy\server.js`（新版本已包含 CORS 头，并处理 OPTIONS 请求）。
2. 在服务器上**关掉**正在运行的代理（关掉运行 `node server.js` 的 CMD 窗口或 `pm2 stop tmdb-proxy`），再重新运行一次：
   ```cmd
   cd C:\tmdb-proxy
   node server.js
   ```
3. 回到扩展里再试一次 TMDB 匹配。

---

## 让代理在后台一直运行（可选）

现在是一开 CMD 关掉代理就停。若希望服务器重启后也自动跑，可以二选一：

**方式 A：用“计划任务”开机自启（不用装别的）**

1. 把下面内容保存成 `C:\tmdb-proxy\启动代理.bat`（用记事本即可）：

```bat
cd /d C:\tmdb-proxy
node server.js
pause
```

2. `Win + R` 输入 `taskschd.msc` 打开 **任务计划程序**。  
3. 右侧 **创建基本任务**：名称填 **TMDB代理**，下一步。  
4. 触发器选 **计算机启动时**，下一步。  
5. 操作选 **启动程序**，程序填 `C:\tmdb-proxy\启动代理.bat`，下一步，完成。  
6. 在任务列表里找到 **TMDB代理**，右键 **属性** → **常规** → 勾选 **使用最高权限运行**（可选），确定。  
7. 下次重启服务器后，可手动运行一次这个任务测试；若希望一开机就静默运行，可在该任务的“操作”里把“启动程序”改为 `node`，参数填 `C:\tmdb-proxy\server.js`，起始于填 `C:\tmdb-proxy`（这样没有黑窗口）。

**方式 B：用 PM2（需先装 Node，适合会一点命令行的）**

在 CMD 里（先关掉正在跑的 `node server.js`）：

```cmd
npm install -g pm2
cd C:\tmdb-proxy
pm2 start server.js --name tmdb-proxy
pm2 save
pm2 startup
```

按提示执行即可。以后可用 `pm2 status` 查看、`pm2 restart tmdb-proxy` 重启。

---

## 小结

| 步骤 | 做什么 |
|-----|--------|
| 1 | 建文件夹 `C:\tmdb-proxy` |
| 2 | 新建 `server.js`，粘贴上面的代理代码并保存 |
| 3 | 确认 `node -v` 有版本号 |
| 4 | 运行 `node server.js`，保持窗口不关 |
| 5 | 防火墙放行 TCP 3199 |
| 6 | 记下服务器公网 IP |
| 7 | 扩展里填 `http://公网IP:3199/tmdb` 和 API Key，保存 |
| 8 | 点“测试 TMDB 连接”通过后即可用 TMDB 匹配 |

完成以上步骤后，你的扩展就会通过香港 Windows 服务器访问 TMDB，准确率和完整度会比纯 AI 补全高很多。
