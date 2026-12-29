'use strict';

// Harnais de test : exécute public/app.js dans un DOM minimal pour vérifier
// le rendu des deux onglets sans navigateur.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class ClassList {
  constructor(el) {
    this.el = el;
  }
  _set() {
    return new Set(this.el.className.split(/\s+/).filter(Boolean));
  }
  _apply(set) {
    this.el.className = [...set].join(' ');
  }
  add(...cls) {
    const s = this._set();
    cls.forEach((c) => s.add(c));
    this._apply(s);
  }
  toggle(cls, force) {
    const s = this._set();
    const has = s.has(cls);
    const want = force === undefined ? !has : force;
    if (want) s.add(cls);
    else s.delete(cls);
    this._apply(s);
  }
  contains(cls) {
    return this._set().has(cls);
  }
}

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.className = '';
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.listeners = {};
    this.textContent = '';
    this.hidden = false;
    this.classList = new ClassList(this);
  }
  appendChild(node) {
    if (node.isFragment) {
      node.children.forEach((c) => this.appendChild(c));
      node.children = [];
      return node;
    }
    node.parentNode = this;
    this.children.push(node);
    return node;
  }
  remove() {
    if (!this.parentNode) return;
    const i = this.parentNode.children.indexOf(this);
    if (i >= 0) this.parentNode.children.splice(i, 1);
    this.parentNode = null;
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
  }
  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }
  click() {
    (this.listeners.click || []).forEach((fn) => fn({ stopPropagation() {} }));
  }
  set innerHTML(value) {
    if (value === '') this.children = [];
    else throw new Error('innerHTML non supporté par le harnais: ' + value);
  }
  get innerHTML() {
    return serialize(this);
  }
  get text() {
    return this.textContent + this.children.map((c) => c.text).join('');
  }
}

class TextNode {
  constructor(text) {
    this.textContent = text;
    this.children = [];
  }
  get text() {
    return this.textContent;
  }
}

function serialize(node) {
  if (node instanceof TextNode) return node.textContent;
  const attrs = [];
  if (node.className) attrs.push(`class="${node.className}"`);
  for (const [k, v] of Object.entries(node.attributes)) attrs.push(`${k}="${v}"`);
  for (const k of ['href', 'src', 'type', 'title', 'alt', 'loading', 'target', 'rel', 'hidden', 'disabled']) {
    if (node[k] !== undefined && node[k] !== false && node[k] !== '') {
      attrs.push(`${k}="${node[k] === true ? '' : node[k]}"`);
    }
  }
  const open = `<${node.tagName.toLowerCase()}${attrs.length ? ' ' + attrs.join(' ') : ''}>`;
  return open + node.textContent + node.children.map(serialize).join('') + `</${node.tagName.toLowerCase()}>`;
}

function makeDocument() {
  const byId = {};
  const document = {
    getElementById(id) {
      if (!byId[id]) {
        const el = new El('div');
        el.id = id;
        byId[id] = el;
      }
      return byId[id];
    },
    createElement(tag) {
      return new El(tag);
    },
    createTextNode(text) {
      return new TextNode(text);
    },
    createDocumentFragment() {
      const f = new El('#fragment');
      f.isFragment = true;
      return f;
    },
    addEventListener() {},
    hidden: false,
  };
  document.body = new El('body');
  return { document, byId };
}

