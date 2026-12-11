// Shared helpers. Every data load in this app goes through our own /api routes.

async function api(path, options) {
  const response = await fetch(path, options);
  let body = null;
  try {
    body = await response.json();
  } catch (e) {
    // non-JSON error body
  }
  if (!response.ok) {
    throw new Error((body && body.message) || `Request failed (${response.status})`);
  }
  return body;
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  });
  children.flat().forEach((child) => {
    if (child !== null && child !== undefined) {
      node.append(child instanceof Node ? child : document.createTextNode(child));
    }
  });
  return node;
}

const FALLBACK_COLORS = ['#2f5d8a', '#8a3f4d', '#3b7a66', '#6b4f9a', '#b8691f'];

function coverNode(coverId, title, className = 'cover') {
  const fallback = () => {
    const color = FALLBACK_COLORS[(title || '').length % FALLBACK_COLORS.length];
    const box = el('div', { class: `${className} fallback`, 'aria-hidden': 'true' }, title || '');
    box.style.background = color;
    return box;
  };
  if (!coverId) return fallback();
  const img = el('img', {
    class: className,
    src: `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`,
    alt: `Cover of ${title}`,
    loading: 'lazy',
  });
  img.addEventListener('error', () => img.replaceWith(fallback()));
  return img;
}

function bookByline(book) {
  const year = book.firstPublishYear ? `First published ${book.firstPublishYear}` : null;
  return [book.author || 'Unknown author', year];
}

function setStatus(node, message, kind = '') {
  node.textContent = message;
  node.className = `status ${kind}`.trim();
}
