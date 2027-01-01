// Dados: cópia local, fila de alterações por enviar e sincronização com a folha.
const Store = (() => {
  const TABS = ['Receitas', 'Refeicoes', 'Compras', 'Tarefas', 'Validades'];
  const KEY = 'casa.v1';
  const empty = () => ({
    url: '', passphrase: '', local: true, lastSync: null, pending: [],
    data: Object.fromEntries(TABS.map((tab) => [tab, []])),
  });

  let state = load();
  let status = 'idle'; // idle | syncing | offline | passphrase | not_configured | server
  let running = null;
  const listeners = [];

  function load() {
    try {
      return { ...empty(), ...JSON.parse(localStorage.getItem(KEY)) };
    } catch {
      return empty();
    }
  }
  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (error) {
      console.warn('Este navegador não deixa guardar dados.', error);
    }
  }
  function notify() { listeners.forEach((listener) => listener()); }

  function apply(data, { tab, row }) {
    const rows = data[tab];
    const index = rows.findIndex((item) => item.id === row.id);
    if (row.apagado === '1') {
      if (index !== -1) rows.splice(index, 1);
    } else if (index === -1) rows.push({ ...row });
    else rows[index] = { ...rows[index], ...row };
  }

  async function request(url, passphrase, changes) {
    // Sem cabeçalho JSON de propósito: o Apps Script não responde à verificação CORS que ele provoca.
    const response = await fetch(url, {
      method: 'POST',
      body: JSON.stringify({ passphrase, changes }),
      signal: AbortSignal.timeout(40000),
    });
    return response.json();
  }

  async function runSync() {
    status = 'syncing';
    notify();
    const { url, passphrase } = state;
    const sent = state.pending.slice();
    try {
      const reply = await request(url, passphrase, sent.map(({ tab, row }) => ({ tab, row })));
      if (url !== state.url) return; // desligado entretanto
      if (!reply.ok) {
        status = reply.error;
        return;
      }
      const done = new Set(sent.map((change) => change.op));
      state.pending = state.pending.filter((change) => !done.has(change.op));
      state.data = reply.data;
      state.pending.forEach((change) => apply(state.data, change));
      state.lastSync = Date.now();
      status = 'idle';
      persist();
    } catch {
      status = 'offline';
    }
  }

  return {
    rows: (tab) => state.data[tab],
    info: () => ({ url: state.url, local: state.local, status, pending: state.pending.length, lastSync: state.lastSync }),
    onChange: (listener) => listeners.push(listener),

    /** Guarda já neste dispositivo e envia para a folha em segundo plano. */
    save(tab, row) {
      const change = { op: crypto.randomUUID(), tab, row: { ...row, id: row.id || crypto.randomUUID() } };
      apply(state.data, change);
      // Sem folha, guarda só a versão final de cada linha, para enviar quando houver ligação.
      if (state.local) {
        state.pending = state.pending.filter((item) => item.tab !== tab || item.row.id !== change.row.id);
        change.row = { ...state.data[tab].find((item) => item.id === change.row.id), ...change.row };
      }
      state.pending.push(change);
      persist();
      notify();
      this.sync();
      return change.row.id;
    },

    async sync() {
      if (!state.url) return;
      if (running) return running;
      running = runSync();
      await running;
      running = null;
      notify();
      if (status === 'idle' && state.pending.length) await this.sync();
    },

    /** Só guarda a ligação se a folha a aceitar. Devolve '' ou o código do erro. */
    async connect(url, passphrase) {
      let reply;
      try {
        reply = await request(url, passphrase, []);
      } catch {
        return 'offline';
      }
      if (!reply.ok) return reply.error;
      // O que foi criado neste dispositivo, ou ficou por enviar para esta folha, segue para a folha.
      // Uma receita do livro que já esteja na folha não é enviada, para não desfazer o que lá foi editado.
      const pending = (state.local || url === state.url ? state.pending : [])
        .filter((change) => !change.imported || !reply.data[change.tab].some((item) => item.id === change.row.id));
      state = { ...empty(), local: false, url, passphrase, pending, data: reply.data, lastSync: Date.now() };
      pending.forEach((change) => apply(state.data, change));
      status = 'idle';
      persist();
      notify();
      if (pending.length) this.sync();
      return '';
    },

    /** Enche a versão local com exemplos, só na primeira abertura. */
    seed(data) {
      if (!state.local || state.seeded) return;
      state.seeded = true;
      Object.assign(state.data, data);
      persist();
    },

    /** Junta as receitas do livro à versão local, uma única vez, no lugar das de exemplo. */
    importRecipes(recipes) {
      if (!state.local || state.imported) return;
      state.imported = true;
      const examples = state.data.Receitas.filter((item) => /^r\d$/.test(item.id));
      state.data.Receitas = state.data.Receitas.filter((item) => !examples.includes(item));
      state.data.Refeicoes.forEach((meal) => {
        const name = examples.find((item) => item.id === meal.receita_id)?.nome;
        if (name) meal.receita_id = recipes.find((item) => item.nome === name)?.id || '';
      });
      for (const row of recipes) {
        const change = { op: crypto.randomUUID(), tab: 'Receitas', row, imported: true };
        apply(state.data, change);
        state.pending.push(change);
      }
      persist();
    },

    disconnect() {
      state = { ...empty(), seeded: true };
      status = 'idle';
      persist();
      notify();
    },
  };
})();
