# XVault

XVault 是基于 [BetterX](https://github.com/Iskongkongyo/BetterX) 的独立油猴脚本，帮助你在 X 时间线里找回看过的帖子。按 **Alt+X** 打开面板，可以搜索正文、作者和备注，也能置顶、收藏或导出记录。

## 安装与迁移

1. 在浏览器中安装 Tampermonkey。如果已经使用 BetterX，建议先导出完整备份并停用旧脚本。
2. 打开 [XVault.user.js 安装链接](https://raw.githubusercontent.com/yudong820/XVault/main/XVault.user.js)，在油猴中确认安装，刷新 X 页面。
3. 在「帖子 → 统计与筛选」选择列表样式和记录范围。默认使用紧凑列表，点击摘要可展开完整卡片。

XVault 沿用 BetterX 的 IndexedDB 数据库名。同一浏览器配置、同一站点下通常可以继续使用已有记录。部分油猴偏好按脚本隔离，可能需要重新设置。请勿同时启用这两个脚本。

## 记录规则

| 模式 | 保存条件 |
| --- | --- |
| 全部出现（默认） | 保存允许来源中已加载的帖子，包括预加载内容 |
| 有效浏览 | 前台连续可见至少一半并停留 0.8 秒，或主动打开 |
| 仅打开详情 | 保存主动打开的帖子 |

详情页来源默认关闭。若想记录直接访问的详情网址，在「统计与筛选」中勾选「记录详情页来源」。手动标为已读不会增加打开数量。快速消失仅表示短暂可见后页面移除了帖子，无法推断原帖是否已删除。

## 性能和数据

- 帖子列表只渲染可见区域、附近的缓冲行和正在编辑的卡片。按日期分组的列表可折叠整天。
- 本地数据库分批读取。候选达到 1,000 条时，文本搜索优先使用后台线程，无法启用时回到主线程。
- 浏览记录保存在浏览器内，清理站点数据可能丢失记录。备份包含帖子和备注，请妥善保管。
- 继承的媒体和通知功能会访问 X 接口及媒体域名。通知管理使用当前 X 登录会话，修改订阅会影响账号。权限和允许访问的域名见脚本头。

## 更新与测试

XVault 关闭了油猴自动更新以保护本地改动。要合并新版 BetterX，请下载完整仓库，在 Windows 上安装 Node.js 22 或更高版本和 Git，双击 **一键更新 XVault.cmd**。检查合并结果后，将 `XVault.user.js` 保存到油猴。合并冲突时保留原文件。

详见[更新、恢复和测试说明](XVault-Update/使用说明.md)。`XVault-Update/upstream.txt` 是三方合并需要的原版源码，无需安装。

```powershell
node --check XVault.user.js
node XVault-Update/test.cjs
# 可选，需要 Python、Playwright 和 Chromium，使用模拟页面
python -X utf8 XVault-Update/browser-test.py
```

## 致谢与许可

基于流萤可爱捏的 [BetterX 原作](https://greasyfork.org/scripts/588748)，使用 [MIT 许可](LICENSE)。XVault 由 yudong820 维护，增加了虚拟滚动、紧凑列表、浏览判断和本地三方合并工具。
