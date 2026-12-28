# 大A研选机台 V1.2
独立 Cloudflare Pages 项目。沪深北 A 股及 ETF 研究筛选、吉利数字与关键词、自定义价格区间、年/月/日/小时 K 线、研究小票、移动端与桌面适配。

## Cloudflare Pages 部署
- GitHub 仓库：`tankey33/love`
- 生产分支：`stock`
- 框架预设：无 (None)
- 构建命令：`npm run build`
- 构建输出目录：`dist`
- 根目录：仓库根目录（留空）

请创建独立 Pages 项目（如 `stock`），**不要修改已部署的 lottery 项目**。构建时会生成 Pages Advanced Mode 的 `dist/_worker.js`，只将 `/api/*` 请求交给 Worker。无需额外构建依赖。

## D1 数据库（用于行情数据持久化）
1. 在 Cloudflare 控制台「存储和数据库 → D1」新建独立数据库，如 `stock-market`。
2. 在 D1 数据库控制台执行 `drizzle/0000_market.sql` 中两条 CREATE TABLE 语句（分别执行即可）。
3. 在 Pages 项目的「设置 → 绑定」添加 D1 数据库，绑定变量名 **DB**，选择刚创建的数据库。
4. 重新部署。首次调用 `/api/universe` 将自动写入基础代码表，页面可通过「更新全市场行情」同步行情。
5. 没有配置 DB 时仍能读取内置代码快照并查询独立标的行情，但不能持久化全市场行情。不要复用彩票数据库。

## 本地构建/检查
```sh
npm run build
npx wrangler pages dev dist
```
部署说明：[Pages Advanced Mode](https://developers.cloudflare.com/pages/functions/advanced-mode/)、[Pages D1 绑定](https://developers.cloudflare.com/pages/functions/bindings/#d1-databases)。

## 数据与许可
- 内置沪深北证券代码快照来自 adata (2026-12-25, commit c1685b43b3fa24d127a8956f14b118c8f53cfe0d)，5,736 条记录（含标记历史退市及缺少上市日期记录）；另含 12 只精选 ETF。不是实时完整上市名录，需结合外部源同步。
- 数据源归属及 Apache-2.0 许可见 `public/assets/ADATA-LICENSE.txt`。字体许可见 `public/assets/FONT-LICENSE.txt`。
- 实时报价及历史 K 线通过服务端请求东方财富与腾讯财经，接口可用性取决于第三方，延迟或缺失时不编造价格。
- 玄学加权是娱乐性随机抽取，不预测涨跌；风险关注模板不代表实测风险。
