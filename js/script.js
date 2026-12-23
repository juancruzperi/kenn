// Navegación entre secciones: fade azul marino, sin recorrer la página.
// El scroll normal y el PLAY que abre la experiencia secreta no se modifican.
const kennNavigateTo = (() => {
  'use strict';

  const veil = document.querySelector('[data-kenn-navigation-fade]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fadeMs = 270;
  let busy = false;

  function navigate(target, hash = '') {
    if (!target || target.closest('[hidden], [inert]') || !target.getClientRects().length) {
      return false;
    }
    if (busy) return true;

    const jump = () => {
      // Destino instantáneo mientras la pantalla está tapada.
      // En el inicio, el scroll debe quedar exactamente en cero.
      if (target.id === 'inicio') {
        window.scrollTo({ top: 0, behavior: 'instant' });
      } else {
        target.scrollIntoView({ behavior: 'instant', block: 'start' });
      }
      if (window.ScrollTrigger) window.ScrollTrigger.update();

      // Actualizar la URL sin provocar otro salto de ancla.
      if (hash && window.history && window.history.replaceState) {
        window.history.replaceState(null, '', hash);
      }
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
        target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
      }
      target.focus({ preventScroll: true });
    };

    if (reducedMotion.matches || !veil) {
      jump();
      return true;
    }

    busy = true;
    veil.classList.add('is-active');

    window.setTimeout(() => {
      jump();
      // Dos cuadros para fijar el destino y actualizar ScrollTrigger
      // antes de dejarlo ver: ningún tramo intermedio queda expuesto.
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          veil.classList.remove('is-active');
          window.setTimeout(() => { busy = false; }, fadeMs);
        });
      });
    }, fadeMs);

    return true;
  }

  // Logo, DALE PLAY y Volver al inicio comparten la misma transición.
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[data-kenn-nav]');
    if (!link) return;
    const hash = link.hash;
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    if (!target || target.closest('[hidden], [inert]')) return;
    event.preventDefault();
    navigate(target, hash);
  });

  return navigate;
})();

(() => {
  'use strict';

  const instances = new WeakMap();

  function initHeader(header) {
    if (!header) return () => {};
    if (instances.has(header)) return instances.get(header);

    const button = header.querySelector('.menu-toggle');
    const menu = document.getElementById(button.getAttribute('aria-controls'));
    const links = [...menu.querySelectorAll('a[href^="#"]')];
    const events = new AbortController();
    const options = { signal: events.signal };
    const directionThreshold = 10;
    const topThreshold = 8;
    let open = false;
    let frame = 0;
    let previousY = window.scrollY;
    let distance = 0;
    let savedScroll = 0;
    let bodyStyles = [];
    let backgroundStates = [];

    function updateScroll() {
      frame = 0;
      if (open) return;
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.max(0, Math.min(window.scrollY, maxY));
      const delta = y - previousY;
      previousY = y;
      header.classList.toggle('is-solid', y > topThreshold);

      if (y <= topThreshold) {
        header.classList.remove('is-hidden');
        distance = 0;
        return;
      }
      if (delta === 0) return;
      distance = Math.sign(delta) === Math.sign(distance) ? distance + delta : delta;
      if (Math.abs(distance) >= directionThreshold) {
        header.classList.toggle('is-hidden', distance > 0);
        distance = 0;
      }
    }

    function scheduleScroll() {
      if (!frame && !open) frame = requestAnimationFrame(updateScroll);
    }

    function lockPage() {
      savedScroll = window.scrollY;
      const properties = ['position', 'top', 'left', 'right', 'overflow', 'padding-right'];
      bodyStyles = properties.map(name => [name, document.body.style.getPropertyValue(name),
        document.body.style.getPropertyPriority(name)]);
      const scrollbar = window.innerWidth - document.documentElement.clientWidth;
      const padding = parseFloat(getComputedStyle(document.body).paddingRight) || 0;
      Object.assign(document.body.style, {
        position: 'fixed', top: `${-savedScroll}px`, left: '0', right: '0', overflow: 'hidden',
        paddingRight: `${padding + scrollbar}px`,
      });
      // Aislar también las futuras secciones sin cambiar su estado inert original.
      backgroundStates = [...document.body.children]
        .filter(element => element !== header && element !== menu && element.tagName !== 'SCRIPT')
        .map(element => [element, element.inert]);
      backgroundStates.forEach(([element]) => { element.inert = true; });
    }

    function unlockPage() {
      bodyStyles.forEach(([name, value, priority]) => {
        if (value) document.body.style.setProperty(name, value, priority);
        else document.body.style.removeProperty(name);
      });
      backgroundStates.forEach(([element, inert]) => { element.inert = inert; });
      window.scrollTo({ top: savedScroll, behavior: 'instant' });
      previousY = savedScroll;
      distance = 0;
    }

    function setMenu(nextOpen) {
      if (open === nextOpen) return;
      open = nextOpen;
      if (open) {
        lockPage();
        menu.inert = false;
        menu.removeAttribute('aria-hidden');
      } else {
        // Mover el foco antes de ocultar el árbol accesible del menú.
        button.focus({ preventScroll: true });
        menu.inert = true;
        menu.setAttribute('aria-hidden', 'true');
        unlockPage();
      }
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
      menu.classList.toggle('is-open', open);
      header.classList.toggle('is-menu-open', open);
      if (!open) updateScroll();
      // El foco permanece en el botón convertido en X; Tab entra a los enlaces.
    }

    function handleKeyboard(event) {
      if (!open) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenu(false);
      }
      if (event.key !== 'Tab') return;
      const focusable = [button, ...links];
      const index = focusable.indexOf(document.activeElement);
      if (event.shiftKey && index <= 0) {
        event.preventDefault();
        focusable.at(-1).focus();
      } else if (!event.shiftKey && (index === focusable.length - 1 || index === -1)) {
        event.preventDefault();
        button.focus();
      }
    }

    function navigate(event) {
      event.preventDefault();
      const target = document.getElementById(event.currentTarget.hash.slice(1));
      setMenu(false);
      // Los destinos se incorporarán después. Nunca revelar contenido oculto.
      if (!target || target.closest('[hidden], [inert]') || !target.getClientRects().length) return;
      kennNavigateTo(target, event.currentTarget.hash);
    }

    button.addEventListener('click', () => setMenu(!open), options);
    links.forEach(link => link.addEventListener('click', navigate, options));
    document.addEventListener('keydown', handleKeyboard, options);
    // Evitar que el foco salga del menú incluso por foco programático externo.
    document.addEventListener('focusin', event => {
      if (open && !header.contains(event.target) && !menu.contains(event.target)) {
        button.focus({ preventScroll: true });
      }
    }, options);
    window.addEventListener('scroll', scheduleScroll, { ...options, passive: true });
    window.addEventListener('resize', () => {
      if (open) return;
      previousY = window.scrollY;
      distance = 0;
      scheduleScroll();
    }, options);

    function destroy() {
      if (open) setMenu(false);
      events.abort();
      cancelAnimationFrame(frame);
      header.classList.remove('is-hidden', 'is-solid', 'is-menu-open');
      instances.delete(header);
    }

    window.addEventListener('pagehide', event => {
      if (!event.persisted) destroy();
    }, options);
    instances.set(header, destroy);
    updateScroll();
    return destroy;
  }

  initHeader(document.querySelector('[data-header]'));
})();


