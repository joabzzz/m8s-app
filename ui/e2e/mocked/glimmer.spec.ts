import { expect, test } from '@playwright/test'
import { installMockBackend } from '../support/mock-backend'

test('Glimmer auto-opens, waits for inference and retains stop until removal', async ({ page }) => {
  await installMockBackend(page)
  await page.addInitScript(() => {
    const previous = window.fetch
    let stage = 'idle'
    let launches = 0
    Object.assign(window, {
      glimmerStage: (next: string) => {
        stage = next
      },
      launches: () => launches,
    })
    window.fetch = async (input, init) => {
      if (String(input) === '/app/compute')
        return Response.json({
          enabled: true,
          stage,
          model: 'Muse Glimmer 30B',
          cap_micro_usd: 1500000,
          token_only: true,
          session_minutes: 25,
          example_hourly_micro_usd: 216826,
          cache_bytes: 1200000000,
        })
      if (String(input).startsWith('/app/compute/')) {
        if (init?.method !== 'POST' || new Headers(init.headers).get('x-m8s-desktop') !== '1')
          return new Response('', { status: 403 })
        if (String(input).endsWith('/up')) {
          launches++
          stage = 'loading'
        } else stage = 'removing'
        return Response.json({ accepted: true })
      }
      return previous(input, init)
    }
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Run AI on demand' })).toBeVisible()
  await expect(page.getByText(/\$1.50 session cap/)).toBeVisible()
  await expect(page.getByText(/Auto-stop after 25 min/)).toBeVisible()
  await expect(page.getByText(/provider can read/)).toBeVisible()
  await expect(page.getByText(/\$0.22\/hr \+ transfer/)).toBeVisible()
  const launch = page.getByRole('button', { name: 'Try Muse Glimmer 30B' })
  await expect(launch).toHaveAccessibleDescription(/Starts a paid session/)
  await page.screenshot({ path: test.info().outputPath('launch.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(launch).toBeInViewport()
  await page.screenshot({ path: test.info().outputPath('launch-mobile.png') })
  await page.setViewportSize({ width: 1100, height: 720 })
  await launch.click()
  await expect(page.getByText(/1.2 GB cached/)).toBeVisible()
  await expect(page.locator('textarea')).toHaveCount(0)
  const stage = (value: string) =>
    page.evaluate(
      (v) => (window as unknown as { glimmerStage(s: string): void }).glimmerStage(v),
      value,
    )
  await stage('ready')
  await expect(page.locator('textarea')).toBeEnabled()
  await expect(page.getByText(/Goose · The GPU provider/)).toBeVisible()
  await page.getByRole('button', { name: 'End session' }).click()
  await expect(page.getByText(/waiting for provider confirmation/)).toBeVisible()
  await expect(page.locator('textarea')).toBeDisabled()
  await stage('removed')
  await expect(page.getByText('GPU removed · provider confirmed')).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { launches(): number }).launches())).toBe(
    1,
  )
})
