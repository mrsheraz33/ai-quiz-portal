# AI Quiz Portal

## Run locally

1. Copy `backend/.env.example` to `backend/.env` and set your MongoDB URI,
   JWT secret, and Google AI API key.
2. Install and start the backend:

   ```powershell
   cd backend
   npm install
   npm run dev
   ```

3. Serve the `frontent` directory with a local static web server (for example,
   the VS Code Live Server extension on port 5500). The frontend automatically
   uses `http://localhost:5000/api` on localhost.

The API health check is available at `http://localhost:5000/`. To override the
frontend API URL, set `window.API_BASE` before loading `js/config.js`.
