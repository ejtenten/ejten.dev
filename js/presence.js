(() => {
  const visual = document.querySelector('.intro__visual');
  const activity = visual.querySelector('.presence');
  const projects = document.querySelector('.projects');
  const desktopLayout = matchMedia('(min-width: 48rem)');
  const discordRefreshMs = 15_000;
  const lanyard = createLanyardClient(discordCardView.userId);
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
    try {
      const presence = await lanyard.fetchPresence();
      // A response started before a live update may contain an older snapshot.
      if (!presence || socketUpdates !== discordSocketUpdates) return;
      const snapshot = discordCardView.fromPresence(presence);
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
  lanyard.subscribe(renderPresence);
  setInterval(refreshDiscord, discordRefreshMs);
})();
