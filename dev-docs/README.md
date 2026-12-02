# Dev Docs

<a id="zh-cn"></a>

简体中文 · [English](#english)

这是 WTOffline 的开发与贡献入口。请先准备一份自己持有的原版客户端，只读使用，并从 [主 README 的开发章节](../README.md#开发)安装工具和依赖。要启动游戏验证时，另备一份 Steam 游戏库之外的离线副本和独立的数据目录，先按[开发规范](development-rules.md#zh-cn)核实隔离。

| 要做的事 | 从这里开始 |
| --- | --- |
| 改启动器或安装流程 | [apps/launcher](../apps/launcher) |
| 改游戏规则、档案或本地服务 | [apps/server](../apps/server) |
| 改游戏副本的构建或补丁检查 | [packages/patcher](../packages/patcher)、[scripts](../scripts)、[tools](../tools) |
| 写客户端补丁或适配新的游戏版本 | [补丁指南](patches.md#zh-cn)和[补丁集](../patches) |
| 制作添加式模组（实验期） | [模组开发文档（mod-dev-docs）](../mod-dev-docs/README.md) |

提交前按[自查清单](contributing.md#zh-cn)整理依据、运行适用的[检查命令](contributing.md#checks)，并把检查结果和实机步骤写进 [PR 模板](templates/pull-request.md)。

<a id="english"></a>

[简体中文](#zh-cn) · English

Start with a stock client you own and use it as a read-only source. Install the tools and dependencies listed in the [main README](../README.md#development). To launch the game for verification, prepare an offline copy outside the Steam library and a separate data directory, then verify isolation using the [development rules](development-rules.md#english).

| Task | Start here |
| --- | --- |
| Change the launcher or installer | [apps/launcher](../apps/launcher) |
| Change game rules, saves, or local services | [apps/server](../apps/server) |
| Change the game copy build or patch checks | [packages/patcher](../packages/patcher), [scripts](../scripts), [tools](../tools) |
| Write a client patch or adapt a new game build | [Patch guide](patches.md#english) and the [patch set](../patches) |
| Author additive mods (experimental) | [Mod development docs (mod-dev-docs)](../mod-dev-docs/README.md#english) |

Before submitting, follow the [review checklist](contributing.md#english), run the applicable [checks](contributing.md#checks), and record the results and in-game steps in the [PR template](templates/pull-request.md).
