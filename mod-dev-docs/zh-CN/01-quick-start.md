# 01 · 快速入门与清单规范

> **适用版本**：`format: 1` · `api_version: "0.1-experimental"`（实验期接口，随本体开发可能调整）

## 1. 核心思路：为什么是「添加式」模组？

WTOffline **不接受**整包覆盖原版 `char.vromfs.bin` / `aces.vromfs.bin` 的旧做法，而是采用**按加载顺序逐层叠加**的架构：

1. 启动游戏前，启动器从纯净原版备份（`wtoffline/stock/`）出发，先应用离线版核心补丁，再按玩家在「模组」页排好的顺序，依次叠加所有启用模组的客户端补丁与新增文件；
2. 大体积 3D 模型和贴图包通过 **Windows NTFS 目录联接点（Junction）** 跨盘零拷贝挂载；
3. 本地服务器启动时自动读取叠加后的客户端数据包，再按同一顺序合并各模组的 `server/tuning/*.jsonc` 与加载 `server/index.ts` 脚本；
4. 关掉模组或切换预设，启动器自动拆除联接点并还原原版文件，不破坏客户端本体。

- **全局模组仓库**：默认位于 `%APPDATA%\WTOffline Launcher\mods`（可在启动器「模组 › 预设与仓库」修改到任意硬盘）。
- **每客户端独立配置**：开关、加载顺序和命名预设分别保存在各自客户端的数据目录 `mods-config.json` 里。

---

## 2. 5 分钟做出你的第一个模组

1. 在启动器里打开 **「模组 › 打开模组目录」**；
2. 在里面新建文件夹 `my-first-mod`；
3. 创建清单文件 `my-first-mod/mod.jsonc`：

```jsonc
{
  "format": 1,
  "id": "demo.my-first-mod",
  "name": {
    "zh-CN": "我的第一个模组",
    "en": "My First Mod"
  },
  "version": "0.1.0",
  "author": "YourName",
  "description": {
    "zh-CN": "把对局银狮和研发点倍率调整为 2 倍。",
    "en": "Doubles Silver Lions and Research Points battle rewards."
  },
  "api_version": "0.1-experimental",
  "game_versions": ["2.61.0.*"]
}
```

4. 创建 `my-first-mod/server/tuning/battle.jsonc`：

```jsonc
{
  "rewardMultiplierSilverLions": 2.0,
  "rewardMultiplierResearchPoints": 2.0
}
```

5. 切回启动器窗口（页面会自动刷新，或点击「刷新」），勾选启用并启动游戏即可生效。

---

## 3. 完整标准目录结构

只创建你用到的目录，未用到的部分完全不必建立：

```text
<mod-folder>/
├─ mod.jsonc                          # 必需：模组清单
├─ server/                            # 可选：服务端部分
│  ├─ tuning/                         #   可调数值增量覆盖（*.jsonc）
│  └─ index.ts (或 index.mjs / .js)   #   服务端脚本入口（默认自动探测）
└─ client/                            # 可选：客户端部分
   ├─ packs/                          #   .vromfs.bin 数据包增量叠加
   │  ├─ char.vromfs.bin/
   │  ├─ aces.vromfs.bin/
   │  ├─ gui.vromfs.bin/
   │  ├─ lang.vromfs.bin/
   │  ├─ mis.vromfs.bin/
   │  ├─ game.vromfs.bin/
   │  ├─ ui/atlases.vromfs.bin/
   │  └─ ui/images.vromfs.bin/
   ├─ addon/                          #   3D 模型与贴图扩展包（res/*.grp, res/*.dxp.bin）
   ├─ gui-patches/                    #   GUI 脚本增量补丁（与本体 patches/gui 同格式）
   ├─ exe-patches/                    #   声明式 exe 补丁（与本体 patches/exe 同格式）
   ├─ files/                          #   可选：大型整合包附带的配套涂装/瞄具/音效/任务
   └─ config-blk.patch.jsonc          #   可选：游戏根目录 config.blk 的增量补丁
```

---

## 4. `mod.jsonc` 全字段参考

清单元数据解析采用**严格白名单校验**，写错字段名或出现未定义字段会被拒绝并在启动器报错区显示具体原因。

| 字段 | 必填 | 类型 | 说明 |
| --- | --- | --- | --- |
| `format` | 是 | `1` | 清单格式版本号，目前固定为整数 `1` |
| `id` | 是 | `string` | 全局唯一模组 ID，仅允许小写字母、数字、`.`、`_`、`-`，首字符须为字母或数字，最长 64 位（推荐 `<作者>.<模组名>`） |
| `name` | 是 | `string \| { [lang]: string }` | 展示名称，支持字符串或按语言代码映射（如 `zh-CN`、`en`） |
| `version` | 是 | `string` | 模组版本号（推荐语义化版本，如 `0.1.0`） |
| `author` | 是 | `string` | 作者或制作组名称 |
| `description` | 否 | `string \| { [lang]: string }` | 模组简介，支持多语言对象 |
| `api_version` | 是 | `string` | 目标接口标识，当前固定填 `"0.1-experimental"` |
| `game_versions` | 否 | `string[]` | 声明适配的游戏版本通配符列表（如 `["2.61.0.*"]`）；与客户端版本不符时仅警告，不强行阻断 |
| `requires` | 否 | `string[]` | 前置依赖模组 ID 列表；缺失或未启用时作为**阻塞错误**阻止启动 |
| `conflicts` | 否 | `string[]` | 已知互斥模组 ID 列表；同时启用时作为**阻塞错误**阻止启动 |
| `load_after` | 否 | `string[]` | 建议排在这些模组 ID 之后（越靠后优先级越高）；供启动器「按依赖自动排序」使用 |
| `load_before` | 否 | `string[]` | 建议排在这些模组 ID 之前 |
| `server` | 否 | `{ entry?: string, tuning?: string }` | 显式覆盖服务端入口文件（相对路径，不得含 `..`）和 `tuning` 目录路径（默认自动探测 `server/index.{ts,mjs,js}` 与 `server/tuning`） |

---

## 5. 启动器自动计算的能力与风险徽标

启动器扫描模组目录后会自动标注以下徽标，帮助玩家判断安全性：

- **数据/资源（`data`）**：仅包含 `server/tuning`、`client/packs`、`client/addon`、`client/files`、`config-blk.patch.jsonc`；
- **界面补丁（`gui`）**：包含 `client/gui-patches/`；
- **服务端脚本（`script`）**：包含可执行服务端 JS/TS 脚本；
- **二进制补丁（`exe`）**：包含 `client/exe-patches/`（高风险，且受核心隔离补丁锁保护）。

---

## 6. 排序规则与冲突检测

- **优先级**：列表中**越靠下（序号越大）越晚加载、优先级越高**；
- **叠加合并**（提示 `info`）：两个模组对同一个 BLK / CSV / `tuning` 文件做增量补丁时，按顺序先后叠加；
- **文件覆写**（警告 `warning`）：后序模组用整文件替换了前序模组改过的数据包文件或外置文件；
- **阻塞错误**（错误 `error`）：缺少 `requires` 前置、前置未启用、或触发 `conflicts` 互斥时，启动器禁止启动并高亮提示处理。
