window.__ModuleLoader__.load({
  id: 'dsh-plugin-explorer',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useState } = React

    /** Locale namespace owned by this plugin. */
    const NS = 'pluginFinder'
    /** Results shown per page. */
    const PAGE_SIZE = 30
    /** Exact Fetch routes the Host half serves. */
    const CATALOG_PATH = 'api/plugin-finder/catalog.json'
    const SCAN_PATH = 'api/plugin-finder/scan.json'
    const INSTALLED_PATH = 'api/plugin-finder/installed.json'

    const zh = {
      title: '搜索',
      placeholder: '输入插件名称、作者或关键词',
      clear: '清空',
      count: '找到 {count} 个插件',
      loading: '正在读取插件目录…',
      failed: '插件目录读取失败',
      retry: '重试',
      refresh: '刷新目录',
      refreshing: '刷新中…',
      refreshFailed: '刷新失败，当前仍显示已载入的目录',
      empty: '没有匹配的插件',
      install: '安装',
      more: '加载更多',
      note: '目录来自第三方社区索引（CC0），DSH 只校验格式、不验证内容；安装前请核对确认框中的来源。安装前会先做静态安全检查。',
      downloads: '{count} 次下载',
      stars: '{count} 个 GitHub star',
      all: '全部',
      sort: '排序',
      sortHot: '最热',
      sortNew: '最新',
      sortName: '名称',
      installed: '已安装 v{version}',
      update: '更新到 v{version}',
      updateHint: '打开已安装页，在那里完成更新',
      updateBadge: '有新版',
      scanTitle: '安装前安全检查',
      scanSubtitle: '{name}@{version}',
      scanning: '正在下载并扫描 npm 包…',
      scanFailed: '安全检查失败',
      scanFailedHint: '可以跳过检查直接安装，但请先自行核对来源。',
      skipScan: '跳过检查直接安装',
      verdictPass: '通过',
      verdictWarn: '警告',
      verdictBlock: '高风险',
      verdictLow: '低',
      summaryLine: '高 {high} · 中 {medium} · 低 {low}',
      filesScanned: '扫描 {count} 个文件',
      networkHosts: '网络目标：{hosts}',
      networkNone: '未发现网络目标',
      hitsTitle: '命中规则（{count}）',
      showAllHits: '展开其余 {count} 条',
      showLess: '收起',
      more: '更多',
      noHits: '未命中任何规则',
      notesLine: '另有 {count} 条扫描提示',
      confirmInstall: '确认安装',
      installAnyway: '仍然安装',
      riskInstall: '我已知风险，仍要安装',
      cancel: '取消',
      scanDisclaimer: '静态规则扫描（源自 dsh-plugin-gate，MIT）只读、不执行代码；结果是启发式判断，不是安全保证。',
      scanCached: '缓存结果',
      installedFailed: '读取已安装插件失败，仍可安装',
      riskClean: '未发现异常信号',
      riskNotice: '未发现恶意特征；该插件会{capabilities}',
      riskReview: '有 {count} 条需要复核的信号',
      riskDanger: '发现恶意行为或组合特征',
      capsTitle: '能力清单',
      capJoin: '、',
      cap_network: '联网',
      cap_exec: '执行命令',
      cap_env: '读环境变量',
      cap_secrets: '读敏感文件',
      cap_files: '写文件',
      cap_obfuscation: '动态代码/混淆',
      cap_scripts: '安装脚本',
      reviewTitle: '需要复核（{count}）',
      commonTitle: '常见能力信号（{count}）',
      prevalence: '出现在 {pct}% 的插件中',
      combosTitle: '组合特征',
      rulesLine: '命中 {count} 类信号 · 扫描 {files} 个文件',
    }

    const en = {
      title: 'Search',
      placeholder: 'Search by plugin name, author, or keyword',
      clear: 'Clear',
      count: 'Found {count} plugins',
      loading: 'Loading the plugin catalog…',
      failed: 'Could not read the plugin catalog',
      retry: 'Retry',
      refresh: 'Refresh catalog',
      refreshing: 'Refreshing…',
      refreshFailed: 'Refresh failed; still showing the catalog already loaded',
      empty: 'No matching plugins',
      install: 'Install',
      more: 'Show more',
      note: 'The catalog is a third-party community index (CC0). DSH checks its format, not its content; verify the source before installing. A static safety scan runs first.',
      downloads: '{count} downloads',
      stars: '{count} GitHub stars',
      all: 'All',
      sort: 'Sort',
      sortHot: 'Popular',
      sortNew: 'Newest',
      sortName: 'Name',
      installed: 'Installed v{version}',
      update: 'Update to v{version}',
      updateHint: 'Open the Installed page and finish the update there',
      updateBadge: 'Update',
      scanTitle: 'Pre-install safety scan',
      scanSubtitle: '{name}@{version}',
      scanning: 'Downloading and scanning the npm package…',
      scanFailed: 'Safety scan failed',
      scanFailedHint: 'You can install without the scan, but verify the source yourself first.',
      skipScan: 'Install without scan',
      verdictPass: 'Pass',
      verdictWarn: 'Warning',
      verdictBlock: 'High risk',
      verdictLow: 'Low',
      summaryLine: 'high {high} · medium {medium} · low {low}',
      filesScanned: 'Scanned {count} files',
      networkHosts: 'Network targets: {hosts}',
      networkNone: 'No network targets found',
      hitsTitle: 'Rule hits ({count})',
      showAllHits: 'Show {count} more',
      showLess: 'Show less',
      more: 'More',
      noHits: 'No rules matched',
      notesLine: '{count} additional scan notes',
      confirmInstall: 'Install',
      installAnyway: 'Install anyway',
      riskInstall: 'I understand the risk, install',
      cancel: 'Cancel',
      scanDisclaimer: 'Static rule scan (from dsh-plugin-gate, MIT) only reads; it does not execute code. Heuristic results, not a guarantee.',
      scanCached: 'cached result',
      installedFailed: 'Could not read installed plugins; installing still works',
      riskClean: 'No unusual signals found',
      riskNotice: 'No malicious features found; this plugin can {capabilities}',
      riskCapabilitiesOnly: '{count} capabilities, no malicious combination found',
      riskReview: '{count} signals need a closer look',
      riskDanger: 'Malicious behaviour or combination detected',
      capsTitle: 'Capabilities',
      capJoin: ', ',
      cap_network: 'network',
      cap_exec: 'run commands',
      cap_env: 'read env vars',
      cap_secrets: 'read credentials',
      cap_files: 'write files',
      cap_obfuscation: 'dynamic code',
      cap_scripts: 'install scripts',
      reviewTitle: 'Needs review ({count})',
      commonTitle: 'Common capabilities ({count})',
      prevalence: 'seen in {pct}% of plugins',
      combosTitle: 'Combinations',
      rulesLine: '{count} signal types · {files} files scanned',
    }

    const CATEGORIES = {
      agi: ['智能体', 'Agent'],
      ui: ['界面', 'UI'],
      usage: ['体验', 'Experience'],
      theme: ['主题', 'Theme'],
      model: ['模型', 'Model'],
      identity: ['身份', 'Identity'],
      session: ['会话', 'Session'],
      memory: ['记忆', 'Memory'],
      tools: ['工具', 'Tools'],
      wsl: ['WSL', 'WSL'],
      browser: ['浏览器', 'Browser'],
      vision: ['视觉', 'Vision'],
      voice: ['语音', 'Voice'],
      docs: ['文档', 'Docs'],
      skill: ['技能', 'Skill'],
      workflow: ['工作流', 'Workflow'],
      git: ['Git', 'Git'],
      notify: ['通知', 'Notifications'],
      dev: ['开发', 'Developer'],
      security: ['安全', 'Security'],
      remote: ['远程', 'Remote'],
      market: ['市场', 'Market'],
      fun: ['趣味', 'Fun'],
    }

    const CSS = `
      .pf-root { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
      .pf-toolbar { display: flex; align-items: center; gap: 8px; }
      .pf-search { position: relative; flex: 1; min-width: 0; display: flex; align-items: center; }
      .pf-search-icon { position: absolute; left: 11px; color: var(--dsw-alias-label-secondary); pointer-events: none; }
      .pf-input {
        width: 100%; height: 36px; box-sizing: border-box; padding: 0 34px 0 33px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
        background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
        font: inherit; font-size: 13px; outline: none;
      }
      .pf-input::placeholder { color: var(--dsw-alias-label-secondary); }
      .pf-input:focus { border-color: var(--dsw-alias-brand-primary); }
      .pf-clear {
        position: absolute; right: 6px; width: 24px; height: 24px; border: 0; border-radius: 6px;
        background: transparent; color: var(--dsw-alias-label-secondary); font-size: 16px; line-height: 1;
        cursor: pointer;
      }
      .pf-clear:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
      .pf-refresh {
        flex: none; height: 36px; padding: 0 13px; border-radius: 9px;
        border: 1px solid var(--dsw-alias-border-l1); background: transparent;
        color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer;
      }
      .pf-refresh:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
      .pf-refresh:disabled { opacity: 0.6; cursor: default; }
      .pf-filters { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
      .pf-chips { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; min-width: 0; max-height: 30px; overflow: hidden; }
      .pf-chips[data-expanded="true"] { max-height: none; }
      .pf-more {
        flex: none; height: 30px; padding: 0 10px; border-radius: 8px;
        border: 1px solid var(--dsw-alias-border-l1); background: transparent;
        color: var(--dsw-alias-label-secondary); font-size: 12px; cursor: pointer;
      }
      .pf-more:hover { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
      .pf-chip {
        flex: none; border: 1px solid var(--dsw-alias-border-l1); background: transparent;
        color: var(--dsw-alias-label-secondary); border-radius: 999px; padding: 4px 10px;
        font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap;
      }
      .pf-chip:hover { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
      .pf-chip[data-active="true"] { background: var(--dsw-alias-brand-primary); border-color: transparent; color: #ffffff; }
      .pf-sort {
        flex: none; height: 30px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
        background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary);
        font: inherit; font-size: 12px; padding: 0 6px; cursor: pointer;
      }
      .pf-summary { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
      .pf-warn { color: var(--dsw-alias-state-warn-primary); }
      .pf-state {
        display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 120px;
        border: 1px dashed var(--dsw-alias-border-l1); border-radius: 12px; padding: 24px;
        font-size: 13px; color: var(--dsw-alias-label-secondary);
      }
      .pf-link { border: 0; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 13px; cursor: pointer; padding: 0; }
      .pf-list { display: flex; flex-direction: column; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; overflow: hidden; background: var(--dsw-alias-bg-layer-1); }
      .pf-row { display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; border-top: 1px solid var(--dsw-alias-border-l1); }
      .pf-row:first-child { border-top: 0; }
      .pf-row:hover { background: var(--dsw-alias-bg-layer-2); }
      .pf-avatar {
        flex: none; width: 40px; height: 40px; border-radius: 10px; overflow: hidden;
        display: flex; align-items: center; justify-content: center;
        background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
        font-size: 16px; font-weight: 600;
      }
      .pf-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .pf-main { flex: 1; min-width: 0; }
      .pf-title-line { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
      .pf-name { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .pf-version { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); }
      .pf-meta { margin-top: 3px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
      .pf-desc {
        margin: 6px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary);
        display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
      }
      .pf-side { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; padding-left: 4px; }
      .pf-stat { font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
      .pf-install {
        border: 0; border-radius: 8px; padding: 6px 14px; background: var(--dsw-alias-brand-primary);
        color: #ffffff; font: inherit; font-size: 12px; cursor: pointer;
      }
      .pf-install:hover { filter: brightness(1.08); }
      .pf-badge {
        font-size: 11px; color: var(--dsw-alias-label-secondary);
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; padding: 2px 7px; white-space: nowrap;
      }
      .pf-badge-new { color: var(--dsw-alias-state-warn-primary); border-color: currentColor; }
      .pf-more {
        align-self: center; margin-top: 2px; padding: 7px 16px; border-radius: 9px;
        border: 1px solid var(--dsw-alias-border-l1); background: transparent;
        color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer;
      }
      .pf-more:hover { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
      .pf-note { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
      .pf-overlay {
        position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center;
        padding: 16px; background: rgba(0, 0, 0, 0.45);
      }
      .pf-dialog {
        width: min(620px, 100%); max-height: min(76vh, 680px); overflow: hidden;
        background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 14px; box-shadow: 0 16px 48px rgba(0, 0, 0, 0.32);
        display: flex; flex-direction: column;
      }
      .pf-dialog-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px 18px 10px; }
      .pf-dialog-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 4px 18px 12px; display: flex; flex-direction: column; gap: 10px; }
      .pf-dialog-foot {
        flex: none; display: flex; flex-direction: column; gap: 8px; padding: 10px 18px 14px;
        border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
      }
      .pf-dialog-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
      .pf-dialog-title { margin: 0; font-size: 15px; font-weight: 600; color: var(--dsw-alias-label-primary); }
      .pf-dialog-sub { margin-top: 4px; font-size: 12px; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
            .pf-dialog-desc { margin: 6px 0 0; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
      .pf-close {
        flex: none; width: 28px; height: 28px; border: 0; border-radius: 8px; background: transparent;
        color: var(--dsw-alias-label-secondary); font-size: 18px; line-height: 1; cursor: pointer;
      }
      .pf-close:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
      .pf-verdict { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .pf-verdict-badge { font-size: 13px; font-weight: 700; padding: 4px 12px; border-radius: 999px; border: 1px solid currentColor; }
      .pf-verdict-pass { color: light-dark(#1a7f37, #3fb950); }
      .pf-verdict-warn { color: var(--dsw-alias-state-warn-primary); }
      .pf-verdict-block { color: light-dark(#cf222e, #f85149); }
      .pf-scan-meta { font-size: 12px; color: var(--dsw-alias-label-secondary); display: flex; flex-wrap: wrap; gap: 4px 14px; }
      .pf-hits { display: flex; flex-direction: column; gap: 6px; }
      .pf-hits-block { display: flex; flex-direction: column; gap: 6px; }
      .pf-hits-more { align-self: flex-start; margin-top: 2px; }
      .pf-hits-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); margin-top: 4px; }
      .pf-hit {
        font-size: 11px; line-height: 16px; padding: 8px 10px; border-radius: 8px;
        background: var(--dsw-alias-bg-layer-2); border-left: 3px solid var(--dsw-alias-border-l1);
      }
      .pf-hit[data-sev="high"] { border-left-color: light-dark(#cf222e, #f85149); }
      .pf-hit[data-sev="medium"] { border-left-color: var(--dsw-alias-state-warn-primary); }
      .pf-hit[data-sev="low"] { border-left-color: var(--dsw-alias-border-l2); }
      .pf-hit-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
      .pf-hit-rule { font-weight: 600; color: var(--dsw-alias-label-primary); }
      .pf-hit-file { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 10px; color: var(--dsw-alias-label-secondary); word-break: break-all; }
      .pf-hit-evidence { margin-top: 4px; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 10px; color: var(--dsw-alias-label-secondary); word-break: break-all; }
      .pf-hit-hint { margin-top: 4px; color: var(--dsw-alias-label-secondary); }
      .pf-risk-text { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }
      .pf-caps-block { display: flex; flex-direction: column; gap: 4px; margin-top: 10px; }
      .pf-caps { display: flex; flex-wrap: wrap; gap: 4px; }
      .pf-cap {
        font-size: 11px; padding: 1px 8px; border-radius: 999px;
        background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
        color: var(--dsw-alias-label-secondary);
      }
      .pf-combos-block { display: flex; flex-direction: column; gap: 4px; margin-top: 10px; }
      .pf-combo {
        font-size: 11px; line-height: 16px; padding: 5px 9px; border-radius: 6px;
        border-left: 3px solid light-dark(#cf222e, #f85149);
        background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
      }
      .pf-hit-prev {
        font-size: 10px; padding: 0 6px; border-radius: 999px;
        background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
      }
      .pf-recs { margin: 0; padding-left: 18px; font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-secondary); }
      .pf-disclaimer { font-size: 10px; line-height: 15px; color: var(--dsw-alias-label-secondary); }
      .pf-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }
      .pf-button {
        border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-primary);
        border-radius: 8px; padding: 7px 14px; font: inherit; font-size: 12px; cursor: pointer;
      }
      .pf-button:hover { border-color: var(--dsw-alias-border-l2); }
      .pf-button-primary { border: 0; background: var(--dsw-alias-brand-primary); color: #ffffff; }
      .pf-button-primary:hover { filter: brightness(1.08); }
      .pf-button-danger { border: 0; background: light-dark(#cf222e, #f85149); color: #ffffff; }
      .pf-root :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      @media (max-width: 640px) {
        .pf-side { flex-direction: row; align-items: center; }
        .pf-stat { display: none; }
      }
    `

    function urlFor(path, params) {
      const url = new URL(path, document.baseURI)
      if (params !== undefined) {
        for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
      }
      return url
    }

    async function readJson(url) {
      const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) {
        let detail = ''
        try {
          const body = await response.json()
          if (body !== null && typeof body === 'object' && typeof body.error === 'string') detail = body.error
        } catch {
          detail = ''
        }
        throw new Error(detail === '' ? `HTTP ${response.status}` : detail)
      }
      return response.json()
    }

    async function readCatalog(refresh) {
      const data = await readJson(urlFor(CATALOG_PATH, refresh ? { refresh: '1' } : undefined))
      if (data === null || typeof data !== 'object' || !Array.isArray(data.plugins)) {
        throw new Error('invalid catalog document')
      }
      return data
    }

    async function readInstalled() {
      const data = await readJson(urlFor(INSTALLED_PATH))
      if (data === null || typeof data !== 'object' || !Array.isArray(data.plugins)) {
        throw new Error('invalid installed document')
      }
      return data
    }

    async function readScan(name, version, spec) {
      const params = { name }
      if (typeof version === 'string' && version !== '') params.version = version
      if (typeof spec === 'string' && spec !== '') params.spec = spec
      const data = await readJson(urlFor(SCAN_PATH, params))
      if (data === null || typeof data !== 'object' || typeof data.verdict !== 'string') {
        throw new Error('invalid scan document')
      }
      return data
    }

    /** Lowercased description for the active document language. */
    function currentLanguage() {
      const declared = document.documentElement && document.documentElement.lang
      const tag = (declared || (typeof navigator === 'object' ? navigator.language : '') || 'en').toLowerCase()
      return tag.startsWith('zh') ? 'zh' : 'en'
    }

    function categoryLabel(id, language) {
      const entry = id === undefined ? undefined : CATEGORIES[id]
      if (entry === undefined) return id
      return entry[language === 'zh' ? 0 : 1]
    }

    function initialOf(name) {
      const bare = name.replace(/^@[^/]+\//, '')
      return (bare.charAt(0) || '?').toUpperCase()
    }

    function prepare(plugins) {
      const entries = []
      for (const item of plugins) {
        if (item === null || typeof item !== 'object') continue
        if (typeof item.name !== 'string') continue
        const version = typeof item.version === 'string' ? item.version : undefined
        const spec = typeof item.spec === 'string' && item.spec !== ''
          ? item.spec
          : (version !== undefined ? item.name + '@' + version : item.name)
        const description = item.description !== null && typeof item.description === 'object'
          ? { zh: item.description.zh, en: item.description.en }
          : typeof item.description === 'string' ? { en: item.description } : undefined
        const nameLower = item.name.toLowerCase()
        const ownerLower = typeof item.owner === 'string' ? item.owner.toLowerCase() : ''
        const categoryLower = typeof item.category === 'string' ? item.category.toLowerCase() : ''
        entries.push({
          name: item.name,
          version,
          spec,
          kind: item.kind,
          owner: item.owner,
          category: item.category,
          icon: typeof item.icon === 'string' ? item.icon : undefined,
          description,
          nameLower,
          ownerLower,
          categoryLower,
          haystack: [nameLower, ownerLower, categoryLower, description?.zh, description?.en].filter(Boolean).join('\n').toLowerCase(),
          downloads: Number.isFinite(item.downloads) ? item.downloads : 0,
          stars: Number.isFinite(item.stars) ? item.stars : 0,
          added: typeof item.added === 'string' ? item.added : '',
        })
      }
      return entries
    }

    const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/

    function tokenize(text) {
      const tokens = new Set()
      for (const part of text.trim().toLowerCase().split(/[\s,;|/]+/)) {
        if (part === '') continue
        if (CJK.test(part)) {
          const characters = [...part]
          if (characters.length === 1) tokens.add(part)
          for (let index = 0; index < characters.length - 1; index += 1) {
            tokens.add(characters[index] + characters[index + 1])
          }
        } else {
          tokens.add(part)
        }
      }
      return [...tokens]
    }

    function scoreEntry(entry, tokens) {
      let score = 0
      for (const token of tokens) {
        if (entry.haystack.indexOf(token) < 0) return 0
        if (entry.nameLower === token) score += 120
        else if (entry.nameLower.startsWith(token)) score += 70
        else if (entry.nameLower.indexOf(token) >= 0) score += 45
        else if (entry.ownerLower.indexOf(token) >= 0 || entry.categoryLower.indexOf(token) >= 0) score += 20
        else score += 8
      }
      return score
    }

    function searchEntries(entries, tokens) {
      if (tokens.length === 0) return entries
      const matched = []
      for (const entry of entries) {
        const score = scoreEntry(entry, tokens)
        if (score > 0) matched.push({ entry, score })
      }
      matched.sort((left, right) => (
        right.score - left.score
        || right.entry.downloads - left.entry.downloads
        || left.entry.name.localeCompare(right.entry.name)
      ))
      return matched.map(match => match.entry)
    }

    /**
     * Apply a category filter and a sort order to the prepared catalog.
     * @param {Array<object>} entries - prepared entries.
     * @param {{category?: string, sort?: string}} [options] - filter and order.
     * @returns {Array<object>} filtered entries.
     */
    function applyFilters(entries, options = {}) {
      const { category, sort } = options
      let out = entries
      if (category !== undefined && category !== '' && category !== 'all') {
        out = out.filter(entry => entry.category === category)
      }
      if (sort === 'name') return [...out].sort((left, right) => left.name.localeCompare(right.name))
      if (sort === 'newest') {
        return [...out].sort((left, right) => (
          String(right.added).localeCompare(String(left.added))
          || right.downloads - left.downloads
          || left.name.localeCompare(right.name)
        ))
      }
      return [...out].sort((left, right) => right.downloads - left.downloads || left.name.localeCompare(right.name))
    }

    const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })

    function SearchIcon() {
      return h('svg', {
        className: 'pf-search-icon', viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.5,
      }, h('circle', { cx: 7, cy: 7, r: 4.5 }), h('path', { d: 'M10.5 10.5 14 14', strokeLinecap: 'round' }))
    }

    function severityLabel(severity, t) {
      if (severity === 'high') return t('verdictBlock')
      if (severity === 'medium') return t('verdictWarn')
      if (severity === 'low') return t('verdictLow')
      return severity
    }

    /** Find one entry in the installed-plugin document. */
    function installedOf(installed, name) {
      const list = installed !== null && typeof installed === 'object' && Array.isArray(installed.plugins) ? installed.plugins : []
      return list.find(plugin => plugin !== null && typeof plugin === 'object' && plugin.name === name)
    }

    function FinderRow(props) {
      const { entry, install, onScan, onOpen, installed, language, t } = props
      const [broken, setBroken] = useState(false)
      const description = entry.description?.[language] ?? entry.description?.en ?? entry.description?.zh
      const meta = [entry.owner, categoryLabel(entry.category, language), entry.kind === 'git' ? 'Git' : undefined].filter(Boolean).join(' · ')
      const metric = entry.downloads > 0
        ? { text: compact.format(entry.downloads), title: t('downloads', { count: entry.downloads.toLocaleString() }) }
        : entry.stars > 0
          ? { text: `${compact.format(entry.stars)} ★`, title: t('stars', { count: entry.stars.toLocaleString() }) }
          : undefined
      const record = installedOf(installed, entry.name)
      const current = record !== undefined && typeof record.version === 'string' ? record.version : undefined
      const latest = record !== undefined && typeof record.latest === 'string' ? record.latest : undefined
      const hasUpdate = record !== undefined && record.hasUpdate === true && latest !== undefined
      const startScan = (version) => {
        if (typeof onScan === 'function') onScan({ entry, version, spec: entry.spec, mode: hasUpdate ? 'update' : 'install' })
        else if (typeof install === 'function') install({ spec: entry.spec ?? entry.name + '@' + version, title: entry.name, version })
      }
      return h('div', { className: 'pf-row', 'data-plugin': entry.name },
        h('div', { className: 'pf-avatar' },
          entry.icon !== undefined && !broken
            ? h('img', {
                src: entry.icon, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer',
                onError: () => { setBroken(true) },
              })
            : h('span', null, initialOf(entry.name))),
        h('div', { className: 'pf-main' },
          h('div', { className: 'pf-title-line' },
            h('span', { className: 'pf-name', title: entry.name }, entry.name),
            entry.version === undefined ? null : h('span', { className: 'pf-version' }, 'v' + entry.version)),
          meta === '' ? null : h('div', { className: 'pf-meta' }, meta),
          description === undefined || description === '' ? null : h('p', { className: 'pf-desc', title: description }, description)),
        h('div', { className: 'pf-side' },
          metric === undefined ? null : h('span', { className: 'pf-stat', title: metric.title }, metric.text),
          current === undefined
            ? null
            : h('span', {
                className: 'pf-badge' + (hasUpdate ? ' pf-badge-new' : ''),
                title: hasUpdate ? t('installed', { version: current }) + ' → ' + latest : undefined,
              }, hasUpdate ? t('installed', { version: current }) + ' → v' + latest : t('installed', { version: current })),
          current === undefined
            ? h('button', {
                type: 'button', className: 'pf-install',
                onClick: () => { startScan(entry.version) },
              }, t('install'))
            : hasUpdate
              ? h('button', {
                  type: 'button', className: 'pf-install', title: t('updateHint'),
                  onClick: () => {
                    // The page's update slot only handles Git bundles; registry packages update on the
                    // Installed page, so jump there and let its own version check offer the update.
                    if (typeof onOpen === 'function') onOpen(entry.name)
                    else startScan(latest)
                  },
                }, t('update', { version: latest }))
              : null))
    }

    function ScanDialog(props) {
      const { scan, t, onCancel, onConfirm } = props
      const [showAll, setShowAll] = useState(false)
      if (scan === null || scan === undefined) return null
      const { entry, version, status, result, error } = scan
      const verdict = result?.verdict
      const verdictClass = verdict === 'PASS' ? 'pf-verdict-pass' : verdict === 'WARN' ? 'pf-verdict-warn' : 'pf-verdict-block'
      const verdictText = verdict === 'PASS' ? t('verdictPass') : verdict === 'WARN' ? t('verdictWarn') : t('verdictBlock')
      const confirmLabel = verdict === 'PASS' ? t('confirmInstall') : verdict === 'WARN' ? t('installAnyway') : t('riskInstall')
      const hosts = Array.isArray(result?.network?.hosts) ? result.network.hosts : []
      const recommendations = Array.isArray(result?.recommendations) ? result.recommendations : []
      const severityRank = { high: 0, medium: 1, low: 2 }
      const capabilities = Array.isArray(result?.capabilities) ? result.capabilities : []
      const comboList = Array.isArray(result?.combos) ? result.combos : []
      const prevalence = result !== undefined && result !== null && result.prevalence !== undefined && result.prevalence !== null ? result.prevalence : {}
      const criticalHits = Array.isArray(result?.criticalEvidence) ? result.criticalEvidence : []
      const reviewSource = Array.isArray(result?.reviewEvidence) ? result.reviewEvidence : []
      const commonSource = Array.isArray(result?.commonEvidence) ? result.commonEvidence : []
      // Older cached results only carry the flat hit list.
      const legacy = criticalHits.length === 0 && reviewSource.length === 0 && commonSource.length === 0 && Array.isArray(result?.hits) ? result.hits : []
      const reviewHits = [...criticalHits, ...reviewSource, ...legacy.filter(hit => hit.severity !== 'low')]
        .sort((a, b) => (severityRank[a.severity] ?? 3) - (severityRank[b.severity] ?? 3))
      const commonHits = commonSource.length > 0 ? commonSource : legacy.filter(hit => hit.severity === 'low')
      const visibleCommon = showAll ? commonHits : commonHits.slice(0, 3)
      const hiddenCommon = Math.max(0, commonHits.length - visibleCommon.length)
      const riskLevel = result?.riskLevel ?? (verdict === 'BLOCK' ? 'danger' : verdict === 'WARN' ? 'review' : capabilities.length > 0 ? 'notice' : 'clean')
      const capabilityText = capabilities.map(key => t('cap_' + key)).join(t('capJoin'))
      const riskText = riskLevel === 'danger'
        ? t('riskDanger')
        : riskLevel === 'review'
          ? (reviewHits.length === 0 && comboList.length === 0
              ? t('riskCapabilitiesOnly', { count: capabilities.length })
              : t('riskReview', { count: reviewHits.length }))
          : riskLevel === 'notice'
            ? t('riskNotice', { capabilities: capabilityText })
            : t('riskClean')
      const renderHit = (hit, index) => h('div', { key: index, className: 'pf-hit', 'data-sev': hit.severity },
        h('div', { className: 'pf-hit-head' },
          h('span', { className: 'pf-hit-rule' }, severityLabel(hit.severity, t) + ' · ' + hit.rule),
          prevalence[hit.rule] !== undefined ? h('span', { className: 'pf-hit-prev' }, t('prevalence', { pct: prevalence[hit.rule] })) : null,
          h('span', { className: 'pf-hit-file' }, hit.file + ':' + hit.line)),
        h('div', { className: 'pf-hit-evidence' }, hit.evidence ?? ''),
        hit.hint === undefined ? null : h('div', { className: 'pf-hit-hint' }, hit.hint))
      const confirmButton = status === 'ready'
        ? h('button', {
            type: 'button', className: 'pf-button ' + (verdict === 'BLOCK' ? 'pf-button-danger' : 'pf-button-primary'),
            onClick: () => onConfirm({ skipScan: false }),
          }, confirmLabel)
        : h('button', {
            type: 'button', className: 'pf-button',
            onClick: () => onConfirm({ skipScan: true }),
          }, t('skipScan'))
      return h('div', {
        className: 'pf-overlay',
        onMouseDown: event => { if (event.target === event.currentTarget) onCancel() },
      },
        h('div', {
          className: 'pf-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('scanTitle'),
        },
          h('div', { className: 'pf-dialog-head' },
            h('div', null,
              h('h3', { className: 'pf-dialog-title' }, t('scanTitle')),
              h('div', { className: 'pf-dialog-sub' }, [
                entry.name + (version ? '@' + version : ''),
                entry.owner,
                entry.category === undefined ? undefined : categoryLabel(entry.category, currentLanguage()),
                entry.kind === 'git' ? 'Git' : undefined,
              ].filter(Boolean).join(' · ')),
              entry.description === undefined ? null : h('p', { className: 'pf-dialog-desc' },
                entry.description[currentLanguage()] ?? entry.description.en ?? entry.description.zh)),
            h('button', { type: 'button', className: 'pf-close', 'aria-label': t('cancel'), onClick: onCancel }, '×')),
          h('div', { className: 'pf-dialog-body' },
            status === 'scanning'
              ? h('div', { className: 'pf-state', role: 'status' }, t('scanning'))
              : status === 'failed'
                ? h('div', null,
                    h('div', { className: 'pf-verdict pf-verdict-block', style: { marginBottom: 6 } }, t('scanFailed')),
                    h('div', { className: 'pf-note', style: { marginBottom: 10 } }, t('scanFailedHint')),
                    h('div', { className: 'pf-note' }, error ?? ''))
                : h('div', null,
                    h('div', { className: 'pf-verdict' },
                      h('span', { className: 'pf-verdict-badge ' + verdictClass }, verdictText),
                      h('span', { className: 'pf-risk-text' }, riskText),
                      h('span', { className: 'pf-scan-meta' },
                        h('span', null, t('rulesLine', { count: result.ruleCount ?? reviewHits.length + commonHits.length, files: result.filesScanned ?? 0 })),
                        result.cached === true ? h('span', null, t('scanCached')) : null)),
                    capabilities.length === 0 ? null : h('div', { className: 'pf-caps-block' },
                      h('div', { className: 'pf-hits-title' }, t('capsTitle')),
                      h('div', { className: 'pf-caps' },
                        capabilities.map(key => h('span', { key, className: 'pf-cap' }, t('cap_' + key))))),
                    comboList.length === 0 ? null : h('div', { className: 'pf-combos-block' },
                      h('div', { className: 'pf-hits-title' }, t('combosTitle')),
                      comboList.map((combo, index) => h('div', { key: index, className: 'pf-combo' }, combo.detail))),
                    h('div', { className: 'pf-scan-meta', style: { marginTop: 8 } },
                      h('span', null, hosts.length === 0 ? t('networkNone') : t('networkHosts', { hosts: hosts.join(', ') }))),
                    reviewHits.length > 0
                      ? h('div', { className: 'pf-hits-block' },
                          h('div', { className: 'pf-hits-title' }, t('reviewTitle', { count: reviewHits.length })),
                          h('div', { className: 'pf-hits' }, reviewHits.slice(0, 8).map(renderHit)))
                      : h('div', { className: 'pf-notes', style: { marginTop: 8 } }, t('riskClean')),
                    commonHits.length === 0 ? null : h('div', { className: 'pf-hits-block' },
                      h('div', { className: 'pf-hits-title' }, t('commonTitle', { count: commonHits.length })),
                      h('div', { className: 'pf-hits' }, visibleCommon.map(renderHit)),
                      hiddenCommon <= 0 ? null : h('button', {
                        type: 'button', className: 'pf-link pf-hits-more',
                        onClick: () => { setShowAll(value => !value) },
                      }, showAll ? t('showLess') : t('showAllHits', { count: hiddenCommon }))),
                    (result.notes ?? 0) > 0 ? h('div', { className: 'pf-note', style: { marginTop: 6 } }, t('notesLine', { count: result.notes })) : null,
                    recommendations.length === 0 ? null : h('ul', { className: 'pf-recs', style: { marginTop: 8 } },
                      recommendations.slice(0, 4).map((text, index) => h('li', { key: index }, text))))),
          h('div', { className: 'pf-dialog-foot' },
            h('div', { className: 'pf-disclaimer' }, t('scanDisclaimer')),
            h('div', { className: 'pf-dialog-actions' },
              h('button', { type: 'button', className: 'pf-button', onClick: onCancel }, t('cancel')),
              confirmButton))))
    }

    function FinderTab(props) {
      const t = props.t
      const install = props.install
      const openPackage = props.openPackage
      const [catalog, setCatalog] = useState(null)
      const [status, setStatus] = useState('loading')
      const [refreshing, setRefreshing] = useState(false)
      const [refreshError, setRefreshError] = useState(false)
      const [text, setText] = useState('')
      const [query, setQuery] = useState('')
      const [chipsOpen, setChipsOpen] = useState(false)
      const [limit, setLimit] = useState(PAGE_SIZE)
      const [category, setCategory] = useState('all')
      const [sort, setSort] = useState('hot')
      const [installed, setInstalled] = useState(null)
      const [installedError, setInstalledError] = useState(false)
      const [scan, setScan] = useState(null)

      async function load(refresh) {
        if (refresh) {
          setRefreshing(true)
          setRefreshError(false)
        } else {
          setStatus('loading')
        }
        try {
          const data = await readCatalog(refresh)
          setCatalog(data)
          setStatus('ready')
        } catch {
          if (refresh) setRefreshError(true)
          else setStatus('failed')
        } finally {
          if (refresh) setRefreshing(false)
        }
      }

      async function loadInstalled() {
        try {
          const data = await readInstalled()
          setInstalled(data)
          setInstalledError(false)
        } catch {
          setInstalledError(true)
        }
      }

      function scanEntry({ entry, version }) {
        setScan({ entry, version, status: 'scanning', result: null, error: null })
        void readScan(entry.name, version, entry.spec)
          .then(result => {
            setScan(current => current === null || current.entry.name !== entry.name
              ? current
              : { entry, version, status: 'ready', result, error: null })
          })
          .catch(error => {
            setScan(current => current === null || current.entry.name !== entry.name
              ? current
              : { ...current, status: 'failed', error: error instanceof Error ? error.message : String(error) })
          })
      }

      function confirmScan() {
        if (scan === null) return
        const { entry, version } = scan
        setScan(null)
        if (typeof install === 'function') {
          install({ spec: entry.spec ?? entry.name + '@' + version, title: entry.name, version })
          setTimeout(() => { void loadInstalled() }, 3000)
        }
      }

      useEffect(() => { void load(false) }, [])
      useEffect(() => { void loadInstalled() }, [])
      useEffect(() => {
        const timer = setTimeout(() => { setQuery(text) }, 150)
        return () => { clearTimeout(timer) }
      }, [text])

      const entries = useMemo(() => prepare(catalog?.plugins ?? []), [catalog])
      const tokens = useMemo(() => tokenize(query), [query])
      const categories = useMemo(() => {
        const counts = new Map()
        for (const entry of entries) {
          if (entry.category === undefined) continue
          counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1)
        }
        const ranked = [...counts.entries()].sort((left, right) => right[1] - left[1])
          .map(([id, count]) => ({ id, count }))
        if (category !== 'all' && !ranked.some(item => item.id === category)) {
          ranked.push({ id: category, count: counts.get(category) ?? 0 })
        }
        return ranked
      }, [entries, category])
      const sortKey = sort === 'hot' ? 'downloads' : sort === 'new' ? 'newest' : 'name'
      const results = useMemo(() => {
        const base = tokens.length === 0
          ? applyFilters(entries, { category, sort: sortKey })
          : searchEntries(entries, tokens)
        if (category === 'all' || tokens.length === 0) return base
        return base.filter(entry => entry.category === category)
      }, [entries, tokens, category, sortKey])
      useEffect(() => { setLimit(PAGE_SIZE) }, [query, entries, category, sort])

      const shown = results.slice(0, limit)
      const language = currentLanguage()

      return h('div', { className: 'pf-root' },
        h('style', null, CSS),
        h('div', { className: 'pf-toolbar' },
          h('label', { className: 'pf-search' },
            h(SearchIcon),
            h('input', {
              className: 'pf-input', type: 'text', value: text, spellCheck: false, autoComplete: 'off',
              placeholder: t('placeholder'), 'aria-label': t('placeholder'),
              onChange: event => { setText(event.target.value) },
            }),
            text === '' ? null : h('button', {
              type: 'button', className: 'pf-clear', 'aria-label': t('clear'),
              onClick: () => { setText('') },
            }, '×')),
          h('button', {
            type: 'button', className: 'pf-refresh', disabled: refreshing || status === 'loading',
            onClick: () => { void load(true) },
          }, refreshing ? t('refreshing') : t('refresh'))),
        h('div', { className: 'pf-filters' },
          h('div', { className: 'pf-chips', role: 'tablist', 'aria-label': t('sort'), 'data-expanded': chipsOpen ? 'true' : 'false' },
            h('button', {
              type: 'button', className: 'pf-chip', 'data-active': category === 'all' ? 'true' : 'false',
              onClick: () => { setCategory('all') },
            }, t('all')),
            categories.map(item => h('button', {
              key: item.id, type: 'button', className: 'pf-chip',
              'data-active': category === item.id ? 'true' : 'false',
              onClick: () => { setCategory(category === item.id ? 'all' : item.id) },
            }, categoryLabel(item.id, language) + ' ' + item.count))),
          h('button', {
            type: 'button', className: 'pf-more', 'aria-expanded': chipsOpen ? 'true' : 'false',
            onClick: () => { setChipsOpen(value => !value) },
          }, chipsOpen ? t('showLess') : t('more')),
          h('select', {
            className: 'pf-sort', value: sort, 'aria-label': t('sort'),
            onChange: event => { setSort(event.target.value) },
          },
            h('option', { value: 'hot' }, t('sortHot')),
            h('option', { value: 'new' }, t('sortNew')),
            h('option', { value: 'name' }, t('sortName')))),
        h('div', { className: 'pf-summary' },
          h('span', null, status === 'ready' ? t('count', { count: results.length }) : ''),
          installedError ? h('span', { className: 'pf-warn' }, t('installedFailed')) : null,
          refreshError ? h('span', { className: 'pf-warn' }, t('refreshFailed')) : null),
        status === 'loading'
          ? h('div', { className: 'pf-state', role: 'status' }, t('loading'))
          : status === 'failed'
            ? h('div', { className: 'pf-state', role: 'alert' },
                t('failed'),
                h('button', { type: 'button', className: 'pf-link', onClick: () => { void load(false) } }, t('retry')))
            : results.length === 0
              ? h('div', { className: 'pf-state' }, t('empty'))
              : h('div', { className: 'pf-list' },
                  shown.map(entry => h(FinderRow, {
                    key: entry.name, entry, install, onScan: scanEntry, onOpen: openPackage, installed, language, t,
                  }))),
        results.length > shown.length
          ? h('button', { type: 'button', className: 'pf-more', onClick: () => { setLimit(limit + PAGE_SIZE) } },
              `${t('more')} (${results.length - shown.length})`)
          : null,
        h('div', { className: 'pf-note' }, t('note')),
        h(ScanDialog, {
          key: scan === null ? 'closed' : scan.entry.name + '@' + scan.version,
          scan, t,
          onCancel: () => { setScan(null) },
          onConfirm: confirmScan,
        }))
    }

    return {
      /** Internal exports used by the package's Node-side checks. */
      __test: { prepare, tokenize, searchEntries, applyFilters, FinderTab, FinderRow, ScanDialog },
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'plugin-finder: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('plugins.tab', () => ctx.slots.register({
          name: 'plugins.tab',
          id: 'finder',
          order: 10,
          label: () => t('title'),
          locale: NS,
          inject: () => ({ t }),
        }, FinderTab))
      },
    }
  },
})
