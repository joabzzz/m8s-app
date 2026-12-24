// Standalone rehearsal entry. Never imported by the live app.
import { createRoot } from 'react-dom/client'
import './styles.css'
import ComputeDemo, { type ComputeStatus } from './screens/Glimmer'

const status: ComputeStatus = {
  enabled: true,
  stage: 'idle',
  model: 'Muse Glimmer 30B',
  cap_micro_usd: 1500000,
  token_only: true,
  session_minutes: 25,
  example_hourly_micro_usd: 216826,
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function advance(from: ComputeStatus['stage'], to: ComputeStatus['stage']) {
  await wait(1400)
  if (status.stage === from) status.stage = to
}
window.fetch = async (input, init) => {
  switch (String(input)) {
    case '/app/compute':
      return Response.json(status)
    case '/app/compute/up':
      if (status.stage !== 'idle') break
      status.stage = 'provisioning'
      void advance('provisioning', 'loading').then(() => advance('loading', 'ready'))
      return Response.json({ accepted: true })
    case '/app/compute/down':
      status.stage = 'removing'
      void advance('removing', 'removed')
      return Response.json({ accepted: true })
    case '/app/history':
      return Response.json([])
    case '/app/chat': {
      if (status.stage !== 'ready') break
      const { text } = JSON.parse(String(init?.body))
      const delta = /mesh network/i.test(text)
        ? 'A mesh network links devices so they can share work directly. Here, your Mac sends a question to a rented GPU and displays the answer.'
        : 'This offline preview uses sample replies. In a live session, Goose sends your question to the verified Glimmer container.'
      await wait(450)
      const frames = [
        { type: 'response.output_text.delta', delta },
        { type: 'response.completed', response: {} },
      ]
      return new Response(
        frames.map((f) => 'data: ' + JSON.stringify(f) + '\n\n').join('') + 'data: [DONE]\n\n',
        { headers: { 'Content-Type': 'text/event-stream' } },
      )
    }
  }
  return new Response('', { status: 404 })
}
createRoot(document.getElementById('root')!).render(<ComputeDemo initial={{ ...status }} preview />)
