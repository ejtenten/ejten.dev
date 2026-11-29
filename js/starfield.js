const STAR_COUNT = 76;
const CROSS_INTERVAL = 13;
const STAR_COLORS = ['#8b95be', '#769caa', '#ac957e', '#a4839e'];
const CYCLE_SCALE = 0.8992 / 1.21;

function createStars() {
  const stars = document.createDocumentFragment();
  let seed = 7421;

  // Keep the same pattern when the page reloads.
  function nextRandom() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }

  for (let index = 0; index < STAR_COUNT; index++) {
    const isCross = index % CROSS_INTERVAL === 0;
    const size = isCross ? 3 : 2 + Math.floor(nextRandom() * 3);
    const x = 1 + nextRandom() * 98;
    const y = 1 + nextRandom() * 98;
    const duration = (8 + nextRandom() * 9) * CYCLE_SCALE;
    const delay = -nextRandom() * duration;

    const star = document.createElement('span');
    star.className = isCross ? 'star star--cross' : 'star';
    star.style.setProperty('--x', `${x}%`);
    star.style.setProperty('--y', `${y}%`);
    star.style.setProperty('--size', `${size}px`);
    star.style.setProperty('--color', STAR_COLORS[index % STAR_COLORS.length]);
    star.style.setProperty('--cycle-duration', `${duration}s`);
    star.style.setProperty('--cycle-delay', `${delay}s`);
    stars.append(star);
  }

  return stars;
}

document.querySelector('.starfield').append(createStars());
