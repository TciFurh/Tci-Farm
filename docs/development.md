# 开发与验证

[返回首页](../README.md) · [接入机器人](setup.md) · [素材维护](materials.md#维护素材)

## 分支说明

| 分支 | 框架 | 入口 |
|---|---|---|
| `master` | JiuLi | `index.js`（`export default class extends JiuLiPlugin`） |
| `main` | ALemonJS | `src/index.ts`（`defineChildren` + `Router.create()`） |

本分支使用 TypeScript 和 LvyJS。插件由 ALemonJS 加载，运行时入口为 `lib/index.js`。

## 本地开发

建议用 Node.js 22 和 npm。先在仓库根目录运行以下命令。

```bash
npm install
npm test
```

- `npm run dev` 通过 `app.ts` 加载源码。接入机器人时，在本地配置 `alemon.config.yaml`，不要提交凭据。
- `npm test` 依次执行素材清单检查、类型检查、ESLint、构建和 Node 测试。测试使用临时数据目录，覆盖真实引擎启动和浏览器截图。扫码、登录凭据、游戏账号和对外发消息使用模拟数据。
- 渲染需要本机 Chrome 或 Edge。找不到浏览器时将 `TCI_BROWSER` 设为可执行文件的绝对路径。

### 调试卡片

执行 `npm run view` 启动 JSXP 预览。访问 [帮助](http://127.0.0.1:8080/help)、[主人帮助](http://127.0.0.1:8080/owner)、[素材管理](http://127.0.0.1:8080/materials)、[概览](http://127.0.0.1:8080/overview)、[农田](http://127.0.0.1:8080/land)、[可收获](http://127.0.0.1:8080/ripe)、[待照料](http://127.0.0.1:8080/care)、[背包](http://127.0.0.1:8080/bag)、[设置](http://127.0.0.1:8080/settings)、[自动化](http://127.0.0.1:8080/automation)、[账号管理](http://127.0.0.1:8080/manage)、[种植策略](http://127.0.0.1:8080/strategy)、[账号](http://127.0.0.1:8080/account) 或 [登录](http://127.0.0.1:8080/login)。演示数据由 `jsxp.config.tsx` 提供。平台原生按钮由消息层生成，未绘制在图片内。

## 目录结构

```text
app.ts                    本地开发入口
src/
├── index.ts              插件注册
├── router.ts             群聊和私聊的指令路由
├── app/                  路径配置、启动和卸载
├── response/             消息事件、卡片与按钮组装
├── img/                  React 视图、公共组件和 Tailwind 样式
├── features/
│   ├── account/          账号选择、默认账号、解绑与删除
│   ├── login/            扫码、输码和续码
│   ├── automation/       设置规则、参数解析、保存与回读
│   └── farm/             概览、土地、背包和设置卡片数据
└── infrastructure/       引擎 IPC、素材解析与安装、绑定持久化、平台和浏览器适配
engine/                   原版游戏引擎，独立子进程
resources/                素材清单、背景及保留的旧版 HTML 模板
test/                     Node 回归测试
```

## 静态资源与存储

- 随源码发布的 JSON、样式和图片用 LvyJS 的 `import` 引入。`lvy.config.ts` 按清单生成 `virtual:tci-farm-previews`，相同 SHA-256 的预览图共用一条图片导入。构建前用 `npm run materials:check` 校验源文件，打包后从 `lib/assets` 取图。
- 插件可变文件通过 `src/infrastructure/storage/files.ts` 取得 `@alemonjs/db` 的 FileStore。绑定和素材使用相同的插件名与目录标识。素材加载先异步校验文件，React 只读取内存快照。
- `src/infrastructure/storage/legacy.ts` 是插件中唯一使用原生文件接口的兼容模块，只负责迁移原目录、读取旧离线包和外置原图库。独立引擎及登录组件沿用各自的运行目录，开发脚本与测试在宿主插件之外执行。
- 进程内的会话、确认、互斥及渲染缓存无需持久化。目前没有 Redis、SQL 或对象存储业务。以后按实际存储类型选用 `@alemonjs/db` 对应接口，避免在插件中自行建立客户端。

### 绑定存储

`src/infrastructure/storage/bindings.ts` 使用 `createFileStore('tci-farm')`。同一宿主进程中，指向同一文件的模块实例共用串行队列。不要跨进程并发写同一文件。写入时先生成同目录临时文件再重命名。卸载会拒绝新请求，等待队列结束，重命名期间取消的普通修改会先恢复原快照。删除引擎账号前先持久化 `pendingRemoval`，恢复时只核对该目标。所有调用方都要等待操作完成。绑定权限在设置保存和登录结果发送前再次核对。详见[升级和迁移](setup.md#升级和迁移)。

## 引擎说明

- 基于 [qq-farm-bot](https://github.com/liyangpengs/qq-farm-bot) 的核心抽取，去掉了 Web 面板，只保留协议运行时。
- 对核心做了两处改动：`start()` 支持 `skipAccountRestore`（启动时不自动拉起历史账号）；移除好友互动与牧场的全部实现（`services/friend`、`services/ranch` 仅保留调度占位），只保留农场能力。
- 账号数据存放在 `data/engine/`（可用 `TCI_FARM_DATA` 指定数据目录）。
- 插件只携带轻量预览图与校验清单。原图和文档截图放在独立图库 Tci-Farm-assets。卡片优先读取通过校验的受管包。
- 登录后由核心的自动化调度器按设置执行，插件只负责展示和改配置。

## 提交前检查

- 改动路由或按钮后，验证群聊和私聊的权限、账号选择和翻页。登录指令在群聊中只能返回私聊提示。
- 调整图片后，按[素材维护流程](materials.md#维护素材)生成清单，执行 `npm run materials:verify`，再用 `npm test` 跑全量测试。
- 执行 `npm pack --dry-run` 核对 npm 包内容。仓库中的 `docs/` 仅用于文档和预览，不随插件安装。不要提交登录信息、本地配置或真实用户数据。
