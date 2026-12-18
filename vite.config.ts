import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react(), {
    name: 'social-preview',
    transformIndexHtml(html) {
      const owner = loadEnv('production', '.', 'GITHUB_REPOSITORY_OWNER').GITHUB_REPOSITORY_OWNER
      if (!owner || !/^[a-z\d-]+$/i.test(owner)) return html
      return html.replace('content="/shengong-wangshi/preview.jpg"',
        'content="https://' + owner.toLowerCase() + '.github.io/shengong-wangshi/preview.jpg"')
    },
  }],
  server: {
    host: '127.0.0.1',
    port: 5183,
    strictPort: false,
    watch: {
      ignored: [
        '**/node_modules/**',
        '**/dist/**',
        '**/.*.tmpdir/**',
        '**/*.tmpdir/**',
        '**/.chrome-tmp/**',
        '**/screenshots/**',
        '**/verification/**',
        '**/ui系统/*.zip',
      ],
    },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          framework: ['react', 'react-dom/client', 'zustand'],
          duet: ['./src/story/duet.json'],
          stories: ['./src/engine/data/paths.ts', './src/engine/data/motives.ts', './src/engine/data/decisions.ts',
            './src/engine/data/storms.ts', './src/engine/data/requests.ts', './src/engine/data/crises.ts',
            './src/engine/data/roleNotes.ts', './src/engine/data/creation.ts', './src/engine/data/origins.ts'],
          // Cache reference data independently of frequent interface and sound changes.
          archive: ['./src/engine/data/locations.ts','./src/engine/data/ranks.ts',
            './src/engine/data/cast.json', './src/story/roleDossiers.json', './src/engine/data/endingPreviews.json',
            './src/engine/data/fates.json', './src/story/geography.ts', './src/story/almanac.ts',
            './src/story/previousBook.json', './src/story/opening.ts'],
          simulation: ['./src/engine/turn.ts', './src/engine/pathAdvice.ts', './src/engine/whisper.ts'],
        },
      },
    },
  },
})
