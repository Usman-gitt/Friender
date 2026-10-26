# Friender frontend

React 19 + TypeScript + Vite + Tailwind CSS 4.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
npm run lint
```

The dev server proxies `/api` and `/ws` to the Django backend on
`http://localhost:8000`.

The data layer is `src/lib/api.ts`, a JWT client for the Django backend. It
stores the token pair in `localStorage`, refreshes expired access tokens once,
and follows the shapes in [../docs/API_CONTRACT.md](../docs/API_CONTRACT.md).

Mapping will use Leaflet / React-Leaflet as part of the approved stack.
