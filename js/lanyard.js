function createLanyardClient(userId) {
  const socketUrl = 'wss://api.lanyard.rest/socket';
  const userUrl = `https://api.lanyard.rest/v1/users/${userId}`;
  const timeoutMs = 10_000;
  const initialRetryMs = 1000;
  const maxRetryMs = 30_000;

  function matchesUser(presence) {
    return presence?.discord_user?.id === userId;
  }

  async function fetchPresence() {
    const response = await fetch(userUrl, {
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return;

    const { data } = await response.json();
    if (matchesUser(data)) return data;
  }

  function subscribe(onPresence) {
    let retryDelay = initialRetryMs;

    function connect() {
      const socket = new WebSocket(socketUrl);
      const handshakeTimeout = setTimeout(() => socket.close(), timeoutMs);
      let heartbeatTimer;

      socket.addEventListener('message', ({ data }) => {
        let message;
        try {
          message = JSON.parse(data);
        } catch {
          return;
        }

        if (message?.op === 1) {
          const interval = message.d?.heartbeat_interval;
          if (!Number.isFinite(interval) || interval <= 0 || heartbeatTimer !== undefined) return;

          socket.send(JSON.stringify({ op: 2, d: { subscribe_to_id: userId } }));
          heartbeatTimer = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) socket.send('{"op":3}');
          }, interval);
          return;
        }

        if (message?.op === 0 && ['INIT_STATE', 'PRESENCE_UPDATE'].includes(message.t) &&
            matchesUser(message.d)) {
          clearTimeout(handshakeTimeout);
          retryDelay = initialRetryMs;
          onPresence(message.d);
        }
      });

      socket.addEventListener('close', () => {
        clearTimeout(handshakeTimeout);
        clearInterval(heartbeatTimer);
        onPresence(null);
        setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, maxRetryMs);
      });
    }

    connect();
  }

  return { fetchPresence, subscribe };
}