async function run() {
  const previewFile = process.argv[2];
  const fixtures = path.join(__dirname, '..', 'test', 'fixtures');
  const apiDay = JSON.parse(
    fs.readFileSync(path.join(fixtures, 'programme-semaine-courante.json'), 'utf8')
  );
  const apiWeek = JSON.parse(
    fs.readFileSync(path.join(fixtures, 'programme-semaine-suivante.json'), 'utf8')
  );

  const { document, byId } = makeDocument();

  // Date figée sur le jour de capture des fixtures pour un test reproductible.
  const FIXED_NOW = new Date('2026-12-29T13:00:00+01:00');
  class FakeDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [FIXED_NOW]));
    }
    static now() {
      return FIXED_NOW.getTime();
    }
  }

  const sandbox = {
    document,
    console,
    Intl,
    Date: FakeDate,
    Math,
    JSON,
    Number,
    String,
    Array,
    Object,
    Promise,
    Set,
    Map,
    encodeURIComponent,
    setInterval: () => 0,
  };
  if (!previewFile) {
    sandbox.fetch = async (url) => {
      const dateMatch = /date=(\d{4}-\d{2}-\d{2})/.exec(url);
      const requested = dateMatch ? dateMatch[1] : '2026-12-29';
      const inNextWeek = requested >= '2026-12-30' && requested <= '2027-01-05';
      const data = inNextWeek ? apiWeek : apiDay;
      return { ok: true, status: 200, json: async () => data };
    };
  }
  sandbox.window = sandbox;
  vm.createContext(sandbox);

  if (previewFile) {
    // Mode aperçu : exécute les scripts inline du fichier HTML généré.
    const html = fs.readFileSync(previewFile, 'utf8');
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    if (scripts.length === 0) throw new Error('aucun script inline trouvé dans ' + previewFile);
    for (const code of scripts) vm.runInContext(code, sandbox);
    console.log('mode aperçu :', path.basename(previewFile), '-', scripts.length, 'scripts inline');
  } else {
    const code = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
    vm.runInContext(code, sandbox);
  }

  await new Promise((resolve) => setTimeout(resolve, 50));

  const content = byId.content;
  const dayHtml = serialize(content);
  console.log('--- ONGLET JOUR ---');
  console.log('longueur HTML:', dayHtml.length);
  console.log('contient le badge aujourdhui:', dayHtml.includes("Aujourd'hui"));
  console.log('nb cartes films:', (dayHtml.match(/film-card/g) || []).length);
  console.log('nb puces seance:', (dayHtml.match(/chip-time/g) || []).length);
  console.log('extrait:', dayHtml.slice(0, 400));

  // Bascule sur l'onglet semaine
  byId['tab-week'].click();
  await new Promise((resolve) => setTimeout(resolve, 20));
  const weekHtml = serialize(byId.content);
  console.log('--- ONGLET SEMAINE ---');
  console.log('longueur HTML:', weekHtml.length);
  console.log('nb sections jours:', (weekHtml.match(/day-section/g) || []).length);
  console.log('nb lignes films:', (weekHtml.match(/week-film/g) || []).length);
  console.log('nb puces seance:', (weekHtml.match(/chip-time/g) || []).length);

  // Navigation semaine suivante
  byId['next-week'].click();
  await new Promise((resolve) => setTimeout(resolve, 50));
  const nextHtml = serialize(byId.content);
  console.log('--- SEMAINE SUIVANTE ---');
  console.log('label:', byId['week-label'].textContent);
  console.log('nb sections jours:', (nextHtml.match(/day-section/g) || []).length);
  console.log('nb puces seance:', (nextHtml.match(/chip-time/g) || []).length);

  // Vérifications
  const assert = require('node:assert/strict');
  assert.ok(dayHtml.includes('THE BALTIMORONS'), 'le film du jour est rendu');
  assert.ok(dayHtml.includes('18h00'), 'la séance de 18h00 est rendue');
  assert.ok(dayHtml.includes('cine.boutique'), 'le lien de réservation est rendu');
  assert.ok(dayHtml.includes('synopsis'), 'le synopsis est rendu');
  assert.ok(weekHtml.includes('day-section'), 'la vue semaine est rendue');
  assert.ok(nextHtml.includes('2026-12-30') || byId['week-label'].textContent.includes('30'), 'navigation semaine OK');
  console.log('\nTOUTES LES VERIFICATIONS SONT PASSEES');
}

run().catch((err) => {
  console.error('ECHEC:', err);
  process.exit(1);
});
