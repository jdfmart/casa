// Cores da aplicação. A escolha fica guardada em cada dispositivo.
const Theme = (() => {
  const KEY = 'casa.cores';
  // As três cores de cada tema são só a amostra; as cores a sério estão em styles.css.
  const THEMES = [
    { id: 'rosa', name: 'Petróleo e rosa', sample: ['#00374b', '#216278', '#f4cbc7'] },
    { id: 'menta', name: 'Petróleo e menta', sample: ['#0d313a', '#2a6070', '#8fd8b4'] },
    { id: 'claro', name: 'Petróleo claro', sample: ['#e9f2f5', '#cfe2e9', '#216278'] },
  ];
  let current = THEMES[0].id;

  function apply(id) {
    const theme = THEMES.find((item) => item.id === id) || THEMES[0];
    current = theme.id;
    document.documentElement.dataset.theme = theme.id;
    document.querySelector('meta[name="theme-color"]').content = theme.sample[0];
  }
  function choose(id) {
    apply(id);
    try { localStorage.setItem(KEY, current); } catch { /* fica só até fechar a página */ }
  }

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* usa o tema inicial */ }
  apply(saved);
  return { THEMES, choose, current: () => current };
})();
