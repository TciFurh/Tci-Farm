# Tci-Farm · QQ 农场机器人插件

在聊天里查看哪块地成熟了、背包里有什么，还能让机器人按你的设置自动种植、收获、施肥和卖果实。支持 QQ 和微信登录，一个用户可以管理多个农场。

**机器人已经装好插件？** 私聊机器人发送 `/农场登录`。想先看看有哪些功能，发送 `/农场帮助`。

[安装与排障](docs/setup.md) · [25 项自动化设置](docs/settings.md) · [素材管理](docs/materials.md) · [开发与验证](docs/development.md)

## 第一次使用

1. **私聊登录。** 发送 `/农场登录`，选择「QQ 扫码」或「微信扫码」，用手机扫码确认。也可以直接发送 `/农场登录 QQ` 或 `/农场登录 微信`。
2. **确认农场在线。** 收到登录结果后，发送 `/农场概览`，核对农场名称、等级和在线状态。如果提示账号已保存但启动失败，请先处理登录问题。
3. **检查自动化。** 农场启动后会按现有配置执行农活。发送 `/农场设置`，重点检查自动卖果实、自动升级土地和自动购买化肥。想保留果实，发送 `/农场设置 5 关`。

> 所有指令以半角 `/` 开头。登录、输码和续码只在私聊中处理。请勿把二维码或登录码发到群里，也不要将它们放进反馈截图。

## 今天的农场怎么样？

| 想做的事 | 发送指令 | 看示例 |
|---|---|---|
| 查看在线状态、经验、资产和今日操作 | `/农场概览` | [概览](https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/overview.png) |
| 查看所有地块、作物和成熟时间 | `/我的农场` | [农田](https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/land.png) |
| 只看成熟的作物 | `/我的农场 可收获` | [可收获](https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/ripe.png) |
| 找出缺水、有草或有虫的地块 | `/我的农场 待照料` | [待照料](https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/care.png) |
| 查看果实、种子、道具和超变物品 | `/农场背包` | [背包](https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/bag.png) |
| 查看或修改自动化 | `/农场设置` | [设置](https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/settings-overview.png) |
| 查看绑定的农场和默认账号 | `/农场账号` | [账号](https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/account.png) |
| 查看登录方式 | `/农场登录` | [登录](https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/login.png) |
| 忘了指令，打开快捷入口 | `/农场帮助` | [帮助](https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/help.png) |

「可收获」和「待照料」只筛选地块，不会执行农活。点击「刷新」保留当前筛选，点击「全部」回到整片农田。没有快捷按钮时，直接发送表中的指令即可。

<details>
<summary>展开对比「可收获」和「待照料」两种视图</summary>

<img src="https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/ripe.png" width="46%" alt="可收获视图，列出已成熟作物"> <img src="https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/care.png" width="46%" alt="待照料视图，标出缺水、杂草和害虫">

</details>

下载仓库后，在浏览器打开 [农场手记交互预览](docs/orchard/index.html)，可以试用页面切换和农田筛选。预览使用演示数据，不会登录或发送消息。

## 有多个农场时，怎么选？

发送 `/农场账号` 查看序号。日常查询默认使用当前默认农场，在指令后加序号即可临时查看其他农场。

| 操作 | 示例 |
|---|---|
| 查看第 2 个农场的状态 | `/农场概览 2` |
| 查看第 2 个农场需要照料的地块 | `/我的农场 2 待照料` |
| 查看第 2 个农场的第 3 页背包，每页最多 24 种 | `/农场背包 2 第3页` |
| 查看第 2 页账号，每页 6 个 | `/农场账号 第2页` |
| 将第 2 个农场设为默认 | `/农场账号 默认 2` |
| 只关闭第 2 个农场的自动卖果实 | `/农场设置 2 5 关` |

**解绑和删除需要二次确认。** 先用 `/农场账号` 重新核对序号，操作后列表顺序可能变化。

- `/农场账号 解绑 2` 解除当前用户与该农场的绑定。引擎仍保留账号，解绑不能替代停止挂机。
- `/农场账号 删除 2` 从机器人引擎删除该账号并停止挂机。删除也会移除该账号关联的所有用户绑定。

农场概览可直接「设为默认」。需要解绑或删除时，点击[账号管理](https://raw.githubusercontent.com/ningmengchongshui/Tci-Farm-assets/c38160bc98b9b3e8d8527b98f42aac71b7184ba0/docs/orchard/manage.png)核对农场，也可发送 `/农场账号 管理 2` 查看第 2 个账号。解绑和删除需要发起人在原会话 **60 秒内** 点击确认，若消息中提供了文字确认指令，也可以复制发送。点击取消、超时或在同一会话发起新的确认后，旧按钮失效。

## 轻量安装与原图

[独立素材库](https://github.com/ningmengchongshui/Tci-Farm-assets) · [下载高清包](https://github.com/ningmengchongshui/Tci-Farm-assets/releases/tag/v1.0.0)

插件自带离线预览图，首次启动无需下载高清资源。需要高清图片时，按[素材管理说明](docs/materials.md)准备图库、离线包或镜像，再由机器人主人发送 `/农场安装素材`。文档截图单独加载。

## 用按钮修改设置

发送 `/农场设置`，从「自动化」「施肥」「施肥购买」「种植策略」「巡查时间」中选择分类。例如进入「自动化」，点击「关卖果」，保存并核对成功后，会收到文字回执和更新后的快捷按钮。点击「刷新」查看完整设置图。25 项设置均有按钮入口。9 项数值设置提供常用值，其他数值和多选土地可用文字指令。

## 登录或使用遇到问题

| 遇到的情况 | 怎么处理 |
|---|---|
| QQ 农场掉线 | 私聊发送 `/农场登录 续码`。首次扫码时如有「下次登录无需确认」选项，可勾选以便续码。续码失败时重新扫码。 |
| 有多个离线 QQ 账号 | 私聊发送 `/农场登录 续码 12345678`，把示例号码替换成已绑定的 QQ 号。这里填 QQ 号，不填农场序号。 |
| 已有 QQ 农场登录码 | 私聊发送 `/农场登录 输码 <code>`，把 `<code>` 整段替换成有效登录码。过期后需要新码。 |
| 微信二维码失效 | 私聊重新发送 `/农场登录 微信`，使用最新的二维码。 |
| 提示卡片已失效 | 重新发送 `/农场账号` 并选择当前仍绑定的农场。 |
| 只有文字、缺图或找不到 NapCat | 请机器人维护者查看[常见问题](docs/setup.md#常见问题)。 |

本仓库 `main` 分支适用于 ALemonJS，自带农场引擎，无需另装 Web 面板。当前不含牧场、好友互动、活动和图鉴。

[开发反馈群](https://qm.qq.com/q/PGDNTe3SA6) · [功能体验群](https://qm.qq.com/q/pwGqTOLaq4)
