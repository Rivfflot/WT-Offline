# WTOfflineProject

《战争雷霆》离线版。目标客户端版本：Steam 2.61.0.37。

做法和 SPT 一样：客户端的所有联网请求改到本机，由本地服务器模拟 Gaijin 的服务器。

本仓库不包含任何游戏文件。构建时从一个游戏文件夹读取原版文件。

| 目录 | 内容 |
|---|---|
| `apps/server/` | 本地服务器（TypeScript）：模拟 Gaijin 的登录、档案、匹配、商店等服务器 |
| `packages/` | 共用的 TypeScript 库（npm workspace）：BLK 编解码（`blk`）、数据包读写（`vromfs`）、JSONC（`jsonc`）、exe 补丁引擎（`exepatch`）、构建游戏副本（`patcher`） |
| `patches/exe/` | exe 补丁定义 |
| `patches/gui/` | 界面脚本补丁定义 |
| `native/` | 网络钩子与本地对局模块 `wto_ws.dll`（C） |
| `scripts/` | 开发用的 TypeScript 脚本（如 `build-game-copy.ts` 构建游戏副本） |
| `tools/` | Python 开发端工具：数据包读写、exe 补丁核对（特征码生成、汇编核对）、界面补丁编译检查 |
