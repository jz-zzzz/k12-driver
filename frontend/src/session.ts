export type ParsedSession = {
  ok: boolean
  email: string
  accessToken: string
  sessionToken: string
  refreshToken: string
  idToken: string
  accountId: string
  chatgptAccountId: string
  userId: string
  planType: string
  expires: string
  error?: string
  raw?: any
}

export function decodeJWTPayload(token: string): any {
  try {
    const payload = token.split('.')[1]
    if (!payload) return {}
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return {}
  }
}

function first(...vals: any[]): string {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return ''
}

export function parseSessionJSON(input: string): ParsedSession {
  const rawText = input.trim()
  if (!rawText) return { ok: false, email: '', accessToken: '', sessionToken: '', refreshToken: '', idToken: '', accountId: '', chatgptAccountId: '', userId: '', planType: '', expires: '', error: '未粘贴 Session JSON' }
  let doc: any
  try {
    doc = JSON.parse(rawText)
  } catch (e: any) {
    return { ok: false, email: '', accessToken: '', sessionToken: '', refreshToken: '', idToken: '', accountId: '', chatgptAccountId: '', userId: '', planType: '', expires: '', error: 'JSON 解析失败：' + (e?.message || '格式错误') }
  }
  const accessToken = first(doc.accessToken, doc.access_token, doc.tokens?.accessToken, doc.tokens?.access_token, doc.credentials?.accessToken, doc.credentials?.access_token)
  const payload = decodeJWTPayload(accessToken)
  const auth = payload?.['https://api.openai.com/auth'] || {}
  const profile = payload?.['https://api.openai.com/profile'] || {}
  const email = first(doc.user?.email, doc.email, doc.credentials?.email, profile.email, payload.email)
  const accountId = first(doc.account?.id, doc.account_id, doc.chatgpt_account_id, doc.credentials?.chatgpt_account_id, auth.chatgpt_account_id, auth.account_id)
  const chatgptAccountId = first(doc.chatgpt_account_id, doc.credentials?.chatgpt_account_id, auth.chatgpt_account_id, accountId)
  const userId = first(doc.user?.id, doc.user_id, auth.chatgpt_user_id, auth.user_id)
  const planType = first(doc.account?.planType, doc.account?.plan_type, doc.planType, doc.plan_type, doc.credentials?.plan_type, auth.chatgpt_plan_type).toLowerCase()
  const sessionToken = first(doc.sessionToken, doc.session_token, doc.tokens?.sessionToken, doc.credentials?.session_token)
  const refreshToken = first(doc.refreshToken, doc.refresh_token, doc.tokens?.refreshToken, doc.credentials?.refresh_token)
  const idToken = first(doc.idToken, doc.id_token, doc.tokens?.idToken, doc.credentials?.id_token)
  let expires = first(doc.expires, doc.expiresAt, doc.expires_at, doc.expired)
  if (!expires && payload.exp) expires = new Date(Number(payload.exp) * 1000).toISOString()
  if (!accessToken) return { ok: false, email, accessToken, sessionToken, refreshToken, idToken, accountId, chatgptAccountId, userId, planType, expires, raw: doc, error: '缺少 accessToken' }
  if (!email) return { ok: false, email, accessToken, sessionToken, refreshToken, idToken, accountId, chatgptAccountId, userId, planType, expires, raw: doc, error: '缺少 user.email' }
  if (!planType) return { ok: false, email, accessToken, sessionToken, refreshToken, idToken, accountId, chatgptAccountId, userId, planType, expires, raw: doc, error: '未识别到 plan_type' }
  return { ok: true, email, accessToken, sessionToken, refreshToken, idToken, accountId, chatgptAccountId, userId, planType, expires, raw: doc }
}
