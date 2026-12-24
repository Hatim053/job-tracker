# Job tracker

## Run locally (Node 20.6+)
1. `cd server`, `npm install`, copy `.env.example` to `.env`, fill it in, `npm run dev`
2. In a second terminal: `cd client`, `npm install`, `npm run dev`, then open http://localhost:5173 (use Chrome or Firefox)

## Deploy
1. MongoDB Atlas: create a cluster and copy the connection string. Allow Render to connect under Network Access.
2. Render: new Web Service, root directory `server`, build `npm install`, start `npm start`. Add DATABASE_URL, MONGODB_SECRET, APP_PASSWORD.
3. In `client/vercel.json`, replace YOUR-APP with your Render address. Push to GitHub.
4. Vercel: import the repo, root directory `client`, framework Vite.

Never commit `.env`. Use a long password.
