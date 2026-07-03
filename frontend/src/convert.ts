import type { ParsedSession } from './session'

function b64urlJSON(value: any): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function epochSeconds(value: string): number {
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : Math.floor(Date.now() / 1000) + 90 * 24 * 3600
}

export function buildSyntheticIDToken(s: ParsedSession): string {
  const now = Math.floor(Date.now() / 1000)
  const auth: any = { chatgpt_account_id: s.accountId || s.chatgptAccountId }
  if (s.planType) auth.chatgpt_plan_type = s.planType
  if (s.userId) {
    auth.chatgpt_user_id = s.userId
    auth.user_id = s.userId
  }
  const payload: any = {
    iat: now,
    exp: epochSeconds(s.expires),
    email: s.email,
    'https://api.openai.com/auth': auth,
  }
  return `${b64urlJSON({ alg: 'none', typ: 'JWT', k12_driver_synthetic: true })}.${b64urlJSON(payload)}.synthetic`
}

export function buildSub2API(s: ParsedSession): any {
  const expiresAt = s.expires || new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString()
  const expiresIn = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000))
  const name = s.email.split('@')[0] || s.email
  return {
    exported_at: new Date().toISOString(),
    proxies: [],
    accounts: [
      {
        name,
        platform: 'openai',
        type: 'oauth',
        concurrency: 10,
        priority: 1,
        credentials: {
          access_token: s.accessToken,
          chatgpt_account_id: s.accountId || s.chatgptAccountId,
          chatgpt_user_id: s.userId,
          email: s.email,
          expires_at: expiresAt,
          expires_in: expiresIn,
          plan_type: s.planType,
        },
        extra: {
          email: s.email,
          email_key: s.email.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''),
          name,
          source: 'chatgpt_web_session',
          last_refresh: new Date().toISOString(),
        },
      },
    ],
  }
}

export function buildCPA(s: ParsedSession): any {
  const idToken = s.idToken || buildSyntheticIDToken(s)
  return {
    type: 'codex',
    account_id: s.accountId || s.chatgptAccountId,
    chatgpt_account_id: s.accountId || s.chatgptAccountId,
    email: s.email,
    name: s.email.split('@')[0] || s.email,
    plan_type: s.planType,
    chatgpt_plan_type: s.planType,
    id_token: idToken,
    id_token_synthetic: !s.idToken || undefined,
    access_token: s.accessToken,
    refresh_token: s.refreshToken || '',
    session_token: s.sessionToken || '',
    last_refresh: new Date().toISOString(),
    expired: s.expires || undefined,
    disabled: undefined,
  }
}

export function downloadJSON(filename: string, data: any) {
  const content = typeof data === 'string' ? data : JSON.stringify(data, null, 2)
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
