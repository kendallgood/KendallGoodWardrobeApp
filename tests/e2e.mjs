/**
 * End-to-end smoke test for the whole app, driven through a real browser.
 *
 *   npm run build && npm run preview      # in one terminal
 *   npm run test:e2e                      # in another
 *
 * Covers the paths that are painful to verify by hand: bulk photo import with
 * background removal and colour detection, outfit suggestions, the manual
 * builder, the inspiration board, the wear log, and a full backup →
 * wipe → restore round trip.
 *
 * Env:
 *   BASE_URL       app URL (default http://localhost:4173/KendallGoodWardrobeApp/)
 *   PW_CHROMIUM    path to a Chromium binary, if Playwright's own is missing
 *   SHOT_DIR       where screenshots land (default tests/screenshots)
 */
import { chromium } from 'playwright'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const FIXTURES = path.join(here, 'fixtures')
const SHOTS = process.env.SHOT_DIR ?? path.join(here, 'screenshots')
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173/KendallGoodWardrobeApp/'
fs.mkdirSync(SHOTS, { recursive: true })

const photos = [
  ['navy-top.png', 'Tops'],
  ['tan-pants.png', 'Bottoms'],
  ['white-blouse.png', 'Tops'],
  ['black-heels.png', 'Shoes'],
  ['red-dress.png', 'Dresses'],
  ['olive-coat.png', 'Outerwear'],
].map(([f, c]) => [path.join(FIXTURES, f), c])

const failures = []
const check = (ok, message) => {
  if (!ok) failures.push(message)
}

const browser = await chromium.launch(
  process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
)
const ctx = await browser.newContext({
  viewport: { width: 414, height: 896 },
  deviceScaleFactor: 2,
  acceptDownloads: true,
})
const page = await ctx.newPage()
page.on('console', (m) => {
  if (m.type() === 'error') failures.push(`console error: ${m.text()}`)
})
page.on('pageerror', (e) => failures.push(`page error: ${e.message}`))

const shot = async (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) })

console.log('1. empty state')
await page.goto(BASE_URL)
await page.waitForSelector('text=Your closet is empty', { timeout: 15000 })
await shot('01-empty')

console.log('2. bulk-add six pieces')
await page.setInputFiles(
  'input[type=file][accept="image/*"]',
  photos.map((p) => p[0]),
)
await page.waitForSelector('.sheet', { timeout: 10000 })

for (let i = 0; i < photos.length; i++) {
  const category = photos[i][1]
  await page.waitForSelector('.sheet-body .chips .chip', { timeout: 15000 })
  await page.waitForFunction(() => !document.querySelector('.sheet-body .spinner'), null, {
    timeout: 20000,
  })
  await page.locator('.sheet-body .chip', { hasText: category }).first().click()
  const name = await page.inputValue('#item-name')
  console.log(`   ${i + 1}/6 auto-named "${name}" → ${category}`)
  check(/\w+ \w+/.test(name), `item ${i + 1} got no auto-name`)
  if (i === 0) {
    await page.locator('.sheet-body .chip', { hasText: 'Fall' }).first().click()
    await shot('02-add-item')
  }
  await page.getByRole('button', { name: /Save( & next)?$/ }).click()
  if (i < photos.length - 1) await page.waitForTimeout(300)
}

await page.waitForSelector('.sheet', { state: 'detached', timeout: 15000 })
await page.waitForTimeout(400)
const tiles = await page.locator('.grid .tile').count()
console.log(`   closet has ${tiles} tiles`)
check(tiles === 6, `expected 6 tiles, found ${tiles}`)
await shot('03-closet')

console.log('3. item detail')
await page.locator('.grid .tile').first().click()
await page.waitForSelector('.sheet')
await shot('04-item-detail')
await page.locator('.sheet-head .icon-btn[aria-label="Close"]').click()
await page.waitForTimeout(200)

console.log('4. outfit suggestions')
await page.getByRole('button', { name: 'Outfits' }).click()
await page.locator('.segmented button', { hasText: 'Suggest a look' }).click()
await page.waitForTimeout(400)
await page.locator('.chip', { hasText: 'Teaching Day' }).first().click()
await page.waitForTimeout(500)
const suggestions = await page.locator('.stack > .card').count()
console.log(`   ${suggestions} suggestions for Teaching Day`)
check(suggestions > 0, 'no suggestions generated')
await shot('05-suggest')

console.log('5. save a suggestion, then build one by hand')
await page.locator('.stack > .card').first().getByRole('button', { name: 'Save' }).click()
await page.waitForTimeout(400)
await page.locator('.segmented button', { hasText: 'My outfits' }).click()
await page.waitForTimeout(300)
check((await page.locator('.outfit-card').count()) >= 1, 'suggestion was not saved')
await shot('06-outfits')

