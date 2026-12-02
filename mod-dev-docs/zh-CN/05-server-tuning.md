# 05 · 服务端零代码数值叠加（Tuning）

本地服务器把离线版自定的经济、对局、商城、补给箱、兑换码、联队、研发策略等数值统一放进了 **12 份 `.jsonc` 配置文件**。模组作者一行代码都不用写，只需在 `server/tuning/` 下放同名 `.jsonc` 文件即可按字段叠加修改。

---

## 1. 多层合并优先级

从低到高依次合并（后者覆盖前者）：

```text
1. 离线版内置默认配置（apps/server/tuning/<名称>.jsonc）
2. 已启用模组 1 的 server/tuning/<名称>.jsonc
3. 已启用模组 2 的 server/tuning/<名称>.jsonc
   ...（按启动器「模组」页从上到下顺序）
N. 玩家在启动器「数值」页的手动设置（<客户端数据目录>/tuning/<名称>.jsonc，最高优先级）
```

> 所有合并结果在服务器启动时都会经过严格类型和范围校验；字段类型或范围不合法时会直接报出模组 ID、文件名与期望值。

---

## 2. 全部 12 份可叠加配置文件一览

| 文件名 | 管辖内容 | 典型模组用途 |
| --- | --- | --- |
| `battle.jsonc` | 银狮/研发倍率、房间人数、AI 数量与重生次数、分房权重跨度（`brSpreadMrank`）、子模式概率、攻击无人机出生分 | 自定义收益倍率、调整对局人数、放宽分房跨度、调整 AI 重生次数 |
| `battle-economy.jsonc` | 各类战斗行为基价与对局结算经济参数 | 精细调整击杀/占点/助攻收益占比 |
| `store.jsonc` | 金鹰包、银狮包、高账价格、单车礼包价（`byVehicle`/`byRank`）、多车礼包（`multiVehiclePacks`） | 为新增载具定礼包价、打包自定义多车特惠礼包 |
| `marketplace.jsonc` | 交易所载具券与外观券参考价、品质与手续费 | 调整市场物价、给新增市场车定价 |
| `trophies.jsonc` | 经典战利品箱（银狮箱、老兵箱、奖池直购价）与权重规则 | 新增自定义抽卡箱、调整稀有载具掉率 |
| `supply-chests.jsonc` | 新版外部库存补给箱与掉落池 | 新增自制外部库存箱子 |
| `recycling.jsonc` | 道具回收与零件再合成配方 | 修改合成消耗或产出权重 |
| `redeem-codes.jsonc` | 离线兑换码与作弊码规则 | 添加专属模组礼包兑换码 |
| `new-profile.jsonc` | 新建存档初始银狮、金鹰与 GJN 余额 | 自定义初始货币与开局资源 |
| `research.jsonc` | 自动挑选默认研发目标策略 | 修改研发体验 |
| `clans.jsonc` | 联队活跃度、人数上限、预置联队 | 新增自定义预置联队 |
| `limits.jsonc` | 单次购买道具上限、战报/日志保留条数 | 提高单次购买上限或日志保留量 |

---

## 3. 列表增量合并语法（`$listOps`）

默认情况下，JSON 对象按字段递归合并，普通数组会**整体替换**上一层的数组。
为了避免两个模组同时往多车礼包、兑换码、补给箱列表里加内容时互相顶掉，任何数组字段都支持用 **`{ "$listOps": [...] }`** 做增量操作：

```jsonc
// 示例：server/tuning/store.jsonc
{
  "multiVehiclePacks": {
    "$listOps": [
      // ① 追加新条目到列表末尾
      {
        "op": "append",
        "items": [
          {
            "id": "mod_modern_duo_pack",
            "title": { "en": "Modern Duo Pack", "zh": "现代双车组合包" },
            "priceGjn": 49.99,
            "goldenEagles": 2000,
            "premiumDays": 15,
            "vehicles": ["us_m1a2_sep2_abrams", "germ_leopard_2a7v"]
          }
        ]
      },
      // ② 按指定键（如 id）查找：存在则按对象递归合并修改，不存在则追加
      {
        "op": "upsertBy",
        "key": "id",
        "item": {
          "id": "wto_pack_two_fronts",
          "priceGjn": 19.99
        }
      },
      // ③ 按指定键与值删除某一项
      {
        "op": "removeBy",
        "key": "id",
        "value": "some_unwanted_pack_id"
      }
    ]
  }
}
```

支持的 4 种 `$listOps` 操作：
- `append`：`{ "op": "append", "items": [...] }` — 追加到末尾；
- `prepend`：`{ "op": "prepend", "items": [...] }` — 插入到开头；
- `upsertBy`：`{ "op": "upsertBy", "key": "<字段名>", "item": { ... } }` — 按字段匹配合并，找不到就追加；
- `removeBy`：`{ "op": "removeBy", "key": "<字段名>", "value": <匹配值> }` — 删除全部匹配条目。
