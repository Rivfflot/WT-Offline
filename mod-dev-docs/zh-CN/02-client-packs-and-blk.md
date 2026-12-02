# 02 · 客户端数据包与 BLK 增量补丁

大多数战雷模组（魔改载具性能、炮弹穿深、导弹机动、科技树排布、价格权重、新任务、新译名、载具图标）都落在游戏的数据包（`.vromfs.bin`）里。本章介绍如何以**完全可叠加、互不顶掉**的方式修改这些数据包。

---

## 1. 支持叠加的 8 个客户端数据包

把文件按目标包名放进 `client/packs/<包路径>/` 下即可：

| 目标目录名 | 常见内容 | 备份方式 |
| --- | --- | --- |
| `client/packs/char.vromfs.bin/` | `config/shop.blk`（科技树）、`config/wpcost.blk`（经济/权重/改装件）、`config/unittags.blk`、`config/items.blk`、`config/modifications.blk` | 常驻备份 |
| `client/packs/aces.vromfs.bin/` | `gamedata/units/.../*.blk`（载具模型/DM/炮塔）、`gamedata/flightmodels/...`（气动）、`gamedata/weapons/...`（武器/炮弹/导弹）、`config/settings.blk` | 常驻备份 |
| `client/packs/gui.vromfs.bin/` | 新增独立 `.nut` 脚本、`.tpl` 模板、`.css` 样式（修改已有脚本请看第 04 章 `gui-patches`） | 常驻备份 |
| `client/packs/lang.vromfs.bin/` | `lang/units.csv`、`lang/menu.csv`、`lang/units_weaponry.csv` 等本地化表 | 按需自动备份，关闭还原 |
| `client/packs/mis.vromfs.bin/` | `gamedata/missions/.../*.blk` 联机/自定义任务 | 按需自动备份，关闭还原 |
| `client/packs/game.vromfs.bin/` | `danetlibs/...`、`game/...` 脚本与配置 | 按需自动备份，关闭还原 |
| `client/packs/ui/atlases.vromfs.bin/` | `gameuiskin/<载具名>_ico.svg`（科技树与本地商城剪影图标） | 按需自动备份，关闭还原 |
| `client/packs/ui/images.vromfs.bin/` | `units/<载具名>.ddsx` 或 `.png`（资料卡/乘员栏载具图） | 按需自动备份，关闭还原 |

> **自动联动服务端**：本地服务器在启动时直接读取叠加后的 `.vromfs.bin`。因此你通过补丁往 `shop.blk` / `wpcost.blk` 新增或修改载具后，服务端会自动识别新车价格、前置科技树、研发点、改装件、权重、AI 池与礼包 GUID，无需手工同步两遍。

---

## 2. 包内文件的 3 种处理模式（按后缀自动识别）

构建器根据你在 `client/packs/<包>/` 下放置的文件名自动决定处理方式：

1. **`<原路径>.patch.jsonc` → BLK 结构化增量补丁**：解析目标 `.blk` 为保留类型的内存树，按 `ops` 逐条修改后重新编码为自包容二进制 BLK 写回；
2. **`<原路径>.patch.csv` → CSV 本地化增量合并**：按第 1 列词条键合并进目标 `.csv`（已有键更新对应语言列，新键追加到表尾）；
3. **其余文件（如 `my_tank.blk`、`my_tank_ico.svg`）→ 新增或替换文件**：
   - 如果路径以 `.blk` 结尾且你的源文件是**可读文本 BLK**（如从 CDK/解包工具改出来的），构建器会自动将其编译为游戏引擎所需的**二进制 BLK** 写进包内；
   - 如果已经是二进制 BLK 或 `.svg` / `.ddsx` / `.nut` / `.tpl`，则原样写入包内。

---

## 3. BLK 增量补丁（`*.blk.patch.jsonc`）完整手册

### 3.1 基本格式与路径寻址

```jsonc
{
  "ops": [
    // 按顺序执行的操作列表
  ]
}
```

- `path` 是从 BLK 根节点出发的子块名数组，例如 `["country_usa", "army", "range[0]"]`；
- 同名子块（如 `shop.blk` 里连续多个 `range` 块）可以用 **`名称[索引]`**（0 起始）精确定位，不写索引默认命中第 0 个；
- `[]` 表示根节点本身。

### 3.2 全部 7 种操作（`op`）

#### ① `setParam`：设置参数（存在则覆盖并去重，不存在则新增）
```jsonc
{
  "op": "setParam",
  "path": ["us_m2a4"],
  "name": "rewardMulHistorical",
  "value": { "type": "real", "value": 1.2 },
  "createBlocks": false // 可选，默认 false；设为 true 时自动补建缺失路径子块
}
```

#### ② `addParam`：追加同名参数（不删除已有同名项，适合 `slaveUnit`、`folder`、`aircraftGift` 等重复键）
```jsonc
{
  "op": "addParam",
  "path": ["country_usa", "army", "range[0]", "us_m2a4"],
  "name": "slaveUnit",
  "value": "my_extra_launcher"
}
```