// Hero «EL MOMENTO»: zoom reversible con GSAP/ScrollTrigger.
// Selecciona el video responsive y conserva el fondo de reserva hasta que esté listo.
(() => {
  'use strict';

  const hero = document.querySelector('[data-hero]');
  if (!hero) return;

  const visual = hero.querySelector('[data-hero-visual]');
  const media = hero.querySelector('.hero__media');
  const video = hero.querySelector('.hero__video');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // La guía también funciona como atajo opcional, sin interferir con el gesto.
  const cue = hero.querySelector('[data-hero-scroll-cue]');
  cue?.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById('tu-momento');
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'start' });
  });

  // El aviso desaparece con el inicio del gesto, no espera a salir
  // físicamente del viewport. Recupera su opacidad al volver arriba.
  if (cue) {
    const fadeDistance = 60;
    let cueFrame = 0;
    let previousOpacity = -1;
    let previousRest = -1;

    const updateCue = () => {
      cueFrame = 0;
      const y = Math.max(0, window.scrollY);
      const opacity = Math.max(0, 1 - y / fadeDistance);
      // Restituimos la composición inicial mientras se lee la guía.
      // Después de desaparecer, se acorta la disolución del primer video,
      // sin cambiar el alto reservado ni el comportamiento de TU MOMENTO.
      const travel = Math.min(200, Math.max(100, window.innerHeight * .22));
      const progress = reducedMotion.matches ? 0 :
        Math.max(0, Math.min(1, (y - fadeDistance) / travel));
      const rest = 1 - progress * progress * (3 - 2 * progress);
      if (rest !== previousRest) {
        previousRest = rest;
        hero.style.setProperty('--hero-intro-rest', rest.toFixed(4));
      }
      if (opacity === previousOpacity) return;
      previousOpacity = opacity;
      cue.style.opacity = String(opacity);
      const hidden = opacity === 0;
      cue.classList.toggle('is-scrolled-out', hidden);
      cue.toggleAttribute('inert', hidden);
      cue.tabIndex = hidden ? -1 : 0;
    };

    const scheduleCue = () => {
      if (!cueFrame) cueFrame = window.requestAnimationFrame(updateCue);
    };

    window.addEventListener('scroll', scheduleCue, { passive: true });
    window.addEventListener('pageshow', updateCue);
    window.addEventListener('resize', scheduleCue, { passive: true });
    reducedMotion.addEventListener('change', updateCue);
    updateCue();
  }

  // Elegimos una sola fuente para no descargar las dos variantes.
  const desktop = window.matchMedia('(min-width: 768px)');
  const preferredSource = () => video.querySelector(
    desktop.matches ? '[data-hero-variant="desktop"]' : '[data-hero-variant="mobile"]'
  );
  if (preferredSource()) {
    const showVideo = () => {
      const path = preferredSource()?.dataset.src;
      if (path && video.currentSrc === new URL(path, document.baseURI).href &&
          video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        hero.classList.add('has-video');
      }
    };
    video.addEventListener('loadeddata', showVideo);
    video.addEventListener('emptied', () => hero.classList.remove('has-video'));
    video.addEventListener('error', () => hero.classList.remove('has-video'));
    showVideo();

    // Conservamos la pausa fuera de pantalla y al ocultar la pestaña.
    // Al cambiar de orientación/ancho se sustituye la fuente anterior.
    let inView = !('IntersectionObserver' in window);
    const updatePlayback = () => {
      const path = preferredSource()?.dataset.src;
      const current = video.getAttribute('src');
      if (current && current !== path) {
        video.pause();
        video.removeAttribute('src');
        video.preload = 'none';
        video.load();
        hero.classList.remove('has-video');
      }
      if (!path || reducedMotion.matches || document.hidden || !inView) {
        video.pause();
        return;
      }
      if (video.getAttribute('src') !== path) {
        hero.classList.remove('has-video');
        video.preload = 'auto';
        video.src = path;
      }
      video.play().catch(() => { /* Autoplay puede ser restringido por el navegador. */ });
    };
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        inView = entries[0].isIntersecting && entries[0].intersectionRatio > 0;
        updatePlayback();
      }, { threshold: [0, 0.05] });
      observer.observe(media);
    }
    document.addEventListener('visibilitychange', updatePlayback);
    desktop.addEventListener('change', updatePlayback);
    reducedMotion.addEventListener('change', updatePlayback);
    updatePlayback();
  }

  // Con movimiento reducido, evitamos tanto la reproducción como el zoom.
  if (reducedMotion.matches) return;

  if (window.gsap && window.ScrollTrigger) {
    window.gsap.registerPlugin(window.ScrollTrigger);
    window.gsap.fromTo(visual, { scale: 1 }, {
      scale: 1.08,
      ease: 'none',
      scrollTrigger: {
        trigger: media,
        start: 'top top',
        end: 'bottom top',
        scrub: 0.5,
        invalidateOnRefresh: true,
      },
    });
  } else {
    // Respaldo ligero para vistas sin acceso al CDN de GSAP.
    let frame = 0;
    const updateZoom = () => {
      frame = 0;
      const progress = Math.max(0, Math.min(1,
        -media.getBoundingClientRect().top / Math.max(media.offsetHeight, 1)));
      visual.style.transform = `scale(${(1 + progress * 0.08).toFixed(4)})`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(updateZoom);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    updateZoom();
  }
})();


// «TU MOMENTO»: video completo y desplazamiento del título por scroll.
// Mantiene un placeholder visible hasta recibir los MP4 definitivos.
(() => {
  'use strict';

  const section = document.querySelector('[data-tu-momento]');
  if (!section) return;

  const title = section.querySelector('[data-tu-momento-title]');
  const video = section.querySelector('.tu-momento__video');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = window.matchMedia('(min-width: 768px)');
  const preferredSource = () => video.querySelector(
    desktop.matches ? '[data-tu-variant="desktop"]' : '[data-tu-variant="mobile"]'
  );

  // La geometría de la página determina qué parte del video está en pantalla.
  // No hay interruptor de visibilidad ni máscara que dependa del scroll.

  if (preferredSource()) {
    const showVideo = () => {
      const path = preferredSource()?.dataset.src;
      if (path && video.currentSrc === new URL(path, document.baseURI).href &&
          video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        section.classList.add('has-video');
      }
    };
    video.addEventListener('loadeddata', showVideo);
    video.addEventListener('emptied', () => section.classList.remove('has-video'));
    showVideo();

    // Precarga cerca de la entrada; reproducción solo en el viewport real.
    let inView = !('IntersectionObserver' in window);
    let nearView = inView;
    const updatePlayback = () => {
      const path = preferredSource()?.dataset.src;
      const current = video.getAttribute('src');
      if (current && current !== path) {
        video.pause();
        video.removeAttribute('src');
        video.preload = 'none';
        video.load();
        section.classList.remove('has-video');
      }
      if (!path || reducedMotion.matches || document.hidden || (!nearView && !inView)) {
        video.pause();
        return;
      }
      if (video.getAttribute('src') !== path) {
        section.classList.remove('has-video');
        video.preload = 'auto';
        video.src = path;
      }
      if (inView) {
        video.play().catch(() => { /* Autoplay puede ser restringido por el navegador. */ });
      } else {
        video.pause();
      }
    };

    if ('IntersectionObserver' in window) {
      const media = section.querySelector('.tu-momento__media');
      const observer = new IntersectionObserver(entries => {
        const entry = entries[0];
        inView = entry.isIntersecting && entry.intersectionRatio >= 0.02;
        updatePlayback();
      }, { threshold: [0, 0.02] });
      observer.observe(media);

      const preloadObserver = new IntersectionObserver(entries => {
        nearView = entries[0].isIntersecting;
        updatePlayback();
      }, { rootMargin: '0px 0px 180px 0px', threshold: 0 });
      preloadObserver.observe(media);
    }
    document.addEventListener('visibilitychange', updatePlayback);
    desktop.addEventListener('change', updatePlayback);
    reducedMotion.addEventListener('change', updatePlayback);
    updatePlayback();
  }

  section.classList.add('is-animated');

  // El título parte del borde compartido y baja levemente sobre el video.
  const getTitleTravel = () => Math.min(window.innerHeight * 0.045, 42);

  // Sin animación para quienes prefieren movimiento reducido:
  // el título se muestra al desplazarse, sin efectos de transición.
  if (reducedMotion.matches) {
    const updateTitleVisibility = () => {
      title.style.opacity =
        section.getBoundingClientRect().top < window.innerHeight * 0.65 ? '1' : '0';
    };
    window.addEventListener('scroll', updateTitleVisibility, { passive: true });
    window.addEventListener('resize', updateTitleVisibility);
    updateTitleVisibility();
    return;
  }

  if (window.gsap && window.ScrollTrigger) {
    window.gsap.registerPlugin(window.ScrollTrigger);
    const timeline = window.gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: 'top 75%',
        end: 'top top',
        scrub: 0.5,
        invalidateOnRefresh: true,
      },
    });

    // Solo se anima el título; el video entra naturalmente en el viewport.
    timeline.fromTo(title,
      { y: 0 },
      { y: getTitleTravel, duration: 1, ease: 'none' }, 0);
    // No se ve al cargar; aparece suavemente después de iniciar el scroll.
    timeline.fromTo(title,
      { opacity: 0 },
      { opacity: 1, duration: 0.35, ease: 'none' }, 0.20);
  } else {
    // Fallback si GSAP no está disponible (p. ej., navegador sin CDN).
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = section.getBoundingClientRect().top;
      const range = Math.max(window.innerHeight * 0.75, 1);
      const progress = Math.max(0, Math.min(1, (range - top) / range));
      title.style.transform = `translate3d(0, ${(getTitleTravel() * progress).toFixed(2)}px, 0)`;
      title.style.opacity = String(Math.max(0, Math.min(1, (progress - 0.20) / 0.35)));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
  }
})();


