import { memo, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, CircleAlert, LoaderCircle, Power, ShieldCheck } from 'lucide-react'
import Chat from '../components/Chat'
import MeshMark from '../components/MeshMark'
import './compute.css'

export interface ComputeStatus {
  enabled: boolean
  expires_at?: number | null
  token_only?: boolean
  session_minutes?: number
  cache_bytes?: number
  example_hourly_micro_usd?: number
  inference_verified?: boolean
  stage: 'idle' | 'provisioning' | 'loading' | 'ready' | 'removing' | 'removed' | 'uncertain'
  model: 'Muse Glimmer 30B'
  cap_micro_usd: number
}

const Wave = memo(function Wave() {
  return (
    // The crests and troughs span y = -13.72 … 148.97. Keep both clear of the frame.
    <svg className="wave" viewBox="0 -22 640 180" aria-hidden>
      {Array.from({ length: 44 }, (_, i) => {
        const t = i / 43
        const points = Array.from({ length: 161 }, (_, j) => {
          const x = j / 160
          const y =
            80 +
            35 * t -
            Math.sin(Math.PI * x) ** 2 *
              (36 + 52 * Math.sin(9 * x - 3 * t - 1.9) + 24 * Math.cos(18 * x + 2 * t))
          return [x * 640, y].join(',')
        })
        return (
          <polyline
            key={i}
            points={points.join(' ')}
            stroke="currentColor"
            strokeWidth=".8"
            fill="none"
            opacity={0.27 + 0.55 * t}
          />
        )
      })}
    </svg>
  )
})

export default function Glimmer({
  initial,
  preview = false,
}: {
  initial: ComputeStatus
  preview?: boolean
}) {
  const [status, setStatus] = useState(initial)
  const [error, setError] = useState('')
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const generation = useRef(0)
  const { stage, model } = status
  const active = ['provisioning', 'loading', 'ready', 'uncertain'].includes(stage)
  const [started, setStarted] = useState(initial.stage === 'ready')
  useEffect(() => {
    let stopped = false
    let timer: number
    async function poll() {
      const id = generation.current
      try {
        const response = await fetch('/app/compute')
        if (!response.ok) throw new Error()
        const next = (await response.json()) as ComputeStatus
        if (
          !next.enabled ||
          next.model !== initial.model ||
          next.cap_micro_usd !== initial.cap_micro_usd
        )
          throw new Error()
        if (!stopped && generation.current === id) {
          if (next.stage === 'ready') setStarted(true)
          if (
            next.stage === 'removed' ||
            next.stage === 'removing' ||
            next.stage === 'provisioning'
          )
            setFailure('')
          setStatus(next)
          setError('')
        }
      } catch {
        if (!stopped && generation.current === id)
          setError('Status unavailable. Check the connection before continuing.')
      }
      if (!stopped) timer = window.setTimeout(poll, preview ? 250 : 1500)
    }
    timer = window.setTimeout(poll, preview ? 250 : 1500)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [initial, preview])
  async function act(verb: 'up' | 'down') {
    if (busy) return
    setBusy(true)
    setFailure('')
    generation.current++
    try {
      const response = await fetch('/app/compute/' + verb, {
        method: 'POST',
        headers: { 'x-m8s-desktop': '1' },
      })
      if (!response.ok || !(await response.json()).accepted) throw new Error()
      setStatus((current) => ({ ...current, stage: verb === 'up' ? 'provisioning' : 'removing' }))
    } catch {
      setFailure(
        verb === 'up'
          ? 'No launch confirmed. Check for an available GPU and enough credit before retrying.'
          : 'Shutdown unconfirmed. Check the provider and try again.',
      )
    } finally {
      generation.current++
      setBusy(false)
    }
  }
  const title = {
    idle: 'Run AI on demand',
    provisioning: 'Starting your GPU',
    loading: 'Loading ' + model,
    ready: model + ' is ready',
    removing: 'Removing compute — waiting for provider confirmation',
    removed: 'GPU removed · provider confirmed',
    uncertain: 'GPU status unknown',
  }[stage]
  const detail = {
    idle: 'm8s finds a low-cost GPU, loads the model, and opens a chat on your Mac.',
    provisioning: 'Vast is preparing the worker. This can take a few minutes.',
    loading: preview
      ? 'Simulating model setup…'
      : status.cache_bytes && status.cache_bytes > 0
        ? `${(status.cache_bytes / 1e9).toFixed(1)} GB cached · Chat opens after a verified reply.`
        : 'Downloading the model and checking a reply before chat opens.',
    ready: 'Your Mac is connected to the GPU through m8s.',
    removing: 'Keep this window open for the final status.',
    removed:
      !started && status.inference_verified === false
        ? 'Setup ended before chat was ready. The GPU has been removed.'
        : 'This session has ended. You can close this window.',
    uncertain:
      'Removal has not been confirmed. Check the provider before starting another session.',
  }[stage]
  const cap = (status.cap_micro_usd / 1e6).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 6,
  })
  return (
    <div className="compute">
      <header>
        <div className="brand">
          <MeshMark size={29} />
          m8s
        </div>
        {preview && <span className="preview">Simulation · no charges</span>}
        <div className="limit">
          <ShieldCheck size={16} />
          {cap} session cap
        </div>
      </header>
      {(error || failure) && (
        <p className="notice" role="alert">
          {error || failure}
        </p>
      )}
      {stage === 'idle' ? (
        <main className="launch">
          <Wave />
          <p className="gpu-label">GPU rental</p>
          <h1>{title}</h1>
          <p>{detail}</p>
          <button
            className="start"
            data-testid="add-compute"
            aria-describedby="session-terms"
            disabled={busy || !!error}
            onClick={() => void act('up')}
          >
            {busy ? 'Finding a GPU…' : `Try ${model}`}
            <ArrowUpRight size={19} />
          </button>
          <p className="terms" id="session-terms">
            {preview ? 'Simulated session · No charges' : 'Starts a paid session'} ·{' '}
            {status.session_minutes
              ? `Auto-stop after ${status.session_minutes} min`
              : 'Automatic shutdown'}
          </p>
          <p className="trust">
            Vast.ai · RTX 3090 · 24 GB
            {status.example_hourly_micro_usd
              ? ` · ~$${(status.example_hourly_micro_usd / 1e6).toFixed(2)}/hr + transfer`
              : ''}
          </p>
          {status.token_only && (
            <p className="trust">The GPU provider can read your prompts and replies.</p>
          )}
        </main>
      ) : (
        <>
          <section className="session" aria-live="polite">
            <div className="session-info">
              {stage === 'ready' || stage === 'removed' ? (
                <Check />
              ) : stage === 'uncertain' ? (
                <CircleAlert />
              ) : (
                <LoaderCircle className="animate-spin" />
              )}
              <div>
                <h1>{title}</h1>
                <p>{detail}</p>
              </div>
            </div>
            {active && (
              <button
                className="end"
                data-testid="remove-compute"
                disabled={busy}
                onClick={() => void act('down')}
              >
                <Power size={15} />
                End session
              </button>
            )}
          </section>
          {started ? (
            <main className="conversation">
              <Chat
                sessionId={null}
                pinnedDemo={model}
                ready={stage === 'ready' && !error}
                providerVisible={status.token_only}
              />
            </main>
          ) : (
            <div className="waiting">
              <Wave />
            </div>
          )}
          {preview && stage === 'removed' && (
            <button className="again" onClick={() => window.location.reload()}>
              Replay simulation
            </button>
          )}
        </>
      )}
    </div>
  )
}
