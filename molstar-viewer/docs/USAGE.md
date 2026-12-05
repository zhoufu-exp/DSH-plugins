# Mol* 分子查看器 · 使用指南

这个插件把官方 [Mol* Viewer](https://molstar.org/viewer/) 放进 DSH Web GUI 的右侧栏，支持按 PDB 编号 / AlphaFold 编号 / 结构文件网址查看结构，也支持用 **MolViewSpec 场景文件**由会话驱动选择、着色、表示、相机、标签与测量。

---

## 1. 打开查看器

三个入口，都会打开同一个右侧栏标签页：

1. **输入框工具行的分子图标按钮**（提交按钮左侧）。如果该会话已经开过查看器，点它会聚焦并展开那个标签页，不会重复打开。
2. **右侧栏的“添加标签页”控件** → 引导页里的 **分子查看器** 卡片。
3. 引导页也可能直接显示这个卡片（取决于当前注册的指导卡片数量）。

查看器标签页是 **会话级** 的；切换聊天标签页时它保持挂载，结构和相机不会丢。

---

## 2. 工具栏与状态

| 控件 | 作用 |
|---|---|
| **来源选择** | Scene (MVS) / PDB 编号 / AlphaFold / 结构文件网址 |
| **输入框** | 随来源变化：场景网址、4 位 PDB 编号、UniProt 编号、结构文件网址；回车（Enter）等同于点“加载” |
| **加载** | 按当前来源与输入加载结构或场景 |
| **自动刷新** | 仅场景模式出现；开启后每 2.5 秒检查场景文件是否变化并自动重载 |
| **示例芯片** | 1CRN / 4HHB / 6VXX / 1M4X / AFDB，点击即切到对应来源并加载 |
| **在 Mol* 中打开** | 在新浏览器标签页打开同一视图（外部场景为场景网址） |

加载中会显示遮罩；15 秒后提示较慢，30 秒后遮罩让位给“重新加载 / 在 Mol* 中打开”，避免永远挡住画面。

---

## 3. 四种来源

### 3.1 Scene (MVS) —— 会话驱动的默认方式

场景文件是插件目录下的 `scenes/scene.mvsj`，由 Host 以只读路由 `/molstar-scene/scene.mvsj` 提供给页面。

- 打开标签页时会自动读取并加载该场景，无需输入任何东西。
- 开启 **自动刷新** 时，编辑 `scenes/scene.mvsj` 后约 2.5 秒查看器自动重载。
- 输入框可以填任意公开的 `.mvsj` 网址，加载外部场景。
- **场景是声明式的**：它描述什么就显示什么，未列出的内容不会出现（例如不列水分子就不显示水）；每次重载会重置 Mol* 里的交互状态（点选、测量、相机微调）。

### 3.2 PDB 编号

输入 4 位编号（如 `9ntq`）→ 加载。结构由 Mol* 从 PDBe/PDB 镜像获取，无需场景文件，但不能用场景控制着色。

### 3.3 AlphaFold

输入 UniProt 编号（6 位或 10 位，如 `P69905`）→ 加载 AlphaFold DB 中的预测结构。

### 3.4 结构文件网址

输入 **公开可读、允许跨域（CORS）** 的结构文件地址（`.cif` / `.pdb` / `.gro` / `.sdf` / `.mol` / `.mol2` 等）。格式会按扩展名自动补充。下载或解析失败会在 Mol* 视图内提示。

---

## 4. 在会话里控制场景

直接说出你要的效果即可，例如：

- “只显示 A 链，其余隐藏”
- “把 35–315 染成蓝色”
- “给蛋白加分子表面，背景改成白色”
- “标出 A 链 100 号和 250 号残基的距离”
- “把镜头转到配体，加一个标签”
- “整体换成卡通，配体球棍，装配体模式”
- “做一个从全景推到配体的动画”

我会改写 `scenes/scene.mvsj`，查看器随后自动重载。你也可以自己编辑这个文件（JSON），保存后同样生效；关闭自动刷新时点“重新加载”即可。

> 注意：场景文件是 **所有会话共用** 的一份；改动会影响每个打开着查看器的会话。

### 当前场景（示例：9NTQ）

- 结构：`https://files.rcsb.org/download/9NTQ.cif`
- 链 A（Glypican-3）：卡通，整体绿色，**35–315 蓝色**（auth 编号）
- 链 B（纳米抗体）：卡通，灰色
- 配体 NAG：球棍，洋红色
- 背景：浅色；相机：由查看器自动取景

---

## 5. 场景能表达什么（速查）

| 能力 | 场景节点 |
|---|---|
| 选择 | `component` + `selector`（`polymer` / `protein` / `nucleic` / `ligand` / `ion` / `water` / `branched` / `coarse`，或 `auth_asym_id`、`label_asym_id`、`auth_seq_id`、残基区间、原子名等） |
| 表示 | `representation`：`cartoon`、`backbone`、`ball_and_stick`、`line`、`spacefill`、`carbohydrate`、`surface`、`putty` |
| 着色 | `color`（纯色，或对选择器局部上色）、`color_from_uri`（按注释/调色板） |
| 透明度 / 裁剪 | `opacity`、`clip` |
| 标签 / 提示 | `label`、`tooltip` |
| 测量 / 图元 | `primitives` + `primitive`（距离、角度、箭头、椭圆、网格、标签） |
| 相机 / 背景 | `camera`（target/position/up）、`canvas`（背景色） |
| 结构选项 | `structure` 的 `type`：`model` / `assembly` / `symmetry` / `symmetry_mates` |
| 动画 | MolViewSpec 快照序列 + 转场（需要生成专门的 `.mvsj`） |

完整节点与参数见 [MolViewSpec tree schema](https://molstar.org/mol-view-spec-docs/tree-schema/)。

---

## 6. 常见修改配方

**只显示某条链**

```json
{
  "kind": "component",
  "params": { "selector": { "auth_asym_id": "A" } },
  "children": [
    { "kind": "representation", "params": { "type": "cartoon" } }
  ]
}
```

**某段残基上色**（在表示的 `children` 里追加）

```json
{
  "kind": "color",
  "params": {
    "selector": { "auth_asym_id": "A", "beg_auth_seq_id": 35, "end_auth_seq_id": 315 },
    "color": "#3f7bd8"
  }
}
```

**加分子表面**

```json
{
  "kind": "representation",
  "params": { "type": "surface", "surface_type": "molecular" },
  "children": [{ "kind": "color", "params": { "color": "#a8c4e0" } }]
}
```

**聚焦配体**

```json
{
  "kind": "component",
  "params": { "selector": "ligand" },
  "children": [
    {
      "kind": "representation",
      "params": { "type": "ball_and_stick" },
      "children": [{ "kind": "color", "params": { "color": "#cc3399" } }]
    },
    { "kind": "focus", "params": { "radius_factor": 0.8 } }
  ]
}
```

**两点距离测量**

```json
{
  "kind": "primitives",
  "params": { "color": "#333333" },
  "children": [
    {
      "kind": "primitive",
      "params": {
        "kind": "distance_measurement",
        "start": { "auth_asym_id": "A", "auth_seq_id": 100 },
        "end": { "auth_asym_id": "A", "auth_seq_id": 250 }
      }
    }
  ]
}
```

**裁剪平面**（表示的子节点）

```json
{ "kind": "clip", "params": { "type": "plane", "point": [0, 0, 0], "normal": [0, 0, 1] } }
```

**背景色**

```json
{ "kind": "canvas", "params": { "background_color": "#ffffff" } }
```

---

## 7. 查看器内的手动操作（Mol* 自带）

- 旋转：左键拖动；平移：右键拖动；缩放：滚轮；平移/缩放也可用双指手势。
- 右键点击残基可居中聚焦；悬停高亮并在右下角显示链/残基信息。
- 右上角工具栏：重置视角、截图/状态导出、显隐控制面板、全屏、设置、选择模式。
- 左侧 **Controls** 面板：结构表示、测量、组件、密度、装配对称、导入、会话。
- 序列面板：按序列选择、定位残基。
- Movie：在会话/状态面板里用 Make Movie 导出视频（这一步需要手动操作，场景通道不能代劳）。

---

## 8. 故障排查

| 提示 | 原因 | 处理 |
|---|---|---|
| 输入框报“请输入 .mvsj 场景文件的 http(s) 网址” | 场景模式里填的不是网址（空值或结构编号） | 留空即使用内置场景；编号请切到 **PDB 编号** |
| “这看起来是结构编号，请把来源切换到 PDB 编号” | 在场景框填了 `9ntq` 之类 | 切换来源为 **PDB 编号** |
| “没有找到场景文件” | `scenes/scene.mvsj` 不存在 | 新建该文件，或切回 PDB 来源 |
| “无法读取场景文件” | 路由不可用或请求失败 | 确认应用正在运行、插件已启用 |
| “场景文件不是有效的 MolViewSpec JSON” | 文件不是合法 JSON | 修正 JSON；语法正确但结构不合规时错误会显示在 Mol* 视图内 |
| “场景文件超过 4 MiB 上限” | 场景太大 | 精简场景；上限同时适用于网址回退 |
| 画面空白 / 一直加载 | 网络、Mol* 加载慢或场景被拒 | 30 秒后按提示重载或“在 Mol* 中打开”；查看 Mol* 日志面板 |
| 结构编号加载失败 | 编号错误或网络问题 | 换 PDB / AlphaFold 来源验证链路 |

---

## 9. 限制与隐私

- 需要联网：查看器本身来自 `https://molstar.org/viewer/`，结构由 molstar.org 或你给的网址获取。
- 查看器保留自己的明暗设置，不跟随应用主题。
- 小场景会压缩后放进 iframe 的 URL（`mvs-data`），因此 **场景 JSON 会发送到 molstar.org**；包含敏感注释时请改用外部托管的 `.mvsj` 网址（`mvs-url`）。
- 场景文件由本机只读路由提供（仅回环地址），跨域读取仅授权给 `molstar.org`。
- 场景是声明式的：不能从会话读回查看器状态，也不能脚本化点击选择；视频导出仍需手动 Make Movie。
- 重载场景或结构会重置查看器内的交互状态。
- 场景文件为所有会话共用一份。

---

## 10. 文件与管理

| 路径 | 内容 |
|---|---|
| `scenes/scene.mvsj` | 当前场景（会话驱动的内容都在这里） |
| `client.js` | 浏览器半区（标签页、工具栏、场景加载与自动刷新） |
| `index.js` | Host 半区（只读场景路由） |
| `docs/SCENES.md` | 场景格式速查、配方与排错 |
| `docs/USAGE.md` | 本指南 |

启用/禁用/移除：**设置 → 插件**。修改 `client.js` 或场景文件会热更新，无需重启应用；修改 `index.js`（Host 半区）需要在插件页禁用再启用一次。

---

## 11. 参考

- [Mol* Viewer](https://molstar.org/viewer/) · [Viewer 文档](https://molstar.org/viewer-docs/)
- [MolViewSpec 扩展与 URL 参数](https://molstar.org/viewer-docs/extensions/mvs/)
- [MolViewSpec tree schema](https://molstar.org/mol-view-spec-docs/tree-schema/) · [动画](https://molstar.org/mol-view-spec-docs/animations/)
- [Viewer 查询参数](https://molstar.org/viewer-docs/query-parameters/)