// Carrusel caracol: la animación se controla por scroll, no por tiempo.
// Sin GSAP o con movimiento reducido, se muestra la grilla estática.
(() => {
  'use strict';

  const section = document.querySelector('[data-caracol]');
  if (!section) return;
  const stage = section.querySelector('[data-caracol-stage]');
  const intro = section.querySelector('[data-caracol-intro]');
  const words = [...section.querySelectorAll('[data-caracol-word]')];
  const gallery = section.querySelector('[data-caracol-gallery]');
  const cards = [...section.querySelectorAll('[data-caracol-card]')];
  const outro = section.querySelector('[data-caracol-outro]');
  const question = section.querySelector('.caracol__question');
  const play = section.querySelector('[data-caracol-play]');
  const destination = document.querySelector('[data-caracol-destino]');
  const services = document.querySelector('[data-servicios]');
  const wipe = document.querySelector('[data-caracol-wipe]');
  const cinemaMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduceMotion = cinemaMotion.matches;
  const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  const ease = (value) => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };
  let activated = false;
  let transitionPending = false;

  const cinema = destination?.querySelector('.kenn-cinema');
  const photo = cinema?.querySelector('.experiencia-kenn__media');
  const heading = cinema?.querySelector('.kenn-cinema__accessible-title');
  const lines = [...(cinema?.querySelectorAll('.kenn-cinema__line') || [])];
  const dust = cinema?.querySelector('.kenn-cinema__dust');
  let dustContext = null;
  try { dustContext = dust?.getContext('2d'); } catch {}
  const cinemaEvents = new AbortController();
  const duration = 3450;
  let elapsed = 0;
  let previousFrame = null;
  let cinemaFrame = 0;
  let suspended = false;
  let points = [];
  let travel = 0;
  let canvasScale = 1;
  let resizePending = false;

  function syncSecretGap() {
    if (!destination || !activated || !stage || !play) return;
    if (window.innerWidth >= 768 || !section.classList.contains('is-enhanced') ||
        cinema?.classList.contains('is-cinema-playing')) {
      destination.style.removeProperty('--kenn-experience-overlap');
      return;
    }
    // La escena fijada mantiene todo su recorrido de scroll. Solo
    // recuperamos el espacio que queda después de la caja real de PLAY.
    const stageRect = stage.getBoundingClientRect();
    const buttonRect = play.getBoundingClientRect();
    const gap = Math.max(0, Math.round(stageRect.bottom - buttonRect.bottom - 36));
    destination.style.setProperty('--kenn-experience-overlap', gap + 'px');
  }

  function goToSecret() {
    if (!destination) return;
    if (!activated) {
      // Solicitar el retrato responsive al abrir PLAY, antes de su revelación.
      const portrait = photo?.querySelector('img');
      if (portrait) portrait.loading = 'eager';
      const logo = cinema?.querySelector('.kenn-cinema__logo');
      if (logo) logo.loading = 'eager';
      destination.hidden = false;
      activated = true;
      section.classList.add('is-secret-open');
      destination.classList.add('is-visible');
      if (services) services.classList.remove('is-delayed-reveal', 'is-after-play');
      play.setAttribute('aria-expanded', 'true');
      syncSecretGap();
      window.dispatchEvent(new Event('kenn:secret-opened'));
      if (window.ScrollTrigger) {
        window.ScrollTrigger.sort();
        window.ScrollTrigger.refresh();
      }
    }
    // Alinear la escena completa, no el margen de navegación del id.
    const target = cinema || destination;
    window.scrollTo({
      top: window.scrollY + target.getBoundingClientRect().top,
      behavior: 'instant',
    });
    const title = heading || destination.querySelector('h2');
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  }

  // Una sola línea de tiempo: polvo > frase legible > apertura letterbox.
  // 250 ms de fondo, 900 ms de aparición, 1200 ms de lectura, 320 ms de salida anticipada y 780 ms de apertura.
  // La cámara del retrato continúa suavemente después de la entrada.
  function stopClock() {
    cancelAnimationFrame(cinemaFrame);
    cinemaFrame = 0;
    previousFrame = null;
  }

  function clearDust() {
    if (dustContext && dust) dustContext.clearRect(0, 0, dust.width, dust.height);
  }

  function sizeCinema(buildMask = true) {
    if (!cinema || !photo) return;
    const w = cinema.clientWidth, h = cinema.clientHeight;
    if (!w || !h) return;
    travel = photo.getBoundingClientRect().height / 2 + 1;
    const stacked = window.matchMedia('(max-width: 767px) and (orientation: portrait)').matches;
    cinema.style.setProperty('--cinema-shift', '0px');
    if (stacked) {
      // Mobile: tamaño uniforme para las cuatro palabras, dentro del
      // mismo gutter que ANTES y los demás títulos de la experiencia.
      let commonSize = Math.min(w * .115, 54, h * .16);
      for (const line of lines) {
        line.style.fontSize = '100px';
        const natural = line.querySelector('.kenn-cinema__text').getBoundingClientRect().width;
        commonSize = Math.min(commonSize, line.clientWidth * .98 / Math.max(1, natural) * 100);
      }
      for (const line of lines) line.style.fontSize = commonSize + 'px';
    } else {
      for (const line of lines) {
        line.style.fontSize = '100px';
        const natural = line.querySelector('.kenn-cinema__text').getBoundingClientRect().width;
        line.style.fontSize = Math.min(w * .945 / Math.max(1, natural) * 100,
          h * .28) + 'px';
      }
    }
    points = [];
    if (!buildMask || !dustContext || !dust) return;

    // Canvas acotado, sin texturas externas y sin un segundo reloj de animación.
    canvasScale = Math.min(1, 1600 / w, 1100 / h);
    const cw = Math.max(1, Math.round(w * canvasScale));
    const ch = Math.max(1, Math.round(h * canvasScale));
    dust.width = cw;
    dust.height = ch;
    try {
      const bounds = cinema.getBoundingClientRect();
      const mask = document.createElement('canvas');
      mask.width = cw;
      mask.height = ch;
      const g = mask.getContext('2d', { willReadFrequently: true });
      if (!g) return;
      g.scale(canvasScale, canvasScale);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      for (const word of cinema.querySelectorAll('.kenn-cinema__word')) {
        const rect = word.getBoundingClientRect();
        const style = getComputedStyle(word);
        g.font = '900 ' + style.fontSize + ' Arial, Helvetica, sans-serif';
        if ('letterSpacing' in g) g.letterSpacing = style.letterSpacing;
        const m = g.measureText(word.textContent);
        const x = rect.left - bounds.left + rect.width / 2;
        const y = rect.top - bounds.top + rect.height / 2 +
          ((m.actualBoundingBoxAscent || parseFloat(style.fontSize) * .7) -
            (m.actualBoundingBoxDescent || 0)) / 2;
        g.fillText(word.textContent, x, y);
      }
      const alpha = g.getImageData(0, 0, cw, ch).data;
      const step = Math.max(w > 700 ? 4 : 3, Math.ceil(Math.sqrt(cw * ch / 30000)));
      const spread = Math.min(w * .115, 64) * canvasScale;
      for (let y = 1; y < ch; y += step) {
        for (let x = 1; x < cw; x += step) {
          if (alpha[(y * cw + x) * 4 + 3] < 115) continue;
          points.push([x, y, (Math.random() - .5) * spread * 2,
            (Math.random() - .5) * spread * 1.5, Math.random() * .36, Math.random()]);
        }
      }
    } catch {
      // La aparición tipográfica continúa aunque Canvas no esté disponible.
      points = [];
    }
  }

  function drawDust(p) {
    if (!dustContext || !dust) return;
    clearDust();
    if (p <= 0 || p >= 1) return;
    dustContext.fillStyle = '#dce9ff';
    for (const [x,y,dx,dy,delay,seed] of points) {
      const local = clamp((p - delay) / (.8 - delay));
      if (local <= 0) continue;
      const remaining = (1 - local) ** 2.65;
      dustContext.globalAlpha = Math.min(1, local * 3) *
        Math.min(1, (1 - p) / .27) * (.25 + seed * .63);
      const s = (.65 + seed * 1.25) * canvasScale;
      dustContext.fillRect(x + dx * remaining, y + dy * remaining, s, s);
    }
    dustContext.globalAlpha = 1;
  }

  // Reproduce la curva de la apertura aprobada, cubic-bezier(.66,.01,.24,1).
  function apertureEase(progress) {
    const p = clamp(progress);
    if (p === 0 || p === 1) return p;
    let low = 0, high = 1, t = .5;
    for (let i = 0; i < 14; i++) {
      t = (low + high) / 2;
      const u = 1 - t;
      const x = 3 * u * u * t * .66 + 3 * u * t * t * .24 + t ** 3;
      if (x < p) low = t; else high = t;
    }
    const u = 1 - t;
    return 3 * u * u * t * .01 + 3 * u * t * t + t ** 3;
  }

  function materialValue(p, values) {
    const times = [0, .15, .38, .65, .88, 1];
    for (let i = 1; i < times.length; i++) {
      if (p <= times[i]) {
        const fraction = (p - times[i - 1]) / (times[i] - times[i - 1]);
        return values[i - 1] + (values[i] - values[i - 1]) * fraction;
      }
    }
    return values.at(-1);
  }

  function renderCinema(time) {
    const p = clamp((time - 250) / 900);
    // El texto se aparta primero y pierde opacidad antes de que aparezca
    // la rendija. La foto mantiene su apertura suave, pero sin texto encima.
    const shift = 1 - (1 - clamp((time - 2350) / 400)) ** 3;
    const opening = apertureEase((time - 2670) / 780);
    const exit = ease((time - 2390) / 280);
    const glow = 1 - (1 - clamp((time - 3020) / 430)) ** 2;
    const opacity = materialValue(p, [0, 0, .17, .68, 1, 1]) * (1 - exit);
    const blur = materialValue(p, [11, 11, 7, 2.5, 0, 0]);
    cinema.style.setProperty('--cinema-text-opacity', String(opacity));
    cinema.style.setProperty('--cinema-text-blur', blur + 'px');
    cinema.style.setProperty('--cinema-shift', travel * shift + 'px');
    cinema.style.setProperty('--cinema-inset', 49.85 * (1 - opening) + '%');
    cinema.style.setProperty('--cinema-photo-opacity', time >= 2670 ? '1' : '0');
    cinema.style.setProperty('--cinema-glow', String(glow));
    if (time < 1150) drawDust(p);
    else if (points.length) { clearDust(); points = []; }
  }

  function finishCinema(animateCamera = true) {
    stopClock();
    clearDust();
    points = [];
    if (dust) { dust.width = 1; dust.height = 1; }
    // Al compactar la escena en mobile, conservar el punto de lectura
    // en el viewport. Si ya se avanzó a ANTES, conservar su posición.
    const mobile = window.innerWidth < 768 && cinema && activated && !suspended;
    const oldScene = mobile ? cinema.getBoundingClientRect() : null;
    const anchor = oldScene && oldScene.bottom <= 0 ?
      destination.querySelector('[data-fase-antes]') :
      cinema?.querySelector('.kenn-cinema__portrait');
    const shouldAnchor = oldScene && oldScene.top <= window.innerHeight * .5 && anchor;
    const oldTop = shouldAnchor ? anchor.getBoundingClientRect().top : 0;

    cinema?.classList.remove('is-cinema-playing');
    if (animateCamera && !cinemaMotion.matches) cinema?.classList.add('is-cinema-complete');
    if (mobile) {
      syncSecretGap();
      window.ScrollTrigger?.sort();
      window.ScrollTrigger?.refresh();
      if (shouldAnchor) {
        const delta = anchor.getBoundingClientRect().top - oldTop;
        if (Math.abs(delta) > 1) window.scrollTo({
          top: Math.max(0, window.scrollY + delta), behavior: 'instant',
        });
      }
    }
    wipe?.classList.remove('is-active', 'is-covering');
    play.removeAttribute('aria-disabled');
    transitionPending = false;
  }

  function scheduleCinema() {
    if (transitionPending && !suspended && !document.hidden && !cinemaFrame) {
      cinemaFrame = requestAnimationFrame(tickCinema);
    }
  }

  function tickCinema(timestamp) {
    cinemaFrame = 0;
    if (!transitionPending || suspended || document.hidden) {
      previousFrame = null;
      return;
    }
    if (previousFrame !== null) elapsed = Math.min(duration, elapsed + timestamp - previousFrame);
    previousFrame = timestamp;
    if (resizePending) {
      resizePending = false;
      sizeCinema(elapsed < 1150);
    }
    renderCinema(elapsed);
    // El fondo real ya está visible y la frase todavía no comenzó.
    wipe?.classList.remove('is-covering');
    if (elapsed >= duration) {
      finishCinema();
      return;
    }
    scheduleCinema();
  }

  function activateCinema() {
    if (transitionPending || !destination) return;
    // Solo una vez por carga: una segunda visita conserva el retrato final.
    if (activated || cinemaMotion.matches || !cinema || !photo || lines.length !== 2) {
      goToSecret();
      return;
    }
    transitionPending = true;
    play.setAttribute('aria-disabled', 'true');
    elapsed = 0;
    previousFrame = null;
    cinema.classList.add('is-cinema-playing');
    wipe?.classList.add('is-active', 'is-covering');
    try {
      goToSecret();
      sizeCinema();
      renderCinema(0);
      scheduleCinema();
    } catch {
      // Nunca bloquear el acceso si una API visual falla.
      finishCinema(false);
      goToSecret();
    }
  }

  play.addEventListener('click', activateCinema, { signal: cinemaEvents.signal });
  window.addEventListener('resize', () => {
    if (transitionPending) resizePending = true;
    else syncSecretGap();
  }, { passive: true, signal: cinemaEvents.signal });
  document.addEventListener('visibilitychange', () => {
    stopClock();
    scheduleCinema();
  }, { signal: cinemaEvents.signal });
  // Escape permite terminar la intro sin impedir que el usuario navegue.
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && transitionPending) finishCinema(false);
  }, { signal: cinemaEvents.signal });
  const handleCinemaMotion = () => {
    if (cinemaMotion.matches) {
      if (transitionPending) finishCinema(false);
      cinema?.classList.remove('is-cinema-complete');
    }
  };
  cinemaMotion.addEventListener?.('change', handleCinemaMotion);
  window.addEventListener('pagehide', event => {
    suspended = true;
    stopClock();
    if (!event.persisted) {
      if (transitionPending) finishCinema(false);
      cinemaMotion.removeEventListener?.('change', handleCinemaMotion);
      cinemaEvents.abort();
    }
  }, { signal: cinemaEvents.signal });
  window.addEventListener('pageshow', () => {
    suspended = false;
    scheduleCinema();
  }, { signal: cinemaEvents.signal });

  if (reduceMotion || !window.gsap || !window.ScrollTrigger) return;
  window.gsap.registerPlugin(window.ScrollTrigger);
  section.classList.add('is-enhanced');
  if (services) services.classList.add('is-delayed-reveal');
  outro.inert = true;

  // Elevación opcional de una foto: solo mouse de escritorio, sin
  // modificar las coordenadas ni el ritmo de la espiral.
  const liftMedia = window.matchMedia(
    '(min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
  );
  const LIFT_DELAY = 150;
  let mousePoint = null;
  let pendingLift = null;
  let liftedCard = null;
  let liftTimer = null;
  let settleTimer = null;
  let hoverGalleryReady = false;
  let previousProgress = null;

  function animateLift(card, active) {
    card.classList.toggle('is-lifted', active);
    window.gsap.to(card, {
      '--kenn-card-lift-y': active ? '-7px' : '0px',
      '--kenn-card-lift-z': active ? '28px' : '0px',
      '--kenn-card-lift-scale': active ? 1.12 : 1,
      duration: active ? 0.34 : 0.23,
      ease: 'power2.out',
      overwrite: 'auto',
    });
  }

  function clearLift() {
    if (liftTimer !== null) window.clearTimeout(liftTimer);
    liftTimer = null;
    pendingLift = null;
    if (liftedCard) {
      animateLift(liftedCard, false);
      liftedCard = null;
    }
  }

  function cardUnderMouse() {
    if (!liftMedia.matches || !hoverGalleryReady || !mousePoint) return null;
    const hit = document.elementFromPoint(mousePoint.x, mousePoint.y);
    const card = hit?.closest('[data-caracol-card]');
    return card && gallery.contains(card) && card.classList.contains('is-hover-target')
      ? card : null;
  }

  function considerLift() {
    if (settleTimer !== null) return;
    const card = cardUnderMouse();
    if (!card) {
      clearLift();
      return;
    }
    if (card === liftedCard || card === pendingLift) return;
    clearLift();
    pendingLift = card;
    // Mover el mouse dentro de la misma foto no reinicia la espera.
    liftTimer = window.setTimeout(() => {
      liftTimer = null;
      pendingLift = null;
      if (settleTimer === null && cardUnderMouse() === card) {
        liftedCard = card;
        animateLift(card, true);
      }
    }, LIFT_DELAY);
  }

  function cancelLiftWhileMoving() {
    clearLift();
    if (settleTimer !== null) window.clearTimeout(settleTimer);
    settleTimer = null;
    // No volver a levantar una foto hasta que termine la inercia del
    // scroll; después empieza una nueva espera completa de 150 ms.
    if (liftMedia.matches && mousePoint && hoverGalleryReady) {
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        considerLift();
      }, 100);
    }
  }

  function forgetMouse() {
    mousePoint = null;
    cancelLiftWhileMoving();
  }

  window.addEventListener('pointermove', (event) => {
    if (!liftMedia.matches || event.pointerType !== 'mouse') {
      if (mousePoint) forgetMouse();
      return;
    }
    mousePoint = { x: event.clientX, y: event.clientY };
    considerLift();
  }, { passive: true });
  window.addEventListener('pointerout', (event) => {
    if (!event.relatedTarget) forgetMouse();
  }, { passive: true });
  window.addEventListener('blur', forgetMouse);
  window.addEventListener('scroll', cancelLiftWhileMoving, { passive: true });
  window.addEventListener('wheel', cancelLiftWhileMoving, { passive: true });
  window.addEventListener('resize', forgetMouse, { passive: true });
  liftMedia.addEventListener?.('change', forgetMouse);

  // ESCALERA CARACOL: los escalones son fotografías dispuestas alrededor
  // de un eje vertical. Cada fotografía ocupa una altura diferente.
  // El scroll desciende por la escalera: las próximas fotos quedan
  // cada vez más abajo y las ya recorridas pasan por encima.
  function renderSpiral(travel, retreat, entrance) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const mobile = width < 768;
    const radiusX = mobile ? Math.min(width * 0.35, 155) : Math.min(width * 0.255, 385);
    const radiusZ = mobile ? 155 : 300;
    const stepRise = mobile
      ? Math.min(112, Math.max(85, height * 0.12))
      : Math.min(160, Math.max(115, height * 0.155));
    const currentStep = travel * (cards.length - 1);
    const radiansPerStep = Math.PI / 3.6; // 50° entre escalones: más separación lateral.

    cards.forEach((card, index) => {
      const relativeStep = index - currentStep;
      const angle = relativeStep * radiansPerStep;
      // Coordenadas cilíndricas: radio + ángulo + altura incremental.
      const x = Math.sin(angle) * radiusX;
      const y = relativeStep * stepRise; // La escalera baja al avanzar.
      const z = Math.cos(angle) * radiusZ - retreat * 950;
      const facing = -Math.sin(angle) * 13;
      const scale = 1 - retreat * 0.58;

      card.style.transform =
        'translate3d(calc(-50% + ' + x.toFixed(2) + 'px), calc(-50% + ' +
        y.toFixed(2) + 'px), ' + z.toFixed(2) + 'px) ' +
        'rotateY(' + facing.toFixed(2) + 'deg) scale(' + scale.toFixed(3) + ')' +
        (liftMedia.matches
          ? ' translate3d(0, var(--kenn-card-lift-y, 0px), var(--kenn-card-lift-z, 0px)) scale(var(--kenn-card-lift-scale, 1))'
          : '');

      // Los escalones más próximos tapan naturalmente los del fondo.
      card.style.zIndex = String(Math.round(z + 1500));

      // Conservamos un tramo corto de escalones visibles para que no se
      // amontonen en profundidad; el resto se desvanece gradualmente.
      const proximity = clamp(4.5 - Math.abs(relativeStep));
      // Cada escalón se materializa ligeramente después del anterior.
      const reveal = ease((entrance - index * 0.055) / 0.7);
      card.style.opacity = String(proximity * reveal);
      if (liftMedia.matches) {
        card.classList.toggle('is-hover-target', proximity * reveal >= 0.85);
      }
    });
  }

  function render(progress) {
    // 1. Las palabras entran secuencialmente, con una breve pausa
    // para leer la frase completa antes de pasar a las imágenes.
    const wordPhase = clamp((progress - 0.015) / 0.205);
    words.forEach((word, index) => {
      const offset = (index / Math.max(words.length - 1, 1)) * 0.8;
      const visible = ease((wordPhase - offset) / 0.20);
      word.style.opacity = String(0.12 + visible * 0.88);
      word.style.transform = 'translateY(' + ((1 - visible) * 22).toFixed(2) + 'px)';
    });

    // 2. La frase se aleja apenas, mientras los primeros escalones
    // aparecen de forma escalonada. Sin alterar la hélice aprobada.
    const textExit = ease((progress - 0.27) / 0.095);
    const introOpacity = 1 - textExit;
    intro.style.opacity = String(introOpacity);
    intro.style.visibility = introOpacity > 0.005 ? 'visible' : 'hidden';
    intro.style.transform = 'translateY(' + (-18 * textExit).toFixed(2) + 'px) ' +
      'scale(' + (1 - 0.035 * textExit).toFixed(4) + ')';

    const entry = ease((progress - 0.315) / 0.12);
    const retreat = ease((progress - 0.775) / 0.125);
    const galleryOpacity = entry * (1 - ease((progress - 0.79) / 0.11));
    gallery.style.opacity = String(galleryOpacity);
    gallery.style.visibility = galleryOpacity > 0.005 ? 'visible' : 'hidden';
    gallery.style.transform = 'scale(' + (1.04 - 0.04 * entry - 0.06 * retreat).toFixed(4) + ')';
    renderSpiral(clamp((progress - 0.35) / 0.43), retreat, entry);

    if (liftMedia.matches) {
      // Solo durante la galería estable, nunca en el texto ni al salir.
      hoverGalleryReady = progress >= 0.435 && progress < 0.775;
      gallery.classList.toggle('is-hover-ready', hoverGalleryReady);
      if (!hoverGalleryReady || previousProgress !== progress) cancelLiftWhileMoving();
    }
    previousProgress = progress;

    // 3. Se aleja la escalera; primero aparece la pregunta y después PLAY.
    const outroPhase = ease((progress - 0.855) / 0.085);
    const questionPhase = ease((progress - 0.855) / 0.075);
    const playPhase = ease((progress - 0.915) / 0.065);
    outro.style.opacity = String(outroPhase);
    outro.style.visibility = outroPhase > 0.005 ? 'visible' : 'hidden';
    outro.style.transform = 'translateY(' + ((1 - outroPhase) * 18).toFixed(2) + 'px)';
    question.style.opacity = String(questionPhase);
    question.style.transform = 'translateY(' + ((1 - questionPhase) * 18).toFixed(2) + 'px)';
    play.style.opacity = String(playPhase);
    play.style.setProperty('--play-enter-y', ((1 - playPhase) * 28).toFixed(2) + 'px');
    play.style.setProperty('--play-enter-scale', (0.94 + 0.06 * playPhase).toFixed(4));

    const clickable = progress >= 0.97;
    outro.classList.toggle('is-clickable', clickable);
    outro.inert = !clickable;
  }

  // GSAP interpola el progreso durante una fracción de segundo.
  // Antes renderizábamos directamente self.progress en cada evento de scroll,
  // lo que hacía que las tarjetas respondieran demasiado bruscamente.
  const smoothProgress = { value: 0 };
  const inertiaSeconds = window.innerWidth < 768 ? 0.8 : 1.1;

  const carouselTween = window.gsap.to(smoothProgress, {
    value: 1,
    ease: 'none',
    onUpdate: () => render(smoothProgress.value),
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: () => '+=' + Math.round(Math.max(window.innerHeight, 480) * 5.2),
      pin: stage,
      pinSpacing: true,
      // Prioridad superior: este carrusel está antes de Y DESPUÉS.
      refreshPriority: 2,
      scrub: inertiaSeconds,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onRefresh: () => render(smoothProgress.value),
    },
  });
  render(smoothProgress.value);
  window.addEventListener('resize', () => render(smoothProgress.value), { passive: true });

  if (services) {
    // Esperar hasta que PLAY haya terminado Y el usuario avance un poco
    // más (aprox. 10 % de pantalla). La geometría entre bloques no cambia.
    const updateServicesEntrance = () => {
      if (activated) return;
      const trigger = carouselTween.scrollTrigger;
      if (!trigger) return;
      const visibleFrom = trigger.end + Math.max(56, window.innerHeight * 0.10);
      services.classList.toggle('is-after-play', window.scrollY >= visibleFrom);
    };
    window.addEventListener('scroll', updateServicesEntrance, { passive: true });
    window.addEventListener('resize', updateServicesEntrance);
    window.ScrollTrigger.addEventListener('refresh', updateServicesEntrance);
    updateServicesEntrance();
  }
})();




