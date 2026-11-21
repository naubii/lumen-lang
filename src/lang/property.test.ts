import { describe, expect, it } from 'vitest'
import { run } from './index'

/** Deterministický generátor náhodných čísel – test je pokaždé stejný. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Náhodný aritmetický výraz se závorkami, unárním minus a operátory + - * <. */
function randomExpr(random: () => number, depth: number): string {
  if (depth === 0 || random() < 0.2) return String(Math.floor(random() * 20))
  const choice = random()
  if (choice < 0.1) return `-${randomExpr(random, depth - 1)}`
  if (choice < 0.25) return `(${randomExpr(random, depth - 1)})`
  const op = ['+', '-', '*', '+', '-'][Math.floor(random() * 5)]
  return `${randomExpr(random, depth - 1)} ${op} ${randomExpr(random, depth - 1)}`
}

describe('vlastnosti (500 náhodných výrazů)', () => {
  it('výsledek odpovídá JavaScriptu se stejnou prioritou operátorů', () => {
    const random = rng(42)
    for (let i = 0; i < 500; i++) {
      const source = randomExpr(random, 5)
      // referenční výpočet: JS má stejnou prioritu + - * a unárního minus; `--` by ale JS četl
      // jako dekrement, proto mezi sousední minusy vložíme mezeru (`---5` → `- - -5`)
      const expected = new Function(`return ${source.replace(/-(?=-)/g, '- ')}`)() as number
      const result = run(`print(${source});`)
      expect(result.error, source).toBeNull()
      expect(Number(result.output[0]), source).toBe(expected === 0 ? 0 : expected) // -0 → 0
    }
  })

  it('parser nikdy nespadne jinak než chybou LumenError (náhodný šum)', () => {
    const random = rng(7)
    const alphabet = ['let', 'fn', 'if', 'x', '1', '"s"', '(', ')', '{', '}', '[', ']', ';', ',', '+', '=', '==', ' ', '\n', 'return', 'for', 'in']
    for (let i = 0; i < 500; i++) {
      const source = Array.from({ length: 1 + Math.floor(random() * 25) }, () => alphabet[Math.floor(random() * alphabet.length)]).join(' ')
      const result = run(source, { maxSteps: 10_000 })
      // buď proběhne, nebo vrátí chybu s platnou pozicí – nikdy nevyhodí JS výjimku
      if (result.error) {
        expect(result.error.pos.line).toBeGreaterThanOrEqual(1)
        expect(result.error.pos.col).toBeGreaterThanOrEqual(1)
      }
    }
  })
})
