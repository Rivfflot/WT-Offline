# 06 · 服务端 JS/TS 脚本完整接口手册

> **实验期警告（API `0.1-experimental`）**
> 本章描述的所有服务端脚本接口与内部目录对象均处于极初期开发阶段，随时可能随本体迭代调整，现阶段不承诺向后兼容。

---

## 1. 运行环境、Node 24 可擦除 TS 语法与 VS Code 智能补全

本地服务器运行在启动器内置的 **Electron 43 / Node.js 24** 上，**原生开启 TypeScript 类型剥离（Type Stripping）**——玩家电脑上无需安装 Node.js 或 TypeScript 即可直接运行你的 `.ts` 源码！

- **入口探测顺序**：默认依次查找 `server/index.ts` → `server/index.mjs` → `server/index.js`（也可在 `mod.jsonc` 的 `server.entry` 中显式指定相对路径）；
- **若需引入第三方 npm 依赖或特殊语法**：自行在发布前用 `esbuild` / `tsc` 打包为单文件 `server/index.mjs` 分发即可。

### 1.1 直接写 `.ts` 的语法限制（`erasableSyntaxOnly` 正误对照）

Node 24 原生类型剥离只会擦除纯类型标注，不会生成额外运行时 JS 代码。因此支持全部 `interface`、`type`、泛型与 `as`，但**禁止使用 `enum`、`namespace` 或构造函数参数属性（`constructor(private x: number)`）**：

```ts
// ❌ 错误写法：Node 24 原生 TS 剥离不支持 enum，启动会直接报语法错误！
enum FilterMode { All = 'all', Include = 'include', Exclude = 'exclude' }

// ✅ 正确写法：使用 as const 常量对象 + 联合类型（零运行时开销、100% 兼容！）
const FILTER_MODE = { All: 'all', Include: 'include', Exclude: 'exclude' } as const;
type FilterMode = (typeof FILTER_MODE)[keyof typeof FILTER_MODE];
```

### 1.2 外部模组作者如何获得完整的 VS Code 类型提示？

从 WTOffline 源码仓库下载 `packages/mods/src/server-api.ts`（及其引用的同级 `types.ts`）放到你的模组 `server/` 目录下，然后用 **`import type`** 导入上下文类型：

```ts
// ✅ 正确：import type 在运行时会被 Node 24 完全擦除，VS Code 拥有完整自动补全！
import type { WtoServerModContext } from './server-api.ts';

// ❌ 不要对 @wto/mods 做运行时值导入（外部独立模组目录没有 monorepo node_modules，运行时会找不到包）
// import { something } from '@wto/mods';

export default {
  async setup(ctx: WtoServerModContext) {
    ctx.logger.info('mod initialized');
  },
};
```

> 提示：除 `export default { setup(ctx) { ... } }` 外，运行时也兼容直接导出默认函数 `export default function (ctx) { ... }` 或具名导出 `export function setup(ctx) { ... }`。你也可以像 `templates/official-map-selector/server/index.ts` 一样直接在文件顶部声明自己用到的精简 `interface`，做到单文件零外部依赖。

---

## 2. `WtoServerModContext` 上下文对象全属性表

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `ctx.apiVersion` | `string` | 当前运行时的实验期 API 版本号（`"0.1-experimental"`） |
| `ctx.manifest` | `ModManifest` | 本模组解析后的 `mod.jsonc` 清单对象 |
| `ctx.modDir` | `string` | 本模组根目录的绝对路径（可用 `node:fs` 读取模组附带的静态数据文件） |
| `ctx.gameFolder` | `string` | 当前运行的离线游戏副本根目录 |
| `ctx.dataFolder` | `string` | 当前客户端的数据目录（含存档、缓存、日志） |
| `ctx.port` | `number` | 本次启动的本地服务器监听端口 |
| `ctx.logger` | `{ info, warn, error }` | 自动带 `[mod:<id>]` 前缀的日志器，写入 `launcher.log` 与诊断包 |
| `ctx.storage` | `ModStorageApi` | 按账号隔离或全局共享的独立原子 JSON 存档区（见第 3 节） |
| `ctx.hooks` | `ServerModHooksApi` | 生命周期、档案、匹配与对局结算钩子（见第 4 节） |
| `ctx.routes` | `ServerModRoutesApi` | `matching`、`http` 与 `char` 三大协议路由扩展（见第 5 节） |

---

## 3. 独立存档区（`ctx.storage`）

