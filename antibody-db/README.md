# 抗体序列查重库（Antibody sequence database）

把抗体序列**查重后入库**：一个本地 JSON 数据库、一次粘贴、一套明确的规则。

- **面板**：左侧栏「抗体查重库」图标 → 主区域工作台。粘贴序列 → 查重 → 入库；表格支持搜索、项目/布局筛选、导出 FASTA/TSV/CSV/JSON；点开任意记录可看完整序列、改名称/注释/备注、删除。
- **工具**：对话里用 `antibody_db` 完成同样的操作（`check` / `import` / `search` / `list` / `get` / `update` / `remove` / `stats` / `export`），适合批量处理文件。
- **存储**：单个 JSON 文件，默认 `%DSH_HOME%\antibody-db\antibody-db.json`。写入走「临时文件 + rename」，并保留一份 `.bak`。数据只在本机。

## 一条记录是什么

| 字段 | 含义 |
| --- | --- |
| `id` | `AB-000001` 形式的永久编号，单调递增、删除后不复用 |
| `name` | 名称（FASTA 标题、表格 name 列，或 `Row N` / `Line N`） |
| `layout` | 链布局：`H+L`、`H`、`L`、`H+L+M+N` 等（按 H→L→M→N 排序） |
| `chains` | 每条链的 `label`、`seq`、`length` |
| `seqType` | `aa` 或 `nt` |
| `key` | 完全重复判定用的规范化键：各链序列排序后拼接，**不含链标签** |
| `hash` | `key` 的 SHA-256 前 16 位，便于外部对齐 |
| `tags` / `notes` | 注释与备注（可编辑元数据） |
| `source.label` | 项目名（入库时指定，决定「项目」列与筛选） |
| `source.batch` / `history` / `seen` | 导入批次、提交历史、被提交次数 |

序列本身**不可修改**：只有名称、注释、备注、项目能改，避免已有实验记录被悄悄替换。

## 输入格式

1. **FASTA**：`>名称.H`、`>名称_L`、`>名称.M`、`>名称_N`、`>名称|VH`、`>名称 heavy` 都能识别链后缀；**同名**的多条链自动合成一条抗体记录（最多 H、L、M、N 四条）。无法识别的后缀（例如 `NP_000517.2` 的点号）会留在名称里。
2. **表格（TSV/CSV）**：首行表头，列名大小写不敏感。识别 `name/id/克隆/名称`、`H/HC/VH/heavy/重链`、`L/LC/VL/light/轻链`、`M/m/重链2`、`N/n/轻链2`、`sequence/aa/序列`、`tags/标签/注释`、`notes/备注`、`source/project/来源/项目/批次`。一行一条抗体；只有 `sequence` 列时按单链处理。空单元格直接跳过，所以一条记录可以只填其中几列。
   - **单元格内换行**：用双引号包裹的字段可以跨多个物理行（Excel 导出带换行的单元格就是这种格式），字段里的换行、分隔符和 `""` 转义都保留为该单元格内容，整段仍算**一条**记录。
3. **纯序列**：每行一条，自动命名 `Line N`，按单链（H）入库。

同一条抗体里重复出现同一种链（例如两个 `>X.H`）会记为无效记录，不会拼接成一条。

### 多链记录（H/L/M/N）

一条记录最多四链：H、L、M、N，布局按 H→L→M→N 排序，例如 `H+L+M+N`。典型场景是双特异抗体：两条重链记作 H、M，两条轻链记作 L、N。

- FASTA 用同名标题拼一条记录：`>X.H`、`>X.L`、`>X.M`、`>X.N`；表格则填 H、L、M、N 四列（空的列自动跳过）。
- 完全重复按序列组合判定（链标签不参与）：任一序列不同就是不同记录；链数不同也不会被当成重复。
- 导出 TSV/CSV 固定包含 H、L、M、N 四列；FASTA 每条链输出一个 `>ID_链` 记录；界面中的「链」列直接显示 `H+L+M+N`。

## 规范化

- 转大写；去掉空白、数字和 `.` `_` `-` `:` 分隔符；去掉末尾的终止符 `*`。
- 序列中间出现 `*`、出现字母以外的字符 → 整条无效。
- 全部由 `ACGTUNRYKMSWBDHV` 组成且长度 ≥ 180 → 判为核苷酸（`nt`），否则按氨基酸处理。
- 同一条记录里混有核苷酸链和氨基酸链 → 无效。

## 查重规则（完全匹配）

判定只有一条：**各链序列完全相同才算重复**。链标签（H/L/M/N）只是人工注释，不参与判定；任何一个氨基酸不同、任何一条序列不同、链数不同，都是新记录；不做相似度比对。

- **顺序与标签都不影响结果**：匹配键由各链序列排序后拼成，FASTA/表格里链的先后、表格列的顺序、链写成 `H` 还是 `M` 都不影响判定（同一组序列标成 H+L 或 M+N 视为同一条记录）。
- **重复处理**：默认 `merge`（出现次数 +1、注释取并集、补齐空名称与空备注，并记录本批项目与批次）；可配成 `skip`（只报告不改动）。
- **严格模式**：出现无效序列，或与库中完全重复的记录 → 整批不写入（粘贴内部的重复不拦截）。
- **批内去重**：同一次粘贴里先出现的照常判定，后出现的重复项标记为「批内重复」并跳过。
- **性能**：每条记录只做两次哈希查找（库内键、本批已见键），导入耗时与库大小基本无关。

## 入库规则

