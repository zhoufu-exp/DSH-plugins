# 序列转表格（Sequence table converter）

把「`#` 注释 + `>ID.链` 标题 + 序列行」的文本转成 Excel 表格：**注释、ID、H、L、M、N** 六列，一行一个构建体。

- `src/parse.js` — 解析与表格/TSV/CSV 生成（纯函数，有单元测试）。
- `src/xlsx.js` — 无依赖的 `.xlsx` 写入器（存储式 ZIP + OOXML 部件，单元格为 inlineStr、文本格式、冻结表头、自动筛选）。
- `src/ui.js` — React 面板：左侧输入框，右侧表格，复制 / 下载 Excel / 下载 CSV，序列详情弹层。
- `client.js` — 由 `scripts/build.mjs` 生成，请勿手改。
- `index.js` — Host 半边为空：转换全部在浏览器内完成，没有路由、工具或服务。

## 使用

侧栏点击表格图标打开面板，左侧粘贴文本，右侧即时生成表格：

- **复制表格**：把 TSV 放进剪贴板（表头 + 全部行，可直接粘贴进 Excel）。
- **下载 Excel**：在浏览器内生成 `.xlsx`（表头加粗、首行冻结、自动筛选、文本格式；工作表名与表头跟随界面语言）。
- **下载 CSV**：UTF-8 BOM 的 `.csv`。
- **点击任一序列单元格**：弹层显示该链完整序列与长度，并可单独复制（预览列只显示前 28 个残基）。
- 文件名可改；输入保存在浏览器本地存储，刷新后仍在。
- 「载入示例」与「清空」在已有内容时都需要二次确认。

## 解析规则

- `#` 开头 → 新构建体，注释取 `#` 之后的内容（保留中间空格）。
- `>ID.链` → 新链；链后缀大小写不敏感，只认 1–4 位字母数字且以字母开头，避免把 `NP_000517.2` 这类编号当成链。
- 其后所有非空行都归入该链，空行与折行自动拼接。
- H/L/M/N 之外的链型（如 `VH`）作附加列输出（提示为一般信息，不是错误）；无后缀标题进入「未标注」列。
- 非字母字符与终止符 `*` 会被去除；同编号链型重复时按顺序拼接。
- 提示会列出：编号不一致、编号重复、缺链、无标注标题、孤立序列行，以及 B/Z/X/U/J/O 这类简并残基（按原样保留）。

## 构建与测试

```powershell
$node = "C:\Users\Lenovo\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
& $node scripts\build.mjs
& $node scripts\smoke.mjs
& $node scripts\render-smoke.mjs
& $node test\parse.test.mjs
& $node test\xlsx.test.mjs
```

`render-smoke.mjs` 会真正按下「复制表格」「下载 Excel」「下载 CSV」，检查剪贴板拿到的 TSV、下载工作簿的字节与文件名，并渲染序列详情弹层；工作簿写到 `test/.out/` 供 openpyxl 复核。

## 隐私

转换在本机浏览器内完成，不上传、不联网。粘贴内容保存在浏览器 `localStorage`（刷新后可继续，可随时清空）；只有点击下载时浏览器才会生成文件。
