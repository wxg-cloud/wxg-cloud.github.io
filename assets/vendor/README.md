# 浏览器文档解析依赖

固定并随站点分发以下库，转换页面不依赖运行时 CDN。

| 库 | 版本 | 来源 | 许可证 |
| --- | --- | --- | --- |
| docx-preview | 0.4.1 | https://www.npmjs.com/package/docx-preview | Apache-2.0，见 docx-preview.LICENSE |
| JSZip | 3.10.2 | https://www.npmjs.com/package/jszip | MIT 或 GPLv3，本项目使用 MIT，见 jszip.LICENSE |

`converter.js` 的解压体积检查使用固定版本 JSZip 的 ZIP 元数据（`_data.uncompressedSize`），升级时须重新验证。
