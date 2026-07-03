import { useEffect, useMemo, useState } from 'react'
import { api, type JoinResult, type RegionResult } from './api'
import { buildCPA, buildSub2API, downloadJSON } from './convert'
import { parseSessionJSON } from './session'

type Mode = 'join' | 'sub2' | 'cpa'
type ResultTone = 'ok' | 'err' | ''

function planBadge(plan: string) {
  const p = plan.toLowerCase()
  if (p === 'k12') return { label: '教育 K12', cls: 'badge badge-teacher' }
  if (p === 'free') return { label: 'FREE', cls: 'badge badge-free' }
  if (p === 'plus') return { label: 'PLUS', cls: 'badge badge-plus' }
  if (p === 'team') return { label: 'TEAM', cls: 'badge badge-team' }
  return { label: p ? p.toUpperCase() : 'UNKNOWN', cls: 'badge badge-muted' }
}

function safeName(email: string, mode: string) {
  const base = (email || 'account').replace(/[^a-zA-Z0-9_.@-]/g, '_')
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return `${mode}_${base}_${ts}.json`
}

function readJSONList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key)
    const v = raw ? JSON.parse(raw) : []
    return Array.isArray(v) ? v.map(String).filter(Boolean) : []
  } catch {
    return []
  }
}

function uniq(list: string[]) {
  return Array.from(new Set(list.map((s) => s.trim()).filter(Boolean)))
}

