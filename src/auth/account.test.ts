import { describe, expect, it } from 'vitest'
import type { User } from '@supabase/supabase-js'
import { account, safeNext, toSession } from './account'

const user = (meta: Record<string, unknown>, email = 'sam@example.com') => ({ id: 'u1', email, user_metadata: meta } as unknown as User)

describe('accounts', () => {
  it('a session is only a confirmed account of age', () => {
    expect(toSession(user({ age: 30 }))).toEqual({ id: 'u1', email: 'sam@example.com', age: 30 })
    expect(toSession(user({ age: 9 }))).toBeNull()
    expect(toSession(user({}))).toBeNull()
    expect(toSession(user({ age: '30x' }))).toBeNull()
    expect(toSession(null)).toBeNull()
  })
  it('turns away a bad email, a weak password and a child before asking the server', async () => {
    const pw = 'Velvet-Comet-river41?'
    await expect(account.signUp('not-an-email', pw, 30)).rejects.toThrow(/doesn’t look right/)
    await expect(account.signUp('a@example.com', 'password123', 30)).rejects.toThrow(/rule/)
    await expect(account.signUp('a@example.com', pw, 9)).rejects.toThrow(/13 or older/)
    await expect(account.setPassword(pw)).rejects.toThrow(/reset email/) // not logged in from a reset link
  })
  it('only ever goes back to a page of this site', () => {
    expect(safeNext('app.html')).toBe('app.html')
    expect(safeNext('/app.html?select=x')).toBe('app.html?select=x')
    expect(safeNext('https://evil.example/app.html')).toBe('app.html')
    expect(safeNext('//evil.example')).toBe('app.html')
    expect(safeNext('javascript:alert(1)')).toBe('app.html')
  })
})