#### ③ `removeParam`：删除参数（不填 `value` 删除全部同名参数；填 `value` 只删匹配值）
```jsonc
{
  "op": "removeParam",
  "path": ["us_m2a4"],
  "name": "showOnlyWhenBought"
}
```

#### ④ `upsertBlock`：查找或创建子块，并合并传入的 `params` 与 `blocks`
```jsonc
{
  "op": "upsertBlock",
  "path": ["country_usa", "army", "range[0]", "my_custom_tank"],
  "block": {
    "params": [
      { "name": "rank", "value": { "type": "int", "value": 8 } },
      { "name": "reqAir", "value": "us_m1a2_sep2_abrams" }
    ]
  }
}
```

#### ⑤ `addBlock`：在父块下新增一个子块（支持 `before` / `after` 指定插入位置）
```jsonc
{
  "op": "addBlock",
  "path": ["country_usa", "army", "range[0]"],
  "name": "my_custom_tank",
  "after": "us_m1a2_sep2_abrams",
  "block": {
    "params": [
      { "name": "rank", "value": { "type": "int", "value": 8 } }
    ]
  }
}
```

#### ⑥ `removeBlock`：删除指定路径的子块
```jsonc
{
  "op": "removeBlock",
  "path": ["country_usa", "army", "range[0]", "some_vehicle"]
}
```

#### ⑦ `cloneBlock`：复制同文档里的已有块为新名称并嵌套 `ops` 微调（魔改/衍生新车利器！）
```jsonc
{
  "op": "cloneBlock",
  "from": ["us_m1a2_sep2_abrams"],
  "toParent": [],
  "newName": "us_m1a2_mod_example",
  "replaceExisting": true,
  "ops": [
    { "op": "setParam", "path": [], "name": "value", "value": { "type": "int", "value": 10000 } },
    { "op": "setParam", "path": [], "name": "reqExp", "value": { "type": "int", "value": 50000 } },
    { "op": "setParam", "path": [], "name": "economicRankHistorical", "value": { "type": "int", "value": 34 } }
  ]
}
```
> 注意：`cloneBlock` 内部的嵌套 `ops` 是以**克隆出来的新块为根节点**（所以改它自身字段时 `path` 写 `[]`）。

### 3.3 全部 13 种 BLK 数据类型写法

直接写 JS 原始值时，构建器会优先沿用原字段的 BLK 类型（找不到原字段时：字符串→`string`，布尔→`bool`，整数→`int`，小数→`real`）。需要强制指定类型时，写 `{ "type": "<类型>", "value": <值> }`：

| `type` | BLK 文本后缀 | `value` 示例 |
| --- | --- | --- |
| `string` | `:t` | `"us_m2a4"` |
| `int` | `:i` | `120` |
| `real` | `:r` | `1.5`（即使数值为 `2`，也会严格按浮点写入） |
| `bool` | `:b` | `true` / `false` |
| `int64` | `:i64` | `"133700000000000000"` 或整数 |
| `point2` | `:p2` | `[1.0, 2.5]` |
| `point3` | `:p3` | `[0.0, 1.5, -2.0]` |
| `point4` | `:p4` | `[0.0, 1.0, 0.0, 1.0]` |
| `ipoint2` | `:ip2` | `[10, 20]` |
| `ipoint3` | `:ip3` | `[1, 2, 3]` |
| `ipoint4` | `:ip4` | `[0, 1, 2, 3]` |
| `color` | `:c` | `[255, 128, 0, 255]`（`[r, g, b, a]`）或打包整数 `0xAARRGGBB` |
| `matrix` | `:m` | 12 个浮点数的数组（4 行 × 3 列） |

---

## 4. CSV 本地化增量合并（`*.csv.patch.csv`）

在 `client/packs/lang.vromfs.bin/lang/` 下放置与原文件同名加 `.patch.csv` 的文件（如 `units.csv.patch.csv`、`menu.csv.patch.csv`）：

```csv
"<ID|readonly|noverify>";"<English>";"<Chinese>";"<HChinese>"
"my_custom_tank_shop";"M1A2 Mod";"M1A2 魔改型";"M1A2 魔改型"
"my_custom_tank_0";"M1A2 Mod Experimental";"M1A2 实验魔改型";"M1A2 實驗魔改型"
```

- 必须以分号 `;` 分隔并用双引号包裹字段，第一行写表头列名（只需列出你要填的语言列，缺失语言列会自动留空或保留原值）；
- 如果第 1 列 ID 在原表已存在，只更新你提供的非空语言列；不存在则追加到表尾。

---

## 5. 修改游戏根目录 `config.blk`（`client/config-blk.patch.jsonc`）

如果模组需要调整游戏根目录的 `config.blk`（例如开启音效包 `sound{ enable_mod:b=yes }` 或指定自定义机库 `hangarBlk:t="..."`），放一份标准 BLK 补丁到 `client/config-blk.patch.jsonc` 即可：

```jsonc
{
  "ops": [
    {
      "op": "setParam",
      "path": ["sound"],
      "name": "enable_mod",
      "value": { "type": "bool", "value": true },
      "createBlocks": true
    }
  ]
}
```

启动器会自动先备份原版 `config.blk` 到 `wtoffline/stock/config.blk`，关掉模组后自动还原。
