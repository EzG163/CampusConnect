# CampusConnect — FBLA Website Coding & Development

CampusConnect is an original digital resource management website concept for the 2026–2027 FBLA topic. It helps a school organize shared equipment, view availability, submit reservation requests, and review requests.

## Requirements

- Node.js 18 or newer
- Visual Studio Code
- Internet connection for the first dependency installation

## Run in Visual Studio Code

1. Extract the `CampusConnect` folder.
2. Open Visual Studio Code.
3. Choose **File → Open Folder** and select `CampusConnect`.
4. Open **Terminal → New Terminal**.
5. Run:
   nvm use 22

6. Start the website:
   npm start
   
7. Open your browser to **http://localhost:3000**.

For development with automatic server restart, use `npm run dev`.

## Project structure

```text
CampusConnect/
├── data/
│   └── campusconnect.db       # Created automatically on first run
├── public/
│   ├── index.html             # Page structure and accessible forms
│   ├── styles.css             # Responsive visual design
│   └── app.js                 # Frontend interactions and API calls
├── package.json               # Project metadata and dependencies
├── server.js                  # Express API and SQLite database
└── README.md
```

## Included functionality

- Dashboard statistics and recent activity
- Resource inventory with search and category filtering
- Create, edit, and delete resource records
- Reservation request submission
- Approve, reject, and reopen requests
- Availability count updates when a request is approved or reopened
- Persistent SQLite database
- Responsive layout and keyboard focus styles
- Server-side validation and user-facing error messages

## Important demonstration notes

- The starting inventory is sample/demo data. Replace it with clearly identified project data before presenting.
- This is a local demonstration application, not a production school system. It does not implement real user accounts, authentication, role permissions, email notifications, or multi-user hosting security.
- The sample admin profile is a visual demo label, not a secure login.
- The first `npm install` requires internet access. After dependencies are installed, the app can run locally without an internet connection.
- Keep the `data/campusconnect.db` file with your project if you want to preserve your records.

## Understanding the code

Explanatory comments have been added directly inside `server.js`, `public/app.js`,
`public/index.html`, and `public/styles.css`, beside the sections they describe.
`package.json` is intentionally left as valid JSON because JSON files do not allow
comments; it lists the project dependencies and start script.