- 长度：氨基酸每条链 ≥ 60（`minLength`），整条记录 ≤ 3000（`maxLength`）；核苷酸每条链 ≥ 180（`minNtLength`），整条 ≤ 9000（`maxNtLength`）。
- 模糊残基：`X/B/Z/J/O/U` 占比超过 10%（`maxAmbiguous`）→ 警告，但**不拦截**。
- 每次导入写一条批次记录（保留最近 200 条），严格模式被拦截时不写任何内容、不产生批次。
- 删除是直接删除记录；磁盘上的 `.bak` 保留上一版数据库，可手动恢复。
- 每次删除会写一条**删除日志**：编号、名称、布局、链数与各链长度、删除时间（**不保存序列**），保留最近 200 条。面板左栏「最近删除」和工具 `stats` 都能看到，方便解释编号为什么出现空号。编号仍然不会复用。

## 快照与时光机

- **自动快照**：每次写入数据库之前，插件会把当前版本复制到 `antibody-db/backups/db-<时间>-<随机>.json`，保留最近 **10** 份；`.bak` 仍然保留上一次写入前的副本。
- **时光机**：面板顶部「时光机」按钮列出所有快照（状态时间、记录数、文件大小）。点「回滚」→「确认回滚」即把数据库恢复到该快照。
- **回滚本身也可回滚**：恢复前会把当前版本也存成一份新快照，所以误回滚还能再回到原状态。
- **回滚有审计**：每次回滚写一条 `restores` 记录（时间 + 来源快照名），面板左栏「最近回滚」和工具 `stats` 都能看到。
- 快照是完整数据库副本，回滚会连同导入批次、删除日志、回滚日志一起回退到该时刻。
- 快照只在**写入时**产生；只读操作（查重预览、查看、导出）不会生成快照。

## 配置

插件行的 `config`（插件页可改，或写进你自己的 patch 层）：

```yaml
- insert:
    - id: antibody-db
      name: 'dsh-antibody-db'
      config:
        dbPath: 'antibody-db/antibody-db.json'   # 相对 $DSH_HOME，或绝对路径
        onDuplicate: merge                        # merge | skip
        minLength: 60
        maxLength: 3000
        minNtLength: 180
        maxNtLength: 9000
        maxAmbiguous: 0.1
```

`dbPath` 默认为 `$DSH_HOME/antibody-db/antibody-db.json`。

## 工具用法

```
antibody_db action=check  path=designs_round2.fasta
antibody_db action=import path=designs_round2.fasta source=round-2
antibody_db action=import content=">X.H\nQVQL…" strict=true
antibody_db action=search query=GPC3
antibody_db action=stats
antibody_db action=export exportFormat=tsv tag=GPC3 outPath=exports/gpc3.tsv
```

`check` 只报告不写库；`import` 先查重再按规则写库，返回新增/合并/跳过/无效的数量和编号。

## 面板

- 左侧「序列输入」：粘贴 FASTA/表格/纯序列，选项目与格式（默认自动），可开「严格模式」。
- 「查重」只预览，「查重并入库」才写库；右侧上方显示待入库预览（新增 / 完全重复 / 批内重复 / 无效，以及 ⚠ 提示），重复项会同时给出对应的已有编号与名称（批内重复给出本次粘贴第几条及其名称），可「按规则入库」或「取消」。改动任何输入都会让预览失效，避免按旧预览写入新内容。
- 入库后右侧回到记录表（新记录排在顶部并高亮），可按编号/名称/注释搜索，按项目（下拉）和布局筛选，导出的范围与当前筛选一致；工具端的 `search` 还支持按序列片段（≥5 个残基）查找。
- 详情弹层可复制单链序列、改名称/注释/备注/项目、删除记录。
- 导出按当前项目/布局筛选，输出 FASTA、TSV、CSV 或完整 JSON（TSV/CSV 的表头为 `comments`、`project`，可直接重新导入）。

## 文件结构

```
antibody-db/
├── package.json          # dsh.bundle.patch / dsh.client 声明
├── cordis.patch.yml      # 插件行
├── index.js              # Host 半边：antibody_db 工具 + /antibody-db/api 路由
├── client.js             # 由 scripts/build.mjs 生成，请勿手改
├── src/core.js           # 解析、规范化、完全匹配查重（纯函数）
├── src/store.js          # JSON 存储、原子写入、备份、id 分配
├── src/service.js        # 查重/入库/搜索/导出等操作
├── src/ui.js             # React 面板
├── locale/{en,zh}.json   # 插件页标题、描述、详情文档
├── docs/                 # 详情页图片
├── icon.svg
├── scripts/build.mjs     # 生成 client.js
├── scripts/render-smoke.mjs
└── test/                 # core / store / service 单元测试
```

## 构建与测试

```powershell
$node = "C:\Users\Lenovo\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
& $node scripts\build.mjs
& $node scripts\render-smoke.mjs
& $node --test test\core.test.mjs test\store.test.mjs test\service.test.mjs
```

## 隐私与限制

- 全部在本机完成：没有网络请求，序列写入上述 JSON 文件；浏览器端还会保存一份草稿到 `localStorage`（刷新后仍在，入库成功后清空，可随时用「清空」删除）。删除插件不会删除数据库文件。
- 面板一次性加载全部记录摘要，搜索与筛选在浏览器内完成；表格默认渲染前 200 行，「显示更多」继续加载。删除只能逐条（详情弹层内），不提供按批次回滚；需要撤销时可用数据库旁的 `.bak`。
- 面向个人使用：几百到几千条记录时搜索即时完成；查重是完全匹配，每条记录只需两次哈希查找，导入耗时与库大小基本无关（本机实测 1 万条新增 0.30 s、1 万条重复合并 0.45 s，含写入 2.5 MB JSON 文件）。
- 面板与工具共用同一套规则；面板不可用时（例如没重启 Harness）工具仍然可用。面板崩溃时会把堆栈 POST 到 `/antibody-db/api/log`（内存保留最近 20 条，可用 GET 读取），不写磁盘。
