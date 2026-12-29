# Changelog

## 2026.12.29.6

- 卡片 Hero 改为显示比亚迪云端下发的**实车图片**（`sensor.*vehicle_image`），并展示真实车型与外观颜色（如「宋PLUS DM-i · 时光灰」）；图片不可用时回退内置 SVG。
- 修正侧边栏「地图」车辆标记可见性：地图视野调整为覆盖车辆与家人位置；车辆标记改用实车缩略图（带图片加载失败回退），资源版本号递增以绕开浏览器缓存。
- 文档补充授权账号（副号）与官方 App 登录互斥的规避说明（授权账号同样支持定位与车况）。

## 2026.12.29.5

- 车辆定位接入 Home Assistant 侧边栏「地图」（高德地图卡片）：`device_tracker.<车辆>_location` 以车辆标记与家人/设备同屏显示，WGS-84 自动转 GCJ-02。
- 仪表板卡片「定位」页去除 OpenStreetMap 外链，改为一键跳转 `/lovelace/map`；卡片保持零外部地图瓦片与零地图 Key。
- README / SECURITY_AUDIT 补充「与官方 App 的登录互斥」已知限制及缓解方案。

## 2026.12.29.4

- 仪表板卡片视觉重做：深色车身 Hero（车辆光影 SVG、悬浮电池徽章、充电脉冲、状态胶囊、告警条）、分段渐变标签导航、玻璃拟态数据面板、发光电池进度条、空调温度环形仪表、车门/胎压顶视图、雷达式定位与二次确认弹窗。
- 标签页记忆上次选择；增加渲染签名去重，避免 HA 状态频繁刷新导致动画闪烁。
- 保持零外部 CDN、零地图 Key、实体自动发现与全部远程控制能力不变。

## 2026.12.29.3

- 修复 Lovelace 卡片资源自动注册：新版 Home Assistant 写入资源需使用 `res_type` 字段（旧版回退 `type`），并先加载资源集合避免覆盖已有条目。
- 将 `manifest.json` 版本读取移出事件循环，消除 HA 的阻塞调用告警。

## 2026.12.29.2

- 新增配套 Lovelace 仪表板卡片 `custom_components/byd_china/www/byd-china-card.js`（概览 / 空调 / 车辆 / 胎压 / 定位 / 控制 六个标签页，实体自动发现、可视编辑器、二次确认、无外部 CDN 与地图 Key）。
- 集成加载时自动注册 `/byd_china/byd-china-card.js` 静态路径与 Lovelace `module` 资源（带版本缓存刷新），只需 HACS 的 Integration 类别即可同时使用集成与仪表板。
- `hacs.json` 增加 `filename`，Release 附 `byd-china-card.js`，也支持按 Dashboard / Lovelace 类别单独安装卡片。
- `SECURITY_AUDIT.md` 增加网络出站与上传行为核查（唯一出站域名为比亚迪中国区官方云 API，无第三方上传/遥测）。

## 2026.12.29.1

- Fork 自 `BeYourDreams/byd_china`（基线 `2026.08.13.3`）。
- 安全加固：
  - 重新认证/重新配置表单密码与控制 PIN 改为掩码输入，不再明文回填旧凭据。
  - 调试转储目录/文件权限收紧为 `0700`/`0600`；GPS 失败日志与账号标识日志脱敏。
  - `manifest.json` 依赖固定为 `pycryptodome==3.24.1`，代码所有者与文档链接指向本 fork。
- Release 工作流加固：固定 Action 到 commit SHA、收敛 `permissions`、默认发布正式版（修复 HACS 不可见问题）、产物附 `byd_china.zip.sha256`。
- 新增 `SECURITY_AUDIT.md`，更新 README（HACS 自定义仓库安装、安全与隐私、发版说明）。

## 上游基线 2026.08.13.3

- 比亚迪中国区车辆数据接入、空调/门锁/车窗远程控制、GPS 定位与相关实体。
