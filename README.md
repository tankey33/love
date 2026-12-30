# 难聚三人 OA 预约审批平台 · V1.0
独立 Cloudflare Worker 项目。仓库 `tankey33/love`，生产分支 `oa`，生产地址 **https://oa.itestv.com**。与 `main` 纪念站、`lottery`、`stock` 完全独立，不使用 GitHub Pages，不共享 D1。

## 当前使用规则
- 固定一名管理员、两名成员。管理员在后台设置每人的登录账号、姓名、通知邮箱；默认显示普通成员账号登录，管理员也可仅输入自己的账号作为普通参与者（仍然是同一成员身份和审批席位），点击切换并验证管理员密码才能获得设置后台权限；会话持久化保存权限级别，普通会话无法调用管理员接口；退出清除上次页面并回首页，管理员专属返回路径不会用于普通成员。账号允许 3–32 位英文字母、数字、下划线或连字符；数据库仅保存哈希与末四位提示。普通成员账号本身就是凭据，简单账号可能被猜中并冒用，建议自行设置不易猜中的账号并私下保管；管理员直接创建或改号时仍可使用随机生成按钮（128 位随机数）。禁止公开注册，DB 席位约束最多三人。管理员可独立更新姓名、邮箱、轮换账号；更新账号/邮箱会撤销既有会话。
- **安全取舍（按最终需求调整）**：仅凭账号登录相当于持有访问密钥，而非普通公开用户名。管理员分配账号时可能知道其值，任何获知他人账号者都可冒用其普通参与者身份（包括管理员的普通参与者身份）；管理接口仍需管理员密码；这一模式无法密码学保证管理员不冒用成员身份。后端依然严格以当前会话的成员 ID 决定审批，管理员没有代审接口，审计记录每次操作。强烈建议长随机账号、不复用、不公开；泄露立即轮换。如必须做到独立身份认证，使用本人邮箱邀请/一次性邮箱登录链接或密码认证，关闭账号直登后再上线。
- 管理员通过一次性初始化码建立账号及密码，入口永久关闭。密码至少 6 位（最多 128 位），同时含大小写英文字母，不强制数字或特殊字符；建议使用更长密码。密码采用 PBKDF2-HMAC-SHA256 100000 次、独立随机盐及 Secret pepper，并支持邮箱找回；管理员普通模式免密登录只获得成员权限；管理权限必须经过密码验证，不能通过免密邮箱链接取得。管理员代配邮箱属于人工核验而非实际邮件验证；管理员可生成独立席位邀请链接（48 小时、一次性），通过微信私发，无需邮件密钥；也可选填受邀邮箱，由所配置邮件渠道发送并绑定邮箱。受邀人自行填写姓名、账号与邮箱（注册页不提供随机生成账号），注册后跳转登录；界面提示账号格式及保密要求，成员账号即登录凭据。邀请授权不等于邮箱实际验证；重新生成会撤销该席位的旧链接。成员直接创建时为密码字段生成不可知的随机值。
- 默认事项：🍚 吃饭、🛁 洗澡、🍻 喝酒；设置页可新增名称与 emoji。活动提交保留当时事项、三人名单、UTC 时间及版本；北京时间展示。无结束时间时，默认开始后即完成。修改所有字段均视为新版本；已通过但未开始可由发起人修改/取消，取消必填理由；全员通过后修改可选择「重新审批」（默认，清空当前确认，三人重新确认）或「仅通知」（保持已通过及原三人真实审批记录，立即生效）。两种方式均生成新版本、记录修改原因（选填）及字段前后差异，并通知全体三人。仅通知邮件附日历超链接；未通过的待审批活动只允许重新审批；终态只可复制。活动地点支持高德 POI 搜索和手工填写。活动通知及详情页提供高德和百度地图直达链接，手机端优先由系统调用已安装的地图 App。
- 3 人各自确认；发起人提交不算确认，任何一人拒绝即结束。冲突只提示，不拦截。详情旧版本链接只读，API 拒绝旧版本决策。D1 批处理、唯一键、SQL 触发器保证决策和通知事件原子一致。
- 统一发件地址和发送方式由管理员后台设置；支持 SMTP 或 Resend，部署默认使用 `MAIL_FROM`。SMTP 强制加密连接，登录邮箱及发件地址一致；客户端授权码仅保存在 Worker Secret 或 AES-GCM 密文中，后台不回显。所有活动邮件有同一套预置模板，支持 `{{recipient}}`（接收人姓名）、`{{title}}`、`{{name}}`（活动名）、`{{number}}`、`{{version}}`、`{{creator}}`、`{{time}}`、`{{location}}`、`{{maps}}`（多地图导航超链接）、`{{progress}}`、`{{status}}`、`{{actor}}`、`{{reason}}`、`{{link}}`、`{{event}}`。全员通过事件有独立预置且可编辑的主题和正文，邮件附“添加到日历”超链接。所有活动邮件采用 HTML 和纯文本两种格式：HTML 仅显示地图名称、查看活动详情和添加到日历的可点击文字，不展开长网址；纯文本客户端仅显示活动详情网址，导航与日历在详情页操作。账号邮件使用固定安全模板；通知正文必须保留详情链接和事件号。邮件不携带可执行审批的令牌。
- 已全员通过的当前版本可由活动详情下载 RFC 5545 (.ics) 日程，UTC 时间由本地系统转换，包含名称、时间、地点、备注，未填写结束时间时仅日历导入默认 1 小时。改期不会自动同步已导入的第三方日历，重新通过或仅通知更新后需重新导入（相同 UID，递增 SEQUENCE；不同日历对更新的处理可能不同）；旧链接不能导出。微信内如不能打开文件，请转系统浏览器。
- Cron 每分钟（UTC）检查过期、完成、提醒、会话/令牌清理和异步通知。默认提前 120 分钟提醒；仅已通过、仍未开始的当前版本发送。每个接收人按序投递，5 次尝试、指数退避、租约回收、失败任务管理员补发；网络超时后可能产生重复外部消息，凭事件编号辨识。邮件失败不会回滚决定。仅邮件通知；迁移 0011 删除旧群通知配置及任务，保留邮件记录、活动和 SMTP 设置。
- 会话有效期 7 天，HttpOnly/Secure/SameSite Strict Cookie、同源校验及 CSRF Token。只保存令牌哈希；邀请 48 小时、验证 24 小时、重置 30 分钟、邮箱登录 15 分钟。登录限流及锁定。没有个人账号的明文配置文件。

