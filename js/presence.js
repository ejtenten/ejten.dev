(() => {
  const userId = '773984190035132447';
  const discordCdn = 'https://cdn.discordapp.com';
  const visual = document.querySelector('.intro__visual');
  const activity = visual.querySelector('.presence');
  const projects = document.querySelector('.projects');
  const discordCard = document.getElementById('discord-card');
  const discordName = document.getElementById('discord-name');
  const customStatus = document.getElementById('discord-custom-status');
  const presenceLabel = document.getElementById('discord-presence');
  const avatar = discordCard.querySelector('img');
  const defaultAvatar = avatar.src;
  const spotifyCard = document.getElementById('spotify-card');
  const spotifyRow = spotifyCard.closest('.presence__spotify');
  const spotifySong = document.getElementById('spotify-song');
  const spotifyArtist = document.getElementById('spotify-artist');
  const spotifyTime = document.getElementById('spotify-time');
  const progress = document.getElementById('spotify-progress');
  const progressFill = spotifyCard.querySelector('.presence-card__fill');
  const cover = spotifyCard.querySelector('.presence-card__cover');
  const connectedStatuses = ['online', 'idle', 'dnd'];
  const desktopLayout = matchMedia('(min-width: 48rem)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let discordStatus = 'unavailable';
  let track;
  let pendingTrack;
  let progressTimer;
  let progressAnimation;
  let artwork;
  let hasPlaybackPalette = false;

  function placeActivity() {
    const isDesktop = desktopLayout.matches;
    const parent = isDesktop ? visual : projects.parentElement;
    if (activity.parentElement === parent) return;

    const focused = activity.contains(document.activeElement) ? document.activeElement : null;
    if (isDesktop) visual.append(activity);
    else projects.before(activity);
    focused?.focus({ preventScroll: true });
  }

  function subscribeToPresence(onPresence) {
    let retryDelay = 1000;

    function connect() {
      const socket = new WebSocket('wss://api.lanyard.rest/socket');
      const handshakeTimeout = setTimeout(() => socket.close(), 10_000);
      let heartbeat;

      socket.addEventListener('message', ({ data }) => {
        let message;
        try {
          message = JSON.parse(data);
        } catch {
          return;
        }

        if (message?.op === 1 && Number.isFinite(message.d?.heartbeat_interval) &&
            message.d.heartbeat_interval > 0 && heartbeat === undefined) {
          socket.send(JSON.stringify({ op: 2, d: { subscribe_to_id: userId } }));
          heartbeat = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) socket.send('{"op":3}');
          }, message.d.heartbeat_interval);
        }

        if (message?.op === 0 && ['INIT_STATE', 'PRESENCE_UPDATE'].includes(message.t) &&
            message.d?.discord_user?.id === userId) {
          clearTimeout(handshakeTimeout);
          retryDelay = 1000;
          onPresence(message.d);
        }
      });

      socket.addEventListener('close', () => {
        clearTimeout(handshakeTimeout);
        clearInterval(heartbeat);
        onPresence(null);
        setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 30_000);
      });
    }

    connect();
  }

  function renderDiscord(presence) {
    discordCard.dataset.presence = discordStatus;
    presenceLabel.textContent = discordStatus === 'unavailable' ? 'status unavailable' : discordStatus;

    const user = presence?.discord_user;
    if (user) {
      discordName.textContent = user.global_name || user.username || 'ejten';
      const url = user.avatar
        ? `${discordCdn}/avatars/${userId}/${encodeURIComponent(user.avatar)}.webp?size=128`
        : defaultAvatar;
      if (avatar.src !== url) {
        avatar.hidden = false;
        avatar.src = url;
      }
    }

    const customActivity = presence?.activities?.find(({ type }) => type === 4);
    const text = customActivity?.state?.trim() || '';
    const emoji = customActivity?.emoji;
    if (/^\d+$/.test(emoji?.id)) {
      const icon = document.createElement('img');
      icon.src = `${discordCdn}/emojis/${emoji.id}.webp?size=32`;
      icon.alt = emoji.name || '';
      customStatus.replaceChildren(icon, text);
    } else {
      customStatus.textContent = [emoji?.name, text].filter(Boolean).join(' ');
    }
    customStatus.hidden = !emoji?.name && !emoji?.id && !text;
  }

  function samplePalette(image) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 24;
    const context = canvas.getContext('2d');
    if (!context) return;

    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const buckets = new Map();
    let luminance = 0;
    let opaquePixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b, alpha] = data.subarray(i, i + 4);
      if (alpha < 128) continue;
      luminance += .2126 * r + .7152 * g + .0722 * b;
      opaquePixels++;
      const high = Math.max(r, g, b);
      const low = Math.min(r, g, b);
      if (high < 36 || low > 222 || high - low < 18) continue;

      // Group similar colors so small variations do not split up the dominant hues.
      const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
      const bucket = buckets.get(key) ?? { sum: [0, 0, 0], count: 0, score: 0 };
      bucket.count++;
      bucket.score += .35 + (high - low) / 255;
      bucket.sum[0] += r;
      bucket.sum[1] += g;
      bucket.sum[2] += b;
      buckets.set(key, bucket);
    }

    const colors = [...buckets.values()]
      .sort((a, b) => b.score - a.score)
      .map(({ sum, count }) => sum.map(channel => Math.round(channel / count)));
    if (!opaquePixels) return;
    const gray = Math.round(luminance / opaquePixels);
    const first = colors[0] ?? [gray, gray, gray];
    const second = colors.find(color => Math.hypot(...color.map((value, i) => value - first[i])) >= 56);
    return [first, second ?? first].map(color => `rgb(${color.join(' ')})`);
  }

  function renderArt() {
    const connected = connectedStatuses.includes(discordStatus);
    visual.dataset.artTheme = !connected ? 'offline' : hasPlaybackPalette ? 'spotify' : 'online';
  }

  function applyCoverPalette(image) {
    if (image.crossOrigin !== 'anonymous') return;
    let palette;
    try {
      palette = samplePalette(image);
    } catch {
      // Keep the last palette if the new cover cannot be sampled.
    }
    if (!palette) return;

    hasPlaybackPalette = true;
    visual.style.setProperty('--art-color-start', palette[0]);
    visual.style.setProperty('--art-color-end', palette[1]);
    renderArt();
  }

  function decodeCover(image, url) {
    image.src = url;
    return image.decode().then(() => true, () => false);
  }

  async function loadCover(request) {
    const image = new Image();
    image.alt = '';
    image.crossOrigin = 'anonymous';
    let loaded = await decodeCover(image, request.url);
    if (!loaded && artwork === request) {
      // Display the cover even if its server stops allowing pixel reads.
      image.removeAttribute('crossorigin');
      loaded = await decodeCover(image, request.url);
    }
    if (loaded) return image;
  }

  async function loadPlaybackArt(url) {
    if (artwork && artwork.url === url) return;
    const request = { url };
    artwork = request;
    const image = url ? await loadCover(request) : undefined;
    if (artwork !== request) return;

    if (image) applyCoverPalette(image);
    request.layer = image ?? document.createElement('span');
    renderCover();
  }

  function renderCover() {
    const layer = artwork?.layer;
    if (!layer || !track || artwork.url !== track.coverUrl || layer.parentNode === cover) return;
    if (!canAnimatePlayback()) {
      cover.replaceChildren(layer);
      return;
    }

    cover.append(layer);
    const fade = layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease' });
    fade.onfinish = () => {
      while (layer.previousElementSibling) cover.firstElementChild.remove();
    };
  }

  function formatTime(ms) {
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function stopProgressAnimation() {
    progressAnimation?.cancel();
    progressAnimation = undefined;
  }

  function fillProgress(from, to, options) {
    stopProgressAnimation();
    progressAnimation = progressFill.animate(
      [{ width: from }, { width: to }],
      { fill: 'both', ...options },
    );
    return progressAnimation;
  }

  function progressWidth(now) {
    const elapsed = Math.max(0, now - track.start);
    return `${Math.min(1, elapsed / (track.end - track.start)) * 100}%`;
  }

  function canAnimatePlayback() {
    return !reducedMotion.matches && !document.hidden;
  }

  function animateProgress(glideFrom, { duration: glideDuration = 320, delay = 0 } = {}) {
    const now = Date.now();
    if (!track || now >= track.end || !canAnimatePlayback()) {
      stopProgressAnimation();
      return;
    }

    if (glideFrom) {
      const wait = Math.min(delay, (track.end - now) / 3);
      const duration = Math.min(glideDuration, track.end - now - wait);
      const glide = fillProgress(glideFrom, progressWidth(now + wait + duration), {
        delay: wait,
        duration,
        easing: 'cubic-bezier(.2,.75,.3,1)',
      });
      glide.onfinish = () => {
        if (progressAnimation !== glide) return;
        updateProgress();
        animateProgress();
      };
      return;
    }

    fillProgress(progressWidth(now), '100%', {
      delay: Math.max(0, track.start - now),
      duration: track.end - Math.max(now, track.start),
    });
  }

  function hidePlayback() {
    if (!track) return;
    const width = getComputedStyle(progressFill).width;
    track = undefined;
    clearInterval(progressTimer);
    progressTimer = undefined;
    stopProgressAnimation();
    progressFill.style.width = width;
    if (document.activeElement === spotifyCard) discordCard.focus();
    spotifyCard.inert = true;
    spotifyCard.removeAttribute('href');
    artwork = undefined;
    hasPlaybackPalette = false;
    renderArt();
  }

  function updateProgress() {
    if (!track) return;

    const now = Date.now();
    // Allow the next presence update to arrive at the end of a song.
    if (!pendingTrack && now >= track.end + 2000) {
      hidePlayback();
      return;
    }

    const duration = track.end - track.start;
    const elapsed = Math.min(duration, Math.max(0, now - track.start));
    progress.max = duration;
    progress.value = elapsed;
    progressFill.style.width = progressWidth(now);
    spotifyTime.textContent = `${formatTime(elapsed)} / ${formatTime(duration)}`;
  }

  function readTrack(spotify) {
    const { start, end } = spotify?.timestamps ?? {};
    if (!spotify || !/^[a-z\d]+$/i.test(spotify.track_id ?? '') ||
        !Number.isFinite(start) || !Number.isFinite(end) || end <= start || end <= Date.now()) {
      return;
    }

    return {
      id: spotify.track_id,
      start,
      end,
      song: spotify.song ?? '',
      artist: spotify.artist ?? '',
      coverUrl: /^https:\/\/i\.scdn\.co\/image\/[a-z\d]+$/i.test(spotify.album_art_url ?? '')
        ? spotify.album_art_url
        : undefined,
    };
  }

  function changedTiming(next) {
    return track?.start !== next.start || track?.end !== next.end;
  }

  function displayTrack(next, seekFrom) {
    pendingTrack = undefined;
    spotifyCard.removeAttribute('data-switching');
    if (!next) {
      hidePlayback();
      return;
    }

    const opening = !track;
    const newTrack = track?.id !== next.id;
    const restart = newTrack || changedTiming(next) || Boolean(seekFrom);
    track = next;
    // Establish the collapsed layout even when playback arrives before the first paint.
    if (opening) spotifyRow.getBoundingClientRect();
    spotifyCard.href = `https://open.spotify.com/track/${track.id}`;
    spotifySong.textContent = track.song;
    spotifyArtist.textContent = track.artist;
    spotifyCard.inert = false;
    renderCover();
    progressTimer ??= setInterval(updateProgress, 1000);
    updateProgress();
    if (newTrack) animateProgress('0%', opening ? { duration: 800, delay: 180 } : { duration: 420 });
    else if (restart) animateProgress(seekFrom);
  }

  function changeTrack(next) {
    if (next) {
      if (!track) cover.replaceChildren();
      loadPlaybackArt(next.coverUrl);
    }
    const canAnimate = canAnimatePlayback();
    if (!next || !track || !canAnimate || track.id === next.id) {
      const seek = canAnimate && next && track?.id === next.id && (changedTiming(next) || pendingTrack);
      displayTrack(next, seek ? getComputedStyle(progressFill).width : undefined);
      return;
    }

    const isSwitching = Boolean(pendingTrack);
    pendingTrack = next;
    if (isSwitching) return;

    spotifyCard.setAttribute('data-switching', '');
    const rewind = fillProgress(getComputedStyle(progressFill).width, '0%', {
      duration: 420,
      easing: 'cubic-bezier(.3,.15,.35,1)',
    });
    rewind.onfinish = () => {
      if (progressAnimation === rewind) displayTrack(pendingTrack);
    };
  }

  function renderPresence(presence) {
    const status = presence?.discord_status;
    const connected = connectedStatuses.includes(status);
    discordStatus = connected || status === 'offline' ? status : 'unavailable';
    renderDiscord(presence);
    const spotify = connected && presence.listening_to_spotify ? presence.spotify : undefined;
    changeTrack(readTrack(spotify));
    renderArt();
  }

  function syncProgress() {
    if (reducedMotion.matches) {
      for (const fade of cover.getAnimations({ subtree: true })) fade.finish();
    }
    if (pendingTrack) displayTrack(pendingTrack);
    else if (track) {
      updateProgress();
      animateProgress();
    }
  }

  avatar.addEventListener('error', () => {
    if (avatar.src === defaultAvatar) avatar.hidden = true;
    else avatar.src = defaultAvatar;
  });
  document.addEventListener('visibilitychange', syncProgress);
  reducedMotion.addEventListener('change', syncProgress);
  desktopLayout.addEventListener('change', placeActivity);
  placeActivity();
  subscribeToPresence(renderPresence);
})();
