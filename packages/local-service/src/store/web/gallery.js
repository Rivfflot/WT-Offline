// Image gallery and on-demand playback for public demo clips.
'use strict';

const galleryPlayers = new WeakMap();

function stopStoreGallery(root) {
  const stage = root.querySelector('.media-stage');
  galleryPlayers.get(stage)?.();
}

function galleryItems(product) {
  const { screenshots, videos } = WtoUi.storeMedia(product.id);
  const cover = () => productImage(product);
  const demoStill = screenshots[0] ? () => productScreenshot(product, screenshots[0]) : cover;
  const entries = videos.map((sources, index) => ({
    label: videos.length === 1 ? t('video') : t('videoNumber', { index: index + 1 }),
    image: demoStill,
    sources,
  }));
  screenshots.forEach((url, index) => {
    entries.push({ label: t('screenshot', { index: index + 1 }), image: () => WtoUi.tieredImg([url], [], ''), screenshot: true });
  });
  entries.push({ label: t('cover'), image: cover });
  if (product.vehicles && (videos.length || screenshots.length || product.vehicles.length > 1)) {
    for (const vehicle of product.vehicles) {
      entries.push({ label: WtoUi.text(vehicle.title), image: () => WtoUi.vehicleImg(vehicle.unitName, '') });
    }
  }
  return entries;
}

function playStoreClip(stage, sources, poster, onReady, onUnavailable) {
  galleryPlayers.get(stage)?.();
  const video = document.createElement('video');
  video.controls = true;
  video.playsInline = true;
  if (poster) video.poster = poster;
  const playable = sources.filter((url) => video.canPlayType(/\.webm(?:$|\?)/i.test(url) ? 'video/webm' : 'video/mp4'));
  let nextSource = 0;
  let timer;

  function dispose() {
    clearTimeout(timer);
    galleryPlayers.delete(stage);
    video.onerror = video.oncanplay = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
  }

  function attempt() {
    clearTimeout(timer);
    const url = playable[nextSource++];
    if (!url) {
      dispose();
      onUnavailable();
      return;
    }
    video.src = url;
    timer = setTimeout(attempt, 5500);
    void video.play().catch(() => {});
  }

  video.onerror = attempt;
  video.oncanplay = () => {
    clearTimeout(timer);
    onReady();
  };
  stage.replaceChildren(video);
  galleryPlayers.set(stage, dispose);
  attempt();
}

function appendGalleryImage(container, item, placeholder) {
  const image = item.image();
  if (item.screenshot && !image.naturalWidth) {
    const pending = makeElement('span', 'media-placeholder', placeholder);
    image.addEventListener('load', () => pending.remove(), { once: true });
    container.append(pending);
  }
  container.append(image);
  return image;
}

function mountStoreGallery(root, product) {
  const items = galleryItems(product);
  root.innerHTML = '<div class="media-stage"></div><div class="media-navigation"><button type="button">‹</button>'
    + '<div class="media-thumbs"></div><button type="button">›</button></div>'
    + '<div class="media-caption"><span class="media-label"></span><span class="media-position"></span></div>'
    + '<p class="media-status" role="status" hidden></p>';
  root.setAttribute('aria-label', t('gallery'));
  const stage = root.querySelector('.media-stage');
  const nav = root.querySelector('.media-navigation');
  const rail = root.querySelector('.media-thumbs');
  const [prev, next] = nav.querySelectorAll('button');
  const caption = root.querySelector('.media-caption');
  const status = root.querySelector('.media-status');
  let active = 0;

  function showImage(item, showPlay) {
    stage.replaceChildren();
    const image = appendGalleryImage(stage, item, t('screenshotPending'));
    image.loading = 'eager';
    image.alt = item.label;
    if (!showPlay) return;
    const play = storeButton('media-play', '▶ ' + t('playVideo'));
    play.onclick = () => playItem(item);
    stage.append(play);
  }

  function playItem(item) {
    const image = stage.querySelector('img');
    const poster = image?.currentSrc || image?.getAttribute('src');
    status.textContent = t('videoLoading');
    status.hidden = false;
    playStoreClip(stage, item.sources, poster, () => { status.hidden = true; }, () => {
      showImage(item, true);
      status.textContent = t('videoUnavailable');
      status.hidden = false;
    });
  }

  function select(index, play = false, scroll = true) {
    if (index < 0 || index >= items.length) return;
    stopStoreGallery(root);
    buttons[active].setAttribute('aria-pressed', 'false');
    active = index;
    const item = items[index];
    const button = buttons[index];
    button.setAttribute('aria-pressed', 'true');
    if (scroll) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    prev.disabled = index === 0;
    next.disabled = index === items.length - 1;
    caption.querySelector('.media-label').textContent = item.label;
    caption.querySelector('.media-position').textContent = (index + 1) + ' / ' + items.length;
    status.hidden = true;
    showImage(item, !!item.sources);
    if (play && item.sources) playItem(item);
  }

  const buttons = items.map((item, index) => {
    const button = storeButton('media-thumb');
    button.setAttribute('aria-label', item.label);
    button.setAttribute('aria-pressed', 'false');
    button.title = item.label;
    appendGalleryImage(button, item, item.label);
    if (item.sources) button.append(makeElement('span', 'thumb-play', '▶'));
    button.onclick = () => select(index, true);
    return button;
  });
  prev.setAttribute('aria-label', t('previousMedia'));
  next.setAttribute('aria-label', t('nextMedia'));
  prev.onclick = () => select(active - 1);
  next.onclick = () => select(active + 1);
  rail.append(...buttons);
  rail.onkeydown = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    select(active + (event.key === 'ArrowRight' ? 1 : -1));
    buttons[active].focus({ preventScroll: true });
  };
  nav.hidden = caption.hidden = items.length === 1;
  select(0, false, false);
}
