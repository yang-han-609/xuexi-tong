# 学习TONG · 在线刷题与错题本 — 项目规划

> 项目名：学习TONG｜在线刷题与错题本（原课程编号 B2）
> 项目名称：在线刷题与错题本
> 核心功能（MVP）：题库管理、答题判分、错题收藏、正确率统计
> 项目亮点：全班可用它练笔试题，需求最真实；可手动接入任意大模型
> 文档版本：v1.3（新增第十六章：学情分析、个性化推荐与分类/个人中心）
> 编制日期：2026-11-28

---

## 一、项目概述

### 1.1 背景与定位

课程考试、考证、面试笔试都需要大量刷题，但同学们目前多用纸质题、聊天群里传的 PDF 或零散的在线题库，存在三个问题：

1. 做完不知道对错，或者要手动对答案，反馈慢；
2. 错题散落，无法沉淀，下次还错；
3. 不知道自己哪一章薄弱，复习没有方向。

B2 做一个**面向本班同学的在线刷题系统**：管理员把课程题库录进去，同学登录后按分类练习，提交即刻判分，答错自动进错题本，个人正确率和薄弱分类一目了然。题库内容直接来自本学期课程与考证资料，所以需求真实、全班都能用。

### 1.2 项目目标

| 目标 | 衡量标准 |
| --- | --- |
| 跑通完整刷题闭环 | 登录 → 选分类 → 答题 → 判分 → 看解析 → 错题重练 → 看统计，全流程无阻断 |
| 题库可用 | 上线时不少于 100 道题，覆盖至少 3 个课程分类、3 种题型 |
| 全班可试用 | 同一局域网内，同学用手机或电脑访问 `http://<主机IP>:3000` 即可注册使用 |
| 数据可信 | 正确率、错题数等统计结果与手工计算一致 |
| 课程交付 | 源码、种子题库、README、测试记录、演示材料齐全，可现场答辩 |
| AI 增强（可选） | 管理员在页面手动添加模型并测试通过；AI 讲解、答疑、出题至少各演示一次 |

### 1.3 成功指标（验收时逐项演示）

- 新用户从注册到完成第一次练习不超过 3 次点击；
- 提交后 1 秒内返回逐题对错与解析；
- 答错的题 100% 自动进入错题本，重复答错计数递增；
- 统计页正确率与测试用例手工计算值一致；
- 学生端任何接口都拿不到正确答案（提交前）；
- AI 未配置时核心功能全部可用；配置后可生成讲解、流式答疑、按资料出题。

### 1.4 范围边界

**MVP 必做（P0）**

- 注册 / 登录 / 角色区分（学生、管理员）
- 题库管理：增、删、改、查、上下架、批量导入
- 答题判分：按分类 / 随机抽题、单选 / 多选 / 判断、提交判分、逐题解析
- 错题收藏：答错自动收录、错题列表、错题重练、标记掌握、移除
- 正确率统计：总正确率、分类正确率、近 7 天趋势、错题数量

**明确不做（避免范围蔓延）**

- 社交、评论、排行榜（排行榜列为 P1）
- 付费、会员、多学校多租户
- 移动 App、小程序
- 防作弊（切屏检测、摄像头监考）
- 真实公网部署与高并发优化

**AI 增强范围（可选模块，详见第十四章）**

- AI-P0 底座：管理员手动添加模型（OpenAI 兼容 / Anthropic / Gemini），多模型启停、默认路由、连接测试
- AI-P0 功能：AI 题目讲解、AI 答疑助手（流式）
- AI-P1：AI 智能出题、AI 错题诊断报告
- AI-P2：AI 变式题、AI 智能组卷、AI 题目质检
- 原则：未配置模型或调用失败时，题库、判分、错题本、统计全部照常运行

**v1.2 扩展（详见第十五章）**

- 数据层从 JSON 文件改为 SQLite（单文件、事务、可备份），启动零服务依赖
- 文档导入：管理员与学生均可上传 `.docx` / 文字版 `.pdf` / `.txt` / `.md`，解析后预览确认再入库
- 学生私有题库：学生可上传、创建、编辑、删除自己的题目，仅本人可见、可用于自己的练习
- 公共题库仍由管理员维护；管理员可将学生私有题审核后收录为公共题（P1）
- 私有题默认不进他人搜索、练习抽题与统计

**P1 加分项（P0 全部完成后按剩余时间选做）**

- 班级正确率排行榜
- 限时模拟考试
- 错题笔记、错题导出
- 题目配图
- 管理员全局数据看板

---

## 二、需求分析

### 2.1 角色与权限

| 能力 | 学生 | 管理员 |
| --- | --- | --- |
| 注册 / 登录 | 是 | 是（种子账号） |
| 浏览题库（不含答案） | 是 | 是 |
| 开始练习、提交判分 | 是 | 是 |
| 查看自己的错题与本人才有的统计 | 是 | 是 |
| 新增 / 编辑 / 删除题目 | 否 | 是 |
| 批量导入、上下架题目 | 否 | 是 |
| 配置 AI 模型（Base URL / Key / 模型 ID） | 否 | 是 |
| 使用 AI 讲解、答疑、诊断 | 是 | 是 |
| AI 出题与审核发布 | 否 | 是 |
| 上传文档、导入题目 | 是（仅自己的私有题库） | 是（公共题库） |
| 创建 / 编辑 / 删除自己的私有题目 | 是 | 是 |
| 查看 / 审核学生私有题目 | 否 | 是（只读审核，不直接改内容） |
| 将私有题收录为公共题 | 否 | 是（P1） |
| 查看他人答题数据 | 否 | P1 |

权限规则：所有写题库接口必须 `requireAdmin`；练习记录、错题、统计只能访问当前登录用户自己的数据，服务端校验 `userId`，不能只靠前端隐藏。

### 2.2 核心用户故事

1. 作为学生，我想按章节分类刷题，这样能配合课程进度复习。
2. 作为学生，我提交后想马上知道对错和解析，这样不用再翻书对答案。
3. 作为学生，我答错的题想自动收进错题本，这样考前只看错题。
4. 作为学生，我想重做错题，答对后标记为已掌握，这样错题本会越刷越薄。
5. 作为学生，我想看到总正确率和各分类正确率，这样知道该补哪一块。
6. 作为管理员，我想批量导入题目，这样录入 100 道题不用一条条点。
7. 作为管理员，我想把过时题目下架而不是删除，这样历史答题记录不丢。
8. 作为管理员，我想在页面里手动添加任意大模型，这样不写代码也能换模型、控成本。
9. 作为学生，我想看 AI 对错题的讲解并继续追问，这样不用到处搜答案。
10. 作为管理员，我想把课程资料交给 AI 生成题目草稿，这样录题更快，但必须由我审核后发布。

### 2.3 主流程

```text
注册/登录
   │
   ▼
练习大厅（选择模式：分类练习 / 随机练习 / 错题重练）
   │
   ▼
答题页（逐题作答，答题卡显示已答/未答）
   │
   ▼
交卷（提示未答题数，二次确认）
   │
   ▼
服务端判分 → 写入答题记录 → 答错题写入/更新错题本
   │
   ▼
结果页（得分、正确率、逐题解析、错题入口）
   │
   ├── 错题本（筛选、重练、标记掌握、移除）
   ├── 统计页（总览、分类正确率、近 7 天趋势）
   └── AI 增强（可选）：AI 讲解 → 继续追问 → AI 错题诊断
```

### 2.4 MVP 功能拆解与验收标准

| 功能 | 子功能 | 验收标准 |
| --- | --- | --- |
| 题库管理 | 题目列表、筛选、搜索 | 可按分类、题型、关键词筛选；分页正常 |
| | 新增 / 编辑 / 删除 | 必填校验生效；删除前二次确认；学生调用返回 403 |
| | 批量导入 | 管理员可粘贴 JSON 或上传 `.docx` / 文字版 `.pdf` 一次导入 50 题；预览确认后入库，失败条目有原因 |
| | 上架 / 下架 | 下架题目不出现在练习抽题中，但历史记录仍可查看 |
| 学生私有题库 | 我的题库 | 学生可手工新增或文档导入自己的题；仅本人可见、可练；管理员只读审核 |
| 答题判分 | 开始练习 | 可选分类、题量（5/10/20）；题库不足时按实际题量开始并提示 |
| | 答题交互 | 单选互斥、多选可多选、判断二选一；答题卡可跳题；未答题有标记 |
| | 提交判分 | 单选、多选、判断判分正确；多选采用“全对才得分”；未作答计错 |
| | 结果与解析 | 展示每题我的答案、正确答案、解析；正确率计算正确 |
| | 答案保护 | 练习开始时接口返回的题目不含 `answer`、`analysis` 字段 |
| 错题收藏 | 自动收录 | 答错自动进入错题本；重复答错 `wrongCount` 递增 |
| | 手动收藏 | 结果页 / 题目详情可手动加入错题本，重复加入不产生重复记录 |
| | 错题列表 | 支持按分类、掌握状态筛选；无错题时显示空态引导 |
| | 错题重练 | 仅抽取未掌握错题；答对后自动标记“已掌握”，记录保留 |
| | 标记 / 移除 | 可手动切换掌握状态；移除后列表与统计同步更新 |
| 正确率统计 | 个人总览 | 累计答题数、答对数、正确率、练习次数、未掌握错题数 |
| | 分类正确率 | 每个分类的答题数、正确数、正确率，按正确率升序突出薄弱项 |
| | 近 7 天趋势 | 每日答题数与正确率，空数据日期补 0 |
| | 口径一致 | 同一道题多次作答按多次计入；统计值与测试用例一致 |

---

## 三、技术方案

### 3.1 总体架构

沿用课程参考项目「天府成都」的轻量全栈方案，**前后端不分离、零构建、零外部 CDN**，保证任何一台装了 Node.js 的电脑都能离线跑起来答辩。

```text
浏览器（原生 HTML + CSS + ES6）
        │  fetch / JSON / Bearer Token
        ▼
Express 5 应用（server.js）
        │
        ├── 静态资源（HTML/CSS/JS/图片）
        ├── /api/auth        认证与权限
        ├── /api/questions   只读题库（答案脱敏）
        ├── /api/practice    开始练习、提交判分、历史
        ├── /api/wrongbook   错题本
        ├── /api/stats       正确率统计
        ├── /api/ai          AI 讲解、答疑、诊断（可选，服务端代理）
        ├── /api/admin       题库管理（管理员）
        └── /api/admin/ai    AI 模型配置、AI 出题（管理员）
        │
        ├── AI Provider Adapter（OpenAI 兼容 / Anthropic / Gemini）
        │        └── 管理员配置的外部模型 API（Key 仅存服务端）
        ▼
SQLite 数据层（server/data/b2.sqlite，WAL + 外键 + 事务）
```

### 3.2 技术选型

| 层次 | 选型 | 理由 |
| --- | --- | --- |
| 后端 | Node.js 18+ / Express 5 | 课程已用过，环境现成，依赖少 |
| 前端 | 原生 HTML + CSS + JavaScript | 无构建步骤，组员都能改，答辩现场启动快 |
| 数据 | SQLite（`better-sqlite3`）+ WAL | 单文件、零服务、支持事务与外键；比 JSON 更适合多人答题与私有题库；详见第十五章 |
| 文档解析 | `mammoth`（docx）+ `pdf-parse`（文字版 PDF） | 只提取文本，不执行宏；扫描 PDF 不做 OCR |
| 认证 | scrypt 加盐哈希 + Bearer Token | 复用参考项目 `auth.js`，不存明文密码 |
| AI 接入 | Node 原生 fetch + SSE + 三类适配器 | 无 SDK、无额外依赖；管理员手动填 Base URL、Key、模型 ID，服务端代理 |
| 图表 | CSS 条形图 + 内联 SVG | 不依赖 CDN，断网也能显示 |
| 测试 | Node 内置 `node --test` | 零依赖，重点测判分与统计纯函数 |
| 部署 | 本机 / 局域网 `0.0.0.0:3000` | 零成本让全班访问；公网部署不在 MVP |

**备选方案**：SQLite 是默认方案；若课程明确要求 MySQL，可将 `server/db/sqlite.js` 的 Repository 替换为 MySQL + `mysql2`，表结构按第十五章 15.4 映射；页面与接口不变。MySQL 不作为 MVP 默认，避免增加环境配置成本。

### 3.3 关键技术点

1. **判分规则统一**
   - 单选题、判断题：答案数组长度必须为 1，与标准答案一致才算对；
   - 多选题：用户答案集合与标准答案集合完全相等才算对（漏选、多选均判错）；
   - 未作答：按空数组处理，判错；
   - 判分逻辑抽成纯函数 `server/judge.js`，前后端不重复实现，便于单元测试。
2. **答案不下发**
   - 练习开始接口只返回 `id/type/stem/options/category/difficulty`；
   - `answer`、`analysis` 仅在提交后的结果接口返回；
   - 统一用 `toPublicQuestion()` 裁剪，避免某个接口漏写。
3. **答题会话防越权**
   - 开始练习时创建 `session`，记录 `userId`、题目 ID 顺序、开始时间；
   - 提交时校验 session 属于当前用户且未提交，防止改 ID 提交别人的卷子或重复刷分。
4. **错题去重**
   - 以 `userId + questionId` 唯一确定一条错题记录；
   - 答错：不存在则新建，存在则 `wrongCount + 1`、`mastered = false`、更新 `lastWrongAt`；
   - 错题重练答对：`mastered = true`，记录保留，可筛选“已掌握”。
5. **统计口径**
   - 正确率 = 累计答对题次 ÷ 累计答题题次；
   - 同一题多次作答分别计入，符合“刷题次数”的真实语义；
   - 分类正确率、近 7 天趋势均按同一口径聚合，避免页面间数字对不上。
