export type RegionResult = { ok: boolean; loc?: string; colo?: string; ip?: string; blocked?: boolean; error?: string }
export type JoinResult = { ok: boolean; success: boolean; workspace_id: string; http_status?: number; email?: string; plan_type?: string; error?: string; body_preview?: string; region?: RegionResult }

async function parse<T>(r: Response): Promise<T> {
  const text = await r.text()
  let data: any = {}
  try { data = text ? JSON.parse(text) : {} } catch { throw new Error(`HTTP ${r.status}`) }
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`)
  return data as T
}

export const api = {
  probeRegion: () => fetch('/api/probe-region').then((r) => parse<RegionResult>(r)),
  join: (sessionJSON: string, workspaceID: string) => fetch('/api/k12/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_json: sessionJSON, workspace_id: workspaceID }),
  }).then((r) => parse<JoinResult>(r)),
}