// Retrato: inclinación y reflejo frío originales, solo con ratón de escritorio.
// Se usa la escena estable para medir el puntero; la rotación de la foto
// no cambia su propia zona de interacción ni el zoom de la cámara.
(() => {
  'use strict';

  const stage = document.querySelector('.kenn-cinema');
  const photo = stage?.querySelector('.experiencia-kenn__media');
  if (!stage || !photo) return;

  const capability = window.matchMedia(
    '(min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
  );
  const events = new AbortController();
  const state = { x: 0, y: 0, strength: 0 };
  const target = { x: 0, y: 0, strength: 0 };
  const props = [
    '--kenn-photo-rx', '--kenn-photo-ry', '--kenn-photo-lift',
    '--kenn-photo-scale', '--kenn-reflect-x', '--kenn-reflect-y',
    '--kenn-reflect-offset', '--kenn-reflect-opacity',
  ];
  let frame = 0;
  let previous = null;
  const clamp = n => Math.max(-1, Math.min(1, n));

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = null;
  }

  function resetImmediately() {
    stop();
    state.x = state.y = state.strength = 0;
    target.x = target.y = target.strength = 0;
    photo.classList.remove('is-photo-tilting');
    props.forEach(prop => photo.style.removeProperty(prop));
  }

  function eligible() {
    return capability.matches && !document.hidden &&
      !stage.closest('[hidden], [inert]') &&
      !stage.classList.contains('is-cinema-playing') &&
      !document.querySelector('.fullscreen-menu.is-open');
  }

  function draw() {
    const { x, y, strength } = state;
    photo.style.setProperty('--kenn-photo-rx', (-y * 5.5).toFixed(3) + 'deg');
    photo.style.setProperty('--kenn-photo-ry', (x * 6.5).toFixed(3) + 'deg');
    photo.style.setProperty('--kenn-photo-lift', (-2.5 * strength).toFixed(3) + 'px');
    photo.style.setProperty('--kenn-photo-scale', (1 + .012 * strength).toFixed(5));
    photo.style.setProperty('--kenn-reflect-x', (50 + 47 * x).toFixed(2) + '%');
    photo.style.setProperty('--kenn-reflect-y', (50 + 47 * y).toFixed(2) + '%');
    photo.style.setProperty('--kenn-reflect-offset', (x * 44).toFixed(2) + '%');
    photo.style.setProperty('--kenn-reflect-opacity', strength.toFixed(4));
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    frame = 0;
    if (!eligible()) {
      resetImmediately();
      return;
    }
    const dt = previous === null ? 16.67 : Math.min(50, now - previous);
    previous = now;
    // Amortiguación más rápida al seguir el mouse, regreso suave al centro.
    const factor = 1 - Math.exp(-dt / (target.strength ? 85 : 145));
    let moving = false;
    for (const key of ['x', 'y', 'strength']) {
      state[key] += (target[key] - state[key]) * factor;
      if (Math.abs(target[key] - state[key]) > .001) moving = true;
      else state[key] = target[key];
    }
    if (!moving && !target.strength) {
      resetImmediately();
      return;
    }
    draw();
    if (moving) schedule();
    else previous = null;
  }

  function release() {
    if (!frame && !state.strength && !target.strength) return;
    target.x = target.y = target.strength = 0;
    schedule();
  }

  function onPointer(event) {
    if (event.pointerType !== 'mouse' || !eligible()) {
      release();
      return;
    }
    // El grid de la escena centra la caja sin transformarla. Medirla
    // evita saltos en los bordes mientras el retrato gira en perspectiva.
    const portrait = photo.parentElement;
    const bounds = portrait.getBoundingClientRect();
    const w = photo.offsetWidth, h = photo.offsetHeight;
    if (!w || !h) return;
    // La caja estable del retrato ahora incluye el logo; medir el offset
    // de la foto conserva el reflejo alineado con el mouse real.
    const x = (event.clientX - bounds.left - photo.offsetLeft - w / 2) / (w / 2);
    const y = (event.clientY - bounds.top - photo.offsetTop - h / 2) / (h / 2);
    if (Math.abs(x) > 1 || Math.abs(y) > 1) {
      release();
      return;
    }
    target.x = clamp(x);
    target.y = clamp(y);
    target.strength = 1;
    photo.classList.add('is-photo-tilting');
    schedule();
  }

  function syncCapability() {
    stage.classList.toggle('is-photo-tilt-enabled', capability.matches);
    if (!capability.matches) resetImmediately();
  }

  syncCapability();
  capability.addEventListener?.('change', syncCapability);
  stage.addEventListener('pointermove', onPointer, { passive: true, signal: events.signal });
  stage.addEventListener('pointerleave', release, { passive: true, signal: events.signal });
  stage.addEventListener('pointercancel', release, { passive: true, signal: events.signal });
  window.addEventListener('scroll', release, { passive: true, signal: events.signal });
  window.addEventListener('resize', resetImmediately, { passive: true, signal: events.signal });
  window.addEventListener('blur', resetImmediately, { signal: events.signal });
  document.addEventListener('visibilitychange', resetImmediately, { signal: events.signal });
  window.addEventListener('pagehide', event => {
    resetImmediately();
    if (!event.persisted) {
      capability.removeEventListener?.('change', syncCapability);
      events.abort();
    }
  }, { signal: events.signal });
  window.addEventListener('pageshow', syncCapability, { signal: events.signal });
})();

