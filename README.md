# XVault

[![最新版本](https://img.shields.io/github/v/release/yudong820/XVault?sort=date&label=Release&color=0969da)](https://github.com/yudong820/XVault/releases/latest)
[![GitHub Actions](https://github.com/yudong820/XVault/actions/workflows/xvault.yml/badge.svg?branch=main)](https://github.com/yudong820/XVault/actions/workflows/xvault.yml)
[![许可证](https://img.shields.io/github/license/yudong820/XVault?label=License&color=8250df)](LICENSE)

XVault 是基于 [BetterX](https://github.com/Iskongkongyo/BetterX) 的油猴脚本，帮你找回在 X 上看过的帖子、记住阅读位置、整理收藏和下载媒体。

**[安装稳定版](https://raw.githubusercontent.com/yudong820/XVault/stable/XVault.user.js)**　·　[使用指南](docs/使用说明.md)　·　[版本记录](https://github.com/yudong820/XVault/releases)　·　[反馈问题](https://github.com/yudong820/XVault/issues)

## 🚀 快速开始

> **从 BetterX 迁移？** 请先备份数据并停用旧脚本。同一浏览器配置和站点下通常可以沿用已有记录，部分偏好需要重新设置。

1. 在浏览器中安装 [Tampermonkey](https://www.tampermonkey.net/)。
2. 点击 **[安装 XVault](https://raw.githubusercontent.com/yudong820/XVault/stable/XVault.user.js)**，在油猴中确认安装，然后刷新 [X](https://x.com/home)。
3. 按 <kbd>Alt</kbd> + <kbd>X</kbd> 打开面板。默认使用紧凑列表，点击摘要即可展开帖子。

## 🔎 找回与整理帖子

在「帖子」页点击 **统计与筛选**，展开默认收起的工具栏。

| 想做什么 | 操作 |
| --- | --- |
| 继续阅读 | 停止滚动后自动保存进度。点「阅读位置 → 上次阅读」返回，也可以手动标记。 |
| 找一条旧帖 | 用「组合搜索」筛选作者、抓取日期、媒体和标签。搜索框也能直接查正文、作者和备注。 |
| 整理收藏 | 展开卡片点「标签」添加彩色标签，或在「收藏标签」批量整理当前筛选中的收藏。 |
| 查看隐藏帖 | 在过滤提示上点「查看一次」或「信任作者」。也可以在「内容过滤」中暂停过滤 10 分钟。 |

例如，想找 `@alice` 的视频帖，只看 2026 年 1 月 1 日以来记录且尚未打开的内容，可以输入下面这条查询。

```text
from:alice since:2026-01-01 has:video -is:opened
```

空格表示同时满足，减号表示排除。日期按最后抓取时间计算。[查看更多搜索示例](docs/使用说明.md#组合搜索和标签)

<details>
<summary>哪些帖子会被记录？</summary>

在「统计与筛选」里切换记录范围，不会清除已有记录。

| 记录范围 | 保存条件 |
| --- | --- |
| 全部出现（默认） | 保存允许来源中已加载的帖子，包括预加载内容。 |
| 有效浏览 | 帖子在前台连续可见至少一半并停留 0.8 秒，或主动打开详情。 |
| 仅打开详情 | 只保存主动打开的帖子。 |

直接访问详情网址默认不记录。如有需要，勾选「记录详情页来源」。手动标为已读不会增加打开次数。「快速消失」只表示页面移除了短暂出现的帖子，无法据此判断原帖是否已删除。

</details>

## 📥 下载、导出与备份

**下载与拼图**　启用媒体下载后，长按帖子下载按钮，或按住 <kbd>Shift</kbd> 点击。选中 2–9 张静态图片，即可预览纵向、横向或网格拼图，保存为 PNG 或 JPEG。已下载项带 ✓，可用「仅选未下载」补齐其余图片。

| 面板右上角「⋯」 | 用途 |
| --- | --- |
| 下载历史 | 按作者、帖子 ID 或媒体类型查找记录，点击可打开原帖。旧记录可能只有帖子 ID。 |
| 导出 Markdown | 导出当前筛选结果或其中的收藏，适合阅读和整理。备注与媒体预览链接默认不导出。 |
| 备份全部 / 导入 | 用 JSON 备份或恢复帖子、备注和收藏标签。阅读位置和下载明细不随帖子备份导出。 |

> **浏览记录保存在本机。** 清理站点数据前请先备份，妥善保管含私人备注的文件。媒体和通知功能会访问 X 及媒体域名，修改通知订阅会影响当前登录账号。

## 🔄 更新与回退

开启油猴的脚本更新检查，即可按油猴的检查周期获取稳定版。使用 **4.5.0.5 或更早版本** 的用户需先备份，再手动安装一次稳定版。

需要回退时，先点 **⋯ → 备份全部**，再点 **⋯ → 版本回退**。选择历史稳定版，在油猴中确认安装并刷新 X。回退只影响本机，旧版可能无法保留新增字段。

<details>
<summary>为什么回退后版本号多了 <code>.1</code>？</summary>

回退包使用所选历史版本的代码，并在当前版本号末尾加上 `.1`。这样油猴会跳过刚退掉的版本，下一正式版仍可自动更新。也可以随时[重新安装最新稳定版](https://raw.githubusercontent.com/yudong820/XVault/stable/XVault.user.js)。

</details>

## 🛠️ 开发与维护

[GitHub Actions](https://github.com/yudong820/XVault/actions/workflows/xvault.yml) 每 6 小时检查一次 [BetterX 上游](https://greasyfork.org/zh-CN/scripts/588748)。发现更新后，自动合并源码并重新组装模块。权限检查、回归测试和发布文件校验全部通过后，才会更新 `stable` 分支。

<details>
<summary>本地定制、性能与测试命令</summary>

### 项目结构

根目录的 `XVault.user.js` 是完整安装包，`XVault.meta.js` 供油猴检查更新。正常使用只需安装前者。

| 目录 | 内容 |
| --- | --- |
| [docs/](docs/) | 使用指南、更新与恢复说明 |
| [src/](src/) | [功能模块](src/modules/) 和用于三方合并的 BetterX 原版基准 `upstream.txt` |
| [tools/](tools/) | Windows 启动器、模块组装、合并、回退与发布工具 |
| [tests/](tests/) | 离线升级、回退和浏览器回归测试 |

### 本地定制

若要长期保留个人修改，请关闭油猴对此脚本的自动更新，避免编辑器中的改动被覆盖。在 Windows 安装 Node.js 22 或更高版本及 Git，下载完整仓库并打开 [tools/](tools/)。

- 双击 **一键更新 XVault.cmd**，检查并合并 BetterX 新版。
- 双击 **一键回退 XVault.cmd**，撤回最近一次匹配备份且之后未经编辑的本地升级。

两个启动器只修改磁盘文件。[查看更新与恢复说明](docs/使用说明.md#可选的本地更新)

### 性能与测试

列表只渲染可见区域、附近的缓冲行和正在编辑的卡片。IndexedDB 分批读取记录。搜索候选达到 1,000 条时优先使用后台线程。可在「设置 → 高级设置 → 性能统计」查看运行情况。

```powershell
node --check XVault.user.js
node tools/patches.cjs
node tests/test.cjs

# 浏览器回归测试使用模拟页面，需安装 Python、Playwright 和 Chromium
python -X utf8 tests/browser-test.py
```

</details>

## 🙏 参考项目与致谢

特别感谢 [流萤可爱捏（Iskongkongyo）](https://github.com/Iskongkongyo) 开源并维护 **[更好的 X（BetterX）](https://github.com/Iskongkongyo/BetterX)**。XVault 沿用了原作的帖子记录、内容过滤、媒体下载、截图和通知管理等功能。

<details>
<summary>XVault 的设计参考</summary>

感谢以下作者和贡献者公开设计与实现。使用 XVault 无需额外安装这些项目。

| 参考项目 | 作者或维护者 | 参考内容 |
| --- | --- | --- |
| [X (Twitter) 实用增强套件](https://github.com/CDOccc/x-enhancer) | [香香软软福瑞控（CDOccc）](https://greasyfork.org/zh-CN/scripts/610674) | 集中处理变化的帖子，减少重复扫描，以及多图拼接的交互设计 |
| [Scrollmark](https://github.com/kmccleary3301/scrollmark) | [kmccleary3301](https://github.com/kmccleary3301) | 分批读取 IndexedDB、虚拟滚动、后台搜索和组合查询语法 |
| [X History](https://github.com/LGCALIVE/x-history) | [LGCALIVE](https://github.com/LGCALIVE) | 紧凑摘要、单条展开和按日期分组 |
| [X 浏览历史记录器](https://greasyfork.org/zh-CN/scripts/578583) | [qwq202](https://greasyfork.org/users/1469483-qwq202) | 将主动打开详情与时间线浏览分开记录 |
| X Reading Position & Media Download（Greasy Fork 编号 517767，原页面已失效） | Copiis | 用帖子 ID 和相邻帖恢复阅读位置，支持手动标记 |
| [KeepXClean](https://github.com/KeepXClean/keepxclean) | [KeepXClean](https://github.com/KeepXClean) | 在过滤位置展示命中原因，提供临时查看入口 |
| [Twitter / X 关键词屏蔽工具](https://github.com/livingfree2023/x-keyword-blocker) | [livingfree2023](https://github.com/livingfree2023) | 临时暂停过滤，按帖子保留查看例外 |
| [X Bookmark Manager](https://github.com/taoquo/x-master) | [taoquo](https://github.com/taoquo) | 给收藏添加标签，集中整理未分类内容 |
| [Twitter/X Media Downloader](https://greasyfork.org/zh-CN/scripts/529453) | [人民的勤务员](https://greasyfork.org/users/1169082) | 保存下载历史和将记录导出为 Markdown 的思路 |
| [patch-package](https://github.com/ds300/patch-package) | [ds300](https://github.com/ds300) | 将本地改动拆成可单独维护和校验的补丁 |
| [Pull](https://github.com/wei/pull) | [wei](https://github.com/wei) | 自动跟踪上游更新，并在合并前检查变更 |

</details>

<details>
<summary>BetterX 原作的参考项目与贡献者</summary>

以下来源由 [BetterX 原作者在致谢中列出](https://github.com/Iskongkongyo/BetterX#-致谢)。XVault 沿用了相关功能，在此一并致谢。

- [X黄推机器人隐藏器](https://greasyfork.org/zh-CN/scripts/570683)（irena3302）与 [X (Twitter) 黄推清道夫](https://greasyfork.org/zh-CN/scripts/588348)（hibrook）— 文本归一化、账号白名单、风险评分与页面过滤。
- [X/Twitter Clean-up & Wide Layout Display](https://greasyfork.org/zh-CN/scripts/545419)（hzbrrbmin）— 隐藏侧栏元素、调整时间线宽度。
- [X/Twitter 媒体批量下载器](https://greasyfork.org/zh-CN/scripts/528890)（azuki_0306）与 [微博/X 图片批量下载器](https://github.com/gbandszxc/weibo-image-downloader)（gbandszxc）— 补取视频地址、长按选择媒体与缩略图勾选。
- [X Post Screenshot](https://github.com/PYUDNG/x-post-screenshot)（PYUDNG）— 帖子菜单中的截图入口、页面渲染与资源处理。
- [鱼皮的 X 助手](https://github.com/liyupi/yupi-x-helper)（liyupi）— 从页面已加载的数据中恢复帖子浏览量。
- [LolipopJ](https://github.com/LolipopJ) 通过 [BetterX PR #3](https://github.com/Iskongkongyo/BetterX/pull/3) 贡献了作者链接功能及相关布局、缓存与测试。

</details>

## 📄 许可证

XVault 由 [yudong820](https://github.com/yudong820) 维护，沿用 [MIT 许可证](LICENSE)，保留 BetterX 原作者的版权声明。各参考项目的许可条款见对应项目页面。
