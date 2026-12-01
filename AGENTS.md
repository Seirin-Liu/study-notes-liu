# 知序本地错题工作台

录入错题前执行 [分科错题上传提示词](docs/SUBJECT_UPLOAD_RULES.md)。化学、生物照片未指定题号、小问或选项时，优先将可独立判断的选项录为判断题，依赖完整题干时保留整题。

用户在 Codex 发题时，将题干、答案、完整解析、备注分别写入标准 JSON；所有数学/物理公式和化学式使用 KaTeX 支持的 LaTeX。

- 阅读 `QUESTION_FORMAT.md`；默认调用 `node scripts/add-question.mjs <题目.json>` 写入 `data/subjects/<学科>.json`。不要改应用代码来录入题目。
- 行内公式使用 `\(...\)`；独立公式使用 `\[...\]`；化学式在公式内用 `\ce{...}`。JSON 字符串中的每个反斜杠写成 `\\`。
- 核对原题、答案、推导、方程式系数、电荷、反应条件和用量。无法辨认的内容应询问，不能凭空补题。
- 化学反应在 `equation` 中保存排版式，在 `equationPlain` 中保存可核查的普通文本式；离子电荷用 `^2-` 或 `^+`。
- 不改变题号或擅自扩充用户选择的选项；按对应学科归档。`topic` 必须严格选用 `data/topics.json` 中对应学科的一个类别，不得自造、细分或沿用旧类别；无法判定时先核对题意。
- 每题使用稳定且唯一的 ASCII `id`，例 `chemistry-sulfur-20261112-01`。同 id 更新时先读取当前题库，确认目标，再用 `--replace`。
- 英语词汇整理按 `docs/LOCAL_CODEX_WORKFLOW.md` 执行。跳过 `vocabularyProcessed: true` 的题，确认词表写入成功后再标记本批题目。
- 写入后运行 `node scripts/validate.mjs` 和必要的化学/推导核对。语法校验通过不等于学科结论正确。
- 网页运行时会自动同步文件。默认 B5、双栏、小字、答案加下划线，保留打印预览。
- 本地模式不调用 Sites 部署，不提交题库到远程，也不擅自更改已有私密站点。

## 用户确认的长期目标（后续会话必读）

- 本项目是运行在用户电脑上的错题整理与打印工具。本地 Codex 接管整个文件夹，用户在 Codex 发卷子照片；Codex 识别、核对、生成受支持的数据并直接写入本地文件，用户无需手工转录 JSON。
- 开始录题或开发前阅读 `docs/PRODUCT_GOAL.md`（目标和验收）、`docs/LOCAL_CODEX_WORKFLOW.md`（接管与录题流程）、`docs/IMPLEMENTATION_STATUS.md`（已实现与缺口）。题目协议仍以 `QUESTION_FORMAT.md` 和实际 schema 为准。
- 最终交互：先选学科，在当前学科按上传时间和错题分类筛选，再勾选本次题目，右侧只生成所选题目的打印预览。上传时间指首次录入时间；分类先沿用 topic。详细选择规则见目标文档。
- 必要的非公式图像由 Codex 裁取或准确重绘，持久保存在项目内；需保留关键标注，并在对应位置参与打印排版。无法辨认先询问，不得编造图像信息。
- 录入照片题图时，先裁去无关区域、转正并校正倾斜，再做黑白灰度和清晰化处理；保留原图的线条、标注与关键信息。
- 日期筛选、逐题选择和基础题图协议已实现。题图使用 `images` 文件名数组与正文 `[[image:文件名]]` 位置标记；按 `QUESTION_FORMAT.md` 保存并验证，复杂图文分页仍需人工检查。
- 录题用 `work/` 保存中间 JSON；持久题图放在 `data/assets/<question-id>/`。不得把临时路径作为题图引用。备份包含整个 data；图片不能随意删除，以免破坏历史快照。
- 不自动提交、推送本地照片、题库或图像。应用代码开发可以在用户授权范围内提交；默认仍保持本地运行。

## 前端源码与构建

- 前端源码在 `src/app/*.js`，构建顺序见 `scripts/build-app.mjs`。**改前端逻辑请改 `src/app/`，不要直接改 `dist/app.js`**，后者由构建覆盖。
- 改完运行 `npm run build`（即 `node scripts/build-app.mjs`）生成 `dist/app.js`。它是单个 IIFE，所有模块共享同一闭包，浏览器仍只加载一个 `/app.js`，不使用全局变量。
- `tests/build.test.cjs` 会检查 `dist/app.js` 与 `src/app/` 是否同步；忘记构建时测试失败。
- 不改录题数据协议；前端改动后需跑 `node --test tests/*.test.cjs tests/*.test.mjs` 与 `node scripts/validate.mjs`。

## 平台支持

- 必须保持 macOS（Apple Silicon / Intel）与 Windows 本地运行兼容，不引入仅 Windows 可用的运行依赖。Mac 使用 `start-local.command` 或 `sh start-local.sh`，文件路径要兼容空格和中文。
- 修改启动流程时检查最低 Node 版本、离线运行、端口冲突和打包内容；Linux 测试通过不能表述成已经完成 Mac 真机验证。