**硬性最佳实践**：请勿往玩家原版 `profile.blk` 塞入自定义非标字段（不仅可能干扰客户端反序列化，玩家关闭或卸载模组后还会在主存档残留脏数据）。所有模组自定进度、开关与统计请一律存入 `ctx.storage`：

```ts
// ① 按本地玩家账号隔离：<dataFolder>/saves/<userId>/mods/<modId>.json
const playerStore = ctx.storage.forPlayer(userId);
const prev = playerStore.read<{ wins: number }>() ?? { wins: 0 };
playerStore.write({ wins: prev.wins + 1 }); // 临时文件原子替换写盘，防断电损坏
// playerStore.remove();

// ② 模组跨账号全局共享存储：<dataFolder>/mods-data/<modId>.json
const sharedStore = ctx.storage.shared();
```

---

## 4. 全部生命周期、档案与对局钩子（`ctx.hooks`）

### 4.1 `ctx.hooks.onDatasetsLoaded(async (datasets) => { ... })`

在本地服务器从叠加后的 `.vromfs.bin` 提取完静态数据集、尚未构建业务服务前触发。可读取或修改：

- `datasets.vehicles`：载具目录数组（`CatalogueVehicle[]`，含价格、研发点、权重、科技树信息）
- `datasets.battleEconomy`：对局收益基数与单车系数表
- `datasets.battleSpawnRules`：出生点、支援机与重生成本规则数据
- `datasets.multiplayerMissions`：`{ categories, missions }` 联机任务元数据
- `datasets.uiLabels` / `datasets.unitNames`：多语言界面标签与载具译名映射
- `datasets.get(datasetId)` / `datasets.set(datasetId, value)`：按数据集 ID 读取或替换任意底层数据集

### 4.2 `ctx.hooks.onCataloguesReady(async (catalogues) => { ... })`

在所有核心业务目录与服务初始化完毕、开始监听端口之前触发，可访问：

- `catalogues.tuning`：合并完成后的全部只读 `Tuning`
- `catalogues.gameModes`：`GameModes` 实例（提供 `ids()`、`byId(id)`、`byName(name)`、`byEconomicName(name)`、`countries()`）
- `catalogues.profiles` / `accounts` / `research` / `equipment` / `repair`
- `catalogues.store` / `inventory` / `trophies` / `items` / `crew` / `decor` / `unlocks` / `clans`
- `catalogues.battleMatchmaker` / `battleEconomy` / `battleStreaks`
- `catalogues.notifyInventoryChanged()`：通知在线客户端立刻刷新外部库存
- `catalogues.notifyUser(userId, eventName, payload)`：向指定在线玩家推送 `mrpc.generic_notify` 实时事件

### 4.3 `ctx.hooks.onServerListening(({ port }) => { ... })` / `onServerClosing(() => { ... })`

分别在 HTTP/匹配端口监听就绪后、以及服务器关闭前（按模组逆序）触发，适合打印就绪地址或清理后台定时器。

### 4.4 档案钩子：`ctx.hooks.profile.onRefresh((profile, userId) => { ... })`

每次读取或更新玩家档案并跑完原生刷新管线后调用（`profile` 为 `@wto/blk` 的内存 `BlkBlock`）。建议只读取档案信息并把衍生数据存入 `ctx.storage.forPlayer(userId)`。

### 4.5 对局与匹配钩子（`ctx.hooks.battle`）

#### ① `ctx.hooks.battle.onBeforeMatchmake(({ userId, eventName, request }) => { ... })`

玩家点击「加入战斗」发起 `match.enqueue`、尚未进入 `BattleMatchmaker` 之前触发，`request` 为客户端提交的原始入队参数对象。

#### ② `ctx.hooks.battle.onFilterMissions((ctx) => { ... })`

`BattleMatchmaker` 已按当前模式与分房权重筛出双边候选任务池、尚未随机抽图时触发：

- `ctx`：`{ userId, modeId, modeName, economicName, minMrank, maxMrank, missions }`；
- 每项 `mission` 结构为 `{ name, path, level?, type?, locName?, postfix? }`；
- **返回值**：返回过滤后的子集数组（返回 `undefined` 表示不干预）。若返回空数组 `[]`，服务端会打印告警并自动回退到过滤前的候选池，确保玩家永远不会因筛选过严而卡死匹配。

```ts
// 示例：只允许匹配关卡路径或名称包含 poland 或 berlin 的地图
ctx.hooks.battle.onFilterMissions(({ missions }) => {
  const picked = missions.filter((m) => /poland|berlin/i.test(m.level ?? m.name));
  return picked.length > 0 ? picked : undefined;
});
```

