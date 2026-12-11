# 学习TONG · 在线刷题与错题本

面向本班同学的在线刷题系统：按分类练习、提交即判分、答错自动进错题本、正确率与薄弱分类一目了然。题库支持管理员维护，也支持学生上传自己的 Word / PDF 文档导入私有题库。AI 模块可选，未配置时全部核心功能照常运行。

## 功能

- 账号与角色：学生 / 管理员，注册、登录、Bearer Token 认证
- 个人中心：学生与管理员均可修改昵称、邮箱和登录密码（改密后其他设备的登录状态失效）
- 管理员后台：学生账号管理（禁用 / 启用、重置密码、**彻底删除**）、全局学情看板、学生个人学情与逐题练习记录、个性化练习推荐；管理员不参与做题
- 题库管理：增删改查、上下架、禁用、按分类筛选、批量上架 / 下架 / 禁用 / 改分类 / **批量删除**、五种题型（单选 / 多选 / 判断 / 填空 / 简答）
- 分类管理：新增 / 重命名 / 合并 / 删除公共题库分类；重命名与合并同步更新题目、练习记录和推荐任务，删除后其下题目归入「未分类」
- 我的题库：手动新增、私有练习、批量选择、统一分类、批量上下架与删除
- 文档导入：支持规则解析与 AI 解析，导入时可统一指定分类；文档缺少答案和解析时，AI 会自动推导答案并补写解析；简答题由 AI 参考评分，AI 不可用时由学生对照参考答案手动自评
- 导入格式：`.docx` / 文字版 `.pdf` / `.txt` / `.md` / `.json`，解析后预览、可编辑草稿，再确认入库
- 学生私有题库：「我的题库」中新增 / 编辑 / 导入，仅本人可见、可练习
- 答题判分：分类 / 随机 / 错题重练 / 我的题库，提交后逐题对错与解析
- 错题本：自动收录、重复答错计数递增、标记掌握、移除
- 学情统计：学生端 5 项指标（累计答题 / 总正确率 / 未掌握错题 / 已完成练习 / 待自评简答）、7 / 30 天趋势、分类正确率、重点错题和最近练习
- 个性化推荐：管理员向全体或个人推荐公共分类练习；学生首页按薄弱分类与未掌握错题生成今日推荐
- 题库质量：高错误率、无人作答、缺少解析、AI 待复核和已禁用公共题检查
- AI（可选）：讲解、流式答疑、按资料出题；管理员可手动添加模型，并查看调用量、成功率、耗时、功能分布和明细
- 响应式：桌面 / 平板 / 手机三档布局，手机端导航折叠为汉堡菜单

## 技术栈

- 后端：Node.js 18+、Express 5
- 数据：SQLite（`better-sqlite3`，WAL + 外键 + 事务）
- 文档解析：`mammoth`（docx）、`pdf-parse`（文字版 PDF，不做 OCR）
- 前端：原生 HTML + CSS + ES Module，无构建步骤、无外部 CDN
- 认证：scrypt 加盐哈希 + 随机 Bearer Token
- AI：Node 原生 fetch + SSE，无 SDK

## 快速开始

```bash
npm install
npm run db:init     # 初始化数据库并写入 100 道种子题 + 管理员账号
npm start           # 启动服务，默认 http://localhost:3000
```

- 本机访问：<http://localhost:3000>
- 局域网访问：启动后终端会打印 `http://<主机IP>:3000`，同学在同一局域网即可注册使用
- 默认管理员：`admin` / `admin123`（首次启动自动创建，请及时修改）

### 运行前需添加的配置

仓库中不包含任何真实密钥。`.env` 已被 `.gitignore` 排除，其中 `AI_SECRET` 只是占位符 `please-change-me-to-a-long-random-string`，直接运行可用，但正式使用前请按下表逐项替换。

| 配置项 | 位置 | 是否必需 | 说明 |
| --- | --- | --- | --- |
| `AI_SECRET` | `.env` | 可选（仅 AI 功能需要） | 至少 16 位随机字符串，用于加密数据库中的模型 Key；更换后旧 Key 无法解密，需重新填写 |
| 模型 API Key | 管理员后台「AI 模型」页 | 可选 | 页面内填写并保存，服务端加密后入库，不写入任何文件 |
| 管理员密码 | 首次登录后修改 | 强烈建议 | 默认 `admin` / `admin123` 仅用于本地体验 |
| `PORT` | `.env` | 可选 | 默认 3000 |

### 配置 AI（可选）

1. 复制 `.env.example` 为 `.env`，把 `AI_SECRET` 改成至少 16 位的随机字符串；
2. 重启服务；
3. 登录管理员 → 管理端「AI 模型」→ 新增模型，填写服务商、Base URL、模型 ID、API Key，保存后点「测试连接」。

