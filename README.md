# WTOfflineProject

《战争雷霆》离线版。目标客户端版本：Steam 2.61.0.37。

做法和 SPT 一样：客户端的所有联网请求改到本机，由本地服务模拟 Gaijin 的服务器。

本仓库不包含任何游戏文件。构建时从一个游戏文件夹读取原版文件。

| 目录 | 内容 |
|---|---|
| `backend/` | 本地服务（TypeScript） |
| `client/` | 对原版文件的改动记录 |
| `exe-patches/` | exe 补丁定义 |
| `tools/` | Python 工具：数据包读写、构建、exe 补丁引擎、脚本检查、静态分析 |
