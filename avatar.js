(() => {
    const button = document.getElementById('avatar-interaction');
    const canvas = button?.querySelector('canvas');
    const context = canvas?.getContext('2d');
    if (!button || !context) return;

    const touchQuery = matchMedia('(hover: none), (pointer: coarse)');
    let touchMode = touchQuery.matches;
    let inside = false;
    let visible = true;
    let ready = false;
    let manifest;
    const atlases = {};
    let stretchPromise = null;
    let pendingStretch = 0;
    let mode = 'still';
    let frame = 0;
    let elapsed = 0;
    let previousTime = null;
    let animationId = null;

    function updateLabel() {
        button.setAttribute('aria-label', window.siteLanguage === 'en'
            ? 'Threepeater: click to stretch' : '三线射手：点击伸懒腰');
    }
    updateLabel();
    window.addEventListener('site-language-change', updateLabel);

    function inCircle(event) {
        const rect = button.getBoundingClientRect();
        const x = (event.clientX - rect.left - rect.width / 2) / (rect.width / 2);
        const y = (event.clientY - rect.top - rect.height / 2) / (rect.height / 2);
        return x * x + y * y <= 1;
    }
    function draw() {
        const atlas = atlases[mode === 'stretch' ? 'stretch' : 'idle'];
        const index = frame;
        const { width, height, columns } = manifest;
        context.clearRect(0, 0, width, height);
        context.drawImage(atlas, (index % columns) * width, Math.floor(index / columns) * height,
            width, height, 0, 0, width, height);
    }
    function queue() {
        if (ready && visible && !document.hidden && mode !== 'still' && animationId === null) {
            animationId = requestAnimationFrame(tick);
        }
    }
    function setMode(next) {
        pendingStretch += 1;
        if (animationId !== null) cancelAnimationFrame(animationId);
        animationId = null;
        mode = next;
        frame = 0;
        elapsed = 0;
        previousTime = null;
        button.dataset.animation = mode;
        if (ready) draw();
        queue();
    }
    function settle() {
        setMode(touchMode || inside ? 'idle' : 'still');
    }
    function tick(timestamp) {
        animationId = null;
        if (!visible || document.hidden) { previousTime = null; return; }
        if (previousTime !== null) elapsed += timestamp - previousTime;
        previousTime = timestamp;
        let clip = manifest.clips[mode === 'stretch' ? 'stretch' : 'idle'];
        while (elapsed >= clip.durations[frame]) {
            elapsed -= clip.durations[frame];
            frame += 1;
            if (frame === clip.durations.length) {
                if (mode === 'stretch') { settle(); return; }
                frame = 0;
            }
        }
        draw();
        queue();
    }
    function mousePosition(event) {
        if (event.pointerType !== 'mouse') return;
        const wasTouch = touchMode;
        touchMode = false;
        const nextInside = inCircle(event);
        if (nextInside === inside && !wasTouch) return;
        inside = nextInside;
        button.classList.toggle('is-hovered', inside);
        if (!inside || mode !== 'stretch') settle();
    }
    window.addEventListener('pointermove', mousePosition, { passive: true });
    button.addEventListener('pointerenter', mousePosition);
    button.addEventListener('pointerleave', event => {
        if (event.pointerType !== 'mouse') return;
        touchMode = false;
        inside = false;
        button.classList.remove('is-hovered');
        settle();
    });
    button.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'mouse') touchMode = true;
    });
    button.addEventListener('click', event => {
        // A keyboard-activated click has no pointer coordinates.
        if (event.detail !== 0 && !inCircle(event)) return;
        if (ready && atlases.stretch) {
            setMode('stretch');
            return;
        }
        const request = ++pendingStretch;
        initialization.then(loadStretch).then(() => {
            if (request === pendingStretch) setMode('stretch');
        }).catch(() => { /* Keep the first frame or idle loop if the download fails. */ });
    });
    window.addEventListener('blur', () => {
        if (!touchMode) {
            inside = false;
            button.classList.remove('is-hovered');
            settle();
        }
    });
    touchQuery.addEventListener('change', event => {
        touchMode = event.matches;
        inside = false;
        settle();
    });
    document.addEventListener('visibilitychange', () => {
        if (animationId !== null) cancelAnimationFrame(animationId);
        animationId = null;
        previousTime = null;
        queue();
    });
    const observer = new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        if (!visible) {
            if (animationId !== null) cancelAnimationFrame(animationId);
            animationId = null;
            previousTime = null;
            if (!touchMode) { inside = false; setMode('still'); }
        } else queue();
    });
    observer.observe(button);

    function loadImage(source, priority) {
        const image = new Image();
        image.fetchPriority = priority;
        image.src = source;
        return image.decode().then(() => image);
    }
    function loadStretch() {
        if (!stretchPromise) {
            stretchPromise = loadImage('images/threepeater/stretch.webp', 'low')
                .then(image => { atlases.stretch = image; })
                .catch(error => { stretchPromise = null; throw error; });
        }
        return stretchPromise;
    }
    async function init() {
        const [metadata, idle] = await Promise.all([
            fetch('images/threepeater/animation.json?v=2').then(response => {
                if (!response.ok) throw new Error('Animation metadata unavailable');
                return response.json();
            }),
            loadImage('images/threepeater/idle.webp', 'high'),
        ]);
        manifest = metadata;
        atlases.idle = idle;
        canvas.width = manifest.width;
        canvas.height = manifest.height;
        ready = true;
        button.classList.add('animation-ready');
        // Do not invalidate a click queued while the idle image was loading.
        const queuedRequest = pendingStretch;
        settle();
        pendingStretch = queuedRequest;
        loadStretch().catch(() => {});
    }
    const initialization = init();
    initialization.catch(() => {
        // Keep the idle first frame visible if animation assets cannot load.
        button.dataset.animation = 'fallback';
    });
})();
