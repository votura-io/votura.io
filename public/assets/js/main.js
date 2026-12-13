/* Votura: site behaviour.
 *
 * 1. Copy button for the contact address, and the footer year.
 * 2. The figures: small animations, each on a canvas with a data-scene attribute,
 *    played only while they are on screen.
 *    - cipher (the hero): a message encrypted bit by bit with a key, which a
 *      quantum computer cannot read without the key;
 *    - lattice: Lagrange–Gauss reduction of a basis of the hexagonal lattice;
 *    - matrix: an oil-and-vinegar quadratic form, whose block of zeros appears as
 *      the basis changes one oil variable at a time;
 *    - tree: a Merkle tree, as in hash-based signatures.
 */
(() => {
  'use strict';

  /* 1. Copy button and footer year ----------------------------------------- */

  const year = String(new Date().getFullYear());
  document.querySelectorAll('[data-year]').forEach((el) => {
    el.textContent = year;
  });

  const copyButton = document.querySelector('[data-copy]');
  const copyStatus = document.querySelector('[data-copy-status]');
  if (copyButton && navigator.clipboard && window.isSecureContext) {
    const label = copyButton.textContent;
    let resetTimer = 0;
    copyButton.hidden = false;
    copyButton.addEventListener('click', async () => {
      let message;
      try {
        await navigator.clipboard.writeText(copyButton.getAttribute('data-copy'));
        copyButton.textContent = 'Copied';
        message = 'Email address copied to the clipboard.';
      } catch (error) {
        copyButton.textContent = 'Copy failed';
        message = 'The address could not be copied. Select it and copy it manually.';
      }
      if (copyStatus) copyStatus.textContent = message;
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        copyButton.textContent = label;
        if (copyStatus) copyStatus.textContent = '';
      }, 2400);
    });
  }

  /* 2. The figures ---------------------------------------------------------- */

  const clamp = (x) => Math.min(1, Math.max(0, x));
  const ease = (x) => {
    const t = clamp(x);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  const lerp = (a, b, e) => a + (b - a) * e;
  const paint = (c, alpha = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${c[3] * alpha})`;
  const mix = (a, b, e) => a.map((x, i) => (i < 3 ? Math.round(lerp(x, b[i], e)) : lerp(x, b[i], e)));
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  // Figure colors come from CSS custom properties, parsed to [r, g, b, a] so that they can be mixed.
  function readColors(el) {
    const styles = getComputedStyle(el);
    const read = (name, fallback) => parseColor(styles.getPropertyValue(name).trim(), fallback);
    return {
      field: read('--field', '#10112B'),
      point: read('--fig-point', 'rgba(255, 255, 255, 0.55)'),
      vector: read('--fig-vector', '#ffffff'),
      fill: read('--fig-fill', 'rgba(255, 255, 255, 0.2)'),
      ghost: read('--fig-ghost', 'rgba(255, 255, 255, 0.5)'),
      band: read('--fig-band', 'rgba(255, 255, 255, 0.1)'),
      tiles: [
        read('--fig-tile-1', 'rgba(255, 255, 255, 0.25)'),
        read('--fig-tile-2', 'rgba(255, 255, 255, 0.5)'),
        read('--fig-tile-3', 'rgba(255, 255, 255, 0.85)'),
      ],
      textFont: getComputedStyle(document.body).fontFamily,
      displayFont: styles.getPropertyValue('--font-display').trim() || 'sans-serif',
    };
  }

  let colorParser = null;
  function parseColor(value, fallback) {
    colorParser = colorParser || document.createElement('canvas').getContext('2d');
    colorParser.fillStyle = fallback;
    if (value) colorParser.fillStyle = value; // ignored if the browser cannot parse it
    const normal = colorParser.fillStyle; // "#rrggbb" or "rgba(r, g, b, a)"
    if (normal[0] === '#') {
      return [1, 3, 5].map((i) => parseInt(normal.slice(i, i + 2), 16)).concat(1);
    }
    const parts = normal.match(/[\d.]+/g).map(Number);
    return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
  }

  // Each canvas with a data-scene attribute shows one looping scene. A scene draws
  // itself at time t (ms) and has: `period`, the length of its loop; `still`, the
  // moment shown with reduced motion; `next()`, called at the end of each loop to
  // start a fresh one; `moving(t)`, false while the picture holds still; and
  // optionally `fps`, its frame rate (30 by default).
  const SCENES = { cipher: cipherScene, lattice: latticeScene, matrix: matrixScene, tree: treeScene };
  document.querySelectorAll('canvas[data-scene]').forEach((el) => {
    const scene = SCENES[el.getAttribute('data-scene')];
    if (scene && el.getContext) play(el, scene());
  });

  // Sizes the canvas to its frame and plays the scene only while it is in view.
  function play(canvas, scene) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const frame = canvas.parentElement;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const FRAME = 1000 / (scene.fps || 30);
    let colors = readColors(canvas);
    let size = { css: 0, dpr: 1 };
    let clock = 0;
    let lastNow = 0;
    let lastDrawn = -Infinity; // clock time of the last frame drawn
    let visible = false;
    let running = false;
    let rafId = 0;

    function render() {
      if (!size.css) return;
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      ctx.clearRect(0, 0, size.css, size.css);
      scene.draw(ctx, size.css, reducedMotion.matches ? scene.still : clock, colors);
    }

    function tick(now) {
      clock += Math.max(0, now - lastNow);
      lastNow = now;
      let fresh = false;
      while (clock >= scene.period) {
        clock -= scene.period;
        scene.next();
        fresh = true;
      }
      // Draw at the scene's frame rate, and not at all while the picture holds still.
      const due = fresh || clock - lastDrawn >= FRAME - 1;
      if (due && (fresh || scene.moving(clock) || scene.moving(lastDrawn))) {
        render();
        lastDrawn = clock;
      }
      rafId = requestAnimationFrame(tick);
    }

    function update() {
      const next = visible && !document.hidden && !reducedMotion.matches;
      if (next === running) return;
      running = next;
      cancelAnimationFrame(rafId);
      if (running) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function resize() {
      const css = Math.round(frame.getBoundingClientRect().width);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!css || (css === size.css && dpr === size.dpr)) return;
      size = { css, dpr };
      canvas.width = Math.round(css * dpr);
      canvas.height = Math.round(css * dpr);
      render();
      lastDrawn = clock;
    }

    resize();
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(frame);
    else window.addEventListener('resize', resize);

    // Text drawn before the web fonts load uses a fallback font: draw again once they are in.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        colors = readColors(canvas);
        render();
      });
    }

    const onMotionChange = () => {
      render();
      update();
    };
    if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', onMotionChange);
    else if (reducedMotion.addListener) reducedMotion.addListener(onMotionChange);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        update();
      }, { threshold: 0.3 }).observe(frame);
    } else {
      visible = true;
      update();
    }
    document.addEventListener('visibilitychange', update);
  }

  /* The hero: encryption, bit by bit ----------------------------------------- */

  // A short message, each character shown with its 8 bits (ASCII, the most
  // significant at the top): a tile for 1, a point for 0. A key of random bits
  // sweeps across and flips the message's bits wherever the key has a 1 (XOR):
  // the message becomes random-looking bits, shown above in hexadecimal. A quantum
  // computer scans them and, without the key, learns nothing: with a random key
  // used once (a one-time pad), every message of the same length is equally
  // likely. The key sweeps back, flips the same bits again, and the message returns.
  function cipherScene() {
    const MESSAGES = ['Hi Alice', 'PIN 4821', 'Meet 9am', 'Pay $250'];
    const N = 8; // characters, and bits per character
    const CELL = 0.058; // figure widths per bit
    const TOP = 0.36; // top of the bits, in figure widths
    const ENCRYPT = [1800, 3400]; // the key sweeps left to right
    const SCAN = [4000, 6200]; // the quantum computer scans
    const DECRYPT = [7000, 8600]; // the key sweeps back
    const OUT = 10400;
    const END = 11100;
    const FLIP = 300; // ms for one bit to change

    let turn = 0;
    let message = '';
    let key = [];
    function next() {
      message = MESSAGES[turn % MESSAGES.length];
      turn += 1;
      key = Array.from({ length: N }, () => Math.floor(Math.random() * 256));
    }
    next();
    const bit = (byte, row) => (byte >> (N - 1 - row)) & 1;
    const hex = (byte) => byte.toString(16).toUpperCase().padStart(2, '0');
    // When the key's band passes the middle of column c, going right, then back.
    const there = (c) => ENCRYPT[0] + ((c + 0.5) / N) * (ENCRYPT[1] - ENCRYPT[0]);
    const back = (c) => DECRYPT[0] + ((N - 0.5 - c) / N) * (DECRYPT[1] - DECRYPT[0]);
    // How encrypted column c is at time t: 0 before the key passes, 1 after, back to 0.
    const state = (c, t) => clamp((t - there(c) + FLIP / 2) / FLIP) - clamp((t - back(c) + FLIP / 2) / FLIP);

    // A quantum computer as it looks in the lab: the plates of a dilution
    // refrigerator hanging one below the other, coaxial cables bending between
    // them, signals running down the cables, and at the bottom the chip of qubits
    // in its holder, which glows, more brightly while it computes. Returns where
    // the chip is.
    function quantumComputer(ctx, x, top, css, t, colors, busy) {
      const plates = [0.095, 0.082, 0.07, 0.058, 0.046]; // half-widths, in figure widths
      const gap = 0.032 * css;
      const level = (i) => top + 0.028 * css + i * gap;
      const last = level(plates.length - 1);
      const chip = [x, last + 0.04 * css];
      const ink = paint(colors.vector, 0.85);
      ctx.lineWidth = 1;
      ctx.lineCap = 'round';

      // The post it hangs from, through the middle.
      ctx.strokeStyle = paint(colors.ghost);
      ctx.beginPath();
      ctx.moveTo(x, top - 0.02 * css);
      ctx.lineTo(x, last);
      ctx.stroke();

      // Coaxial cables between the plates, each with an S-bend; signals run down them.
      const cables = [];
      for (let i = 0; i < plates.length - 1; i += 1) {
        const a = level(i) + 2;
        const b = level(i + 1) - 1;
        const w = plates[i + 1] * css;
        [-0.8, -0.5, -0.2, 0.2, 0.5, 0.8].forEach((f, n) => {
          const cx = x + f * w;
          const bend = (n % 2 ? 1 : -1) * Math.min(3, w * 0.06);
          ctx.strokeStyle = paint(colors.ghost, n % 2 ? 0.6 : 0.85);
          ctx.beginPath();
          for (let k = 0; k <= 12; k += 1) {
            const yy = lerp(a, b, k / 12);
            const xx = cx + bend * Math.sin(Math.PI * clamp((k / 12 - 0.3) / 0.4));
            if (k === 0) ctx.moveTo(xx, yy);
            else ctx.lineTo(xx, yy);
          }
          ctx.stroke();
          cables.push([cx, a, b, bend]);
        });
      }
      const speed = busy ? 0.0016 : 0.0006;
      cables.forEach(([cx, a, b, bend], i) => {
        const k = (t * speed + i * 0.29) % 1;
        const xx = cx + bend * Math.sin(Math.PI * clamp((k - 0.3) / 0.4));
        ctx.fillStyle = paint(colors.vector, 0.9 * Math.sin(Math.PI * k));
        ctx.beginPath();
        ctx.arc(xx, lerp(a, b, k), 1.3, 0, Math.PI * 2);
        ctx.fill();
      });

      // The plates: discs seen from slightly above, with a rim and a sheen on the front edge.
      plates.forEach((half, i) => {
        const y = level(i);
        const rx = half * css;
        const ry = rx * 0.22;
        ctx.strokeStyle = paint(colors.ghost, 0.9);
        ctx.beginPath();
        ctx.ellipse(x, y + 2.5, rx, ry, 0, 0, Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = paint(colors.field);
        ctx.fill();
        ctx.fillStyle = paint(colors.fill, 0.6);
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.stroke();
        ctx.strokeStyle = paint(colors.vector);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, Math.PI * 0.3, Math.PI * 0.7);
        ctx.stroke();
        ctx.lineWidth = 1;
        // where the cables meet the plate
        if (i > 0) {
          ctx.fillStyle = paint(colors.vector, 0.7);
          [-0.8, -0.5, -0.2, 0.2, 0.5, 0.8].forEach((f) => {
            ctx.beginPath();
            ctx.arc(x + f * rx, y + ry * 0.55, 1, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      });

      // The chip in its holder, with a glow that pulses, and its qubits.
      const pulse = 0.5 + 0.5 * Math.sin(t * (busy ? 0.012 : 0.0035));
      const glow = ctx.createRadialGradient(chip[0], chip[1], 0, chip[0], chip[1], 0.085 * css);
      glow.addColorStop(0, paint(colors.tiles[1], (busy ? 0.95 : 0.5) * (0.6 + 0.4 * pulse)));
      glow.addColorStop(1, paint(colors.tiles[1], 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(chip[0], chip[1], 0.085 * css, 0, Math.PI * 2);
      ctx.fill();
      const c = 0.018 * css;
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(x - c * 0.6, last + 2);
      ctx.lineTo(x - c * 0.6, chip[1] - c);
      ctx.moveTo(x + c * 0.6, last + 2);
      ctx.lineTo(x + c * 0.6, chip[1] - c);
      ctx.stroke();
      ctx.fillStyle = paint(colors.field);
      ctx.fillRect(chip[0] - c, chip[1] - c, 2 * c, 2 * c);
      ctx.strokeRect(chip[0] - c, chip[1] - c, 2 * c, 2 * c);
      for (let j = 0; j < 3; j += 1) {
        for (let i = 0; i < 3; i += 1) {
          const lit = 0.5 + 0.5 * Math.sin(t * (busy ? 0.02 : 0.006) + i * 1.9 + j * 2.7);
          ctx.fillStyle = paint(colors.vector, 0.35 + 0.65 * lit);
          ctx.beginPath();
          ctx.arc(chip[0] + (i - 1) * c * 0.6, chip[1] + (j - 1) * c * 0.6, Math.max(1, c * 0.13), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return chip;
    }

    function caption(ctx, text, x, y, size, colors, alpha) {
      if (alpha <= 0 || !text) return;
      ctx.fillStyle = paint(colors.vector, 0.75 * alpha);
      ctx.font = `italic 400 ${size}px ${colors.textFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y);
    }

    return {
      period: END, // drawn at the default 30 frames a second: everything moves slowly
      still: SCAN[1] + 500, // encrypted, and the quantum computer has learnt nothing
      next,
      moving: () => true, // the qubit always turns
      draw(ctx, css, t, colors) {
        const cell = CELL * css;
        const x0 = css / 2 - (N * cell) / 2;
        const y0 = TOP * css;
        const bottom = y0 + N * cell;
        const small = Math.round(Math.max(12, css * 0.03));
        const fade = 1 - ease((t - OUT) / 700);
        ctx.save();
        ctx.globalAlpha = fade;

        // The quantum computer hangs at the top right; during its scan, a beam from
        // its chip onto one column at a time.
        const scan = (t - SCAN[0]) / (SCAN[1] - SCAN[0]);
        const scanning = scan > 0 && scan < 1;
        const [qx, qy] = quantumComputer(ctx, css / 2, 0, css, t, colors, scanning);
        if (scanning) {
          const column = Math.min(N - 1, Math.floor(scan * N));
          const x = x0 + (column + 0.5) * cell;
          const strength = Math.sin(Math.PI * scan) ** 0.3;
          ctx.fillStyle = paint(colors.ghost, 0.16 * strength);
          ctx.beginPath();
          ctx.moveTo(qx, qy);
          ctx.lineTo(x - cell / 2, y0 - cell * 0.15);
          ctx.lineTo(x + cell / 2, y0 - cell * 0.15);
          ctx.closePath();
          ctx.fill();
          ctx.fillRect(x - cell / 2, y0 - cell * 0.15, cell, N * cell + cell * 0.3);
        }
        ctx.save();
        ctx.fillStyle = paint(colors.vector, 0.75);
        ctx.font = `italic 400 ${small}px ${colors.textFont}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('quantum computer', qx + css * 0.11, qy - css * 0.03);
        ctx.restore();

        // The key's band, sweeping across, with rings on the bits it flips.
        for (const [range, right] of [[ENCRYPT, true], [DECRYPT, false]]) {
          const k = (t - range[0]) / (range[1] - range[0]);
          if (k <= 0 || k >= 1) continue;
          // the band's middle, in columns: it crosses column c exactly when c flips
          const at = right ? N * k - 0.5 : N - 0.5 - N * k;
          const x = x0 + (at + 0.5) * cell;
          const alpha = Math.min(1, k * 8, (1 - k) * 8);
          ctx.fillStyle = paint(colors.band, 1.6 * alpha);
          ctx.fillRect(x - cell / 2, y0 - cell * 0.35, cell, N * cell + cell * 0.7);
          ctx.strokeStyle = paint(colors.vector, 0.5 * alpha);
          ctx.lineWidth = 1;
          ctx.strokeRect(x - cell / 2, y0 - cell * 0.35, cell, N * cell + cell * 0.7);
          const c = Math.round(at);
          if (c >= 0 && c < N) {
            const near = alpha * clamp(1 - Math.abs(at - c) * 1.6);
            ctx.strokeStyle = paint(colors.vector, 0.85 * near);
            for (let r = 0; r < N; r += 1) {
              if (!bit(key[c], r)) continue;
              ctx.beginPath();
              ctx.arc(x0 + (c + 0.5) * cell, y0 + (r + 0.5) * cell, cell * 0.4, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
          caption(ctx, 'key', x, bottom + cell * 0.8, small, colors, alpha);
        }

        // The message: each character, or its encrypted byte in hex, above its 8 bits.
        for (let c = 0; c < N; c += 1) {
          const x = x0 + (c + 0.5) * cell;
          const plain = message.charCodeAt(c);
          const cipher = plain ^ key[c];
          const e = state(c, t);
          const typed = ease((t - c * 120) / 300); // the message types itself in
          const label = e > 0.5 ? hex(cipher) : message[c];
          const swap = Math.abs(e - 0.5) * 2; // 1 settled, 0 mid-change
          ctx.fillStyle = paint(colors.vector, typed * (0.25 + 0.75 * swap) * (e > 0.5 ? 0.85 : 1));
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = e > 0.5 ? `500 ${Math.round(cell * 0.42)}px ${colors.displayFont}` : `600 ${Math.round(cell * 0.72)}px ${colors.displayFont}`;
          ctx.fillText(label, x, y0 - cell * 0.82);
          const scanned = scanning && Math.min(N - 1, Math.floor(scan * N)) === c;
          for (let r = 0; r < N; r += 1) {
            const y = y0 + (r + 0.5) * cell;
            const flips = bit(key[c], r) === 1;
            // A flipping bit shrinks to a point and grows again with its new value.
            const value = flips && e > 0.5 ? 1 - bit(plain, r) : bit(plain, r);
            const pulse = flips ? Math.abs(e - 0.5) * 2 : 1;
            const grow = typed * (value ? pulse : 0);
            const r0 = Math.max(1.4, cell * 0.06);
            if (grow < 0.02) {
              ctx.fillStyle = paint(colors.point, typed);
              ctx.beginPath();
              ctx.arc(x, y, r0, 0, Math.PI * 2);
              ctx.fill();
              continue;
            }
            const half = lerp(r0, cell * 0.27, grow);
            ctx.fillStyle = paint(colors.tiles[scanned ? 1 : 2]);
            ctx.beginPath();
            ctx.moveTo(x, y - half);
            const round = lerp(half, Math.min(2.5, half * 0.3), grow);
            ctx.arcTo(x + half, y - half, x + half, y + half, round);
            ctx.arcTo(x + half, y + half, x - half, y + half, round);
            ctx.arcTo(x - half, y + half, x - half, y - half, round);
            ctx.arcTo(x - half, y - half, x + half, y - half, round);
            ctx.closePath();
            ctx.fill();
          }
        }

        // What is happening, in a few words.
        const phases = [
          [0, 'a message'],
          [ENCRYPT[0], 'encrypting it with a key'],
          [ENCRYPT[1] + 200, 'encrypted'],
          [SCAN[0], 'a quantum computer tries to read it'],
          [SCAN[1] + 100, 'without the key, it learns nothing'],
          [DECRYPT[0], 'decrypting with the key'],
          [DECRYPT[1] + 200, 'the message, back'],
        ];
        let i = phases.length - 1;
        while (i > 0 && t < phases[i][0]) i -= 1;
        const since = clamp((t - phases[i][0]) / 300);
        caption(ctx, phases[i][1], css / 2, bottom + cell * 1.65, Math.round(Math.max(13, css * 0.033)), colors, since);
        ctx.restore();
      },
    };
  }

  /* Lattices: Lagrange–Gauss reduction --------------------------------------- */

  // A field of lattice points. A long, skewed pair of basis vectors is reduced
  // step by step to a short pair that generates the same lattice; the starting
  // basis stays dashed.
  function latticeScene() {
    const SPAN = 12; // figure width, in lattice spacings
    const FIT = 9.6; // every parallelogram drawn must fit in a FIT x FIT box
    const HOLD = 900; // ms before the first step
    const SHEAR = 1000; // ms per reduction step
    const SWAP = 260; // ms pause when b1 and b2 trade places
    const GAP = 320; // ms between steps
    const REST = 5000; // ms to show the reduced basis before starting over
    const FADE = 450; // ms to fade one basis out and the next one in
    const H = Math.sqrt(3) / 2;

    // The hexagonal lattice A2 with basis g1 = (1, 0), g2 = (1/2, √3/2). A lattice
    // vector is stored as integer coordinates [x, y] meaning x·g1 + y·g2, so the
    // reduction below runs in exact integer arithmetic.
    const ip = (u, v) => 2 * u[0] * v[0] + u[0] * v[1] + u[1] * v[0] + 2 * u[1] * v[1]; // 2⟨u, v⟩
    const minus = (u, v, k) => [u[0] - k * v[0], u[1] - k * v[1]];
    const rotate60 = (v) => [-v[1], v[0] + v[1]]; // a symmetry of A2
    const toPlane = (v) => [v[0] + v[1] / 2, v[1] * H];
    const planeBasis = (basis) => [toPlane(basis[0]), toPlane(basis[1])];

    // Returns every basis the reduction passes through.
    function reduce(b1, b2) {
      const steps = [];
      for (let guard = 0; guard < 64; guard += 1) {
        if (ip(b2, b2) < ip(b1, b1)) {
          [b1, b2] = [b2, b1];
          steps.push({ kind: 'swap', basis: [b1, b2] });
        }
        // mu = ⟨b1, b2⟩ / ⟨b1, b1⟩ rounded to the nearest integer (halves round up)
        const mu = Math.floor((2 * ip(b1, b2) + ip(b1, b1)) / (2 * ip(b1, b1)));
        if (mu === 0) break;
        b2 = minus(b2, b1, mu);
        steps.push({ kind: 'shear', basis: [b1, b2] });
      }
      return steps;
    }

    function bounds(bases) {
      let x0 = 0;
      let x1 = 0;
      let y0 = 0;
      let y1 = 0;
      for (const [a, b] of bases) {
        for (const v of [a, b, [a[0] + b[0], a[1] + b[1]]]) {
          const [x, y] = toPlane(v);
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
      return { w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    }

    // A long, skewed basis of the same lattice: random unimodular moves applied
    // to the short basis, then a random rotation by a multiple of 60 degrees.
    function randomStart() {
      let b1 = [1, 0];
      let b2 = [0, 1];
      const moves = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < moves; i += 1) {
        const k = (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.75 ? 1 : 2);
        if (i % 2 === 0) b2 = minus(b2, b1, -k);
        else b1 = minus(b1, b2, -k);
      }
      for (let r = Math.floor(Math.random() * 6); r > 0; r -= 1) {
        b1 = rotate60(b1);
        b2 = rotate60(b2);
      }
      return Math.random() < 0.5 ? [b1, b2] : [b2, b1];
    }

    function makePlan() {
      for (let attempt = 0; attempt < 500; attempt += 1) {
        const start = randomStart();
        const steps = reduce(start[0], start[1]);
        const shears = steps.filter((step) => step.kind === 'shear').length;
        if (shears < 2 || shears > 5) continue;
        const lengths = Math.sqrt((ip(start[0], start[0]) / 2) * (ip(start[1], start[1]) / 2));
        if (lengths / H < 3) continue; // orthogonality defect of the starting basis
        const box = bounds([start, ...steps.map((step) => step.basis)]);
        if (box.w > FIT || box.h > FIT) continue;
        return { start, steps, center: [box.cx, box.cy] };
      }
      const start = [[2, 1], [3, 2]];
      const steps = reduce(start[0], start[1]);
      const box = bounds([start, ...steps.map((step) => step.basis)]);
      return { start, steps, center: [box.cx, box.cy] };
    }

    function schedule(plan) {
      const segments = [];
      let t = HOLD;
      let previous = plan.start;
      for (const step of plan.steps) {
        const duration = step.kind === 'shear' ? SHEAR : SWAP;
        segments.push({ t0: t, t1: t + duration, from: previous, to: step.basis, kind: step.kind });
        t += duration + (step.kind === 'shear' ? GAP : 0);
        previous = step.basis;
      }
      return { segments, end: t, last: previous };
    }

    function basisAt(timeline, t) {
      for (const segment of timeline.segments) {
        if (t < segment.t0) return planeBasis(segment.from);
        if (t < segment.t1) {
          if (segment.kind === 'swap') return planeBasis(segment.from);
          const e = ease((t - segment.t0) / (segment.t1 - segment.t0));
          const [a1, a2] = planeBasis(segment.from);
          const [, c2] = planeBasis(segment.to);
          // A shear moves b2 along b1, so the area of the parallelogram never changes.
          return [a1, [a2[0] + (c2[0] - a2[0]) * e, a2[1] + (c2[1] - a2[1]) * e]];
        }
      }
      return planeBasis(timeline.last);
    }

    let plan = makePlan();
    let timeline = schedule(plan);
    let fadeIn = false; // the first basis is there from the start; later ones fade in

    function draw(ctx, css, colors, basis, showGhost, alpha) {
      const s = css / SPAN;
      const ox = css / 2 - plan.center[0] * s; // screen position of the origin
      const oy = css / 2 + plan.center[1] * s;
      const sx = (p) => ox + p[0] * s;
      const sy = (p) => oy - p[1] * s;
      const radius = css / 2;

      // Lattice points, fading out towards the edge of the figure.
      const dot = Math.max(1.25, s * 0.045);
      ctx.fillStyle = paint(colors.point);
      const jMin = Math.floor((oy - css) / (s * H)) - 1;
      const jMax = Math.ceil(oy / (s * H)) + 1;
      for (let j = jMin; j <= jMax; j += 1) {
        const y = oy - j * H * s;
        const iMin = Math.floor(-ox / s - j / 2) - 1;
        const iMax = Math.ceil((css - ox) / s - j / 2) + 1;
        for (let i = iMin; i <= iMax; i += 1) {
          const x = ox + (i + j / 2) * s;
          const d = Math.hypot(x - css / 2, y - css / 2) / radius;
          if (d >= 0.98) continue;
          const fade = d < 0.55 ? 1 : 1 - (d - 0.55) / 0.43;
          ctx.globalAlpha = fade * fade;
          ctx.beginPath();
          ctx.arc(x, y, dot, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (alpha <= 0) return;

      ctx.save();
      ctx.globalAlpha = alpha;
      const [b1, b2] = basis;
      const corner = [b1[0] + b2[0], b1[1] + b2[1]];
      const outline = (u, v, w) => {
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(sx(u), sy(u));
        ctx.lineTo(sx(w), sy(w));
        ctx.lineTo(sx(v), sy(v));
        ctx.closePath();
      };

      // The starting basis, dashed, once the reduction has begun.
      if (showGhost) {
        const [g1, g2] = planeBasis(plan.start);
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.lineCap = 'butt';
        ctx.strokeStyle = paint(colors.ghost);
        ctx.lineWidth = 1.25;
        outline(g1, g2, [g1[0] + g2[0], g1[1] + g2[1]]);
        ctx.stroke();
        ctx.restore();
      }

      // The current fundamental parallelogram.
      outline(b1, b2, corner);
      ctx.fillStyle = paint(colors.fill);
      ctx.fill();
      ctx.save();
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = paint(colors.vector);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx(b1), sy(b1));
      ctx.lineTo(sx(corner), sy(corner));
      ctx.lineTo(sx(b2), sy(b2));
      ctx.stroke();
      ctx.restore();

      arrow(ox, oy, sx(b1), sy(b1));
      arrow(ox, oy, sx(b2), sy(b2));

      ctx.fillStyle = paint(colors.vector);
      ctx.beginPath();
      ctx.arc(ox, oy, dot + 1.5, 0, Math.PI * 2);
      ctx.fill();

      label('1', b1, b2);
      label('2', b2, b1);
      ctx.restore();

      function arrow(x0, y0, x1, y1) {
        const dx = x1 - x0;
        const dy = y1 - y0;
        const length = Math.hypot(dx, dy);
        if (length < 2) return;
        const ux = dx / length;
        const uy = dy / length;
        const head = Math.min(10, length * 0.35);
        const wing = head * 0.42;
        ctx.strokeStyle = paint(colors.vector);
        ctx.fillStyle = paint(colors.vector);
        ctx.lineWidth = 1.75;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1 - ux * head * 0.7, y1 - uy * head * 0.7);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - ux * head - uy * wing, y1 - uy * head + ux * wing);
        ctx.lineTo(x1 - ux * head + uy * wing, y1 - uy * head - ux * wing);
        ctx.closePath();
        ctx.fill();
      }

      // "b" with a subscript, placed past the tip and away from the other vector.
      function label(index, v, other) {
        const x = sx(v) - ox;
        const y = sy(v) - oy;
        const length = Math.hypot(x, y);
        if (length < 2) return;
        let nx = -y / length;
        let ny = x / length;
        if (nx * (sx(other) - ox) + ny * (sy(other) - oy) > 0) {
          nx = -nx;
          ny = -ny;
        }
        const px = sx(v) + (x / length) * 11 + nx * 12;
        const py = sy(v) + (y / length) * 11 + ny * 12;
        const fontSize = Math.round(Math.min(18, Math.max(12, s * 0.42)));
        ctx.fillStyle = paint(colors.vector);
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'right';
        ctx.font = `600 ${fontSize}px ${colors.textFont}`;
        ctx.fillText('b', px + 1, py);
        ctx.textAlign = 'left';
        ctx.font = `600 ${Math.round(fontSize * 0.68)}px ${colors.textFont}`;
        ctx.fillText(index, px + 2, py + fontSize * 0.3);
      }
    }

    return {
      get period() {
        return timeline.end + REST + FADE;
      },
      get still() {
        return timeline.end; // the reduced basis, next to the starting one
      },
      next() {
        plan = makePlan();
        timeline = schedule(plan);
        fadeIn = true;
      },
      moving: (t) => (fadeIn && t < FADE) || (t > HOLD && t < timeline.end) || t > timeline.end + REST,
      draw(ctx, css, t, colors) {
        const shown = Math.min(fadeIn ? clamp(t / FADE) : 1, 1 - clamp((t - timeline.end - REST) / FADE));
        draw(ctx, css, colors, basisAt(timeline, t), t >= HOLD, shown);
      },
    };
  }

  /* Multivariate quadratics: oil and vinegar ---------------------------------- */

  // A random oil-and-vinegar quadratic form in N variables over F_Q, as its
  // symmetric matrix. In the secret basis the matrix is F = [[A, B], [Bᵀ, 0]]:
  // the form has no term in two oil variables (and no square of one), so the
  // bottom-right OIL x OIL block is zero. The public matrix is P = Tᵀ F T for the
  // change of basis T = [[I, S], [0, I]], which hides the block. The figure shows
  // P, then undoes T one oil variable at a time, starting from the last, so the
  // zeros grow from the corner. Zero entries are points, the others tiles whose
  // tone shows their value.
  function matrixScene() {
    const N = 12; // variables: the matrix is N x N
    const OIL = 5; // the last OIL variables are oil, the first VIN are vinegar
    const VIN = N - OIL;
    const Q = 31; // entries lie in the field F_Q; Q is odd, so the form has a symmetric matrix
    const GRID = 0.76; // matrix width, as a fraction of the figure
    const CELL = GRID / N;
    const EDGE = (1 - GRID) / 2;
    const TILE = 0.52; // tile width, as a fraction of a cell
    const STEP = 1350; // ms per oil variable
    const LEAD = 250; // ms from highlighting a row and column to the first entry changing
    const STAGGER = 32; // ms between neighbouring entries changing
    const FLIP = 420; // ms for one entry to change
    const GROW = 900; // ms for the entries to grow in, or to shrink back to points
    const ONE = 450; // ms for a single entry to grow or shrink
    const REST = 4000; // ms to show the block of zeros
    const FADE = 450; // ms for its outline to fade in or out

    const START = 300; // the entries grow in
    const REVEAL = START + GROW + 500; // the first change of basis
    const REVEALED = REVEAL + OIL * STEP;
    const SHRINK = REVEALED + REST;
    const END = SHRINK + GROW + 600;

    const mod = (a) => ((a % Q) + Q) % Q;

    function makeKey() {
      const random = () => Math.floor(Math.random() * Q);
      const F = new Array(N * N).fill(0);
      for (let i = 0; i < VIN; i += 1) {
        for (let j = i; j < N; j += 1) {
          const x = random();
          F[i * N + j] = x;
          F[j * N + i] = x;
        }
      }
      const S = Array.from({ length: OIL }, () => Array.from({ length: VIN }, random)); // S[j]: column j
      let M = F;
      for (let j = 0; j < OIL; j += 1) M = substitute(M, VIN + j, S[j], 1);
      const P = M;
      const steps = [];
      for (let j = OIL - 1; j >= 0; j -= 1) {
        const before = M;
        M = substitute(M, VIN + j, S[j], -1);
        steps.push({ index: VIN + j, before, after: M });
      }
      return { P, F, steps };
    }

    // Replaces the basis vector e_c by e_c + sign·(u, 0), where u has VIN entries.
    // The matrix becomes Eᵀ M E with E = I + sign·u e_cᵀ, so only row c and
    // column c change.
    function substitute(M, c, u, sign) {
      const out = M.slice();
      for (let r = 0; r < N; r += 1) {
        let s = 0;
        for (let i = 0; i < VIN; i += 1) s += M[r * N + i] * u[i];
        out[r * N + c] = mod(M[r * N + c] + sign * s);
      }
      const mid = out.slice();
      for (let k = 0; k < N; k += 1) {
        let s = 0;
        for (let i = 0; i < VIN; i += 1) s += u[i] * mid[i * N + k];
        out[c * N + k] = mod(mid[c * N + k] + sign * s);
      }
      return out;
    }

    // The state of every entry at time t: its value, and how far it has grown
    // from a point (0) into a tile (1); also the highlighted row and column.
    function stateAt(key, t) {
      const values = key.P.slice();
      const pulse = new Float64Array(N * N).fill(1);
      let band = null;
      for (let s = 0; s < key.steps.length; s += 1) {
        const t0 = REVEAL + s * STEP;
        if (t < t0) break;
        const { index: x, before, after } = key.steps[s];
        const reach = Math.max(x, N - 1 - x);
        const done = t0 + LEAD + reach * STAGGER + FLIP;
        const alpha = Math.min(clamp((t - t0) / 200), 1 - clamp((t - done) / 250));
        if (alpha > 0) band = { index: x, alpha };
        for (let j = 0; j < N; j += 1) {
          // The entries of row x and column x change in a wave that starts on the diagonal.
          const start = t0 + LEAD + Math.abs(j - x) * STAGGER;
          for (const k of j === x ? [x * N + x] : [x * N + j, j * N + x]) {
            if (t < start) continue;
            if (t >= start + FLIP || before[k] === after[k]) {
              values[k] = after[k];
              pulse[k] = 1;
            } else {
              // Each changing entry shrinks to a point and grows again with its new value.
              const f = (t - start) / FLIP;
              values[k] = f < 0.5 ? before[k] : after[k];
              pulse[k] = f < 0.5 ? 1 - ease(2 * f) : ease(2 * f - 1);
            }
          }
        }
      }
      const grow = new Float64Array(N * N);
      for (let k = 0; k < N * N; k += 1) {
        if (values[k] === 0) continue;
        // Entries grow in, and shrink out, in a wave from the top left corner.
        const delay = (((k % N) + Math.floor(k / N)) / (2 * N - 2)) * (GROW - ONE);
        const growIn = ease((t - START - delay) / ONE);
        const shrinkOut = 1 - ease((t - SHRINK - delay) / ONE);
        grow[k] = Math.min(growIn, shrinkOut) * pulse[k];
      }
      const outline = Math.min(clamp((t - REVEALED) / FADE), 1 - clamp((t - SHRINK) / FADE));
      return { values, grow, band, outline };
    }

    // A square of half-width h with corner radius rc; a circle when rc = h.
    function squircle(ctx, x, y, h, rc) {
      ctx.beginPath();
      ctx.moveTo(x, y - h);
      ctx.arcTo(x + h, y - h, x + h, y + h, rc);
      ctx.arcTo(x + h, y + h, x - h, y + h, rc);
      ctx.arcTo(x - h, y + h, x - h, y - h, rc);
      ctx.arcTo(x - h, y - h, x + h, y - h, rc);
      ctx.closePath();
    }

    let key = makeKey();

    return {
      period: END,
      still: REVEALED + FADE,
      next() {
        key = makeKey();
      },
      moving: (t) => (t > START && t < REVEALED + FADE) || (t > SHRINK && t < SHRINK + GROW),
      draw(ctx, css, t, colors) {
        const state = stateAt(key, t);
        const cell = CELL * css;
        const edge = EDGE * css;
        const r = Math.max(1.25, css * 0.004);
        const half = (cell * TILE) / 2;
        const round = Math.min(3, half * 0.3);
        const point = paint(colors.point);
        const full = colors.tiles.map((c) => paint(c)); // tiles at full size, by tone
        const tone = (value) => Math.floor(((value - 1) * 3) / (Q - 1)); // index into colors.tiles

        if (state.band) {
          const x = edge + state.band.index * cell;
          ctx.fillStyle = paint(colors.band, state.band.alpha);
          ctx.fillRect(edge, x, GRID * css, cell);
          ctx.fillRect(x, edge, cell, x - edge);
          ctx.fillRect(x, x + cell, cell, edge + GRID * css - x - cell);
        }

        for (let k = 0; k < N * N; k += 1) {
          const x = edge + ((k % N) + 0.5) * cell;
          const y = edge + (Math.floor(k / N) + 0.5) * cell;
          const g = state.grow[k];
          if (g < 0.002) {
            ctx.fillStyle = point;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }
          const h = lerp(r, half, g);
          const i = tone(state.values[k]);
          ctx.fillStyle = g > 0.998 ? full[i] : paint(mix(colors.point, colors.tiles[i], g));
          squircle(ctx, x, y, h, lerp(h, round, g));
          ctx.fill();
        }

        // A dashed outline around the block of zeros.
        if (state.outline > 0) {
          const from = edge + VIN * cell;
          const to = edge + GRID * css;
          ctx.save();
          ctx.globalAlpha = state.outline;
          ctx.strokeStyle = paint(colors.ghost);
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 5]);
          ctx.strokeRect(from + 1.5, from + 1.5, to - from - 3, to - from - 3);
          ctx.restore();
        }
      },
    };
  }

  /* Hash functions: a Merkle tree --------------------------------------------- */

  // As in hash-based signatures: each leaf stands for a one-time key, each node
  // for the hash of its two children, and the root is the public key. A leaf
  // signs: the nodes beside its path (the authentication path) light up, then the
  // path is hashed up to the root.
  function treeScene() {
    const DEPTH = 4; // 16 leaves
    const TOP = 0.15;
    const BOTTOM = 0.83;
    const SIDE = 0.07;
    const pos = (d, i) => [SIDE + ((i + 0.5) / 2 ** d) * (1 - 2 * SIDE), TOP + (d / DEPTH) * (BOTTOM - TOP)];
    let leaf = Math.floor(Math.random() * 2 ** DEPTH);
    const SIBLINGS = 400; // ms: the authentication path appears, from the leaf up
    const HASH = 1300; // ms: the path is hashed, one level every LEVEL ms
    const LEVEL = 380;
    const ROOT = HASH + DEPTH * LEVEL;
    const OUT = 4900; // ms: the highlights fade
    return {
      period: 6000,
      still: ROOT + 700,
      next() {
        leaf = (leaf + 1 + Math.floor(Math.random() * (2 ** DEPTH - 1))) % 2 ** DEPTH;
      },
      moving: (t) => t < ROOT + 700 || (t > OUT && t < OUT + 600),
      draw(ctx, css, t, colors) {
        const fade = 1 - clamp((t - OUT) / 600);
        const P = (d, i) => pos(d, i).map((v) => v * css);
        const leafSize = Math.min(9, ((1 - 2 * SIDE) / 2 ** DEPTH) * css * 0.62);
        const r = Math.max(1.6, css * 0.009);

        // The tree.
        ctx.strokeStyle = paint(colors.ghost, 0.55);
        ctx.lineWidth = 1;
        for (let d = 1; d <= DEPTH; d += 1) {
          for (let i = 0; i < 2 ** d; i += 1) {
            const [x0, y0] = P(d, i);
            const [x1, y1] = P(d - 1, i >> 1);
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
          }
        }
        for (let d = 0; d < DEPTH; d += 1) {
          for (let i = 0; i < 2 ** d; i += 1) {
            const [x, y] = P(d, i);
            ctx.fillStyle = paint(colors.point);
            ctx.beginPath();
            ctx.arc(x, y, d === 0 ? r * 1.8 : r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        for (let i = 0; i < 2 ** DEPTH; i += 1) {
          const [x, y] = P(DEPTH, i);
          ctx.fillStyle = paint(colors.tiles[0]);
          ctx.fillRect(x - leafSize / 2, y - leafSize / 2, leafSize, leafSize);
        }

        // The signing leaf.
        const on = ease(t / 400) * fade;
        const [lx, ly] = P(DEPTH, leaf);
        const grow = leafSize * (1 + 0.25 * on);
        ctx.fillStyle = paint(colors.tiles[2], on);
        ctx.fillRect(lx - grow / 2, ly - grow / 2, grow, grow);

        // The authentication path: the sibling of each node on the way up.
        for (let d = DEPTH; d >= 1; d -= 1) {
          const shown = ease((t - SIBLINGS - (DEPTH - d) * 160) / 250) * fade;
          if (shown <= 0) continue;
          const [x, y] = P(d, (leaf >> (DEPTH - d)) ^ 1);
          ctx.strokeStyle = paint(colors.fill, 2 * shown);
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(x, y, d === DEPTH ? leafSize * 0.9 : r * 3, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Hashing up the path, one level at a time, to the root.
        ctx.strokeStyle = paint(colors.vector, fade);
        ctx.fillStyle = paint(colors.vector, fade);
        ctx.lineWidth = 1.75;
        ctx.lineCap = 'round';
        for (let d = DEPTH; d >= 1; d -= 1) {
          const e = ease((t - HASH - (DEPTH - d) * LEVEL) / (LEVEL * 0.8));
          if (e <= 0 || fade <= 0) break;
          const [x0, y0] = P(d, leaf >> (DEPTH - d));
          const [x1, y1] = P(d - 1, leaf >> (DEPTH - d + 1));
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(lerp(x0, x1, e), lerp(y0, y1, e));
          ctx.stroke();
          if (e >= 1) {
            ctx.beginPath();
            ctx.arc(x1, y1, d === 1 ? r * 1.8 : r * 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // The root matches the public key: a ring that widens and fades.
        const pulse = clamp((t - ROOT) / 700);
        if (pulse > 0 && pulse < 1) {
          const [x, y] = P(0, 0);
          ctx.strokeStyle = paint(colors.vector, (1 - pulse) * fade);
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(x, y, r * (2 + 6 * ease(pulse)), 0, Math.PI * 2);
          ctx.stroke();
        }
      },
    };
  }
})();
