// Módulo Receitas: cálculo das quantidades, lista, página da receita e formulário.
const Recipes = (() => {
  // Singular e plural das unidades sugeridas no formulário. Também se podem escrever outras.
  const UNITS = [
    ['g', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['cl', 'cl'], ['dl', 'dl'], ['litro', 'litros'],
    ['colher de sopa', 'colheres de sopa'], ['colher de chá', 'colheres de chá'], ['chávena', 'chávenas'],
    ['dente', 'dentes'], ['fatia', 'fatias'], ['folha', 'folhas'], ['lata', 'latas'], ['pacote', 'pacotes'],
    ['pau', 'paus'], ['pitada', 'pitadas'], ['posta', 'postas'], ['ramo', 'ramos'],
  ];
  const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
  const MAX_SERVINGS = 50;

  // ---------- Quantidades ----------

  /** Lê "1,5", "1/2", "½" ou "1 ½". Devolve null se estiver vazio e NaN se não for uma quantidade. */
  function parseAmount(text) {
    const value = String(text ?? '').trim().replace(',', '.');
    if (!value) return null;
    const match = value.match(/^(\d+(?:\.\d+)?)?\s*(?:([½¼¾⅓⅔])|(?:(?<=\s|^)(\d+)\/([1-9]\d*)))?$/);
    if (!match) return NaN;
    const total = Number(match[1] || 0) + (FRACTIONS[match[2]] || 0) + (match[3] ? match[3] / match[4] : 0);
    return total > 0 ? total : NaN;
  }

  const decimal = (value, places) => String(Number(value.toFixed(places))).replace('.', ',');

  /** Mostra uma quantidade: 300 g, 1,2 litros, 1½ colheres. */
  function formatAmount(amount, unit, factor = 1) {
    const value = amount * factor;
    const one = singular(unit);
    if (factor === 1 && (one === 'g' || one === 'ml')) return decimal(value, 2);
    if (one === 'g' || one === 'ml') return decimal(value, value < 10 ? 1 : 0);
    if (['kg', 'cl', 'dl', 'litro'].includes(one)) return decimal(value, 2);
    if (factor === 1 && Math.abs(value * 4 - Math.round(value * 4)) > 0.001) return decimal(value, 2);
    // Ovos, dentes ou colheres: arredonda ao quarto mais próximo.
    const quarters = Math.max(1, Math.round(value * 4));
    const whole = Math.floor(quarters / 4);
    return `${whole || ''}${['', '¼', '½', '¾'][quarters % 4]}`;
  }

  function singular(unit) {
    return UNITS.find((pair) => pair.includes(unit))?.[0] ?? unit;
  }
  function unitFor(unit, value) {
    const pair = UNITS.find((item) => item.includes(unit));
    return pair ? pair[value > 1 ? 1 : 0] : unit;
  }

  /** Separa "2 colheres de sopa de azeite" em quantidade, unidade e nome. */
  function parseLine(line) {
    const text = line.trim().replace(/^[-–—•*]\s*/, '');
    const match = text.match(/^(\d+\s*[½¼¾⅓⅔]|\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔])\s*(.+)$/);
    if (!match) return { q: null, u: '', n: text };
    const q = parseAmount(match[1]);
    const names = UNITS.flat().concat('l').sort((a, b) => b.length - a.length);
    const unit = names.find((name) => match[2].toLowerCase().startsWith(`${name} `));
    if (!unit) return { q, u: '', n: match[2] };
    return { q, u: unit === 'l' ? 'litro' : singular(unit), n: match[2].slice(unit.length + 1).replace(/^(de|da|do)\s+/i, '') };
  }

  function list(text) {
    try {
      const value = JSON.parse(text || '[]');
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  // ---------- Importação de texto ----------

  /**
   * Lê uma receita no formato descrito em formato-receitas.txt.
   * Devolve { error } ou { recipe, ignored }, em que "ignored" são as linhas que não soube onde pôr.
   */
  function parseRecipe(text) {
    const recipe = { nome: '', categoria: '', porcoes: '2', tempo_min: '', notas: '', ingredientes: [], passos: [] };
    const fields = { categoria: 'categoria', pessoas: 'porcoes', porcoes: 'porcoes', minutos: 'tempo_min', tempo: 'tempo_min' };
    const sections = { ingredientes: 'ingredientes', preparacao: 'passos', passos: 'passos', notas: 'notas' };
    const ignored = [];
    const notes = [];
    let section = '';
    for (const raw of String(text).split(/\r?\n/)) {
      const line = raw.replace(/\*\*/g, '').trim();
      if (!line || /^(```.*|-{3,})$/.test(line)) {
        if (section === 'notas' && !line && notes.length) notes.push('');
        continue;
      }
      const heading = line.match(/^(#+)\s*(.+?):?$/);
      if (heading) {
        const known = sections[plain(heading[2])];
        if (known) section = known;
        else if (heading[1] === '#' && recipe.nome) return { error: 'O texto tem mais do que uma receita. Importa uma de cada vez.' };
        else if (heading[1] === '#') recipe.nome = heading[2];
        else { ignored.push(line); section = ''; }
        continue;
      }
      const pair = line.match(/^([^:]+):\s*(.*)$/);
      const field = !section && pair && fields[plain(pair[1]).trim()];
      if (field === 'categoria') recipe.categoria = pair[2];
      else if (field) {
        const number = pair[2].match(/^(\d+)(\s*(pessoas?|minutos?|min))?\.?$/i);
        if (number) recipe[field] = number[1];
        else if (pair[2]) ignored.push(line);
      } else if (section === 'ingredientes') recipe.ingredientes.push(parseLine(line));
      else if (section === 'passos') recipe.passos.push(line.replace(/^(\d+[.)]|[-–—•*])\s*/, ''));
      else if (section === 'notas') notes.push(line);
      else ignored.push(line);
    }
    recipe.notas = notes.join('\n').trim();
    if (!recipe.nome) return { error: 'Não encontrei o nome. A primeira linha deve ser "# Nome da receita".' };
    if (!recipe.ingredientes.length && !recipe.passos.length) {
      return { error: 'Não encontrei ingredientes nem passos. O texto precisa de "## Ingredientes" e "## Preparação".' };
    }
    return { recipe, ignored };
  }

  const plain = (text) => String(text || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const baseServings = (recipe) => Number(recipe.porcoes) || 2;
  const people = (count) => `${count} ${count === 1 ? 'pessoa' : 'pessoas'}`;
  const link = (id, rest = '') => `#/casa/receitas/${encodeURIComponent(id)}${rest}`;

  function matches(recipe, query) {
    const words = plain(query).split(/\s+/).filter(Boolean);
    const text = plain([recipe.nome, recipe.categoria, ...list(recipe.ingredientes).map((item) => item.n)].join(' '));
    return words.every((word) => text.includes(word));
  }

  // ---------- Categorias ----------

  const categoryNames = () => [...new Set(Store.rows('Receitas').map((item) => item.categoria).filter(Boolean))];

  /** Cada categoria tem o seu tom, pela ordem em que foi criada. */
  function tone(name) {
    const index = categoryNames().indexOf(name);
    return index === -1 ? 'tone' : `tone tone-${index % 6}`;
  }
  /** "sopas" e "Sopas" são a mesma categoria: fica a forma que já existe. */
  const sameCategory = (name) => categoryNames().find((item) => plain(item) === plain(name)) || name;

  // ---------- Lista ----------

  let query = '';
  let category = '';

  function listView() {
    const recipes = Store.rows('Receitas').slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
    const categories = categoryNames().sort((a, b) => a.localeCompare(b, 'pt'));
    if (!categories.includes(category)) category = '';
    const results = el('div', { class: 'recipes' });
    const filters = el('div', { class: 'filters', role: 'group', 'aria-label': 'Categorias' });

    function update() {
      const found = recipes.filter((item) => (!category || item.categoria === category) && matches(item, query));
      results.replaceChildren(...found.map((item) => el('a', { class: `tile recipe ${tone(item.categoria)}`, href: link(item.id) },
        el('strong', {}, item.nome), el('span', {}, item.categoria || 'Sem categoria'))));
      if (!found.length) {
        results.append(el('p', { class: 'note' }, recipes.length ? 'Nenhuma receita corresponde à pesquisa.' : 'Ainda não há receitas.'));
      }
      for (const button of filters.children) button.setAttribute('aria-pressed', button.value === category);
    }

    filters.append(...['', ...categories].map((name) => el('button', {
      type: 'button', class: tone(name), value: name, onclick: () => { category = name; update(); },
    }, name || 'Todas')));
    const search = el('input', {
      type: 'search', placeholder: 'Nome ou ingrediente', 'aria-label': 'Procurar receitas', value: query, 'data-focus': 'search',
      oninput: (event) => { query = event.target.value; update(); },
    });
    update();
    return [
      header('Receitas'),
      el('div', { class: 'tools' }, search, el('a', { class: 'action', href: '#/casa/receitas/nova' }, 'Nova receita')),
      ...(categories.length > 1 ? [filters] : []),
      results,
    ];
  }

  // ---------- Página da receita ----------

  const chosen = new Map(); // número de pessoas escolhido, até fechar a aplicação

  function detailView(recipe) {
    const base = baseServings(recipe);
    const ingredients = list(recipe.ingredientes);
    const steps = list(recipe.passos);
    const count = el('output', {});
    const table = el('ul', { class: 'ingredients' });
    const less = el('button', { type: 'button', 'aria-label': 'Menos uma pessoa', 'data-focus': 'less', onclick: () => change(-1) }, '−');
    const more = el('button', { type: 'button', 'aria-label': 'Mais uma pessoa', 'data-focus': 'more', onclick: () => change(1) }, '+');

    function change(step) {
      const now = Math.min(MAX_SERVINGS, Math.max(1, (chosen.get(recipe.id) || base) + step));
      if (now === base) chosen.delete(recipe.id);
      else chosen.set(recipe.id, now);
      count.textContent = people(now);
      less.disabled = now === 1;
      more.disabled = now === MAX_SERVINGS;
      table.replaceChildren(...ingredients.map((item) => {
        if (!item.q) return el('li', {}, el('span', {}), el('span', {}, item.n));
        const unit = unitFor(item.u, item.q * (now / base));
        return el('li', {}, el('strong', {}, `${formatAmount(item.q, item.u, now / base)}${unit ? ` ${unit}` : ''}`), el('span', {}, item.n));
      }));
    }
    change(0);

    const facts = [recipe.categoria, recipe.tempo_min && `${recipe.tempo_min} minutos`].filter(Boolean).join(', ');
    return [
      header(recipe.nome, '#/casa/receitas', el('a', { class: 'action quiet', href: link(recipe.id, '/editar') }, 'Editar')),
      ...(facts ? [el('p', { class: 'facts' }, facts)] : []),
      el('div', { class: 'detail' },
        el('section', { class: `tile ${tone(recipe.categoria)}` },
          el('h2', {}, 'Ingredientes'),
          el('div', { class: 'servings' }, less, count, more),
          ...(ingredients.length
            ? [table, el('a', { class: 'action quiet', href: link(recipe.id, '/compras') }, 'Juntar às compras')]
            : [el('p', { class: 'note' }, 'Sem ingredientes.')])),
        el('section', { class: 'method' },
          el('h2', {}, 'Preparação'),
          steps.length ? el('ol', {}, ...steps.map((step) => el('li', {}, step))) : el('p', { class: 'note' }, 'Sem passos.'),
          ...(recipe.notas ? [el('h2', {}, 'Notas'), el('p', { class: 'notes' }, recipe.notas)] : []))),
    ];
  }

  // ---------- Formulário ----------

  const drafts = new Map(); // o que ficou por guardar, se alguém sair do formulário a meio

  /** Lista de linhas que se podem acrescentar, retirar e mudar de lugar. */
  function rowEditor(className, label, items, build, changed) {
    const rows = el('div', { class: `rows ${className}` });
    const button = (text, name, onclick) => el('button', { type: 'button', class: 'small', 'aria-label': name, title: name, onclick }, text);

    function add(item, before = null) {
      const row = el('div', { class: 'line' });
      const move = (target) => {
        if (!target) return;
        if (target === row.nextElementSibling) target.after(row);
        else target.before(row);
        changed();
      };
      row.append(...build(item, row), el('div', { class: 'controls' },
        button('↑', 'Subir', (event) => { move(row.previousElementSibling); event.target.focus(); }),
        button('↓', 'Descer', (event) => { move(row.nextElementSibling); event.target.focus(); }),
        button('×', 'Retirar', () => { row.remove(); changed(); })));
      rows.insertBefore(row, before);
      return row;
    }
    items.forEach((item) => add(item));
    const more = el('button', { type: 'button', onclick: () => add(null).querySelector('input, textarea').focus() }, label);
    return { rows, more, add };
  }

  /** Bloco no topo de "Nova receita": lê um ficheiro ou texto colado e preenche o formulário. */
  function importBox(current) {
    const message = el('p', { class: 'error', role: 'alert' });
    const text = el('textarea', { rows: '8', 'aria-label': 'Texto da receita', placeholder: '# Caldo Verde\nCategoria: Sopas\nPessoas: 2\n\n## Ingredientes\n- 500 g de batatas\n\n## Preparação\n1. Descasca as batatas.' });
    const paste = el('div', { class: 'paste', hidden: '' }, text,
      el('button', { type: 'button', class: 'primary', onclick: () => fill(text.value) }, 'Preencher receita'));
    const file = el('input', { type: 'file', accept: '.md,.txt,text/plain,text/markdown', hidden: '', onchange: async () => {
      if (file.files[0]) fill(await file.files[0].text());
      file.value = '';
    } });

    function fill(content) {
      const result = parseRecipe(content);
      if (result.error) {
        message.textContent = result.error;
        return;
      }
      const { recipe, ignored } = result;
      const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;
      const previous = current();
      drafts.set('nova', {
        ...recipe,
        ignored,
        notice: `Li ${count(recipe.ingredientes.length, 'ingrediente', 'ingredientes')} e ${count(recipe.passos.length, 'passo', 'passos')}. Confirma e guarda.`,
        undo: () => { drafts.set('nova', previous); render(); },
      });
      render();
      window.scrollTo(0, 0);
    }

    return el('section', { class: 'tile import' },
      el('h2', {}, 'Importar receita'),
      el('p', {}, 'Preenche o formulário a partir de um texto.'),
      el('div', { class: 'actions' }, file,
        el('button', { type: 'button', onclick: () => file.click() }, 'Escolher ficheiro'),
        el('button', { type: 'button', onclick: () => { paste.hidden = false; text.focus(); } }, 'Colar texto')),
      el('a', { class: 'guide', href: 'formato-receitas.txt', download: 'formato-receitas.txt' }, 'Descarregar o guia do formato'),
      paste, message);
  }

  /** Lista das categorias existentes; "Nova categoria…" abre um campo para escrever outra. */
  function categoryField(current) {
    const NEW = '+';
    const names = categoryNames().sort((a, b) => a.localeCompare(b, 'pt'));
    const value = sameCategory(current || '');
    const known = !value || names.includes(value);
    // O campo de texto guarda sempre o valor; a lista só o preenche.
    const text = el('input', { id: 'f-categoria', name: 'categoria', autocomplete: 'off', placeholder: 'Nome da nova categoria', 'aria-label': 'Nome da nova categoria' });
    text.value = value;
    text.hidden = known;
    const select = el('select', { id: 's-categoria', oninput: () => {
      const isNew = select.value === NEW;
      text.value = isNew ? '' : select.value;
      text.hidden = !isNew;
      if (isNew) text.focus();
    } }, ...[['', 'Sem categoria'], ...names.map((name) => [name, name]), [NEW, 'Nova categoria…']]
      .map(([option, label]) => el('option', { value: option }, label)));
    select.value = known ? value : NEW;
    return el('div', { class: 'field categoria' }, el('label', { for: 's-categoria' }, 'Categoria'), select, text);
  }

  function formView(recipe) {
    const key = recipe ? recipe.id : 'nova';
    const saved = recipe
      ? { ...recipe, ingredientes: list(recipe.ingredientes), passos: list(recipe.passos) }
      : { nome: '', categoria: '', porcoes: '2', tempo_min: '', notas: '', ingredientes: [null], passos: [''] };
    const draft = drafts.get(key);
    const start = draft || saved;
    const back = recipe ? link(recipe.id) : '#/casa/receitas';

    const field = (name, label, props = {}) => {
      const tag = name === 'notas' ? 'textarea' : 'input';
      const input = el(tag, { id: `f-${name}`, name, autocomplete: 'off', ...props });
      input.value = start[name] || '';
      return el('div', { class: `field ${name}` }, el('label', { for: `f-${name}` }, label), input);
    };
    const options = (id, values) => el('datalist', { id }, ...values.map((value) => el('option', { value })));

    const ingredients = rowEditor('ingredient-rows', 'Acrescentar ingrediente', start.ingredientes, (item, row) => {
      const amount = el('input', { class: 'q', inputmode: 'decimal', placeholder: 'Qtd.', 'aria-label': 'Quantidade', autocomplete: 'off' });
      const unit = el('input', { class: 'u', list: 'units', placeholder: 'Unidade', 'aria-label': 'Unidade', autocomplete: 'off' });
      const name = el('input', { class: 'n', placeholder: 'Ingrediente', 'aria-label': 'Ingrediente', autocomplete: 'off' });
      const fill = (value) => {
        amount.value = value.raw ?? (value.q ? decimal(value.q, 3) : '');
        unit.value = value.u || '';
        name.value = value.n || '';
      };
      if (item) fill(item);
      // Colar uma lista com várias linhas cria uma linha por ingrediente.
      name.addEventListener('paste', (event) => {
        const lines = event.clipboardData.getData('text').split(/\r?\n/).filter((line) => line.trim());
        if (lines.length < 2) return;
        event.preventDefault();
        const [first, ...rest] = lines.map(parseLine);
        const next = row.nextElementSibling;
        if (amount.value || unit.value || name.value) ingredients.add(first, next);
        else fill(first);
        rest.forEach((value) => ingredients.add(value, next));
        remember();
      });
      return [amount, unit, name];
    }, () => remember());

    const steps = rowEditor('step-rows', 'Acrescentar passo', start.passos, (item) => {
      const text = el('textarea', { rows: '2', placeholder: 'O que fazer neste passo', 'aria-label': 'Passo' });
      text.value = item || '';
      return [text];
    }, () => remember());

    /** Lê o que está no ecrã, tal como foi escrito. */
    function read() {
      const values = Object.fromEntries(['nome', 'categoria', 'porcoes', 'tempo_min', 'notas'].map((name) => [name, form.elements[name].value.trim()]));
      values.ingredientes = [...ingredients.rows.children].map((row) => {
        const [raw, u, n] = ['.q', '.u', '.n'].map((part) => row.querySelector(part).value.trim());
        return { raw, u, n };
      });
      values.passos = [...steps.rows.children].map((row) => row.querySelector('textarea').value.trim());
      return values;
    }
    function remember() { drafts.set(key, read()); }

    const message = el('p', { class: 'error', role: 'alert' });
    function fail(text, input) {
      message.textContent = text;
      input.focus();
    }

    function onsubmit(event) {
      event.preventDefault();
      const values = read();
      const rows = [...ingredients.rows.children];
      if (!values.nome) return fail('Falta o nome da receita.', form.elements.nome);
      const whole = (text, max) => /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= max;
      if (!whole(values.porcoes, MAX_SERVINGS)) return fail(`O número de pessoas deve estar entre 1 e ${MAX_SERVINGS}.`, form.elements.porcoes);
      if ((values.tempo_min || form.elements.tempo_min.validity.badInput) && !whole(values.tempo_min, 9999)) return fail('O tempo deve ser um número inteiro de minutos.', form.elements.tempo_min);
      const result = [];
      for (const [index, item] of values.ingredientes.entries()) {
        if (!item.raw && !item.u && !item.n) continue;
        if (!item.n) return fail('Há um ingrediente sem nome.', rows[index].querySelector('.n'));
        const q = parseAmount(item.raw);
        if (Number.isNaN(q)) return fail(`"${item.raw}" não é uma quantidade. Usa um número, como 1,5 ou 1/2.`, rows[index].querySelector('.q'));
        if (item.u && q === null) return fail(`Falta a quantidade de ${item.n}.`, rows[index].querySelector('.q'));
        result.push({ q, u: singular(item.u), n: item.n });
      }
      const id = Store.save('Receitas', {
        ...(recipe ? { id: recipe.id } : {}), ...values, categoria: sameCategory(values.categoria),
        ingredientes: JSON.stringify(result), passos: JSON.stringify(values.passos.filter(Boolean)),
      });
      drafts.delete(key);
      chosen.delete(id);
      location.replace(link(id));
    }

    const confirmBox = el('div', { class: 'confirm', hidden: '' },
      el('p', {}, 'A receita desaparece da lista. As refeições planeadas com ela ficam sem receita.'),
      el('button', { type: 'button', class: 'danger', onclick: () => {
        Store.save('Receitas', { id: recipe.id, apagado: '1' });
        drafts.delete(key);
        location.replace('#/casa/receitas');
      } }, 'Apagar definitivamente'));

    const form = el('form', { class: 'page wide', novalidate: '', onsubmit, oninput: (event) => { if (!event.target.closest('.import')) remember(); } },
      ...(recipe ? [] : [importBox(read)]),
      ...(draft ? [el('div', { class: 'restored', role: 'status' },
        el('p', {}, draft.notice || 'Recuperei as alterações que tinhas deixado por guardar.'),
        ...(draft.ignored?.length ? [el('p', {}, 'Não soube onde pôr estas linhas:'), el('ul', {}, ...draft.ignored.map((line) => el('li', {}, line)))] : []),
        ...(draft.undo ? [el('button', { type: 'button', onclick: draft.undo }, 'Anular importação')] : []))] : []),
      el('div', { class: 'fields' },
        field('nome', 'Nome'),
        categoryField(start.categoria),
        field('porcoes', 'Pessoas', { type: 'number', min: '1', max: String(MAX_SERVINGS), inputmode: 'numeric' }),
        field('tempo_min', 'Minutos (opcional)', { type: 'number', min: '1', inputmode: 'numeric' })),
      options('units', UNITS.map((pair) => pair[0])),
      el('h2', {}, 'Ingredientes'),
      el('p', {}, 'Para "sal a gosto", deixa a quantidade vazia. Podes colar uma lista inteira no nome do ingrediente.'),
      ingredients.rows, ingredients.more,
      el('h2', {}, 'Preparação'), steps.rows, steps.more,
      field('notas', 'Notas (opcional)', { rows: '3' }),
      message,
      el('div', { class: 'actions' },
        el('button', { class: 'primary', type: 'submit' }, 'Guardar'),
        el('button', { type: 'button', onclick: () => { drafts.delete(key); location.replace(back); } }, 'Cancelar')),
      ...(recipe ? [el('button', { type: 'button', class: 'plain', onclick: () => { confirmBox.hidden = false; } }, 'Apagar receita'), confirmBox] : []));
    return [header(recipe ? 'Editar receita' : 'Nova receita', back), form];
  }

  // ---------- Navegação do módulo ----------

  function route(id, action) {
    if (!id) return listView();
    if (id === 'nova') return formView(null);
    const recipe = Store.rows('Receitas').find((item) => item.id === decodeURIComponent(id));
    if (!recipe) return [header('Receitas', '#/casa/receitas'), el('p', { class: 'note' }, 'Esta receita já não existe.')];
    if (action === 'compras') {
      const now = chosen.get(recipe.id) || baseServings(recipe);
      return Lists.ingredientsView(recipe, list(recipe.ingredientes), now / baseServings(recipe), people(now));
    }
    return action === 'editar' ? formView(recipe) : detailView(recipe);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', (event) => { if (drafts.size) event.preventDefault(); });
  }
  return { route, matches, tone, parseAmount, formatAmount, unitFor, parseLine, parseRecipe };
})();
if (typeof module !== 'undefined') module.exports = Recipes;
