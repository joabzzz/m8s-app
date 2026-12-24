import { expect, test, type Page } from '@playwright/test'
import { installMockBackend } from '../support/mock-backend'

async function checkWaveFrame(page: Page) {
  const padding = await page.locator('svg.wave').evaluate((svg: SVGSVGElement) => {
    const frame = svg.getBoundingClientRect()
    const curves = Array.from(svg.querySelectorAll('polyline'), (line) =>
      line.getBoundingClientRect(),
    )
    return Math.min(...curves.flatMap((rect) => [rect.top - frame.top, frame.bottom - rect.bottom]))
  })
  expect(padding).toBeGreaterThan(2)
}

test('Glimmer auto-opens, waits for inference and retains stop until removal', async ({ page }) => {
  // Replay the earlier 3090 transcript in the current UI, without booking a GPU.
  await installMockBackend(page, {
    history: [
      { id: 'q1', role: 'user', text: 'Explain a mesh network in two sentences.' },
      {
        id: 'a1',
        role: 'assistant',
        text: 'A mesh network is a group of devices where each node connects directly to multiple neighbors and can relay data for others. This creates multiple redundant paths so the network stays working even if one or more nodes fail.',
      },
      { id: 'q2', role: 'user', text: 'How would a remote GPU help my Mac on that network?' },
      {
        id: 'a2',
        role: 'assistant',
        text: 'A remote GPU could be another node on the mesh, providing extra graphics processing power to your Mac over the network. This lets your Mac handle graphics-heavy tasks without needing a powerful local GPU.',
      },
    ],
  })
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
  await expect(page.locator('.brand .mesh-mark')).toHaveCSS('mask-image', /url\(/)
  await checkWaveFrame(page)
  await page.screenshot({ path: test.info().outputPath('launch.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(launch).toBeInViewport()
  await checkWaveFrame(page)
  await page.screenshot({ path: test.info().outputPath('launch-mobile.png') })
  await page.setViewportSize({ width: 1100, height: 720 })
  await launch.click()
  await expect(page.getByText(/1.2 GB cached/)).toBeVisible()
  await expect(page.locator('textarea')).toHaveCount(0)
  await checkWaveFrame(page)
  await page.screenshot({ path: test.info().outputPath('loading.png'), animations: 'disabled' })
  const stage = (value: string) =>
    page.evaluate(
      (v) => (window as unknown as { glimmerStage(s: string): void }).glimmerStage(v),
      value,
    )
  await stage('ready')
  await expect(page.locator('textarea')).toBeEnabled()
  await expect(page.getByText(/Goose · The GPU provider/)).toBeVisible()
  await expect(page.getByTestId('assistant-message')).toHaveCount(2)
  await page.screenshot({ path: test.info().outputPath('chat-replay.png'), animations: 'disabled' })
  await page.getByRole('button', { name: 'End session' }).click()
  await expect(page.getByText(/waiting for provider confirmation/)).toBeVisible()
  await expect(page.locator('textarea')).toBeDisabled()
  await stage('removed')
  await expect(page.getByText('GPU removed · provider confirmed')).toBeVisible()
  await page.screenshot({
    path: test.info().outputPath('removed-replay.png'),
    animations: 'disabled',
  })
  expect(await page.evaluate(() => (window as unknown as { launches(): number }).launches())).toBe(
    1,
  )
})
