import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages project-site path.
export default defineConfig({
  base: '/SATQUERY_AI/',
  plugins: [react()],
})
