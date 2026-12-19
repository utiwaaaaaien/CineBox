<p align="center"><img src="public/brand/cinebox-logo-v2-128.png" width="96" height="96" alt="CineBox" /></p>

# CineBox V6.7

**A camera equipment and production planning workspace.**

CineBox keeps shooting dates, camera counts, recording specifications, and kit lists together. Camera teams can start from a previous setup, check quantities and accessories, then share a list with production or a rental house.

[Codex site](https://cinebox.utiwaaien.chatgpt.site) · [GitHub Pages](https://utiwaaaaaien.github.io/CineBox/) · [简体中文](README.md) · [Latest release](https://github.com/utiwaaaaaien/CineBox/releases/latest) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [MIT License](LICENSE)

![Version V6.7](https://img.shields.io/badge/version-V6.7-176b5b) ![License MIT](https://img.shields.io/badge/license-MIT-blue)

V6.7 offers **2,330 selectable items**. Search by an older name, filter by use and specifications, or add individual filter grades. The Historical Projects tab (历史项目) is now called Project Templates (项目模板). Word, PDF, and PNG exports follow the Excel layout. This release also improves small-screen layouts and dark menus. See the [V6.7 release notes](docs/releases/v6.7.0.md).

## Get started

The interface is in Chinese. The labels below match the controls in the app.

1. Open Project Management (项目管理) and select New Project (新建项目). Enter dates, camera count, resolution, aspect ratio, and frame rates. For a familiar setup, start from Project Templates (项目模板).
2. Browse by category, brand, or series. Search Chinese names, English model numbers, or aliases. For example, `H6N` finds the ZOOM H6. Narrow lenses by focal length, mount, and format, or filters by size and grade.
3. Expand a group to check the exact variant and unit before adding it. Select View Kit (查看器材单) to edit names, quantities, and notes, add custom items, check accessories, and confirm the list. Kit edits support undo and redo.
4. Choose a format at the bottom of the kit and select Export Project (导出项目). Desktop and mobile layouts support light, dark, and system themes.

## Project templates

Preview a built-in setup and select Use Template (使用模板) to create a project. Saved projects with kit items also appear here. Choose Reuse Project (复用该项目) to copy a setup, then use Edit Project (编辑项目) to enter the new shoot date and contact details.

To save an existing list as a template, choose Upload Template (上传项目模板), select an Excel file or a PDF with extractable text, review the matched items and quantities, then select Save Template (保存项目模板). The browser parses the file locally. Run OCR on scans first. Upload and Replace (上传替换) updates the selected template or saved project after confirmation.

## Exports and backups

All four kit formats use the Excel layout for project details, category headings, the five-column table, and remarks.

| Format | Best use |
| --- | --- |
| Excel (XLSX) | Review and adjust the kit in a spreadsheet |
| Word (DOCX) | Edit the landscape table and add handoff notes |
| PDF | Print on landscape A4 pages. Each page is an image, so keep the Excel file for template import |
| PNG | Share an image in a group chat. Multiple pages download as a ZIP of numbered images |
| Project backup (JSON) | Keep project data for further editing in CineBox |

**Projects and custom templates are stored in the current browser's `localStorage`.** The Codex site, GitHub Pages, and local previews use separate storage. Projects do not sync automatically across devices. Back up your work before switching sites or devices or clearing browser data.

Export a single project's JSON file from its kit list. To transfer all projects and custom templates, open Backup (备份) in Project Management and select Export Backup (导出项目备份). On the destination site, select Import and Merge (导入并合并) in the same menu. Imported JSON backups can be up to 10 MB.

When you open an older project, CineBox maps merged catalog IDs to their retained records. If an old entry covered multiple variants, check the original list for filter grades, lamp configurations, or units. For example, you can now select grade 1 and grade 1/4 diffusion filters separately.

## Catalog and public data

The [catalog audit](data-quality-audit.json) counts 2,392 records, including 2,330 selectable items and 62 archived records retained for older projects. Items can appear in several categories. The overall count uses unique IDs.

The [card audit](data/catalog/card-specs-v6-audit.json) lists 5,131 technical specifications. Of the selectable items, 1,498 have three specifications and 832 have fewer. Across both groups, 204 items use series references. Hover over a specification to see its scope. Check the exact model, configuration, and recording mode before a shoot. Ask your supplier about stock and pricing.

For 712 selectable items, the model and listed basic specifications have been checked against manufacturer documentation. The catalog also includes specific inventory configurations and generic items with a known purpose. Eligibility for selection and model verification are tracked separately. See the [naming policy](docs/catalog-naming-policy.md) and [catalog review decisions](data/catalog/selection-review.json), in Chinese.

The public repository includes the catalog and built-in templates based on real projects. Original Excel and PDF files and local source folders are excluded. Using CineBox does not automatically submit your projects to GitHub. Check backups, issues, and pull requests for private contact details and unpublished project information before sharing.

## Run locally

Use Node.js **22.13 or later** and **pnpm 11.9.0**. Node.js 24 matches the CI environment.

```bash
git clone https://github.com/utiwaaaaaien/CineBox.git
cd CineBox
pnpm install --frozen-lockfile
pnpm dev
```

Open the local address printed in the terminal. Run the following commands to preview the production build.

```bash
pnpm build
pnpm start
```

## Checks and catalog maintenance

| Command | Purpose |
| --- | --- |
| `pnpm test` | Build the app, then run automated tests in `tests/` |
| `pnpm lint` | Run ESLint |
| `pnpm run catalog:check` | Check generated canonical data against its maintained inputs |
| `pnpm run catalog:cards:check` | Check V6 specification output and research status, allowing documented gaps |
| `pnpm run catalog:cards:complete` | Require three specifications per selectable item. Currently reports 832 gaps |
| `pnpm run catalog:build` | Regenerate canonical catalog and audit records after editing maintained inputs |

Do not edit generated catalog files directly. Equipment identity changes must preserve old ID mappings and verify project restoration, quantities, notes, and export. See [AGENTS.md](AGENTS.md) for repository-specific rules.

## Stack and deployment

The app uses TypeScript, React 19, Next.js 16 application APIs, [vinext](https://github.com/cloudflare/vinext), Vite 8, and Tailwind CSS 4, with a Cloudflare Workers entry point and build configuration. SheetJS handles Excel import, `write-excel-file` handles Excel export, and PDF.js extracts PDF text.

The public site is built and published automatically by GitHub Actions to [GitHub Pages](https://utiwaaaaaien.github.io/CineBox/). `pnpm run build:pages` produces static files in `dist/client/` and verifies project paths, assets, the PDF worker, and analytics configuration. The default base path is `/CineBox/`. A custom domain can use an empty `NEXT_PUBLIC_BASE_PATH`. See [deployment and analytics](docs/github-pages.md).

D1 and R2 bindings are disabled in `.openai/hosting.json`. The database scaffolding in `db/` does not store project data. GitHub Pages serves static files.

```text
app/             UI, project logic, import/export, generated catalog
public/          Icons and other static assets
data/catalog/    Catalog inputs, sources, and audits
scripts/         Catalog generation and checks
tests/           Automated tests
docs/            Version records, catalog policies, and reviews
worker/          Cloudflare Workers entry point
```

## Contributing and license

Use [Issues](https://github.com/utiwaaaaaien/CineBox/issues) to report problems or suggest sourced equipment corrections, or submit a pull request. Read the [contribution guide](CONTRIBUTING.md) first.

Original project code is licensed under the [MIT License](LICENSE). Third-party dependencies, trademarks, images, and referenced material remain subject to their respective licenses and rights. See [third-party notices](THIRD_PARTY_NOTICES.md). Included real project data does not imply endorsement by the associated brands or project owners.