// ANTES: fade-up por bloques, una sola vez, después de activar PLAY.
// No altera las animaciones aprobadas del caracol ni del título inicial.
(() => {
  'use strict';

  const section = document.querySelector('[data-fase-antes]');
  if (!section) return;

  const elements = [...section.querySelectorAll('[data-antes-reveal]')];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -7% 0px' });

  section.classList.add('is-animated');
  elements.forEach((element) => observer.observe(element));
})();

// DURANTE: fade-up progresivo al recorrer la experiencia abierta con PLAY.
// Se muestra directamente si está desactivado el movimiento o falta IntersectionObserver.
(() => {
  'use strict';

  const section = document.querySelector('[data-fase-durante]');
  if (!section) return;

  const elements = [...section.querySelectorAll('[data-durante-reveal]')];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -7% 0px' });

  section.classList.add('is-animated');
  elements.forEach((element) => observer.observe(element));
})();

// Reveal de servicios: animación individual para cada bloque cuando entra
// al viewport; una vez revelado permanece visible incluso al subir.
// Sin IntersectionObserver o con movimiento reducido, no se oculta nada.
(() => {
  'use strict';

  const section = document.querySelector('[data-servicios]');
  if (!section) return;

  const elements = [...section.querySelectorAll('[data-reveal]')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reducedMotion || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-revealed');
      observer.unobserve(entry.target);
    });
  }, {
    root: null,
    threshold: 0.12,
    rootMargin: '0px 0px -7% 0px',
  });

  section.classList.add('has-scroll-reveal');
  elements.forEach((el) => observer.observe(el));
})();


