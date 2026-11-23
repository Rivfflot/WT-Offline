# WTOfflineProject

《战争雷霆》离线版。目标客户端版本：Steam 2.61.0.37。

做法和 SPT 一样：客户端的所有联网请求改到本机，由本地服务模拟 Gaijin 的服务器。

本仓库不包含任何游戏文件。构建时从一个游戏文件夹读取原版文件。

| 目录 | 内容 |
|---|---|
| `packages/` | TypeScript（npm workspace）：BLK 编解码、数据包读写、exe 补丁应用、构建流程、本地服务，以后还有启动器 |
| `tools/` | Python 开发端工具：数据包读写、exe 补丁引擎（特征码生成、汇编核对） |
| `exe-patches/` | exe 补丁定义 |
