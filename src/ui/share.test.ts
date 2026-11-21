import { describe, expect, it } from 'vitest'
import { decode, encode } from './share'

describe('sdílení kódu v URL', () => {
  it.each([
    'print("ahoj");',
    'let ř = "žluťoučký kůň 🐎";\nprint(ř);',
    '',
    'a'.repeat(5000),
  ])('tam a zpět beze ztráty: %#', (source) => {
    const encoded = encode(source)
    expect(encoded).toMatch(/^[A-Za-z0-9_-]*$/) // bezpečné v URL bez escapování
    expect(decode(encoded)).toBe(source)
  })

  it('poškozený odkaz vrátí null', () => {
    expect(decode('%%%')).toBeNull()
    expect(decode('_w')).toBeNull() // neplatné UTF-8
  })
})
