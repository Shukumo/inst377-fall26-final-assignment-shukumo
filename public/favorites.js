const listNode = document.getElementById('list');
const statusNode = document.getElementById('status');
const countNode = document.getElementById('count');
const chartSection = document.getElementById('chartSection');
let chart = null;

function decadeCounts(favorites) {
  const counts = new Map();
  favorites.forEach((fav) => {
    if (!fav.firstPublishYear) return;
    const decade = Math.floor(fav.firstPublishYear / 10) * 10;
    counts.set(decade, (counts.get(decade) || 0) + 1);
  });
  const decades = [...counts.keys()].sort((a, b) => a - b);
  return { labels: decades.map((d) => `${d}s`), values: decades.map((d) => counts.get(d)) };
}

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function renderChart(favorites) {
  const { labels, values } = decadeCounts(favorites);
  if (chart) chart.destroy();
  chartSection.hidden = labels.length === 0;
  if (labels.length === 0) return;

  const text = cssVar('--muted');
  chart = new Chart(document.getElementById('decadeChart'), {
    type: 'bar',
    data: {
      labels,
      datasets: [{ label: 'Books', data: values, backgroundColor: cssVar('--accent'), borderRadius: 4 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: text }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: text, precision: 0 }, grid: { color: cssVar('--line') } },
      },
    },
  });
}

async function removeBook(fav, button) {
  button.disabled = true;
  try {
    await api(`/api/favorites/${fav.id}`, { method: 'DELETE' });
    await loadFavorites();
  } catch (err) {
    button.disabled = false;
    setStatus(statusNode, err.message, 'error');
  }
}

function renderFavorites(favorites) {
  countNode.textContent = `${favorites.length} saved book${favorites.length === 1 ? '' : 's'}`;
  listNode.replaceChildren(
    ...favorites.map((fav) => {
      const [author, year] = bookByline(fav);
      const remove = el('button', { class: 'btn ghost sm', type: 'button' }, 'Remove');
      remove.addEventListener('click', () => removeBook(fav, remove));
      return el(
        'li',
        { class: 'card' },
        coverNode(fav.coverId, fav.title),
        el(
          'div',
          { class: 'meta' },
          el('h3', {}, fav.title),
          el('span', {}, author),
          year ? el('span', {}, year) : null
        ),
        el('div', { class: 'actions' }, remove)
      );
    })
  );
}

async function loadFavorites() {
  try {
    const favorites = await api('/api/favorites');
    renderFavorites(favorites);
    renderChart(favorites);
    if (favorites.length === 0) {
      statusNode.replaceChildren(
        'No favorites yet. ',
        el('a', { href: 'search.html' }, 'Search for a book'),
        ' and select Save.'
      );
      statusNode.className = 'status';
    } else {
      setStatus(statusNode, '');
    }
  } catch (err) {
    setStatus(statusNode, `Could not load favorites: ${err.message}`, 'error');
  }
}

window.addEventListener('load', loadFavorites);
