/* Anki Flower Garden — the watering can: the student came back, and it goes out and waters what was earned.
 *
 * GH.visit is for gh-strip.js.
 */
(function () {
  'use strict';
  const GH = window.GH,
    C = GH.C,
    S = GH.S;
  const { EVENT, P } = GH.house;
  const { CAN } = GH.planted;

  /* ================= the student just came back: the can goes out, waters what was earned, goes home ================= */
  const TIP = GH.TIP2;
  const trips = {},
    DOOR = -1,
    GROUND = 82;
  /** Where the can stands to water a pot. side: 1 it stands to the right and pours left, -1 the other way round.
   *  see: how well the can shows from there. 3 in the open, 2 among the pots of the left wing, 1 half behind the lavender or in the
   *  right wing, 0 behind the window box: it goes where it is seen, and to a second pot only if it is seen there too. */
  function stance(q) {
    const L = q.layer,
      right = L === 'w' ? q.x < 88 : L === 'o' ? q.x < 50 : L === 'd';
    return {
      side: right ? 1 : -1,
      x: L === 'b' ? q.x - 16 : q.x,
      lay: L === 'w' ? 'r' : 'm',
      see: L === 'w' ? (q.x < -70 ? 2 : 1) : L === 'o' && q.x > 50 ? 0 : 3,
    };
  }
  function trip(plan, a, b, key) {
    if (trips[key]) return trips[key];
    const got = plan
      .filter(function (q) {
        return q.ord >= a && q.ord < b;
      })
      .sort(function (p, q) {
        return p.ord - q.ord;
      });
    const can = got.filter(function (q) {
        return q.layer !== 'h';
      }),
      best = can.reduce(function (m, q) {
        return Math.max(m, stance(q).see);
      }, 0);
    let ok = can.filter(function (q) {
      return stance(q).see === best;
    });
    if (ok.length < 2 && best === 3)
      ok = can.filter(function (q) {
        return stance(q).see > 1;
      });
    const stops = ok.length > 1 ? [ok[0], ok[ok.length - 1]] : ok,
      T = [],
      hit = [];
    let x = CAN[0],
      y = CAN[1],
      lay = 'm',
      flip = false;
    const at = function (o) {
      T.push(Object.assign({ x: x, y: y, pose: 0, lay: lay, flip: flip }, o));
    };
    const walk = function (X, Y, n, low) {
      // whole pixels at one speed, 2 px up while it travels; out of doors it is carried low and lifted only at the end
      const x0 = x,
        y0 = y;
      for (let k = 1; k <= n; k++) {
        const e = k / n;
        x = Math.round(x0 + (X - x0) * e);
        y = (low ? low - Math.max(0, low - y0 - 6 * k, low - Y - 6 * (n - k)) : Math.round(y0 + (Y - y0) * e)) - (k < n ? 2 : 0);
        at();
      }
    };
    const go = function (X, Y, n, L, fl) {
      if (L === lay) {
        flip = fl;
        walk(X, Y, n, L === 'm' ? GROUND : 0);
        return;
      }
      const d = Math.abs(x - DOOR),
        k = Math.max(2, Math.min(n - 2, Math.round((n * (d + 10)) / (d + Math.abs(X - DOOR) + 20)))); // to the door, through it, on
      walk(DOOR, 68, k, lay === 'm' ? GROUND : 0);
      lay = L;
      flip = fl;
      walk(X, Y, n - k, L === 'm' ? GROUND : 0);
    };
    // 21 or 13 ticks go on lifting, tipping and pouring; the rest of the walk is shared out by distance
    const xs = [CAN[0]].concat(
        stops.map(function (q) {
          const s = stance(q);
          return s.x + 11 * s.side;
        }),
        [CAN[0]],
      ),
      far = [],
      legs = [];
    let sum = 0;
    const inn = [0].concat(
      stops.map(function (q) {
        return q.layer === 'w' ? 1 : 0;
      }),
      [0],
    );
    for (let k = 1; k < xs.length; k++) {
      far.push(
        25 + (inn[k] === inn[k - 1] ? Math.abs(xs[k] - xs[k - 1]) : 20 + Math.abs(xs[k] - DOOR) + Math.abs(xs[k - 1] - DOOR)),
      );
      sum += far[k - 1];
    }
    far.forEach(function (d) {
      legs.push(Math.max(4, Math.min(14, Math.floor((d / sum) * (EVENT - 10 - 8 * stops.length)))));
    });
    const most = EVENT - 10 - 8 * stops.length; // home by tick 43: a short leg rounded up is paid for by the longest
    while (
      legs.reduce(function (n, l) {
        return n + l;
      }, 0) > most
    )
      legs[legs.indexOf(Math.max.apply(null, legs))]--;
    at();
    at();
    y -= 2;
    at();
    y -= 2;
    at();
    stops.forEach(function (q, k) {
      const s = stance(q),
        ph = q.layer === 'b' ? 11 : q.small ? 12 : 16,
        sx = s.x,
        sy = q.base - ph + 2,
        fl = s.side < 0,
        L = s.lay; // into the wings through the door; everything else from in front of the house
      const cw = S.can[2].w,
        X = fl ? sx - 11 - (cw - 1 - TIP[0]) + 4 : sx + 11 - TIP[0] + 4,
        Y = sy - 9 - TIP[1] + 22;
      go(X, Y, legs[k], L, fl);
      at({ pose: 1 });
      const t0 = T.length;
      hit.push([q.ord, t0 + 3]);
      for (let i = 0; i < 6; i++) at({ pose: 2, pour: i < 5 ? 1 : 2, sx: sx, sy: sy, t0: t0 });
      at({ pose: 1 });
    });
    if (stops.length) go(CAN[0], CAN[1] - 2, legs[stops.length], 'm', false);
    x = CAN[0];
    y = CAN[1];
    flip = false;
    at();
    const wet = {}; // every pot earned has its own tick, in order: between the two the can visits, then one after another
    got.forEach(function (q) {
      if (!hit.length) {
        wet[q.i] = 6 + 3 * (q.ord - a);
        return;
      }
      const p = hit[0],
        r = hit[hit.length - 1];
      wet[q.i] =
        q.ord <= p[0]
          ? p[1] + (q.ord < p[0] ? 2 : 0)
          : q.ord >= r[0]
            ? Math.max(r[1], Math.min(37, r[1] + 2 * (q.ord - r[0])))
            : p[1] + Math.round(((r[1] - p[1]) * (q.ord - p[0])) / (r[0] - p[0]));
    });
    return (trips[key] = { T: T, wet: wet, gold: Math.min(T.length, EVENT - 5) });
  }
  function drawCan(g, c, t) {
    const sp = S.can[c.pose];
    g.spr(sp, c.x - 4, c.y - 22, { flipX: c.flip });
  }
  function drawWater(g, c, t) {
    if (!c || !c.pour) return;
    const sp = S.can[c.pose];
    const s = c.flip ? -1 : 1,
      x = c.x - 4 + (c.flip ? sp.w - 1 - TIP[0] : TIP[0]),
      y = c.y - 22 + TIP[1],
      dx = Math.abs(x - c.sx),
      dy = Math.max(1, c.sy - y),
      k = t - c.t0;
    let px = 0;
    const Q = [];
    for (let v = 0; v <= dy; v++) {
      const u = Math.round(dx * Math.sqrt(v / dy));
      for (let w = Math.min(px + 1, u); w <= u; w++) Q.push([-w * s, v]);
      if (u === px && v) Q.push([-u * s, v]);
      px = u;
    }
    const from = c.pour === 2 ? Q.length >> 1 : 0,
      to = Math.min(Q.length, Math.ceil((Q.length * (k + 1)) / 3));
    for (let i = from; i < to; i++) {
      const a = x + Q[i][0],
        b = y + Q[i][1],
        lit = (((i - t * 2) % 5) + 5) % 5;
      g.px(a, b, lit < 3 ? P : C.glass4);
      g.px(a, b + 1, C.glass1);
      if (i > Q.length / 2) g.px(a + s, b + 1, C.glass1);
    }
    if (to === Q.length)
      (t & 1
        ? [
            [-5, -1],
            [4, -2],
          ]
        : [
            [-3, -3],
            [5, 0],
          ]
      ).forEach(function (q) {
        g.px(c.sx + q[0], c.sy + q[1], P);
        g.px(c.sx + q[0], c.sy + q[1] + 1, C.glass1);
      });
  }

  GH.visit = { trip, drawCan, drawWater };
})();
