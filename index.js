const express = require('express');
const bodyParser = require('body-parser');
const supabaseClient = require('@supabase/supabase-js');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(bodyParser.json());
app.use(express.static(__dirname + '/public'));

// Supabase client is created on first use so the app (and tests) can load
// without credentials.
let supabase;
function getSupabase() {
  if (!supabase) {
    supabase = supabaseClient.createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY
  );
  }
  return supabase;
}

const OPEN_LIBRARY_SEARCH = 'https://openlibrary.org/search.json';
const SEARCH_FIELDS = [
  'key',
  'title',
  'author_name',
  'first_publish_year',
  'cover_i',
  'subject',
  'number_of_pages_median',
  'edition_count',
].join(',');

function toBook(doc) {
  return {
    key: doc.key,
    title: doc.title,
    author: Array.isArray(doc.author_name) ? doc.author_name.join(', ') : null,
    firstPublishYear: doc.first_publish_year || null,
    coverId: doc.cover_i || null,
    subjects: Array.isArray(doc.subject) ? doc.subject.slice(0, 6) : [],
    pages: doc.number_of_pages_median || null,
    editions: doc.edition_count || null,
  };
}

function toFavoriteRow(row) {
  return {
    id: row.id,
    key: row.ol_key,
    title: row.title,
    author: row.author,
    firstPublishYear: row.first_publish_year,
    coverId: row.cover_id,
    savedAt: row.created_at,
  };
}

// Page routes
app.get('/', (req, res) => {
  res.sendFile('public/index.html', { root: __dirname });
});

// API 1 (external provider): search Open Library
// GET /api/search?q=harry+potter&limit=10
app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 20);

  if (!q) {
    return res.status(400).json({ message: 'Please provide a search term (q).' });
  }
  if (q.length > 100) {
    return res
      .status(400)
      .json({ message: 'Search term must be 100 characters or fewer.' });
  }

  const url = `${OPEN_LIBRARY_SEARCH}?q=${encodeURIComponent(q)}&limit=${limit}&fields=${SEARCH_FIELDS}`;

  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'BookFinder/1.0 (UMD INST377 class project)' },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.log(`Open Library responded with ${response.status}`);
      return res
        .status(502)
        .json({ message: 'Open Library could not complete the search.' });
    }
    const json = await response.json();
    const books = (json.docs || []).map(toBook);
    res.json({ query: q, total: json.numFound || 0, books });
  } catch (err) {
    console.log(`Search error: ${err.message}`);
    res
      .status(502)
      .json({ message: 'Could not reach Open Library. Try again shortly.' });
  }
});

// API 2 (database read): list saved favorites
// GET /api/favorites
app.get('/api/favorites', async (req, res) => {
  const { data, error } = await getSupabase()
    .from('favorites')
    .select()
    .order('created_at', { ascending: false });

  if (error) {
    console.log(`Error: ${JSON.stringify(error)}`);
    return res
      .status(500)
      .json({ message: 'An error occurred when attempting to retrieve your data' });
  }
  res.json(data.map(toFavoriteRow));
});

// API 3 (database write): save a favorite
// POST /api/favorites  { key, title, author, firstPublishYear, coverId }
app.post('/api/favorites', async (req, res) => {
  const { key, title, author, firstPublishYear, coverId } = req.body || {};

  if (typeof key !== 'string' || !key.startsWith('/works/') || key.length > 40) {
    return res.status(400).json({ message: 'A valid Open Library work key is required.' });
  }
  if (typeof title !== 'string' || !title.trim() || title.length > 300) {
    return res.status(400).json({ message: 'A title is required.' });
  }

  const year = Number.isInteger(firstPublishYear) ? firstPublishYear : null;
  const cover = Number.isInteger(coverId) ? coverId : null;

  const { data, error } = await getSupabase()
    .from('favorites')
    .insert([
      {
        ol_key: key,
        title: title.trim(),
        author: typeof author === 'string' ? author.slice(0, 300) : null,
        first_publish_year: year,
        cover_id: cover,
      },
    ])
    .select();

  if (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'That book is already in your favorites.' });
    }
    console.log(`Error: ${JSON.stringify(error)}`);
    return res
      .status(500)
      .json({ message: 'An error occurred when attempting to save your data' });
  }
  res.status(201).json(toFavoriteRow(data[0]));
});

// DELETE /api/favorites/:id  remove a saved book
app.delete('/api/favorites/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ message: 'A numeric favorite id is required.' });
  }

  const { error } = await getSupabase().from('favorites').delete().eq('id', id);

  if (error) {
    console.log(`Error: ${JSON.stringify(error)}`);
    return res
      .status(500)
      .json({ message: 'An error occurred when attempting to remove that book' });
  }
  res.json({ removed: id });
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`App is available on port: ${port}`);
  });
}


app.get('/api/debug-env', (req, res) => {
  res.json({
    vercelEnv: process.env.VERCEL_ENV,
    hasUrl: !!process.env.SUPABASE_URL,
    hasKey: !!process.env.SUPABASE_KEY,
    hasAnon: !!process.env.SUPABASE_ANON_KEY,
    hasPublishable: !!process.env.SUPABASE_PUBLISHABLE_KEY,
  });
});

module.exports = app;
