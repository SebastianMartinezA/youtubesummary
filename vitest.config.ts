import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**'],
    environmentOptions: {
      jsdom: {
        url: 'https://www.youtube.com/watch?v=bootstrap'
      }
    }
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'src/shared'),
      '@transcript': path.resolve(__dirname, 'src/transcript'),
      '@prompt': path.resolve(__dirname, 'src/prompt'),
      '@providers': path.resolve(__dirname, 'src/providers'),
      '@content': path.resolve(__dirname, 'src/content')
    }
  }
});
