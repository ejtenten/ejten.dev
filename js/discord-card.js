const discordCardView = (() => {
  const userId = '773984190035132447';
  const discordCdn = 'https://cdn.discordapp.com';
  const storageKey = `discord-card:v1:${userId}`;
  const lifetime = 5 * 60_000;
  let card;
  let name;
  let customStatus;
  let presenceLabel;
  let avatar;
  let defaultAvatar;

  function isConnected(status) {
    return ['online', 'idle', 'dnd'].includes(status);
  }

  function isKnown(status) {
    return isConnected(status) || status === 'offline';
  }

  function remaining(snapshot) {
    return snapshot ? snapshot.savedAt + lifetime - Date.now() : 0;
  }

  function read() {
    try {
      const snapshot = JSON.parse(localStorage.getItem(storageKey));
      if (snapshot && isKnown(snapshot.status) && Number.isFinite(snapshot.savedAt) &&
          snapshot.savedAt <= Date.now() && remaining(snapshot) > 0 &&
          typeof snapshot.name === 'string' && typeof snapshot.statusText === 'string' &&
          typeof snapshot.emojiName === 'string' && typeof snapshot.emojiId === 'string' &&
          typeof snapshot.avatarHash === 'string') {
        return snapshot;
      }
    } catch {
      // The live view also works when storage is unavailable or invalid.
    }
  }

  function save(snapshot) {
    const saved = { ...snapshot, savedAt: Date.now() };
    try {
      localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      // Keep the snapshot in memory if storage is unavailable.
    }
    return saved;
  }

  function fromPresence(presence) {
    const status = presence.discord_status;
    if (!isKnown(status)) return;

    const user = presence.discord_user;
    const customActivity = Array.isArray(presence.activities)
      ? presence.activities.find(activity => activity?.type === 4)
      : undefined;
    return {
      status,
      name: user.global_name || user.username || 'ejten',
      avatarHash: user.avatar || '',
      statusText: customActivity?.state?.trim() || '',
      emojiName: customActivity?.emoji?.name || '',
      emojiId: customActivity?.emoji?.id || '',
    };
  }

  function render(snapshot) {
    const status = snapshot?.status ?? 'unavailable';
    card.dataset.presence = status;
    presenceLabel.textContent = status === 'unavailable' ? 'status unavailable' : status;

    if (snapshot) {
      name.textContent = snapshot.name;
      const url = /^[a-z\d_]+$/i.test(snapshot.avatarHash)
        ? `${discordCdn}/avatars/${userId}/${snapshot.avatarHash}.webp?size=128`
        : defaultAvatar;
      if (avatar.src !== url) {
        avatar.hidden = false;
        avatar.src = url;
      }
    }

    const { statusText = '', emojiName = '', emojiId = '' } = snapshot ?? {};
    if (/^\d+$/.test(emojiId)) {
      const icon = document.createElement('img');
      icon.src = `${discordCdn}/emojis/${emojiId}.webp?size=32`;
      icon.alt = emojiName;
      customStatus.replaceChildren(icon, statusText);
    } else {
      customStatus.textContent = [emojiName, statusText].filter(Boolean).join(' ');
    }
    customStatus.hidden = !emojiName && !emojiId && !statusText;
  }

  function restore() {
    card = document.getElementById('discord-card');
    name = document.getElementById('discord-name');
    customStatus = document.getElementById('discord-custom-status');
    presenceLabel = document.getElementById('discord-presence');
    avatar = card.querySelector('img');
    defaultAvatar = avatar.src;
    avatar.addEventListener('error', () => {
      if (avatar.src === defaultAvatar) avatar.hidden = true;
      else avatar.src = defaultAvatar;
    });
    render(initial);
  }

  const initial = read();
  if (isConnected(initial?.status)) document.documentElement.dataset.discordCachedOnline = '';
  return { userId, initial, isConnected, remaining, fromPresence, save, restore, render };
})();
