// Password rules for new accounts: long, mixed, and never a common or guessable password.

// The most used passwords and the words they are built on. Checked after undoing look-alike swaps
// (p@ssw0rd → password) and dropping the digits and symbols people tack on (Password2024! → password).
const COMMON = new Set(`
123456 123456789 12345678 12345 1234567 1234567890 123123 111111 000000 654321 666666 121212 112233 123321
password password1 passw0rd qwerty qwertyuiop qwerty123 asdfgh asdfghjkl zxcvbnm 1q2w3e4r 1qaz2wsx zaq12wsx
abc123 abcdef abcd1234 iloveyou letmein welcome admin administrator login master monkey dragon sunshine
princess football baseball basketball soccer hockey superman batman spiderman starwars pokemon minecraft
shadow michael jennifer jordan hunter killer trustno1 whatever freedom charlie aa123456 donald computer
cheese summer winter spring autumn flower hello hello123 secret secret123 lovely loveme mustang access
ashley bailey buster daniel harley hannah thomas tigger ranger robert soccer1 jessica pepper ginger
matrix maggie amanda andrew joshua george banana orange purple yellow silver golden diamond butterfly
chocolate cookie chicken coffee pizza samsung google apple iphone android microsoft facebook instagram
twitter youtube netflix family friend friends forever blessed jesus angel angels mother father sister
brother baby babygirl cutie sweetie honey loving lover passion naruto liverpool chelsea arsenal barcelona
madrid juventus london paris berlin tokyo singapore india america canada qazwsx test test123 testing
guest user default changeme temp temp123 pass pass123 pass1234 mypassword newpassword oldpassword
roomtape archly archie planner room house home myhome mypass qwer1234 asdf1234 zxcv1234 1234qwer 1qazxsw2 q1w2e3r4
p4ssword letmein1 welcome1 admin123 root toor love love123 iloveyou1 princess1 monkey1 dragon1 sunshine1
`.trim().split(/\s+/))

const LEET: Record<string, string> = { '@': 'a', '4': 'a', '8': 'b', '3': 'e', '6': 'g', '1': 'i', '!': 'i', '|': 'i', '0': 'o', '5': 's', '$': 's', '7': 't', '+': 't', '2': 'z' }

/** Lowercased, look-alikes swapped back to letters. */
const unleet = (s: string) => [...s.toLowerCase()].map((c) => LEET[c] ?? c).join('')

/** Is it, under its decorations, one of the common passwords? */
export function isCommon(pw: string): boolean {
  const lower = pw.toLowerCase()
  const bare = lower.replace(/[^a-z0-9]+$/, '').replace(/^[^a-z0-9]+/, '')
  const letters = lower.replace(/[^a-z]/g, '')
  const candidates = [lower, bare, unleet(lower), unleet(bare), letters, bare.replace(/\d+$/, ''), unleet(bare).replace(/[^a-z]/g, '')]
  if (candidates.some((c) => c && COMMON.has(c))) return true
  // the worst offenders give a password away wherever they sit in it
  return ['password', 'qwerty', '123456', 'letmein', 'iloveyou', 'roomtape', 'archly', 'asdfgh', 'abc123'].some((w) => unleet(lower).includes(w) || lower.includes(w))
}

const SEQ = ['abcdefghijklmnopqrstuvwxyz', '0123456789', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm']
/** Four or more in a row of the alphabet, the digits or a keyboard row, either way round (abcd, 4321, qwer). */
export function hasRun(pw: string, n = 4): boolean {
  const s = pw.toLowerCase()
  for (const line of SEQ) for (const l of [line, [...line].reverse().join('')]) {
    for (let i = 0; i + n <= l.length; i++) if (s.includes(l.slice(i, i + n))) return true
  }
  return false
}

export type Rule = { id: string; label: string; ok: boolean }

/** Every rule, met or not, for the checklist under the field. `email` keeps your name out of it. */
export function rules(pw: string, email = ''): Rule[] {
  const name = email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '')
  return [
    { id: 'length', label: 'At least 12 characters', ok: pw.length >= 12 && pw.length <= 128 },
    { id: 'case', label: 'Upper and lower case letters', ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw) },
    { id: 'digit', label: 'A number', ok: /\d/.test(pw) },
    { id: 'symbol', label: 'A symbol, like ! ? # or -', ok: /[^A-Za-z0-9\s]/.test(pw) },
    { id: 'common', label: 'Not a common or easily guessed password', ok: pw.length > 0 && !isCommon(pw) && !/(.)\1\1/.test(pw) && !hasRun(pw) },
    { id: 'name', label: 'Does not contain your email name', ok: pw.length > 0 && (name.length < 3 || !pw.toLowerCase().includes(name)) },
  ]
}

export const passes = (pw: string, email = '') => rules(pw, email).every((r) => r.ok)

/** 0 (empty) to 4 (strong), for the meter: the rules met, then length on top. */
export function strength(pw: string, email = ''): 0 | 1 | 2 | 3 | 4 {
  if (!pw) return 0
  const met = rules(pw, email).filter((r) => r.ok).length
  if (!passes(pw, email)) return met >= 5 ? 2 : 1
  return pw.length >= 16 ? 4 : 3
}

export const STRENGTH_LABEL = ['', 'Weak', 'Getting there', 'Good', 'Strong'] as const

// Plain, easy-to-picture words for a suggested password you can remember.
const WORDS = `amber anchor apple arrow aspen atlas autumn bamboo banjo basil beacon birch bison blossom
breeze brick bronze cactus canyon cedar cello cherry cinder citrus clover cobalt comet copper coral cosmos
cotton crater cricket crystal cypress dahlia delta desert dolphin dune ember falcon fennel fern fiddle fjord
flint forest fossil garnet gecko geyser ginger glacier granite harbor hazel heron hollow honey horizon indigo
iris island ivory jasper juniper kayak kettle kiwi lagoon lantern lava lemon lilac linen lotus lunar magnet
mango maple marble meadow mint mosaic nebula nectar nutmeg oasis ocean olive onyx opal orbit orchid otter
paddle papaya pebble pepper pine planet plum pollen prairie quartz quill radish raven reef ribbon river rocket
saffron sage salmon sapphire satin scarlet sequoia shell sierra silk sparrow spruce summit swan tango thistle
thunder timber topaz tulip tundra velvet violet walnut willow window zephyr`.trim().split(/\s+/)
const SYMBOLS = '!#?-+*%='

const pick = (n: number) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n }

/** A strong password you can still read out: three random words, a number and a symbol, about 24
 *  characters (some 50 bits of chance from the words alone, more from the rest). */
export function suggest(email = ''): string {
  for (;;) {
    const w = Array.from({ length: 3 }, () => WORDS[pick(WORDS.length)])
    const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
    const pw = `${cap(w[0])}-${cap(w[1])}-${w[2]}${10 + pick(90)}${SYMBOLS[pick(SYMBOLS.length)]}`
    if (passes(pw, email)) return pw
  }
}
