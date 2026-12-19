<p align="center"><img src="public/brand/cinebox-logo-v2-128.png" width="96" height="96" alt="CineBox" /></p>

# CineBox V6.7

**摄影器材 · 项目工作台**

CineBox 把拍摄排期、机位、拍摄规格和器材单放在同一个项目中。摄影团队可以从已有配置开始选材，核对配套和数量，再把清单发给制片或器材供应商。

[Codex 站点](https://cinebox.utiwaaien.chatgpt.site) · [GitHub Pages](https://utiwaaaaaien.github.io/CineBox/) · [English](README.en.md) · [最新发行版](https://github.com/utiwaaaaaien/CineBox/releases/latest) · [版本记录](CHANGELOG.md) · [参与贡献](CONTRIBUTING.md) · [MIT 许可证](LICENSE)

![Version V6.7](https://img.shields.io/badge/version-V6.7-176b5b) ![License MIT](https://img.shields.io/badge/license-MIT-blue)

V6.7 的器材库提供 **2,330 项可选器材**。可以用旧称搜索、按用途和规格筛选，也可以按档位逐片添加滤镜。「历史项目」更名为「项目模板」。Word、PDF 和 PNG 沿用 Excel 的器材单版式，窄屏布局和深色菜单也做了调整。详见 [V6.7 更新说明](docs/releases/v6.7.0.md)。

## 开始使用

1. 在「项目管理」点击「新建项目」，填写排期、机位、分辨率、画幅比和帧率。已有类似配置时，可从「项目模板」开始。
2. 按品类、品牌和系列浏览，或输入中文名、英文型号和旧称。例如，搜索 `H6N` 可找到 ZOOM H6。选镜头时可按焦距、卡口和画幅筛选，选滤镜时可按尺寸和等级筛选。
3. 展开同组器材，核对具体版本和单位再加入。点击「查看器材单」，按需编辑名称、数量和备注，补充库外器材，检查配套并确认。清单支持撤销与重做。
4. 在器材单底部选择格式，点击「导出项目」。桌面和手机均可使用，界面提供浅色、深色和跟随系统三种模式。

## 项目模板

在「项目模板」预览内置配置，点击「使用模板」生成新项目。已有器材单的项目也会显示在这里，点击「复用该项目」即可复制配置。用「编辑项目」填写本次拍摄日期和联系人。

要保存外部清单，点击「上传项目模板」，选择 Excel 或含可提取文字的 PDF，核对识别出的器材与数量，再点击「保存项目模板」。文件在浏览器内解析，扫描件需先做文字识别。卡片上的「上传替换」会在确认后更新对应的模板或已保存项目。

## 导出与备份

四种器材单格式共用 Excel 的项目资料、分类标题、五列表格和备注区。

| 格式 | 适用场景 |
| --- | --- |
| Excel（XLSX） | 在电子表格中核对和调整器材单 |
| Word（DOCX） | 编辑横向表格，补充交付说明 |
| PDF | 以横向 A4 分页打印。每页为图像，重新导入模板时建议选用 Excel 原件 |
| PNG | 在群聊中分享图片。单页直接下载，多页按顺序打包为 ZIP |
| 项目备份（JSON） | 保留可在 CineBox 中继续编辑的项目数据 |

**项目和自定义模板保存在当前浏览器的 `localStorage` 中。** Codex 站点、GitHub Pages 和本地预览各自保存数据，设备之间不会自动同步。切换站点或设备、清理浏览器数据前，请先备份。

单个项目可从器材单底部导出 JSON。要连同自定义模板一起迁移，请在原站点打开「项目管理」中的「备份」，点击「导出项目备份」。在目标站点的同一菜单选择「导入并合并」，导入的 JSON 文件上限为 10 MB。

打开旧项目时，已合并器材的旧编号会对应到保留的记录。遇到曾合并多个规格的旧条目，请对照原单核对滤镜等级、灯管配置或计量单位。例如，旧单中的 1 级与 1/4 级柔化滤镜现在可以分别选择。

## 器材数据与公开范围

[目录审计](data-quality-audit.json) 统计了 2,392 条规范记录，其中 2,330 条可选，62 条归档用于兼容旧项目。部分器材可从多个品类找到，总数按器材编号去重。

[卡片指标审计](data/catalog/card-specs-v6-audit.json) 记录了 5,131 项技术指标。1,498 条器材有三项指标，832 条不足三项。两组中共有 204 条器材引用了系列参数，悬停可查看适用范围。选材前请按具体型号、配置和录制模式核对参数，库存及报价请向供应商确认。

可选器材中，712 条已依据厂商资料核验型号及所列基本规格。目录也收录有明确配置的库存记录和用途清晰的通用品，选材资格与型号核验状态分开记录。维护依据见 [器材库命名规范](docs/catalog-naming-policy.md) 和 [选材复核记录](data/catalog/selection-review.json)。

公开仓库包含器材目录和根据真实项目整理的内置模板。原始 Excel、PDF 及本地源资料目录未随仓库发布。使用应用时，个人项目不会自动提交到 GitHub。分享备份、Issue 或 PR 前请检查联系人和未公开项目信息。

## 本地运行

需要 Node.js **22.13 或更高版本** 和 **pnpm 11.9.0**。建议使用与持续集成环境一致的 Node.js 24。

```bash
git clone https://github.com/utiwaaaaaien/CineBox.git
cd CineBox
pnpm install --frozen-lockfile
pnpm dev
```

访问终端输出的本地地址。要预览生产构建，请依次运行以下命令。

```bash
pnpm build
pnpm start
```

## 验证与目录维护

| 命令 | 用途 |
| --- | --- |
| `pnpm test` | 先构建，再运行 `tests/` 中的自动测试 |
| `pnpm lint` | 运行 ESLint |
| `pnpm run catalog:check` | 检查规范目录与生成依据是否一致 |
| `pnpm run catalog:cards:check` | 检查 V6 指标生成结果和研究状态，允许有记录的真实缺口 |
| `pnpm run catalog:cards:complete` | 严格检查每条可选器材是否具备三项指标，当前会报告 832 条缺口 |
| `pnpm run catalog:build` | 修改维护依据后重新生成规范目录及审计记录 |

不要直接修改生成的目录文件。涉及器材身份的变更须保留旧 ID 映射，并检查旧项目恢复、数量、备注和导出，具体要求见 [AGENTS.md](AGENTS.md)。

## 技术与部署

项目使用 TypeScript、React 19、Next.js 16 的应用接口、[vinext](https://github.com/cloudflare/vinext)、Vite 8 和 Tailwind CSS 4，包含 Cloudflare Workers 入口与构建配置。Excel 导入使用 SheetJS，Excel 导出使用 `write-excel-file`，文字 PDF 解析使用 PDF.js。

公开站点通过 GitHub Actions 自动构建并发布到 [GitHub Pages](https://utiwaaaaaien.github.io/CineBox/)。`pnpm run build:pages` 输出可静态托管的 `dist/client/`，并检查项目子路径、资源、PDF Worker 与统计配置。默认使用 `/CineBox/` 子路径，独立域名可使用空的 `NEXT_PUBLIC_BASE_PATH`。详见 [部署与访问统计](docs/github-pages.md)。

当前 `.openai/hosting.json` 的 D1、R2 绑定均未启用，`db/` 中的数据库脚手架不承担项目保存。GitHub Pages 只托管静态文件。

```text
app/             界面、项目逻辑、导入导出与生成目录
public/          图标等静态资源
data/catalog/    器材维护依据、来源与审计记录
scripts/         目录生成和检查工具
tests/           自动测试
docs/            版本、目录规范与审查记录
worker/          Cloudflare Workers 入口
```

## 贡献与许可

欢迎通过 [Issues](https://github.com/utiwaaaaaien/CineBox/issues) 报告问题、补充有来源的器材资料，或提交 Pull Request。请先阅读 [贡献指南](CONTRIBUTING.md)。

本项目的原创代码采用 [MIT 许可证](LICENSE)。第三方依赖、商标、图片及引用资料的权利以各自许可和权利声明为准，详见 [第三方声明](THIRD_PARTY_NOTICES.md)。内置模板中提及品牌和项目方不代表其为 CineBox 背书。
