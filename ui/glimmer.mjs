import { build } from 'vite'
import { writeFile } from 'node:fs/promises'

// Keep the simulation completely separate from the Tauri embed.
const [bundle] = await build({
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false,
    lib: { entry: 'src/glimmer-preview.tsx', name: 'GlimmerPreview', formats: ['iife'] },
  },
})
const css = bundle.output.find((f) => f.fileName.endsWith('.css')).source
const js = bundle.output
  .find((f) => f.type === 'chunk')
  .code.replaceAll(/<\/script/gi, '<\\/script')
await writeFile(
  'glimmer.html',
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>m8s · Muse Glimmer · Offline simulation</title>
<style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`,
)