#### ③ `ctx.hooks.battle.onLiveFact(({ userId, roomId, fact }) => { ... })`

对局进行中，每当客户端通过 `wto_battle.fact` 上报一条实时战斗事件时触发（`roomId` 为 16 位十六进制对局 `sessionId`）。`fact` 公共字段包含 `{ sessionId, localPlayerId, localTeam, kind }`，并按 `fact.kind` 携带以下精确字段：

| `fact.kind` | 触发时机 | 附加字段结构 |
| --- | --- | --- |
| `"event"` | 本地玩家产生得分/击杀/助攻/占点/伤害事件 | `{ time, unit, code, expClass, victim, victimIsPlayer, friendly, modifier, damage }` |
| `"life"` | 本地玩家单次出击生命段更新或阵亡结算 | `{ unit, start, end, died }` |
| `"kill"` | 战场右上角击杀播报栏产生任意击杀（含 AI 互杀） | `{ time, killer, killerTeam, victim, victimTeam }`（MPlayer ID，无玩家单位为 `-1`） |
| `"strike"` | 本地玩家投掷的核弹成功引爆 | `{ time }` |

#### ④ `ctx.hooks.battle.onAfterSettle(({ userId, roomId, summary }) => { ... })`

对局结束、服务端执行完原生 `settleBattle` 结算之后、档案正式写盘之前触发。`summary` 的真实结构为 `{ profile, report, session }`：

- `summary.profile`：已完成本局银狮/研发点结算的玩家档案 `BlkBlock`；
- `summary.report`：客户端上报的本局完整事实 `BattleReport`（含 `outcome: 'win' | 'lose' | 'running'`、`localTeam`、`teamAScore`、`teamBScore`、`sessionStart`、`sessionEnd`、`lives`、`events`、`feed`、`players` 计分板、`nuclearStrikes`、`spares`）；
- `summary.session`：本局会话元数据 `BattleSession`（含 `sessionId`、`roomId`、`modeId`、`modeName`、`economicName`、`difficulty`、`requiredClass`、`missionName`、`country` 等）。

> 再次提醒：统计模组自定成就、连胜或战役进度时，请读写 `ctx.storage.forPlayer(userId)`，切勿往 `summary.profile` 写入非原版自定义键！

---

## 5. 三大通信路由对比与 `matchingApiFunc` 正确签名（`ctx.routes`）

### 5.1 我该选哪种路由？（选型对照表）

| 路由接口 | 适用场景 | 协议格式 | 客户端调用方式 |
| --- | --- | --- | --- |
| **`ctx.routes.matching`**（最推荐） | 原生 DaGui `.nut` 界面弹窗与服务端读写 JSON 数据（如读取/保存选图规则、模组设置） | 纯 JSON 对象入参 + JSON 对象返回 | Quirrel 调用 `matchingApiFunc("wto_mod.<方法名>", callback, params)` |
| **`ctx.routes.http`** | 用 HTML/CSS/JS 做复杂可视化面板、外部浏览器管理页或 REST 接口（自动隔离在 `/mods/<modId>/...`） | 标准 HTTP 请求/响应 | 系统浏览器或游戏内置浏览器打开 `http://{{LOCAL_ENDPOINT}}/mods/<modId>/...` |
| **`ctx.routes.char`** | 拦截包装原版 `cln_*` 档案动作，或注册底层二进制 BLK 动作 | 二进制/文本请求体（`Buffer`） | 客户端底层 `char` 客户端动作请求 |

### 5.2 匹配服 JSON RPC（`ctx.routes.matching`）—— 注意客户端参数顺序！

服务端注册自定义匹配方法非常直观（`req` 含 `{ method, params, userId }`，同步返回任意 JSON 对象即可；也可用 `wrap(method, (req, next) => ...)` 包装原版匹配方法）：

```ts
ctx.routes.matching.register('wto_mod.my_mod.ping', ({ userId, params }) => ({
  ok: true,
  userId,
  echo: params,
}));
```

> **P0 必看：Quirrel 端 `matchingApiFunc` 的第 2 个参数是 `callback`，第 3 个参数才是 `params`！**
> 在原版 `gui.vromfs.bin` 的 `%scripts/matching/api.nut` 中，函数定义为 `function matchingApiFunc(name, cb, params = null)`。如果把 `params` 和 `callback` 写反，请求参数会变成空且回调永远不会触发！

客户端 `.nut` 正确调用写法：

