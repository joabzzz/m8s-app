import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const temp = mkdtempSync(join(tmpdir(), 'm8s-icons-'))
try {
  const source = readFileSync('ui/src/assets/mesh-mark.svg', 'utf8')
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 96 96">
    <rect x="5" y="5" width="86" height="86" rx="20" fill="#102f62"/>
    <g transform="translate(16 12)" fill="white">
      ${source.slice(source.indexOf('<path'), source.indexOf('</svg>'))}
    </g>
  </svg>`
  const path = join(temp, 'm8s.svg')
  writeFileSync(path, tile)
  execFileSync('ui/node_modules/.bin/tauri', ['icon', path, '--output', temp])
  for (const file of [
    '32x32.png',
    '64x64.png',
    '128x128.png',
    '128x128@2x.png',
    'icon.png',
    'icon.icns',
  ]) {
    copyFileSync(join(temp, file), join('src-tauri/icons', file))
  }
  copyFileSync(join(temp, '64x64.png'), 'ui/public/m8s.png')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
