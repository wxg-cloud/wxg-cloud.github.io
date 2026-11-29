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

## 内容管理后台

后台入口为 `/admin/`，也可以从网站底部点击「内容管理」。支持新增、修改、删除、复制内容、调整首页顺序、搜索、JSON 导入导出，以及浏览器草稿恢复。六种分类均可管理，详情区块可以自由改标题、编辑正文、选择格式、添加、隐藏、移除与排序。

### 自由编辑详情内容

选择一项内容，在「详情内容 · 自由编辑」中操作：

- 「功能用途」「使用方法」「领取条件」等都只是默认标题，可以在「区块标题」中改成自己的名称。
- 区块的标题和正文都不是必填。标题留空时只显示正文；正文留空时整个区块及其目录链接都不显示。
- 不需要的区块可以移除，或取消「在详情页显示此区块」暂时隐藏；也可用上下箭头调整顺序。
- 点击「添加内容区块」，可以选择常用模板，也可以创建自己的栏目。每个区块可选普通文字、项目列表、编号步骤或可复制代码格式。
- 可以删除全部详情区块，只保留名称、简介和入口。保存后，网页正文及右侧目录同步更新。

现有内容与旧 JSON 备份仍可读取，不需要重新输入。旧字段在首次编辑详情区块后由 `sections` 列表接管；即使 `sections` 为空，也不会重新显示旧字段中的内容。

### 在本机使用（无需令牌）

Windows 可直接双击项目中的「启动后台.cmd」。也可以在项目目录打开终端，运行：

```sh
node scripts/serve.mjs
```

打开 `http://127.0.0.1:4173/admin/`，选择内容编辑或点击「新增」，完成后点击右上角「保存全部修改」。保存会更新 `content/catalog.json`，并立即生成首页、详情页、站点地图和相关本地工具的搜索元信息。点击「查看网站」预览。

本地保存只修改当前电脑的项目文件。要同步线上，请将修改提交并推送到发布分支。也可运行 `npm run admin` 启动同一个服务（环境中需要 npm）。

本地服务仅监听 `127.0.0.1`，带有 Host / Origin 校验、CSRF 校验、请求大小限制、内容校验与版本冲突检测，不应通过隧道或反向代理向公网开放。写入前准备所有生成文件，单文件使用临时文件替换，发生写入失败时恢复原内容。

### 在线使用（GitHub 授权）

先将本次后台代码与生成页面提交并推送到站点发布分支；部署完成后，访问自己网站的 `/admin/`。网页托管继续使用现有 GitHub Pages 配置，无需新增数据库或服务器。

1. 在 GitHub 设置中创建 **Fine-grained personal access token**，设置过期时间，仅选择此网站仓库，赋予 **Contents: Read and write** 权限。组织仓库可能还需要组织管理员批准。
2. 在后台填写仓库名、发布分支和令牌。默认仓库为 `wxg-cloud/wxg-cloud.github.io`，分支为 `main`。请确认与仓库实际的 Pages 发布来源一致。
3. 连接后编辑内容，点击「保存并发布」。后台会将 JSON 与所有生成页面放在同一条 Git 提交里，删除或更改地址时同时移除旧详情页，然后交给仓库既有 Pages 流程发布。
4. 保存成功表示 GitHub 分支已更新，**不代表线上部署已经完成**。稍后检查网站；发布失败时查看仓库 Pages / Actions 状态。分支保护要求 PR 时直接写入会失败，后台会保留修改供导出，不会强制更新分支。

令牌只放在当前页面内存中，不写入仓库、导出文件、localStorage 或 sessionStorage。刷新或断开后需重新连接。不要把令牌发给别人，不要写入代码。后台网页本身可以公开访问，写入权限由 GitHub 验证；没有仓库写入权限的访问者无法保存。

内容草稿可保存在当前浏览器的 localStorage 中，导出备份不包含令牌。请避免在共用电脑上保留草稿。如果发现版本冲突，先导出当前修改，再载入最新内容进行核对。不要直接导入旧备份覆盖其他人的新内容。

### 数据文件与检查

内容现在统一存放在 `content/catalog.json`；`content/catalog.mjs` 为现有脚本保留兼容导出。分类在 `content/categories.mjs`，字段校验在 `content/schema.mjs`。也可手动编辑 JSON，然后运行：

```sh
node scripts/build.mjs
node scripts/check.mjs
node --test scripts/test-admin.mjs
```

后台界面和本地服务不需要安装依赖。可选浏览器回归测试为 `node scripts/test-admin-ui.mjs`，与 Word 排版测试一样支持 `PLAYWRIGHT_MODULE` 和 `TOOLBOX_BROWSER` 环境变量；测试在隔离副本中增改内容，不会改动真实目录数据。

## 维护内容

编辑内容后，首页与详情页由构建脚本生成，生成后的 HTML 一起提交即可。

- `slug`：唯一英文地址，仅使用小写字母、数字和短横线。
- `name`、`description`：名称和一句话用途。
- `category`：`skill`、`tool`、`software`、`website`、`resource` 或 `ai-benefits`（AI福利）。
- `icon`：图标名称，见 `scripts/icons.mjs`。
- `color`：`sage`、`lavender`、`mint`、`peach`、`rose`、`blue` 或 `gold`。
- `tags`、`keywords`：标签与额外搜索关键词。
- `environment`、`features`、`steps`、`notes`：详情页正文。
- `sections`：可选的自定义详情区块列表；存在时优先于旧详情字段。每项含 `id`、`title`、`type`、`content` 和可选的 `hidden`。`title`、`content` 可为空，类型为 `text`、`list`、`steps` 或 `code`，最多 30 个区块。
- `example`：可选的示例指令，提供复制按钮。
- `installCommand`：可选的实际安装命令，提供独立复制按钮；没有时不展示安装区域。
- `url`、`action`：可选的 HTTPS 入口及按钮文字，例如「前往官网」「下载软件」。未填写时不展示入口。
- `local`：仅用于本仓库 `demos/名称/` 下的本地页面。

目录目前收录 Word 转 PDF、地月系三维模型，以及阿里云百炼学生抵扣券福利。只添加实际可用的内容。移除条目后，后台和构建脚本会清理对应的旧详情页；原 `demos/` 工具源码保留。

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