```squirrel
from "%scripts/matching/api.nut" import matchingApiFunc

// ✅ 第 1 参数：方法名 | 第 2 参数：Callback 回调 | 第 3 参数：请求参数表 params
matchingApiFunc("wto_mod.my_mod.ping",
  Callback(@(resp) this.onPingResponse(resp), this),
  {
    hello = "world"
  })
```

### 5.3 本地 HTTP 与内置浏览器网页路由（`ctx.routes.http`）

注册的子路径会自动挂载到 **`/mods/<你的modId>/...`** 命名空间下（支持精确路径与 `/*` 通配后缀）：

```ts
ctx.routes.http.register('/panel', () => ({
  status: 200,
  contentType: 'text/html; charset=utf-8',
  body: '<!doctype html><meta charset="utf-8"><h1>My Mod Control Panel</h1>',
}));

ctx.routes.http.register('/api/*', (req) => ({
  status: 200,
  contentType: 'application/json; charset=utf-8',
  body: JSON.stringify({ method: req.method, path: req.path, query: req.query }),
}));
```

如果你想在游戏机库里点一个按钮直接用战雷内置浏览器打开这个网页，只需在 `client/gui-patches/` 的替换脚本中引用 `{{LOCAL_ENDPOINT}}` 占位符即可：

```squirrel
from "%scripts/onlineShop/url.nut" import openUrl

openUrl("http://{{LOCAL_ENDPOINT}}/mods/demo.my-mod/panel", false, false)
```

### 5.4 Char 动作拦截与扩展（`ctx.routes.char`）

- `ctx.routes.char.register(action, handler)`：注册全新的自定义 `cln_*` 动作；
- `ctx.routes.char.wrap(action, async (req, next) => { ... })`：按洋葱模型拦截现有 `cln_*` 动作（可在调用 `await next(req)` 前检查请求或在其后观测响应）。

---

## 6. 全栈模组实战拆解：官方选图器（`official-map-selector`）是如何串起来的？

打开 `mods/official-map-selector/`（仓库源码位于 `mod-dev-docs/templates/official-map-selector/`），它是学习「客户端原生 UI + 本地服务器 RPC + 独立存档 + 匹配钩子」完整闭环的最佳蓝本。整个模组仅由 **5 个环节**串联而成：

```text
[1. 入口挂载补丁 client/gui-patches/]
   ├─ gui/gamemodeselect/gamemodeselect.tpl  → 在模式选择底栏右侧插入「自定义地图池」按钮节点
   ├─ scripts/gamemodes/gamemodeselect.nut   → 点击按钮调用 WtoMapSelectorModal.open({ gameMode })
   └─ gui/css.css                            → 追加 @import "missions\wtomapselector.css"
          │
          ▼
[2. 独立原生弹窗 client/packs/gui.vromfs.bin/ + lang.vromfs.bin/]
   ├─ scripts/missions/wtomapselectormodal.nut  → 继承 BaseGuiHandlerWT，展示搜索框、黑白名单标签与战术小地图预览
   ├─ gui/missions/wtomapselectormodal.tpl      → 弹窗骨架与卡片网格模板（wtomapselectorcards.tpl）
   ├─ gui/missions/wtomapselector.css           → 卡片选中高亮样式
   └─ lang/menu.csv.patch.csv                   → 注册 wto/mapSelector/* 中英文界面词条
          │
          ▼  matchingApiFunc("wto_mod.map_selector.get" / ".set", Callback(...), { modeName, ... })
[3. 服务端匹配 RPC server/index.ts -> ctx.routes.matching.register]
   ├─ onCataloguesReady 时扫描 catalogues.gameModes 建立各 PvP 模式可用双边地图池索引
   ├─ wto_mod.map_selector.get → 返回该模式地图列表 + 当前玩家已保存的筛选规则
   └─ wto_mod.map_selector.set → 校验参数并保存玩家的 all / include / exclude 选图列表
          │
          ▼
[4. 玩家独立存档 ctx.storage.forPlayer(userId)]
   └─ 原子写入 <dataFolder>/saves/<userId>/mods/official.map-selector.json（不改动 profile.blk）
          │
          ▼
[5. 匹配选图拦截 ctx.hooks.battle.onFilterMissions]
   └─ 玩家点「加入战斗」时按白名单/黑名单过滤候选 missions；若当前权重段过滤后为 0 张图则安全回退全池并记日志
```

建议把 `templates/official-map-selector` 从头到尾对照本图通读一遍——你需要的几乎所有全栈模组技巧都在里面有可直接复用的生产级示范代码！
