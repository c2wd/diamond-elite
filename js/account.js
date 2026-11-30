/* Diamond Elite — parent accounts (FRONT-END DEMO)
   ---------------------------------------------------------------------------
   There is no backend yet, so accounts and players are saved in this browser's
   localStorage only. Nothing is sent anywhere. Passwords are never stored in
   plain text (salted PBKDF2 hash), but this is NOT real authentication: anyone
   with access to the browser's storage can read or change the data.

   Everything the pages need goes through the small `DE` object below
   (current / signup / login / logout / saveProfile / savePlayer / removePlayer /
   deleteAccount). To connect the real registration system, replace the body of
   those functions with calls to it and keep the page code as it is. */
(() => {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  const K_ACC = 'de.accounts.v1', K_SES = 'de.session.v1';
  const DIVS = { '6u': '6U', '8u': '8U', '10u': '10U', '12u': '12U', '14u': '14U', hs: 'HS Girls' };

  /* ------------------------------------------------------------ storage */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  const accounts = () => store.get(K_ACC, {});
  const norm = e => String(e || '').trim().toLowerCase();
  const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));

  /* ------------------------------------------------------------ password hashing */
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const canHash = () => !!(window.crypto && crypto.subtle);
  async function derive(password, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256));
  }
  const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

  /* ------------------------------------------------------------ the account "API" */
  const DE = {
    current() {
      const s = store.get(K_SES, null);
      return s && s.email ? (accounts()[s.email] || null) : null;
    },
    async signup({ first, last, email, password }) {
      email = norm(email);
      if (!canHash()) return { ok: false, error: "Your browser can't securely save accounts here. Open the site over https." };
      const all = accounts();
      if (all[email]) return { ok: false, error: 'An account with that email already exists. Try logging in.' };
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const user = { id: uid(), first: first.trim(), last: (last || '').trim(), email, salt: b64(salt), hash: await derive(password, salt), players: [], created: Date.now() };
      all[email] = user;
      if (!store.set(K_ACC, all)) return { ok: false, error: "Your browser is blocking local storage, so the account can't be saved." };
      store.set(K_SES, { email, at: Date.now() });
      return { ok: true, user };
    },
    async login(email, password) {
      email = norm(email);
      const user = accounts()[email];
      const bad = { ok: false, error: 'Incorrect email or password.' };
      if (!user || !canHash()) return bad;
      const h = await derive(password, unb64(user.salt));
      if (!same(h, user.hash)) return bad;
      store.set(K_SES, { email, at: Date.now() });
      return { ok: true, user };
    },
    logout() { store.del(K_SES); },
    save(user) { const all = accounts(); all[user.email] = user; return store.set(K_ACC, all); },
    saveProfile(first, last) { const u = DE.current(); u.first = first.trim(); u.last = (last || '').trim(); return DE.save(u); },
    savePlayer(player) {
      const u = DE.current();
      if (player.id) { const i = u.players.findIndex(p => p.id === player.id); if (i > -1) u.players[i] = player; else u.players.push(player); }
      else { player.id = uid(); u.players.push(player); }
      return DE.save(u) ? player : null;
    },
    removePlayer(id) { const u = DE.current(); u.players = u.players.filter(p => p.id !== id); return DE.save(u); },
    deleteAccount() { const u = DE.current(); if (!u) return; const all = accounts(); delete all[u.email]; store.set(K_ACC, all); store.del(K_SES); }
  };
  window.DE = DE;

  /* ------------------------------------------------------------ helpers */
  // build DOM with textContent only: names typed by users are never parsed as HTML
  const h = (tag, props = {}, ...kids) => {
    const el = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach(c => { if (c != null) el.append(c.nodeType ? c : document.createTextNode(c)); });
    return el;
  };
  const ageOf = dob => {
    const d = new Date(dob + 'T00:00:00'); if (isNaN(d)) return null;
    const n = new Date(); let a = n.getFullYear() - d.getFullYear();
    if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
    return a;
  };
  const suggest = a => a <= 6 ? '6u' : a <= 8 ? '8u' : a <= 10 ? '10u' : a <= 12 ? '12u' : a <= 14 ? '14u' : 'hs';
  const fmtDate = dob => new Date(dob + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  const busy = (btn, on, label) => { btn.disabled = on; if (on) { btn.dataset.html = btn.innerHTML; btn.textContent = label || 'One moment…'; } else if (btn.dataset.html) btn.innerHTML = btn.dataset.html; };
  const nextUrl = () => { const n = new URLSearchParams(location.search).get('next'); return n && /^[a-z-]+\.html(\?[\w=&%-]*)?$/i.test(n) ? n : null; };
  const fullName = p => [p.first, p.last].filter(Boolean).join(' ');

  /* ------------------------------------------------------------ login / sign up page */
  function initAuth() {
    const card = $('#authCard'); if (!card) return;
    if (DE.current()) { location.replace(nextUrl() || 'account.html'); return; }
    const tabs = { login: $('#tabLogin'), signup: $('#tabSignup') };
    const panels = { login: $('#panelLogin'), signup: $('#panelSignup') };
    const COPY = { login: ['Welcome back', 'Log in to manage your players.'], signup: ['Create an account', 'Create a parent/guardian account to register your players.'] };
    const show = (which, focus) => {
      $('#authTitle').textContent = COPY[which][0]; $('#authSub').textContent = COPY[which][1];
      Object.keys(tabs).forEach(k => {
        const on = k === which;
        tabs[k].setAttribute('aria-selected', on); tabs[k].tabIndex = on ? 0 : -1; panels[k].hidden = !on;
      });
      if (focus) tabs[which].focus();
    };
    // one path for mouse and keyboard so the URL always matches the visible tab
    const go = (k, focus) => { show(k, focus); history.replaceState(null, '', k === 'signup' ? '#signup' : location.pathname + location.search); };
    Object.keys(tabs).forEach(k => {
      tabs[k].addEventListener('click', () => go(k));
      tabs[k].addEventListener('keydown', e => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(k === 'login' ? 'signup' : 'login', true); }
      });
    });
    show(location.hash === '#signup' ? 'signup' : 'login');
    addEventListener('hashchange', () => show(location.hash === '#signup' ? 'signup' : 'login'));

    $('#lostPw').addEventListener('click', e => { e.preventDefault(); $('#lostMsg').hidden = false; });

    const flag = (inputs, bad) => inputs.forEach(i => i.setAttribute('aria-invalid', bad.includes(i)));
    $$('#authCard input').forEach(i => i.addEventListener('input', () => i.removeAttribute('aria-invalid')));

    $('#loginForm').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, err = $('#loginErr'), btn = $('button[type=submit]', f);
      const email = $('#lEmail').value, pw = $('#lPass').value;
      err.textContent = '';
      const bad = [$('#lEmail'), $('#lPass')].filter(i => !i.value.trim());
      flag([$('#lEmail'), $('#lPass')], bad);
      if (bad.length) { err.textContent = 'Enter your email and password.'; bad[0].focus(); return; }
      busy(btn, true, 'Logging in…');
      const r = await DE.login(email, pw);
      busy(btn, false);
      if (!r.ok) { err.textContent = r.error; $('#lPass').select(); return; }
      location.href = nextUrl() || 'account.html';
    });

    $('#signupForm').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, err = $('#signupErr'), btn = $('button[type=submit]', f);
      const first = $('#sFirst'), last = $('#sLast'), email = $('#sEmail'), pw = $('#sPass');
      err.textContent = '';
      const bad = [];
      if (!first.value.trim()) bad.push(first);
      if (!isEmail(email.value.trim())) bad.push(email);
      if (pw.value.length < 8) bad.push(pw);
      flag([first, email, pw], bad);
      if (bad.length) {
        err.textContent = bad[0] === first ? 'Please enter your first name.' : bad[0] === email ? 'Please enter a valid email address.' : 'Your password needs at least 8 characters.';
        bad[0].focus(); return;
      }
      busy(btn, true, 'Creating account…');
      const r = await DE.signup({ first: first.value, last: last.value, email: email.value, password: pw.value });
      busy(btn, false);
      if (!r.ok) { err.textContent = r.error; if (/already exists/.test(r.error)) email.setAttribute('aria-invalid', 'true'); return; }
      location.href = nextUrl() || 'account.html';
    });
  }

  /* ------------------------------------------------------------ account page */
  function initAccount() {
    const app = $('#accountApp'); if (!app) return;
    let user = DE.current();
    if (!user) { location.replace('login.html'); return; }
    app.hidden = false;

    const grid = $('#playerGrid'), empty = $('#emptyState'), dlg = $('#playerDialog'), form = $('#playerForm');
    const refreshUser = () => { user = DE.current(); };

    const renderProfile = () => {
      const name = fullName(user);
      $('#acctName').textContent = name;
      $('#acctEmail').textContent = user.email;
      $('#acctAvatar').textContent = ((user.first[0] || '') + (user.last[0] || '')).toUpperCase() || '?';
      $('#acctEmailHero').textContent = user.email;
      $('#prFirst').value = user.first; $('#prLast').value = user.last;
    };

    const renderPlayers = () => {
      grid.replaceChildren();
      const n = user.players.length;
      $('#playerCount').textContent = n ? `${n} saved` : '';
      empty.hidden = n > 0;
      user.players.forEach(p => {
        const age = ageOf(p.dob);
        const row = (k, v) => h('div', {}, h('dt', { text: k }), h('dd', { text: v || '—' }));
        grid.append(h('article', { class: 'pcard' },
          h('header', { class: 'pcard__top' }, h('span', { class: 'pcard__div', text: DIVS[p.division] || '—' }), h('span', { class: 'pcard__age', text: age == null ? '' : `Age ${age}` })),
          h('h3', { class: 'pcard__name', text: fullName(p) }),
          h('dl', { class: 'pcard__meta' }, row('Position', p.position), row('Jersey', p.size), row('Born', fmtDate(p.dob)), row('Notes', p.notes)),
          h('div', { class: 'pcard__actions' },
            h('a', { class: 'btn btn--lime btn--sm', href: 'registration.html?player=' + encodeURIComponent(p.id), text: 'Register' }),
            h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Edit', 'aria-label': 'Edit ' + fullName(p), onclick: () => openDialog(p) }),
            h('button', { type: 'button', class: 'pcard__remove', text: 'Remove', 'aria-label': 'Remove ' + fullName(p), onclick: () => { if (confirm(`Remove ${fullName(p)} from your account?`)) { DE.removePlayer(p.id); refreshUser(); renderPlayers(); } } })
          )));
      });
    };

    /* profile */
    $('#profileForm').addEventListener('submit', e => {
      e.preventDefault();
      const first = $('#prFirst'), err = $('#profileErr'), ok = $('#profileSaved');
      ok.textContent = ''; err.textContent = '';
      if (!first.value.trim()) { err.textContent = 'Please enter your first name.'; first.focus(); return; }
      if (!DE.saveProfile(first.value, $('#prLast').value)) { err.textContent = "Your browser is blocking local storage, so this can't be saved."; return; }
      refreshUser(); renderProfile(); ok.textContent = 'Saved';
      setTimeout(() => { ok.textContent = ''; }, 2500);
    });
    $('#logoutBtn').addEventListener('click', () => { DE.logout(); location.href = 'login.html'; });
    $('#deleteAccount').addEventListener('click', () => {
      if (confirm('Delete your account and all saved players? This cannot be undone.')) { DE.deleteAccount(); location.href = 'index.html'; }
    });

    /* add / edit player dialog */
    let editing = null, divTouched = false;
    const today = new Date(), iso = d => d.toISOString().slice(0, 10);
    $('#pfDob').max = iso(today);
    $('#pfDob').min = iso(new Date(today.getFullYear() - 19, today.getMonth(), today.getDate()));
    const openDialog = p => {
      editing = p || null; divTouched = !!p;
      $('#pdTitle').textContent = p ? 'Edit player' : 'Add player';
      form.reset();
      $('#pfErr').textContent = '';
      if (p) {
        $('#pfFirst').value = p.first; $('#pfLast').value = p.last; $('#pfDob').value = p.dob; $('#pfDiv').value = p.division;
        $('#pfPos').value = p.position || 'Not sure yet'; $('#pfSize').value = p.size || 'Youth S'; $('#pfNotes').value = p.notes || '';
      }
      dlg.showModal(); $('#pfFirst').focus();
    };
    $('#addPlayer').addEventListener('click', () => openDialog(null));
    $('#pfCancel').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    $('#pfDiv').addEventListener('change', () => { divTouched = true; });
    $('#pfDob').addEventListener('change', () => {
      const a = ageOf($('#pfDob').value);
      if (a != null && !divTouched) $('#pfDiv').value = suggest(a);
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const err = $('#pfErr'); err.textContent = '';
      const first = $('#pfFirst').value.trim(), last = $('#pfLast').value.trim(), dob = $('#pfDob').value, division = $('#pfDiv').value;
      const a = dob ? ageOf(dob) : null;
      if (!first || !last) { err.textContent = "Please enter the player's first and last name."; (first ? $('#pfLast') : $('#pfFirst')).focus(); return; }
      if (a == null || a < 4 || a > 19) { err.textContent = 'Please enter a valid date of birth (players are ages 4–19).'; $('#pfDob').focus(); return; }
      if (!division) { err.textContent = 'Please choose a division.'; $('#pfDiv').focus(); return; }
      const saved = DE.savePlayer({ id: editing ? editing.id : null, first, last, dob, division, position: $('#pfPos').value, size: $('#pfSize').value, notes: $('#pfNotes').value.trim() });
      if (!saved) { err.textContent = "Your browser is blocking local storage, so this can't be saved."; return; }
      refreshUser(); renderPlayers(); dlg.close();
    });

    renderProfile(); renderPlayers();
  }

  /* ------------------------------------------------------------ registration page: fill from a saved player */
  function initRegistrationFill() {
    const form = $('#regForm'); if (!form) return;
    const user = DE.current();
    const bar = h('div', { class: 'regfill' });
    form.prepend(bar);

    if (!user) {
      bar.append(h('p', {}, 'Have an account? ', h('a', { href: 'login.html?next=registration.html', text: 'Log in' }), " to fill in your player's details in a click."));
      return;
    }
    const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    const apply = p => {
      set($('#pName'), fullName(p));
      const age = ageOf(p.dob);
      if (age != null) { set($('#pAge'), Math.min(18, Math.max(4, age))); $('#pAge').dispatchEvent(new Event('change', { bubbles: true })); }
      if (p.position) $('#pPos').value = p.position;
      if (p.size) $('#pSize').value = p.size;
      set($('#gName'), fullName(user)); set($('#gEmail'), user.email);
      const radio = $(`input[name=division][value="${p.division}"]`, form);
      if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); }
      $$('.regfill button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === p.id));
    };
    if (user.players.length) {
      bar.append(h('p', { class: 'regfill__label', text: 'Fill in from a saved player:' }),
        h('div', { class: 'regfill__chips' }, user.players.map(p => h('button', { type: 'button', class: 'chip', 'data-id': p.id, 'aria-pressed': 'false', text: fullName(p), onclick: () => apply(p) }))),
        h('a', { class: 'regfill__manage', href: 'account.html', text: 'Manage players' }));
      const want = new URLSearchParams(location.search).get('player');
      const p = want && user.players.find(x => x.id === want);
      if (p) apply(p);
    } else {
      bar.append(h('p', {}, "Save your players to your account and they'll fill in here. ", h('a', { href: 'account.html', text: 'Add a player' })));
    }
  }

  initAuth(); initAccount(); initRegistrationFill();
})();
