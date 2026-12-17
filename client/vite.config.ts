import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

/**
 * `@fontsource/*` declares both `.woff2` and legacy `.woff` across 120+ Unicode subsets,
 * doubling emitted font files (~510 extra `.woff` files / ~18 MB) even though every
 * modern browser supports WOFF2. Stripping the `.woff` fallback keeps identical glyphs
 * and weights while halving build artifacts.
 */
function woff2OnlyFontsource(): Plugin {
  return {
    name: 'woff2-only-fontsource',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('@fontsource') || !id.endsWith('.css')) return null;
      return {
        code: code.replace(/,\s*url\([^)]+\.woff\)\s*format\(['"]woff['"]\)/g, ''),
        map: null,
      };
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [woff2OnlyFontsource(), react(), tailwindcss()],
  base: '/QuizApp_Japan/',
  build: {
    manifest: 'asset-manifest.json',
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              priority: 40,
              test: /node_modules[\\/](react|react-dom|react-router-dom|react-router)[\\/]|vite[\\/]preload-helper/,
            },
            {
              name: 'vendor-state',
              priority: 40,
              test: /node_modules[\\/](@reduxjs[\\/]toolkit|react-redux|redux)/,
            },
            {
              name: 'vendor-icons',
              priority: 40,
              test: /node_modules[\\/]lucide-react[\\/]/,
            },
            {
              name: 'vendor-hanzi',
              priority: 40,
              test: /node_modules[\\/]hanzi-writer[\\/]/,
            },
            {
              name: 'vendor-supabase',
              priority: 40,
              test: /node_modules[\\/]@supabase[\\/]|[\\/]src[\\/](services[\\/](supabaseClient|sessionScope|deviceSyncEvents|cloudProgressWriter|notificationService|userLevelService|jlptDatasetLoader)|data[\\/]vocabTextbookMeta)/,
            },
            {
              name: 'data-kanji',
              priority: 30,
              test: /[\\/]src[\\/]data[\\/]kanji[\\/]/,
            },
            {
              name: 'data-vocab',
              priority: 30,
              test: /[\\/]src[\\/]data[\\/](n3[\\/]|n4[\\/]|n5[\\/]|unitData|index)/,
            },
            {
              name: 'data-grammar',
              priority: 30,
              test: /[\\/]src[\\/]data[\\/]grammar[\\/]/,
            },
            {
              name: 'data-jlpt',
              priority: 10,
              includeDependenciesRecursively: false,
              test: /[\\/]src[\\/]data[\\/]jlpt[\\/](?!situationPackUtils)/,
            },
          ],
        },
      },
    },
  },
});
