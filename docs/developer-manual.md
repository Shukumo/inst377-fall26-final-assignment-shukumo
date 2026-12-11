# Developer Manual

Audience: developers taking over Book Finder. You should know Node, Express and the basics of web apps. Nothing else is assumed.

## How the system fits together

- **Front-end**: static HTML, CSS and JavaScript in `public/` without any build step. All data fetching is done via `fetch` to our own `/api` endpoints. Two third-party JavaScript libraries are fetched from jsDelivr CDN: **Swiper** (carousel on the Home page) and **Chart.js** (decade chart on the Favorites page).
- **Back-end**: single Express 5 application defined in `index.js`. It serves `public/` directory and exposes the following API.
- **Database**: Supabase (Postgres). Single table named `favorites`.
- **Third-party API**: Open Library search API (`https://openlibrary.org/search.json`). Browser does not hit this endpoint directly; this is done by `/api/search`.
- **Hosting**: Vercel, with configuration defined in `vercel.json` according to Week 13 template (`@vercel/node` runs `index.js`, which exports Express app).

```
Browser -> /api/search     -> Open Library
        -> /api/favorites  -> Supabase (favorites table)
```

## Project layout

```
index.js            Express app and all API routes
public/             Front end (index, search, favorites, about + JS/CSS)
test/api.test.js    Automated API tests
docs/               This manual and supabase.sql
vercel.json         Vercel config (from the Week 13 template)
.env                Local secrets (not committed)
```

## 1. Install the application and dependencies

Requirements: Node.js 20 or newer (the server uses the built-in `fetch`), npm, and a Supabase project.

1. Clone the repository and install packages:
   ```bash
   git clone <your-repo-url>
   cd <repo-folder>
   npm install
   ```
2. Create the database table. In Supabase, open **SQL Editor**, paste the contents of `docs/supabase.sql`, and run it.
3. Create a file named `.env` in the project root:
   ```
   SUPABASE_URL=https://<your-project-ref>.supabase.co
   SUPABASE_KEY=<your project's anon public key>
   ```
   Both values are under **Project Settings > API** in Supabase. `.env` is listed in `.gitignore`; never commit it.

## 2. Run the application on a server

Locally:

```bash
npm start
```

This runs `nodemon index.js`. Open http://localhost:3000. To run without auto-reload use `node index.js`. Set `PORT` to change the port.

On Vercel:

1. Push the repository to GitHub (public).
2. In Vercel choose **Add New > Project** and import the repository. No framework preset or build command is needed.
3. Under **Settings > Environment Variables** add `SUPABASE_URL` and `SUPABASE_KEY` for Production, Preview and Development.
4. Deploy. Every push to the main branch redeploys automatically. After changing an environment variable, redeploy.

## 3. Run the tests

```bash
npm test
```

This runs the test suite against the test runner provided by Node (`node --test`) against `test/api.test.js`. These tests use fakes instead of Supabase and Open Library so that no `.env` file or network access is necessary. The tests include input validation, Open Library response handling, 502 error handling, save, duplicate handling, list, delete, and database error handling.

There are no front-end automated tests. Manually verify the pages in Chrome, Edge, Firefox, and Safari after front-end changes.

## 4. API reference

All routes return JSON. Errors have the shape `{ "message": "..." }`.

### GET /api/search

Searches Open Library through our server (external data source).

| Query param | Required | Notes |
|---|---|---|
| `q` | yes | Title, author or subject. Up to 100 characters. |
| `limit` | no | 1 to 20. Default 10. |

Success `200`:

```json
{
  "query": "harry potter",
  "total": 1234,
  "books": [
    {
      "key": "/works/OL82563W",
      "title": "Harry Potter and the Philosopher's Stone",
      "author": "J. K. Rowling",
      "firstPublishYear": 1997,
      "coverId": 10521270,
      "subjects": ["Fantasy", "Wizards"],
      "pages": 309,
      "editions": 120
    }
  ]
}
```

Errors: `400` missing or too long `q`; `502` Open Library failed or timed out (8 second limit).

### GET /api/favorites

Reads every saved book from Supabase, newest first (database read).

Success `200`: an array of favorites.

```json
[
  {
    "id": 7,
    "key": "/works/OL82563W",
    "title": "Harry Potter and the Philosopher's Stone",
    "author": "J. K. Rowling",
    "firstPublishYear": 1997,
    "coverId": 10521270,
    "savedAt": "2026-12-10T17:00:00Z"
  }
]
```

Errors: `500` database error.

### POST /api/favorites

Saves a book to Supabase (database write).

Body (JSON):

| Field | Required | Notes |
|---|---|---|
| `key` | yes | Open Library work key, must start with `/works/` |
| `title` | yes | Up to 300 characters |
| `author` | no | String |
| `firstPublishYear` | no | Integer |
| `coverId` | no | Integer |

Success `201`: the saved favorite (same shape as above). Errors: `400` invalid body; `409` the book is already saved (`ol_key` is unique); `500` database error.

### DELETE /api/favorites/:id

Removes a saved book by its numeric `id`. Success `200`: `{ "removed": 7 }`. Errors: `400` non-numeric id; `500` database error. Deleting an id that does not exist still returns `200`.

### Page routes

`GET /` serves `public/index.html`. Other pages are static files: `search.html`, `favorites.html`, `about.html`.

### Which front-end code uses which endpoint

| Endpoint | Used by |
|---|---|
| `GET /api/search` | `public/home.js` (carousel), `public/search.js` (results) |
| `GET /api/favorites` | `public/favorites.js` (list and chart), `public/search.js` (marks books already saved) |
| `POST /api/favorites` | `public/search.js` (Save button) |
| `DELETE /api/favorites/:id` | `public/favorites.js` (Remove button) |

## 5. Known bugs and limitations

- **User accounts don’t exist.** Everybody shares the same favorites. Anyone who visits the website can add or delete books.
- **There’s no rate limiting** on the API. Everyone can make a call to `/api/search` or put something into the table.
- **Row Level Security** is totally unrestricted for the anon role (see `docs/supabase.sql`) since there’s nobody to restrict.
- **Search relevance** is based on Open Library’s output. Some of those results might not have a book cover, author or year; the interface displays an empty cover and “Unknown author”.
- **Information is restricted** to data provided by the search API. Description of the book is absent.
- **Search query provides only 12 first results** without any paging.
- **Open Library is rather slow.** The server stops waiting after 8 seconds and returns `502`.
- **There are no tests for the front end.**
- Cold start on Vercel may cause a delay on the first request.

## 6. Road map

1. Integrate sign-in with Supabase Auth and a `user_id` column to give each user a personal favorites list.
2. Integrate paging ("Load more") functionality for the search results.
3. Integrate a real description page via the Open Library API `/works/<id>.json`.
4. Implement rate limiting and caching for `/api/search`.
5. Implement tests for the front end (for instance Playwright).
6. Enable users to leave notes/reading status on favorites.
