(() => {
  const visual = document.querySelector('.intro__visual');
  const activity = visual.querySelector('.presence');
  const projects = document.querySelector('.projects');
  const desktopLayout = matchMedia('(min-width: 48rem)');
  const discordRefreshMs = 15_000;
  const updateSpotify = createSpotifyCard(setPlaybackPalette);
  let lastDiscord = discordCardView.initial;
  let discordExpiryTimer;
  let discordRefreshPending = false;
  let discordSocketUpdates = 0;
  let onlineArtTheme = 'online';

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
    const { userId } = discordCardView;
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

  function renderArt() {
    const discordOnline = discordCardView.isConnected(lastDiscord?.status);
    visual.dataset.artTheme = discordOnline ? onlineArtTheme : 'offline';
  }

  function setPlaybackPalette(palette) {
    onlineArtTheme = palette ? 'spotify' : 'online';
    if (palette) {
      const [start, end] = palette;
      visual.style.setProperty('--art-color-start', start);
      visual.style.setProperty('--art-color-end', end);
    }
    renderArt();
  }

  function scheduleDiscordExpiry() {
    clearTimeout(discordExpiryTimer);
    if (!lastDiscord) return;

    const remaining = discordCardView.remaining(lastDiscord);
    if (remaining > 0) {
      discordExpiryTimer = setTimeout(scheduleDiscordExpiry, remaining);
      return;
    }

    lastDiscord = undefined;
    discordCardView.render();
    renderArt();
  }

  function updateDiscord(snapshot) {
    const changed = !lastDiscord || Object.keys(snapshot).some(key => snapshot[key] !== lastDiscord[key]);
    if (!changed && Date.now() - lastDiscord.savedAt < discordRefreshMs) return;

    lastDiscord = discordCardView.save(snapshot);
    scheduleDiscordExpiry();
    if (changed) discordCardView.render(lastDiscord);
  }

  async function refreshDiscord() {
    if (discordRefreshPending) return;
    discordRefreshPending = true;
    const socketUpdates = discordSocketUpdates;
    const { userId } = discordCardView;
    try {
      const response = await fetch(`https://api.lanyard.rest/v1/users/${userId}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return;

      const { data } = await response.json();
      // A response started before a live update may contain an older snapshot.
      if (socketUpdates !== discordSocketUpdates || data?.discord_user?.id !== userId) return;
      const snapshot = discordCardView.fromPresence(data);
      if (!snapshot) return;

      updateDiscord(snapshot);
      if (!discordCardView.isConnected(snapshot.status)) updateSpotify();
      renderArt();
    } catch {
      // Keep the current snapshot until it expires if the request fails.
    } finally {
      discordRefreshPending = false;
    }
  }

  function renderPresence(presence) {
    if (!presence) {
      updateSpotify();
      return;
    }

    const snapshot = discordCardView.fromPresence(presence);
    if (!snapshot) return;

    discordSocketUpdates++;
    updateDiscord(snapshot);

    const connected = discordCardView.isConnected(lastDiscord.status);
    updateSpotify(connected && presence.listening_to_spotify ? presence.spotify : undefined);
    renderArt();
  }

  desktopLayout.addEventListener('change', placeActivity);
  placeActivity();
  renderArt();
  delete document.documentElement.dataset.discordCachedOnline;
  scheduleDiscordExpiry();
  subscribeToPresence(renderPresence);
  setInterval(refreshDiscord, discordRefreshMs);
})();
