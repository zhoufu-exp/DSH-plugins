/**
 * Browser half of the Mol* viewer bundle.
 *
 * Registers one right-Sidebar tab type (`kind` `molstar-viewer`) whose body
 * embeds the official Mol* Viewer, a guide card that opens it, and a composer
 * launcher that opens or reveals that tab. Everything the viewer shows comes
 * from the URL query parameters documented at
 * https://molstar.org/viewer-docs/query-parameters/.
 *
 * Plain lazy-CJS bundle: only `react` is resolved from the shell's module table,
 * and all copy is registered as this plugin's own locale namespace.
 */
window.__ModuleLoader__.load({
  id: 'dsh-molstar-viewer',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'molstarViewer'
    const PACKAGE_ID = 'dsh-molstar-viewer'
    const KIND = 'molstar-viewer'
    const VIEWER_BASE = 'https://molstar.org/viewer/'
    const STORAGE_KEY = 'dsh.molstar-viewer.v1'
    const MODES = ['pdb', 'afdb', 'url']
    const PDB_PATTERN = /^[0-9][a-z0-9]{3}$/i
    const AFDB_PATTERN = /^([a-z0-9]{6}|[a-z0-9]{10})$/i
    const URL_PATTERN = /^https?:\/\/\S+$/i
    const SLOW_MS = 15000
    const GIVE_UP_MS = 30000

    const EN = {
      openViewer: 'Open the molecular viewer',
      tabTitle: 'Molecular viewer',
      guideTitle: 'Molecular viewer',
      guideDescription: 'Inspect protein and molecular structures with Mol*',
      frameTitle: 'Mol* molecular viewer',
      modeLabel: 'Structure source',
      modePdb: 'PDB entry',
      modeAfdb: 'AlphaFold',
      modeUrl: 'File URL',
      idLabel: 'Structure identifier',
      placeholderPdb: '4-character PDB ID, e.g. 1crn',
      placeholderAfdb: 'UniProt accession, e.g. P69905',
      placeholderUrl: 'Publicly readable URL to a structure file',
      load: 'Load',
      reload: 'Reload',
      try: 'Try',
      openExternal: 'Open in Mol*',
      opensNewTab: 'Opens the same view in a new browser tab',
      loading: 'Loading the Mol* viewer…',
      slow: 'The Mol* viewer is taking a while to load.',
      failed: 'The Mol* viewer did not load.',
      empty: 'Enter a structure identifier.',
      invalidPdb: 'Enter a 4-character PDB ID such as 1crn.',
      invalidAfdb: 'Enter a 6- or 10-character UniProt accession such as P69905.',
      invalidUrl: 'Enter an http(s) URL to a structure file.',
    }

    const ZH = {
      openViewer: '打开分子查看器',
      tabTitle: '分子查看器',
      guideTitle: '分子查看器',
      guideDescription: '使用 Mol* 查看蛋白质与分子结构',
      frameTitle: 'Mol* 分子查看器',
      modeLabel: '结构来源',
      modePdb: 'PDB 编号',
      modeAfdb: 'AlphaFold',
      modeUrl: '结构文件网址',
      idLabel: '结构标识符',
      placeholderPdb: '4 位 PDB 编号，例如 1crn',
      placeholderAfdb: 'UniProt 编号，例如 P69905',
      placeholderUrl: '结构文件的公开可读网址',
      load: '加载',
      reload: '重新加载',
      try: '试试',
      openExternal: '在 Mol* 中打开',
      opensNewTab: '在新浏览器标签页中打开同一视图',
      loading: '正在加载 Mol* 查看器…',
      slow: 'Mol* 查看器加载较慢。',
      failed: 'Mol* 查看器未能加载。',
      empty: '请输入结构标识符。',
      invalidPdb: '请输入 4 位 PDB 编号，例如 1crn。',
      invalidAfdb: '请输入 6 位或 10 位 UniProt 编号，例如 P69905。',
      invalidUrl: '请输入结构文件的 http(s) 网址。',
    }

    const EXAMPLES = [
      { mode: 'pdb', value: '1crn', label: '1CRN' },
      { mode: 'pdb', value: '4hhb', label: '4HHB' },
      { mode: 'pdb', value: '6vxx', label: '6VXX' },
      { mode: 'pdb', value: '1m4x', label: '1M4X' },
      { mode: 'afdb', value: 'P69905', label: 'AFDB' },
    ]

    const CSS = [
      '.dsm-root{display:flex;flex-direction:column;height:100%;min-height:220px;background:var(--dsw-alias-bg-base);}',
      '.dsm-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.dsm-select,.dsm-input{height:26px;box-sizing:border-box;font:inherit;font-size:12px;line-height:1.2;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:0 8px;min-width:0;}',
      '.dsm-select{flex:0 0 auto;cursor:pointer;}',
      '.dsm-input{flex:1 1 130px;}',
      '.dsm-input::placeholder{color:var(--dsw-alias-label-secondary);}',
      '.dsm-select:focus-visible,.dsm-input:focus-visible{outline-offset:-1px;}',
      '.dsm-button{height:26px;padding:0 10px;font:inherit;font-size:12px;color:var(--dsw-alias-label-primary);background:transparent;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;cursor:pointer;}',
      '.dsm-button:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.dsm-button:focus-visible{outline-offset:1px;}',
      '.dsm-subbar{display:flex;align-items:center;gap:8px;padding:0 10px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.dsm-chips{display:flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0;overflow-x:auto;scrollbar-width:none;}',
      '.dsm-chips::-webkit-scrollbar{display:none;}',
      '.dsm-hint{flex:0 0 auto;font-size:12px;color:var(--dsw-alias-label-secondary);}',
      '.dsm-chip{height:24px;padding:0 9px;font:inherit;font-size:12px;flex:0 0 auto;color:var(--dsw-alias-label-secondary);background:transparent;border:1px solid var(--dsw-alias-border-l1);border-radius:28px;cursor:pointer;}',
      '.dsm-chip:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover);}',
      '.dsm-chip:focus-visible{outline-offset:1px;}',
      '.dsm-chip[disabled]{opacity:.55;cursor:default;}',
      '.dsm-link{flex:0 0 auto;font-size:12px;color:var(--dsw-alias-link);text-decoration:none;white-space:nowrap;}',
      '.dsm-link:hover{text-decoration:underline;}',
      '.dsm-link:focus-visible{outline-offset:2px;}',
      '.dsm-error-row{padding:0 10px 8px;}',
      '.dsm-error{font-size:12px;color:var(--dsw-alias-state-error-primary);}',
      '.dsm-notice{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;font-size:12px;color:var(--dsw-alias-label-secondary);border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.dsm-frame-wrap{position:relative;flex:1 1 auto;min-height:140px;}',
      '.dsm-frame{position:absolute;inset:0;width:100%;height:100%;border:0;background:var(--dsw-alias-bg-layer-1);}',
      '.dsm-status{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px;text-align:center;font-size:12px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-base);}',
      '.dsm-dot{width:10px;height:10px;border-radius:50%;background:var(--dsw-alias-state-business-primary);animation:dsm-pulse 1.2s ease-in-out infinite;}',
      '@keyframes dsm-pulse{0%,100%{opacity:.35;transform:scale(.9)}50%{opacity:1;transform:scale(1.1)}}',
      '@media (prefers-reduced-motion: reduce){.dsm-dot{animation:none}}',
      '.dsm-launch{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;}',
      '.dsm-launch:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}',
      '.dsm-launch:focus-visible{outline-offset:1px;}',
      '.dsm-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0;}',
    ].join('')

    /** Validate one structure reference, returning a dictionary key on failure. */
    function validate(mode, value) {
      if (value.length === 0) return 'empty'
      if (mode === 'pdb') return PDB_PATTERN.test(value) ? null : 'invalidPdb'
      if (mode === 'afdb') return AFDB_PATTERN.test(value) ? null : 'invalidAfdb'
      return URL_PATTERN.test(value) ? null : 'invalidUrl'
    }

    /** The Mol* format name for a URL whose file extension names one. */
    function structureFormat(value) {
      const path = value.split('?')[0].split('#')[0].toLowerCase()
      if (/\.(cif|mmcif)$/.test(path)) return 'mmcif'
      if (/\.(pdb|ent)$/.test(path)) return 'pdb'
      if (/\.gro$/.test(path)) return 'gro'
      if (/\.(sdf|mol)$/.test(path)) return 'sdf'
      if (/\.mol2$/.test(path)) return 'mol2'
      return undefined
    }

    /** Compose the Mol* Viewer URL for one loaded structure. */
    function buildUrl(mode, value) {
      const url = new URL(VIEWER_BASE)
      if (mode === 'pdb') {
        url.searchParams.set('pdb', value.toLowerCase())
      } else if (mode === 'afdb') {
        url.searchParams.set('afdb', value.toUpperCase())
      } else {
        url.searchParams.set('structure-url', value)
        const format = structureFormat(value)
        if (format !== undefined) url.searchParams.set('structure-url-format', format)
      }
      return url.toString()
    }

    function readPrefs() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw)
        if (!parsed || MODES.indexOf(parsed.mode) < 0) return null
        if (typeof parsed.value !== 'string' || validate(parsed.mode, parsed.value) !== null) return null
        return { mode: parsed.mode, value: parsed.value }
      } catch (error) {
        return null
      }
    }

    function writePrefs(prefs) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
      } catch (error) {
        // A browser that refuses storage still gets a working viewer.
      }
    }

    function initialView() {
      const prefs = readPrefs() || { mode: 'pdb', value: '1crn' }
      return { mode: prefs.mode, value: prefs.value, src: buildUrl(prefs.mode, prefs.value), revision: 1 }
    }

    /** The molecule glyph shared by the guide card and the composer launcher. */
    function MolGlyph(props) {
      const size = typeof props.size === 'number' ? props.size : 16
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          'aria-hidden': true,
          focusable: 'false',
          style: { display: 'block' },
        },
        h('path', {
          d: 'M12 14.4 6.1 8.7M12 14.4 17.9 8.7',
          stroke: '#8e9bb0',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          fill: 'none',
        }),
        h('circle', { cx: 12, cy: 15, r: 3.5, fill: '#3f7bd8' }),
        h('circle', { cx: 5.6, cy: 8.3, r: 2.5, fill: '#4f9f6e' }),
        h('circle', { cx: 18.4, cy: 8.3, r: 2.5, fill: '#c98a3f' }),
      )
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        const locale = ctx.get('locale')
        const tabs = ctx.get('sidebarRightTabs')
        const sidebarRight = ctx.get('sidebarRight')
        if (!locale || !tabs || !sidebarRight) return

        const t = locale.bind(NS)

        /** Re-render a component when the active language changes. */
        function useTranslate() {
          const [, bump] = React.useState(0)
          React.useEffect(() => locale.subscribe(() => bump(value => value + 1)), [])
          return locale.bind(NS)
        }

        /** Open the viewer, revealing the tab already open in this Session when there is one. */
        function openViewer() {
          try {
            const sessionId = sidebarRight.mounted?.getSnapshot?.()
            const open = sidebarRight.openTabs?.getSnapshot?.() || []
            const existing = sessionId === undefined
              ? undefined
              : open.find(tab => tab.sessionId === sessionId && tab.kind === KIND)
            if (existing !== undefined) {
              if (!sidebarRight.isExpanded()) sidebarRight.toggleExpanded()
              sidebarRight.focus(existing.tabId)
              return
            }
            sidebarRight.openTab(KIND)
          } catch (error) {
            console.error('[molstar-viewer] could not open the viewer tab:', error)
          }
        }

        /** Tab body: a host-native toolbar over the embedded Mol* Viewer. */
        function Body() {
          const translate = useTranslate()
          const [view, setView] = React.useState(initialView)
          const [draftMode, setDraftMode] = React.useState(view.mode)
          const [draftValue, setDraftValue] = React.useState(view.value)
          const [error, setError] = React.useState(null)
          const [loading, setLoading] = React.useState(true)
          const [slow, setSlow] = React.useState(false)
          const [gaveUp, setGaveUp] = React.useState(false)

          React.useEffect(() => {
            if (!loading) return undefined
            const timer = window.setTimeout(() => setSlow(true), SLOW_MS)
            return () => window.clearTimeout(timer)
          }, [loading, view.revision])

          React.useEffect(() => {
            if (!loading) return undefined
            const timer = window.setTimeout(() => setGaveUp(true), GIVE_UP_MS)
            return () => window.clearTimeout(timer)
          }, [loading, view.revision])

          function load(mode, rawValue) {
            const value = String(rawValue).trim()
            const problem = validate(mode, value)
            if (problem !== null) {
              setError(problem)
              return
            }
            setError(null)
            setDraftMode(mode)
            setDraftValue(value)
            setLoading(true)
            setSlow(false)
            setGaveUp(false)
            setView(previous => ({ mode, value, src: buildUrl(mode, value), revision: previous.revision + 1 }))
            writePrefs({ mode, value })
          }

          function reload() {
            setLoading(true)
            setSlow(false)
            setGaveUp(false)
            setView(previous => ({ mode: previous.mode, value: previous.value, src: previous.src, revision: previous.revision + 1 }))
          }

          function pickMode(mode) {
            setDraftMode(mode)
            setDraftValue('')
            setError(null)
          }

          const modeLabel = { pdb: translate('modePdb'), afdb: translate('modeAfdb'), url: translate('modeUrl') }
          const placeholder = { pdb: translate('placeholderPdb'), afdb: translate('placeholderAfdb'), url: translate('placeholderUrl') }
          const externalLink = (label, className) =>
            h(
              'a',
              { className, href: view.src, target: '_blank', rel: 'noreferrer noopener', title: translate('opensNewTab') },
              label,
            )

          return h(
            'div',
            { className: 'dsm-root' },
            h('style', { key: 'dsm-styles' }, CSS),
            h('span', { id: 'dsm-error', role: 'status', 'aria-live': 'polite', className: 'dsm-sr-only' }, error === null ? '' : translate(error)),
            h(
              'div',
              { className: 'dsm-toolbar' },
              h(
                'select',
                {
                  className: 'dsm-select',
                  value: draftMode,
                  'aria-label': translate('modeLabel'),
                  onChange: event => pickMode(event.target.value),
                },
                MODES.map(mode => h('option', { key: mode, value: mode }, modeLabel[mode])),
              ),
              h('input', {
                className: 'dsm-input',
                value: draftValue,
                type: 'text',
                spellCheck: false,
                autoComplete: 'off',
                'aria-label': translate('idLabel'),
                'aria-invalid': error !== null,
                'aria-describedby': 'dsm-error',
                placeholder: placeholder[draftMode],
                onChange: event => {
                  setDraftValue(event.target.value)
                  setError(null)
                },
                onKeyDown: event => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  load(draftMode, draftValue)
                },
              }),
              h(
                'button',
                { type: 'button', className: 'dsm-button', onClick: () => load(draftMode, draftValue) },
                translate('load'),
              ),
            ),
            h(
              'div',
              { className: 'dsm-subbar' },
              h(
                'div',
                { className: 'dsm-chips' },
                h('span', { className: 'dsm-hint' }, translate('try')),
                EXAMPLES.map(example =>
                  h(
                    'button',
                    {
                      key: example.label,
                      type: 'button',
                      className: 'dsm-chip',
                      disabled: loading && example.mode === view.mode && example.value.toLowerCase() === view.value.toLowerCase(),
                      onClick: () => load(example.mode, example.value),
                    },
                    example.label,
                  ),
                ),
              ),
              externalLink(translate('openExternal'), 'dsm-link'),
            ),
            error === null ? null : h('div', { className: 'dsm-error-row' }, h('span', { className: 'dsm-error', 'aria-hidden': true }, translate(error))),
            gaveUp && loading
              ? h(
                  'div',
                  { className: 'dsm-notice' },
                  h('span', null, translate('failed')),
                  h('button', { type: 'button', className: 'dsm-button', onClick: reload }, translate('reload')),
                  externalLink(translate('openExternal'), 'dsm-link'),
                )
              : null,
            h(
              'div',
              { className: 'dsm-frame-wrap' },
              h('iframe', {
                key: view.revision,
                className: 'dsm-frame',
                src: view.src,
                title: translate('frameTitle'),
                allow: 'fullscreen',
                referrerPolicy: 'no-referrer',
                onLoad: () => {
                  setLoading(false)
                  setSlow(false)
                  setGaveUp(false)
                },
              }),
              loading && !gaveUp
                ? h(
                    'div',
                    { className: 'dsm-status', 'aria-live': 'polite' },
                    h('span', { className: 'dsm-dot', 'aria-hidden': true }),
                    h('span', null, translate('loading')),
                    slow ? h('span', null, translate('slow')) : null,
                  )
                : null,
            ),
          )
        }

        /** Tab chip text, live with the active language instead of frozen at open time. */
        function Title() {
          const translate = useTranslate()
          return h('span', null, translate('tabTitle'))
        }

        /** Composer control: opens or reveals the viewer tab in the right Sidebar. */
        function Launcher() {
          const translate = useTranslate()
          return h(
            React.Fragment,
            null,
            h('style', { key: 'dsm-styles' }, CSS),
            h(
              'button',
              {
                type: 'button',
                className: 'dsm-launch',
                'aria-label': translate('openViewer'),
                title: translate('openViewer'),
                onClick: openViewer,
              },
              h(MolGlyph, { size: 16 }),
            ),
          )
        }

        ctx.effect(() => locale.register(NS, 'en', EN), 'molstar-viewer: English dictionary')
        ctx.effect(() => locale.register(NS, 'zh', ZH), 'molstar-viewer: Chinese dictionary')

        ctx.effect(
          () =>
            tabs.register({
              id: PACKAGE_ID,
              kind: KIND,
              keepMounted: true,
              title: () => t('tabTitle'),
              guide: [
                {
                  id: 'viewer',
                  order: 40,
                  title: () => t('guideTitle'),
                  description: () => t('guideDescription'),
                  icon: MolGlyph,
                },
              ],
            }),
          'molstar-viewer: tab type',
        )

        ctx.effect(
          () =>
            ctx.slots.inject('sidebar.right.pane.tab', () =>
              ctx.slots.register({ name: 'sidebar.right.pane.tab', key: PACKAGE_ID, locale: NS }, Body),
            ),
          'molstar-viewer: sidebar tab body',
        )

        ctx.effect(
          () =>
            ctx.slots.inject('sidebar.right.pane.tab.title', () =>
              ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: PACKAGE_ID }, Title),
            ),
          'molstar-viewer: sidebar tab title',
        )

        ctx.effect(
          () =>
            ctx.slots.inject('conversation.input.right', () =>
              ctx.slots.register(
                { name: 'conversation.input.right', id: 'molstar-launcher', order: 40, label: () => t('openViewer') },
                Launcher,
              ),
            ),
          'molstar-viewer: composer launcher',
        )
      },
    }
  },
})
