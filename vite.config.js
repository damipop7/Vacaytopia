import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/tests/setup.js',
    include: ['src/tests/**/*.test.{js,jsx,ts}'],
    exclude: ['node_modules/**', 'tests/e2e/**'],
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        // Vendor chunks. Priorities matter: each group also pulls in the modules it
        // depends on, so without them React landed inside vendor-globe (and
        // react-dom inside vendor-map), making every page download the 3D globe
        // and Leaflet just to boot. Core libraries are claimed first; the heavy
        // optional ones (globe/three, maplibre, leaflet, stripe) only get what's left.
        // prop-types sits with React: shared by the globe and Stripe, it otherwise
        // landed in vendor-stripe and loading the globe injected js.stripe.com.
        // src/tests/chunks.test.js checks the built index.html stays lean.
        codeSplitting: {
          groups: [
            { name: 'vendor-react',    priority: 50, test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|prop-types|react-is|object-assign)[\\/]/ },
            { name: 'vendor-supabase', priority: 40, test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'vendor-query',    priority: 40, test: /node_modules[\\/]@tanstack[\\/]/ },
            { name: 'vendor-sentry',   priority: 40, test: /node_modules[\\/]@sentry(-internal)?[\\/]/ },
            { name: 'vendor-stripe',   priority: 20, test: /node_modules[\\/]@stripe[\\/]/ },
            { name: 'vendor-maplibre', priority: 20, test: /node_modules[\\/]maplibre-gl[\\/]/ },
            { name: 'vendor-map',      priority: 20, test: /node_modules[\\/](leaflet|react-leaflet|@react-leaflet)[\\/]/ },
            { name: 'vendor-globe',    priority: 10, test: /node_modules[\\/](react-globe\.gl|globe\.gl|three|three-[^\\/]+|kapsule|d3-[^\\/]+)[\\/]/ },
          ],
        },
      },
    },
  },
})