await page.locator('.fab').click()
await page.waitForSelector('.sheet')
await page.locator('.sheet-body .grid .tile').first().click()
await page.locator('.sheet-body .chip', { hasText: 'Bottoms' }).first().click()
await page.waitForTimeout(200)
await page.locator('.sheet-body .grid .tile').first().click()
await page.fill('#outfit-name', 'Conference day')
await page.locator('.sheet-body .chip', { hasText: 'Church' }).first().click()
await shot('07-builder')
await page.getByRole('button', { name: 'Save outfit' }).click()
await page.waitForTimeout(500)
const outfits = await page.locator('.outfit-card').count()
console.log(`   ${outfits} outfits saved`)
check(outfits >= 2, `expected 2 outfits, found ${outfits}`)

console.log('6. inspiration board')
await page.getByRole('button', { name: 'Inspo' }).click()
await page.waitForTimeout(300)
await page.setInputFiles('input[type=file][accept="image/*"]', [photos[4][0]])
await page.waitForTimeout(1500)
const inspo = await page.locator('.grid .tile').count()
console.log(`   ${inspo} inspiration tile(s)`)
check(inspo >= 1, 'inspiration was not saved')
await shot('08-inspiration')

console.log('7. wear log')
await page.getByRole('button', { name: 'Calendar' }).click()
await page.waitForTimeout(300)
await page.locator('.cal-day.today').click()
await page.waitForSelector('.sheet')
await page.locator('.sheet-body .chip').first().click()
await page.waitForTimeout(200)
await shot('09-day-editor')
await page.getByRole('button', { name: 'Save' }).click()
await page.waitForTimeout(600)
const logged = await page.locator('.cal-day.has-log').count()
console.log(`   ${logged} logged day(s)`)
check(logged >= 1, 'wear log did not persist')
await shot('10-calendar')

await page.locator('.segmented button', { hasText: 'Insights' }).click()
await page.waitForTimeout(400)
await shot('11-insights')

console.log('8. backup export')
await page.getByRole('button', { name: 'Settings' }).click()
await page.waitForTimeout(300)
const [download] = await Promise.all([
  page.waitForEvent('download', { timeout: 30000 }),
  page.getByRole('button', { name: 'Save a backup' }).click(),
])
const backupPath = path.join(SHOTS, 'backup.zip')
await download.saveAs(backupPath)
console.log(
  `   ${download.suggestedFilename()} — ${(fs.statSync(backupPath).size / 1024).toFixed(0)} KB`,
)
await page.waitForTimeout(500)
await shot('12-settings')

console.log('9. wipe, then restore from the backup')
await page.getByRole('button', { name: 'Delete everything on this device' }).click()
await page.getByRole('button', { name: 'Delete everything', exact: true }).click()
await page.waitForTimeout(1200)
await page.getByRole('button', { name: 'Closet' }).click()
await page.waitForSelector('text=Your closet is empty', { timeout: 10000 })

await page.getByRole('button', { name: 'Settings' }).click()
await page.waitForTimeout(300)
await page.setInputFiles('input[type=file][accept=".zip,application/zip"]', backupPath)
await page.waitForSelector('text=Replace everything', { timeout: 10000 })
await page.getByRole('button', { name: 'Replace everything' }).click()
await page.waitForSelector('text=Restored', { timeout: 30000 })
await page.waitForTimeout(500)
await shot('13-restored')
console.log('   ', (await page.locator('.sheet-body').innerText()).replace(/\n+/g, ' | '))
await page.getByRole('button', { name: 'Done' }).click()
await page.waitForTimeout(400)

await page.getByRole('button', { name: 'Closet' }).click()
await page.waitForTimeout(800)
const restored = await page.locator('.grid .tile').count()
console.log(`   ${restored} tiles after restore`)
check(restored === 6, `restore: expected 6 tiles, found ${restored}`)
await shot('14-after-restore')

console.log('10. dark mode + persistence across reload')
await page.getByRole('button', { name: 'Settings' }).click()
await page.waitForTimeout(200)
await page.getByRole('button', { name: 'Dark', exact: true }).click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: 'Closet' }).click()
await page.waitForTimeout(600)
await shot('15-dark')

await page.reload()
await page.waitForTimeout(1500)
const afterReload = await page.locator('.grid .tile').count()
console.log(`   ${afterReload} tiles after reload`)
check(afterReload === 6, `reload: expected 6 tiles, found ${afterReload}`)

await browser.close()

if (failures.length) {
  console.log('\nFAILURES:')
  for (const f of failures) console.log(' -', f)
  process.exit(1)
}
console.log('\nAll checks passed.')
