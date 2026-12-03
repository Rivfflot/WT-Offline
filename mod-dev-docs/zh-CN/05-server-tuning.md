# 05 · 服务端零代码数值叠加（Tuning）

本地服务器把离线版自定的对局倍率、房间与 AI 数量、商城礼包、市场物价、战利品箱、兑换码、初始存档货币、联队等规则统一收纳在 **12 份 `.jsonc` 配置文件**中。模组作者一行代码都不用写，只需在 `server/tuning/` 下放置同名 `.jsonc` 文件即可按字段精准叠加覆盖。

> 在线浏览全部 12 份内置默认配置文件全文与注释：
> **[WT-Offline `apps/server/tuning/` 源码目录](https://git.wto-project.net/Sh3ll_in_Sh3ll/WT-Offline/src/branch/main/apps/server/tuning)**

---

## 1. 多层合并优先级（注意启动器玩家覆盖！）

每次启动本地服务器时，同名的 `tuning/<名称>.jsonc` 按以下顺序从低到高逐层合并（后一层覆盖前一层）：

```text
1. 离线版内置默认配置（apps/server/tuning/<名称>.jsonc）
2. 已启用模组 1 的 server/tuning/<名称>.jsonc
3. 已启用模组 2 的 server/tuning/<名称>.jsonc
   ...（按启动器「模组」页从上到下顺序依次叠加）
N. 玩家在启动器「数值」页保存的个人覆盖（<客户端数据目录>/tuning/<名称>.jsonc，优先级最高）
```

- **排查提示**：由于**玩家在启动器「数值（Tuning）」页手动改过的项优先级高于模组**，如果测试模组时发现某个 `battle.jsonc` 或 `new-profile.jsonc` 字段修改没有生效，可以先检查该客户端的启动器「数值」页是否之前手动改过同一项（恢复默认或查看 `<数据目录>/tuning/*.jsonc` 即可）。
- 所有合并后的最终结果在服务器启动时都会经过严格类型与数值范围校验；字段名写错或数值越界时会直接报出文件名、字段名与期望范围。

---

## 2. 全部 12 份可叠加配置文件一览

| 文件名 | 管辖内容 | 常用结构类型 | 典型模组用途 |
| --- | --- | --- | --- |
| `battle.jsonc` | 银狮/研发倍率、房间人数、AI 数量与重生次数、分房跨度 `brSpreadMrank`、子模式概率、攻击无人机出生分 | 平面键值对象 | 自定义收益倍率、调整 16v16 人数、放宽/收紧分房跨度、改 AI 重生次数 |
| `battle-economy.jsonc` | 各类战斗行为基价与对局结算经济公式参数 | 嵌套键值对象 | 精细调整击杀、助攻、占点收益占比 |
| `store.jsonc` | 金鹰包、银狮包、高账档位、以及 `vehiclePacks`（含 `multiVehiclePacks` 列表、`byRank` 列表、`byVehicle` 字典） | 列表（`$listOps`）+ 字典合并 | 为新增 `gift` 载具定礼包价、打包自定义多车组合包 |
| `marketplace.jsonc` | 交易所载具券与涂装券参考价、稀有度与手续费 | 嵌套对象 + 字典合并 | 调整交易所物价、给新增市场载具券定价 |
| `trophies.jsonc` | 经典战利品箱 `supplyTrophies`（银狮箱、老兵箱）与活动车金鹰直购价 `directVehicles` | 列表（`$listOps`）+ 对象 | 新增自定义银狮/金鹰抽卡箱、调整稀有车掉率权重 |
| `supply-chests.jsonc` | 新版外部库存补给箱与奖池配置 | 列表（`$listOps`）+ 对象 | 新增自制外部库存补给箱 |
| `recycling.jsonc` | 道具回收与零件再合成配方 | 嵌套键值对象 | 修改道具回收比例与产出权重 |
| `redeem-codes.jsonc` | 高账/GJN 前缀码规则与一次性固定兑换码 `fixedCodes` | 对象 + 字典合并 | 为你的整合包添加专属福利兑换码 |
| `new-profile.jsonc` | 新建存档初始银狮、金鹰与 GJN 余额 | 平面键值对象 | 制作高起点爽玩预设或硬核白手起家预设 |
| `research.jsonc` | 自动挑选默认下一研发目标策略 | 平面键值对象 | 调整自动研发接续行为 |
| `clans.jsonc` | 联队人数上限、活跃度与预置离线联队列表 | 对象 + 列表（`$listOps`） | 添加模组专属预置联队 |
| `limits.jsonc` | 单次购买道具数量上限、战报/日志保留上限 | 平面键值对象 | 提高批量开箱/购买上限或历史战报条数 |

---

## 3. 对象字典合并 vs 列表增量语法（`$listOps`）

理解合并器的两条规则，就能避免多模组互相覆盖：

1. **普通对象 / 键值字典（如 `vehiclePacks.byVehicle`、`redeem-codes.jsonc` 的 `fixedCodes`）→ 自动按字段名递归合并**：
   你只需要写出新增或要改的那几个键（例如只写 `"my_new_tank": { ... }`），其他原有的几百个键会自动保留，**不需要也不能**套 `$listOps`！
2. **JSON 数组字段（如 `vehiclePacks.multiVehiclePacks`、`goldenEaglePacks`、`supplyTrophies`）→ 默认整数组替换，叠加请用 `{ "$listOps": [...] }`**：
   如果你直接写 `"multiVehiclePacks": [ ... ]`，它会把原版和前序模组的多车礼包清空替换掉！为了让多个模组安全共存，请把该数组属性写成**仅包含唯一键 `"$listOps"` 的包装对象**（注意：该对象内**不能有除 `"$listOps"` 以外的任何其他平级字段**，否则不会被识别为列表增量指令！）：

```jsonc
// 正确示例：server/tuning/store.jsonc
// 注意：multiVehiclePacks、byRank、byVehicle 均嵌套在顶层 "vehiclePacks" 对象内部，且价格字段名为 "gjn"！
{
  "vehiclePacks": {
    // ① multiVehiclePacks 是数组 → 用 { "$listOps": [...] } 无损追加/修改/删除
    "multiVehiclePacks": {
      "$listOps": [
        {
          "op": "append",
          "items": [
            {
              "id": "mod_modern_duo_pack",
              "title": { "en": "Modern Duo Pack", "zh": "现代双车组合包" },
              "gjn": 49.99,
              "goldenEagles": 2000,
              "premiumDays": 15,
              "vehicles": ["us_m1a2_sep2_abrams", "germ_leopard_2a7v"]
            }
          ]
        },
        {
          "op": "upsertBy",
          "key": "id",
          "item": {
            "id": "wto_pack_two_fronts",
            "gjn": 19.99
          }
        },
        {
          "op": "removeBy",
          "key": "id",
          "value": "some_unwanted_pack_id"
        }
      ]
    },

    // ② byVehicle 是键值字典（非数组）→ 直接写载具 ID 即可递归合并，不要写 $listOps！
    "byVehicle": {
      "us_mbt_demo": {
        "gjn": 59.99,
        "goldenEagles": 2000,
        "premiumDays": 15
      }
    }
  }
}
```

### 支持的全部 4 种 `$listOps` 操作

- `append`：`{ "op": "append", "items": [ ... ] }` — 将 `items` 依次追加到当前数组末尾；
- `prepend`：`{ "op": "prepend", "items": [ ... ] }` — 将 `items` 插入到当前数组开头；
- `upsertBy`：`{ "op": "upsertBy", "key": "<唯一键名>", "item": { ... } }` — 在数组中查找 `[key] === item[key]` 的首项，找到则按对象递归合并局部字段，找不到则追加到末尾；
- `removeBy`：`{ "op": "removeBy", "key": "<键名>", "value": <匹配值> }` — 删除数组中全部 `[key] === value` 的条目。

---

## 4. 高频配置文件真实字段速查与即用范例

以下字段名均已对照 `apps/server/tuning/*.jsonc` 与服务端校验器逐一核实，可直接复制进你的 `server/tuning/`：

### 4.1 `battle.jsonc`（对局收益、人数、分房跨度与 AI 重生）

```jsonc
{
  "rewardMultiplierSilverLions": 2.0,       // 银狮结算总倍率（默认 1.0）
  "rewardMultiplierResearchPoints": 2.0,    // 研发点结算总倍率（默认 1.0）
  "maxPlayers": 32,                         // 房间总席位（16v16 = 32：1 名本地玩家 + 最多 31 名 AI）
  "maxBots": 31,                            // AI 机器人上限（默认 31）
  "smallTeamsMaxPlayers": 16,               // 战术天空（small_teams_）小队空战总人数（默认 16 = 8v8）
  "subModeChance": 0.5,                     // 同时勾选子模式与常规模式时抽中子模式的概率（0..1）
  "brSpreadMrank": 3,                       // 分房权重浮动跨度（每 3 级 mrank = ±1.0 BR；设为 0 即严格同权重分房）
  "botPoolLimitPerType": 80,                // 单兵种写入 customBots 的候选载具上限
  "tankBotRespawns": 3,                     // 陆战多槽位对局每个 AI 的最大重生次数
  "airBotRespawns": 2,                      // 空战多槽位对局每个 AI 的最大重生次数
  "strikeUcavSpawnScore": 750,              // 陆战历史攻击无人机出生所需分数（默认 750）
  "nuclearEscalationStrategicBombers": true // 空战核升级子模式是否启用战略核轰炸机（B-52H / Tu-95M）
}
```

### 4.2 `store.jsonc`（本地网页商店与游戏内金鹰/银狮/礼包定价）

- 顶层共 5 个字段：`goldenEaglePacks`（数组）、`silverLionPacks`（数组）、`premiumForGoldenEagles`（数组）、`premiumForGjn`（数组）、以及 **`vehiclePacks`（对象）**；
- `vehiclePacks` 下含 3 个子字段：
  - `multiVehiclePacks`（数组，用 `$listOps`）：每项必填 `id`、`vehicles`（非空不重复载具 ID 数组）、`gjn`（最低 `0.01`）、`goldenEagles`（整数 `≥0`）、`premiumDays`（整数 `≥0`），可选 `silverLions`（整数 `≥0`），且**命名方式必须三选一**——自定义双语标题 `"title": { "en": "...", "zh": "..." }`、复用科技树折叠组名 `"groupKey": "shop/group/..."`、或国家新手包 `"starter": true`；
  - `byRank`（数组，按 `upToRank` 升序兜底单车礼包价）：每项含 `upToRank`、`gjn`、`goldenEagles`、`premiumDays`（可选 `silverLions`）；
  - `byVehicle`（键值字典）：键为 `wpcost.blk` 中带 `gift` 的载具 ID，值为 `{ "gjn"?, "goldenEagles"?, "premiumDays"?, "silverLions"? }`（未填字段自动回退该车 `rank` 对应的 `byRank` 档位）。

### 4.3 `new-profile.jsonc`（新建存档开局货币）

```jsonc
{
  "silverLions": 1000000, // 初始银狮（默认 150000）
  "goldenEagles": 5000,   // 初始金鹰（默认 500）
  "gjn": 50               // 初始 GJN 余额，支持最多两位小数（默认 0）
}
```

### 4.4 `redeem-codes.jsonc`（添加模组专属一次性兑换码）

`fixedCodes` 是键值字典（每个存档每个兑换码限领一次，不区分大小写，未填奖励项默认为 `0`），直接按兑换码名合并即可：

```jsonc
{
  "fixedCodes": {
    "MYMOD-GIFT-2026": {
      "silverLions": 500000,
      "goldenEagles": 1000,
      "premiumDays": 7,
      "gjn": 25
    }
  }
}
```

### 4.5 `trophies.jsonc`（新增自定义银狮/金鹰战利品抽卡箱）

`supplyTrophies` 是数组，用 `$listOps` 追加新箱子，游戏客户端会自动按各奖品的 `weight` / `weightTotal` / `weightEach` 计算并展示公示掉率：

```jsonc
{
  "supplyTrophies": {
    "$listOps": [
      {
        "op": "append",
        "items": [
          {
            "id": "mod_lucky_trophy",
            "iconStyle": "big_chest",
            "silverLions": 100000,
            "goldenEagles": 0,
            "prizes": [
              { "silverLions": 50000, "weight": 50 },
              { "silverLions": 250000, "weight": 20 },
              { "goldenEagles": 200, "weight": 10 },
              { "item": "item_universal_spare", "count": 3, "weight": 15 },
              { "eventVehicles": { "minRank": 3, "maxRank": 7, "pick": 6 }, "weightTotal": 5 }
            ]
          }
        ]
      }
    ]
  }
}
```