## 本地运行
要求 Node.js 24/npm、支持 Worker 的系统。首次执行：
```sh
npm ci
cp .dev.vars.example .dev.vars
npm run db:local
npm run dev
```
浏览器打开 **http://localhost:8787**（必须与 `APP_ORIGIN` 一致）。开发环境默认 mock，不发送真实邮件；地点检索使用模拟数据。管理员初始化码是本机 .dev.vars 的测试值。邀请/找回等本地 API 返回模拟链接；活动通知只模拟投递并记录，不会连生产服务。
```sh
npm run check       # lint / 类型检查 / 单元测试 / 构建
npm run test:e2e    # 隔离 D1、Wrangler、真实 HTTP、Chromium、390px 检查
node scripts/icons.mjs
```
端到端测试需要 8787 端口空闲，使用临时 D1 目录，无需云资源；如果已存在 .dev.vars，保持示例的本地 origin/setup code 或临时移开。使用捆绑 Chromium（Linux），其他平台可通过 `CHROMIUM_PATH` 指定浏览器。品牌图标为手写 SVG，PNG、ICO 由 `scripts/icons.mjs` 生成。

## 生产部署（首次仅由管理员手动执行）
1. Cloudflare 账户下新建独立 D1 数据库 `oa-db`（不要复用股票/彩票）。记录 UUID：
   ```sh
   npx wrangler login
   npx wrangler d1 create oa-db
   ```
2. GitHub 仓库 Settings → Secrets and variables → Actions：设置 Secrets `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`，变量 `OA_D1_DATABASE_ID`。建议配置受保护环境 `oa-production`；令牌采用仅该 Cloudflare 账户所需的 Workers Scripts、D1、域名绑定权限。禁止使用 Global API Key。
3. Wrangler 本机配置：`OA_D1_DATABASE_ID=<实际UUID> node scripts/configure-d1.mjs` 将占位值换成真实 UUID。线上 `MOCK_NOTIFICATIONS=false`、`APP_ORIGIN=https://oa.itestv.com`。在 Cloudflare 控制台创建 Worker 或由手动首发建立 Worker 后，配置以下 **Worker Secrets**（此项目不会自行创建云资源）。首次正式发布前应确保密钥已经配置，尚未配置时不得初始化。
   ```sh
   npx wrangler secret put SETUP_CODE
   npx wrangler secret put PASSWORD_PEPPER
   npx wrangler secret put ENCRYPTION_KEY
   npx wrangler secret put RESEND_API_KEY
   ```
   生成至少 32 字符随机值，初始化码只用一次，保留 pepper 与加密密钥的安全离线备份。不要把 .dev.vars、数据库导出、实际账号或任何服务密钥 提交 Git。密钥更换需计划（pepper 更换令旧密码不可校验；加密密钥更换须重新配置 SMTP 授权码）。
