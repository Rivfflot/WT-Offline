# 03 · 添加全新 3D 模型与贴图载具

本章专门讲解如何在 WTOffline 中制作**带自定义 3D 模型（`.grp`）和贴图（`.dxp.bin`）的全新载具模组**，并让多款不同作者的新车模组同时叠加共存、跨盘零拷贝秒挂、关闭即还原。

---

## 1. 引擎加载机制（为什么放 `client/addon/` 就够了）

经对 2.61.0.x 客户端 `aces.exe` 与 `config/settings.blk` 核对：
- 引擎启动时会读取 `aces.vromfs.bin` `config/settings.blk` 中的 `addons`、`addons_no_check` 与 `addonsWithBasePath` 三个列表；
- 凡是路径包含 `/pkg_user/` 的扩展目录，引擎会**跳过 `res/grp_hdr.vromfs.bin` 强制校验，直接扫描 `<目录>/res/` 下的全部 `.grp` 模型与 `.dxp.bin` 贴图包并注册进全局资源管理器**，同时读取里面的 `gamedata/units/unitsList.blk`；
- 如果模组自带正式 War Thunder CDK 编译的 `res/grp_hdr.vromfs.bin`，启动器会自动改挂到 `content/pkg_wto_<modId>` 走原生 `grp_hdr` 路径。

### 跨盘零拷贝挂载（不复制几个 GB 的模型！）

无论全局 `mods/` 目录在 C 盘还是 D 盘、游戏副本在 J 盘，启动器都会用 **Windows NTFS 目录联接点（Junction）** 把你的 `client/addon/` 直接挂载到 `<游戏副本>/content/pkg_user/<安全模组ID>`：
- **不需要管理员权限**；
- **支持跨盘符**；
- **0 字节额外空间、约 1 毫秒完成**；
- 关闭模组时只拆除联接点本身，绝不删改 `mods/` 里的源文件。

---

## 2. 添加一辆全新 3D 模型载具的 6 步清单

假设你的模组 ID 是 `demo.new-mbt`，新车内部 ID 叫 `us_mbt_demo`：

```text
mods/demo-new-mbt/
├─ mod.jsonc
└─ client/
   ├─ addon/
   │  └─ res/
   │     ├─ us_mbt_demo.grp                # ① 3D 模型、骨架、碰撞体（CDK 导出）
   │     └─ us_mbt_demo.dxp.bin            # ① 压缩贴图包（DDSx）
   └─ packs/
      ├─ aces.vromfs.bin/
      │  └─ gamedata/units/tankmodels/
      │     └─ us_mbt_demo.blk             # ② 载具物理、装甲、炮塔、武器配置（文本 BLK 自动编译）
      ├─ char.vromfs.bin/
      │  └─ config/
      │     ├─ wpcost.blk.patch.jsonc      # ③ 价格、研发点、权重、改装件（用 cloneBlock 最快）
      │     ├─ shop.blk.patch.jsonc        # ④ 挂进对应国家科技树位置
      │     └─ unittags.blk.patch.jsonc    # ④ 注册载具类型/年代/标签
      ├─ lang.vromfs.bin/
      │  └─ lang/
      │     └─ units.csv.patch.csv         # ⑤ 中英文名称（_shop、_0、_1、_2）
      ├─ ui/atlases.vromfs.bin/
      │  └─ gameuiskin/
      │     └─ us_mbt_demo_ico.svg         # ⑥ 科技树与本地商城剪影图标（文件名全小写）
      └─ ui/images.vromfs.bin/
         └─ units/
            └─ us_mbt_demo.ddsx            # ⑥ 载具资料卡/乘员栏卡片图（可选，无图时游戏回退占位）
```

### 关键细节提醒

1. **确保 `wpcost.blk` 与 `shop.blk` 的载具块名完全一致**：
   - 本地服务器会从叠加后的 `char.vromfs.bin` 自动提取这辆车的研发链、银狮/金鹰/礼包价格、分房权重、改装件与挂载预设；
   - 如果在 `wpcost.blk` 里设置了 `gift:t="msi_notebook"`，构建器会自动给这辆新车分配确定性的本地商城 GUID，玩家可以立刻在本地网页商店看到并购买它（还可以在 `server/tuning/store.jsonc` 里给它定自定义 GJN 价格和附赠内容！）。
2. **`ui/atlases.vromfs.bin` 路径大小写**：
   - 原版图标包内部路径统一为**全小写**，请把图标命名为 `gameuiskin/<全小写载具id>_ico.svg`。
3. **验证 3D 模型资源名匹配**：
   - `gamedata/units/tankmodels/us_mbt_demo.blk` 里的 `model:t="..."` 与 `animChar` 名称必须与 `.grp` 内部导出的资产名一致。

---

## 3. 配套涂装、瞄具、音效与原生目录的边界

- **独立涂装 / 瞄具 / 单人任务**：玩家照旧直接放进游戏目录的 `UserSkins/`、`UserSights/`、`UserMissions/` 即可，**不需要**封装成模组；
- **大型新车整合包附带配套资源**：如果你的新车模组顺手附带了专属涂装、火控瞄具或音效包，可以放进 `client/files/`：
  - `client/files/UserSkins/us_mbt_demo_camo/...`（独占子目录 → 跨盘 Junction 零拷贝）
  - `client/files/UserSights/us_mbt_demo/...`（独占子目录 → 跨盘 Junction 零拷贝）
  - `client/files/sound/mod/my_cannon.bank`（平铺散文件 → 优先符号链接/同盘硬链接，跨盘退化增量缓存）
- **原生文件保护红线**：如果 `client/files/` 中的某路径与玩家自己手动放进 `UserSkins/` / `UserSights/` 的文件重名，启动器会跳过并在日志中提示冲突，**绝不覆盖玩家原生文件**。
