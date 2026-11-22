import { describe, expect, it } from 'vitest'
import { hasRun, isCommon, passes, rules, strength, suggest } from './password'

describe('password rules', () => {
  it('turns away common passwords, however they are dressed up', () => {
    for (const p of ['password', 'Password2024!', 'P@ssw0rd!!', 'Qwerty123456#', 'iloveyou', 'Sunshine!2023', 'MyPassword-99', 'Roomtape2025!', 'Archly-2026!x']) {
      expect(isCommon(p), p).toBe(true)
    }
    expect(isCommon('Copper-Harbor-lantern47!')).toBe(false)
  })
  it('spots runs and repeats', () => {
    expect(hasRun('xxabcdxx')).toBe(true)
    expect(hasRun('zz9876zz')).toBe(true)
    expect(hasRun('Kp3#Lm9!')).toBe(false)
    expect(passes('Bluuue-Moon-77!x')).toBe(false) // uuu
  })
  it('needs length, both cases, a number and a symbol', () => {
    expect(passes('Short1!a')).toBe(false)
    expect(passes('alllowercase-words-9')).toBe(false)
    expect(passes('NoNumbersHere-ok')).toBe(false)
    expect(passes('NoSymbolsHere99x')).toBe(false)
    expect(passes('Velvet-Comet-river41?')).toBe(true)
  })
  it('keeps your email name out of it', () => {
    expect(passes('Priya-Garden-lamp42!', 'priya@example.com')).toBe(false)
    expect(rules('Priya-Garden-lamp42!', 'priya@example.com').find((r) => r.id === 'name')!.ok).toBe(false)
  })
  it('meter: empty, weak, strong', () => {
    expect(strength('')).toBe(0)
    expect(strength('abc')).toBe(1)
    expect(strength('Velvet-Comet-river41?')).toBe(4)
  })
  it('every suggestion passes every rule and they differ', () => {
    const s = new Set(Array.from({ length: 30 }, () => suggest('sam@example.com')))
    for (const p of s) expect(passes(p, 'sam@example.com'), p).toBe(true)
    expect(s.size).toBeGreaterThan(25)
  })
})
