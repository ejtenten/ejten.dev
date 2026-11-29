(() => {
  const timeZone = 'Europe/Warsaw';
  const minuteLength = 60_000;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const clockFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
  forecastUrl.search = new URLSearchParams({
    latitude: '51.1079',
    longitude: '17.0385',
    current: 'temperature_2m,weather_code,is_day',
    timezone: timeZone,
  }).toString();

  // Tile order in images/weather-icons.png.
  const weatherIcons = ['sun', 'moon', 'partly-cloudy', 'cloud', 'fog', 'rain', 'snow', 'storm'];
  const weatherConditions = [
    { codes: [0, 1], label: 'clear', icon: 'sun' },
    { codes: [2], label: 'partly cloudy', icon: 'partly-cloudy' },
    { codes: [3], label: 'cloudy', icon: 'cloud' },
    { codes: [45, 48], label: 'fog', icon: 'fog' },
    { codes: [51, 53, 55], label: 'drizzle', icon: 'rain' },
    { codes: [56, 57], label: 'freezing drizzle', icon: 'rain' },
    { codes: [61, 63, 65, 80, 81, 82], label: 'rain', icon: 'rain' },
    { codes: [66, 67], label: 'freezing rain', icon: 'rain' },
    { codes: [71, 73, 75, 77, 85, 86], label: 'snow', icon: 'snow' },
    { codes: [95, 96, 97, 99], label: 'thunderstorm', icon: 'storm' },
  ];

  const time = document.getElementById('local-time');
  const timeText = document.getElementById('local-time-text');
  const temperatureText = document.getElementById('local-temperature-text');
  const weatherLine = document.getElementById('local-weather');
  const weatherText = document.getElementById('local-weather-text');
  const weatherIcon = document.getElementById('local-weather-icon');
  const showTime = createNumberDisplay(document.getElementById('local-time-digits'), 5);
  const showTemperature = createNumberDisplay(document.getElementById('local-temperature-digits'), 3);
  let timer;
  let lastWeatherMinute;
  let weatherPending = false;
  let hasWeather = false;

  function createNumberDisplay(container, width) {
    const placeholder = container.textContent.padStart(width);
    const digits = Array.from({ length: width }, (_, index) => {
      const slot = document.createElement('span');
      slot.className = 'local-status__digit';
      slot.textContent = placeholder[index];
      return slot;
    });
    container.replaceChildren(...digits);
    let current;

    return (value) => {
      const next = value.padStart(width);
      const animate = current !== undefined && !reducedMotion.matches && !document.hidden;

      digits.forEach((slot, index) => {
        const character = next[index];
        if (character === current?.[index]) return;

        if (animate) rollDigit(slot, current[index], character);
        else slot.textContent = character;
      });

      current = next;
    };
  }

  function rollDigit(slot, from, to) {
    const track = document.createElement('span');
    const incoming = document.createElement('span');
    const outgoing = document.createElement('span');
    incoming.textContent = to;
    outgoing.textContent = from;
    track.append(incoming, outgoing);
    slot.replaceChildren(track);
    track.animate(
      [{ transform: 'translateY(-50%)' }, { transform: 'translateY(0)' }],
      { duration: 320, easing: 'cubic-bezier(.22, .75, .3, 1)' },
    ).onfinish = () => {
      if (track.parentElement === slot) slot.textContent = to;
    };
  }

  function showWeather({ temperature_2m, weather_code, is_day }) {
    const temperature = String(Math.round(temperature_2m)).replace('-', '−');
    const condition = weatherConditions.find(({ codes }) => codes.includes(weather_code));
    const icon = is_day === 0 && condition?.icon === 'sun' ? 'moon' : condition?.icon;
    const iconFrame = weatherIcons.indexOf(icon);

    showTemperature(temperature);
    temperatureText.textContent = `${temperature}°C`;
    weatherText.textContent = condition?.label ?? 'unknown';
    weatherIcon.hidden = iconFrame < 0;
    if (!weatherIcon.hidden) weatherIcon.style.setProperty('--weather-icon-frame', iconFrame);
    weatherLine.removeAttribute('title');
  }

  async function refreshWeather() {
    weatherPending = true;
    try {
      const response = await fetch(forecastUrl, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Weather request failed');

      const { current } = await response.json();
      if (!Number.isFinite(current?.temperature_2m) || !Number.isInteger(current.weather_code)) {
        throw new Error('Missing weather data');
      }

      showWeather(current);
      hasWeather = true;
    } catch {
      if (hasWeather) weatherLine.title = 'Last available weather reading';
      else weatherText.textContent = 'Weather unavailable';
    } finally {
      weatherPending = false;
    }
  }

  function refresh() {
    clearTimeout(timer);
    const now = Date.now();
    const localTime = clockFormat.format(now);
    time.dateTime = localTime;
    timeText.textContent = localTime;
    showTime(localTime);

    const minute = Math.floor(now / minuteLength);
    if (!weatherPending && minute !== lastWeatherMinute) {
      lastWeatherMinute = minute;
      refreshWeather();
    }

    timer = setTimeout(refresh, minuteLength - (Date.now() % minuteLength));
  }

  refresh();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
})();
