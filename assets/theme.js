/* Kushal Mangal theme. No build step and no libraries. */
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Messages ---------- */
  let toastTimer;
  function toast(message) {
    const el = $('[data-toast]');
    if (!el) return;
    // An open dialog covers the rest of the page, so the message has to be inside it to be seen and read out.
    const home = $$('dialog[open]').at(-1) || document.body;
    if (el.parentElement !== home) home.append(el);
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 4000);
  }

  /* ---------- Light and dark ---------- */
  const deviceDark = matchMedia('(prefers-color-scheme: dark)');

  function setScheme(scheme) {
    document.documentElement.dataset.theme = scheme;
    $$('[data-scheme-toggle]').forEach((button) => button.setAttribute('aria-pressed', String(scheme === 'dark')));
  }

  function savedScheme() {
    try { return localStorage.getItem('color-scheme'); } catch { return null; }
  }

  setScheme(document.documentElement.dataset.theme || 'light');
  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-scheme-toggle]')) return;
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setScheme(next);
    try { localStorage.setItem('color-scheme', next); } catch { /* Private mode: the choice lasts for this page. */ }
  });
  // Follow the device until the visitor picks for themselves.
  deviceDark.addEventListener('change', () => {
    if ($('[data-scheme-toggle][data-follow-device]') && !savedScheme()) setScheme(deviceDark.matches ? 'dark' : 'light');
  });
  document.addEventListener('shopify:section:load', () => setScheme(document.documentElement.dataset.theme));

  /* ---------- Drawers, dialogs and menus ---------- */
  function openDialog(id) {
    const dialog = document.getElementById(id);
    if (!dialog || dialog.open) return false;
    dialog.showModal();
    return true;
  }

  function closeDropdowns(except) {
    $$('[data-dropdown] > button[aria-expanded="true"]').forEach((button) => {
      if (button !== except) button.setAttribute('aria-expanded', 'false');
    });
  }

  document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-open]');
    if (opener && !(event.metaKey || event.ctrlKey || event.shiftKey)) {
      if (document.getElementById(opener.dataset.open)) {
        event.preventDefault();
        openDialog(opener.dataset.open);
      }
    }

    if (event.target.closest('[data-close]')) event.target.closest('dialog')?.close();
    if (event.target.matches('dialog')) {
      const box = event.target.getBoundingClientRect();
      const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) event.target.close();
    }

    const menuButton = event.target.closest('[data-dropdown] > button');
    if (menuButton) {
      const open = menuButton.getAttribute('aria-expanded') === 'true';
      closeDropdowns(menuButton);
      menuButton.setAttribute('aria-expanded', String(!open));
    } else if (!event.target.closest('[data-dropdown]')) {
      closeDropdowns();
    }

    const video = event.target.closest('[data-video]');
    if (video) {
      const iframe = document.createElement('iframe');
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.dataset.video)}?autoplay=1&rel=0&playsinline=1`;
      iframe.title = video.dataset.title;
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      video.replaceWith(iframe);
      iframe.focus();
    }

    const role = event.target.closest('[data-role]');
    if (role) {
      const select = $('#career-role');
      if (select) {
        event.preventDefault();
        select.value = role.dataset.role;
        select.form.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
        $('#career-name').focus({ preventScroll: true });
      }
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const open = $('[data-dropdown] > button[aria-expanded="true"]');
    if (open) {
      closeDropdowns();
      open.focus();
    }
  });
  document.addEventListener('focusin', (event) => {
    if (!event.target.closest('[data-dropdown]')) closeDropdowns();
  });

  /* ---------- Glass: reflections follow the pointer, edges bend what is behind ---------- */
  const glass = '.button--glass, .nav button, .nav__pages a, .header__bar .icon-button';
  // Only Chromium can use an SVG filter on a backdrop. Other browsers keep the plain CSS glass.
  const canBend = Boolean(window.chrome || navigator.userAgentData) && !matchMedia('(prefers-reduced-transparency: reduce)').matches;
  let lensRoot;
  let lensCount = 0;

  // Draws how far each pixel moves: nothing in the middle, more towards the rounded edge.
  function lensMap(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    const image = context.createImageData(width, height);
    const radius = Math.min(width, height) / 2;
    const depth = radius * 0.85;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const px = x + 0.5 - width / 2;
        const py = y + 0.5 - height / 2;
        const qx = Math.sign(px) * Math.max(Math.abs(px) - (width / 2 - radius), 0);
        const qy = Math.sign(py) * Math.max(Math.abs(py) - (height / 2 - radius), 0);
        const length = Math.hypot(qx, qy) || 1;
        const edge = Math.min(Math.max(1 - (radius - length) / depth, 0), 1);
        const bend = edge * edge * 127;
        image.data.set([128 - (qx / length) * bend, 128 - (qy / length) * bend, 128, 255], (y * width + x) * 4);
      }
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }

  function addLens(el) {
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const size = `${width}x${height}`;
    if (!canBend || !width || !height || el.dataset.lens === size) return;
    el.dataset.lens = size;
    if (!lensRoot) {
      lensRoot = document.createElement('div');
      lensRoot.setAttribute('aria-hidden', 'true');
      lensRoot.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      document.body.append(lensRoot);
    }
    const id = `lens-${lensCount += 1}`;
    const map = lensMap(width, height);
    const filter = (name, scale) => `<filter id="${name}" x="0" y="0" width="${width}" height="${height}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${map}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
    lensRoot.insertAdjacentHTML('beforeend', `<svg width="0" height="0">${filter(id, height * 0.7)}${filter(`${id}-deep`, height * 1.3)}</svg>`);
    el.style.setProperty('--lens', `url(#${id})`);
    el.style.setProperty('--lens-deep', `url(#${id}-deep)`);
  }

  document.addEventListener('pointermove', (event) => {
    const el = event.target.closest?.(glass);
    if (!el) return;
    addLens(el);
    const box = el.getBoundingClientRect();
    el.style.setProperty('--glass-x', `${event.clientX - box.left}px`);
    el.style.setProperty('--glass-y', `${event.clientY - box.top}px`);
  }, { passive: true });

  // Keeps the pressed look long enough to be seen on a quick tap.
  document.addEventListener('pointerdown', (event) => {
    const el = event.target.closest?.(glass);
    if (!el) return;
    addLens(el);
    el.classList.add('is-pressed');
    setTimeout(() => el.classList.remove('is-pressed'), 450);
  }, { passive: true });

  /* ---------- Jaggery-making film: plays while it is on screen, and the steps follow it ---------- */
  $$('[data-making]').forEach((film) => {
    const video = $('[data-making-video]', film);
    const toggle = $('[data-making-toggle]', film);
    const steps = $$('[data-making-step]', film);
    if (!video) return;
    let stopped = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const play = () => { if (video.dataset.src) { video.src = video.dataset.src; delete video.dataset.src; } video.muted = true; video.play().catch(() => {}); };
    const show = () => {
      const now = steps.filter((step) => Number(step.dataset.makingStep) <= video.currentTime + 0.05).pop();
      steps.forEach((step) => { if (step === now) step.setAttribute('aria-current', 'step'); else step.removeAttribute('aria-current'); });
    };
    ['play', 'pause'].forEach((name) => video.addEventListener(name, () => {
      film.classList.toggle('is-playing', !video.paused);
      toggle.setAttribute('aria-label', video.paused ? 'Play the film' : 'Pause the film');
    }));
    video.addEventListener('timeupdate', show);
    toggle.addEventListener('click', () => { stopped = !video.paused; if (stopped) video.pause(); else play(); });
    steps.forEach((step) => step.addEventListener('click', () => {
      const go = () => { video.currentTime = Number(step.dataset.makingStep) + 0.3; show(); };
      stopped = false;
      play();
      if (video.readyState) go(); else video.addEventListener('loadedmetadata', go, { once: true });
    }));
    new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) video.pause(); else if (!stopped) play(); }, { threshold: 0.25 }).observe(video);
  });

  /* ---------- Certificates and achievements ---------- */
  function setUpCarousel(root) {
    const track = $('[data-carousel-track]', root);
    const arrows = $('[data-carousel-arrows]', root);
    const previous = $('[data-carousel-prev]', root);
    const next = $('[data-carousel-next]', root);
    const update = () => {
      const end = track.scrollWidth - track.clientWidth;
      arrows.hidden = end < 8;
      previous.disabled = track.scrollLeft < 8;
      next.disabled = track.scrollLeft > end - 8;
    };
    const move = (direction) => track.scrollBy({ left: direction * track.clientWidth * 0.8, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    previous.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    track.addEventListener('scroll', update, { passive: true });
    new ResizeObserver(update).observe(track);
  }
  $$('[data-carousel]').forEach(setUpCarousel);
  document.addEventListener('shopify:section:load', (event) => {
    $$('[data-carousel]', event.target).forEach(setUpCarousel);
    placeCane();
  });

  /* ---------- Rows that swipe sideways on phones ---------- */
  function setUpRail(rail) {
    // Someone using a keyboard needs to reach a row that scrolls. One that fits needs no extra stop.
    new ResizeObserver(() => {
      if (rail.scrollWidth > rail.clientWidth + 4) rail.tabIndex = 0;
      else rail.removeAttribute('tabindex');
    }).observe(rail);
    const chosen = $('[aria-current]', rail);
    if (chosen) rail.scrollLeft = chosen.offsetLeft - rail.offsetLeft - (rail.clientWidth - chosen.offsetWidth) / 2;
  }
  $$('[data-rail]').forEach(setUpRail);
  document.addEventListener('shopify:section:load', (event) => $$('[data-rail]', event.target).forEach(setUpRail));

  /* ---------- Gift message: only sent when the panel is open ---------- */
  $$('[data-gift]').forEach((panel) => {
    const fields = $('fieldset', panel);
    const sync = () => { fields.disabled = !panel.open; };
    if (new URLSearchParams(location.search).has('gift')) panel.open = true;
    sync();
    panel.addEventListener('toggle', sync);
  });

  /* ---------- Bag ---------- */
  function drawerSectionId() {
    return $('[data-cart-drawer]')?.dataset.sectionId;
  }

  function renderCart(html) {
    const fresh = $('[data-cart]', new DOMParser().parseFromString(html, 'text/html'));
    const current = $('[data-cart]');
    if (!fresh || !current) return;
    current.replaceWith(fresh);
    $$('[data-cart-count]').forEach((badge) => {
      badge.textContent = fresh.dataset.count;
      badge.hidden = fresh.dataset.count === '0';
    });
  }

  async function postCart(url, body) {
    const response = await fetch(url, {
      method: 'POST',
      headers: body instanceof FormData ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body instanceof FormData ? body : JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (response.ok && data) return data;
    // Shopify writes its description for shoppers. Other errors are not fit to show.
    const error = new Error(`The bag answered ${response.status}`);
    if (typeof data?.description === 'string') error.forShopper = data.description;
    throw error;
  }

  // The bag page reloads after a change, so a note that is still being written is saved first.
  async function saveNote() {
    const note = $('#cart-note');
    if (note && note.value !== note.defaultValue) await postCart(window.themeRoutes.cartUpdate, { note: note.value });
  }

  document.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-add-form]');
    if (!form || !window.themeRoutes) return;
    event.preventDefault();
    const button = event.submitter || $('[type="submit"]', form);
    button?.setAttribute('aria-busy', 'true');
    try {
      await saveNote();
      const body = new FormData(form);
      body.append('sections', drawerSectionId());
      const data = await postCart(window.themeRoutes.cartAdd, body);
      if ($('[data-cart-page]')) return location.reload();
      renderCart(data.sections[drawerSectionId()]);
      openDialog('cart-drawer');
    } catch (error) {
      toast(error.forShopper || 'We could not add that to your bag. Check your connection and try again.');
    } finally {
      button?.removeAttribute('aria-busy');
    }
  });

  document.addEventListener('click', async (event) => {
    const link = event.target.closest('[data-cart-change]');
    if (!link || !window.themeRoutes) return;
    event.preventDefault();
    const area = link.closest('[data-cart], .cart-page');
    area?.setAttribute('aria-busy', 'true');
    try {
      await saveNote();
      const data = await postCart(window.themeRoutes.cartChange, {
        line: Number(link.closest('[data-line]').dataset.line),
        quantity: Number(link.dataset.cartChange),
        sections: [drawerSectionId()],
      });
      if (link.closest('[data-cart-page]')) return location.reload();
      renderCart(data.sections[drawerSectionId()]);
      $('#cart-drawer [data-close]')?.focus();
    } catch (error) {
      toast(error.forShopper || 'We could not change your bag. Check your connection and try again.');
      area?.removeAttribute('aria-busy');
    }
  });

  /* ---------- Search suggestions ---------- */
  $$('[data-search]').forEach((form) => {
    const input = $('[type="search"]', form);
    const results = $('[data-search-results]', form);
    let timer;
    let request;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      request?.abort();
      const term = input.value.trim();
      if (term.length < 2) {
        results.replaceChildren();
        return;
      }
      timer = setTimeout(async () => {
        request = new AbortController();
        const query = new URLSearchParams({ q: term, section_id: 'predictive-search', 'resources[type]': 'product', 'resources[limit]': '6' });
        try {
          const response = await fetch(`${window.themeRoutes.suggest}?${query}`, { signal: request.signal });
          if (!response.ok) return;
          const page = new DOMParser().parseFromString(await response.text(), 'text/html');
          results.replaceChildren(...page.body.querySelectorAll('.search-results, .search-results__none'));
        } catch (error) { /* a newer search replaced this one */ }
      }, 250);
    });
  });

  /* ---------- Picture gallery ---------- */
  function goToSlide(gallery, index) {
    const track = $('[data-gallery-track]', gallery);
    const slide = track.children[index];
    if (slide) track.scrollTo({ left: slide.offsetLeft - track.offsetLeft, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  }

  $$('[data-gallery]').forEach((gallery) => {
    const track = $('[data-gallery-track]', gallery);
    const slides = [...track.children];
    const thumbs = $$('[data-gallery-go]', gallery);
    let current = 0;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.find((entry) => entry.isIntersecting);
      if (!visible) return;
      current = slides.indexOf(visible.target);
      thumbs.forEach((thumb, i) => {
        if (i === current) thumb.setAttribute('aria-current', 'true');
        else thumb.removeAttribute('aria-current');
      });
    }, { root: track, threshold: 0.6 });
    slides.forEach((slide) => observer.observe(slide));

    const step = (by) => goToSlide(gallery, (current + by + slides.length) % slides.length);
    thumbs.forEach((thumb) => thumb.addEventListener('click', () => goToSlide(gallery, Number(thumb.dataset.galleryGo))));
    $('[data-gallery-prev]', gallery)?.addEventListener('click', () => step(-1));
    $('[data-gallery-next]', gallery)?.addEventListener('click', () => step(1));
    track.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      step(event.key === 'ArrowRight' ? 1 : -1);
    });
  });

  /* ---------- Product page ---------- */
  $$('[data-product]').forEach((root) => {
    const form = $('#product-form', root);
    if (!form) return;
    const variants = JSON.parse($('[data-variants]', root).textContent);
    const radios = $$('[data-option]', root);
    const idInput = $('input[name="id"]', form);
    const buttons = $$('[data-add-button]', root);
    const bar = $('[data-buy-bar]', root);

    // On phones the bar takes over once the main button has scrolled away.
    if (bar) {
      new IntersectionObserver(([entry]) => {
        bar.classList.toggle('is-visible', !entry.isIntersecting);
        document.body.classList.toggle('has-buy-bar', !entry.isIntersecting);
      }, { rootMargin: '-70px 0px 20000px 0px' }).observe(buttons[0]); // Still below the screen counts as in view.
    }

    const showMedia = (id) => {
      const slides = $$('[data-gallery-track] > li', root);
      const index = slides.findIndex((slide) => slide.dataset.mediaId === String(id));
      if (index >= 0) goToSlide($('[data-gallery]', root), index);
    };

    $('[data-qty]', form).addEventListener('click', (event) => {
      const step = event.target.closest('[data-step]');
      if (!step) return;
      const input = $('input', event.currentTarget);
      input.value = Math.max(1, (Number(input.value) || 1) + Number(step.dataset.step));
    });

    const chosen = () => radios.filter((radio) => radio.checked).map((radio) => radio.value);
    const find = (options) => variants.find((variant) => variant.options.every((value, i) => value === options[i]));

    function markUnavailable() {
      const options = chosen();
      radios.forEach((radio) => {
        const test = [...options];
        test[radio.dataset.option - 1] = radio.value;
        radio.classList.toggle('is-unavailable', !find(test)?.available);
      });
    }

    radios.forEach((radio) => radio.addEventListener('change', () => {
      const variant = find(chosen());
      markUnavailable();
      buttons.forEach((button) => {
        button.disabled = !variant?.available;
        button.textContent = !variant ? 'Not made in this combination' : variant.available ? 'Add to bag' : 'Sold out';
      });
      if (!variant) return;
      idInput.value = variant.id;
      $$('[data-price]', root).forEach((price) => { price.innerHTML = variant.price; });
      if (variant.media) showMedia(variant.media);
      const url = new URL(location.href);
      url.searchParams.set('variant', variant.id);
      history.replaceState(null, '', url);
    }));
    if (radios.length) markUnavailable();
  });

  /* ---------- Small helpers ---------- */
  $$('[data-auto-submit]').forEach((select) => select.addEventListener('change', () => select.form.requestSubmit()));

  $$('[data-faq]').forEach((root) => {
    const input = $('[data-faq-filter]', root);
    input.addEventListener('input', () => {
      const term = input.value.trim().toLowerCase();
      let matches = 0;
      $$('details', root).forEach((item) => {
        const match = item.textContent.toLowerCase().includes(term);
        item.hidden = !match;
        if (match) matches += 1;
      });
      $('[data-faq-none]', root).hidden = matches > 0;
    });
  });

  // Show a form dialog again after Shopify reloads the page with its result.
  $$('dialog .form-success, dialog .form-error').forEach((el) => {
    const dialog = el.closest('dialog');
    if (dialog && !dialog.open) dialog.showModal();
  });

  // The background video is decoration, so it stays still for people who ask for less motion.
  if (reducedMotion.matches) {
    $$('[data-hero-video]').forEach((video) => {
      video.removeAttribute('autoplay');
      video.pause();
    });
  }

  /* ---------- Reels in the hero ----------
     Plays one video at a time and moves to the next one when it ends.
     Each kind of reel gives back the same small set of actions:
       play(), pause(), stop(), setMuted(bool)
     and calls onEnd() when finished and onProgress(0..1) while playing. */

  let youtubeApi;
  function loadYouTube() {
    youtubeApi ||= new Promise((resolve, reject) => {
      if (window.YT?.Player) return resolve(window.YT);
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        resolve(window.YT);
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = () => {
        youtubeApi = null;
        reject(new Error('YouTube could not be loaded'));
      };
      document.head.append(script);
    });
    return youtubeApi;
  }

  function youtubeId(link) {
    return link.match(/(?:youtu\.be\/|\/shorts\/|\/embed\/|\/live\/|[?&]v=)([\w-]{11})/)?.[1];
  }
  function instagramCode(link) {
    return link.match(/instagram\.com\/(?:[\w.]+\/)?(?:reels?|p|tv)\/([\w-]+)/)?.[1];
  }

  // Counts time only while running. Used where no real video tells us when it ends.
  function createTimer(seconds, hooks) {
    let elapsed = 0;
    let last = 0;
    let frame = 0;
    const tick = (now) => {
      elapsed += Math.min(now - last, 250);
      last = now;
      hooks.onProgress(Math.min(elapsed / (seconds * 1000), 1));
      if (elapsed >= seconds * 1000) {
        frame = 0;
        hooks.onEnd();
      } else {
        frame = requestAnimationFrame(tick);
      }
    };
    return {
      start() {
        if (frame) return;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      },
      pause() {
        cancelAnimationFrame(frame);
        frame = 0;
      },
      reset() {
        this.pause();
        elapsed = 0;
      },
    };
  }

  const reelKinds = {
    sample(slide, hooks) {
      const timer = createTimer(Number(slide.dataset.seconds), hooks);
      return { play: () => timer.start(), pause: () => timer.pause(), stop: () => timer.reset(), setMuted() {} };
    },

    file(slide, hooks) {
      const video = $('video', slide);
      let wanted = false;
      video.muted = true;
      video.addEventListener('ended', hooks.onEnd);
      video.addEventListener('timeupdate', () => {
        if (video.duration) hooks.onProgress(video.currentTime / video.duration);
      });
      video.addEventListener('error', hooks.onFail);
      $$('source', video).at(-1)?.addEventListener('error', hooks.onFail);
      return {
        play() {
          wanted = true;
          video.play().catch((error) => {
            if (!wanted || error.name === 'AbortError') return;
            if (error.name === 'NotAllowedError') hooks.onBlocked();
            else hooks.onFail();
          });
        },
        pause() {
          wanted = false;
          video.pause();
        },
        stop() {
          wanted = false;
          video.pause();
          video.currentTime = 0;
        },
        setMuted(muted) { video.muted = muted; },
      };
    },

    youtube(slide, hooks) {
      const id = youtubeId(slide.dataset.link);
      let player;
      let ready = false;
      let wanted = false;
      let muted = true;
      let poll;
      let created = false;

      async function create() {
        created = true;
        try {
          const YT = await loadYouTube();
          const holder = document.createElement('div');
          $('[data-reel-frame]', slide).replaceChildren(holder);
          player = new YT.Player(holder, {
            videoId: id,
            host: 'https://www.youtube-nocookie.com',
            playerVars: { autoplay: 0, mute: 1, playsinline: 1, controls: 0, rel: 0, disablekb: 1, fs: 0, origin: location.origin },
            events: {
              onReady() {
                ready = true;
                player.getIframe().title = slide.getAttribute('aria-label');
                player.getIframe().tabIndex = -1;
                if (muted) player.mute(); else player.unMute();
                if (wanted) player.playVideo();
              },
              onStateChange(event) {
                clearInterval(poll);
                if (event.data === YT.PlayerState.ENDED && wanted) hooks.onEnd();
                if (event.data === YT.PlayerState.PLAYING) {
                  if (!wanted) return player.pauseVideo();
                  poll = setInterval(() => hooks.onProgress(player.getCurrentTime() / (player.getDuration() || 1)), 200);
                }
              },
              onError: hooks.onFail,
            },
          });
        } catch (error) {
          created = false;
          hooks.onFail();
        }
      }

      return {
        play() {
          if (!id) return hooks.onFail();
          wanted = true;
          if (ready) player.playVideo();
          else if (!created) create();
        },
        pause() {
          wanted = false;
          if (ready) player.pauseVideo();
        },
        stop() {
          wanted = false;
          clearInterval(poll);
          if (ready) {
            player.pauseVideo();
            player.seekTo(0, true);
          }
        },
        setMuted(value) {
          muted = value;
          if (ready) player[value ? 'mute' : 'unMute']();
        },
      };
    },

    // Instagram's embed cannot autoplay or report when a reel ends, so this one runs on a clock.
    // When a visitor taps into the reel, the clock starts again so they can watch it.
    instagram(slide, hooks) {
      const code = instagramCode(slide.dataset.link);
      const frame = $('[data-reel-frame]', slide);
      const timer = createTimer(Number(slide.dataset.seconds), hooks);
      let running = false;
      window.addEventListener('blur', () => {
        if (!running || !frame.contains(document.activeElement)) return;
        timer.reset();
        timer.start();
      });
      return {
        play() {
          if (!code) return hooks.onFail();
          if (!frame.firstElementChild) {
            const iframe = document.createElement('iframe');
            iframe.src = `https://www.instagram.com/reel/${code}/embed/`;
            iframe.title = slide.getAttribute('aria-label');
            iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
            iframe.referrerPolicy = 'strict-origin-when-cross-origin';
            frame.append(iframe);
          }
          running = true;
          timer.start();
        },
        pause() {
          running = false;
          timer.pause();
        },
        stop() {
          running = false;
          timer.reset();
          frame.replaceChildren();
        },
        setMuted() {},
      };
    },
  };

  function setUpReels(root) {
    if (root.dataset.ready) return;
    root.dataset.ready = 'true';
    const slides = $$('[data-reel]', root);
    const bars = $$('.reels__progress i', root);
    const playButton = $('[data-reel-play]', root);
    const muteButton = $('[data-reel-mute]', root);
    let current = 0;
    let userPaused = reducedMotion.matches;
    let onScreen = false;
    let muted = true;
    let failures = 0;

    const reels = slides.map((slide, index) => reelKinds[slide.dataset.reel](slide, {
      onEnd() {
        if (index !== current) return;
        failures = 0;
        show(current + 1);
      },
      onProgress(value) {
        if (index !== current) return;
        failures = 0;
        bars[index].style.transform = `scaleX(${value})`;
      },
      // Skip a video that cannot play. Stop once every one of them has failed in a row.
      onFail() {
        if (index !== current) return;
        failures += 1;
        if (failures < slides.length) show(current + 1);
        else pauseByUser();
      },
      onBlocked: pauseByUser,
    }));

    function pauseByUser() {
      userPaused = true;
      update();
    }

    function update() {
      const playing = !userPaused && onScreen && !document.hidden;
      root.classList.toggle('is-playing', !userPaused);
      playButton.setAttribute('aria-label', userPaused ? 'Play video' : 'Pause video');
      reels[current][playing ? 'play' : 'pause']();
    }

    function show(index) {
      reels[current].stop();
      slides[current].classList.remove('is-active');
      current = (index + slides.length) % slides.length;
      slides[current].classList.add('is-active');
      bars.forEach((bar, i) => { bar.style.transform = `scaleX(${i < current ? 1 : 0})`; });
      const kind = slides[current].dataset.reel;
      root.classList.toggle('has-instagram', kind === 'instagram');
      muteButton.hidden = kind !== 'file' && kind !== 'youtube';
      reels[current].setMuted(muted);
      update();
    }

    playButton.addEventListener('click', () => {
      userPaused = !userPaused;
      failures = 0;
      update();
    });
    muteButton.addEventListener('click', () => {
      muted = !muted;
      root.classList.toggle('has-sound', !muted);
      muteButton.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
      reels[current].setMuted(muted);
    });
    $('[data-reel-prev]', root)?.addEventListener('click', () => show(current - 1));
    $('[data-reel-next]', root)?.addEventListener('click', () => show(current + 1));

    // Swipe sideways to change the reel.
    let touch;
    root.addEventListener('touchstart', (event) => { [touch] = event.touches; }, { passive: true });
    root.addEventListener('touchend', (event) => {
      const [end] = event.changedTouches;
      const x = end.clientX - touch.clientX;
      if (slides.length > 1 && Math.abs(x) > 40 && Math.abs(x) > Math.abs(end.clientY - touch.clientY) * 1.5) show(current + (x < 0 ? 1 : -1));
    }, { passive: true });

    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    }, { threshold: 0.4 }).observe(root);
    document.addEventListener('visibilitychange', update);

    // Jump to a reel when it is selected in the Shopify theme editor.
    root.addEventListener('shopify:block:select', (event) => {
      const index = slides.indexOf(event.target);
      if (index >= 0) show(index);
    });

    show(0);
  }

  // Over the hero the reel is see-through so the products show. Pointing at it reveals it (theme.css);
  // the button does the same for touch and keyboards, and a tap elsewhere lets it fade again.
  $$('[data-reveal]').forEach((box) => {
    const button = $('[data-reveal-button]', box);
    const open = (value) => box.classList.toggle('is-open', value);
    button.addEventListener('click', () => { open(true); $('[data-reel-play]', box).focus({ preventScroll: true }); });
    document.addEventListener('pointerdown', (event) => { if (!box.contains(event.target)) open(false); });
    box.addEventListener('keydown', (event) => { if (event.key === 'Escape') { open(false); document.activeElement.blur(); } });
  });

  const setUpAllReels = (root = document) => $$('[data-reels]', root).forEach(setUpReels);
  setUpAllReels();
  document.addEventListener('shopify:section:load', (event) => setUpAllReels(event.target));
})();
