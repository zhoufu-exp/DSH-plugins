# 蛋白质理化性质（Protein properties）

在侧边栏打开「理化性质」面板，粘贴序列即可实时得到 **ID、Num_AA、MW、PI、Abs (Non-Reduced)、Abs (Reduced)** 六列表格。全部计算在浏览器内完成，序列不会上传。

## 使用

- **FASTA（上方输入框）**：每条 `>` 记录算一个分子（单链）。折行、空行自动拼接；以 `#` 开头的注释行（以及序列行末尾的 `# …`）会自动忽略。
- **TSV（下方输入框）**：一行一个分子，列顺序为 `注释 / ID / H / L / M / N`。H、L、M、N 各是一条链，空单元格表示该分子没有这条链；注释列只作备注，不参与计算。表头也识别 `Comment / ID / H / L / M / N`，并兼容 `ID / Chain / Sequence` 长表。
- **复制表格**：把五列表格以 TSV 放进剪贴板，可直接粘贴进 Excel。
- **下载 CSV**：UTF-8 BOM 的 `.csv`，包含全部行。
- 输入保存在浏览器 `localStorage`，刷新后仍在；「载入示例」和「清空」在已有内容时需要二次确认。示例包含 Ubiquitin、Lysozyme，以及一条 Nirsevimab 的 H+L 双链抗体。

## 指标定义

| 列 | 含义 |
| --- | --- |
| `ID` | FASTA 记录的编号，或 TSV 中的分子 ID |
| `Num_AA` | 氨基酸残基数；多链分子为各链之和 |
| `MW` | 平均分子量（Da）；多链分子为各链之和 |
| `PI` | 理论等电点（Bjellqvist pK 常数，二分法求解净电荷为零的 pH） |
| `Abs (Non-Reduced)` | 0.1 %（1 g/L）溶液的 A280，假设 Cys 全部形成二硫键：`(5500·W + 1490·Y + 125·⌊C/2⌋) / MW` |
| `Abs (Reduced)` | 0.1 %（1 g/L）溶液的 A280，假设 Cys 全部还原：`(5500·W + 1490·Y) / MW` |

多链分子按「非共价复合物」处理：每条链保留自己的 N 端与 C 端 pK，MW 与 Num_AA 为各链求和，pI 是使**所有链净电荷之和为零**的 pH。这样不会因为把链首尾拼接而凭空少掉一个水分子或丢掉链末端。`Abs (Non-Reduced)` 的二硫键数按整个分子的 Cys 总数取半（`⌊ΣC/2⌋`），因此也能覆盖链间二硫键。

计算常数与算法与 Biopython 1.88 `Bio.SeqUtils.ProtParam` / `Bio.SeqUtils.IsoelectricPoint` 对齐，测试里保存了 Biopython 生成的单链与多链参考值（`test/reference.json`）。

## 限制

- 仅支持标准 20 种氨基酸；`U`（硒代半胱氨酸）与 `O`（吡咯赖氨酸）计入分子量，但不参与 pI/Abs；`B、Z、J、X` 等简并/非标准字母会让该行显示「—」并在提示中列出，不会静默改变分子。
- 序列文本中的空白、`*` 终止符、`-/.` 间隔符与数字会被自动移除并提示。
- 输入与输出均在本机；面板不发送网络请求。

## 构建与测试

```powershell
$node = "C:\Users\Lenovo\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
& $node scripts\build.mjs
& $node --check client.js
& $node --test test\protparam.test.mjs
```

`src/protparam.js` 是纯函数核心（Node 直接测试），`src/ui.js` 是 React 面板，`client.js` 由 `scripts/build.mjs` 生成、请勿手改。`test/reference.py` 用 Biopython 重新生成参考值，仅在需要更新基准时运行。

## 参考

- Biopython ProtParam: https://biopython.org/wiki/ProtParam
- Bjellqvist, B. et al. *Electrophoresis* 1993, 14, 1023–1031; 1994, 15, 529–539.
- Pace, C. N. et al. *Protein Sci.* 1995, 4, 2411–2423（280 nm 消光系数）.
