# BYD China

[![GitHub Release][releases-shield]][releases]
[![GitHub Activity][commits-shield]][commits]
[![hacs][hacsbadge]][hacs]
[![HomeAssistant][ha-badge]][hass]

_Home Assistant 自定义组件，用于接入比亚迪（中国区）车辆数据。_

本仓库为 [BeYourDreams/byd_china](https://github.com/BeYourDreams/byd_china) 的 fork，增加了安全加固与正式 Release 发布流程。

## 功能

- 车辆实时状态（续航里程、电量、总里程等）
- 空调控制（开关、温度、风量、除霜等）
- 门锁/车窗/天窗状态
- 胎压监测
- GPS 定位追踪
- 远程控制（锁车/解锁、开关空调、开关窗等）
- 电池加热控制
- 方向盘加热控制
- 配套 Lovelace 仪表板卡片：透明实车图片 Hero（自动融入深色背景并显示真实车型与外观颜色，按实车漆色校正官方图色差如「时光灰」，加载失败回退内置 SVG）+ 概览 / 控制 / 数据 / 车辆 / 设置五个标签页（概览内含车内温度与只读小地图，空调操作在空调图标悬浮窗；平板宽度下为相邻双页签滑动窗口），支持可视化编辑与实体自动识别
- 配套高德地图卡片（`/byd_china/amap-map-card.js`，随集成静态资源提供）：通过 `entities` 配置绑定车辆、家人或人绑定的手表/手机等设备显示实时位置；配置 `history: true` 后可查看任一设备的历史轨迹，点击轨迹图标先选择设备再进入该设备轨迹回放

## 安装

### HACS（推荐）

1. 在 HACS 中点击「自定义仓库」，添加：`https://github.com/pyss56/byd_china`
2. 类别选择「Integration」
3. 点击「下载」（HACS 仅识别正式 Release，预发布需开启 beta）
4. 重启 Home Assistant

### 手动安装（Release 包）

1. 从 [Releases][releases] 下载最新版本的 `byd_china.zip` 与 `byd_china.zip.sha256`
2. 校验：`sha256sum -c byd_china.zip.sha256`
3. 解压到 Home Assistant 配置目录下的 `custom_components/`（即形成 `custom_components/byd_china/`）
4. 重启 Home Assistant

## 仪表板卡片（Lovelace）

集成加载时会自动托管 `/byd_china/byd-china-card.js` 并在 Lovelace 资源表中登记为 `module`（带版本号缓存刷新）；**只需按上面「Integration」类别安装一次，无需再添加第二个 HACS 类别**。

添加卡片：

1. 编辑仪表板 → 添加卡片 → 搜索 **BYD China**（可视化编辑器可选标题、设备前缀、显示标签页与实体覆盖）
2. 或使用 YAML：

```yaml
type: custom:byd-china-card
title: 我的比亚迪
# device_prefix: hu_afn5292   # 多辆车时指定设备前缀
tabs: [car, summary, vehicle, settings, actions]
# default_tab: car             # 初始页签（car/actions/summary/vehicle/settings）；配置后不读取上次切换/滑动记忆
# hide_tabs: true              # 隐藏卡片内自渲染的页签栏（配合 HA 原生多视图页签时使用）
# header_tabs: true            # 自绘标题栏（图标章+标题+页签胶囊），页签点击导航到对应 HA 原生视图并隐藏原生页签条
# view_paths: {car: byd, actions: control, summary: data, vehicle: vehicle, settings: settings}  # 标题栏页签对应的视图 path
# view_base: byd               # 原生视图所在仪表板的 url_path
```

> **HA 原生多页签**：可在仪表板中为每个卡片页签建一个视图（`type: panel`，仅放一张本卡片），各视图的卡片分别写 `default_tab: car / actions / summary / vehicle / settings`（依次对应 概览 / 控制 / 数据 / 车辆 / 设置）。配置了 `default_tab` 后，手机与平板（双列窗口）都会从对应页签开始显示，不会沿用上次滑动位置；卡片自带的页签栏与滑动切换仍保留，如需只保留 HA 原生页签可加 `hide_tabs: true` 隐藏卡片内页签栏；或加 `header_tabs: true` 用自绘标题栏（图标章 + 标题 + 图标名称页签胶囊）替代原生图标页签条——页签点击直接导航到对应视图，标题文字可用 `header_title` 覆盖。

卡片功能：

- **概览**：电量进度条、充电状态/功率/剩余时间、纯电与燃油续航（同排）、总里程、当前车速与车内温度（温度显示在时速图标下方）、空调/门锁/车窗/后备箱悬浮窗与只读小地图（显示当前位置，点击进地图页）、12 项系统告警
- **数据**：行驶数据与能耗趋势（近 24 小时 / 当月，含综合能耗折算）
- **车辆**：四门/四窗/后备箱/天窗/四门锁状态、四轮胎压与系统检测
- **设置**：一键备车默认参数、地图链接、油电折算系数、在家判定余量等
- **控制**：9 个远程控制按钮（紧凑卡片，手机一屏显示全），按「门锁与车门（蓝）/ 空调与备车（橙）/ 寻车与灯光（紫）」分区配色；解锁/开后备箱/开空调需二次确认（实际控车仍由比亚迪云端校验 6 位控制 PIN）
- **平板双页签**（视口 ≥ 700px）：页签区切换为横向滑动窗口，一屏并排显示相邻两个页签（默认「概览 + 控制」），向右滑、鼠标拖拽、触控板横滑或键盘 ← → 逐格前进到「控制 + 数据」「数据 + 车辆」「车辆 + 设置」；顶部两个可见页签同时高亮，点击页签自动定位到包含它的一组，每列可独立纵向滚动；窗口缩放/侧栏开合后自动重新对齐；手机竖屏仍为单页签布局

实体按 `byd_china` 集成实际生成的实体名自动发现，也支持在卡片编辑器中手动指定 `entities` 覆盖；多车场景请填写 `device_prefix` 或勾选对应实体。

> 如果 Lovelace 处于 YAML 资源模式，需手动在 `configuration.yaml` 的 `lovelace.resources` 中加入 `url: /byd_china/byd-china-card.js`、`type: module`。也可以把本仓库按 **Dashboard / Lovelace** 类别另行添加到 HACS，单独安装 `byd-china-card.js`。

## 配置

1. 重启后，前往「配置」→「设备与服务」→「添加集成」
2. 搜索「BYD China」
3. 输入账号信息：
   - **手机号**：比亚迪 App 注册手机号
   - **密码**：比亚迪 App 密码（掩码输入）
   - **控制 PIN**：6 位数字 PIN（如未设置可留空，掩码输入）
   - **品牌**：王朝/海洋/腾势/仰望/方程豹

## 服务

该集成提供以下服务：

- `byd_china.fetch_realtime` — 手动刷新车辆实时数据
- `byd_china.fetch_gps` — 手动刷新 GPS 定位

## 安全与隐私

- 账号密码与控制 PIN 仅保存在 Home Assistant 的 `.storage/core.config_entries`，重新认证/重新配置表单不会明文回填旧密码；请为比亚迪 App 使用独立强密码。
- 调试转储默认关闭；开启后 `.storage/byd_vehicle_debug/*.json` 含完整 VIN 与 GPS 坐标，文件权限已收紧为 `0600`（目录 `0700`），排查完建议关闭并清理。
- 日志中的 VIN 只保留后 6 位，账号标识只保留后 4 位。
- `pycryptodome` 已在 `manifest.json` 锁定版本；加密协议（AES-128-CBC 零 IV、MD5 派生登录密钥、WBSK 白盒表）由比亚迪云端决定，不可更改。
- 集成具备远程控车能力，Home Assistant 不要裸奔公网，建议 HTTPS 反代 + 强鉴权 + 限制访问来源。
- 无第三方数据上传或遥测：所有网络请求均为发往比亚迪中国区官方云 API（`https://dilinksuperappserver-cn.byd.auto`）的加密 POST。
- 详见 [SECURITY_AUDIT.md](SECURITY_AUDIT.md)（含出站域名、上传行为与供应链核查明细）。

## 已知限制：与官方 App 的登录互斥

比亚迪中国区云端对同一账号实行单会话策略：本集成调用 `/app/auth/login` 会签发新 token 并使官方 App 会话失效（API 返回 `code=22`），反之官方 App 登录也会使本集成 token 失效并触发自动重登，形成互相顶下线。这是云端协议限制，无法通过修改客户端参数绕过。可选缓解方式：

1. **授权账号（推荐，代码已原生支持）**：在比亚迪 App「我的 → 我的车 → 车辆授权 → 新建授权」中给另一个手机号开通授权（授权范围需包含「钥匙与控制 / 车辆位置」），副号注册激活后专供 HA 使用，主号官方 App 即可保持在线。集成会根据车辆列表中的 `empowerId` 自动识别授权账号，并在请求信封中使用 `identifierType=1`（`get_gps` / 实时车况 / 历史数据 / 远控全链路已适配），同时提供 `account_type` 实体显示「授权账号」。授权有期限，到期需续期；部分接口仍可能受云端权限限制。
2. 需要频繁使用官方 App 控车时，在 HA「设备与服务」中临时禁用本集成条目，用完再启用。
3. 将 `code=22` 自动重登改为延迟冷却，避免短时间内反复互踢（代价是 HA 数据短时停止刷新）。
4. 若希望完全不经过比亚迪云端，可改用车机端采集类方案（如 `byd-collector` / `Overdrive` 的 MQTT 输出）接入 HA，但需要车机侧载，存在质保风险。

## 发版（维护者）

- 推送到 `master` 触发 `.github/workflows/release.yml`：自动按 `YYYY.MM.DD.N` 递增版本号、回写 `manifest.json`、打包 `byd_china.zip` 与 `byd_china.zip.sha256`，并创建**正式 Release**（`prerelease: false`），HACS 可直接检测到更新。
- 也可在 Actions 中手动触发 `workflow_dispatch`，指定 `version` 与 `prerelease`。
- 发版前同步更新 README / CHANGELOG；NAS 上部署前先备份旧组件目录。

## 语言

默认简体中文（zh-Hans），界面文本随 Home Assistant 语言设置自动切换。

## 许可证

上游仓库未声明 LICENSE，本 fork 暂不擅自添加许可证；对外再分发前请先联系原作者确认授权。

## 免责声明

本项目与比亚迪股份有限公司无关。使用本组件需自行承担风险。

[hacs]: https://github.com/hacs/integration
[hacsbadge]: https://img.shields.io/badge/HACS-Custom-41BDF5.svg
[ha-badge]: https://img.shields.io/badge/Home%20Assistant-2024.6-%2341BDF5
[hass]: https://home-assistant.io
[releases-shield]: https://img.shields.io/github/v/release/pyss56/byd_china
[releases]: https://github.com/pyss56/byd_china/releases
[commits-shield]: https://img.shields.io/github/commit-activity/y/pyss56/byd_china
[commits]: https://github.com/pyss56/byd_china/commits/master