未配置模型时，AI 入口会提示不可用，题库、判分、错题本、统计不受影响。

## 目录结构

```text
server.js                 # 启动入口：建表、种子、挂载路由、静态资源
server/config.js          # 路径、端口、.env 读取
server/db/                # schema.sql、sqlite 封装、种子数据
server/routes/            # auth / questions / practice / wrongbook / stats / my / admin / imports / ai / categories / insights
server/services/          # learning（个人学情聚合）
server/ai/                # crypto、prompts、providers（三类适配器）、调度
server/import/            # extract（文本提取）、parse（规则解析 / AI 解析）
server/judge.js           # 判分纯函数
server/validate.js        # 题目校验与规范化
public/                   # HTML / CSS / 前端 JS（含 profile 个人中心、admin-insights 看板）
assets/fonts/             # 本地 Source Serif 4 字体
tests/                    # node --test 单元测试
```

## 数据库

SQLite 单文件数据库，路径 `server/data/b2.sqlite`（WAL 模式；同目录的 `-wal` / `-shm` 是日志文件，属正常现象）。表结构见 `server/db/schema.sql`，服务启动时自动建表；`npm run db:init` 会额外写入 100 道种子题与管理员账号。

| 分组 | 表 | 说明 |
| --- | --- | --- |
| 账号 | `users` / `auth_tokens` | 账号（密码为 scrypt 加盐哈希）与登录令牌 |
| 题库 | `questions` / `categories` / `import_jobs` | 题目（选项与答案以 JSON 存储）、分类字典、导入任务 |
| 练习 | `sessions` / `answers` / `wrongbook` / `study_tasks` | 练习卷、逐题作答、错题本、推荐任务 |
| AI | `ai_models` / `ai_explanations` / `ai_logs` / `ai_reports` | 模型配置、讲解缓存、调用日志、学习报告 |

删除题目与账号均为物理删除：删除题目时，相关作答记录、错题本条目和 AI 讲解通过外键级联清理，学情数据立即更新；管理员删除学生账号时，其私有题目、练习记录、作答记录、错题本和导入记录一并删除，公共题库中由该生贡献的题目保留。

常用查看方式：DB Browser for SQLite、VS Code / Trae 的 SQLite Viewer 插件，或用只读命令：

```powershell
node -e "const D=require('better-sqlite3');const db=new D('server/data/b2.sqlite',{readonly:true});console.table(db.prepare('select id,username,role,status from users').all())"
```

## 文档导入格式

规则解析识别如下结构（题号、选项、答案、解析可分行）：

```text
1. HTTP 默认端口是多少？
A. 80
B. 443
C. 22
D. 21
答案：A
解析：HTTP 默认使用 80 端口。

2. 下列哪些属于前端技术？
A. HTML
B. CSS
C. SQL
D. JavaScript
答案：ABD
```

也支持 `#` / `分类：` 开头的分类行，以及 `.json` 题目数组。格式不固定时，可先配置 AI 模型，再选择「AI 解析」。

## 测试

```bash
npm test
```

覆盖判分规则（单选 / 多选 / 判断 / 填空 / 简答、未作答、多选全对才得分）、答案脱敏与题目校验，共 23 个用例。

## 已知限制

- 扫描版 PDF 不做 OCR，请使用文字版 PDF 或 Word；
- 单文件最大 10MB、提取文本最多 20 万字符（AI 解析最多 12 段、约 7 万字）、单次最多 200 道题；
- 导入额度：学生每日 5 份，管理员每日 20 份；
- 题目与账号删除均为物理删除，无法恢复，操作前会有二次确认；
- 公网部署、高并发、防作弊不在 MVP 范围。

## 图片素材（可选）

当前界面完全使用 CSS / 内联 SVG（纸张纹理、印章、批注线），不依赖任何外部图片，离线也能正常显示。若希望进一步强化「朱批杂志」的编辑感，可补以下素材（放入 `assets/images/`）：

| 建议文件 | 用途 | 要求 |
| --- | --- | --- |
| `hero-cover.jpg` | 首页 Hero 背景或侧栏插图 | 竖版约 3:4，纸张 / 书桌 / 红笔批注类静物，低饱和，避免文字 |
| `paper-texture.png` | 内容区底纹（可替代现有 SVG 噪点） | 无缝平铺，浅米色，噪点细腻 |
| `stamp-red.png` | 「已批」印章（可替代现有 CSS 印章） | 透明 PNG，砖红色，做旧边缘 |

没有这些素材时，现有实现也是完整的，不影响使用。
