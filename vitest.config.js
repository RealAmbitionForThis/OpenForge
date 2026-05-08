import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';

export default defineConfig({
  // JSX in .js source files (the Next.js convention used here) needs a real
  // React transform during vitest's SSR module load. plugin-react-swc by
  // default skips .js — override parserConfig so the transformer treats them
  // as JSX-capable. node_modules excluded by hand per plugin docs.
  plugins: [react({
    parserConfig(id) {
      if (id.includes('node_modules')) return undefined;
      if (id.endsWith('.tsx')) return { syntax: 'typescript', tsx: true };
      if (id.endsWith('.ts') || id.endsWith('.mts')) return { syntax: 'typescript' };
      if (id.endsWith('.jsx') || id.endsWith('.js') || id.endsWith('.mjs')) {
        return { syntax: 'ecmascript', jsx: true };
      }
      return undefined;
    },
  })],
  test: {
    globals: true,
    environment: 'node',
    include: [
      'packages/**/*.test.js',
      'tests/**/*.test.js',
    ],
    exclude: ['**/node_modules/**', '**/.next/**', '**/.forge/**'],
    testTimeout: 15000,
    hookTimeout: 15000,
    environmentMatchGlobs: [
      ['tests/components/**', 'happy-dom'],
      ['tests/sse/**', 'happy-dom'],
    ],
  },
});