6. **数据持久化**
   - 使用 SQLite + WAL（`journal_mode=WAL`、`foreign_keys=ON`、`busy_timeout=5000`）；
   - 交卷、导入确认使用事务，失败整体回滚；
   - 服务启动时若数据库文件缺失，执行 `schema.sql` 并由 `db/init.js` 生成初始数据；
   - 备份、恢复与 JSON 迁移见第十五章 15.4。
7. **局域网访问**
   - 监听 `0.0.0.0`，答辩时同学连同一 WiFi 访问 `http://<主机IP>:3000`；
   - 防火墙需放行 3000 端口，README 写明操作步骤。
8. **AI 可选接入**
   - 所有模型调用经后端代理，API Key 加密存储、脱敏返回、永不下发浏览器；
   - 模型适配层统一 OpenAI 兼容 / Anthropic / Gemini 三种协议，管理员可在页面手动添加；
   - 未配置模型、超时或限流时自动降级，核心刷题流程不受影响；
   - 详细设计见第十四章。

### 3.4 目录结构

```text
PBL_5-5/
├── server.js                  # 入口：静态资源 + API 挂载 + 全局错误处理
├── package.json               # express、multer、mammoth、pdf-parse、better-sqlite3
├── README.md                  # 运行步骤、账号、功能、API、测试说明
├── server/
│   ├── db/
│   │   ├── sqlite.js          # 连接、PRAGMA、事务、Repository
│   │   ├── schema.sql         # 建表与索引
│   │   ├── init.js            # 建表 + 种子数据
│   │   └── migrate-json.js    # 旧 JSON → SQLite 一次性迁移
│   ├── import/
│   │   ├── extract.js         # docx / pdf / txt 文本提取
│   │   ├── parse.js           # AI 解析 + 规则解析
│   │   └── validate.js        # 题目 Schema 校验与去重
│   ├── auth.js                # 密码哈希、token、requireAuth / requireAdmin
│   ├── judge.js               # 纯函数：判分、答案脱敏、统计聚合
│   ├── seed.js                # 种子数据（由 db/init.js 调用）
│   ├── routes/
│   │   ├── auth.js            # 注册、登录、当前用户
│   │   ├── questions.js       # 学生端只读题库
│   │   ├── practice.js        # 开始、提交、历史
│   │   ├── wrongbook.js       # 错题本
│   │   ├── stats.js           # 正确率统计
│   │   ├── ai.js              # AI 讲解、答疑（SSE）、诊断
│   │   ├── my.js              # 学生私有题库、文档导入
│   │   └── admin.js           # 题库管理、公共导入、AI 模型配置、AI 出题
│   ├── ai/
│   │   ├── index.js           # 模型路由、chat/streamChat/testConnection
│   │   ├── crypto.js          # API Key AES-256-GCM 加解密
│   │   ├── prompts.js         # 讲解/答疑/出题/诊断 Prompt
│   │   ├── validate.js        # AI 生成题 JSON 校验
│   │   ├── logger.js          # ai_logs 与用量
│   │   └── providers/
│   │       ├── openai.js      # OpenAI 兼容
│   │       ├── anthropic.js   # Anthropic Messages
│   │       └── gemini.js      # Gemini generateContent
│   └── data/
│       └── b2.sqlite          # SQLite 主库（WAL 生成 -wal/-shm）
├── uploads/
│   └── imports/               # 文档导入临时文件（导入后清理）
├── css/
│   ├── global.css             # 变量、布局、导航、按钮、表单、空态
│   ├── auth.css
│   ├── practice.css           # 答题页、答题卡
│   ├── result.css
│   ├── wrongbook.css
│   ├── mybank.css
│   ├── stats.css
│   └── admin.css
├── js/
│   ├── api.js                 # fetch 封装、token、统一错误提示、转义
│   ├── common.js              # 导航登录态、toast、格式化
│   ├── auth.js
│   ├── practice.js
│   ├── result.js
│   ├── wrongbook.js
│   ├── mybank.js              # 我的题库、文档导入与预览
│   ├── stats.js
│   ├── ai.js                  # AI 状态、讲解、SSE 答疑、诊断
│   └── admin.js
├── login.html
├── register.html
├── index.html                 # 练习大厅 + 我的数据卡片
├── practice.html              # 答题页
├── result.html                # 结果与解析
├── wrongbook.html             # 错题本
├── mybank.html                # 我的题库（学生私有题、文档导入）
├── stats.html                 # 统计
├── admin.html                 # 题库管理后台
└── public/                    # 图标、示意图等静态资源
```

> 目录已按 v1.2 更新；旧 `server/data/*.json` 仅作为迁移源保留，不再参与运行时读写。完整迁移与建表见第十五章 15.4，页面变化见 15.7。

---

## 四、数据模型

> v1.2 起数据层统一为 SQLite。下表字段仍然适用，但存储改为 SQLite 表；`options`、`answer`、`purposes`、`questionIds` 用 TEXT 存 JSON。完整 DDL、索引与迁移方式见第十五章 15.4。

### 4.1 users（用户）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| username | string | 唯一，2–20 位 |
| password | string | `salt:hash`，scrypt 加盐 |
| role | string | `student` / `admin` |
| status | string | `active` / `disabled` |
| nickname | string / null | 昵称，顶部导航展示用；为空时回退到 `username` |
| email | string / null | 邮箱，用于个人中心展示与联系 |
| createdAt | string | ISO 时间 |

### 4.2 questions（题目）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| ownerId | number / null | 私有题归属用户；公共题为 null |
| visibility | string | `public` / `private`；私有题仅 `ownerId` 可见、可练 |
| type | string | `single` / `multiple` / `judge` / `short`（简答） |
| stem | string | 题干 |
| options | array | `[{key:"A", text:"..."}]`；判断题固定 A 正确、B 错误 |
| answer | array | 正确答案键数组，如 `["A"]`、`["A","C"]` |
| analysis | string | 解析，可为空 |
| category | string | 分类，如“计算机基础”“数据库”“网络” |
| difficulty | string | `easy` / `medium` / `hard` |
| status | string | `draft` / `published` / `hidden` / `disabled` |
| source | string | `manual` / `import` / `ai` / `promoted` |
| aiGenerated | boolean | 是否 AI 生成 |
| qualityStatus | string | `pending` / `approved` / `rejected` |
| contributedBy | number / null | 收录为公共题时记录原贡献者 |
| createdBy | number | 创建人 ID |
| createdAt / updatedAt | string | ISO 时间 |

### 4.3 sessions（练习会话）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| userId | number | 所属用户 |
| mode | string | `category` / `random` / `wrong` / `mine` |
| category | string | 分类模式下的分类，其余为 null |
| taskId | number / null | 由推荐任务发起的练习记录任务 ID，普通练习为 null |
| questionIds | array | 本次题目 ID，顺序固定 |
| total | number | 题目数 |
| correctCount | number | 答对数 |
| correctRate | number | 0–1 |
| durationSec | number | 用时（秒） |
| startedAt / submittedAt | string | ISO 时间；未提交时 `submittedAt` 为 null |

### 4.4 answers（答题明细）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| sessionId | number | 所属会话 |
| userId | number | 冗余存一份，便于统计 |
| questionId | number | 题目 ID |
| userAnswer | array | 用户答案，未答为 `[]` |
| isCorrect | boolean | 是否答对 |
| needsReview | number | `1` 表示简答题 AI 不可用、待学生自评；其余为 `0` |
| answeredAt | string | ISO 时间 |

### 4.5 wrongbook（错题本）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| userId | number | 所属用户 |
| questionId | number | 题目 ID |
| wrongCount | number | 累计答错次数 |
| mastered | boolean | 是否已掌握 |
| lastWrongAt | string | 最近答错时间 |
| createdAt / updatedAt | string | ISO 时间 |

唯一约束：`userId + questionId` 只能有一条记录（SQLite 层建联合唯一索引，写入用 upsert）。

### 4.6 关系说明

```text
users 1 ── n sessions 1 ── n answers n ── 1 questions
users 1 ── n wrongbook n ── 1 questions
users 1 ── n questions（仅私有题，ownerId）
users 1 ── n import_jobs
users 1 ── n study_tasks（userId 为空表示面向全体学生的推荐任务）
sessions n ── 1 study_tasks（可选，taskId）
categories 1 ── n questions（按分类名称关联，不建外键）
```

统计不需要单独建表，全部从 `answers` 与 `wrongbook` 实时聚合；数据量在课程场景下很小，查询不会成为瓶颈。

AI 模块新增 `ai_models`（模型配置）、`ai_explanations`（讲解缓存）、`ai_reports`（诊断报告）、`ai_logs`（调用日志）四张表，`questions` 增加 `aiGenerated`、`source`、`qualityStatus` 字段；字段定义见第十四章 14.7。

### 4.7 categories（分类，v1.3）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| name | string | 唯一，分类名称；「未分类」为系统保留分类 |
| note | string / null | 备注，供管理员说明分类用途 |
| sort | number | 排序值，列表按 `sort`、`name` 升序 |
| createdAt | string | ISO 时间 |

服务启动时若表为空，会从公共题的 `questions.category` 去重回填，保证存量分类不丢；题目仍以分类名称关联，不使用外键，改名或合并时同步更新 `questions.category`。

### 4.8 study_tasks（推荐任务，v1.3）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| userId | number / null | 目标任务学生；为 null 表示面向全体学生 |
| category | string | 推荐分类，空表示随机题 |
| count | number | 建议练习题量 |
| note | string / null | 推荐说明，如“近 30 天正确率偏低，建议巩固” |
| createdBy | number | 创建该任务的管理员 ID |
| createdAt | string | ISO 时间 |

学生端通过 `GET /api/practice/recommendations` 看到自己可见的任务；用 `POST /api/practice/start` 带 `taskId` 开始练习，`sessions.taskId` 记录来源，便于统计任务完成情况。

---

## 五、API 设计

统一约定：

- 请求 / 响应均为 JSON；认证用 `Authorization: Bearer <token>`；
- 失败返回 `{ "error": "可读的中文提示" }`；
- 状态码：400 参数错误、401 未登录、403 无权限、404 不存在、409 冲突、500 服务器错误；
- `/api` 响应设置 `Cache-Control: no-store`，静态资源 `no-cache`。

### 5.1 认证

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 公开 | 注册，用户名 + 密码 |
| POST | `/api/auth/login` | 公开 | 登录，返回 token 与用户信息 |
| GET | `/api/auth/me` | 登录 | 当前用户 |
| PATCH | `/api/auth/profile` | 登录 | 修改个人资料 `{nickname, email}`；学生与管理员通用 |
| PATCH | `/api/auth/password` | 登录 | 修改密码 `{oldPassword, newPassword}`；校验原密码，成功后其他设备登录失效、当前会话保留 |
| POST | `/api/auth/logout` | 登录 | 清除 token |

### 5.2 题库（学生端，只读）

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/questions` | 登录 | 分页查询已上架题目，支持 `category`、`type`、`keyword`、`page`、`pageSize`；**不含答案与解析** |
| GET | `/api/questions/:id` | 登录 | 题目详情；同样脱敏 |
| GET | `/api/questions/categories` | 登录 | 分类及题目数量，用于筛选与练习入口 |

### 5.3 练习与判分

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/practice/start` | 登录 | 入参 `{mode, category?, count?, taskId?}`；返回 `{sessionId, questions[], startedAt}`；题目脱敏；带 `taskId` 时按推荐任务抽题 |
| POST | `/api/practice/:id/submit` | 本人 | 入参 `{answers:[{questionId, answer:[]}]}`；返回得分、正确率、逐题对错、正确答案与解析；同时更新错题本 |
| PATCH | `/api/practice/:sessionId/answers/:questionId` | 本人 | 简答题自评 `{isCorrect}`；仅 `needsReview=1` 的题可改，写入后更新会话正确率与错题本 |
| GET | `/api/practice/history` | 登录 | 我的练习记录分页 |
| GET | `/api/practice/:id` | 本人 | 查看某次练习结果（仅已提交） |
| GET | `/api/practice/recommendations` | 登录 | 我的推荐任务列表（个人任务 + 全体任务），含分类、题量、说明与完成状态 |

**提交响应示例**

```json
{
  "sessionId": 12,
  "total": 10,
  "correctCount": 7,
  "correctRate": 0.7,
  "score": 70,
  "durationSec": 186,
  "details": [
    {
      "questionId": 3,
      "type": "multiple",
      "stem": "下列属于关系型数据库的是？",
      "options": [{ "key": "A", "text": "MySQL" }],
      "userAnswer": ["A"],
      "correctAnswer": ["A", "B"],
      "isCorrect": false,
      "analysis": "MySQL、PostgreSQL 为关系型数据库。"
    }
  ]
}
```

### 5.4 错题本

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/wrongbook` | 登录 | 支持 `category`、`mastered`、`page`、`pageSize`；返回题目、答错次数、掌握状态 |
| GET | `/api/wrongbook/:questionId` | 本人 | 错题详情，含答案与解析 |
| POST | `/api/wrongbook` | 登录 | 手动收藏 `{questionId}`；已存在则返回 409 或原记录 |
| PATCH | `/api/wrongbook/:questionId` | 本人 | `{mastered: true/false}` 切换掌握状态 |
| DELETE | `/api/wrongbook/:questionId` | 本人 | 移除错题 |

> 错题重练不单独开接口，复用 `POST /api/practice/start` 的 `mode: "wrong"`。

### 5.5 统计

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/stats/overview` | 登录 | 累计答题、答对、正确率、练习次数、未掌握错题数、今日答题数 |
| GET | `/api/stats/by-category` | 登录 | `[{category, total, correct, correctRate}]`，按正确率升序 |
| GET | `/api/stats/trend?days=7` | 登录 | `[{date, total, correct, correctRate}]`，无数据补 0 |
| GET | `/api/stats/weak` | 登录 | 薄弱分类建议（正确率最低且答题数 ≥ 5） |
| GET | `/api/stats/detail?days=7\|30` | 登录 | 个人学情明细：概览、趋势、分类、易错题、最近练习，供学情页五块卡片与图表使用 |

