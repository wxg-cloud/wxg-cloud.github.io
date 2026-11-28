# 我的工具箱

纯静态的 Skill、工具、软件、网站、资源与 AI福利目录。首页直接提供搜索、分类和卡片列表，每个条目都有独立详情页。

## 本地预览

需要 Node.js 18 或更高版本，不需要安装依赖。

```sh
node scripts/build.mjs
node scripts/check.mjs
node scripts/serve.mjs
```

浏览器打开 `http://127.0.0.1:4173`。设置 `TOOLBOX_PORT` 可以调整端口。

## 维护内容

编辑 `content/catalog.mjs` 中的 `items`，然后重新执行 `node scripts/build.mjs`。首页与详情页由该脚本生成，生成后的 HTML 一起提交即可。

- `slug`：唯一英文地址，仅使用小写字母、数字和短横线。
- `name`、`description`：名称和一句话用途。
- `category`：`skill`、`tool`、`software`、`website`、`resource` 或 `ai-benefits`（AI福利）。
- `icon`：图标名称，见 `scripts/icons.mjs`。
- `color`：`sage`、`lavender`、`mint`、`peach`、`rose`、`blue` 或 `gold`。
- `tags`、`keywords`：标签与额外搜索关键词。
- `environment`、`features`、`steps`、`notes`：详情页正文。
- `example`：可选的示例指令，提供复制按钮。
- `installCommand`：可选的实际安装命令，提供独立复制按钮；没有时不展示安装区域。
- `url`、`action`：可选的 HTTPS 入口及按钮文字，例如「前往官网」「下载软件」。未填写时不展示入口。
- `local`：仅用于本仓库 `demos/名称/` 下的本地页面。

目录目前收录 Word 转 PDF、地月系三维模型，以及阿里云百炼学生抵扣券福利。只添加实际可用的内容。移除条目时，删除对应的 `items/slug/` 目录，避免保留旧地址。

## 页面与交互

- 首页：`index.html`。
- 独立详情：`items/slug/index.html`。
- 自定义错误页面：`404.html`。
- 原地月模型：`demos/earth-moon/index.html`，原内容完整保留。
- 搜索名称、简介、分类、标签与关键词，空格分隔的关键词共同匹配。
- 分类、搜索、排序同步到 URL；返回列表保留筛选条件。
- `/` 聚焦搜索框，`Esc` 清空搜索；支持空结果状态。
- 浅色 / 深色模式在当前浏览器保存。
- JavaScript 不可用时，首页仍展示全部卡片，详情页正文及普通链接可用。

## GitHub Pages

生成后的文件可以直接作为静态站点托管，无后端与运行时构建依赖。保留 `CNAME` 中的原域名 `wxg.loc.cc`。`404.html` 使用根路径资源，面向当前用户站点或自定义域名部署。

更新 `main` 分支并使用仓库既有 Pages 配置发布即可。原地月模型仍依赖外部 CDN，新的工具箱页面不加载第三方字体、脚本或图片。

## 搜索引擎

`content/site.mjs` 保存正式域名与 Google Search Console 验证标记。构建时自动为首页、条目详情和本地工具设置规范网址，为首页加入 Google HTML 验证标记，并生成 `sitemap.xml` 与 `robots.txt`。404 页面使用 `noindex`，不列入站点地图。筛选、搜索和排序参数统一指向无参数的首页规范网址。

上线后，在 Search Console 的 `https://wxg.loc.cc/` 网址前缀资源中点击「验证」，然后提交 `https://wxg.loc.cc/sitemap.xml`。验证标记需要长期保留。新增条目并重新构建后，站点地图自动更新；已存在的工具源码只更新标记区块内的搜索元信息。

## Word 转 PDF

「工具」分类已收录 Word 转 PDF，页面位于 `demos/word-to-pdf/`。支持拖入或选择单个 `.docx`（最大 20 MB），本地预览后点击「导出 PDF」，在浏览器打印窗口选择「另存为 PDF」或「Microsoft Print to PDF」。建议关闭打印页眉页脚，核对纸张尺寸与分页。

文档不上传、不保存到浏览器存储。解析库与许可证随站点放在 `assets/vendor/`，预览使用禁止脚本和网络访问的独立框架。解压总量限 100 MB、文件条目限 2000 个。

旧版 `.doc` 请先在 Word / WPS 中另存为 `.docx`。浏览器排版无法保证与 Word 完全一致，复杂公式、浮动对象、批注或修订请用原软件导出 PDF。导出调用浏览器原生打印，手机上的保存方式取决于系统。

制表符会按文档中的制表位计算实际宽度，保留表单填写线、点状引导线及样式中继承的制表位。尺寸在预览缩放前计算，打印时使用相同的物理宽度。

安装可选的 Playwright 开发依赖后，可执行 `npm run test:word-layout` 验证制表位回归。也可设置 `PLAYWRIGHT_MODULE` 指向已有 Playwright 模块、`TOOLBOX_BROWSER` 指向 Chromium / Edge 可执行文件。测试使用内存中生成的通用文档，不包含用户文件，输出保存在被忽略的 `.artifacts/word-layout-test/`。
