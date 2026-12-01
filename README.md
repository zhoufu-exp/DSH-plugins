# DSH Plugins

[中文](#中文) · [English](#english)

DeepSeek Harness（DSH）插件集合。每个子目录是一个独立、可单独安装的插件包。

## 中文

### 插件列表

| 插件 | 说明 | 平台 |
| --- | --- | --- |
| [download-center](./download-center/) | 左侧栏「下载中心」面板 + 右侧文件预览标题栏的下载按钮，并记录本次页面内保存过的文件 | Web |
| [workspace-editor](./workspace-editor/) | 右侧栏文件浏览器中的文本编辑器：预览头部「编辑」按钮、带版本校验的保存、本地草稿 | Web |
| [molstar-viewer](./molstar-viewer/) | 右侧栏 Mol* 分子查看器：输入 PDB/AlphaFold 编号或公开结构文件网址即可查看蛋白质与分子结构 | Web |
| [msa-studio](./msa-studio/) | 多序列比对工作台：主序列对照、ANARCI CDR 注释 | Web |
| [seq-table](./seq-table/) | 把 `# 注释 / >ID.chain 序列` 文本转成含 comment、ID、H、L、M、N 列的 Excel 表格 | Web |
| [protparam](./protparam/) | 蛋白理化性质工作台：FASTA 或多链 TSV → 氨基酸数、分子量、pI、A280 | Web |
| [tsv2fasta](./tsv2fasta/) | 抗体 TSV（每行一个抗体、每列一条链）转 FASTA，按列追加 `_H`/`_L` 等链头后缀 | Web |
| [constant-region-annotator](./constant-region-annotator/) | 从 FASTA、TSV/CSV 或 Excel 输入标注抗体恒定区突变（EU 编号） | Web |
| [antibody-db](./antibody-db/) | 抗体序列查重库：按序列完全匹配查重入库，支持 H/L/M/N 多链、项目/注释、时光机快照回滚与导出 | Web |

### 安装

前置条件：

- DSH `0.2.1-rc.2` 或更高版本；
- `pnpm` 在 PATH 中（DSH 通过 pnpm 安装插件；缺失时会报 `spawn pnpm ENOENT`）；
- 两个插件都已发布到 npm：`dsh-export-center`、`dsh-workspace-editor`。

```bash
dsh plugin --profile web add dsh-export-center
dsh plugin --profile web add dsh-workspace-editor
```

开发或改动插件时，也可以克隆仓库后从目录安装：`dsh plugin --profile web add ./DSH-plugins/download-center`。

表格中后 7 个插件（`molstar-viewer`、`msa-studio`、`seq-table`、`protparam`、`tsv2fasta`、`constant-region-annotator`、`antibody-db`）尚未发布到 npm，只能从仓库目录安装。把 `<profile>` 换成目标 profile（Desktop 版是 `desktop`，`dsh web` 是 `web`）：

```bash
dsh plugin --profile <profile> add ./DSH-plugins/molstar-viewer
dsh plugin --profile <profile> add ./DSH-plugins/msa-studio
dsh plugin --profile <profile> add ./DSH-plugins/seq-table
dsh plugin --profile <profile> add ./DSH-plugins/protparam
dsh plugin --profile <profile> add ./DSH-plugins/tsv2fasta
dsh plugin --profile <profile> add ./DSH-plugins/constant-region-annotator
dash plugin --profile <profile> add ./DSH-plugins/antibody-db
dash plugin --profile <profile> add ./DSH-plugins/antibody-db
```

从目录安装时 DSH 以 link 方式记录该目录，之后 `git pull` 更新仓库再重启 DSH 即可生效。其中 `msa-studio` 的 ANARCI 注释需要本机另有 Python 与 ANARCI（见该目录 README）。

按需安装其中一个或几个；安装完成后需要**重启 DSH**（`dsh web`）才能加载新插件：Web 客户端在启动时生成插件清单，新插件不会热插入。重启后刷新页面即可看到对应入口。

卸载：

```bash
dsh plugin --profile web remove dsh-export-center
dsh plugin --profile web remove dsh-workspace-editor
```

升级：`dsh plugin --profile web add <包名>@latest`，再重启 DSH。

### 目录结构

```
DSH-plugins/
├── LICENSE
├── README.md
├── download-center/            # 一个完整的 DSH 插件包
│   ├── package.json            # dsh.bundle.patch / dsh.client 声明
│   ├── cordis.patch.yml        # 插件自带的配置层（insert 入口）
│   ├── index.js                # Host 半边
│   ├── client.js               # Client 半边（Web 平台）
│   ├── icon.svg
│   ├── README.md
│   └── locale/
│       ├── en.json
│       └── zh.json
└── workspace-editor/           # 另一个完整的 DSH 插件包
    ├── package.json
    ├── cordis.patch.yml
    ├── index.js
    ├── client.js
    ├── icon.svg
    ├── README.md
    └── locale/
        ├── en.json
        └── zh.json
```

仓库还包含 7 个插件目录：`molstar-viewer/`、`msa-studio/`、`seq-table/`、`protparam/`、`tsv2fasta/`、`constant-region-annotator/`、`antibody-db/`。它们同样是完整插件包，另外附带 `src/`、`scripts/`、`test/`、`docs/` 等目录；`msa-studio/` 还带一个 `anarci-runner.py` 供 Host 半边调用。

### 开发

插件使用 DSH 的「bundle」形态：包内 `package.json` 的 `dsh.bundle.patch` 指向自带的 `cordis.patch.yml`，安装到 profile 后会被加入 `dsh.profile.bundles`。Host 半边与 Client 半边都是普通 ES 模块，无需构建步骤；`client.js` 通过 `window.__ModuleLoader__.load(...)` 注册，由 Web 宿主按需下发。

调试时可用：

```bash
dsh --profile web --dump-config | grep -A2 -E 'download-center|workspace-editor'
```

确认插件已进入合成后的配置树。

### 许可证

[MIT](./LICENSE)

## English

### Plugins

| Plugin | Description | Platform |
| --- | --- | --- |
| [download-center](./download-center/) | A Download Center panel in the left sidebar plus a download button in the right-sidebar file preview header, with an in-page history of saved files | Web |
| [workspace-editor](./workspace-editor/) | A text editor inside the right-sidebar file browser: an Edit button in the preview header, version-guarded saving, and local drafts | Web |
| [molstar-viewer](./molstar-viewer/) | A Mol* molecular viewer in the right sidebar: open protein and molecular structures from a PDB/AlphaFold ID or a public structure file URL | Web |
| [msa-studio](./msa-studio/) | A live multiple-sequence alignment workbench with master-sequence comparison and ANARCI CDR annotation | Web |
| [seq-table](./seq-table/) | Turn `# comment / >ID.chain` sequence text into an Excel table with comment, ID, H, L, M and N columns | Web |
| [protparam](./protparam/) | Protein physicochemical properties: FASTA or multi-chain TSV to residue count, molecular weight, pI and A280 | Web |
| [tsv2fasta](./tsv2fasta/) | Convert an antibody TSV (one row per antibody, one column per chain) into FASTA with per-column `_H`/`_L` header suffixes | Web |
| [constant-region-annotator](./constant-region-annotator/) | Annotate antibody constant-region mutations in EU numbering from FASTA, TSV/CSV or Excel input | Web |
| [antibody-db](./antibody-db/) | Antibody sequence database: exact sequence matching, H/L/M/N multi-chain records, projects and comments, time-machine snapshots and export | Web |

### Install

Requirements:

- DSH `0.2.1-rc.2` or newer;
- `pnpm` on `PATH` (DSH installs plugins through pnpm; without it you get `spawn pnpm ENOENT`);
- Both plugins are published on npm as `dsh-export-center` and `dsh-workspace-editor`.

```bash
dsh plugin --profile web add dsh-export-center
dsh plugin --profile web add dsh-workspace-editor
```

To develop against a checkout, clone the repository and install from the directory instead: `dsh plugin --profile web add ./DSH-plugins/download-center`.

The last seven plugins in the table (`molstar-viewer`, `msa-studio`, `seq-table`, `protparam`, `tsv2fasta`, `constant-region-annotator`, `antibody-db`) are not published on npm yet and install from the repository directory only. Replace `<profile>` with your profile (the Desktop build uses `desktop`, `dsh web` uses `web`):

```bash
dsh plugin --profile <profile> add ./DSH-plugins/molstar-viewer
dsh plugin --profile <profile> add ./DSH-plugins/msa-studio
dsh plugin --profile <profile> add ./DSH-plugins/seq-table
dsh plugin --profile <profile> add ./DSH-plugins/protparam
dsh plugin --profile <profile> add ./DSH-plugins/tsv2fasta
dsh plugin --profile <profile> add ./DSH-plugins/constant-region-annotator
```

A directory install links the checkout, so a later `git pull` followed by a DSH restart updates the plugin in place. `msa-studio`'s ANARCI annotation additionally needs a local Python and ANARCI (see that directory's README).

Install any of them as needed. Restart DSH afterwards: the Web client builds its plugin manifest at startup, so a freshly installed bundle is not hot-inserted. Reload the page after the restart.

Uninstall:

```bash
dsh plugin --profile web remove dsh-export-center
dsh plugin --profile web remove dsh-workspace-editor
```

To upgrade, run `dsh plugin --profile web add <package>@latest` and restart DSH.

### Layout

Each top-level directory is a self-contained plugin package: `package.json` declares `dsh.bundle.patch` and `dsh.client`, `cordis.patch.yml` carries the package's own configuration layer, `index.js` is the host half and `client.js` the Web client half.

Seven more plugin directories live alongside them: `molstar-viewer/`, `msa-studio/`, `seq-table/`, `protparam/`, `tsv2fasta/`, `constant-region-annotator/` and `antibody-db/`. They are complete plugin packages too and additionally ship `src/`, `scripts/`, `test/` and `docs/`; `msa-studio/` also carries an `anarci-runner.py` that its host half invokes.

### License

[MIT](./LICENSE)