### 5.6 管理端

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/admin/questions` | 管理员 | 全量题目分页，含答案与解析，支持 `scope`、`status`、`category` 等筛选 |
| POST | `/api/admin/questions` | 管理员 | 新增题目 |
| PUT | `/api/admin/questions/:id` | 管理员 | 编辑题目 |
| DELETE | `/api/admin/questions/:id` | 管理员 | 彻底删除题目，`answers` / `wrongbook` / `ai_explanations` 级联清理 |
| DELETE | `/api/admin/students/:id` | 管理员 | 彻底删除学生账号，连同私有题、练习、作答、错题本、导入记录 |
| PATCH | `/api/admin/questions/:id/status` | 管理员 | 上架 / 下架 / 禁用 |
| POST | `/api/admin/questions/import` | 管理员 | 批量导入 `{questions:[...]}`，逐条校验并返回成功 / 失败明细 |
| GET | `/api/admin/categories` | 管理员 | 分类列表：分类、备注、总题量、公共题数、已上架数 |
| POST | `/api/admin/categories` | 管理员 | 新增分类 `{name, note?}` |
| PATCH | `/api/admin/categories/:id` | 管理员 | 重命名或修改备注；改名同步更新题目分类 |
| DELETE | `/api/admin/categories/:id` | 管理员 | 删除分类，其下题目归入「未分类」；系统保留分类不可删 |
| POST | `/api/admin/categories/merge` | 管理员 | 合并分类 `{sourceId, targetId}`；同步题目、`sessions.category`、`study_tasks.category` 后删除源分类 |
| GET | `/api/admin/insights/overview?days=7\|30` | 管理员 | 全局学情：totals、trend、byCategory、topWrongQuestions |
| GET | `/api/admin/insights/quality?filter=` | 管理员 | 题库质量：`all` / `high-error` / `unanswered` / `no-analysis` / `ai-pending` / `disabled` |
| GET | `/api/admin/insights/ai-usage?days=&purpose=&modelId=&userId=` | 管理员 | AI 用量：今日 / 累计调用、成功率、平均耗时、活跃用户、趋势、用途分布、明细 |
| GET | `/api/admin/students/:id/detail?days=` | 管理员 | 单个学生学情明细，口径同 `/api/stats/detail` |
| GET | `/api/admin/students/:id/sessions/:sessionId` | 管理员 | 查看该学生某次练习的逐题作答详情 |
| POST | `/api/admin/recommendations` | 管理员 | 创建推荐任务 `{userId, category?, count, note?}`；`userId` 为 null 表示全体 |
| GET | `/api/admin/stats` | 管理员 | P1：题目数、分类分布、活跃用户、累计答题 |

### 5.7 AI 接口

AI 模型配置、讲解、答疑、诊断、智能出题的接口集中在 `/api/ai/*` 与 `/api/admin/ai/*`，详见第十四章 14.8。

### 5.8 学生私有题库与文档导入

新增 `/api/my/questions`（私有题 CRUD）、`/api/my/import`（文档上传与解析任务）、`/api/admin/questions?scope=`（公共/私有/全部）与 `/api/admin/questions/:id/promote`（收录为公共题）。`POST /api/admin/import/:jobId/confirm` 新增可选 `category` 字段，用于统一覆盖本次导入所有题目的分类。完整接口、任务状态与权限校验见第十五章 15.5。

---

## 六、页面与交互

### 6.1 页面清单

| 页面 | 主要内容 | 关键交互 |
| --- | --- | --- |
| `login.html` | 账号密码登录 | 错误提示、回车提交、跳注册 |
| `register.html` | 注册 | 用户名 / 密码校验、注册成功自动登录 |
| `index.html` | 练习大厅 | 我的数据卡片（正确率 / 错题数 / 今日答题）、学情条（累计答题 / 总正确率 / 未掌握错题 / 已完成练习 / 待自评简答）、推荐任务、三种练习模式、分类快捷入口、最近记录 |
| `practice.html` | 答题页 | 进度条、题干与选项、上一题 / 下一题、答题卡、交卷确认 |
| `result.html` | 结果页 | 得分与正确率、用时、逐题解析、错题入口、再练一次；简答题显示参考答案与「我答对了 / 我答错了」自评 |
| `wrongbook.html` | 错题本 | 分类 / 掌握状态筛选、搜索、错题列表、进入重练、标记掌握、移除 |
| `stats.html` | 统计页 | 五项学情指标、总览卡片、分类正确率条形图、近 7 / 30 天趋势、易错题、推荐任务、薄弱分类提示 |
| `mybank.html` | 我的题库（学生） | 我的题目统计、文档导入、题目列表、编辑 / 删除、用我的题练习 |
| `admin.html` | 题库后台 | 题目表格、筛选、新增 / 编辑弹窗、批量导入、文档导入、上下架、删除；勾选后批量上架 / 下架 / 禁用 / 改分类；公共/私有/全部范围筛选、分类下拉、收录为公共题；分类管理、学情总览、题库质量、AI 用量、AI 模型配置、AI 出题工作台 |
| 全局组件 | 顶部导航与 AI 组件 | 「个人中心」按钮与资料 / 改密弹窗；AI 讲解 / 答疑抽屉 / 诊断卡片 |

### 6.2 关键交互细节

1. **练习大厅**：未登录直接跳登录页；有未掌握错题时，“错题重练”卡片高亮并显示数量；题库为空时提示联系管理员。
2. **答题页**：
   - 单选点击即选中并自动跳下一题（可关闭自动跳转）；
   - 多选点击切换选中状态，需手动下一题；
   - 答题卡用颜色区分已答 / 未答 / 当前题；
   - 交卷前弹窗提示“还有 N 题未作答，确定交卷？”，确认后才请求；
   - 离开页面前提示未交卷。
3. **结果页**：正确题折叠、错题展开显示解析；错题自动入错题本并在页面提示“已加入错题本”；提供“错题重练”和“返回大厅”。
4. **错题本**：默认只看未掌握；答对后自动标记掌握并有轻提示；移除需二次确认；空态给出“去练习”入口。
5. **统计页**：卡片数字与图表同源，避免口径不一致；分类正确率用 CSS 横条，低于 60% 标红；趋势用内联 SVG 折线或柱状图；无数据时显示引导而非空白。
6. **管理后台**：
   - 题目表单按题型动态显示选项设置；
   - 正确答案用复选框选择，提交前校验“至少一个答案”；
   - 批量导入提供 JSON 模板与格式说明，导入结果逐条展示失败原因；
   - 题目与账号删除均为物理删除：删除题目时，作答记录、错题本、AI 讲解随外键级联清理；删除学生账号时，其私有题、练习、作答、错题本、导入记录一并删除；
   - 分类下拉与题库表格联动，切换分类即时重新查询；
   - 题目表格首列为勾选框，表头可全选当前筛选结果；选中后出现批量条，支持批量上架 / 下架 / 禁用 / 改分类，学生私有题在批量操作中只允许禁用，其余操作自动跳过并在提示中说明。
7. **个人中心**：顶部导航「个人中心」按钮打开弹窗，学生与管理员通用；昵称用于顶部展示，邮箱仅保存展示；改密码需输入原密码，成功后其他设备的 token 失效、当前会话保持登录；保存成功给出轻提示，不跳页。
8. **分类管理**：后台独立标签页，表格列为分类、备注、总题量、公共题、已上架；行内可重命名、删除；合并需选择源分类与目标分类并二次确认，提示“合并后源分类将被删除，题目与练习记录会同步迁移”；「未分类」行隐藏删除 / 重命名按钮。
9. **学情分析**：学生学情页顶部为 5 项学情条，下方按 7 / 30 天切换趋势、分类正确率、易错题与最近练习；管理员侧「学情总览」「题库质量」「AI 用量」三个标签各自独立查询，切换时间范围或筛选项即刷新，不做全页重载。
10. **推荐任务**：管理员可按学生或全体创建任务；学生在练习大厅 / 学情页看到任务卡片，点击「开始练习」直接带 `taskId` 进入答题，完成后任务卡片显示已完成。

### 6.3 视觉与适配

- 面向学生，风格简洁清爽，主色一种、强调色一种，避免花哨；
- 桌面优先，兼容手机（答题页在手机上可单手操作）；
- 导航在 ≤720px 折叠为汉堡菜单（`.nav-menu` + `.nav-toggle`），展开后下拉菜单完整可见；
- `#nav-root` 使用 `z-index: 60`，高于页面内容，避免与 `<main>` 同为 `z-index: 1` 时下拉被遮挡；
- 学生学情条在 ≥961px 一行 5 列，≤960px 两列且第 5 项占满整行；
- 所有用户输入渲染到页面前做转义，题干与解析用 `textContent`，防止 XSS；
- 不引入外部字体与 CDN，保证离线可用。

### 6.4 AI 相关页面与组件

- 管理端「AI 模型」标签页：模型卡片列表 + 添加模型抽屉 + 测试连接 + 默认切换 + 用量概览；
- 管理端「AI 用量」标签页：今日 / 累计调用、成功率、平均耗时、活跃用户、趋势、按用途分布与调用明细；
- 管理端「AI 出题」工作台：资料输入、参数设置、生成预览、逐条编辑、勾选导入；
- 学生端：结果页每题「AI 讲解」折叠面板；右下角「AI 答疑」悬浮抽屉；统计页「AI 诊断」卡片；简答题交卷后显示 AI 参考评分与参考答案，AI 不可用时转为学生自评；
- 未配置模型时 AI 按钮置灰并提示，不影响核心功能；
- AI 返回内容先转义再渲染，禁止直接 `innerHTML`。详细交互见第十四章 14.10。

完整的视觉系统、页面蓝图、组件规范与响应式/无障碍要求见 [学习TONG-UI设计规划.md](学习TONG-UI设计规划.md)。

---

## 七、进度计划

### 7.1 前提假设

- 小组 4 人，周期 10 个工作日（两周），按课余时间投入；
- 需求在迭代 0 结束后冻结，新增需求进入 P1 池，不插队；
- 题库内容由全组共同整理，开发与录题并行。

> 若实际人数或周期不同，按“人日”等比缩放；P0 总工作量约 29 人日，4 人 × 10 天有约 11 人日缓冲。
>
> 第 7.2 节的 WBS 为**核心系统**的两个星期计划。AI 增强阶段安排在第 11–15 个工作日（约 11 人日），依赖核心 M5 验收通过，WBS 与里程碑见第十四章 14.11；时间不足时优先保模型配置、AI 讲解与答疑。
>
> v1.2 的 SQLite、文档导入与学生私有题库另计约 13 人日，实施顺序与取舍见第十五章 15.9。建议把 SQLite 放到核心迭代 0 一次到位，避免后期从 JSON 迁移。

### 7.2 WBS 与工时

| 阶段 | 任务 | 产出 | 人日 | 优先级 |
| --- | --- | --- | --- | --- |
| 迭代 0 立项与骨架 | 需求确认、目录与依赖、`db/sqlite.js`/`auth.js`、静态服务、登录注册页、SQLite 建表与种子数据 | 可登录的空壳系统，SQLite 可读写 | 2 | P0 |
| 迭代 1 题库管理 | 题目模型与校验、管理端 CRUD、批量导入、上下架、后台页面 | 管理员可维护题库 | 5 | P0 |
| 迭代 2 答题判分 | 练习大厅、开始练习、答题页、答题卡、提交判分、结果页、答案脱敏 | 完整刷题闭环 | 6 | P0 |
| 迭代 3 错题本 | 自动收录、错题列表、筛选、重练、掌握 / 移除 | 错题闭环 | 4 | P0 |
| 迭代 4 统计与打磨 | 统计接口与页面、图表、首页数据卡片、空态与错误提示、响应式 | 数据可视化完成 | 4 | P0 |
| 迭代 5 测试与交付 | 单元测试与手工用例、题库冲量到 100+、README、演示脚本与录屏 | 可答辩版本 | 3 | P0 |
| 加分项 | 排行榜、模拟考试、错题笔记等 | 按剩余时间选做 | 5 | P1 |

合计核心 P0 约 24 人日，加联调与缓冲约 29 人日。

AI 增强阶段另计约 11 人日（AI-0 至 AI-4），不纳入核心 P0 验收；详见第十四章。

### 7.3 里程碑计划

| 里程碑 | 时间 | 交付物 | 通过标准 |
| --- | --- | --- | --- |
| M0 立项完成 | 第 1 天 | 本规划、原型草图、数据字典 | 全组确认范围与分工 |
| M1 题库可用 | 第 3 天 | 管理后台、50 道种子题 | 管理员可增删改查并导入 |
| M2 刷题闭环 | 第 6 天 | 练习大厅、答题页、结果页 | 学生可完成一次练习并看到解析 |
| M3 错题闭环 | 第 8 天 | 错题本 | 答错自动收录、重练答对标记掌握 |
| M4 统计闭环 | 第 9 天 | 统计页 | 正确率与手工计算一致 |
| M5 验收交付 | 第 10 天 | 测试记录、README、演示材料 | 按第九章验收清单全部通过 |

### 7.4 每日节奏

- 每日站会 10 分钟：昨天完成、今天计划、阻塞问题；
- 每天至少一次代码合并到主分支，合并前自测；
- 第 3、6、8、9 天为集成检查点，发现偏差当天调整；
- 答辩前一天冻结功能，只修缺陷。

---

## 八、团队分工

按 4 人小组设计，可一人多岗；若 5–6 人，增加题库内容运营与测试。

| 角色 | 主要职责 | 对应任务 |
| --- | --- | --- |
| 项目经理 / 测试 | 需求与范围、进度跟踪、验收用例、演示脚本 | 迭代 0、迭代 5、每日站会 |
| 后端 A | 数据层、认证权限、题库接口与导入 | 迭代 0、迭代 1 |
| 后端 B / 全栈 | 练习会话、判分、错题本、统计聚合 | 迭代 2、迭代 3、迭代 4 |
| AI 负责人（后端兼） | 模型适配、Key 安全、Prompt、AI 接口与降级 | AI-0 至 AI-4 |
| 前端 | 全部页面、交互、图表、响应式与空态 | 迭代 1–4 与 AI 前端部分 |
| 题库运营（P1 兼岗） | 收集课程题、录入与校对、组织班级试用 | 全程并行 |

协作约定：

- 接口先定稿再开发，接口变更必须同步到本文档并通知前端；
- 分支按 `feature/模块名` 命名，主分支保持可运行；
- 提交信息写清楚模块与内容，不提交 `node_modules`；
- 共用 `js/api.js` 与 `css/global.css`，避免各页重复造轮子。

---

## 九、测试与验收

### 9.1 单元测试（`node --test`）

重点覆盖纯函数 `server/judge.js`：

| 用例 | 输入 | 期望 |
| --- | --- | --- |
| 单选答对 | 标准 `["A"]`，作答 `["A"]` | true |
| 单选答错 | 标准 `["A"]`，作答 `["B"]` | false |
| 多选全对 | 标准 `["A","C"]`，作答 `["C","A"]` | true（顺序无关） |
| 多选漏选 | 标准 `["A","C"]`，作答 `["A"]` | false |
| 多选多选 | 标准 `["A","C"]`，作答 `["A","B","C"]` | false |
| 未作答 | 标准任意，作答 `[]` | false |
| 统计正确率 | 10 题答对 7 题 | 0.7 |
| 分类聚合 | 两分类各 5 题 | 分类正确率分别正确 |
| 答案脱敏 | 原始题目 | 结果不含 `answer`、`analysis` |

当前 `node --test` 共 23 个用例。

### 9.2 手工验收用例

| 编号 | 场景 | 步骤 | 预期 |
| --- | --- | --- | --- |
| T01 | 注册登录 | 注册新用户 → 登录 | 成功进入大厅，刷新后仍登录 |
| T02 | 权限隔离 | 学生 token 调管理端新增题目 | 返回 403 |
| T03 | 答案保护 | 开始练习后查看接口响应 | 无答案与解析字段 |
| T04 | 正常判分 | 10 题答对 7 题提交 | 得分 70，逐题对错正确 |
| T05 | 未答计错 | 留 2 题不答提交 | 未答题判错，弹窗提示过未答数 |
| T06 | 错题自动收录 | 答错 3 题后打开错题本 | 恰好 3 条，次数为 1 |
| T07 | 错题去重计数 | 同一题再答错一次 | 记录仍 1 条，`wrongCount` 为 2 |
| T08 | 错题重练 | 重练答对 | 标记已掌握，默认列表不再显示 |
| T09 | 手动收藏 | 结果页收藏一道答对的题 | 错题本新增该题 |
| T10 | 移除错题 | 移除一条错题 | 列表与统计同步减少 |
| T11 | 统计准确 | 构造已知答题数据 | 总正确率、分类正确率、趋势与手工一致 |
| T12 | 空态 | 新用户直接打开错题本 / 统计 | 显示引导文案，不报错 |
| T13 | 异常输入 | 提交不存在的 session / 缺参数 | 返回 400/404，页面有提示 |
| T14 | 重启持久化 | 提交后重启服务再查看 | 数据仍在 |
| T15 | 批量导入 | 导入 50 题，其中 1 条格式错误 | 49 条成功，1 条返回失败原因 |
| T16 | 手机访问 | 同一局域网手机访问 | 页面可用，答题操作正常 |
| T17 | 推荐任务 | 管理员给某学生创建任务 → 学生登录 | 学生可见任务，带 `taskId` 开始并完成，记录归属该任务 |
| T18 | 分类合并 | 将源分类合并到目标分类 | 题目、练习记录、推荐任务的分类同步更新，源分类被删除 |
| T19 | 个人中心改密 | 在 A 设备改密 → 用旧 token 访问 B 设备 | A 保持登录，B 被要求重新登录 |
| T20 | 分类删除保护 | 删除普通分类 / 尝试删除「未分类」 | 普通分类下题目归入「未分类」；系统分类不可删、不可改名 |
| T21 | 简答自评 | AI 不可用时提交简答题 | 标记待自评，学生按参考答案自评后正确率与错题本同步更新 |
| T22 | 学情分析 | 切换 7 / 30 天查看学生与管理端学情 | 指标、趋势、分类与手工统计一致；管理员可逐题查看学生作答 |
| T23 | 题库质量 | 依次筛选高错误率、无人作答、缺少解析、AI 待复核、已禁用 | 每类结果与题目状态一致，筛选可叠加 |
| T24 | AI 用量 | 调用若干次 AI 后打开用量看板 | 调用数、成功率、平均耗时、趋势与用途分布同日志一致 |
| T25 | 移动端导航 | 宽度 ≤720px 打开任意页面 | 导航折叠为汉堡菜单，展开后菜单不被内容遮挡 |

### 9.3 验收对照

| MVP 功能 | 验收证据 |
| --- | --- |
| 题库管理 | T02、T15 + 现场演示增删改查与上下架 |
| 答题判分 | T04、T05、单元测试判分用例 |
| 错题收藏 | T06、T07、T08、T09、T10 |
| 正确率统计 | T11、T12 + 现场对照手工计算 |
| 学情分析与推荐 | T17、T22、T24 + 现场演示推荐任务闭环 |
| 分类与个人中心 | T18、T19、T20 |
| 班级可用 | T01、T16 + 至少 3 名同学试用反馈 |

### 9.4 AI 功能测试

AI 测试单独成表，覆盖模型配置、Key 安全、讲解、答疑、出题、诊断、限流与降级，共 16 条，见第十四章 14.12。核心验收不依赖 AI 用例，AI 用例在 AI 阶段单独验收。

---

## 十、风险与对策

| 风险 | 可能性 | 影响 | 对策 |
| --- | --- | --- | --- |
| 题库内容不足、质量不高 | 高 | 高 | 第 1 天启动录题，按课程章节分工；先保 100 题；建立校对规则（答案唯一、解析必填） |
| 判分规则争议（多选是否给部分分） | 中 | 中 | MVP 明确“全对才得分”，页面与 README 写清楚；部分分放 P1 |
| 进度延期 | 中 | 高 | P0/P1 分级，每周检查点；延期先砍 P1，不砍判分与错题闭环 |
| SQLite 写锁/并发等待 | 低 | 中 | WAL + `busy_timeout=5000`；交卷与导入用短事务；演示前做并发提交测试 |
| 答案被前端拿到 | 中 | 高 | 统一脱敏函数 + 代码评审 + T03 用例 |
| 越权查看他人数据 | 中 | 高 | 所有查询强制带 `userId` 条件 + 服务端校验 |
| 局域网访问失败 | 中 | 中 | 提前在教室网络测试；README 写明防火墙放行与 IP 查询方法；准备本机演示兜底 |
| 演示环境无网络 | 中 | 低 | 零 CDN、零外部依赖；`npm install` 提前完成并保留 `node_modules` |
| 组员对技术不熟 | 中 | 中 | 迭代 0 统一讲解 `db/sqlite.js`、`auth.js` 与导入模块；结对开发；接口文档先行 |
| 需求蔓延 | 高 | 中 | 需求冻结；新想法进 P1 池，由 PM 统一评估 |
| AI Key 泄露或被盗刷 | 中 | 高 | 加密存储、脱敏返回、服务端代理、日志过滤、每日限额 |
| AI 讲解/生成题出错 | 高 | 中 | 标注仅供参考、官方解析优先、生成题人工审核后发布 |
| 模型超时或供应商不可用 | 中 | 中 | 多模型切换、超时重试、失败降级，核心功能不受影响 |
| AI 调用成本超支 | 中 | 中 | 缓存、限额、maxTokens、单次题量上限、用量日志 |
| 演示现场没有可用 Key | 中 | 高 | 提前配置并测试；准备录屏兜底；未配置时核心功能仍可完整演示 |
| 文档格式不固定，解析准确率低 | 高 | 中 | AI 解析为主、规则解析兜底；必须预览人工确认；失败条目逐条给原因 |
| 学生上传私有题的内容风险 | 中 | 中 | 私有默认仅本人可见；管理员可审核/禁用；提供举报入口；不进入公共搜索 |
| SQLite 原生模块安装失败 | 中 | 高 | 优先 `better-sqlite3` 预编译包；失败时改用 Node 22 内置 `node:sqlite` 或 `sql.js`；迭代 0 先验证 |
| 学生 AI 解析成本失控 | 中 | 中 | 每用户每日限额、单文件字符与题量上限、AI 失败降级规则解析 |

---

## 十一、冷启动与全班试用

这是 B2 的核心亮点，规划单独落地：

1. **题库来源**：本学期课程习题、往届试卷、考证真题、组员整理的高频面试题；按“计算机基础 / 数据库 / 网络 / 程序设计”等分类。
2. **录入节奏**：迭代 1 结束前完成 50 题，迭代 5 前补齐 100 题以上；每题必须有答案，解析尽量写。
3. **试用组织**：第 9 天起邀请同班 5–10 名同学试用，收集“题目错误、判分疑问、页面卡顿”三类反馈，当天修复。
4. **访问方式**：主讲人电脑启动服务，同学连同一 WiFi 访问 `http://<主机IP>:3000`；README 提供查询 IP 与放行端口的步骤。
5. **数据说明**：只收集用户名与答题记录，用于个人统计，不对外公开；试用前口头说明。
6. **反馈闭环**：错题本与统计页本身就是需求验证工具，试用后根据真实使用情况调整分类与题量。

---

## 十二、成本与交付物

### 12.1 成本

| 项目 | 费用 | 说明 |
| --- | --- | --- |
| 开发环境 | 0 元 | 本机 Node.js + 浏览器 |
| 依赖 | 0 元 | 仅 Express，npm 公共源 |
| 部署 | 0 元 | 局域网本机演示 |
| AI 调用 | 0 元起，按量计费 | 由管理员自带的模型 Key 承担；可用本地 Ollama 做到完全零成本；平台不代付 |
| 可选公网部署 | 约 50–100 元/月 | 仅当需要校外访问，MVP 不要求 |

### 12.2 交付物清单

- [ ] 源码（前端页面、后端接口、数据层）
- [ ] 种子题库（100+ 题，含管理员账号）
- [ ] SQLite 数据库文件、`schema.sql`、初始化与迁移脚本
- [ ] 文档导入模块（docx / 文字版 PDF）与学生私有题库
- [ ] README（运行步骤、默认账号、功能清单、API 摘要、测试说明）
- [ ] 项目规划文档（本文）
- [ ] UI 设计规划与视觉规范（学习TONG-UI设计规划.md）
- [ ] 测试用例与测试记录
- [ ] 演示脚本、演示 PPT 或录屏
- [ ] AI 功能（模型配置、讲解、答疑、诊断、出题）与用量记录
- [ ] 班级试用反馈记录

---

## 十三、答辩演示脚本（建议 7 分钟）

1. **开场（30 秒）**：一句话说明痛点——错题散、反馈慢、不知道薄弱点；B2 用一套系统解决。
2. **管理员视角（1 分钟）**：登录管理员 → 题库列表 → 新增一道多选题 → 批量导入 → 下架一道题。
3. **学生刷题（1.5 分钟）**：注册新同学 → 选择“数据库”分类 10 题 → 故意答错 3 题 → 交卷 → 展示得分、逐题解析。
4. **错题闭环（1 分钟）**：打开错题本看到 3 题 → 重练答对 → 自动标记已掌握。
5. **学生私有题库（1 分钟）**：我的题库 → 上传一份 docx → 预览确认 → 只用自己的题练习；换另一个学生账号确认看不到。
6. **统计与价值（1 分钟）**：统计页看总正确率、分类薄弱项、近 7 天趋势；说明题库来自课程、全班可用。
7. **AI 亮点（1.5 分钟）**：
   - 管理员在「AI 模型」页手动添加一个模型 → 测试连接成功 → 设为默认；
   - 回到结果页点「AI 讲解」→ 展示结构化讲解；
   - 打开「AI 答疑」追问 → 展示流式输出；
   - 可选：粘贴一段课程资料 → AI 生成 3 道题 → 预览后导入。
8. **收尾（30 秒）**：说明 SQLite 持久化、文档导入、私有题可见性、AI 可选降级设计，以及后续可扩展（排行榜、模拟考试）。

---

## 十四、AI 能力接入方案

> 本章是 AI 增强模块的详细设计。AI 与核心刷题系统解耦：**未配置模型或模型调用失败时，题库、判分、错题本、统计全部照常运行**。建议在核心系统通过 M5 验收后，用第 11–15 个工作日实施。

### 14.1 设计原则

1. **增强不依赖**：未配置模型时，AI 入口置灰并提示；核心流程零影响。
2. **服务端代理**：浏览器只拿业务 token；模型 API Key 只存在服务端，永不下发、不写日志。
3. **模型可插拔**：管理员在页面手动添加任意模型，支持 OpenAI 兼容、Anthropic、Gemini 三类协议，多模型并存、启停、默认路由。
4. **生成必审核**：AI 生成的题目默认草稿/下架，必须管理员确认后才能发布；AI 解析标注“AI 生成，仅供参考”。
5. **成本可控**：解析结果缓存、按用户限额、限制 maxTokens、记录 token 用量。
6. **失败可降级**：超时、限流、网络错误只影响当前 AI 功能，给出可读提示，不阻塞答题。

### 14.2 AI 功能矩阵

| 编号 | 功能 | 使用角色 | 说明 | 优先级 |
| --- | --- | --- | --- | --- |
| AI-1 | 模型配置中心 | 管理员 | 手动添加/编辑/测试/启停/设默认模型，查看用量 | AI-P0（底座） |
| AI-2 | AI 题目讲解 | 学生、管理员 | 针对一道题生成“为什么对、干扰项为什么错、知识点、记忆提示”，按题缓存 | AI-P0 |
| AI-3 | AI 答疑助手 | 学生 | 基于当前题目上下文追问，流式回答；交卷前不直接给答案 | AI-P0 |
| AI-4 | AI 智能出题 | 管理员 | 粘贴课程资料/文本，生成单选、多选、判断题草稿，预览编辑后导入 | AI-P1 |
| AI-5 | AI 错题诊断 | 学生 | 结合错题与分类正确率，生成薄弱知识点和复习建议 | AI-P1 |
| AI-6 | AI 变式题 | 学生 | 对错题生成 2–3 道同知识点变式题，举一反三 | AI-P2 |
| AI-7 | AI 智能组卷 | 学生、管理员 | 按分类、难度、薄弱点自动组一套练习 | AI-P2 |
| AI-8 | AI 题目质检 | 管理员 | 查重、答案一致性检查、难度标签建议 | AI-P2 |

**推荐落地顺序**：AI-1 → AI-2 → AI-3 → AI-4 → AI-5。前三个就能形成“配置模型 → 看讲解 → 追问”的完整演示闭环；AI-4/5 是拉开差距的亮点。

### 14.3 总体架构

```text
浏览器
  ├── 管理端：AI 模型配置 / 出题工作台 / 用量日志
  └── 学生端：AI 讲解面板 / 答疑抽屉 / 诊断报告
        │  HTTPS + Bearer Token（只有业务 token，没有模型 Key）
        ▼
Express  /api/ai/* 与 /api/admin/ai/*
        ├── 鉴权、按用户限流、每日配额
        ├── Prompt 模板 + 题目/统计上下文组装
        ├── 结构化输出校验（JSON Schema）
        ├── 结果缓存（讲解、诊断）
        └── 调用日志与 token 用量
        ▼
AI Provider Adapter（server/ai/providers/*）
        ├── OpenAI 兼容（DeepSeek / 通义 / 智谱 / Moonshot / 硅基流动 / OpenAI / Ollama）
        ├── Anthropic Messages
        └── Gemini generateContent
        ▼
管理员配置的外部模型 API（Base URL + API Key + 模型 ID）
```

关键点：**AI 调用全部在后端完成**。前端不接触模型 Key；Base URL 也只做脱敏展示。

### 14.4 手动添加模型（Trae 式配置）

#### 14.4.1 页面位置与布局

`admin.html` 新增「AI 模型」标签页：

- 顶部：默认模型状态、今日调用次数、成功率；
- 模型卡片列表：显示名称、协议、模型 ID、Base URL（脱敏）、状态、默认标识、最近测试结果；
- 右上角「添加模型」按钮，打开右侧抽屉/弹窗；
- 每张卡片操作：编辑、测试连接、设为默认、启用/停用、删除。

#### 14.4.2 添加/编辑表单字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| 显示名称 | 是 | 如「DeepSeek 默认」「本地 Ollama」 |
| 接入协议 | 是 | OpenAI 兼容 / Anthropic / Gemini |
| Base URL | 是 | 如 `https://api.deepseek.com/v1`；本地 Ollama 为 `http://localhost:11434/v1` |
| API Key | 首次必填 | 密码框；保存后只显示 `sk-****3f2a`，编辑时留空表示不修改；本地 Ollama 可留空 |
| 模型 ID | 是 | 如 `deepseek-chat`、`qwen-plus`、`glm-4-flash`；可手动输入 |
| 获取模型列表 | 否 | 点击后请求 `GET {BaseURL}/models`，下拉选择并回填模型 ID |
| 温度 temperature | 否 | 0–2，默认 0.3；出题可 0.7，讲解 0.3 |
| 最大输出 maxTokens | 否 | 默认 1200，答疑可 800，出题可 2000 |
| 超时时间 | 否 | 默认 60 秒 |
| 支持 JSON 输出 | 否 | 勾选后请求带 `response_format: {type:"json_object"}` |
| 用途 | 否 | 多选：讲解 / 答疑 / 出题 / 诊断；不选则作为通用默认 |
| 启用 | 是 | 关闭后不参与路由 |
| 设为默认 | 否 | 同一时间只有一个默认模型 |

按钮：**测试连接**、**保存**。测试连接发送一条最小请求（如「只回复 OK」），展示耗时、模型返回和失败原因；失败不把 Key 写入日志。

#### 14.4.3 常用模型预设（一键填充，仍可修改）

| 服务 | 协议 | Base URL | 模型 ID 示例 |
| --- | --- | --- | --- |
| DeepSeek | OpenAI 兼容 | `https://api.deepseek.com/v1` | `deepseek-chat` |
| 通义千问（百炼） | OpenAI 兼容 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` |
| 智谱 GLM | OpenAI 兼容 | `https://open.bigmodel.cn/api/paas/v4` | `glm-4-flash` |
| Moonshot | OpenAI 兼容 | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` |
| 硅基流动 | OpenAI 兼容 | `https://api.siliconflow.cn/v1` | `deepseek-ai/DeepSeek-V3` |
| OpenAI | OpenAI 兼容 | `https://api.openai.com/v1` | `gpt-4o-mini` |
| Ollama 本地 | OpenAI 兼容 | `http://localhost:11434/v1` | `qwen2.5:7b` |
| Anthropic | Anthropic | `https://api.anthropic.com` | `claude-3-5-sonnet-latest` |
| Gemini | Gemini | `https://generativelanguage.googleapis.com` | `gemini-1.5-flash` |

> 预设只是表单填充模板，不写死供应商。管理员可以填任意兼容地址，满足「像 Trae 一样手动添加模型」。

#### 14.4.4 多模型与路由规则

- 可添加多个模型，例如「DeepSeek 出题」「qwen 答疑」「本地 Ollama 兜底」；
- 路由优先级：功能指定模型（`purposes` 命中）→ 默认模型 → 第一个启用的模型；
- 默认模型不可用（测试失败/被停用）时，自动尝试下一个启用模型；全部失败则返回「AI 暂不可用」；
- 学生端只看到功能开关，不看到模型列表与 Key；
- 管理员可随时切换默认模型，无需改代码或重启。

#### 14.4.5 Key 安全

- 使用 AES-256-GCM 加密后存入 `ai_models.apiKeyEnc`，密钥来自环境变量 `AI_SECRET`；
- 接口返回只给 `apiKeyMask`，永不返回明文；
- 日志、错误信息、前端控制台都不打印 Key；
- 删除模型时同时删除密文；
- `.env` 或系统环境变量配置 `AI_SECRET`，README 说明演示环境也要改默认值。

### 14.5 统一调用层设计

```text
server/ai/
├── index.js          # 模型路由、chat()、streamChat()、testConnection()
├── crypto.js         # API Key AES-256-GCM 加解密
├── prompts.js        # 讲解 / 答疑 / 出题 / 诊断的 Prompt 模板
├── validate.js       # 生成题目的 JSON 解析与字段校验
├── providers/
│   ├── openai.js     # /chat/completions、/models
│   ├── anthropic.js  # /v1/messages、/v1/models
│   └── gemini.js     # :generateContent、/v1beta/models
└── logger.js         # 写 ai_logs、统计 token
```

统一接口：

```js
chat({ model, messages, temperature, maxTokens, jsonMode, timeoutMs })
streamChat({ model, messages, onDelta, signal })
testConnection({ model })
listRemoteModels({ model })
```

适配器只负责三件事：拼请求、解析响应、把错误归一化。归一化错误码：

| 错误码 | 含义 | 前端提示 |
| --- | --- | --- |
| AUTH_FAILED | Key 无效/无权限 | 模型鉴权失败，请联系管理员 |
| RATE_LIMITED | 供应商限流 | AI 繁忙，请稍后再试 |
| TIMEOUT | 超时 | AI 响应超时，请重试 |
| BAD_RESPONSE | 返回格式无法解析 | AI 返回异常，请重试 |
| NETWORK | 网络不可达 | 无法连接模型服务 |
| NOT_CONFIGURED | 没有可用模型 | AI 未启用 |

重试策略：仅对 `RATE_LIMITED`、`TIMEOUT`、5xx 重试 1 次，退避 500ms；鉴权与参数错误不重试。

流式输出：SSE，事件 `delta`（增量文本）、`done`（用量）、`error`（错误码）；前端用 `fetch` + `ReadableStream` 解析，支持「停止生成」。

### 14.6 各功能实现要点

#### AI-2 AI 题目讲解

- 输入：题干、选项、正确答案、官方解析、分类、难度；
- 输出结构化 JSON：`summary`（一句话结论）、`whyCorrect`（正确项原因）、`whyWrong`（干扰项逐项原因）、`knowledgePoints`（知识点数组）、`mnemonic`（记忆提示）；
- 缓存：`ai_explanations` 按 `questionId + modelId` 存储；题目更新时失效；
- 页面：结果页每题「AI 讲解」折叠面板；首次生成显示 loading，缓存命中直接显示；
- 失败降级：显示官方解析，附「AI 讲解暂不可用」。

Prompt 约束（摘要）：

```text
你是计算机课程助教。根据题目、正确答案和选项，用中文讲解。
只输出 JSON，不要 Markdown 代码块。字段：summary、whyCorrect、
whyWrong（数组，每项含 key 和 reason）、knowledgePoints（字符串数组）、mnemonic。
不得编造题目之外的事实；不确定时在 summary 中说明。
```

#### AI-3 AI 答疑助手

- 入口：答题页/结果页右下角「AI 答疑」抽屉；
- 上下文：当前题目、选项、分类；**交卷前不传正确答案与解析**，系统提示词要求「只引导思路，不直接给答案」；交卷后可结合答案讲解；
- 多轮：只保留最近 6 轮，单条用户输入限制 500 字；
- 输出：流式；支持停止；回答后提示「AI 生成，仅供参考」；
- 记录：`ai_logs` 记录 feature、tokens、耗时、状态；不记录完整对话正文，保护隐私。

#### AI-4 AI 智能出题

- 入口：`admin.html` →「AI 出题」工作台；
- 输入：资料文本（≤8000 字）、题量（1–10）、题型（单选/多选/判断）、分类、难度；
- 流程：资料分片 → 生成 JSON 草稿 → 解析校验 → 表格预览 → 管理员可编辑/删除 → 勾选导入；
- 校验规则：
  - `type` 合法；选项 2–6 个且 key 唯一；
  - `answer` 必须是选项 key 的非空子集；单选/判断恰好 1 个答案；
  - 判断题固定「A 正确 / B 错误」；
  - 题干非空、去重（与现有题目标准化题干比对）；
  - 不合格条目单独返回原因，不阻塞其它条目；
- 生成题目写入时：`aiGenerated: true`、`source: "ai"`、`status: "hidden"`，必须管理员确认后上架；
- 成本控制：单次最多 10 题，批量生成时分批请求，展示进度。

#### AI-5 AI 错题诊断

- 输入：用户分类正确率、未掌握错题题干、最近 7 天答题趋势；
- 输出：`weakPoints`（薄弱知识点 + 原因 + 建议）、`plan`（未来 3–7 天复习安排）、`encouragement`；
- 缓存：同一用户同一天只生成一次（`ai_reports`），手动刷新可重新生成（计入配额）；
- 页面：统计页「生成 AI 诊断」按钮，结果以卡片展示；
- 免责声明：AI 建议仅供参考，实际以课程要求为准。

#### AI-6/7/8（P2）

- 变式题：基于错题生成同知识点新题，标记 `source: "ai-variant"`，答题记录单独标记，不混入正式正确率；
- 智能组卷：按分类、难度分布、薄弱点选题；可先规则组卷，AI 只负责解释组卷理由；
- 题目质检：查重（题干相似度）、答案一致性、难度建议，输出问题列表供管理员处理。

### 14.7 数据模型新增

#### ai_models（模型配置）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| name | string | 显示名称 |
| provider | string | `openai` / `anthropic` / `gemini` |
| baseUrl | string | 接口地址 |
| apiKeyEnc | string | AES-256-GCM 密文 |
| apiKeyMask | string | 脱敏展示，如 `sk-****3f2a` |
| modelId | string | 模型 ID |
| temperature | number | 默认 0.3 |
| maxTokens | number | 默认 1200 |
| timeoutMs | number | 默认 60000 |
| supportsJson | boolean | 是否支持 JSON 输出 |
| purposes | array | `explain` / `chat` / `generate` / `diagnose` |
| enabled | boolean | 是否启用 |
| isDefault | boolean | 是否默认（全局唯一） |
| lastTestAt / lastTestOk / lastTestError | string/boolean/string | 最近测试 |
| createdAt / updatedAt | string | ISO 时间 |

#### ai_explanations（讲解缓存）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| questionId | number | 题目 ID |
| modelId | number | 生成模型 |
| content | string | 结构化 JSON 字符串 |
| createdAt | string | ISO 时间 |

唯一约束：`questionId + modelId`。

#### ai_reports（诊断报告）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| userId | number | 用户 |
| date | string | `YYYY-MM-DD` |
| modelId | number | 生成模型 |
| content | string | 报告 JSON |
| createdAt | string | ISO 时间 |

唯一约束：`userId + date`（每天一份，可覆盖）。

#### ai_logs（调用日志）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 自增主键 |
| userId | number | 调用人 |
| modelId | number | 模型 |
| feature | string | `explain` / `chat` / `generate` / `diagnose` / `test` |
| requestChars | number | 输入字符数（不存正文） |
| promptTokens / completionTokens | number | token 用量（供应商返回时记录） |
| latencyMs | number | 耗时 |
| status | string | `success` / `error` |
| errorCode | string | 归一化错误码 |
| createdAt | string | ISO 时间 |

`questions` 增加：`aiGenerated`（boolean）、`source`（`manual` / `import` / `ai` / `ai-variant`）、`qualityStatus`（`pending` / `approved`）。

### 14.8 API 新增

#### 14.8.1 管理端：模型配置

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/ai/models` | 模型列表（Key 脱敏），含默认、状态、最近测试 |
| POST | `/api/admin/ai/models` | 新增模型，保存时加密 Key |
| PUT | `/api/admin/ai/models/:id` | 编辑；Key 留空表示不修改 |
| DELETE | `/api/admin/ai/models/:id` | 删除模型 |
| POST | `/api/admin/ai/models/:id/test` | 测试连接，返回耗时与回复 |
| POST | `/api/admin/ai/models/:id/default` | 设为默认 |
| GET | `/api/admin/ai/models/:id/remote-models` | 拉取供应商模型列表 |
| GET | `/api/admin/ai/logs?page=&feature=` | 调用日志与用量汇总 |

新增模型请求示例：

```json
{
  "name": "DeepSeek 默认",
  "provider": "openai",
  "baseUrl": "https://api.deepseek.com/v1",
  "apiKey": "sk-xxxxxxxx",
  "modelId": "deepseek-chat",
  "temperature": 0.3,
  "maxTokens": 1200,
  "timeoutMs": 60000,
  "supportsJson": true,
  "purposes": ["explain", "chat", "generate", "diagnose"],
  "enabled": true,
  "isDefault": true
}
```

响应中不出现 `apiKey`、`apiKeyEnc`，只出现 `apiKeyMask`。

测试连接响应示例：

```json
{
  "ok": true,
  "latencyMs": 842,
  "model": "deepseek-chat",
  "reply": "OK"
}
```

#### 14.8.2 功能接口

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/ai/status` | 登录 | 返回 `{enabled, features:{explain,chat,generate,diagnose}, defaultModelName}` |
| POST | `/api/ai/explain` | 登录 | `{questionId}` → 结构化讲解（优先缓存） |
| POST | `/api/ai/chat` | 登录 | SSE 流式答疑，`{questionId?, sessionId?, messages[]}` |
| POST | `/api/ai/diagnose` | 登录 | 生成/读取当日诊断报告 |
| POST | `/api/admin/ai/generate-questions` | 管理员 | `{sourceText, count, types, category, difficulty}` → 草稿题目数组 + 校验结果 |
| POST | `/api/admin/ai/questions/:id/explain` | 管理员 | 为题目生成并保存 AI 解析 |
| POST | `/api/ai/variants` | 登录 | P2：`{questionId, count}` → 变式题 |

SSE 事件格式：

```text
event: delta
data: {"text":"这道题考查的"}

event: done
data: {"usage":{"promptTokens":120,"completionTokens":80}}

event: error
data: {"code":"TIMEOUT","message":"AI 响应超时，请重试"}
```

### 14.9 安全、成本与降级

| 主题 | 措施 |
| --- | --- |
| API Key | AES-256-GCM 加密存储；返回脱敏；不写日志；仅管理员可改 |
| 服务端代理 | 浏览器不直连供应商；避免 Key 暴露与 CORS 问题 |
| 权限 | 模型配置仅管理员；学生只能用功能，不能读模型配置 |
| SSRF | Base URL 仅允许 http/https；生产环境禁止私网/回环地址；课程演示允许 `localhost` 跑 Ollama，但 README 标注风险 |
| Prompt 注入 | 题目/资料作为数据放入分隔符；系统提示明确边界；生成结果必须过 Schema 校验；不执行模型返回的任何代码或指令 |
| 内容安全 | 生成内容需管理员审核；学生端展示免责声明 |
| 隐私 | 不发送用户名、手机号；诊断只发统计与题干；日志不存对话正文 |
| 限流 | 每用户每日：讲解 50 次、答疑 30 条、出题 20 批、诊断 5 次；全局并发 3 |
| 成本 | 解析缓存、限制 maxTokens、单次出题 ≤10 道、日志记录 token；模型由管理员自带 Key，平台不代付 |
| 超时与重试 | 默认 60 秒；仅对限流/超时/5xx 重试 1 次 |
| 降级 | 未配置模型 → AI 入口置灰并提示；调用失败 → 当前功能提示错误，核心答题不受影响；多模型自动切换 |

### 14.10 前端交互与组件

- `js/ai.js`：统一封装 `getStatus`、`explain`、`chatStream`、`diagnose`、模型 CRUD；SSE 解析与中断；
- `js/markdown-lite.js` 或内联函数：先转义 HTML，再支持标题、列表、加粗、代码等有限 Markdown，禁止直接 `innerHTML` 渲染模型原文；
- 管理端「AI 模型」标签页：模型卡片 + 添加抽屉 + 测试结果 + 默认切换 + 用量概览；
- 管理端「AI 出题」工作台：左侧资料输入，右侧参数，生成后表格预览、逐条编辑、勾选导入；
- 学生端：
  - 结果页每题「AI 讲解」折叠面板；
  - 右下角悬浮「AI 答疑」按钮，打开抽屉；
  - 统计页「AI 诊断」卡片；
  - 答题中 AI 入口提示「交卷后可查看解析」，避免作弊；
- 统一状态：未配置模型时按钮置灰 + tooltip「管理员尚未配置 AI 模型」；请求中 loading；失败 toast + 重试按钮。

### 14.11 AI 阶段进度（第 11–15 个工作日）

前提：核心 P0 已通过 M5 验收；由 2 名后端 + 1 名前端 + 1 名测试并行。

| 阶段 | 任务 | 产出 | 人日 |
| --- | --- | --- | --- |
| AI-0 模型底座 | `ai_models` 表、Key 加密、三类适配器、模型配置页、测试连接、默认路由 | 可手动添加并测试模型 | 3 |
| AI-1 讲解与答疑 | Prompt、讲解缓存、结果页面板、SSE 答疑抽屉、限流 | 讲解 + 答疑可用 | 2.5 |
| AI-2 智能出题 | 资料输入、生成、Schema 校验、预览编辑、导入、去重 | 管理员可 AI 出题 | 2.5 |
| AI-3 错题诊断 | 统计聚合、诊断 Prompt、报告缓存、统计页卡片 | 诊断报告可用 | 1.5 |
| AI-4 测试与文档 | AI 用例、降级验证、Key 安全检查、README、演示脚本 | AI 版本可答辩 | 1.5 |

合计约 11 人日；若时间不足，优先保 AI-0、AI-1，砍 AI-2/3。

里程碑：

| 里程碑 | 时间 | 通过标准 |
| --- | --- | --- |
| AI-M1 模型可用 | 第 12 天 | 管理员添加模型并测试成功，Key 脱敏 |
| AI-M2 讲解答疑 | 第 13 天 | 结果页生成讲解，答疑流式可中断 |
| AI-M3 出题诊断 | 第 14 天 | 生成 5 题通过校验并导入；诊断报告生成 |
| AI-M4 AI 验收 | 第 15 天 | 14.12 验收清单全部通过 |

### 14.12 AI 验收清单

| 编号 | 场景 | 预期 |
| --- | --- | --- |
| A01 | 添加 OpenAI 兼容模型并测试 | 测试成功，显示耗时；列表 Key 为 `sk-****` |
| A02 | 错误 Key 测试 | 提示鉴权失败，不泄露 Key |
| A03 | 编辑模型不填 Key | 保留原 Key，功能正常 |
| A04 | 设置默认模型 | 全局唯一，学生端状态显示该模型名称 |
| A05 | 停用唯一模型 | AI 入口置灰，核心答题正常 |
| A06 | 未配置任何模型 | 核心功能全通过，AI 功能有明确提示 |
| A07 | 生成 AI 讲解 | 10 秒内返回结构化内容；二次打开命中缓存 |
| A08 | 提交前 AI 答疑 | 不直接给出正确答案，只引导思路 |
| A09 | 提交后 AI 答疑 | 可结合答案讲解，流式输出可停止 |
| A10 | AI 出题 | 生成 5 题全部通过 Schema 校验；错误条目有原因 |
| A11 | AI 生成题导入 | 默认下架，管理员确认后上架 |
| A12 | AI 诊断 | 基于真实统计生成薄弱点与建议 |
| A13 | 限流 | 超过每日配额提示「今日 AI 次数已用完」 |
| A14 | 模型超时/断网 | 当前功能提示失败，答题、错题本、统计不受影响 |
| A15 | 多模型切换 | 默认模型故障时可切换另一模型继续使用 |
| A16 | Key 安全检查 | 前端响应、日志、错误信息均无明文 Key |

### 14.13 AI 风险与对策

| 风险 | 可能性 | 影响 | 对策 |
| --- | --- | --- | --- |
| 模型幻觉，讲解/答案错误 | 高 | 中 | AI 内容标注仅供参考；官方解析优先；生成题必须人工审核 |
| API Key 泄露 | 中 | 高 | 加密存储、脱敏返回、服务端代理、日志过滤、权限控制 |
| 调用成本超支 | 中 | 中 | 缓存、限额、maxTokens、单次题量上限、用量日志 |
| 响应慢/超时 | 中 | 中 | 流式输出、60 秒超时、重试 1 次、失败降级 |
| 供应商服务不可用 | 中 | 中 | 多模型配置、快速切换默认、本地 Ollama 兜底 |
| 生成题质量差/重复 | 高 | 中 | Schema 校验、题干去重、预览编辑、默认下架 |
| Base URL 指向内网（SSRF） | 低 | 高 | 协议校验；生产禁私网；演示环境限定本机并说明 |
| 学生用 AI 直接要答案 | 中 | 中 | 交卷前不传答案；提示词约束；入口提示 |
| 隐私与合规 | 低 | 中 | 不传个人信息；日志不存正文；README 说明 |
| 演示现场无网络/无 Key | 中 | 高 | 提前准备可用 Key；录屏兜底；未配置时核心功能仍可完整演示 |

### 14.14 配置与初始化

- `AI_SECRET` 用于加密模型 Key，必须配置为 32 位以上随机字符串；缺失时拒绝保存模型并提示；
- **添加模型完全在页面完成**，环境变量只负责保护 Key，不是添加模型的前提；
- 不引入 `dotenv` 依赖，支持三种方式：
  - 系统环境变量；
  - PowerShell：`$env:AI_SECRET="your-random-secret"; node server.js`；
  - Node 20.6+：`node --env-file=.env server.js`；
- 复制 `server/data/` 到另一台机器时，必须同时提供相同的 `AI_SECRET`，否则已保存的 Key 无法解密，需要重新添加模型；
- README 写明：演示环境的 Key 建议使用限额账号，答辩后及时在供应商后台作废。

---

## 十五、文档导入、学生私有题库与 SQLite 数据层

> 本章是 v1.2 的范围扩展，优先级高于第三章的 JSON 数据层与第五章的管理员题库接口。核心变化：SQLite 持久化、Word/PDF 文档导入、学生可上传私有题目。

### 15.1 已确认的需求

| 决策 | 结论 | 影响 |
| --- | --- | --- |
| 题库文档格式 | 不固定 | 以 AI 解析为主，规则解析兜底，必须人工预览确认 |
| PDF 类型 | 文字版 PDF | 用文本提取，不做 OCR；扫描 PDF 不在本期范围 |
| 数据库 | SQLite | 单文件、零服务、事务、外键、备份简单 |
| 学生上传 | 可以，自己使用 | 新增私有题库与归属/可见性模型 |

不在本期范围：扫描 PDF OCR、公式/图片题识别、学生私有题公开分享、私有题排行榜。

### 15.2 角色、归属与可见性

| 能力 | 学生 | 管理员 |
| --- | --- | --- |
| 上传文档、导入题目 | 是（仅自己的私有题库） | 是（公共题库） |
| 创建 / 编辑 / 删除自己的私有题 | 是 | 是 |
| 查看 / 练习自己的私有题 | 是 | 是 |
| 查看他人私有题 | 否 | 是（只读审核） |
| 编辑他人私有题 | 否 | 否 |
| 禁用违规私有题 | 否 | 是 |
| 收录私有题为公共题 | 否 | 是（P1，复制一份） |
| 编辑公共题 | 否 | 是 |

**可见性规则：**

- `visibility = 'public'`：所有学生可搜索、抽题、练习；由管理员维护。
- `visibility = 'private'`：只有 `ownerId` 本人可看、可练、可改；管理员只读审核，可禁用或收录。
- 私有题**不进入**他人搜索、分类统计、随机抽题、错题本。
- 私有题默认 `status = 'draft'`，导入确认后变 `published`；`disabled` 表示停用（学生不可见），不是删除。
- 管理员收录私有题时**复制**为公共题，原私有题保持不变，避免影响学生自己的练习记录。

### 15.3 文档导入流程

```text
上传 .docx / .pdf / .txt / .md / .json
        ↓
文件校验（大小、扩展名、MIME、随机文件名）
        ↓
文本提取（mammoth / pdf-parse / fs）
        ↓
题目解析（AI 优先，规则兜底）
        ↓
Schema 校验 + 选项/答案校验 + 去重
        ↓
预览表（可编辑、删除、逐条原因）
        ↓
确认导入（SQLite 事务）
```

**格式支持：**

| 格式 | 处理 | 说明 |
| --- | --- | --- |
| `.docx` | `mammoth` 提取文本/HTML | 主支持格式，保留段落、列表、表格 |
| `.pdf`（文字版） | `pdf-parse` 或 `pdfjs-dist` | 双栏/表格可能乱，必须预览校对 |
| `.txt` / `.md` | 直接读取 | 适合粘贴资料 |
| `.json` | 直接按现有批量模板解析 | 最稳的兜底 |
| `.doc`（老格式） | 先转 `.docx` | 不直接解析二进制 |
| 扫描 PDF | 不支持 | 本期不做 OCR |

**解析策略：**

1. **AI 解析（主）**：调用已配置模型，把文本转成严格 JSON；要求题型、题干、选项、答案、解析、分类、难度齐全；输出后用 `validateQuestion` 校验，失败条目保留原因。
2. **规则解析（兜底）**：识别常见题号、`A.` 选项、`答案：`、`解析：` 格式；没有模型或 AI 失败时仍可导入。
3. **手工编辑**：预览表允许逐条修改；规则解析失败时，至少保留提取出的文本，管理员/学生可手工粘贴成题。

**任务状态：**

```text
queued → extracting → parsing → ready → imported
                              ↘ failed
```

- 上传接口立即返回 `jobId`，前端轮询任务状态；
- `ready` 时返回草稿数组与失败原因；
- 用户勾选后调用 `confirm`，在事务中写入题目；
- 单文件上限 10MB、5 万字符、200 题；超时 60 秒；
- 学生 AI 解析 5 份/日，管理员 20 份/日；规则解析同样计数，防止滥用。

**默认归属：**

- 学生导入：`visibility='private'`、`ownerId=当前用户`、`status='published'`、`source='import'`；
- 管理员导入：`visibility='public'`、`ownerId=NULL`、`status='hidden'`，确认上架后变 `published`；
- AI 生成题：额外标记 `aiGenerated=1`、`qualityStatus='pending'`，必须人工确认。

### 15.4 SQLite 数据层

**驱动选择：**

- 首选 `better-sqlite3`：同步 API、事务简单、预编译语句、Windows 有预编译包；
- 若安装失败：Node 22+ 可用内置 `node:sqlite`；或退回 `sql.js`（纯 WASM，需手动持久化）；
- 迭代 0 必须先跑通一次 `npm install better-sqlite3` 与建表，避免后期返工。

**连接与 PRAGMA：**

```js
import Database from 'better-sqlite3';
export const db = new Database('server/data/b2.sqlite');
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
```

建表顺序为 `users` → `questions` → `sessions` → `answers` → `wrongbook` → `ai_*` → `import_jobs`；外键依赖该顺序。

**核心表：**

```sql
CREATE TABLE IF NOT EXISTS questions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  ownerId       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  visibility    TEXT NOT NULL DEFAULT 'public'
                CHECK (visibility IN ('public','private')),
  type          TEXT NOT NULL CHECK (type IN ('single','multiple','judge')),
  stem          TEXT NOT NULL,
  options       TEXT NOT NULL CHECK (json_valid(options)),
  answer        TEXT NOT NULL CHECK (json_valid(answer)),
  analysis      TEXT,
  category      TEXT NOT NULL DEFAULT '未分类',
  difficulty    TEXT NOT NULL DEFAULT 'medium'
                CHECK (difficulty IN ('easy','medium','hard')),
  status        TEXT NOT NULL DEFAULT 'published'
                CHECK (status IN ('draft','published','hidden','disabled')),
  source        TEXT NOT NULL DEFAULT 'manual'
                CHECK (source IN ('manual','import','ai','promoted')),
  aiGenerated   INTEGER NOT NULL DEFAULT 0,
  qualityStatus TEXT NOT NULL DEFAULT 'approved'
                CHECK (qualityStatus IN ('pending','approved','rejected')),
  contributedBy INTEGER REFERENCES users(id) ON DELETE SET NULL,
  createdBy     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  createdAt     TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_questions_visibility_status
  ON questions(visibility, status);
CREATE INDEX IF NOT EXISTS idx_questions_owner_status
  ON questions(ownerId, status);
CREATE INDEX IF NOT EXISTS idx_questions_category
  ON questions(category);

CREATE TABLE IF NOT EXISTS import_jobs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  userId      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope       TEXT NOT NULL CHECK (scope IN ('private','public')),
  filename    TEXT NOT NULL,
  fileType    TEXT NOT NULL,
  parseMode   TEXT NOT NULL CHECK (parseMode IN ('ai','rule')),
  status      TEXT NOT NULL
              CHECK (status IN ('queued','extracting','parsing','ready','imported','failed')),
  total       INTEGER NOT NULL DEFAULT 0,
  success     INTEGER NOT NULL DEFAULT 0,
  failed      INTEGER NOT NULL DEFAULT 0,
  resultJson  TEXT,
  error       TEXT,
  createdAt   TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_import_jobs_user_created
  ON import_jobs(userId, createdAt);
```

**其余表：**

- `users`、`sessions`、`answers`、`wrongbook`、`ai_models`、`ai_explanations`、`ai_reports`、`ai_logs` 按第四章字段建表；
- `answers.questionId`、`wrongbook.questionId` 外键引用 `questions(id)`；
- `wrongbook` 增加 `UNIQUE(userId, questionId)`；
- `ai_models.purposes`、`ai_reports` 的统计快照用 TEXT 存 JSON。

**事务规则：**

- 交卷：`sessions` 更新 + `answers` 批量插入 + `wrongbook` upsert + 统计字段更新，同一事务；
- 导入确认：选中的题目批量插入 + `import_jobs` 状态更新，同一事务；
- 任何一条失败，整体回滚，预览表保留，用户可修正后重试。

**持久化与备份：**

- 数据文件：`server/data/b2.sqlite`；WAL 模式会产生 `-wal` / `-shm`，备份前执行 `PRAGMA wal_checkpoint(TRUNCATE)`；
- 备份：复制 `b2.sqlite` 或执行 `VACUUM INTO 'backup/b2-YYYYMMDD.sqlite'`；
- 从 JSON 迁移：`server/db/migrate-json.js` 读取旧 `users/questions/sessions/answers/wrongbook.json`，一次性写入 SQLite；
- 初始化：`server/db/init.js` 执行 `schema.sql` 并调用 `seed.js`。

### 15.5 API 新增与调整

**学生私有题库：**

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/my/questions?status=&category=` | 只返回 `ownerId=当前用户` 的题 |
| POST | `/api/my/questions` | 手工新增私有题，默认 `published` |
| PUT | `/api/my/questions/:id` | 只能改自己的题 |
| DELETE | `/api/my/questions/:id` | 物理删除，关联作答记录、错题本、AI 讲解级联清理 |
| GET | `/api/my/questions/categories` | 自己的分类与数量 |
| POST | `/api/my/import` | `multipart/form-data`，返回 `jobId` |
| GET | `/api/my/import/:jobId` | 查询任务与草稿 |
| POST | `/api/my/import/:jobId/confirm` | 勾选后事务导入 |

**管理员题库：**

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/questions?scope=public\|private\|all&ownerId=` | 公共/私有/全部；私有只读 |
| PATCH | `/api/admin/questions/:id/status` | 上架、下架、禁用 |
| POST | `/api/admin/questions/:id/promote` | 复制为公共题，默认 `hidden` |
| POST | `/api/admin/import` | 公共题库文档导入 |
| GET | `/api/admin/import/:jobId` | 任务与草稿 |
| POST | `/api/admin/import/:jobId/confirm` | 事务导入；可选 `category` 统一覆盖本次所有题目分类 |

**练习抽题：**

- `mode='category' | 'random' | 'wrong'`：`(visibility='public' AND status='published') OR (ownerId=当前用户 AND status='published')`；
- `mode='mine'`：仅 `ownerId=当前用户 AND status='published'`；
- 管理员练习：公共题 + 自己的私有题，不抽其他学生的私有题；
- 所有 `/api/my/*` 必须校验 `ownerId=req.user.id`；`/api/admin/*` 必须 `requireAdmin`；
- 私有题不得出现在公共搜索、公开分类统计、他人错题本。

### 15.6 页面与交互变化

- 学生端导航变为：**练习 / 我的题库 / 错题本 / 学情**；
- 新增 `mybank.html`：
  - 顶部：我的题目数、已上架、草稿、已下架；
  - 主按钮：`导入文档` / `新增题目`；
  - 列表：题号、题型、分类、来源、状态、更新时间、操作；
  - 操作：编辑、删除、上架/下架、用我的题练习；
- 导入抽屉：
  1. 选择文件（`.docx` / `.pdf` / `.txt` / `.md` / `.json`）；
  2. 解析方式：AI 解析 / 规则解析；
  3. 分类与难度默认值；
  4. 上传后显示任务进度；
  5. 预览表逐条编辑、勾选；
  6. 确认导入；
- 管理员题库增加范围筛选：公共题库 / 学生私有 / 全部；私有行显示 `owner`，操作只有「查看、禁用、收录为公共题」；
- 视觉与线框见 [学习TONG-UI设计规划.md](学习TONG-UI设计规划.md) 6.12。

### 15.7 统计口径

- 学生统计只统计**自己做过的题**，包含公共题与自己私有题；私有题只影响本人；
- 分类正确率按 `answers` 聚合，不要求题目属于公共题库；
- 管理员全局统计：公共题数、私有题数、导入任务数、活跃用户、AI 调用量；不向其他学生展示私有题干；
- 题目被禁用/删除后，历史 `answers` 保留；结果页与错题本显示「题目已下架」，不再参与新练习。

### 15.8 安全与合规

- **归属校验**：每个 `/api/my/*` 接口先查 `ownerId`，再执行读写；不能只靠前端隐藏按钮；
- **文件上传**：扩展名 + MIME 双校验、10MB 上限、随机文件名、存 `uploads/imports/`、不暴露静态目录、导入后清理；
- **解析安全**：只提取文本，不执行宏、不渲染 HTML；PDF 解析设超时与页数上限；
- **AI 数据**：文档文本会发送给模型供应商；界面明确提示「请勿上传含个人隐私/未公开资料的文档」；
- **配额**：学生 AI 解析 5 份/日、管理员 20 份/日；超限提示「今日导入额度已用完」；
- **内容治理**：私有题默认仅本人可见；管理员可禁用违规题；提供举报入口；
- **XSS**：题干、选项、解析全部用 `textContent` 渲染；AI 返回先转义；
- **SQL 注入**：全部使用预编译语句，不拼接 SQL。

### 15.9 进度与取舍

| 任务 | 人日 | 说明 |
| --- | --- | --- |
| SQLite schema、Repository、JSON 迁移 | 2.5 | 迭代 0 完成，后续不再用 JSON 写业务 |
| 学生私有题库 CRUD + 抽题 + 导航 | 2.5 | 手工新增、编辑、删除、只用我的题练习 |
| 文档导入（docx / 文字版 PDF）+ 规则解析 + 预览 | 3 | 不依赖 AI 也能用 |
| AI 解析 + Schema 校验 + 配额 | 2.5 | 依赖 AI-0 模型配置 |
| 管理员范围筛选、禁用、收录公共题 | 1.5 | 收录为 P1 |
| 测试、文档、演示脚本 | 1 | 权限、持久化、导入用例 |
| 合计 | 13 | 不含核心 10 天与 AI 11 人日 |

**取舍：**

- P0：SQLite + 学生私有题库（手工新增）+ 公共题练习；
- P1：docx / 文字版 PDF + 规则解析 + 预览确认；
- P2：AI 解析、管理员收录公共题、配额与用量；
- 时间不足时：先砍 AI 解析，保留「规则解析 + 手工编辑」；再砍收录公共题；
- 不建议砍 SQLite：它是私有题库、事务与持久化的基础。

### 15.10 验收清单

| 编号 | 场景 | 预期 |
| --- | --- | --- |
| S01 | 重启服务 | SQLite 中题库、用户、答题记录不丢 |
| S02 | 备份 `b2.sqlite` 后换机恢复 | 数据完整，Key 需同一 `AI_SECRET` 才能解密 |
| S03 | 管理员导入 docx 20 题 | 预览显示成功/失败，确认后公共题库可见 |
| S04 | 学生导入 docx 10 题 | 仅本人可见、可练；另一个学生看不到 |
| S05 | 管理员查看学生私有题 | 只读可见，不能改内容；可禁用 |
| S06 | 学生 AI 解析混乱文档 | 合法题通过，非法题给原因；不直接入库 |
| S07 | 未配置 AI 模型 | 规则解析 + 手工编辑仍可导入 |
| S08 | 学生超过每日导入额度 | 提示额度用完，核心功能不受影响 |
| S09 | 私有题搜索/抽题隔离 | 其他学生搜索、随机、分类练习均不出现 |
| S10 | 删除有答题记录的私有题 | 物理删除，作答记录与错题本条目级联清理，学情实时更新 |
| S11 | 导入确认中途失败 | 事务回滚，不产生半份题库，预览仍可重试 |
| S12 | 上传伪装文件 / 超大文件 | 被拒绝并给出明确原因，不写入磁盘 |

---

## 十六、学情分析与个性化推荐（v1.3）

本章覆盖 v1.3 新增的五块能力：**分类管理、个人中心、学情分析、个性化推荐、简答题评分与自评**。它们都建立在既有 `questions`、`sessions`、`answers`、`wrongbook` 之上，不改变核心判分闭环；数据层新增见 4.7、4.8，接口见 5.1–5.8 与本章 16.7。

### 16.1 功能定位与总览

| 模块 | 定位 | 主要使用人 | 数据来源 |
| --- | --- | --- | --- |
| 分类管理 | 把「分类」从题目字段升级为可维护的字典，支持重命名、合并、删除 | 管理员 | `categories`、`questions`、`sessions`、`study_tasks` |
| 个人中心 | 一个弹窗完成昵称、邮箱与密码维护，学生与管理员通用 | 全部登录用户 | `users` |
| 学情分析 | 学生看自己的五维学情；管理员看全局趋势、题库质量与 AI 用量 | 学生 / 管理员 | `answers`、`sessions`、`wrongbook`、`questions`、`ai_logs` |
| 个性化推荐 | 管理员下发练习任务，学生按任务开练，形成「诊断 → 推荐 → 练习 → 复诊」闭环 | 管理员 / 学生 | `wrongbook`、`answers`、`study_tasks`、`sessions` |
| 简答评分 | 简答题由 AI 参考评分；AI 不可用时学生对照参考答案自评 | 学生 | `answers`、`questions`、AI 模型配置 |

设计原则：

- **只做加法**：新功能不改变已有练习、判分、错题本的数据口径；
- **实时聚合**：学情数据全部从明细表现算，不额外维护汇总表，课程数据量下足够快；
- **可解释**：推荐任务必须带分类与说明，学生知道「为什么练这些」；
- **可降级**：AI 不可用时简答题转为自评，推荐与统计不依赖 AI。

### 16.2 分类管理

**定位**：让管理员像维护标签一样维护分类，避免题库里出现「网络」「计算机网络」「网络基础」等多个近义分类。

**页面**：管理后台新增「分类管理」标签页，列表列固定为：分类、备注、总题量、公共题、已上架。

| 操作 | 行为 |
| --- | --- |
| 新增 | 输入分类名与备注；名称唯一，重复时拒绝并提示 |
| 重命名 | 修改 `categories.name`，同步更新该分类下所有题目的 `questions.category` |
| 合并 | 选择源分类与目标分类，事务内把题目、`sessions.category`、`study_tasks.category` 改为目标分类，再删除源分类 |
| 删除 | 该分类下题目统一归入「未分类」，随后删除分类记录 |

规则与边界：

- 「未分类」是系统保留分类，不可删除、不可改名；
- 合并的源与目标不能相同；合并后源分类不再出现在筛选与分类列表中；
- 分类与题目按**名称**关联，不建外键，因此改名与合并必须在同一事务内同步所有引用；
- 启动时若 `categories` 为空，会从公共题的 `questions.category` 去重回填；
- 分类删除不删除题目，只改变题目的 `category`，历史答题记录不受影响。

**相关接口**：`GET/POST /api/admin/categories`、`PATCH/DELETE /api/admin/categories/:id`、`POST /api/admin/categories/merge`。

### 16.3 个人中心

**定位**：登录用户维护自己的展示信息与密码，不进入独立页面，减少导航层级。

**交互**：

- 顶部导航右侧「个人中心」按钮打开弹窗，学生端与管理后台共用同一组件；
- 昵称用于顶部导航展示，为空时回退显示用户名；
- 邮箱只作为联系方式保存与展示，不作为登录凭证；
- 修改密码必须输入原密码，校验失败返回 400 并提示「原密码不正确」；
- 改密成功后，该用户在其他设备上的登录状态失效，当前设备会话保留，不强制重新登录；
- 保存成功后在弹窗内提示，不刷新整页。

**接口**：`PATCH /api/auth/profile`（`nickname`、`email`）、`PATCH /api/auth/password`（`oldPassword`、`newPassword`）。

**数据**：`users` 表新增 `nickname`、`email` 两个可空字段，存量用户无需迁移数据。

### 16.4 学情分析

学情分析分三个视角：学生个人、管理员全局、题库质量与 AI 用量。所有时间范围只支持 `days=7` 或 `days=30`，默认 7 天。

#### 16.4.1 学生个人学情

**页面**：`stats.html` 顶部新增 5 项学情条——累计答题、总正确率、未掌握错题、已完成练习、待自评简答；下方按 7 / 30 天切换趋势、分类正确率、易错题与最近练习。

**接口**：`GET /api/stats/detail?days=7|30`。

**口径**：

- 累计答题与正确率来自 `answers`，同一道题多次作答按多次计入；
- 未掌握错题来自 `wrongbook WHERE mastered=0`；
- 已完成练习为 `sessions WHERE submittedAt IS NOT NULL` 的数量；
- 待自评简答为 `answers WHERE needsReview=1` 的数量；
- 分类正确率、趋势按 `answers` 实时聚合，空日期补 0；
- 学生只能看到自己的数据，服务端强制按 `userId` 过滤。

**响应式**：学情条在 ≥961px 一行 5 列；≤960px 两列，第 5 项占满整行。

#### 16.4.2 管理员全局学情

**页面**：后台「学情总览」标签页，支持 7 / 30 天切换。

**接口**：`GET /api/admin/insights/overview?days=7|30`。

| 区块 | 内容 | 数据来源 |
| --- | --- | --- |
| totals | 学生数、累计答题、总正确率、活跃用户 | `users`、`answers`、`sessions` |
| trend | 每日答题量与正确率 | `answers` |
| byCategory | 各分类答题量、正确率、薄弱排序 | `answers` + `questions.category` |
| topWrongQuestions | 错误次数最多的题目 | `answers` + `questions` |

管理员还可下钻单个学生：`GET /api/admin/students/:id/detail?days=` 查看其学情明细，`GET /api/admin/students/:id/sessions/:sessionId` 查看某次练习的逐题作答；下钻只读，不能修改学生答案。

#### 16.4.3 题库质量看板

**页面**：后台「题库质量」标签页，顶部为筛选器，下方为题目列表与问题标记。

**接口**：`GET /api/admin/insights/quality?filter=all|high-error|unanswered|no-analysis|ai-pending|disabled`。

| 筛选项 | 判定规则 |
| --- | --- |
| `all` | 全部题目 |
| `high-error` | 作答次数达到阈值且错误率偏高 |
| `unanswered` | 从未被作答的题 |
| `no-analysis` | `analysis` 为空 |
| `ai-pending` | AI 生成 / 解析后待复核（`qualityStatus='pending'`） |
| `disabled` | `status='disabled'` |

看板用于批量发现「没解析、没人做、错误率高、待复核、已禁用」的题，点击行可进入编辑或调整状态。

#### 16.4.4 AI 用量看板

**页面**：后台「AI 用量」标签页，与「AI 模型」并列。

**接口**：`GET /api/admin/insights/ai-usage?days=&purpose=&modelId=&userId=`。

- 指标：今日调用、累计调用、成功率、平均耗时、活跃用户数；
- 图表：按天趋势、按用途（讲解 / 答疑 / 出题 / 解析 / 评分等）分布；
- 明细：时间、用户、模型、用途、耗时、成功 / 失败与错误摘要；
- 数据全部来自 `ai_logs`，不重复落库；筛选条件可组合，切换即刷新。

### 16.5 个性化推荐

**定位**：把学情结论变成可执行的任务，解决「知道薄弱但不知道练什么」。

**任务模型**：`study_tasks` 保存推荐任务，`userId` 为空表示面向全体学生；`category` 为空表示随机题；`sessions.taskId` 记录练习来源。

**推荐规则（按优先级）：**

1. **错题巩固**：学生存在未掌握错题时，优先推荐错题重练；
2. **最弱分类**：没有未掌握错题时，取近 30 天作答次数 ≥ 3 的分类，选择正确率最低的一类；
3. **随机兜底**：以上都不满足时，随机抽题，保证新生也能开始练习。

**流程**：

1. 管理员在后台选择学生（或全体）、分类、题量、说明，创建任务；
2. 学生端 `GET /api/practice/recommendations` 看到个人任务与全体任务；
3. 点击「开始练习」调用 `POST /api/practice/start` 并带 `taskId`，按任务分类与题量抽题；
4. 交卷后 `sessions.taskId` 落库，任务卡片显示已完成，学情数据同步更新。

**边界**：

- 推荐是建议而非强制，学生仍可自由选择其他练习模式；
- 任务只影响抽题范围与题量，不改变判分规则；
- 分类被合并或删除后，任务中的旧分类名会随 16.2 的同步逻辑一起更新；
- 题库不足时按实际题量开始，并在页面提示。

### 16.6 简答题评分与自评

**定位**：在单选、多选、判断之外支持简答题，尽量自动化评分，同时保留人工兜底。

**流程**：

1. 交卷时简答题优先调用 AI 参考评分，返回对错与参考答案；
2. AI 不可用（未配置模型、调用失败、超时）时，该题 `needsReview=1`，不直接判错；
3. 学生在结果页对照参考答案，点击「我答对了 / 我答错了」完成自评；
4. 自评调用 `PATCH /api/practice/:sessionId/answers/:questionId`，body 为 `{isCorrect}`；
5. 自评后重新计算该次练习的正确率，并同步错题本：改判为错则收录，改判为对则按规则标记掌握。

**边界**：

- 只有 `needsReview=1` 的题允许自评，已由 AI 评分的题不可改；
- 未作答的简答题直接判错，不进入自评流程；
- 自评只影响本人该次练习与错题本，不修改题目本身；
- AI 评分结果是「参考」，页面需明确提示，避免学生误认为标准答案。

### 16.7 接口清单（v1.3）

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| PATCH | `/api/auth/profile` | 登录 | 修改昵称、邮箱 |
| PATCH | `/api/auth/password` | 登录 | 校验原密码并改密，其他设备失效 |
| GET | `/api/stats/detail?days=7\|30` | 登录 | 学生个人学情明细 |
| GET | `/api/practice/recommendations` | 登录 | 我的推荐任务 |
| POST | `/api/practice/start` | 登录 | 支持 `taskId`，按任务抽题 |
| PATCH | `/api/practice/:sessionId/answers/:questionId` | 本人 | 简答题自评 `{isCorrect}` |
| GET | `/api/admin/categories` | 管理员 | 分类列表与统计列 |
| POST | `/api/admin/categories` | 管理员 | 新增分类 |
| PATCH | `/api/admin/categories/:id` | 管理员 | 重命名 / 改备注 |
| DELETE | `/api/admin/categories/:id` | 管理员 | 删除分类，题目归入「未分类」 |
| POST | `/api/admin/categories/merge` | 管理员 | 合并分类 `{sourceId, targetId}` |
| GET | `/api/admin/questions?category=` | 管理员 | 题库按分类筛选 |
| POST | `/api/admin/import/:jobId/confirm` | 管理员 | 可选 `category` 统一覆盖导入分类 |
| GET | `/api/admin/insights/overview?days=` | 管理员 | 全局学情 |
| GET | `/api/admin/insights/quality?filter=` | 管理员 | 题库质量看板 |
| GET | `/api/admin/insights/ai-usage` | 管理员 | AI 用量看板 |
| GET | `/api/admin/students/:id/detail?days=` | 管理员 | 单个学生学情 |
| GET | `/api/admin/students/:id/sessions/:sessionId` | 管理员 | 学生逐题作答详情 |
| POST | `/api/admin/recommendations` | 管理员 | 创建推荐任务，`userId=null` 为全体 |

### 16.8 边界、限制与验收要点

- **删除语义**：学生可彻底删除自己的私有题，管理员可彻底删除任意题目或学生账号；`answers`、`wrongbook`、`ai_explanations` 对题目为 `ON DELETE CASCADE`，`sessions`、`auth_tokens`、`import_jobs` 等对用户为 `ON DELETE CASCADE`，删除后学情统计立即按剩余数据重算；
- **权限**：`/api/admin/*` 全部要求管理员；学生个人学情与自评接口强制校验 `userId` 归属，不能靠前端隐藏；
- **性能**：学情与看板均为实时聚合，查询按用户与时间范围过滤；数据量增长后优先加分页与时间范围限制；
- **一致性**：分类合并、导入确认使用事务，失败整体回滚；
- **可用性**：AI 不可用时简答题自评、推荐任务与统计均不受影响；
- **测试**：`node --test` 当前共 23 个用例，新增功能的手工验收见第九章 T17–T25。

---

## 附录 A：批量导入 JSON 模板

```json
{
  "questions": [
    {
      "type": "single",
      "stem": "HTTP 协议默认端口是？",
      "options": [
        { "key": "A", "text": "21" },
        { "key": "B", "text": "80" },
        { "key": "C", "text": "443" },
        { "key": "D", "text": "3306" }
      ],
      "answer": ["B"],
      "analysis": "HTTP 默认 80 端口，HTTPS 默认 443。",
      "category": "网络",
      "difficulty": "easy"
    },
    {
      "type": "multiple",
      "stem": "下列属于关系型数据库的有？",
      "options": [
        { "key": "A", "text": "MySQL" },
        { "key": "B", "text": "PostgreSQL" },
        { "key": "C", "text": "Redis" },
        { "key": "D", "text": "MongoDB" }
      ],
      "answer": ["A", "B"],
      "analysis": "Redis 是键值数据库，MongoDB 是文档数据库。",
      "category": "数据库",
      "difficulty": "medium"
    },
    {
      "type": "judge",
      "stem": "TCP 是面向连接的可靠传输协议。",
      "options": [
        { "key": "A", "text": "正确" },
        { "key": "B", "text": "错误" }
      ],
      "answer": ["A"],
      "analysis": "TCP 通过三次握手建立连接，提供可靠传输。",
      "category": "网络",
      "difficulty": "easy"
    }
  ]
}
```

## 附录 B：项目初始化命令

```bash
# 1. 安装依赖（Express + 上传 + 文档解析 + SQLite）
npm install express multer mammoth pdf-parse better-sqlite3

# 2. 初始化数据库（建表 + 管理员 + 种子题库）
node server/db/init.js

# 3. 启动
node server.js

# 4. 本机访问
# http://localhost:3000
# 局域网访问（同一 WiFi）：http://<本机IPv4>:3000
```

默认管理员账号：`admin / admin123`（首次登录后建议修改，README 中注明仅课程演示使用）。
