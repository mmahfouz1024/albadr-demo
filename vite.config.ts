import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import pkg from './package.json' with { type: 'json' }

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
const isTauri = Boolean(env?.TAURI_ENV_PLATFORM)

export default defineConfig({
  plugins: [react(), ...(!isTauri ? [viteSingleFile()] : [])],
  base: './',
  clearScreen: false,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    port: 5173,
    strictPort: isTauri,
  },
  build: {
    target: 'es2017',
  },
})
