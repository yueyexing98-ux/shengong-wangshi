# 运行与迁移

## 从旧版或其他设备迁移

1. 在原来的浏览器打开老站并进入对局，点「设置 → 开发者 → 导出存档」，保留下载的 JSON。结局页也能导出。
2. 用常用浏览器打开新站。如已有本地进度，先备份。点「设置 → 读档」，选择刚才的 JSON。导入会覆盖当前进度并重置撤回记录。
3. 核对角色、周次和地点。密钥、模型配置、自定义文风和本机世界书编辑不会随游戏存档迁移，请单独保存需要的内容。旧版内置文风不可用时回到基础叙事。

站点间不自动同步。Discord 内置浏览器、无痕窗口和外部浏览器可能各自保存独立进度。清除站点数据或关闭无痕窗口可能导致丢档。

## 直接部署

从 Releases 取 `shengong-web.zip`，按同一版本的 `SHA256SUMS.txt` 校验，解压后将包含 index.html 的整个目录放到静态服务器。无需 Node 后端或作者密钥。

在安装了 Python 3 的电脑上也可以在解压目录运行 `python -m http.server 8080 --bind 127.0.0.1`，打开 <http://127.0.0.1:8080/>。Windows 可把 python 换成 py。请通过 HTTP 服务访问，直接双击 HTML 可能无法加载模块。

## 从源代码构建

使用 Node.js 24 和 npm，在项目根目录执行

```sh
npm ci
npm test
npm run build
npm run preview
```

根据终端显示的地址访问。开发使用 `npm run dev`。常规构建使用相对路径，可以把 dist 复制到不同目录。

GitHub Pages 使用仓库名 shengong-wangshi，在 Settings → Pages 选择 GitHub Actions。主分支测试通过后部署。运行 `npm run build:pages` 和 `npm run test:browser` 可本地复核 Pages 子目录，浏览器测试需安装 Chrome。发版时对已验证的同一提交推送 v 开头的版本标签，由工作流生成可独立部署的 ZIP 和校验文件。

## 模型连接

在「设置 → 模型连接」填入服务的 API 基础地址、模型 ID 与自己的密钥，测试连接后再开始。服务须支持兼容的聊天协议和浏览器跨域访问。HTTPS 网页可能无法直连 HTTP 服务。使用本地模型时，localhost 指当前游玩设备。不要把密钥写进源码或部署环境变量。
