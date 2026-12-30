# BYD China 集成安全审计报告

- 审计基线：`BeYourDreams/byd_china` @ `0489567`（版本 `2026.08.13.3`）；加固后版本 `pyss56/byd_china` `2026.12.29.6`（含 Lovelace 仪表板卡片）
- 审计日期：2026-12-29
- 审计范围：全仓库 Python 源码、GitHub Actions workflow、manifest/HACS 配置、git 全历史、网络出站与上传行为
- 方法：静态代码审查（凭据流、加密实现、网络层、日志与文件落盘、危险调用）、正则扫描（密钥/Token/私钥/硬编码口令）、依赖与供应链检查、出站域名与 HTTP 方法核查

## 结论

未发现硬编码密钥、Token、私钥或真实账号口令；未发现 `eval`/`exec`/`pickle`/`os.system`/`subprocess` 调用；HTTP 走 HTTPS 默认证书校验（`aiohttp` 默认 `ssl=True`，未见 `verify=False`）；**未发现向第三方服务器上传数据、遥测埋点或崩溃上报行为**。发现 **5 项可修复问题** 与 **4 项协议/生态固有风险**，其中可修复项均已在本 fork 中修正。

## 已修复问题

| 级别 | 问题 | 位置 | 修复 |
|---|---|---|---|
| 中 | 重新认证（reauth）与重新配置（reconfigure）表单把已保存的比亚迪账号密码、6 位控制 PIN 明文回填到表单默认值；且字段为普通文本输入，密码在 UI 中可见 | `config_flow.py` `_build_user_schema` / `_reauth_defaults` / `async_step_reconfigure` | 密码与 PIN 改用 `selector.TextSelectorType.PASSWORD` 掩码输入；reauth/reconfigure 不再回填密码与 PIN |
| 中 | 调试转储（`.storage/byd_vehicle_debug/*.json`）含完整 VIN 与 GPS 坐标，默认文件权限受 umask 影响，可能组内/其他用户可读 | `coordinator.py` `_write_debug_dump` | 目录 `0700`、文件 `0600`；默认仍关闭 `debug_dumps` |
| 低 | GPS 拉取失败警告打印完整 VIN，其余日志均只保留后 6 位 | `coordinator.py:642` | 改为 `self._vin[-6:]` |
| 低 | 登录成功以 INFO 级别记录 `superId`（账号级标识），envelope 构建 DEBUG 日志打印 `identifier`、`user_id`、`super_id` | `pybyd_china/client.py:308,737` | INFO 降为 DEBUG 且仅保留后 4 位；envelope 日志仅记录是否存在布尔值 |
| 中 | `manifest.json` 依赖 `pycryptodome` 未锁版本，HA 安装时会拉取最新主版本（PyPI 已出现 4.x），存在破坏兼容性与供应链漂移风险 | `manifest.json` | 固定为 `pycryptodome==3.24.1`（3.x 最新稳定版） |

## 网络出站与上传行为核查

| 项目 | 核查结果 |
|---|---|
| 唯一出站域名 | `https://dilinksuperappserver-cn.byd.auto`（比亚迪中国区官方云 API，定义于 `pybyd_china/config.py`、`const.py`） |
| 请求方式 | 全部经 `BydClient._post_secure()` 发送 `aiohttp` 加密 POST（WBSK 信封加密 + 签名），无明文 HTTP |
| 请求端点 | `/app/auth/login`、`/app/auth/getAllListByUserId`、`/vehicleInfo/vehicle/vehicleRealTimeRequest`、`/vehicleInfo/vehicle/vehicleRealTimeResult`、`/vehicleInfo/gps/locationRequestService`、`/vehicle/vehicleswitch/verifyControlPassword`、`/vehicleInfo/vehicle/getHistoricalDataByVin`、`/vehicleInfo/vehicle/getRecentDataByVin` 等 |
| 发送的数据 | 手机号、密码（经 `MD5(MD5(password))` 派生密钥加密）、合成设备指纹（IMEI MD5、机型等）、VIN、控制 PIN 校验、远程控制指令、GPS/车况查询请求——均为复刻比亚迪 App 协议所必需 |
| 第三方上传/遥测 | **无**：未发现文件/图片上传接口、统计埋点、崩溃上报、analytics SDK、MQTT 实际连接或第三方域名请求（源码中 `homeassistant.com`、`description.com` 仅出现在文档字符串/正则中） |
| 本地落盘 | 调试转储 `.storage/byd_vehicle_debug/*.json` 含完整 VIN 与 GPS 坐标，默认关闭，仅写本地不上传；目录 `0700`、文件 `0600` |
| 前端卡片（2026.12.29.2+） | `www/byd-china-card.js` 为本地自包含 ES Module，由集成注册 `/byd_china/byd-china-card.js` 静态路径；无第三方 JS 依赖、无埋点/上报、无外部地图瓦片或地图 Key；2026.12.29.6 起按 `sensor.*vehicle_image` 展示比亚迪官方 CDN 下发的实车图片（仅 `<img>` 加载，无外部脚本，加载失败回退内置 SVG）；「定位」页仅跳转到本机 HA 侧边栏「地图」（高德地图卡片，WGS-84 自动转 GCJ-02）；所有文本经 HTML 转义，控车动作复用 HA 服务与比亚迪云端 PIN 校验 |

## 协议与生态固有风险（不可单方面修改，需知悉）

1. **加密协议由比亚迪云端决定**：`crypto.py` 使用 AES-128-CBC + 零 IV，登录密钥由 `MD5(MD5(password))` 派生，签名为 SHA1 变体；`wbsk.py` 内嵌白盒 AES 查表。这些是复刻比亚迪 App 协议所必需，改动会导致无法登录/控车。建议仅使用独立强密码，不要复用其他站点口令。
2. **凭据落盘于 HA 配置条目**：账号密码与控制 PIN 保存在 Home Assistant 的 `.storage/core.config_entries`，需在 NAS 层面限制 `.storage` 目录权限并定期备份加密。
3. **远程控制能力**：集成提供锁车/解锁、空调、车窗等控制服务（需 6 位控制 PIN 校验），HA 侧应限制暴露到公网，务必通过 HTTPS 反代 + 强鉴权访问。
4. **许可证缺失**：上游仓库未声明 LICENSE，fork 后再分发/公开提供 HACS 自定义仓库存在授权不确定性；正式对外分发前建议联系原作者确认许可。
5. **与官方 App 的单会话互斥**：比亚迪中国区云端按账号维持单一有效会话，本集成 `/app/auth/login` 签发新 token 会使官方 App 掉线（`code=22`），官方 App 登录也会使集成会话失效并触发 `_retry_on_session_expired` 自动重登。属云端策略，不能通过客户端参数规避；缓解方式见 README「已知限制：与官方 App 的登录互斥」（授权副账号、错峰启用、重登冷却，或改用车机端 MQTT 采集）。

## 供应链与 workflow 加固（见 `.github/workflows/release.yml`）

- `permissions` 收敛为 `contents: write`（仅此作业需要）
- `actions/checkout@v4` 与 `softprops/action-gh-release@v2` 固定到 commit SHA
- `prerelease` 可控（默认正式版，仅 `*beta*` tag 标预发布），确保 HACS 默认可发现
- 发布产物附 `byd_china.zip.sha256` 校验文件
