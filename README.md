# XVault

XVault 是基于 [BetterX](https://github.com/Iskongkongyo/BetterX) 的独立油猴脚本，帮助你在 X 时间线里找回看过的帖子。按 **Alt+X** 打开面板，可以搜索正文、作者和备注，也能置顶、收藏或导出记录。

## 安装与迁移

1. 在浏览器中安装 Tampermonkey。如果已经使用 BetterX，建议先导出完整备份并停用旧脚本。
2. 打开 [XVault 稳定版安装链接](https://raw.githubusercontent.com/yudong820/XVault/stable/XVault.user.js)，在油猴中确认安装，刷新 X 页面。
3. 在「帖子 → 统计与筛选」选择列表样式和记录范围。默认使用紧凑列表，点击摘要可展开完整卡片。

XVault 沿用 BetterX 的 IndexedDB 数据库名。同一浏览器配置、同一站点下通常可以继续使用已有记录。部分油猴偏好按脚本隔离，可能需要重新设置。请勿同时启用这两个脚本。

## 找回、筛选和整理帖子

按 **Alt+X** 打开「帖子 → 统计与筛选」。工具栏默认折叠。

| 入口 | 用法 |
| --- | --- |
| 阅读位置 | 停止滚动后自动记忆，也可以单独标记。刷新后点「上次阅读」或「回到标记」。如果原帖尚未加载，可以定位相邻帖或打开原帖。 |
| 内容过滤 | 查看本地过滤原因，单独显示一条、信任作者，或暂停 10 分钟。可关闭时间线中的原因提示。 |
| 组合搜索 | 选择作者、媒体、抓取日期和标签，也可以在搜索框输入 `from:alice since:2026-01-01 has:video -is:opened`。 |
| 收藏标签 | 展开单条卡片点「标签」添加彩色标签。工具栏的「收藏标签」批量修改当前筛选命中的收藏。JSON 备份包含标签。 |

查询示例和存储范围见[使用说明](XVault-Update/使用说明.md)。

## 下载、拼图和导出

- **下载历史**。打开面板右上角「⋯ → 下载历史」，按作者、帖子 ID 或类型查找图片、视频、GIF、拼图和截图。点记录打开原帖。旧版只记录过帖子 ID，无法推断具体下载了哪张图。
- **多图拼接**。启用媒体下载后，长按帖子下载按钮或按住 Shift 点击，选中 2–9 张图片。选择纵向、横向或网格，点「拼图预览」即可保存 PNG 或 JPEG。已下载的原图带 ✓，支持「仅选未下载」。
- **Markdown 导出**。在「⋯ → 导出 Markdown」中导出当前筛选命中的全部记录，也可限定为其中的收藏。备注与媒体预览链接默认不导出。要恢复数据请使用 JSON 备份。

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

**从 4.5.0.5 或更早的本地版本迁移时，请先备份并手动安装一次稳定版。** 旧版禁用了更新检查。4.5.0.6 起，保持油猴的脚本更新检查开启，即可按油猴的检查周期获取稳定版。仅在油猴编辑器内做的修改可能被自动更新覆盖。

[GitHub Actions](https://github.com/yudong820/XVault/actions/workflows/xvault.yml) 每 6 小时检查一次 BetterX。发现新版后会三方合并，检查脚本权限、版本和定制功能，运行更新器测试及 Chromium 界面回归。全部通过且发布文件校验一致后，才会更新 `stable` 分支。可在 [Releases](https://github.com/yudong820/XVault/releases) 查看历史版本。

**回退已安装的脚本**。先在右上角「⋯ → 备份全部」导出 JSON，再点「⋯ → 版本回退」，选一个历史稳定版，在油猴中确认安装并刷新页面。回退只影响本机。旧版可能无法保留新增字段。回退包的版本号比当前版本多一段 `.1`，以便跳过本次更新，继续接收下一正式版。需要提前恢复时可以手动重装上方稳定版。

若要独立维护本地修改，可在油猴中关闭此脚本的自动更新，下载完整仓库，在 Windows 安装 Node.js 22 或更高版本和 Git 后双击 **一键更新 XVault.cmd**。**一键回退 XVault.cmd** 能撤回工具生成且之后未经编辑的一次本地升级。两个启动器都只处理磁盘文件。

详见[更新、恢复和测试说明](XVault-Update/使用说明.md)。`XVault-Update/upstream.txt` 是三方合并需要的原版源码。维护工具从 `XVault-Update/modules/` 组装功能模块。油猴只需安装单个 `XVault.user.js`，运行时不会从仓库加载模块。

```powershell
node --check XVault.user.js
node XVault-Update/patches.cjs
node XVault-Update/test.cjs
# 可选，需要 Python、Playwright 和 Chromium，使用模拟页面
python -X utf8 XVault-Update/browser-test.py
```

## 🙏 参考项目与致谢

XVault 基于 [流萤可爱捏（Iskongkongyo）](https://github.com/Iskongkongyo) 的 **[更好的 X（BetterX）](https://github.com/Iskongkongyo/BetterX)** 二次开发。感谢原作者开源并持续维护帖子记录、内容过滤、媒体下载、截图和通知管理等功能。XVault 的自动更新工具以 [Greasy Fork 上的 BetterX 发布版](https://greasyfork.org/zh-CN/scripts/588748) 为上游，合并新版时保留本项目的定制功能。

### XVault 的设计参考

感谢以下项目的作者和贡献者公开设计与实现。下表列出我们在开发时参考的具体做法，使用 XVault 无需额外安装这些项目。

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

### BetterX 原作的参考项目与贡献者

以下来源由 [BetterX 原作者在致谢中列出](https://github.com/Iskongkongyo/BetterX#-致谢)。XVault 沿用了相关功能，在此一并致谢。

- [X黄推机器人隐藏器](https://greasyfork.org/zh-CN/scripts/570683)（irena3302）与 [X (Twitter) 黄推清道夫](https://greasyfork.org/zh-CN/scripts/588348)（hibrook）— 文本归一化、账号白名单、风险评分与页面过滤。
- [X/Twitter Clean-up & Wide Layout Display](https://greasyfork.org/zh-CN/scripts/545419)（hzbrrbmin）— 隐藏侧栏元素、调整时间线宽度。
- [X/Twitter 媒体批量下载器](https://greasyfork.org/zh-CN/scripts/528890)（azuki_0306）与 [微博/X 图片批量下载器](https://github.com/gbandszxc/weibo-image-downloader)（gbandszxc）— 补取视频地址、长按选择媒体与缩略图勾选。
- [X Post Screenshot](https://github.com/PYUDNG/x-post-screenshot)（PYUDNG）— 帖子菜单中的截图入口、页面渲染与资源处理。
- [鱼皮的 X 助手](https://github.com/liyupi/yupi-x-helper)（liyupi）— 从页面已加载的数据中恢复帖子浏览量。
- [LolipopJ](https://github.com/LolipopJ) 通过 [BetterX PR #3](https://github.com/Iskongkongyo/BetterX/pull/3) 贡献了作者链接功能及相关布局、缓存与测试。

## 📄 许可证

XVault 由 [yudong820](https://github.com/yudong820) 维护，沿用 [MIT 许可证](LICENSE)，保留 BetterX 原作者的版权声明。各参考项目的许可条款见对应项目页面。
