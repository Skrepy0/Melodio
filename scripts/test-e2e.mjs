import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
// Desktop Electron hosts may export this flag for their own Node helpers.
// Cypress must start as an Electron application, not a Node executable.
const env = { ...process.env, CI: 'true' }
delete env.ELECTRON_RUN_AS_NODE

// CI also prevents Vite from shutting down when non-interactive stdin ends.
// A fixed port must fail explicitly instead of testing an unrelated server.
const child = spawn(
  process.execPath,
  [
    require.resolve('start-server-and-test/src/bin/start.js'),
    'npm run dev -- --host 127.0.0.1 --port 5173 --strictPort',
    'http://127.0.0.1:5173',
    'cypress run',
  ],
  { env, stdio: 'inherit' }
)

child.on('error', (error) => {
  console.error(error)
  process.exitCode = 1
})
child.on('exit', (code) => {
  process.exitCode = code ?? 1
})