// Segundo EL MOMENTO: ventana que revela una fotografía de tamaño fullscreen.
// La animación es reversible, suavizada y no depende de fotografías reales.
(() => {
  'use strict';

  const section = document.querySelector('[data-momento-expand]');
  if (!section) return;

  const stage = section.querySelector('[data-momento-expand-stage]');
  const title = section.querySelector('[data-momento-expand-title]');
  const photo = section.querySelector('[data-momento-expand-photo]');

  // Mantener el placeholder si falta alguna imagen; mostrar la fotografía
  // cuando el navegador haya cargado correctamente la variante responsive.
  const picture = photo.querySelector('.momento-expand__picture');
  const photoImg = picture?.querySelector('img');
  if (photoImg) {
    const showPhoto = () => {
      if (photoImg.naturalWidth > 0) photo.classList.add('has-photo');
    };
    const showFallback = () => photo.classList.remove('has-photo');
    photoImg.addEventListener('load', showPhoto);
    photoImg.addEventListener('error', showFallback);
    if (photoImg.complete) showPhoto();
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion || !window.gsap || !window.ScrollTrigger) return;

  window.gsap.registerPlugin(window.ScrollTrigger);

  const smoothstep = (number) => {
    const t = Math.max(0, Math.min(1, number));
    return t * t * (3 - 2 * t);
  };

  const state = { value: 0 };
  let initial = { width: photo.offsetWidth, height: photo.offsetHeight };
  let initialTopPercent = 57;
  const titleEntryState = { value: 0 };
  const scrubDuration = window.innerWidth < 768 ? 0.75 : 1.0;

  // Medir el tamaño provisional real en CSS; es distinto en desktop,
  // mobile y horizontal. Se recalcula al cambiar el viewport.
  const measureInitial = () => {
    const currentWidth = photo.style.width;
    const currentHeight = photo.style.height;
    photo.style.width = '';
    photo.style.height = '';
    initial = { width: photo.offsetWidth, height: photo.offsetHeight };
    // Lee el inicio responsive desde CSS para no descoordinar CSS y GSAP.
    const cssTop = parseFloat(getComputedStyle(photo).getPropertyValue('--momento-photo-start'));
    if (Number.isFinite(cssTop)) initialTopPercent = cssTop;
    photo.style.width = currentWidth;
    photo.style.height = currentHeight;
  };

  // El título entra al acercarse la sección, antes de fijar la escena.
  // La salida sigue vinculada a la expansión original de la foto.
  const renderTitle = () => {
    const enter = smoothstep(titleEntryState.value);
    const exit = smoothstep((state.value - 0.24) / 0.36);
    title.style.opacity = String(enter * (1 - exit));
    title.style.transform = 'translate3d(-50%, ' +
      (30 * (1 - enter) - 45 * exit).toFixed(2) + 'px, 0)';
  };

  const render = () => {
    const progress = state.value;
    const expand = smoothstep((progress - 0.15) / 0.69);

    // Medimos la escena una vez por render, antes de cambiar los estilos.
    const stageWidth = stage.clientWidth;
    const stageHeight = stage.clientHeight;

    renderTitle();

    const width = Number((initial.width + (stageWidth - initial.width) * expand).toFixed(2));
    const height = Number((initial.height + (stageHeight - initial.height) * expand).toFixed(2));
    const topPercent = Number((initialTopPercent + (50 - initialTopPercent) * expand).toFixed(2));

    // Solo el marco cambia de tamaño. Su posición también evoluciona desde
    // debajo del título hasta quedar centrado a pantalla completa.
    photo.style.width = width + 'px';
    photo.style.height = height + 'px';
    photo.style.top = topPercent + '%';
    photo.style.borderRadius = (7 * (1 - expand)).toFixed(2) + 'px';
    photo.style.setProperty('--momento-frame-color',
      'rgba(255, 255, 255, ' + (0.20 * (1 - expand)).toFixed(3) + ')');

    if (picture) {
      // La imagen tiene exactamente el tamaño y encuadre del final.
      // Compensamos la posición del marco para que cada píxel de la foto
      // permanezca en el mismo lugar de la escena durante toda la expansión.
      const left = (stageWidth - width) / 2;
      const top = stageHeight * topPercent / 100 - height / 2;
      picture.style.width = stageWidth + 'px';
      picture.style.height = stageHeight + 'px';
      picture.style.transform = 'translate3d(' +
        (-left).toFixed(3) + 'px, ' + (-top).toFixed(3) + 'px, 0)';
    }
  };

  section.classList.add('is-enhanced');
  measureInitial();

  // Mismo fade-up original: 30 px, smoothstep y scrub de la escena.
  // Solo desplazamos su inicio para que ocurra con el título ya en pantalla,
  // un poco antes de fijar la sección. Conservamos la distancia original
  // de scroll de entrada (16 % del recorrido de 2.3 alturas de viewport).
  window.gsap.to(titleEntryState, {
    value: 1,
    ease: 'none',
    onUpdate: renderTitle,
    scrollTrigger: {
      trigger: section,
      start: 'top 40%',
      end: () => '+=' + Math.round(Math.max(window.innerHeight, 480) * 2.3 * 0.16),
      scrub: scrubDuration,
      invalidateOnRefresh: true,
      onRefresh: renderTitle,
    },
  });

  // El 16 % final es una pausa con la fotografía ya en fullscreen.
  const tween = window.gsap.to(state, {
    value: 1,
    ease: 'none',
    onUpdate: render,
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: () => '+=' + Math.round(Math.max(window.innerHeight, 480) * 2.3),
      pin: stage,
      pinSpacing: true,
      scrub: scrubDuration,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onRefreshInit: measureInitial,
      onRefresh: render,
    },
  });

  // Cuando el dispositivo rota, aseguramos que la foto expandida mantenga
  // la dimensión correcta, sin añadir una segunda animación.
  window.addEventListener('resize', () => {
    measureInitial();
    render();
  }, { passive: true });

  render();
})();


