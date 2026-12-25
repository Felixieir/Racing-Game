// Starts Chromium for the tools: CHROMIUM=/path wins, then the browser that belongs to the
// installed Playwright version, then one that is available system wide.
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)('playwright')
const SYSTEM = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome']

export function launch() {
  const own = existsSync(chromium.executablePath()) ? undefined : SYSTEM.find(existsSync)
  return chromium.launch({ executablePath: process.env.CHROMIUM || own, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
}
