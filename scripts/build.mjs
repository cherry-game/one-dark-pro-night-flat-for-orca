// 从本机 VS Code 已安装的 One Dark Pro 扩展读取 "One Dark Pro Night Flat" 主题，
// 转换为 Orca 主题插件所需的 themes/*.json 与 terminal/*.json。
// 颜色映射、对比度修复与 tokenColors 压缩逻辑参考 stablyai/orca-plugins 的
// tools/import-vscode-theme。

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const THEME_LABEL = 'One Dark Pro Night Flat'
const THEME_ID = 'one-dark-pro-night-flat'

// ---------- 定位并读取本机 VS Code 主题 ----------

function findExtensionDir() {
  const fromEnv = process.env.VSCODE_EXTENSIONS_DIR
  if (fromEnv) {
    return fromEnv
  }
  const base = path.join(os.homedir(), '.vscode', 'extensions')
  const dirs = readdirSync(base)
    .filter((name) => /^zhuangtongfa\.material-theme-/.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  if (dirs.length === 0) {
    throw new Error(`在 ${base} 中未找到 zhuangtongfa.material-theme 扩展`)
  }
  return path.join(base, dirs[dirs.length - 1])
}

function readLocalTheme() {
  const extDir = findExtensionDir()
  const pkg = JSON.parse(readFileSync(path.join(extDir, 'package.json'), 'utf8'))
  const entry = (pkg.contributes?.themes ?? []).find((item) => item.label === THEME_LABEL)
  if (!entry) {
    throw new Error(`扩展 ${extDir} 未提供 ${THEME_LABEL} 主题`)
  }
  const themeFile = path.join(extDir, entry.path)
  const theme = JSON.parse(readFileSync(themeFile, 'utf8'))
  const type = String(entry.uiTheme ?? theme.type ?? 'dark')
  const base = ['light', 'hcLight', 'vs', 'hc-light'].includes(type) ? 'light' : 'dark'
  return { extDir, themeFile, version: pkg.version, base, colors: theme.colors ?? {}, tokenColors: theme.tokenColors ?? [] }
}

// ---------- 颜色工具 ----------

function parseHex(value) {
  if (typeof value !== 'string') {
    return null
  }
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value.trim())?.[1]
  if (!hex) {
    return null
  }
  const full = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join('') : hex
  const channel = (index) => Number.parseInt(full.slice(index, index + 2), 16)
  return [channel(0), channel(2), channel(4), full.length === 8 ? channel(6) / 255 : 1]
}

function toHex([r, g, b, a]) {
  const byte = (value) => Math.round(value).toString(16).padStart(2, '0')
  return `#${byte(r)}${byte(g)}${byte(b)}${a < 1 ? byte(a * 255) : ''}`
}

function flatten([r, g, b, a], under) {
  return [r * a + under[0] * (1 - a), g * a + under[1] * (1 - a), b * a + under[2] * (1 - a), 1]
}

function blend(color, toward, percent) {
  return flatten([toward[0], toward[1], toward[2], percent / 100], color)
}

