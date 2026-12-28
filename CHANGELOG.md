# Changelog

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
