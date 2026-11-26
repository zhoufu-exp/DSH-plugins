# 多序列比对工作台（MSA Studio）

在 DeepSeek Harness 侧栏加入一个 **多序列比对** 面板：左侧编辑 FASTA，右侧实时显示比对结果。所有比对都在浏览器本地完成，只有 ANARCI 注释会调用本机宿主进程。

## 功能

- **实时比对**：修改任意标题或残基后自动重新比对（输入采用延迟渲染，打字不卡顿）。
- **主序列**：点击任意行的名称（☆）设为主序列，其余行与主序列相同的残基显示为 `*`，行名旁显示一致性百分比。
- **显示风格**：默认“无配色”，可切换 ClustalX / 化学性质；格宽 12–24 px（默认 12），可切换主序列差异、标尺与换行（wrap）。序列下方“差异”栏用红条标出任意序列与主序列不同的列。鼠标悬浮残基时显示跟随光标的提示（序列名、残基、编号/列号），悬浮的字符加粗放大。
- **可见/隐藏**：每行序列名左侧的眼睛按钮可把该序列从比对中隐藏；隐藏后工具栏出现“显示全部 (n)”按钮可恢复。主序列不能隐藏，隐藏只影响显示，不会删除或改变比对输入。
- **ANARCI 编号视图**：默认 Kabat，注释后按 IMGT/Kabat/Chothia/Martin 编号列对齐，显示 CDR1–3 色带、位置标尺与每条序列的 CDR 序列表。编号方案下拉框只影响**下一次注释**；更改方案后需重新注释。
- **FASTA 导入导出**：直接粘贴，或复制当前序列集合；内容保存在浏览器本地存储，刷新后仍在。
- **示例数据**：内置一组治疗性抗体 VH 序列（仅供界面演示）。

## 使用方法

1. 点击侧栏的比对图标打开面板。
2. 在左侧粘贴 FASTA（可含多条序列），或点“载入示例”。
3. 在工具栏选择主序列、配色与格宽；点行名可随时更换主序列。
4. 需要 CDR 注释时，先安装并配置 ANARCI（见下），点“注释 CDR”，成功后自动切到编号视图。

## 启用 ANARCI

ANARCI 依赖 Python、HMMER（`hmmscan`）与胚系 HMM 数据库，因此不在插件内打包，而是在本机解释器中调用。ANARCI 的 Python 包已经自带 HMM 数据库，缺的只是 `hmmscan` 可执行文件。

Linux / macOS：

```bash
conda install -c bioconda anarci hmmer
# 或：pip install anarci，并自行确保 hmmscan 在 PATH 中
```

Windows（本机已按此安装）：

1. 安装 Python 3.12（`winget install Python.Python.3.12`）。
2. `python -m pip install anarci`（2026 版只依赖 biopython，无需单独安装 PyHMMER）。
3. HMMER 没有官方 Windows 二进制，也没有可用的 conda win-64 包；本机用 Cygwin 从源码编译：
   ```bash
   C:\cygwin64\setup-x86_64.exe -q -R C:\cygwin64 -P gcc-core,make
   # 在 Cygwin bash 中
   tar xzf hmmer-3.4.tar.gz && cd hmmer-3.4
   ./configure --prefix=/usr/local && make -j4 && make install
   ```
4. 在插件行配置中指定解释器与 HMMER 目录（可选，插件也会自动探测常见路径）：
   ```yaml
   - id: msa-studio
     name: 'dsh-msa-studio'
     config:
       pythonPath: C:\Users\Lenovo\AppData\Local\Programs\Python\Python312\python.exe
       hmmerPath: C:\cygwin64\usr\local\bin;C:\cygwin64\bin
       scheme: imgt
   ```
5. 重启 DeepSeek Harness 后打开面板，状态点应显示“ANARCI 可用”。

未安装时面板仍可正常比对，只是注释按钮会引导到安装说明。

## 比对算法与限制

- 比对采用**中心星（center-star）渐进比对**：以 3-mer 相似度选出中心序列，用 BLOSUM62 + 线性空位罚分的半全局（自由末端空位）比对把每条序列对齐到中心，再按中心坐标合并插入片段。
- 这是为“轻量、离线、实时”设计的算法：几十条、百余残基的抗体序列通常几十毫秒完成，适合边编辑边看。
- 对高度分化的序列集合，星形比对不如 MAFFT/Kalign 等迭代渐进算法；需要发表级比对时请用专业工具，本面板更适合抗体 VH/VL 这类高相似序列的日常检查。
- 仅支持蛋白序列；ANARCI 只识别抗体/TCR 可变域，非抗体序列在编号视图中会标记为“未编号”。

## 隐私与性能

- 序列只发送给本机 `127.0.0.1` 上的插件接口，不经过任何外部服务。
- 注释结果按“方案 + 序列集合”在内存中缓存，重复注释不重复启动 ANARCI。
- 每次请求最多 200 条序列、单条 4000 残基；客户端在超过 100 条或 20,000 残基时暂停实时比对。

## 验证状态

- 比对核心有单元测试（FASTA 解析、成对比对、星形合并、编号视图、CDR 范围、20 条序列性能）。
- 浏览器端有加载/注册冒烟测试与 React 渲染冒烟测试，覆盖示例数据、ANARCI 编号视图（含 CDR 色带与表格）和空状态。
- 宿主接口的状态检测与错误路径已在本机验证；宿主路由使用 handler 而非 resource，因为 resource 路由在 HTTP 上只接受 GET/HEAD。
- **ANARCI 已在本机安装并端到端验证**：ANARCI 2026.2.13.2 + Cygwin HMMER 3.4；通过 `/msa-studio/api/anarci` 对曲妥珠、利妥昔、阿达木三株抗体 VH 做 IMGT 注释（128/129 个位置、链型 H、CDR1–3 序列），对曲妥珠单抗轻链做 Kabat 注释（CDR-L1 `RASQDVNTAVA`、CDR-L2 `SASFLES`、CDR-L3 `QQHYTTPPT`）；非抗体序列返回 `ok:false`。未与外部编号数据库逐位比对。
- **未验证**：浏览器中的实际视觉效果（本环境没有浏览器/截图控制）。安装或更新插件后需要刷新页面（或重启 DeepSeek Harness）才能加载新的客户端脚本。
- 在 DSH `0.2.2-rc.5` 的运行时客户端中，面板已成功挂载（客户端 `page-render` 心跳、错误边界无报告）；此前点击面板空白，原因是旧版通过 Client locale 服务注册/绑定词典，rc.5 下该路径会导致槽位异常。现已改为内置词典，并加入错误边界：再遇到渲染异常会显示错误堆栈而不是白板。
