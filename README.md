# 幸运一票 LuckyTicket V1.9.6 · Web

静态网页：8 种玩法、开奖历史/频率/走势、模拟选号、摇号/出票动画、在浏览器自动保存模拟记录。
不提供售票、购买、兑奖、预测服务。模拟票不会生成真实出票编号或可兑奖条码。

## V1.9.6
优先使用浏览器 Web Crypto 生成独立随机数；高频/低频模式每批随机重算权重，保留每个合格号码的抽取概率。最低频率模式先筛选再独立随机抽取；同批多注不重复。锁定与排除规则不变。不同用户仍可偶然抽到相同组合；不保证全网唯一。

## V1.9.5
新增 12 条随机祝福。刷新页面与每次成功模拟选号时轮换，当前批次的票据保持同一句。页面、跑马灯及票据一致。

## V1.9.4
支持 Vibration API 的移动浏览器在摇号时提供轻短振动，逐球反馈、仅在主动操作时触发。可在动画内关闭，跳过、完成、关闭或离开页面时取消。iOS Safari 等不支持的环境保持普通动画；减少动态效果偏好时不振动。

## V1.9.3
简化票据预览：保存高清 PNG 图片、手机系统分享或长按保存；多张逐张翻阅，不再提供 ZIP、PDF 和打印导出入口。原有摇号和出票动画保留。

## V1.9.2
新增 HTTPS 链接分享 Logo、Open Graph、分享摘要、Twitter Card 与触屏图标。优化页面寄语，保留模拟票非兑奖凭证提示。

## V1.9.1
历史开奖采用响应式卡片：期号日期、横向号码、奖池销量分区，手机端单列、宽屏双列，快乐8号码自动换行，保留搜索、分页和奖级详情。

## Cloudflare Pages
本分支为独立网站，不影响 love 仓库默认 main 分支的博客。
生产分支：lottery；Framework preset: None；构建命令留空；Build output directory: / （项目根目录）；无环境变量。
创建 Pages 项目并连接 GitHub 的 tankey33/love（只授权该仓库即可），部署成功后，在 Pages 的 Custom domains 中添加 lottery.itestv.com，按提示修改 DNS；如果旧记录目标为其他服务，确认旧站不再使用此子域后才替换。不要修改根域、www 或博客记录。
V1.9.7：Pages Functions `/api/draw/:game` 尝试访问福彩/体彩公开开奖查询接口，最近三期；官方失败时保留 GitHub 每日更新数据及本地快照。页面开启时北京开奖日20点后每分钟检查一次，其他时段每5分钟，回到前台或手动刷新可立即检查。官方响应短缓存30秒；只接受合法号码和有效日期，不以请求时间冒充开奖发布时间。上游可能拒绝海外访问或延迟，实际结果以官方公告为准。无新增密钥或数据库。仅 `/api/draw/*` 调用函数。
本机模拟记录存储在 localStorage，不会写入 GitHub，也不会同步至其他设备。下载票据可在本地备份。

## 模拟票图片
固定 80×120 mm，无票宽选择；为匹配常见热敏纸宽度而设计的模拟模板。PNG 标注约300 DPI，每张最多5注，支持逐张保存。摇号完成后自动出票及展平。手机支持系统照片分享（取决于浏览器能力）；微信内置浏览器可长按票面保存、发送。模拟票的上下锯齿为视觉效果，不是售票或兑奖凭证。

## Font
Fusion Pixel 12px Prop zh-Hans, SIL OFL 1.1.
Upstream: https://github.com/TakWolf/fusion-pixel-font
Redistributed font source: https://github.com/john-walks-slow/my-agent-inventory/blob/4edf624162651060c84bcc2d7440c77305f95eb7/src/assets/fonts/fusion-pixel-12px-proportional-zh_hans.woff2
See assets/FONT-LICENSE.txt.
