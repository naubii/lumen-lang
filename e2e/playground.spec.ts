import { expect, type Page, test } from '@playwright/test'
import { EXAMPLES } from '../src/lang/examples'

let errors: string[] = []

test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('/')
})

test.afterEach(() => {
  expect(errors, 'chyby v konzoli').toEqual([])
})

const run = (page: Page) => page.getByRole('button', { name: '▶ Spustit' }).click()
const output = (page: Page) => page.locator('#output')
const editor = (page: Page) => page.getByRole('textbox', { name: 'Kód programu' })

async function setCode(page: Page, source: string) {
  await editor(page).fill(source)
}

test('výchozí ukázka se spustí a vypíše výsledek', async ({ page }) => {
  await run(page)
  await expect(output(page)).toHaveText('Ahoj, Lumen 1!\n2 + 3 * 4 = 14\n')
  await expect(page.locator('#status')).toContainText('Hotovo')
})

for (const example of EXAMPLES) {
  test(`ukázka „${example.title}“ dá očekávaný výstup`, async ({ page }) => {
    await page.locator('#examples').selectOption(example.id)
    await run(page)
    for (const line of example.expected) await expect(output(page)).toContainText(line)
    if (example.id === 'chyba') await expect(output(page).locator('.error')).toContainText('index 5 je mimo rozsah')
    else await expect(output(page).locator('.error')).toHaveCount(0)
  })
}

test('vlastní kód spuštěný přes Ctrl+Enter', async ({ page }) => {
  await setCode(page, 'let xs = map(range(5), fn(x) { return x * x; });\nprint(xs);')
  await editor(page).press('Control+Enter')
  await expect(output(page)).toHaveText('[0, 1, 4, 9, 16]\n')
})

test('syntaktická chyba ukáže pozici a zvýrazní řádek', async ({ page }) => {
  await setCode(page, 'let a = 1;\nlet b = (a + ;')
  await run(page)
  await expect(output(page).locator('.error-msg')).toHaveText("Syntaktická chyba na řádku 2, sloupci 14: neočekávaný ';'")
  await expect(page.locator('#gutter .error-line')).toHaveText('2')
  // po opravě kódu zvýraznění zmizí
  await editor(page).press('End')
  await editor(page).type(' ')
  await expect(page.locator('#gutter .error-line')).toHaveCount(0)
})

test('nekonečná smyčka stránku nezamrazí a skončí srozumitelnou chybou', async ({ page }) => {
  await setCode(page, 'let n = 0;\nwhile true { n += 1; }')
  await run(page)
  // během běhu ve workeru stránka reaguje
  await page.locator('#examples').focus()
  await expect(output(page).locator('.error-msg')).toContainText('překročil limit', { timeout: 20_000 })
})

test('sdílený odkaz otevře stejný kód', async ({ page, context }) => {
  const source = 'let pozdrav = "Čau, světe";\nprint(pozdrav);'
  await setCode(page, source)
  await page.getByRole('button', { name: 'Sdílet odkaz' }).click()
  await expect(page).toHaveURL(/#code=/)

  const other = await context.newPage()
  await other.goto(page.url())
  await expect(other.getByRole('textbox', { name: 'Kód programu' })).toHaveValue(source)
  await other.getByRole('button', { name: '▶ Spustit' }).click()
  await expect(other.locator('#output')).toHaveText('Čau, světe\n')
})

test('Tab v editoru vloží dvě mezery', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mobil nemá klávesu Tab')
  await setCode(page, '')
  await editor(page).press('Tab')
  await editor(page).type('x')
  await expect(editor(page)).toHaveValue('  x')
})

test('zvýraznění syntaxe odpovídá textu v editoru', async ({ page }) => {
  await setCode(page, 'let x = "a"; // pozn\nprint(x + 1);')
  const highlight = page.locator('#highlight')
  await expect(highlight).toHaveText('let x = "a"; // pozn\nprint(x + 1);\n')
  await expect(highlight.locator('.t-keyword')).toHaveText(['let'])
  await expect(highlight.locator('.t-builtin')).toHaveText(['print'])
  await expect(highlight.locator('.t-comment')).toHaveText(['// pozn'])
})

test('stránka nemá vodorovný posuvník', async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})