function WorkspaceSelector({ pool, selected, onPoolChange, onSelectedChange }: {
  pool: string[]
  selected: string[]
  onPoolChange: (v: string[]) => void
  onSelectedChange: (v: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [newUUID, setNewUUID] = useState('')

  function addUUID() {
    const id = newUUID.trim()
    if (!id) return
    const next = uniq([...pool, id])
    onPoolChange(next)
    setNewUUID('')
  }

  function removeUUID(id: string) {
    if (!window.confirm(`确认从 UUID 池删除 ${id}？`)) return
    onPoolChange(pool.filter((x) => x !== id))
    onSelectedChange(selected.filter((x) => x !== id))
  }

  function toggle(id: string) {
    const set = new Set(selected)
    if (set.has(id)) set.delete(id)
    else set.add(id)
    onSelectedChange(Array.from(set).filter((x) => pool.includes(x)))
  }

  return <div className="uuid-selector">
    <button type="button" className="selector-trigger" onClick={() => setOpen((v) => !v)}>
      <span>{selected.length === 0 ? <span className="placeholder">选择 UUID（不选 = 用全池）...</span> : `${selected.length} 个 UUID 已选`}</span>
      <span className={open ? 'chevron open' : 'chevron'}>⌄</span>
    </button>

    {selected.length > 0 && <div className="selected-tags">
      {selected.map((id) => <span key={id} className="selected-tag">
        {id}
        <button type="button" onClick={() => onSelectedChange(selected.filter((x) => x !== id))}>×</button>
      </span>)}
    </div>}

    {open && <div className="selector-panel">
      <div className="selector-add">
        <input value={newUUID} onChange={(e) => setNewUUID(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addUUID() } }} placeholder="workspace uuid" />
        <button type="button" onClick={addUUID}>添加</button>
      </div>

      <div className="selector-list">
        <button type="button" className="select-all" onClick={() => onSelectedChange(selected.length === pool.length && pool.length > 0 ? [] : [...pool])}>
          {selected.length === pool.length && pool.length > 0 ? '清空全部' : `全选 (${pool.length} 个)`}
        </button>
        {pool.length === 0 ? <div className="selector-empty">UUID 池为空，请在上方添加</div> : pool.map((id) => <div key={id} className="selector-item">
          <label>
            <input type="checkbox" checked={selected.includes(id)} onChange={() => toggle(id)} />
            <span>{id}</span>
          </label>
          <button type="button" title="从 UUID 池删除" onClick={() => removeUUID(id)}>删除</button>
        </div>)}
      </div>
    </div>}
  </div>
}

function RegionBar({ region, loading, onRefresh, joinBlocked }: { region: RegionResult | null; loading: boolean; onRefresh: () => void; joinBlocked: boolean }) {
  return <div className="region-box">
    <div className="region-line">
      <span className="muted">探测出口：</span>
      {!region ? <span className="muted">{loading ? '检测中...' : '未检测'}</span> :
        <span className={region.ok && !region.blocked ? 'region-pill ok' : 'region-pill bad'}>
          {region.ok ? `${region.blocked ? '⚠ ' : '✓ '}${region.loc || '?'} (${region.colo || '?'})${region.ip ? ` · ${region.ip}` : ''}` : `✗ 检测失败：${region.error || '未知错误'}`}
        </span>}
      <button className="link-btn" type="button" onClick={onRefresh} disabled={loading}>↻ 重新检测</button>
    </div>
    {joinBlocked && <p className="region-warning">当前出口未通过检测，禁止发送 Join。</p>}
  </div>
}

export default function App() {
  const [sessionText, setSessionTextRaw] = useState(() => localStorage.getItem('k12_driver_session_json') || '')
  const [uuidPool, setUUIDPoolRaw] = useState(() => {
    const pool = readJSONList('k12_driver_workspace_pool')
    const legacy = (localStorage.getItem('k12_driver_workspace_id') || '').trim()
    return pool.length || !legacy ? pool : [legacy]
  })
  const [selectedUUIDs, setSelectedUUIDsRaw] = useState(() => readJSONList('k12_driver_workspace_selected'))
  const [mode, setMode] = useState<Mode>('join')
  const [region, setRegion] = useState<RegionResult | null>(null)
  const [regionLoading, setRegionLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [resultTone, setResultTone] = useState<ResultTone>('')
  const [resultPlanType, setResultPlanType] = useState<string | null>(null)
  const [downloadPayload, setDownloadPayload] = useState<{ filename: string; data: any } | null>(null)

  const parsed = useMemo(() => parseSessionJSON(sessionText), [sessionText])
  const joinTargets = useMemo(() => selectedUUIDs.length > 0 ? selectedUUIDs : uuidPool, [selectedUUIDs, uuidPool])
  const canJoin = parsed.ok && parsed.planType === 'free'
  const canConvert = parsed.ok && parsed.planType === 'k12'
  const parsedBadge = parsed.planType ? planBadge(parsed.planType) : null
  const resultBadge = resultPlanType ? planBadge(resultPlanType) : null

  const modeHint = !sessionText.trim() ? '请先粘贴 Session JSON'
    : !parsed.ok ? parsed.error || 'Session JSON 无效'
    : parsed.planType === 'free' ? '已识别为 FREE：只允许发送 K12 join 请求'
    : parsed.planType === 'k12' ? '已识别为教育 K12：只允许转 Sub2API / CPA'
    : `已识别为 ${parsed.planType.toUpperCase()}：当前页面仅支持 FREE 发送 Join 或 K12 转格式`

  function setSessionText(v: string) {
    setSessionTextRaw(v)
    localStorage.setItem('k12_driver_session_json', v)
    clearResult()
  }

  function setUUIDPool(v: string[]) {
    const next = uniq(v)
    setUUIDPoolRaw(next)
    localStorage.setItem('k12_driver_workspace_pool', JSON.stringify(next))
    setSelectedUUIDsRaw((prev) => {
      const filtered = prev.filter((id) => next.includes(id))
      localStorage.setItem('k12_driver_workspace_selected', JSON.stringify(filtered))
      return filtered
    })
    clearResult()
  }

  function setSelectedUUIDs(v: string[]) {
    const next = uniq(v).filter((id) => uuidPool.includes(id))
    setSelectedUUIDsRaw(next)
    localStorage.setItem('k12_driver_workspace_selected', JSON.stringify(next))
    clearResult()
  }

  function clearResult() {
    setResult(null)
    setResultTone('')
    setResultPlanType(null)
    setDownloadPayload(null)
  }

  async function refreshRegion(force = false) {
    if (!force && region) return region
    setRegionLoading(true)
    try {
      const r = await api.probeRegion()
      setRegion(r)
      return r
    } finally {
      setRegionLoading(false)
    }
  }

  useEffect(() => { refreshRegion(true).catch(() => {}) }, [])
  useEffect(() => {
    if (canJoin && mode !== 'join') setMode('join')
    if (canConvert && mode === 'join') setMode('sub2')
  }, [canJoin, canConvert, mode])

  function showError(msg: string) {
    setResult(msg)
    setResultTone('err')
    setResultPlanType(null)
    setDownloadPayload(null)
  }

  async function handleJoin() {
    const trimmed = sessionText.trim()
    if (!trimmed) return showError('请粘贴 session JSON')
    if (!canJoin) return showError(modeHint)
    if (joinTargets.length === 0) return showError('UUID 池为空，请先添加 Workspace UUID')

    const rg = await refreshRegion(false)
    if (!rg.ok || rg.blocked) {
      const msg = rg.ok
        ? `当前出口 ${rg.loc || '?'} (${rg.colo || '?'}) · ${rg.ip || '未知IP'} 不满足发送要求`
        : `出口检测失败：${rg.error || '未知错误'}`
      return showError(`${msg}\n\n已阻止 K12 join 请求，请切换代理后点击“重新检测”。`)
    }

    setBusy(true)
    clearResult()
    try {
      const results: JoinResult[] = []
      for (const ws of joinTargets) {
        results.push(await api.join(trimmed, ws))
      }
      showJoinBatch(results)
    } catch (e: any) {
      showError(e.message || 'join 请求失败')
    } finally {
      setBusy(false)
    }
  }

  function handleConvert(m: 'sub2' | 'cpa') {
    const trimmed = sessionText.trim()
    if (!trimmed) return showError('请粘贴 session JSON')
    if (!canConvert) return showError(modeHint)

    const data = m === 'sub2' ? buildSub2API(parsed) : buildCPA(parsed)
    const text = JSON.stringify(data, null, 2)
    setResult(text)
    setResultTone('ok')
    setResultPlanType(parsed.planType)
    setDownloadPayload({ filename: safeName(parsed.email, m), data })
    navigator.clipboard?.writeText(text).catch(() => {})
  }

  function showJoinBatch(results: JoinResult[]) {
    const ok = results.filter((r) => r.success).length
    const lines = [`Join 完成：成功 ${ok} / ${results.length}`, `邮箱: ${results[0]?.email || parsed.email}`, `plan_type: ${results[0]?.plan_type || parsed.planType}`]
    for (const r of results) {
      lines.push('', `Workspace UUID: ${r.workspace_id}`, `Join: ${r.success ? '成功' : '失败'}`, `HTTP: ${r.http_status || '-'}`)
      if (r.error) lines.push(`错误: ${r.error}`)
      if (r.body_preview) lines.push(`响应: ${r.body_preview}`)
    }
    setResult(lines.join('\n'))
    setResultTone(ok === results.length ? 'ok' : 'err')
    setResultPlanType(null)
  }

  const sendBlocked = mode === 'join' && joinTargets.length > 0 && (regionLoading || !region?.ok || !!region?.blocked)
  const actionBlockedByPlan = mode === 'join' ? !canJoin : !canConvert
  const actionLabel = mode === 'join' ? `发送 Join${joinTargets.length ? `（${joinTargets.length} 个）` : ''}` : mode === 'cpa' ? '转换 CPA' : '转换 Sub2API'
  const resultTitle = mode === 'join' ? '结果 — Join' : mode === 'cpa' ? '结果 — CPA' : '结果 — Sub2API'

  return <main className="app-shell">
    <header className="page-header">
      <div>
        <div className="eyebrow">K12</div>
        <h1>K12 操作</h1>
        <p>粘贴 ChatGPT <code>/api/auth/session</code> JSON；FREE 发送 K12 join，教育 K12 转 Sub2API / CPA。不同的 K12 空间对应不同的 K12 身份，额度彼此独立。</p>
        <div className="quick-links">
          <a href="https://github.com/jz-zzzz/k12-driver" target="_blank" rel="noreferrer">项目仓库</a>
          <a href="https://chatgpt.com/api/auth/session" target="_blank" rel="noreferrer">获取 Session JSON</a>
        </div>
      </div>
      <div className="header-tags"><span>本机后端请求</span><span>转换纯前端</span><span>不写数据库</span></div>
    </header>

    <section className="main-grid">
      <div className="stack">
        <section className="card input-card">
          <div className="card-header">
            <h2>K12 操作</h2>
            <p>维护 Workspace UUID 池，粘贴 Session JSON，可对选中 UUID 发送 Join；不选 UUID 时默认使用全池。不同 K12 空间会生成不同教育 K12 身份，额度独立。</p>
          </div>

          <div className="card-content">
            <div className="tutorial-box">
              <div className="tutorial-title">最简流程</div>
              <ol>
                <li>复制个人账号的 Session JSON，粘贴进来，发送 Join。</li>
                <li>刷新 ChatGPT，切换至对应 K12 空间。</li>
                <li>再次打开或直接刷新 Session 页面，复制新的 Session JSON，再粘贴进来转换。</li>
              </ol>
            </div>

            <RegionBar region={region} loading={regionLoading} onRefresh={() => refreshRegion(true)} joinBlocked={sendBlocked} />

            <div className="field">
              <label>Workspace UUID（多选，留空用全池）</label>
              <WorkspaceSelector pool={uuidPool} selected={selectedUUIDs} onPoolChange={setUUIDPool} onSelectedChange={setSelectedUUIDs} />
              <p className="help">UUID 池保存到本机浏览器 localStorage；当前将使用 {joinTargets.length} 个 UUID。</p>
            </div>

            <div className="field session-field">
              <div className="field-title">
                <label>Session JSON</label>
                <span className="outline-badge">{sessionText.trim() ? `${sessionText.trim().length} 字符` : '空'}</span>
              </div>
              <p className="help session-help">
                打开 <a href="https://chatgpt.com/api/auth/session" target="_blank" rel="noreferrer">https://chatgpt.com/api/auth/session</a>，复制完整 JSON（含 accessToken、user、account 等字段）。
              </p>
              <textarea
                className="session-textarea"
                value={sessionText}
                onChange={(e) => setSessionText(e.target.value)}
                placeholder="粘贴完整的 session JSON（含 accessToken, user, account 等字段）..."
                rows={8}
              />
              <div className={`parse-box ${parsed.ok ? 'ok' : 'warn'}`}>
                <div className="parse-line">
                  <span className="muted">预解析：</span>
                  {parsed.ok && parsedBadge ? <span className={parsedBadge.cls}>{parsedBadge.label}</span> : null}
                  {parsed.email ? <span className="mono muted-strong">{parsed.email}</span> : null}
                </div>
                <p>{modeHint}</p>
              </div>
            </div>

            <div className="tabs" role="tablist" aria-label="K12 操作模式">
              <button type="button" className={mode === 'join' ? 'active' : ''} disabled={!canJoin} onClick={() => { setMode('join'); clearResult() }}>发送 Join</button>
              <button type="button" className={mode === 'sub2' ? 'active' : ''} disabled={!canConvert} onClick={() => { setMode('sub2'); clearResult() }}>转Sub2</button>
              <button type="button" className={mode === 'cpa' ? 'active' : ''} disabled={!canConvert} onClick={() => { setMode('cpa'); clearResult() }}>转CPA</button>
            </div>
          </div>

          <div className="card-footer">
            <button className="primary-btn" type="button" onClick={mode === 'join' ? handleJoin : () => handleConvert(mode)} disabled={busy || sendBlocked || actionBlockedByPlan}>
              {busy ? '处理中...' : regionLoading && mode === 'join' && joinTargets.length > 0 ? '检测出口中...' : actionBlockedByPlan ? '当前 Session 不支持此操作' : actionLabel}
            </button>
            <button className="secondary-btn" type="button" onClick={clearResult}>清空结果</button>
          </div>
        </section>
      </div>

      <section className="card result-card">
        <div className="card-header">
          <h2>{resultTitle}</h2>
        </div>
        <div className="card-content result-content">
          {resultBadge && <div className="identity-card">
            <div>转换结果身份</div>
            <div className="identity-line"><b>{resultBadge.label}</b><span>"plan_type": "{resultPlanType}"</span></div>
          </div>}
          {downloadPayload && <div className="download-row">
            <span title={downloadPayload.filename}>{downloadPayload.filename}</span>
            <button type="button" onClick={() => downloadJSON(downloadPayload.filename, downloadPayload.data)}>下载 JSON</button>
          </div>}
          {result ? <pre className={resultTone === 'err' ? 'err' : resultTone === 'ok' ? 'ok' : ''}>{result}</pre> : <p className="empty-state">暂无结果。完成操作后会在这里显示响应或生成的 JSON。</p>}
        </div>
      </section>
    </section>
  </main>
}
