async function loadClassics() {
  const status = document.getElementById('status');
  try {
    const data = await api('/api/search?q=classic+novels&limit=12');
    const slides = document.getElementById('slides');

    data.books.forEach((book) => {
      const [author] = bookByline(book);
      slides.append(
        el(
          'a',
          {
            class: 'swiper-slide',
            href: `search.html?q=${encodeURIComponent(book.title)}`,
            style: 'text-decoration:none',
          },
          coverNode(book.coverId, book.title),
          el('b', {}, book.title),
          el('span', {}, author)
        )
      );
    });

    document.getElementById('classics').hidden = false;
    status.textContent = '';

    new Swiper('#classics', {
      slidesPerView: 'auto',
      spaceBetween: 16,
      navigation: { nextEl: '.swiper-button-next', prevEl: '.swiper-button-prev' },
      pagination: { el: '.swiper-pagination', clickable: true },
      a11y: { enabled: true },
    });
  } catch (err) {
    setStatus(status, `Could not load the carousel: ${err.message}`, 'error');
  }
}

window.addEventListener('load', loadClassics);
