(() => {
  const image = document.querySelector('.intro__art img');
  const scenes = [
    { fromHour: 22, file: '4.png', focus: 50 },
    { fromHour: 18, file: '3.png', focus: 42 },
    { fromHour: 14, file: '2.png', focus: 63 },
    { fromHour: 8, file: '1.png', focus: 64 },
  ];
  let activeScene;
  let timer;

  function updateBackground() {
    const now = new Date();
    const hour = now.getHours();
    const scene = scenes.find(({ fromHour }) => hour >= fromHour) ?? scenes[0];

    if (scene !== activeScene) {
      activeScene = scene;
      image.src = `./images/backgrounds/${scene.file}`;
      image.style.objectPosition = `${scene.focus}% center`;
    }

    clearTimeout(timer);
    const msIntoMinute = now.getSeconds() * 1000 + now.getMilliseconds();
    timer = setTimeout(updateBackground, 60_000 - msIntoMinute);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateBackground();
  });
  window.addEventListener('pageshow', updateBackground);
  updateBackground();
})();
