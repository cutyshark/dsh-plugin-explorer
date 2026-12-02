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
    /** Exact Fetch route the Host half serves. */
    const CATALOG_PATH = 'api/plugin-finder/catalog.json'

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
      note: '目录来自第三方社区索引（CC0），DSH 只校验格式、不验证内容；安装前请核对确认框中的来源。',
      downloads: '{count} 次下载',
      stars: '{count} 个 GitHub star',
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
      note: 'The catalog is a third-party community index (CC0). DSH checks its format, not its content; verify the source in the confirmation dialog before installing.',
      downloads: '{count} downloads',
      stars: '{count} GitHub stars',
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
      .pf-root { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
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
      .pf-side { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; padding-left: 4px; }
      .pf-stat { font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
      .pf-install {
        border: 0; border-radius: 8px; padding: 6px 14px; background: var(--dsw-alias-brand-primary);
        color: #ffffff; font: inherit; font-size: 12px; cursor: pointer;
      }
      .pf-install:hover { filter: brightness(1.08); }
      .pf-more {
        align-self: center; margin-top: 2px; padding: 7px 16px; border-radius: 9px;
        border: 1px solid var(--dsw-alias-border-l1); background: transparent;
        color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer;
      }
      .pf-more:hover { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
      .pf-note { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
      .pf-root :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      @media (max-width: 640px) {
        .pf-side { flex-direction: row; align-items: center; }
        .pf-stat { display: none; }
      }
    `

    function catalogUrl(refresh) {
      return new URL(CATALOG_PATH + (refresh ? '?refresh=1' : ''), document.baseURI)
    }

    async function readCatalog(refresh) {
      const response = await fetch(catalogUrl(refresh), { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) {
        let detail = ''
        try {
          const body = await response.json()
          if (body && typeof body.error === 'string') detail = body.error
        } catch {
          detail = ''
        }
        throw new Error(detail === '' ? `HTTP ${response.status}` : detail)
      }
      const data = await response.json()
      if (data === null || typeof data !== 'object' || !Array.isArray(data.plugins)) {
        throw new Error('invalid catalog document')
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
        if (typeof item.name !== 'string' || typeof item.version !== 'string') continue
        const description = item.description !== null && typeof item.description === 'object'
          ? { zh: item.description.zh, en: item.description.en }
          : typeof item.description === 'string' ? { en: item.description } : undefined
        const nameLower = item.name.toLowerCase()
        const ownerLower = typeof item.owner === 'string' ? item.owner.toLowerCase() : ''
        const categoryLower = typeof item.category === 'string' ? item.category.toLowerCase() : ''
        entries.push({
          name: item.name,
          version: item.version,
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

    const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })

    function SearchIcon() {
      return h('svg', {
        className: 'pf-search-icon', viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.5,
      }, h('circle', { cx: 7, cy: 7, r: 4.5 }), h('path', { d: 'M10.5 10.5 14 14', strokeLinecap: 'round' }))
    }

    function FinderRow(props) {
      const { entry, install, language, t } = props
      const [broken, setBroken] = useState(false)
      const description = entry.description?.[language] ?? entry.description?.en ?? entry.description?.zh
      const meta = [entry.owner, categoryLabel(entry.category, language)].filter(Boolean).join(' · ')
      const metric = entry.downloads > 0
        ? { text: compact.format(entry.downloads), title: t('downloads', { count: entry.downloads.toLocaleString() }) }
        : entry.stars > 0
          ? { text: `${compact.format(entry.stars)} ★`, title: t('stars', { count: entry.stars.toLocaleString() }) }
          : undefined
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
            h('span', { className: 'pf-version' }, 'v' + entry.version)),
          meta === '' ? null : h('div', { className: 'pf-meta' }, meta),
          description === undefined || description === '' ? null : h('p', { className: 'pf-desc', title: description }, description)),
        h('div', { className: 'pf-side' },
          metric === undefined ? null : h('span', { className: 'pf-stat', title: metric.title }, metric.text),
          h('button', {
            type: 'button', className: 'pf-install',
            onClick: () => { install({ spec: entry.name + '@' + entry.version, title: entry.name, version: entry.version }) },
          }, t('install'))))
    }

    function FinderTab(props) {
      const t = props.t
      const install = props.install
      const [catalog, setCatalog] = useState(null)
      const [status, setStatus] = useState('loading')
      const [refreshing, setRefreshing] = useState(false)
      const [refreshError, setRefreshError] = useState(false)
      const [text, setText] = useState('')
      const [query, setQuery] = useState('')
      const [limit, setLimit] = useState(PAGE_SIZE)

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

      useEffect(() => { void load(false) }, [])
      useEffect(() => {
        const timer = setTimeout(() => { setQuery(text) }, 150)
        return () => { clearTimeout(timer) }
      }, [text])

      const entries = useMemo(() => prepare(catalog?.plugins ?? []), [catalog])
      const tokens = useMemo(() => tokenize(query), [query])
      const results = useMemo(() => searchEntries(entries, tokens), [entries, tokens])
      useEffect(() => { setLimit(PAGE_SIZE) }, [query, entries])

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
        h('div', { className: 'pf-summary' },
          h('span', null, status === 'ready' ? t('count', { count: results.length }) : ''),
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
                    key: entry.name, entry, install, language, t,
                  }))),
        results.length > shown.length
          ? h('button', { type: 'button', className: 'pf-more', onClick: () => { setLimit(limit + PAGE_SIZE) } },
              `${t('more')} (${results.length - shown.length})`)
          : null,
        h('div', { className: 'pf-note' }, t('note')))
    }

    return {
      /** Internal exports used by the package's Node-side checks. */
      __test: { prepare, tokenize, searchEntries, FinderTab, FinderRow },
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
