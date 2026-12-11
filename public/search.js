const form = document.getElementById('searchForm');
const input = document.getElementById('q');
const heading = document.getElementById('heading');
const statusNode = document.getElementById('status');
const results = document.getElementById('results');
const dialog = document.getElementById('detail');

const savedKeys = new Set();

async function loadSavedKeys() {
  try {
    const favorites = await api('/api/favorites');
    favorites.forEach((fav) => savedKeys.add(fav.key));
  } catch (err) {
    // Saving still works; the buttons just won't start out marked as saved.
    console.log(`Could not load favorites: ${err.message}`);
  }
}

async function saveBook(book, button, messageNode) {
  button.disabled = true;
  try {
    await api('/api/favorites', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        key: book.key,
        title: book.title,
        author: book.author,
        firstPublishYear: book.firstPublishYear,
        coverId: book.coverId,
      }),
    });
    savedKeys.add(book.key);
    markSaved(button);
    if (messageNode) setStatus(messageNode, 'Saved to favorites.', 'ok');
  } catch (err) {
    button.disabled = false;
    // A 409 means it was already saved; show that state instead of an error.
    if (err.message.includes('already')) {
      savedKeys.add(book.key);
      markSaved(button);
    }
    setStatus(messageNode || statusNode, err.message, 'error');
  }
}

function markSaved(button) {
  button.textContent = '★ Saved';
  button.classList.add('saved');
  button.disabled = true;
}

function saveButton(book, messageNode) {
  const button = el('button', { class: 'btn sm', type: 'button' }, '☆ Save');
  if (savedKeys.has(book.key)) markSaved(button);
  else button.addEventListener('click', () => saveBook(book, button, messageNode));
  return button;
}

function openDetail(book) {
  const [author, year] = bookByline(book);
  const message = el('p', { class: 'status', role: 'status' });
  dialog.replaceChildren(
    el(
      'div',
      { class: 'detail' },
      coverNode(book.coverId, book.title),
      el(
        'div',
        { class: 'meta' },
        el('h2', { id: 'detailTitle' }, book.title),
        el('p', { class: 'muted' }, author),
        year ? el('p', { class: 'muted' }, year) : null,
        book.pages ? el('p', { class: 'muted' }, `About ${book.pages} pages`) : null,
        book.editions ? el('p', { class: 'muted' }, `${book.editions} editions`) : null,
        book.subjects.length
          ? el('div', { class: 'chips' }, book.subjects.map((s) => el('span', { class: 'chip' }, s)))
          : null,
        el(
          'div',
          { class: 'row' },
          saveButton(book, message),
          el(
            'button',
            { class: 'btn ghost sm', type: 'button', onclick: () => dialog.close() },
            'Back to results'
          )
        ),
        message
      )
    )
  );
  dialog.showModal();
}

function renderBooks(books) {
  results.replaceChildren(
    ...books.map((book) => {
      const [author, year] = bookByline(book);
      return el(
        'li',
        { class: 'card' },
        coverNode(book.coverId, book.title),
        el(
          'div',
          { class: 'meta' },
          el('h3', {}, book.title),
          el('span', {}, author),
          year ? el('span', {}, year) : null
        ),
        el(
          'div',
          { class: 'actions' },
          el('button', { class: 'btn ghost sm', type: 'button', onclick: () => openDetail(book) }, 'Details'),
          saveButton(book, statusNode)
        )
      );
    })
  );
}

async function runSearch(query) {
  heading.hidden = false;
  heading.textContent = `Results for: ${query}`;
  results.replaceChildren();
  setStatus(statusNode, 'Searching…');
  try {
    const data = await api(`/api/search?q=${encodeURIComponent(query)}&limit=12`);
    if (data.books.length === 0) {
      setStatus(statusNode, `No books found for “${query}”. Try a different title, author, or subject.`);
      return;
    }
    setStatus(statusNode, '');
    renderBooks(data.books);
  } catch (err) {
    setStatus(statusNode, err.message, 'error');
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const query = input.value.trim();
  if (!query) return;
  history.replaceState(null, '', `search.html?q=${encodeURIComponent(query)}`);
  runSearch(query);
});

window.addEventListener('load', async () => {
  await loadSavedKeys();
  const initial = new URLSearchParams(window.location.search).get('q');
  if (initial) {
    input.value = initial;
    runSearch(initial.trim());
  }
});