function luminance([r, g, b]) {
  const channel = (value) => {
    const c = value / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrastRatio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

function readableColor(color, surface, min, toward) {
  const target = toward ?? (luminance(surface) > 0.4 ? [0, 0, 0, 1] : [255, 255, 255, 1])
  for (let percent = 0; percent <= 100; percent += 1) {
    const candidate = parseHex(toHex(blend(color, target, percent)))
    if (contrastRatio(candidate, surface) >= min) {
      return candidate
    }
  }
  return null
}

// ---------- Orca 1.4.320 主题 token 与映射 ----------

const APP_TOKENS = new Set([
  '--background', '--editor-surface', '--foreground', '--card', '--card-foreground',
  '--popover', '--popover-foreground', '--primary', '--primary-foreground', '--secondary',
  '--secondary-foreground', '--muted', '--muted-foreground', '--accent', '--accent-foreground',
  '--border', '--floating-border', '--menu-separator', '--input', '--ring', '--chart-1',
  '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--sidebar', '--sidebar-foreground',
  '--sidebar-primary', '--sidebar-primary-foreground', '--sidebar-accent',
  '--sidebar-accent-foreground', '--sidebar-border', '--sidebar-ring', '--worktree-sidebar',
  '--worktree-sidebar-foreground', '--worktree-sidebar-accent',
  '--worktree-sidebar-accent-foreground', '--worktree-sidebar-border',
  '--worktree-sidebar-section-divider', '--worktree-sidebar-ring', '--worktree-sidebar-active',
  '--worktree-sidebar-active-border', '--host-badge', '--host-badge-foreground', '--tab-bar',
  '--tab-active', '--tab-active-foreground', '--tab-active-indicator', '--tab-inactive',
  '--tab-inactive-foreground', '--split-divider', '--split-divider-hover', '--chat-user-message',
  '--chat-bold-foreground', '--chat-muted-foreground', '--chat-inline-code',
  '--chat-inline-code-foreground', '--chat-inline-code-border', '--chat-code-block',
  '--chat-selection', '--chat-selection-foreground', '--text-link', '--theme-accent-foreground',
  '--editor-selection', '--diff-added', '--diff-added-background', '--diff-added-emphasis',
  '--diff-added-gutter', '--diff-removed', '--diff-removed-background',
  '--diff-removed-emphasis', '--diff-removed-gutter', '--git-decoration-added',
  '--git-decoration-modified', '--git-decoration-deleted', '--git-decoration-renamed',
  '--git-decoration-untracked', '--git-decoration-copied', '--git-decoration-ignored'
])

const VSCODE_APP_THEME_COLORS = {
  '--background': ['editor.background'],
  '--editor-surface': ['editor.background'],
  '--foreground': ['editor.foreground', 'foreground'],
  '--card': ['editorGroupHeader.tabsBackground', 'panel.background'],
  '--popover': ['editorWidget.background', 'menu.background', 'quickInput.background'],
  '--popover-foreground': ['editorWidget.foreground', 'menu.foreground', 'quickInput.foreground'],
  '--primary': ['button.background'],
  '--primary-foreground': ['button.foreground'],
  '--secondary': ['button.secondaryBackground'],
  '--secondary-foreground': ['button.secondaryForeground'],
  '--muted': ['input.background'],
  '--muted-foreground': ['descriptionForeground', 'editorLineNumber.foreground'],
  '--accent': ['list.hoverBackground', 'list.inactiveSelectionBackground'],
  '--accent-foreground': ['list.hoverForeground'],
  '--border': ['panel.border', 'editorGroup.border', 'widget.border', 'contrastBorder'],
  '--input': ['input.border'],
  '--ring': ['focusBorder'],
  '--chart-1': ['charts.blue'],
  '--chart-2': ['charts.green'],
  '--chart-3': ['charts.yellow'],
  '--chart-4': ['charts.purple'],
  '--chart-5': ['charts.orange'],
  '--sidebar': ['sideBar.background'],
  '--sidebar-foreground': ['sideBar.foreground'],
  '--sidebar-border': ['sideBar.border'],
  '--worktree-sidebar-active': ['list.inactiveSelectionBackground'],
  '--worktree-sidebar-active-border': ['list.inactiveFocusOutline'],
  '--host-badge': ['badge.background'],
  '--host-badge-foreground': ['badge.foreground'],
  '--tab-bar': ['editorGroupHeader.tabsBackground'],
  '--tab-active': ['tab.activeBackground'],
  '--tab-active-foreground': ['tab.activeForeground'],
  '--tab-active-indicator': ['tab.activeBorderTop', 'tab.activeBorder'],
  '--tab-inactive': ['tab.inactiveBackground'],
  '--tab-inactive-foreground': ['tab.inactiveForeground'],
  '--split-divider': ['editorGroup.border'],
  '--split-divider-hover': ['sash.hoverBorder'],
  '--chat-user-message': ['chat.requestBackground'],
  '--chat-inline-code': ['textPreformat.background'],
  '--chat-inline-code-foreground': ['textPreformat.foreground'],
  '--chat-code-block': ['textCodeBlock.background'],
  '--text-link': ['textLink.foreground'],
  '--diff-added': ['gitDecoration.addedResourceForeground', 'editorGutter.addedBackground'],
  '--diff-added-background': ['diffEditor.insertedLineBackground', 'diffEditor.insertedTextBackground'],
  '--diff-added-emphasis': ['diffEditor.insertedTextBackground'],
  '--diff-added-gutter': ['diffEditorGutter.insertedLineBackground'],
  '--diff-removed': ['gitDecoration.deletedResourceForeground', 'editorGutter.deletedBackground'],
  '--diff-removed-background': ['diffEditor.removedLineBackground', 'diffEditor.removedTextBackground'],
  '--diff-removed-emphasis': ['diffEditor.removedTextBackground'],
  '--diff-removed-gutter': ['diffEditorGutter.removedLineBackground'],
  '--git-decoration-added': ['gitDecoration.addedResourceForeground'],
  '--git-decoration-modified': ['gitDecoration.modifiedResourceForeground'],
  '--git-decoration-deleted': ['gitDecoration.deletedResourceForeground'],
  '--git-decoration-renamed': ['gitDecoration.renamedResourceForeground'],
  '--git-decoration-untracked': ['gitDecoration.untrackedResourceForeground'],
  '--git-decoration-copied': ['gitDecoration.addedResourceForeground'],
  '--git-decoration-ignored': ['gitDecoration.ignoredResourceForeground']
}

const TRANSLUCENT_APP_THEME_TOKENS = {
  '--border': '--background',
  '--input': '--background',
  '--sidebar-border': '--sidebar',
  '--worktree-sidebar-active': '--worktree-sidebar',
  '--worktree-sidebar-active-border': '--worktree-sidebar',
  '--host-badge': '--worktree-sidebar',
  '--split-divider': '--background',
  '--split-divider-hover': '--background',
  '--chat-user-message': '--background',
  '--chat-inline-code': '--background',
  '--chat-code-block': '--background',
  '--diff-added-background': '--editor-surface',
  '--diff-added-emphasis': '--editor-surface',
  '--diff-added-gutter': '--editor-surface',
  '--diff-removed-background': '--editor-surface',
  '--diff-removed-emphasis': '--editor-surface',
  '--diff-removed-gutter': '--editor-surface'
}

const VSCODE_TERMINAL_COLORS = {
  background: ['terminal.background', 'panel.background', 'editor.background'],
  foreground: ['terminal.foreground', 'editor.foreground', 'foreground'],
  cursor: ['terminalCursor.foreground', 'editorCursor.foreground'],
  cursorAccent: ['terminalCursor.background'],
  selectionBackground: ['terminal.selectionBackground', 'editor.selectionBackground'],
  selectionForeground: ['terminal.selectionForeground'],
  black: ['terminal.ansiBlack'],
  red: ['terminal.ansiRed'],
  green: ['terminal.ansiGreen'],
  yellow: ['terminal.ansiYellow'],
  blue: ['terminal.ansiBlue'],
  magenta: ['terminal.ansiMagenta'],
  cyan: ['terminal.ansiCyan'],
  white: ['terminal.ansiWhite'],
  brightBlack: ['terminal.ansiBrightBlack'],
  brightRed: ['terminal.ansiBrightRed'],
  brightGreen: ['terminal.ansiBrightGreen'],
  brightYellow: ['terminal.ansiBrightYellow'],
  brightBlue: ['terminal.ansiBrightBlue'],
  brightMagenta: ['terminal.ansiBrightMagenta'],
  brightCyan: ['terminal.ansiBrightCyan'],
  brightWhite: ['terminal.ansiBrightWhite']
}

const TERMINAL_KEYS = Object.keys(VSCODE_TERMINAL_COLORS)

// Orca 对缺失 token 的派生规则（来自 Orca 1.4.320 app.asar）。
const DERIVED_TOKENS = {
  '--editor-surface': ['--background'],
  '--card': ['--background'],
  '--card-foreground': ['--foreground'],
  '--popover': ['--card', '--background'],
  '--popover-foreground': ['--card-foreground', '--foreground'],
  '--primary': ['--foreground'],
  '--primary-foreground': ['--background'],
  '--muted': ['--secondary'],
  '--secondary': ['--muted'],
  '--muted-foreground': { mixForeground: 70 },
  '--border': { mixForeground: 16 },
  '--floating-border': ['--border'],
  '--menu-separator': ['--border'],
  '--accent': { mixForeground: 12 },
  '--accent-foreground': ['--foreground'],
  '--secondary-foreground': ['--foreground'],
  '--input': ['--border'],
  '--ring': ['--primary'],
  '--sidebar': { mixForeground: 8 },
  '--sidebar-foreground': ['--foreground'],
  '--sidebar-primary': ['--primary'],
  '--sidebar-primary-foreground': ['--primary-foreground'],
  '--sidebar-accent': ['--accent'],
  '--sidebar-accent-foreground': ['--accent-foreground'],
  '--sidebar-border': ['--border'],
  '--sidebar-ring': ['--ring'],
  '--worktree-sidebar': ['--sidebar'],
  '--worktree-sidebar-foreground': ['--sidebar-foreground'],
  '--worktree-sidebar-accent': ['--sidebar-accent'],
  '--worktree-sidebar-accent-foreground': ['--sidebar-accent-foreground'],
  '--worktree-sidebar-border': ['--sidebar-border'],
  '--worktree-sidebar-ring': ['--sidebar-ring'],
  '--chart-1': ['--primary']
}

// ---------- 对比度校验与修复 ----------

const MIN_TEXT = 4.5
const MIN_STATUS = 3
const MIN_RING = 2
const MIN_SYNTAX = 3
const MIN_BORDER_ALPHA = 0.05
const BORDER_TOKENS = new Set([
  '--border', '--input', '--sidebar-border', '--worktree-sidebar-border',
  '--worktree-sidebar-active-border', '--split-divider', '--split-divider-hover'
])
const THEME_FILE_MAX_BYTES = 16 * 1024
const MAX_RULES = 512
const MAX_SCOPES_PER_RULE = 64
const MAX_SCOPE_LENGTH = 512
const FONT_STYLES = new Set(['italic', 'bold', 'underline', 'strikethrough'])

function readingOf(token) {
  if (token === '--foreground') {
    return { surfaces: ['--background', '--editor-surface'], min: MIN_TEXT }
  }
  if (token === '--muted-foreground') {
    return { surfaces: ['--background', '--editor-surface', '--muted'], min: MIN_TEXT }
  }
  if (token === '--tab-active-foreground') {
    return { surfaces: ['--tab-active', '--tab-inactive'], min: MIN_TEXT }
  }
  if (token === '--text-link') {
    return { surfaces: ['--editor-surface'], min: MIN_TEXT }
  }
  if (token.startsWith('--git-decoration-')) {
    return { surfaces: ['--sidebar'], min: MIN_STATUS }
  }
  if (token === '--tab-active-indicator') {
    return { surfaces: ['--tab-active'], min: MIN_RING }
  }
  if (token.endsWith('-ring')) {
    return { surfaces: [token === '--ring' ? '--background' : token.slice(0, -'-ring'.length)], min: MIN_RING }
  }
  if (token.endsWith('-foreground')) {
    return { surfaces: [token.slice(0, -'-foreground'.length)], min: MIN_TEXT }
  }
  return null
}

function painted(token, tokens, depth = 0) {
  const parsed = parseHex(tokens[token] ?? '')
  if (!parsed || parsed[3] === 1 || depth > 4) {
    return parsed
  }
  const under = TRANSLUCENT_APP_THEME_TOKENS[token] ?? '--background'
  const base = painted(under, tokens, depth + 1) ?? parseHex(tokens['--background'] ?? '')
  return base ? flatten(parsed, base) : null
}

function completeTokens(tokens) {
  const complete = { ...tokens }
  for (const [token, rule] of Object.entries(DERIVED_TOKENS)) {
    if (complete[token]) {
      continue
    }
    const derived =
      'mixForeground' in rule
        ? `color-mix(in srgb, ${complete['--foreground']} ${rule.mixForeground}%, ${complete['--background']})`
        : rule.map((source) => complete[source]).find(Boolean)
    if (derived) {
      complete[token] = derived
    }
  }
  return complete
}

// 模拟 Orca 的对比度检查：丢弃不可读的文字/表面组合。
function gateTokens(tokens) {
  const failed = new Set()
  for (const token of Object.keys(tokens)) {
    const reading = readingOf(token)
    const current = reading ? painted(token, tokens) : null
    if (!reading || !current) {
      continue
    }
    for (const surface of reading.surfaces) {
      const under = painted(surface, tokens)
      if (under && contrastRatio(current, under) < reading.min) {
        failed.add(token)
        failed.add(surface)
      }
    }
  }
  const kept = { ...tokens }
  for (const token of failed) {
    delete kept[token]
  }
  return kept
}

function readableFor(token, tokens) {
  const reading = readingOf(token)
  const current = painted(token, tokens)
  const surfaces = (reading?.surfaces ?? []).map((surface) => painted(surface, tokens)).filter(Boolean)
  if (!reading || !current || surfaces.length === 0) {
    return null
  }
  const away = luminance(surfaces[0]) > 0.4 ? [0, 0, 0, 1] : [255, 255, 255, 1]
  for (const toward of [away, [0, 0, 0, 1], [255, 255, 255, 1]]) {
    for (let percent = 0; percent <= 100; percent += 1) {
      const hex = toHex(blend(current, toward, percent))
      const written = parseHex(hex)
      if (surfaces.every((surface) => contrastRatio(written, surface) >= reading.min)) {
        return hex
      }
    }
  }
  return null
}

function textOn(surface) {
  return [...APP_TOKENS].filter((token) => readingOf(token)?.surfaces.includes(surface))
}

function keptByOrcaContrast(tokens, warnings, label) {
  let current = { ...tokens }
  for (let round = 0; round < 8; round += 1) {
    const complete = completeTokens(current)
    const safe = gateTokens(complete)
    const dropped = Object.keys(complete).filter((token) => !(token in safe))
    if (dropped.length === 0) {
      break
    }
    const view = { ...complete }
    const next = { ...current }
    for (const token of dropped) {
      const texts = readingOf(token) ? [token] : textOn(token)
      for (const text of texts.filter((name) => name in view)) {
        const fixed = readableFor(text, { ...view, ...next })
        if (fixed) {
          next[text] = fixed
        }
      }
      if (!readingOf(token) && texts.length === 0 && token in next) {
        delete next[token]
      }
    }
    if (JSON.stringify(next) === JSON.stringify(current)) {
      break
    }
    current = next
  }
  const remaining = Object.keys(completeTokens(current)).filter((token) => !(token in gateTokens(completeTokens(current))))
  if (remaining.length > 0) {
    warnings.push(`${label}: Orca 对比度检查仍会丢弃 ${remaining.join(', ')}`)
  }
  return current
}

// ---------- 主题 token 转换 ----------

function firstColor(colors, keys, token) {
  for (const key of keys) {
    const color = parseHex(colors[key])
    if (color && !(BORDER_TOKENS.has(token) && color[3] < MIN_BORDER_ALPHA)) {
      return color
    }
  }
  return null
}

function editorColors(theme) {
  const defaults = theme.base === 'light'
    ? { background: [255, 255, 255, 1], foreground: [0, 0, 0, 1] }
    : { background: [30, 30, 30, 1], foreground: [212, 212, 212, 1] }
  const background = flatten(firstColor(theme.colors, ['editor.background']) ?? defaults.background, defaults.background)
  const foreground = firstColor(theme.colors, ['editor.foreground', 'foreground']) ?? defaults.foreground
  return { background, foreground: flatten(foreground, background) }
}

function appTokens(theme, warnings) {
  const { background, foreground } = editorColors(theme)
  const colors = { ...theme.colors, 'editor.background': toHex(background), 'editor.foreground': toHex(foreground) }
  const tokens = {}
  const entries = Object.entries(VSCODE_APP_THEME_COLORS).filter(([token]) => APP_TOKENS.has(token))
  const isText = ([token]) => readingOf(token) !== null
  for (const [token, keys] of [...entries.filter((entry) => !isText(entry)), ...entries.filter(isText)]) {
    const color = firstColor(colors, keys, token)
    if (!color) {
      continue
    }
    const under =
      readingOf(token)?.surfaces.map((surface) => painted(surface, tokens)).find(Boolean) ?? background
    tokens[token] = toHex(token in TRANSLUCENT_APP_THEME_TOKENS ? color : flatten(color, under))
  }
  return keptByOrcaContrast(tokens, warnings, THEME_LABEL)
}

// ---------- tokenColors 压缩 ----------

function scopesOf(scope) {
  return (Array.isArray(scope) ? scope : [scope])
    .filter((entry) => typeof entry === 'string')
    .flatMap((entry) => entry.split(','))
    .map((entry) => entry.trim())
    .filter(Boolean)
}

function compactTokenColors(tokenColors, warnings, label, editor) {
  const byScope = new Map()
  let descendant = 0
  let lifted = 0
  for (const rule of tokenColors) {
    if (!rule || typeof rule !== 'object' || !rule.settings || typeof rule.settings !== 'object') {
      continue
    }
    let foreground = parseHex(rule.settings.foreground)
    if (foreground) {
      foreground = flatten(foreground, editor.background)
      if (contrastRatio(foreground, editor.background) < MIN_SYNTAX) {
        foreground = readableColor(foreground, editor.background, MIN_SYNTAX, editor.foreground)
        lifted += 1
      }
    }
    const fontStyle =
      typeof rule.settings.fontStyle === 'string'
        ? rule.settings.fontStyle.split(/\s+/).filter((style) => FONT_STYLES.has(style)).join(' ')
        : undefined
    if (!foreground && fontStyle === undefined) {
      continue
    }
    for (const scope of scopesOf(rule.scope)) {
      if (/\s/.test(scope)) {
        descendant += 1
      } else if (scope.length <= MAX_SCOPE_LENGTH) {
        byScope.set(scope, {
          ...byScope.get(scope),
          ...(foreground ? { foreground: toHex(foreground) } : {}),
          ...(fontStyle !== undefined ? { fontStyle } : {})
        })
      }
    }
  }
  if (descendant > 0) {
    warnings.push(`${label}: 丢弃了 ${descendant} 个 Orca 不支持的子孙作用域选择器`)
  }
  if (lifted > 0) {
    warnings.push(`${label}: 将 ${lifted} 个代码颜色提升到与编辑器对比度 3:1`)
  }
  const byStyle = new Map()
  for (const [scope, settings] of byScope) {
    const key = JSON.stringify([settings.foreground, settings.fontStyle])
    const group = byStyle.get(key) ?? { settings, scopes: [] }
    group.scopes.push(scope)
    byStyle.set(key, group)
  }
  return [...byStyle.values()].flatMap(({ settings, scopes }) => {
    const rules = []
    for (let index = 0; index < scopes.length; index += MAX_SCOPES_PER_RULE) {
      const chunk = scopes.slice(index, index + MAX_SCOPES_PER_RULE)
      rules.push({ scope: chunk.length === 1 ? chunk[0] : chunk, settings })
    }
    return rules
  })
}

function renderAppTheme(theme, tokens, warnings) {
  const editor = {
    background: parseHex(tokens['--editor-surface'] ?? tokens['--background']),
    foreground: parseHex(tokens['--foreground'])
  }
  const rules = compactTokenColors(theme.tokenColors, warnings, THEME_LABEL, editor)
  const render = (kept) => {
    const content = {
      schemaVersion: 1,
      base: theme.base,
      tokens,
      ...(kept ? { tokenColors: rules.slice(0, kept) } : {})
    }
    const pretty = `${JSON.stringify(content, null, 2)}\n`
    return Buffer.byteLength(pretty) <= THEME_FILE_MAX_BYTES ? pretty : `${JSON.stringify(content)}\n`
  }
  let low = 0
  let high = Math.min(rules.length, MAX_RULES)
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (Buffer.byteLength(render(middle)) <= THEME_FILE_MAX_BYTES) {
      low = middle
    } else {
      high = middle - 1
    }
  }
  if (low < rules.length) {
    warnings.push(`${THEME_LABEL}: 为满足 Orca 16 KiB 限制，保留 ${low}/${rules.length} 条语法着色规则`)
  }
  return render(low)
}

function renderTerminalTheme(theme) {
  const editor = editorColors(theme)
  const background = flatten(
    firstColor(theme.colors, VSCODE_TERMINAL_COLORS.background) ?? editor.background,
    editor.background
  )
  const fallbacks = { background, foreground: editor.foreground }
  const palette = {}
  for (const key of TERMINAL_KEYS) {
    const color = key === 'background'
      ? background
      : (firstColor(theme.colors, VSCODE_TERMINAL_COLORS[key]) ?? fallbacks[key])
    if (color) {
      palette[key] = toHex(flatten(color, background))
    }
  }
  return `${JSON.stringify({ schemaVersion: 1, mode: theme.base, terminal: palette }, null, 2)}\n`
}

// ---------- 主流程 ----------

const local = readLocalTheme()
const warnings = []
const tokens = appTokens({ ...local, base: local.base }, warnings)

// 正文使用比 editor.foreground 更亮的 One Dark Pro 活动文字色，聊天区看起来更接近 VS Code。
tokens['--foreground'] = '#d7dae0'
tokens['--chat-bold-foreground'] = tokens['--foreground']
// Orca 默认会把聊天弱化文字向聊天画布混色，显式对齐为 muted-foreground。
tokens['--chat-muted-foreground'] = tokens['--muted-foreground']

// Orca 在 dark 主题下会把聊天画布派生为
// color-mix(in srgb, var(--foreground) 5%, var(--background))。
// 反推一个更深的 --background，让聊天画布精确等于 VS Code Night Flat 的 #16191d，
// 同时保持 --editor-surface 为 #16191d。
function compensateChatCanvas(tokens) {
  const target = parseHex(tokens['--editor-surface'] ?? tokens['--background'])
  const foreground = parseHex(tokens['--foreground'])
  if (!target || !foreground) {
    return tokens
  }
  const base = [0, 1, 2].map((channel) => {
    for (let candidate = 0; candidate <= 255; candidate += 1) {
      const mixed = Math.round(foreground[channel] * 0.05 + candidate * 0.95)
      if (mixed === Math.round(target[channel])) {
        return candidate
      }
    }
    return Math.max(0, Math.round((target[channel] - foreground[channel] * 0.05) / 0.95))
  })
  return {
    ...tokens,
    '--background': toHex([...base, 1]),
    '--editor-surface': toHex(target)
  }
}

const themeText = renderAppTheme(local, compensateChatCanvas(tokens), warnings)
const terminalText = renderTerminalTheme({ ...local, base: local.base })

mkdirSync(path.join(ROOT, 'themes'), { recursive: true })
mkdirSync(path.join(ROOT, 'terminal'), { recursive: true })
writeFileSync(path.join(ROOT, 'themes', `${THEME_ID}.json`), themeText)
writeFileSync(path.join(ROOT, 'terminal', `${THEME_ID}.json`), terminalText)

console.log(`源主题: ${local.themeFile} (v${local.version})`)
console.log(`Orca token: ${Object.keys(tokens).length} 个`)
console.log(`主题文件: ${Buffer.byteLength(themeText)} 字节`)
for (const warning of warnings) {
  console.warn(`警告: ${warning}`)
}
