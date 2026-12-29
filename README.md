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