// TU HISTORIA · foto dentro de las letras, sin zoom ni desplazamiento.
// El loop usa CSS (5 fotos, 3s por foto, fundido de 1.2s) y se suspende
// fuera de pantalla, en pestaña oculta o con movimiento reducido.
(() => {
  'use strict';

  const section = document.querySelector('[data-historia-cta]');
  const inner = section?.querySelector('.historia-cta__inner');
  const title = section?.querySelector('.historia-cta__title');
  const base = title?.querySelector('.historia-cta__mask--base');
  if (!section || !inner || !title || !base) return;

  const revealItems = [...section.querySelectorAll('[data-historia-reveal]')];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canMask = window.CSS?.supports?.('background-clip', 'text') ||
    window.CSS?.supports?.('-webkit-background-clip', 'text');
  let visible = false;
  let revealed = false;
  let suspended = false;
  let fittingWidth = 0;
  let fittingHeight = 0;

  function fitTitle(force = false) {
    const width = inner.clientWidth;
    if (!width) return;
    const height = window.innerHeight;
    if (!force && width === fittingWidth && height === fittingHeight) return;
    fittingWidth = width;
    fittingHeight = height;
    // Medir el glifo real, incluyendo su tracking; no depende de un ancho
    // estimado ni de la resolución física del teléfono.
    title.style.fontSize = '100px';
    const natural = base.getBoundingClientRect().width;
    if (natural > 0) {
      let size = width * .988 / natural * 100;
      // En landscape bajo conservamos espacio para las dos líneas y el cue.
      if (height <= 480 && window.innerWidth > height) size = Math.min(size, height * .27);
      title.style.fontSize = Math.max(1, Math.min(260, size)) + 'px';
    }
  }

  function reveal() {
    if (revealed) return;
    revealed = true;
    revealItems.forEach(item => item.classList.add('is-visible'));
  }

  function sync() {
    const enabled = Boolean(canMask) && !motion.matches;
    section.classList.toggle('is-mask-playing',
      enabled && visible && !document.hidden && !suspended);
    if (motion.matches) reveal();
  }

  window.addEventListener('resize', () => fitTitle(), { passive: true });
  document.fonts?.ready.then(() => fitTitle(true));
  if ('ResizeObserver' in window) {
    const resizeObserver = new ResizeObserver(() => fitTitle());
    resizeObserver.observe(inner);
  }

  fitTitle(true);
  if ('IntersectionObserver' in window) {
    if (!motion.matches) section.classList.add('is-animated');
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        visible = entry.isIntersecting && entry.intersectionRatio >= .2;
        if (visible) {
          fitTitle();
          reveal();
        }
      }
      sync();
    }, { threshold: [0, .2] });
    observer.observe(section);
  } else {
    visible = true;
    reveal();
  }

  motion.addEventListener?.('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => { suspended = true; sync(); });
  window.addEventListener('pageshow', () => { suspended = false; fitTitle(true); sync(); });
  sync();
})();


// Formación profesional: reveal individual y accesible de las dos tarjetas.
// Sin IntersectionObserver o con movimiento reducido, se muestran de entrada.
(() => {
  'use strict';

  const section = document.querySelector('[data-formacion]');
  if (!section) return;

  const items = [...section.querySelectorAll('[data-formacion-reveal]')];
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion || !('IntersectionObserver' in window)) return;

  // Solo activamos el estado inicial oculto si hay observador disponible.
  section.classList.add('is-animated');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.14, rootMargin: '0px 0px -5% 0px' });

  items.forEach((item) => observer.observe(item));
})();


// Footer: completar estos tres enlaces cuando estén disponibles.
// No colocar datos de ejemplo en producción; los vacíos quedan inactivos.
// WhatsApp: https://wa.me/549221XXXXXXXX
// Instagram: https://www.instagram.com/usuario/
// Email: mailto:correo@dominio.com
(() => {
  'use strict';
  const CONTACTOS_KENN = {
    whatsapp: 'https://wa.me/5492346415996',
    instagram: 'https://www.instagram.com/kenn_org?evlk=N3c0czdhanhkeHJh',
    email: 'mailto:estebanarcece105@gmail.com',
  };
  const footer = document.querySelector('.footer-kenn');
  if (!footer) return;
  const year = footer.querySelector('[data-footer-year]');
  if (year) year.textContent = String(new Date().getFullYear());

  footer.querySelectorAll('[data-contact-link]').forEach(link => {
    const key = link.getAttribute('data-contact-link');
    const url = String(CONTACTOS_KENN[key] || '').trim();
    const valid = key === 'email'
      ? url.startsWith('mailto:') && url.includes('@')
      : url.startsWith('https://');
    if (!valid) return;

    link.href = url;
    link.removeAttribute('aria-disabled');
    if (key !== 'email') {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  });
})();;

// Y DESPUÉS: una narración por scroll, no una lista simultánea.
// Seis frases separadas por pausas, seis mensajes acumulativos y logo final.
// Todo es reversible; conserva el scrub suave de las demás secciones.
(() => {
  'use strict';

  const section = document.querySelector('[data-fase-despues]');
  if (!section) return;

  const secret = section.closest('[data-caracol-destino]');
  const stage = section.querySelector('[data-despues-stage]');
  const header = section.querySelector('[data-despues-encabezado]');
  const phrases = [...section.querySelectorAll('[data-despues-frase]')];
  const gallery = section.querySelector('[data-despues-testimonios]');
  const cards = [...section.querySelectorAll('[data-despues-testimonio]')];
  const mark = section.querySelector('[data-despues-marca]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Solo en mobile vertical se superponen los mensajes; desktop mantiene su grilla.
  const mobileStack = window.matchMedia('(max-width: 767px) and (orientation: portrait)');
  let stackStep = 42;
  let stackSide = 6;
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const smooth = (value) => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };

  // Ventana con aparición, pausa para leer y desaparición.
  // Los rangos son posiciones del scroll, no tiempos cronometrados.
  function fadeWindow(progress, start, end, fadeLength) {
    const appear = smooth((progress - start) / fadeLength);
    const disappear = 1 - smooth((progress - (end - fadeLength)) / fadeLength);
    return appear * disappear;
  }

  // Las frases mantienen su orden incluso cuando "La fiesta termina..."
  // se repite antes y después de los mensajes.
  const phraseWindows = [
    [0.028, 0.135, 0.022], // La música se apaga...
    [0.139, 0.246, 0.022], // Las luces se encienden...
    [0.250, 0.357, 0.022], // La fiesta termina...
    [0.724, 0.789, 0.017], // La fiesta termina... (segunda vez)
    [0.794, 0.857, 0.017], // Lo que queda...
    [0.862, 0.938, 0.018], // Recién empieza.
  ];

  function render(progress) {
    const headerOut = smooth((progress - 0.925) / 0.045);
    header.style.opacity = String(1 - headerOut);
    header.style.visibility = headerOut < 0.995 ? 'visible' : 'hidden';

    phrases.forEach((phrase, index) => {
      const w = phraseWindows[index];
      if (!w) return;
      const opacity = fadeWindow(progress, w[0], w[1], w[2]);
      phrase.style.opacity = String(opacity);
      phrase.style.visibility = opacity > 0.003 ? 'visible' : 'hidden';
      phrase.style.transform =
        'translate3d(-50%, calc(-50% + ' + ((1 - opacity) * 25).toFixed(2) + 'px), 0)';
    });

    // Las capturas aparecen una tras otra. Las anteriores quedan quietas.
    // Toda la composición desaparece a la vez antes de las frases finales.
    const galleryExit = smooth((progress - 0.674) / 0.048);
    const galleryVisible = 1 - galleryExit;
    gallery.style.opacity = String(galleryVisible);
    gallery.style.visibility = galleryVisible > 0.003 ? 'visible' : 'hidden';
    const stacked = mobileStack.matches;
    // El paso de la pila se mide en refresh, no en cada frame de scroll.
    cards.forEach((card, index) => {
      // Conservamos el mismo orden y los mismos momentos de aparición.
      const appearAt = 0.369 + index * 0.046;
      const appear = smooth((progress - appearAt) / 0.029);
      card.style.opacity = String(appear);
      if (stacked) {
        // Cada mensaje nuevo queda delante y más abajo, con un pequeño
        // escalonado lateral que ayuda a distinguir los contornos.
        const offsetY = (index - (cards.length - 1) / 2) * stackStep +
          (1 - appear) * 16;
        const offsetX = index % 2 === 0 ? -stackSide : stackSide;
        card.style.zIndex = String(index + 1);
        card.style.transform =
          'translate3d(calc(-50% + ' + offsetX.toFixed(2) + 'px), calc(-50% + ' +
          offsetY.toFixed(2) + 'px), 0) ' +
          'scale(' + (0.96 + 0.04 * appear).toFixed(4) + ')';
      } else {
        // Desktop y mobile apaisado: disposición en grilla sin cambios.
        card.style.zIndex = '';
        card.style.transform =
          'translate3d(0, ' + ((1 - appear) * 26).toFixed(2) + 'px, 0) ' +
          'scale(' + (0.96 + 0.04 * appear).toFixed(4) + ')';
      }
    });

    // Último plano: el título se va y queda únicamente la marca Kenn.
    const logoIn = smooth((progress - 0.942) / 0.037);
    mark.style.opacity = String(logoIn);
    mark.style.visibility = logoIn > 0.003 ? 'visible' : 'hidden';
    mark.style.transform =
      'translate3d(0, ' + ((1 - logoIn) * 22).toFixed(2) + 'px, 0) ' +
      'scale(' + (0.96 + logoIn * 0.04).toFixed(4) + ')';
  }

  // No dejar que la galería invada el encabezado:
  // medimos su borde inferior según tipografía y ancho de cada dispositivo.
  function updateTestimonySafeArea() {
    if (!section.classList.contains('is-enhanced')) return;
    const gap = Math.max(20, Math.round(stage.clientHeight * 0.024));
    const safeTop = Math.ceil(header.offsetTop + header.offsetHeight + gap);
    stage.style.setProperty('--despues-safe-top', safeTop + 'px');

    if (mobileStack.matches && cards.length) {
      // La burbuja ocupa ~70% de su lienzo transparente 2:1.
      // Reservamos margen extra para las sombras y la entrada animada.
      const available = gallery.clientHeight;
      const cardHeight = cards[0].offsetHeight;
      if (available > 0 && cardHeight > 0) {
        stackStep = Math.max(0, Math.min(76,
          (available - cardHeight * .74 - 24) / Math.max(1, cards.length - 1)));
        stackSide = Math.min(7, gallery.clientWidth * .018);
      }
    }
  }

  let initialized = false;

  // El bloque está oculto hasta que se pulse PLAY. Nunca calculamos las
  // medidas del pin mientras el ancestro permanezca con [hidden].
  if (reducedMotion || !window.gsap || !window.ScrollTrigger || !secret) return;

  function initialize() {
    if (initialized || secret.hidden) return;
    initialized = true;
    window.gsap.registerPlugin(window.ScrollTrigger);
    section.classList.add('is-enhanced');
    secret.classList.add('has-despues-3d');
    updateTestimonySafeArea();

    const state = { progress: 0 };
    window.gsap.to(state, {
      progress: 1,
      ease: 'none',
      onUpdate: () => render(state.progress),
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () => '+=' + Math.round(Math.max(window.innerHeight, 480) * 10.2),
        pin: stage,
        pinSpacing: true,
        // Este pin nace al pulsar PLAY, pero está ANTES de servicios
        // y del segundo EL MOMENTO. Debe medirse primero.
        refreshPriority: 1,
        scrub: window.innerWidth < 768 ? 0.8 : 1.1,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onRefreshInit: updateTestimonySafeArea,
        onRefresh: () => render(state.progress),
      },
    });

    render(state.progress);
    // Reordenar cálculos por prioridad: si no, el segundo EL MOMENTO
    // conserva posiciones anteriores a los ~10 viewport de pinSpacing
    // creados ahora en Y DESPUÉS y aparece sobre los testimonios.
    window.ScrollTrigger.sort();
    window.ScrollTrigger.refresh(true);
  }

  if (!secret.hidden) {
    window.requestAnimationFrame(initialize);
    return;
  }

  const observer = new MutationObserver(() => {
    if (secret.hidden) return;
    observer.disconnect();
    window.requestAnimationFrame(initialize);
  });
  observer.observe(secret, { attributes: true, attributeFilter: ['hidden'] });

  // PLAY comunica la apertura: preferimos medir de forma síncrona antes
  // de scrollIntoView; el MutationObserver sigue como respaldo.
  window.addEventListener('kenn:secret-opened', initialize, { once: true });
})();


