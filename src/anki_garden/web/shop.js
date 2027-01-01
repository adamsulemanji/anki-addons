/* Anki Flower Garden — the flower shop, the second page of the settings: your glasshouse in full bloom, and what can grow in it.
 *
 * Load after gh-plants.js. window.SHOP = { spots, pots, decor, paint, garland, hour, season, saved, playing }, as GH.choose takes them.
 * saved: gardens to come back to. playing: the random garden of this study session, or null. Choose a plant and click the
 * places for it, or click a place and choose its plant. Everything is free: what is chosen here is what will grow, and studying
 * still earns it. Python hears of each change, garden:flowers:{spots, pots, decor}, and saves it when OK is pressed.
 * The saved gardens are sent as garden:saved:{gardens: [...]}. A locked place is left alone by "Surprise me".
 * The picture stands still, so that a change is easy to see. A button lies over every place, for the keyboard as well.
 */
(function () {
  'use strict';
  const GH = window.GH,
    PX = window.PX,
    D = document,
    C = GH.C,
    NONE = GH.NONE,
    start = window.SHOP || {};
  const THINGS = GH.PLANTS.concat(
      GH.ITEMS.filter(function (i) {
        return i.kind !== 'pot';
      }),
    ),
    PLACES = GH.PLACES.concat(GH.YARD),
    HOUSE = GH.PLACES.length;
  /* One of these is open at a time. Each has shelves, by the kind of place that they are for. */
  const TABS = [
    [
      'Plants',
      [
        ['pot', 'Flowers'], ['succulent', 'Cacti and succulents', 'pot'], ['leafy', 'Leafy plants', 'pot'],
        ['hang', 'For the porch'], ['climb', 'For the corner'], ['box', 'For the window box'],
      ],
    ],
    ['Trees', [['tree']]],
    ['Decorations', [['yard', 'Around the glasshouse']]],
    ['Pots', []],
    ['House', []],
  ];
  const plant = function (id) {
    return THINGS.find(function (p) {
      return p.id === id;
    });
  };
  const neat = function (s) {
    return GH.tidy(s.spots, s.pots, s.decor, s.paint, s.garland);
  };
  let t = neat(start),
    past = [];
  const MOST = 8,
    locked = new Set();
  let saved = (start.saved || []).map(neat);
  let tool = null; // { plant: id or 'none' }, { pot: glaze } or { lock: true }: what a click on a place does
  let open = 'Plants',
    place = -1; // a place that was clicked while there was no tool: the next plant goes there

  const el = function (tag, cls, text) {
    const e = D.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const button = function (cls, text, act) {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', act);
    return b;
  };
  function canvas(w, h, scale, draw) {
    const c = el('canvas'),
      g = new PX.Surface(w, h);
    c.width = w;
    c.height = h;
    c.style.width = w * scale + 'px';
    c.style.height = h * scale + 'px';
    c.setAttribute('aria-hidden', 'true');
    draw(g);
    c.getContext('2d').putImageData(g.img, 0, 0);
    return c;
  }
  function portrait(p) {
    if (p.kind === 'tree')
      return canvas(68, 88, 1, function (g) {
        GH.itemArt(p.id, 16, start.season).forEach(function (q) {
          g.spr(q[0], 34, 82, { anchor: 'bc' });
        });
      });
    if (p.kind === 'yard')
      return canvas(34, 44, 2, function (g) {
        GH.itemArt(p.id, 16, start.season).forEach(function (q) {
          g.spr(q[0], 17 + q[1], 38 + q[2], { anchor: 'bc' });
        });
      });
    if (p.kind === 'pot')
      return canvas(34, 44, 2, function (g) {
        GH.potted(g, 17, 42, GH.SET[GH.setName(p, 'small')][4], 'rest', { small: 1, noShadow: 1 });
      });
    if (p.id === 'empty-basket')
      return canvas(34, 44, 2, function (g) {
        GH.hung(g, 17, 18, 'wicker', null, 'rest', [0, 0, 0], { top: 2, soil: 'moist' });
      });
    if (p.kind === 'hang' && !GH.MINI[p.big])
      return canvas(34, 44, 2, function (g) {
        GH.hung(g, 17, 13, 'wicker', GH.SET[p.big][4], 'rest', [0, 0, 0], { top: 1, soil: 'moist', seat: GH.seatOf(p.big) });
      });
    if (p.kind === 'hang')
      return canvas(34, 44, 2, function (g) {
        // the basket is in the picture, so it is hung by two cords
        const mini = GH.MINI[p.big],
          sp = p.dye ? GH.dye(mini, p.dye) : mini;
        g.line(17, 1, 8, 15, C.wood2);
        g.line(17, 1, 26, 15, C.wood3);
        g.spr(sp, 17 - (sp.w >> 1), 11);
      });
    const tall = p.kind !== 'box',
      set = GH.SET[GH.setName(p, 'big')][4];
    return canvas(68, tall ? 88 : 44, 1, function (g) {
      GH.potted(g, 34, g.h - 3, set, 'rest', { pot: { climb: 'clay', box: 'zinc' }[p.kind], noShadow: 1 });
    });
  }

  /* ================= what is where ================= */
  const all = function () {
    return GH.growsIn(t.spots).concat(
      GH.YARD.map(function (q, n) {
        return t.decor[n] || NONE;
      }),
    );
  };
  const fits = function (id, n) {
    return n < HOUSE ? GH.fits(id, n) : GH.stands(id, n - HOUSE);
  };
  const suits = function (kind, n) {
    return THINGS.some(function (p) {
      return p.kind === kind && fits(p.id, n);
    });
  };
  const put = function (c, n, id) {
    if (n < HOUSE) c.spots[n] = id;
    else if (id === NONE) delete c.decor[n - HOUSE];
    else c.decor[n - HOUSE] = id;
  };
  const hasPot = function (n) {
    const id = all()[n];
    return n < HOUSE ? !!PLACES[n].pot && id !== NONE : GH.inPot(id, n - HOUSE);
  };
  const potIn = function (n) {
    return t.pots[n] || PLACES[n].pot || (hasPot(n) ? 'clay' : null);
  };
  const nameIn = function (n) {
    const id = all()[n];
    return id === NONE ? 'empty' : plant(id).name;
  };
  const takes = function (n) {
    // does the tool do anything here?
    if (!tool) return true;
    if (tool.lock) return true;
    if (tool.pot) return hasPot(n);
    return tool.plant === NONE ? all()[n] !== NONE : fits(tool.plant, n);
  };
  const copy = function () {
    return JSON.parse(JSON.stringify(t));
  };
  /** Every change goes through here. */
  function change(next, words) {
    const a = JSON.stringify(t),
      b = neat(next);
    said.textContent = words;
    if (JSON.stringify(b) !== a) {
      past.push(JSON.parse(a));
      if (past.length > 100) past.shift();
      t = b;
      tell();
    }
    show();
  }
  function tell() {
    if (typeof window.pycmd === 'function') window.pycmd('garden:flowers:' + JSON.stringify(t));
  }

  function use(n) {
    // a place was clicked
    const where = PLACES[n].where,
      next = copy();
    if (!tool) {
      place = place === n ? -1 : n;
      if (place >= 0) open = PLACES[n].kind === 'tree' ? 'Trees' : PLACES[n].kind === 'yard' ? 'Decorations' : 'Plants';
      said.textContent =
        place < 0
          ? ''
          : nameIn(n) === 'empty'
            ? 'This place is empty (' + where + '). Choose something for it.'
            : nameIn(n) + ', ' + where + '. Choose another for it, or take it out.';
      show();
      return;
    }
    if (!takes(n)) return;
    if (tool.lock) {
      const off = locked.delete(n);
      if (!off) locked.add(n);
      said.textContent = nameIn(n) + ', ' + where + (off ? ': not locked any more.' : ': locked. "Surprise me" leaves it alone.');
      show();
      return;
    }
    if (tool.pot) {
      next.pots[n] = tool.pot;
      change(next, 'A ' + tool.pot + ' pot.');
      return;
    }
    const gone = tool.plant === NONE || all()[n] === tool.plant,
      was = nameIn(n); // a second click takes it out again
    put(next, n, gone ? NONE : tool.plant);
    change(
      next,
      gone
        ? was + ' taken out.'
        : plant(tool.plant).name + (n < HOUSE || PLACES[n].kind === 'tree' ? ' planted, ' : ' placed, ') + where + '.',
    );
  }
  function take(next) {
    // a tool was clicked
    if (place >= 0 && !next.lock) {
      // a place is waiting
      const n = place;
      place = -1;
      if (next.plant === NONE || (next.plant && fits(next.plant, n)) || (next.pot && hasPot(n))) {
        const c = copy();
        if (next.pot) c.pots[n] = next.pot;
        else put(c, n, next.plant);
        change(
          c,
          next.pot
            ? 'A ' + next.pot + ' pot.'
            : next.plant === NONE
              ? nameIn(n) + ' taken out.'
              : plant(next.plant).name + ' planted. Click more places for more of it.',
        );
        tool = next.plant === NONE ? null : next;
        show();
        return;
      }
    }
    tool = tool && tool.plant === next.plant && tool.pot === next.pot && tool.lock === next.lock ? null : next;
    place = -1;
    said.textContent = !tool
      ? ''
      : tool.lock
        ? 'Click what "Surprise me" should leave alone.'
        : tool.pot
          ? 'Click the pots that should be ' + tool.pot + '.'
          : tool.plant === NONE
            ? 'Click what should go.'
            : 'Click the places for ' + plant(tool.plant).name + '. A second click takes it out.';
    show();
  }
  const shuffled = function (list) {
    const a = list.slice();
    for (let k = a.length - 1; k > 0; k--) {
      const r = Math.floor(Math.random() * (k + 1)),
        v = a[k];
      a[k] = a[r];
      a[r] = v;
    }
    return a;
  };
  const any = function (list) {
    return list[Math.floor(Math.random() * list.length)];
  };

  /* ================= the page ================= */
  const root = D.getElementById('shop'),
    side = el('section', 'side'),
    stall = el('section', 'stall'),
    frame = el('div', 'frame'),
    said = el('p', 'said');
  said.setAttribute('role', 'status');
  const sheet = function (art, scale) {
    const c = el('canvas', 'view');
    c.width = art.w;
    c.height = art.h;
    c.style.width = art.w * scale + 'px';
    c.setAttribute('aria-hidden', 'true');
    return { art: art, canvas: c, g: new PX.Surface(art.w, art.h) };
  };
  const house = sheet(GH.strip, 2);
  frame.appendChild(house.canvas);
  const SIZE = { hang: [13, -8, 16], box: [22, -12, 2], climb: [7, -50, -22], yard: [13, -20, 2], tree: [22, -45, -17] },
    W = GH.strip.w,
    H = GH.strip.h;
  const spots = PLACES.map(function (q, n) {
    // as high as the plant, so that a click on the flower is as good
    const z = q.roof
        ? [6, -20, 2]
        : n >= HOUSE + 5 && q.kind === 'yard'
          ? [13, -9, 2]
          : SIZE[q.kind] || (q.small ? [7, -28, 2] : [14, -44, 2]),
      b = button('spot', '', function () {
        use(n);
      }),
      s = b.style,
      top = Math.max(0, q.base + z[1]);
    s.left = ((q.x + W / 2 - z[0]) / W) * 100 + '%';
    s.top = (top / H) * 100 + '%';
    s.width = ((2 * z[0]) / W) * 100 + '%';
    s.height = ((Math.min(H, q.base + z[2]) - top) / H) * 100 + '%';
    s.zIndex = q.kind === 'tree' ? 1 : Math.round(q.base);
    frame.appendChild(b);
    return b;
  });

  const acts = el('div', 'tools'),
    rest = el('div', 'tools rest'),
    out = button('tool', 'Take out', function () {
      take({ plant: NONE });
    });
  const card = function (cls, id, name, art, act) {
    const b = button('tile ' + cls, '', act);
    b.title = id;
    b.appendChild(art);
    b.appendChild(el('b', '', name));
    return b;
  };
  const glazes = GH.GLAZES.map(function (pot) {
    const item = GH.ITEMS.find(function (i) {
      return i.id === pot;
    });
    return card(
      'glaze',
      pot,
      item ? item.name : pot[0].toUpperCase() + pot.slice(1),
      canvas(34, 24, 2, function (g) {
        GH.potted(g, 17, 21, null, 'rest', { pot: pot, noShadow: 1 });
      }),
      function () {
        take({ pot: pot });
      },
    );
  });
  const paints = Object.keys(GH.PAINTS).map(function (name) {
    return card(
      'house',
      name,
      name[0].toUpperCase() + name.slice(1),
      canvas(34, 24, 2, function (g) {
        const p = GH.PAINTS[name];
        for (let y = 0; y < 18; y++) {
          const w = Math.round(14 * Math.sqrt(1 - Math.pow((17 - y) / 18, 2)));
          for (let x = -w; x < w; x++)
            g.px(
              17 + x,
              y + 3,
              y === 0 || x < 2 - w ? p[0] : x > w - 3 || y > 15 ? p[1] : x === 0 || y === 8 ? C.paper : C.glass4,
            );
        }
      }),
      function () {
        const c = copy();
        c.paint = name;
        change(c, 'The glasshouse is ' + name + '.');
      },
    );
  });
  const garland = card(
      'garland',
      'Changes with the season',
      'Garland',
      canvas(68, 24, 1, function (g) {
        GH.moments.swag(g, [3, 5, 65, 5, 9], 0, 0, { season: start.season || 'spring', light: 0, still: true });
      }),
      function () {
        const c = copy();
        c.garland = !t.garland;
        change(c, t.garland ? 'The garland is down.' : 'The garland is up. It changes with the season.');
      },
    ),
    hangs = el('section', 'shelf');
  const undo = button('tool', 'Undo', function () {
    t = past.pop();
    said.textContent = 'Undone.';
    tell();
    show();
  });
  let theme = null,
    made = ''; // the last one that was mixed, and the garden that came of it
  function mixed(wanted) {
    // as catalog.surprise: a few kinds that come back, and no decoration or tree twice
    // one time in a few everything, and else a theme, but not the same one twice
    theme =
      wanted !== undefined
        ? wanted
        : any(
            GH.THEMES.concat([null, null]).filter(function (q) {
              return !q || q !== theme;
            }),
          );
    const c = { spots: {}, pots: {}, decor: {}, paint: any(theme ? theme.paints : Object.keys(GH.PAINTS)), garland: t.garland };
    const kinds = function (k) {
      return shuffled(
        theme
          ? theme[k]
          : THINGS.filter(function (p) {
              return p.kind === k && !/^empty-/.test(p.id);
            }).map(function (p) {
              return p.id;
            }),
      );
    };
    const few = kinds('pot').slice(0, 6),
      pots = shuffled(theme ? theme.glazes : GH.GLAZES).slice(0, 3);
    let order = [];
    while (order.length < HOUSE) order = order.concat(few);
    order = shuffled(
      order.slice(
        0,
        GH.PLACES.filter(function (q) {
          return q.kind === 'pot';
        }).length,
      ),
    );
    GH.PLACES.forEach(function (q, n) {
      c.spots[n] = q.kind === 'pot' ? order.pop() : any(kinds(q.kind));
      if (q.pot) c.pots[n] = any(pots);
    });
    const held = [];
    locked.forEach(function (n) {
      if (n >= HOUSE && t.decor[n - HOUSE]) held.push(t.decor[n - HOUSE]);
    });
    const free = function (k) {
        return kinds(k).filter(function (id) {
          return held.indexOf(id) < 0;
        });
      },
      stand = { yard: free('yard'), tree: free('tree') };
    GH.YARD.forEach(function (q, n) {
      if (!locked.has(HOUSE + n) && stand[q.kind].length && (n < 5 || Math.random() < 0.35)) c.decor[n] = stand[q.kind].pop();
    }); // the places that were added later only now and then
    locked.forEach(function (n) {
      put(c, n, all()[n]);
      if (potIn(n)) c.pots[n] = potIn(n);
    });
    made = JSON.stringify(neat(c));
    change(c, (theme ? theme.name : 'A bit of everything') + '. Click again for another.');
  }
  const mix = button('tool', 'Surprise me', function () {
    mixed();
  });
  /** One of the two rows, or neither. */
  function unfold(row) {
    [[styles, pick], [rest, more]].forEach(function (q) {
      q[0].hidden = q[0] !== row || !q[0].hidden;
      q[1].setAttribute('aria-expanded', String(!q[0].hidden));
    });
  }
  // The themes to choose from, once they are asked for.
  const styles = el('div', 'tools themes'),
    pick = button('tool pick', 'Themes', function () {
      unfold(styles);
    });
  styles.hidden = true;
  pick.setAttribute('aria-expanded', 'false');
  const chips = GH.THEMES.concat([null]).map(function (q) {
    const name = q ? q.name.replace(/^An? | garden$/g, '') : 'everything',
      b = button('theme', name[0].toUpperCase() + name.slice(1), function () {
        mixed(q);
      });
    styles.appendChild(b);
    return [q, b];
  });
  const clear = button('tool', 'Clear', function () {
    const c = copy();
    c.decor = {};
    c.garland = false;
    GH.PLACES.forEach(function (q, n) {
      c.spots[n] = NONE;
    });
    change(c, 'All empty. Choose something, then click where it should go.');
  });
  const lock = button('tool', 'Lock', function () {
    take({ lock: true });
  });
  const usual = button('tool usual', 'Reset', function () {
    change({ spots: {}, pots: {}, decor: {} }, 'The usual flowers are back.');
  });
  const more = button('tool more', 'More', function () {
    unfold(rest);
  });
  rest.hidden = true;
  more.setAttribute('aria-expanded', 'false');
  const takeIt = button('tool', 'Take it out', function () {
    take({ plant: NONE });
  }); // for the place that was clicked
  [mix, pick].forEach(function (b) {
    acts.appendChild(b);
  });
  [out, lock, clear, usual].forEach(function (b) {
    rest.appendChild(b);
  });

  /* ---- the saved gardens: a book, with four to an opening ---- */
  const head = el('div', 'head'),
    views = {},
    PER = 4;
  const store = function () {
    saved.push(copy());
    gone = null;
    tellSaved();
  };
  const keep = button('tool', 'Save this garden', function () {
    store();
    turned = openings() - 1;
    note.textContent = 'Saved. OK keeps it.';
    show();
    if (!shut.hidden) close.focus();
  });
  const shut = el('div', 'desk'),
    book = el('div', 'book'),
    left = el('div', 'page left'),
    right = el('div', 'page right'),
    note = el('p', 'note'),
    number = el('span', 'number');
  const opener = button('tool opener', '', function () {
    turned = 0;
    shut.hidden = false;
    side.inert = stall.inert = true;
    note.textContent = '';
    gone = null;
    shelve();
    close.focus();
  });
  const closeBook = function () {
    shut.hidden = true;
    side.inert = stall.inert = false;
    opener.focus();
  };
  const close = button('close', '\u00d7', closeBook),
    back = button('turn', '\u2039', function () {
      turn(-1);
    }),
    on = button('turn', '\u203a', function () {
      turn(1);
    });
  const again = button('again', 'Put it back', function () {
    saved.splice(gone[0], 0, gone[1]);
    gone = null;
    note.textContent = '';
    tellSaved();
    show();
  });
  let turned = 0,
    gone = null; // the opening that is shown; what was torn out last: [where, garden]
  shut.hidden = true;
  shut.addEventListener('click', function (e) {
    if (e.target === shut) closeBook();
  });
  book.setAttribute('role', 'dialog');
  book.setAttribute('aria-modal', 'true');
  book.setAttribute('aria-label', 'Saved gardens');
  note.setAttribute('role', 'status');
  close.setAttribute('aria-label', 'Close the book');
  back.setAttribute('aria-label', 'Previous pages');
  on.setAttribute('aria-label', 'Next pages');
  const foot = el('div', 'foot');
  [back, number, on, note, again].forEach(function (e) {
    foot.appendChild(e);
  });
  [left, right, close, foot].forEach(function (e) {
    book.appendChild(e);
  });
  shut.appendChild(book);
  head.appendChild(el('h2', '', 'My gardens'));
  head.appendChild(keep);
  function tellSaved() {
    if (typeof window.pycmd === 'function') window.pycmd('garden:saved:' + JSON.stringify({ gardens: saved }));
  }
  const playing = start.playing ? neat(start.playing) : null;
  const openings = function () {
    return Math.max(1, Math.ceil(((playing ? 1 : 0) + saved.length) / PER));
  };
  function turn(way) {
    turned += way;
    shelve();
    if ((document.activeElement !== back && document.activeElement !== on) || document.activeElement.disabled)
      (way > 0 ? back : on).focus();
    const page = way > 0 ? right : left;
    page.classList.remove('turning');
    void page.offsetWidth;
    page.classList.add('turning');
  }
  let shelved = '';
  function shelve() {
    const mine = JSON.stringify(t),
      known = saved.some(function (s) {
        return JSON.stringify(s) === mine;
      });
    keep.disabled = saved.length >= MOST || known;
    keep.title = saved.length >= MOST ? 'There is room for ' + MOST + '. Remove one first.' : '';
    opener.textContent = 'Saved gardens' + (saved.length ? ' (' + saved.length + ')' : '');
    turned = Math.max(0, Math.min(openings() - 1, turned));
    back.disabled = turned === 0;
    on.disabled = turned >= openings() - 1;
    back.hidden = on.hidden = openings() < 2;
    number.textContent = openings() < 2 ? '' : turned + 1 + ' of ' + openings();
    again.hidden = !gone || saved.length >= MOST;
    const key = JSON.stringify([saved, turned]);
    if (key !== shelved) {
      shelved = key;
      left.textContent = right.textContent = '';
      left.appendChild(head);
      const cards = [],
        card = function (s, name, k) {
          const box = el('div', 'keep'),
            id = JSON.stringify(s),
            b = button('use', '', function () {
              change(JSON.parse(id), name + ' is back.');
              if (!shut.hidden) closeBook();
            });
          if (!views[id]) {
            const v = sheet(GH.strip, 1);
            GH.choose(s.spots, s.pots, false, s.decor, s.paint, s.garland);
            paintOn(v);
            views[id] = v.canvas;
          }
          const c = D.createElement('canvas');
          c.width = W;
          c.height = H;
          c.getContext('2d').drawImage(views[id], 0, 0);
          b.appendChild(c);
          b.appendChild(el('small', '', name));
          b.setAttribute('aria-label', 'Use ' + name);
          b.dataset.garden = id;
          box.appendChild(b);
          if (k >= 0) {
            const x = button('drop', '\u00d7', function () {
              gone = [k, saved.splice(k, 1)[0]];
              note.textContent = name + ' removed.';
              tellSaved();
              show();
              again.focus();
            });
            x.setAttribute('aria-label', 'Remove ' + name);
            box.appendChild(x);
          }
          return box;
        };
      if (playing)
        cards.push(function () {
          return card(playing, 'This session', -1);
        });
      saved.forEach(function (s, k) {
        cards.push(function () {
          return card(s, 'Garden ' + (k + 1), k);
        });
      });
      if (!cards.length)
        left.appendChild(el('p', 'blank', 'Nothing here yet. \u201cSave this garden\u201d keeps the one you have now.'));
      cards.slice(turned * PER, turned * PER + PER).forEach(function (make, k) {
        (k < PER / 2 ? left : right).appendChild(make());
      });
      if (!right.firstChild) {
        const c = canvas(34, 44, 4, function (g) {
          GH.potted(g, 17, 42, GH.SET.ssunflower[4], 'rest', { small: 1, noShadow: 1 });
        });
        c.className = 'drawn';
        right.appendChild(c);
      }
    }
    [].forEach.call(book.querySelectorAll('.use'), function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.garden === mine));
    });
  }

  /* One tile for a plant, with a dot for each colour that it comes in. */
  const HUES = { white: 'paper', pink: 'rose3', red: 'poppy', yellow: 'butter', golden: 'butter', purple: 'lav2' },
    OWN = {
      peony: 'rose2',
      poppy: 'poppy',
      daisy: 'paper',
      tulip: 'rose3',
      orchid: 'rose3',
      rose: 'poppy',
      fuchsia: 'rose2',
      echeveria: 'leaf4',
      'moon-cactus': 'poppy',
    };
  const hue = function (id) {
    const first = id.split('-')[0];
    return C[OWN[id] || HUES[first] || 'lav2'];
  };
  const sortOf = function (p) {
    return p.id === 'black-eyed-susan' || /^empty-/.test(p.id) || p.kind === 'yard' || p.kind === 'tree'
      ? p.id
      : p.kind + (p.big || p.small).replace('fuchsiaw', 'fuchsia');
  };
  const SUCCULENT =
      'cactus barrel-cactus prickly-pear moon-cactus golden-moon-cactus echeveria pink-echeveria aloe jade zebra-plant snake-plant'.split(
        ' ',
      ),
    LEAFY = ['fern', 'strawberry', 'bonsai'];
  const groupOf = function (p) {
    return p.kind !== 'pot' ? p.kind : SUCCULENT.indexOf(p.id) >= 0 ? 'succulent' : LEAFY.indexOf(p.id) >= 0 ? 'leafy' : 'pot';
  };
  const sorts = [],
    shelves = [],
    bar = el('div', 'bar'),
    goods = el('div', 'goods');
  stall.appendChild(bar);
  stall.appendChild(goods);
  const tabs = TABS.map(function (q) {
    const b = button('tab', q[0], function () {
        open = q[0];
        if (
          place >= 0 &&
          !(q[0] === 'Pots'
            ? hasPot(place)
            : q[1].some(function (s) {
                return suits(s[2] || s[0], place);
              }))
        )
          place = -1;
        show();
        goods.scrollTop = 0;
      }),
      group = el('div', 'group');
    bar.appendChild(b);
    goods.appendChild(group);
    q[1].forEach(function (s) {
      const box = el('section', 'shelf'),
        line = el('div', 'row'),
        here = {};
      if (s[1]) box.appendChild(el('h2', '', s[1]));
      THINGS.filter(function (p) {
        return groupOf(p) === s[0];
      })
        .sort(function (a, b) {
          return /^empty-/.test(b.id) - /^empty-/.test(a.id);
        })
        .forEach(function (p) {
          const key = sortOf(p);
          if (here[key]) {
            here[key].all.push(p);
            return;
          }
          const sort = (here[key] = { all: [p], now: null, box: el('div', 'sort'), dots: [] });
          sorts.push(sort);
          line.appendChild(sort.box);
          sort.tile = button('tile', '', function () {
            take({ plant: sort.now.id });
          });
          sort.name = el('b');
          sort.state = el('span', 'state');
          sort.tile.appendChild(sort.name);
          sort.tile.appendChild(sort.state);
          sort.box.appendChild(sort.tile);
        });
      Object.keys(here).forEach(function (key) {
        const sort = here[key];
        if (sort.all.length < 2) return;
        const dots = el('div', 'dots');
        sort.box.appendChild(dots);
        sort.dots = sort.all.map(function (p) {
          const d = button('dot', '', function () {
            wear(sort, p);
            if (!tool || tool.plant !== p.id) take({ plant: p.id });
          });
          d.title = p.name;
          d.setAttribute('aria-label', p.name);
          d.style.background = hue(p.id);
          dots.appendChild(d);
          return d;
        });
      });
      box.appendChild(line);
      group.appendChild(box);
      shelves.push([s[2] || s[0], box]);
    });
    if (q[0] === 'Decorations') {
      const line = el('div', 'row');
      line.appendChild(garland);
      hangs.appendChild(el('h2', '', 'In the glasshouse'));
      hangs.appendChild(line);
      group.insertBefore(hangs, group.firstChild);
    }
    const loose = { Pots: glazes, House: paints }[q[0]];
    if (loose) {
      const line = el('div', 'row');
      loose.forEach(function (b) {
        line.appendChild(b);
      });
      group.appendChild(line);
    }
    return { name: q[0], button: b, group: group };
  });

  /** The tile shows this colour. */
  function wear(sort, p) {
    if (sort.now === p) return;
    sort.now = p;
    const was = sort.tile.querySelector('canvas');
    if (was) was.remove();
    sort.tile.insertBefore(portrait(p), sort.name);
    sort.name.textContent = p.name;
  }
  function show() {
    const grows = all();
    sorts.forEach(function (sort) {
      const has = function (p) {
          return grows.indexOf(p.id) >= 0;
        },
        held = sort.all.find(function (p) {
          return tool && tool.plant === p.id;
        });
      if (held) wear(sort, held);
      else if (!sort.now) wear(sort, sort.all[0]);
      const n = grows.filter(function (id) {
        return sort.all.some(function (p) {
          return p.id === id;
        });
      }).length;
      sort.state.textContent = n || '';
      sort.state.title = n ? n + ' in your garden' : '';
      sort.tile.setAttribute('aria-pressed', String(!!held));
      sort.tile.classList.toggle('has', n > 0);
      sort.dots.forEach(function (d, k) {
        d.setAttribute('aria-pressed', String(sort.all[k] === sort.now));
        d.classList.toggle('has', has(sort.all[k]));
      });
    });
    tabs.forEach(function (q) {
      q.group.hidden = q.name !== open;
      q.button.setAttribute('aria-pressed', String(q.name === open));
    });
    shelves.forEach(function (s) {
      s[1].hidden = place >= 0 && !suits(s[0], place);
    }); // only what fits there
    spots.forEach(function (b, n) {
      const on = takes(n);
      b.disabled = !on;
      b.className =
        'spot' +
        (grows[n] === NONE ? ' empty' : '') +
        (tool && on ? ' ready' : '') +
        (place === n ? ' picked' : '') +
        (locked.has(n) ? ' locked' : '') +
        (tool && tool.plant === grows[n] ? ' same' : '');
      b.setAttribute(
        'aria-label',
        PLACES[n].where +
          ': ' +
          nameIn(n) +
          (potIn(n) && grows[n] !== NONE ? ', ' + potIn(n) + ' pot' : '') +
          (locked.has(n) ? ', locked' : ''),
      );
    });
    out.setAttribute('aria-pressed', String(!!tool && tool.plant === NONE));
    glazes.forEach(function (b, k) {
      b.setAttribute('aria-pressed', String(!!tool && tool.pot === GH.GLAZES[k]));
    });
    undo.hidden = !past.length;
    takeIt.hidden = place < 0 || grows[place] === NONE;
    garland.setAttribute('aria-pressed', String(!!t.garland));
    hangs.hidden = place >= 0;
    clear.disabled =
      !t.garland &&
      grows.every(function (id) {
        return id === NONE;
      });
    usual.disabled = JSON.stringify(t) === JSON.stringify(GH.tidy({}, {}, {}));
    lock.setAttribute('aria-pressed', String(!!tool && !!tool.lock));
    paints.forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.title === (t.paint || 'green')));
    });
    chips.forEach(function (c) {
      c[1].setAttribute('aria-pressed', String(c[0] === theme && JSON.stringify(t) === made));
    });
    shelve();
    if (!said.textContent) said.textContent = 'Click a place in your garden, or choose something for it.';
    GH.choose(t.spots, t.pots, false, t.decor, t.paint, t.garland);
    paintOn(house);
  }
  function paintOn(v) {
    v.g.ox = v.g.oy = 0;
    v.g._stack.length = 0;
    v.g.d.fill(0);
    v.art.draw(v.g, 700, {
      week: 16,
      watered: 0.99,
      hour: start.hour === undefined || start.hour === null ? 11 : start.hour,
      season: start.season,
      rain: false,
      event: null,
      thirst: 0,
      still: true,
    });
    v.canvas.getContext('2d').putImageData(v.g.img, 0, 0);
  }
  // Before Anki's own listener on the document, for which Escape closes the window.
  window.addEventListener(
    'keydown',
    function (e) {
      if (!shut.hidden) {
        const go = { ArrowLeft: back, ArrowRight: on }[e.key];
        if (e.key === 'Escape') closeBook();
        else if (go && !go.disabled && !go.hidden) go.click();
        else return;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Escape' && (tool || place >= 0)) {
        tool = null;
        place = -1;
        said.textContent = '';
        show();
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );

  const line = el('div', 'line');
  [said, takeIt, undo].forEach(function (b) {
    line.appendChild(b);
  });
  [opener, more].forEach(function (b) {
    acts.appendChild(b);
  });
  [frame, line, acts, styles, rest].forEach(function (e) {
    side.appendChild(e);
  });
  root.appendChild(side);
  root.appendChild(stall);
  root.appendChild(shut);
  show();
  window.Shop = {
    state: function () {
      return copy();
    },
    use: use,
    take: take,
  };
})();