4. 邮件发送二选一：
   - SMTP（腾讯企业邮箱）：后台选择 SMTP，服务器 `smtp.exmail.qq.com`，端口 465，SSL/TLS，完整邮箱作为登录邮箱及发件地址，密码填写企业邮箱客户端授权码（若启用安全登录）。亦可使用其它邮件服务的公网域名，465/587/994/2525 端口，SSL/TLS 或强制 STARTTLS；禁止明文和 25 端口，Cloudflare 验证服务器证书。初始授权码可存 Worker Secret `SMTP_PASSWORD`（仅在 D1 连接配置指定 worker 来源时读取）；使用后台保存则密文入 D1，变更主机/端口/加密方式/用户必须重新填写授权码。保存后点击测试发送至管理员邮箱。SMTP 发送经 Cloudflare Workers TCP socket，失败会进入既有重试队列；接受 DATA 后连接中断可能重复，使用稳定 Message-ID 辅助识别。
   - Resend：在独立账户验证发件域名（推荐 itestv.com 或专用子域），按 Resend 控制台添加 SPF/DKIM 等 DNS 记录并确认 verified；创建仅发送权限 API Key，将密钥作为 Cloudflare Worker Secret RESEND_API_KEY 保存。Resend 发送无需邮箱密码或 SMTP 授权码，后台只能设置属于已验证域名的发件地址。后台可以查看密钥配置状态，保存邮件设置后点击测试发送至管理员邮箱（实际投递以收件箱为准）。测试成功或失败均写入操作审计；Resend 错误展示 HTTP 状态与经过过滤的原因分类，区分认证、权限、域名验证、测试域限制、配额和连接失败，不保存原始错误响应。设置 `MAIL_FROM` 为已验证域下地址（默认 oa@itestv.com），上线后后台可统一调整邮件发件地址及显示名称。个人 Gmail/QQ 等不可随意伪造发件地址；若该地址不属于已验证域名，Resend 会拒发。
5. `itestv.com` 必须在与 Worker 同一 Cloudflare 账户内；确认 `oa.itestv.com` 没有冲突 DNS 或 Pages 绑定。Wrangler 已声明 custom domain 及单 Worker 静态资源；DNS/证书由 Cloudflare 管理，不改 stock/lottery。
6. 在 Actions 选择 **OA manual deployment**，输入 DEPLOY，手动运行。工作流从 oa 分支检出代码，先运行检查和 E2E，验证 D1 参数，记录 D1 Time Travel 恢复点，再执行迁移与部署。默认分支 main 单独保留同名手动工作流入口（GitHub workflow_dispatch 需要默认分支存在工作流）。未添加自动部署触发。
7. 打开生产地址，输入 SETUP_CODE、管理员姓名、邮箱、登录账号（如 tankey）以及符合规则的管理员密码。关闭初始化后，通过管理员后台创建另外两名成员，分发独立账号；用模拟活动先验证每个身份。
8. 高德地点搜索：在高德开放平台创建 Web 服务类型 Key，添加至 Worker Secret `AMAP_WEB_SERVICE_KEY`（`npx wrangler secret put AMAP_WEB_SERVICE_KEY`）。地点搜索默认扬州，城市可修改或清空以全国查询；输入至少两字符自动搜索，也可点击搜索，选择候选后保存名称、地址、GCJ-02 坐标与 POI ID。高德导航优先使用坐标，百度地图按名称和完整地址搜索；手工地点仍可提交。Key 未配置、超时或额度异常时会提示并保留手工填写。密钥只用于服务端请求、不返回浏览器。

**Workers 免费版单次请求 CPU 时间限制为 10ms。** PBKDF2 必须真实测量生产运行时 CPU 消耗（本机时间不等同于 Workers CPU）；若超限升级 Workers Paid，不降低迭代数。Cron 投递与 D1 请求也应观察实际额度/错误。生产部署前建议先建隔离测试 Worker 和 D1，验证实际邮件、地图搜索和微信内置浏览器。

## 备份、恢复与回滚
- 每次手动发布先执行 `npx wrangler d1 time-travel info oa-db --json`，保留恢复点（工作流短期 artifact 只存恢复点信息，不存数据库内容）。定期独立执行 `npx wrangler d1 export oa-db --remote --output backup.sql`，加密保管导出文件，禁止提交到公开仓库。
- 故障恢复前暂停入口和 Cron/投递，纪录当前状态并导出。先在独立测试库验证恢复，再按已记录恢复书签执行 `npx wrangler d1 time-travel restore oa-db --bookmark <BOOKMARK>`；确认会丢弃恢复点后的修改，重新校对 outbox 以避免通知重复。
- Worker 代码回滚使用 Cloudflare Versions/Deployments 或 `npx wrangler rollback <VERSION_ID>`；代码回滚不回滚数据库。数据库迁移以向前兼容为主，涉及模式变化须先验证旧版本兼容，再决定恢复数据库或发布修复 migration。不要直接删除生产数据库。自 0009 起，管理员普通会话使用旧版 Worker 不识别的独立 Cookie 格式，回滚时不会被旧版误判为管理员；跨权限版本回滚仍建议先撤销管理员会话并重新登录。
- 该仓库是公开仓库，源码中仅测试占位信息。线上所有成员信息、令牌、活动与密钥只保存在 D1/Worker Secrets。

## 文件布局
`src/` React + TS · `worker/` Hono API、加密、通知 · `migrations/` 版本化 D1 · `public/icons/` 品牌 SVG 与 PNG · `tests/` 单元/端到端 · `.github/workflows/` CI / 手动发布。