// Guía contextual: un solo temporizador, sin modificar el scroll ni las animaciones.
// Aparece 1,75s después de detenerse en una escena habilitada; se retira al primer gesto.
(() => {
  'use strict';

  const cue = document.querySelector('[data-idle-scroll-cue]');
  if (!cue) return;

  // Usamos los escenarios visibles (no los contenedores de pinSpacing).
  // La intro secreta es solo su bloque inicial: ANTES y DURANTE quedan fuera.
  const scenes = [...document.querySelectorAll(
    '[data-tu-momento], [data-caracol-stage], .experiencia-kenn__inner, ' +
    '[data-despues-stage], [data-momento-expand-stage], [data-historia-cta]'
  )];
  const outro = document.querySelector('[data-caracol-outro]');
  const playButton = outro?.querySelector('[data-caracol-play]');
  const menu = document.querySelector('.fullscreen-menu');
  const wipe = document.querySelector('[data-caracol-wipe]');
  const veil = document.querySelector('[data-kenn-navigation-fade]');
  const delay = 600;
  let timer = 0;
  let touching = false;

  function hide() {
    cue.classList.remove('is-visible');
  }

  function cancel() {
    if (timer) window.clearTimeout(timer);
    timer = 0;
    hide();
  }

  function blocked() {
    return document.hidden || touching ||
      (window.visualViewport?.scale || 1) > 1.05 ||
      menu?.classList.contains('is-open') ||
      wipe?.classList.contains('is-active') ||
      veil?.classList.contains('is-active');
  }

  function playIsComplete() {
    if (!outro || !playButton || playButton.disabled ||
        playButton.closest('[hidden], [inert]')) return false;
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop || 0;
    const bottom = top + (viewport?.height || window.innerHeight);
    const rect = playButton.getBoundingClientRect();
    if (rect.height <= 0 || rect.width <= 0 ||
        rect.top >= bottom || rect.bottom <= top) return false;
    const parentStyle = getComputedStyle(outro);
    const buttonStyle = getComputedStyle(playButton);
    return parentStyle.visibility === 'visible' && Number(parentStyle.opacity) >= 1 &&
      buttonStyle.visibility === 'visible' && Number(buttonStyle.opacity) >= 1 &&
      buttonStyle.pointerEvents !== 'none';
  }

  function isVisibleScene() {
    if (blocked()) return false;

    const viewport = window.visualViewport;
    const top = viewport?.offsetTop || 0;
    const height = viewport?.height || window.innerHeight;
    if (height <= 0) return false;
    const center = top + height * .5;
    // La pregunta y el PLAY a medio revelar todavía necesitan scroll.
    // Solo cede la guía cuando termina la animación y el botón es accionable.
    if (playIsComplete()) return false;

    return scenes.some(scene => {
      if (scene.closest('[hidden], [inert]')) return false;
      const rect = scene.getBoundingClientRect();
      return rect.height > 0 && rect.width > 0 &&
        rect.top <= center && rect.bottom >= center;
    });
  }

  function schedule() {
    cancel();
    if (blocked()) return;
    timer = window.setTimeout(() => {
      timer = 0;
      if (isVisibleScene()) cue.classList.add('is-visible');
    }, delay);
  }

  // Wheel/touchmove ocultan la ayuda al recibir el gesto, antes del scroll.
  // El evento scroll también cubre inercia, teclado, barra y desplazamientos JS.
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('wheel', schedule, { passive: true });
  window.addEventListener('touchstart', () => {
    touching = true;
    cancel();
  }, { passive: true });
  window.addEventListener('touchmove', cancel, { passive: true });
  const endTouch = event => {
    touching = event.touches.length > 0;
    schedule();
  };
  window.addEventListener('touchend', endTouch, { passive: true });
  window.addEventListener('touchcancel', endTouch, { passive: true });

  window.addEventListener('keydown', event => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) {
      schedule();
    }
  });
  window.addEventListener('resize', schedule, { passive: true });
  window.visualViewport?.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('kenn:secret-opened', schedule);
  window.addEventListener('pagehide', cancel);
  window.addEventListener('pageshow', schedule);
  document.addEventListener('visibilitychange', schedule);

  // Las transiciones y el menú pueden cambiar sin mover la página.
  if ('MutationObserver' in window) {
    const observer = new MutationObserver(schedule);
    [menu, wipe, veil].filter(Boolean).forEach(element => {
      observer.observe(element, { attributes: true, attributeFilter: ['class'] });
    });

    // El scrub de GSAP puede terminar de revelar PLAY tras el último gesto.
    // No recalculamos la geometría en cada frame: solo si la guía está visible.
    if (playButton) {
      const playObserver = new MutationObserver(() => {
        if (cue.classList.contains('is-visible') && playIsComplete()) hide();
      });
      playObserver.observe(playButton, { attributes: true, attributeFilter: ['style', 'disabled'] });
      playObserver.observe(outro, { attributes: true, attributeFilter: ['style', 'inert', 'class'] });
    }
  }

  // Si GSAP recalcula las escenas sin movimiento (p. ej. carga de imágenes),
  // volvemos a comprobar la escena final cuando la página quede quieta.
  window.ScrollTrigger?.addEventListener('refresh', schedule);
  schedule();
})();
