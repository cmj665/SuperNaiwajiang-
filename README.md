# 无敌奶蛙酱

一款灵感参考 4399《无敌流浪汉》横版清关玩法的轻松搞怪动作游戏。操控奶蛙，使用移动、疾跑、跳跃、踢击、冲拳、滑铲和多种技能击败敌人，连续挑战三大关卡与特色首领。

本项目使用 **Phaser 3 + TypeScript + Vite** 开发，支持电脑键盘和手机触控，无需安装游戏客户端。

## 在线试玩

[打开无敌奶蛙酱](https://35tc5q2k7hf7s.ok.kimi.link)

## 游戏特性

- 三个连续关卡：监狱犯人与狱警、牛来、肥嘟嘟。
- 普通攻击、疾跑滑铲、疾跑冲拳和跳跃攻击。
- 范围攻击、金刚推掌、笑到定身等技能，包含能量与冷却机制。
- 敌人近战、防御、远程攻击和 Boss 战。
- 生命、能量、拾取补给和关卡推进系统。
- 电脑键盘、手机摇杆与触控按钮。
- 手机全屏、真实横竖屏切换，以及应用锁竖屏时可用的“页面内横屏”。

## 环境要求

- Node.js：`^20.19.0` 或 `>=22.12.0`，推荐使用 Node.js 22 LTS 或更新版本。
- npm：随 Node.js 一同安装。
- 首次安装依赖时需要联网。

Node.js 下载地址：https://nodejs.org/

## 快速启动

### 方法一：Windows 双击启动

1. 安装 Node.js，并确认安装时勾选加入 `PATH`。
2. 双击项目根目录的 `start.bat`。
3. 首次运行会自动执行 `npm ci` 安装依赖，随后启动开发服务器并打开浏览器。
4. 默认访问地址为 <http://localhost:5173/>。
5. 需要停止服务时，在命令行窗口按 `Ctrl+C`。

`start.bat` 使用项目内的 `.npm-cache` 作为 npm 缓存，避免部分电脑的全局缓存权限问题。该目录已被 Git 忽略。

### 方法二：命令行启动

适用于 Windows、macOS 和 Linux。

```bash
git clone https://github.com/cmj665/SuperNaiwajiang-.git
cd SuperNaiwajiang-

# 按 package-lock.json 安装一致版本的依赖
npm ci

# 启动开发服务器
npm run dev
```

打开终端中显示的地址，通常是 <http://localhost:5173/>。

> 不要直接双击 `index.html`。项目使用 ES Module 和资源打包，需要通过开发服务器或静态网站服务器运行。

如果 npm 全局缓存存在权限问题，可执行：

```bash
npm ci --cache .npm-cache
```

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动开发服务器，支持源码热更新 |
| `npm run build` | 执行 TypeScript 类型检查并生成生产版本 |
| `npm run preview` | 本地预览 `dist/` 中的生产构建 |
| `npm ci` | 按锁文件重新安装依赖，适合克隆项目或 CI |

开发服务器端口被占用时，可以指定其他端口：

```bash
npm run dev -- --port 5174
```

同一局域网内的手机需要访问电脑开发版本时：

```bash
npm run dev -- --host 0.0.0.0
```

然后使用手机访问 `http://电脑的局域网IP:5173/`。请仅在可信网络中使用此方式，并允许系统防火墙通过该端口。

## 操作说明

### 电脑端

| 操作 | 按键 |
| --- | --- |
| 选择关卡 | 鼠标点击或数字键 `1` / `2` / `3` |
| 开始游戏 | 点击“开始游戏”或按 `Enter` |
| 移动 | `WASD` 或方向键 |
| 疾跑 | 按住同一水平方向约 0.22 秒 |
| 踢击 | `J` |
| 拳击 / 冲拳 | `K`；疾跑或跳跃中变为冲拳 |
| 滑铲 | 疾跑或跳跃中按 `J` |
| 范围攻击 | `L`，消耗 35 能量 |
| 金刚推掌 | `U`，消耗 20 能量，冷却 2.5 秒 |
| 笑到定身 | `I`，消耗 30 能量，冷却 6 秒 |
| 跳跃 | `Space` |
| 拾取补给 | 靠近补给后按 `E` |
| 暂停 / 继续 | `Esc` |

攻击敌人可以回复生命和技能能量。疾跑攻击具有更高伤害。

### 手机端

- 左侧摇杆控制移动。
- 将摇杆推满并按住约 0.22 秒进入疾跑；摇杆出现金色高亮，松手停止。
- 右侧按钮分别对应踢、拳、范、掌、笑、跳和拾取。
- 技能按钮会显示能量需求、冷却时间和不可用状态。
- 支持系统全屏和横竖屏自动切换。
- 如果微信、QQ 等应用内浏览器锁定竖屏，请选择“页面内横屏（手机向左转）”，再将手机向左横过来。

## 构建与部署

生成生产版本：

```bash
npm run build
```

构建结果位于 `dist/`。本地检查生产版本：

```bash
npm run preview
```

部署时将 **`dist/` 内的全部文件**上传到静态网站托管服务即可，包括 `index.html` 和 `assets/`。当前资源使用根路径，建议部署在域名根目录；如果要部署到子目录，需要另外配置 Vite 的 `base`。

`dist/` 已被 Git 忽略，应在发布或 CI 流程中重新生成，不需要提交到源码仓库。

### 发布到 Cloudflare Workers

项目根目录的 `wrangler.jsonc` 已将 `dist/` 配置为静态资源目录，Worker 名称为 `supernaiwajiang`，无需编写服务端代码。

推荐通过 GitHub 自动发布：

1. 在 Cloudflare 控制台打开 **Workers & Pages**，选择 **Create application**，再选择 **GitHub**。
2. 授权 Cloudflare 访问 GitHub，并选择 `cmj665/SuperNaiwajiang-` 仓库。
3. 生产分支选择 `main`，构建命令填写 `npm run build`，部署命令填写 `npx wrangler deploy`，项目根目录留空。
4. 点击 **Save and Deploy**。部署成功后，Cloudflare 会提供 `workers.dev` 子域名。
5. 以后推送到 `main` 分支时，Cloudflare 会自动重新构建并发布。

也可以从本地手动发布：

```bash
# 首次使用时登录 Cloudflare
npx wrangler login

# 构建并发布
npm run deploy
```

Cloudflare 的登录信息和本地状态保存在用户目录或 `.wrangler/` 中，不应提交到仓库。

## 项目结构

```text
superliulanghan/
├─ src/
│  ├─ assets/                 # 游戏人物、敌人、动作和场景素材
│  ├─ game/
│  │  ├─ constants/           # 游戏常量
│  │  ├─ entities/            # 玩家、普通敌人与 Boss
│  │  ├─ input/               # 键盘与触控输入、疾跑判断
│  │  ├─ scenes/              # 加载、菜单、战斗和街道场景
│  │  ├─ states/              # 玩家状态与方向
│  │  ├─ systems/             # 战斗、技能和出怪系统
│  │  ├─ ui/                  # 触控界面、文字与移动端样式
│  │  └─ config.ts            # Phaser 游戏配置
│  ├─ main.ts                 # 游戏入口
│  └─ vite-env.d.ts
├─ index.html                 # Vite HTML 入口
├─ package.json               # 项目依赖与运行脚本
├─ package-lock.json          # 依赖锁定文件，应提交
├─ tsconfig.json              # TypeScript 配置
├─ wrangler.jsonc             # Cloudflare Workers 静态托管配置
├─ start.bat                  # Windows 一键启动脚本
└─ .gitignore                 # 本地文件忽略规则
```


## 开发说明

1. 游戏逻辑主要修改 `src/game/`，静态素材放在 `src/assets/`。
2. 修改后运行 `npm run build`，确认 TypeScript 检查和生产构建通过。
3. 不要手动编辑 `dist/` 中的文件，它们会在下次构建时被覆盖。
4. 不要提交 `node_modules/`、缓存、构建产物或本地密钥。

## 常见问题

### 双击 start.bat 提示找不到 Node.js

安装 Node.js 后关闭并重新打开命令行窗口，再运行 `node --version` 和 `npm --version` 检查。如果仍无法识别，请检查系统的 `PATH` 环境变量。

### npm ci 安装失败

先确认 Node.js 版本满足要求、网络可以访问 npm registry，再重新执行：

```bash
npm ci --cache .npm-cache
```

### 手机无法自动横屏

应用内浏览器可能禁止网页锁定系统方向。使用游戏中的“页面内横屏”，或点击宿主应用菜单，选择“在浏览器打开”，并开启手机系统的自动旋转。

### 页面可以打开但资源加载失败

确认部署时上传了完整的 `dist/assets/` 目录，并检查托管平台是否将资源部署在域名根路径下。

## 素材与许可

本项目为非官方作品，玩法灵感参考 4399《无敌流浪汉》，与原作及 4399 没有隶属或官方合作关系。

当前仓库尚未指定开源许可证。公开展示、二次分发或商业使用前，请确认代码及 `src/assets/` 中游戏素材的使用权，并根据需要补充 `LICENSE` 文件。
