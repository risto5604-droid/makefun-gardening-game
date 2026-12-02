// Sunpetal Acres — an original tiny gardening game.
// Plain canvas 2D, no libraries, no network. All art is drawn with canvas shapes.
// Play: click a bed to plant the selected seed, water it to grow it faster,
// click a ripe crop to harvest it for coins. Reach 300 coins before Day 28 ends.
(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 1280, H = 720;

  // ---- query params: ?shot=start|play|end&seed=1 (deterministic screenshots) ----
  var params = new URLSearchParams(window.location.search);
  var SHOT = params.get('shot') || '';
  var SEED = parseInt(params.get('seed') || '7', 10) || 7;

  // ---- tiny seeded RNG (mulberry32) so screenshots are deterministic ----
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rng = mulberry32(SEED);

  // ---- crop catalogue ----
  var CROPS = [
    { id: 'carrot',    name: 'Carrot',    key: '1', color: '#ff7f2a', leaf: '#3fae4a', grow: 6,  value: 12, best: 'Spring', desc: 'Quick & hardy' },
    { id: 'tomato',    name: 'Tomato',    key: '2', color: '#e33e2b', leaf: '#2f8f3a', grow: 9,  value: 20, best: 'Summer', desc: 'Loves the sun' },
    { id: 'pumpkin',   name: 'Pumpkin',   key: '3', color: '#ff8c1a', leaf: '#2e7d32', grow: 13, value: 35, best: 'Autumn', desc: 'Big & slow' },
    { id: 'sunflower', name: 'Sunflower', key: '4', color: '#ffc93c', leaf: '#3d8b40', grow: 11, value: 28, best: 'Summer', desc: 'Tall & bright' },
  ];
  var SEASONS = [
    { name: 'Spring', color: '#7ed07a', skyTop: '#8fd8ff', skyBot: '#dff5d8', ground: '#6fbf5a' },
    { name: 'Summer', color: '#ffd94d', skyTop: '#5ec2ff', skyBot: '#fff3c4', ground: '#79c94f' },
    { name: 'Autumn', color: '#ff9e4d', skyTop: '#a8c8ee', skyBot: '#ffe3b3', ground: '#a8a04b' },
    { name: 'Winter', color: '#a8d8ff', skyTop: '#b9cfe8', skyBot: '#eef4fb', ground: '#8fae7a' },
  ];
  var GOAL = 300, YEAR_DAYS = 28, DAYS_PER_SEASON = 7;

  // ---- garden beds: 4 columns x 3 rows ----
  var BED_W = 148, BED_H = 104, BED_GAP_X = 26, BED_GAP_Y = 22;
  var BED_X0 = 84, BED_Y0 = 158;
  function bedRect(col, row) {
    return { x: BED_X0 + col * (BED_W + BED_GAP_X), y: BED_Y0 + row * (BED_H + BED_GAP_Y), w: BED_W, h: BED_H };
  }

  // ---- game state ----
  function freshState() {
    var beds = [];
    for (var r = 0; r < 3; r++) for (var c = 0; c < 4; c++) {
      beds.push({ col: c, row: r, crop: null, growth: 0, moisture: 0.4, wateredAt: 0 });
    }
    return {
      day: 1, coins: 20, earned: 0, water: 100,
      seeds: { carrot: 6, tomato: 5, pumpkin: 4, sunflower: 4 },
      harvest: { carrot: 0, tomato: 0, pumpkin: 0, sunflower: 0 },
      selected: 0, beds: beds, over: false, won: false,
      message: 'Welcome to Sunpetal Acres! Plant a seed to begin.',
      msgAt: 0, time: 0, rain: false,
    };
  }
  var S = freshState();

  function seasonIndex() { return Math.min(3, Math.floor((S.day - 1) / DAYS_PER_SEASON)); }
  function season() { return SEASONS[seasonIndex()]; }
  function dayInSeason() { return ((S.day - 1) % DAYS_PER_SEASON) + 1; }
  function cropDef(id) { for (var i = 0; i < CROPS.length; i++) if (CROPS[i].id === id) return CROPS[i]; return null; }
  function stageOf(bed) {
    if (!bed.crop) return -1;
    if (bed.growth >= 1) return 3;
    return Math.min(2, Math.floor(bed.growth * 3));
  }
  function isReady(bed) { return bed.crop && bed.growth >= 1; }

  // ---- deterministic screenshot presets ----
  function applyShotPreset() {
    if (SHOT === 'play') {
      S.day = 9; S.coins = 86; S.earned = 66; S.water = 72;
      S.seeds = { carrot: 3, tomato: 2, pumpkin: 3, sunflower: 2 };
      S.harvest = { carrot: 4, tomato: 2, pumpkin: 0, sunflower: 1 };
      S.selected = 1;
      var plan = [
        ['carrot', 0.12], ['tomato', 0.45], ['pumpkin', 0.78], ['sunflower', 1],
        ['tomato', 1],    ['carrot', 0.62], ['sunflower', 0.3], ['pumpkin', 1],
        ['carrot', 0.9],  ['sunflower', 0.55], ['tomato', 0.2], ['pumpkin', 0.42],
      ];
      for (var i = 0; i < 12; i++) {
        S.beds[i].crop = plan[i][0]; S.beds[i].growth = plan[i][1];
        S.beds[i].moisture = plan[i][1] >= 1 ? 0.3 : 0.8;
      }
      S.message = 'Summer sun! Tomatoes love this season — water often.';
    } else if (SHOT === 'end') {
      S.day = 28; S.coins = 342; S.earned = 322; S.water = 40;
      S.seeds = { carrot: 0, tomato: 1, pumpkin: 0, sunflower: 0 };
      S.harvest = { carrot: 9, tomato: 7, pumpkin: 4, sunflower: 5 };
      S.over = true; S.won = true;
      var plan2 = [['pumpkin', 1], ['sunflower', 1], ['tomato', 0.7], ['carrot', 1]];
      for (var j = 0; j < 12; j++) {
        var p = plan2[j % 4];
        S.beds[j].crop = p[0]; S.beds[j].growth = p[1]; S.beds[j].moisture = 0.5;
      }
      S.message = 'Harvest festival! The year is done.';
    } else if (SHOT === 'start') {
      S.day = 1; S.coins = 20; S.earned = 0;
      var plan3 = [['carrot', 0.25], ['tomato', 0.5], null, ['sunflower', 0.15]];
      for (var k = 0; k < 12; k++) {
        var q = plan3[k % 4];
        if (q) { S.beds[k].crop = q[0]; S.beds[k].growth = q[1]; S.beds[k].moisture = 0.7; }
      }
      S.message = 'Spring has come to Sunpetal Acres.';
    }
  }
  applyShotPreset();

  // ---- tiny synth sounds (WebAudio, no files) ----
  var audioCtx = null;
  function blip(freq, dur, type) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.12, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (e) { /* audio is a bonus, never a blocker */ }
  }
  function say(msg) { S.message = msg; S.msgAt = S.time; }

  // ---- actions ----
  function plant(bed) {
    var def = CROPS[S.selected];
    if (S.seeds[def.id] <= 0) { say('Out of ' + def.name + ' seeds! Harvest more to earn coins first.'); return; }
    bed.crop = def.id; bed.growth = 0.02; bed.moisture = 0.6;
    S.seeds[def.id]--;
    blip(520, 0.12, 'triangle');
    say('Planted ' + def.name + ' — keep it watered!');
  }
  function water(bed) {
    if (S.water <= 0) { say('Watering can is empty! Press N for a new day to refill it.'); return; }
    bed.moisture = 1; S.water = Math.max(0, S.water - 8);
    blip(880, 0.08, 'sine'); setTimeout(function () { blip(660, 0.08, 'sine'); }, 70);
    say(bed.crop ? 'Watered the ' + cropDef(bed.crop).name + '. It will grow faster now.' : 'Watered the soil.');
  }
  function harvest(bed) {
    var def = cropDef(bed.crop);
    var bonus = def.best === season().name ? 4 : 0;
    var gain = def.value + bonus;
    S.coins += gain; S.earned += gain; S.harvest[def.id]++;
    bed.crop = null; bed.growth = 0; bed.moisture = 0.4;
    blip(740, 0.1, 'triangle'); setTimeout(function () { blip(990, 0.14, 'triangle'); }, 90);
    say('Harvested a ' + def.name + ' for +' + gain + ' coins!' + (bonus ? ' (in-season bonus!)' : ''));
    checkWin();
  }
  function checkWin() {
    if (!S.over && S.coins >= GOAL) { S.over = true; S.won = true; say('Goal reached! Sunpetal Acres is a triumph!'); }
  }
  function nextDay() {
    if (S.over) return;
    S.day++;
    S.water = 100;
    // overnight growth: watered beds grow, dry beds barely do
    for (var i = 0; i < S.beds.length; i++) {
      var b = S.beds[i];
      if (b.crop && b.growth < 1) {
        var rate = 0.22 * (b.moisture > 0.5 ? 1.6 : 0.7);
        if (cropDef(b.crop).best === season().name) rate *= 1.25;
        b.growth = Math.min(1, b.growth + rate);
      }
      b.moisture = Math.max(0.15, b.moisture - 0.35);
    }
    // a little rain sometimes (seeded, so screenshots stay deterministic)
    S.rain = rng() < 0.25;
    if (S.rain) { for (var j = 0; j < S.beds.length; j++) S.beds[j].moisture = 1; }
    if (S.day > YEAR_DAYS) {
      S.over = true; S.won = S.coins >= GOAL;
      say(S.won ? 'Year complete — goal reached!' : 'Year complete — the garden rests.');
    } else {
      var s = season();
      say('Day ' + S.day + ' — ' + s.name + ' Day ' + dayInSeason() + '.' + (S.rain ? ' Overnight rain watered everything!' : ''));
      blip(440, 0.15, 'sine');
    }
  }
  function bedAt(mx, my) {
    for (var i = 0; i < S.beds.length; i++) {
      var r = bedRect(S.beds[i].col, S.beds[i].row);
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) return S.beds[i];
    }
    return null;
  }
  function clickBed(bed) {
    if (S.over) { say('The year is over — press R to start a fresh year.'); return; }
    if (!bed.crop) plant(bed);
    else if (isReady(bed)) harvest(bed);
    else water(bed);
  }

  // ---- input: mouse + keyboard ----
  var mouse = { x: 0, y: 0 };
  function canvasPos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  canvas.addEventListener('mousemove', function (e) { mouse = canvasPos(e); });
  canvas.addEventListener('click', function (e) {
    var p = canvasPos(e); mouse = p;
    if (SHOT) return; // screenshot mode is a still render
    // Next Day button
    if (p.x >= 1060 && p.x <= 1240 && p.y >= 640 && p.y <= 686) { nextDay(); return; }
    // seed picker strip
    for (var i = 0; i < 4; i++) {
      var bx = 84 + i * 108;
      if (p.x >= bx && p.x <= bx + 96 && p.y >= 640 && p.y <= 686) { S.selected = i; blip(600, 0.06, 'sine'); return; }
    }
    var bed = bedAt(p.x, p.y);
    if (bed) clickBed(bed);
  });
  window.addEventListener('keydown', function (e) {
    if (SHOT) return;
    if (e.key >= '1' && e.key <= '4') { S.selected = parseInt(e.key, 10) - 1; blip(600, 0.06, 'sine'); }
    else if (e.key === ' ') { e.preventDefault(); var b = bedAt(mouse.x, mouse.y) || S.beds[0]; if (!b.crop) plant(b); else if (!isReady(b)) water(b); else harvest(b); }
    else if (e.key === 'h' || e.key === 'H') { for (var i = 0; i < S.beds.length; i++) if (isReady(S.beds[i])) harvest(S.beds[i]); }
    else if (e.key === 'n' || e.key === 'N') { nextDay(); }
    else if (e.key === 'r' || e.key === 'R') { if (S.over) { S = freshState(); say('A fresh year begins! Plant a seed to begin.'); } }
  });

  // ---- live growth tick (paused in screenshot mode) ----
  var last = 0;
  function tick(ts) {
    var dt = Math.min(0.1, (ts - last) / 1000 || 0);
    last = ts;
    if (!SHOT && !S.over) {
      S.time += dt;
      for (var i = 0; i < S.beds.length; i++) {
        var b = S.beds[i];
        if (b.crop && b.growth < 1) {
          var rate = dt / (cropDef(b.crop).grow * 10) * (b.moisture > 0.5 ? 1.8 : 0.7);
          if (cropDef(b.crop).best === season().name) rate *= 1.3;
          b.growth = Math.min(1, b.growth + rate);
        }
        b.moisture = Math.max(0.1, b.moisture - dt * 0.004);
      }
    }
    draw();
    if (!SHOT) requestAnimationFrame(tick);
  }

  // ---- drawing helpers ----
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(str, x, y, size, color, align, bold) {
    ctx.fillStyle = color || '#fff';
    ctx.font = (bold ? 'bold ' : '') + size + 'px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }
  function circle(x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

  // ---- crop sprites: 4 distinct stages per crop ----
  function drawCrop(bed, r) {
    var def = cropDef(bed.crop);
    var cx = r.x + r.w / 2, base = r.y + r.h - 14;
    var st = stageOf(bed);
    ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 2;
    if (st === 0) {
      // seed: two tiny leaves poking out of the soil
      ctx.fillStyle = def.leaf;
      ctx.beginPath(); ctx.ellipse(cx - 6, base - 6, 7, 4, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 6, base - 6, 7, 4, 0.5, 0, Math.PI * 2); ctx.fill();
      circle(cx, base - 2, 3, '#7a5230');
    } else if (st === 1) {
      // sprout: small green shoot
      ctx.strokeStyle = def.leaf; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx, base); ctx.quadraticCurveTo(cx - 4, base - 16, cx - 10, base - 24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, base); ctx.quadraticCurveTo(cx + 4, base - 16, cx + 10, base - 24); ctx.stroke();
      ctx.fillStyle = def.leaf;
      ctx.beginPath(); ctx.ellipse(cx - 11, base - 26, 9, 5, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 11, base - 26, 9, 5, 0.6, 0, Math.PI * 2); ctx.fill();
    } else if (st === 2) {
      // growing: bushy leaves, small fruit forming
      ctx.fillStyle = def.leaf;
      for (var i = -1; i <= 1; i++) { ctx.beginPath(); ctx.ellipse(cx + i * 14, base - 18, 13, 9, i * 0.3, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = def.color;
      if (def.id === 'sunflower') { circle(cx, base - 34, 10, '#ffc93c'); circle(cx, base - 34, 5, '#7a4a12'); }
      else if (def.id === 'pumpkin') { circle(cx, base - 8, 11, def.color); }
      else { circle(cx - 8, base - 12, 6, def.color); circle(cx + 9, base - 10, 6, def.color); }
    } else {
      // ready: full plant + big ripe produce + sparkle
      if (def.id === 'carrot') {
        ctx.fillStyle = def.leaf;
        for (var k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(cx + k * 12, base - 34, 10, 16, k * 0.35, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = def.color;
        ctx.beginPath(); ctx.moveTo(cx - 12, base - 18); ctx.lineTo(cx + 12, base - 18); ctx.lineTo(cx, base + 2); ctx.closePath(); ctx.fill();
      } else if (def.id === 'tomato') {
        ctx.fillStyle = def.leaf;
        for (var k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(cx + k * 16, base - 22, 15, 10, k * 0.3, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = def.color;
        circle(cx - 12, base - 14, 10, def.color); circle(cx + 11, base - 12, 10, def.color); circle(cx, base - 26, 10, def.color);
        circle(cx - 10, base - 16, 3, '#ff8a75'); circle(cx + 13, base - 14, 3, '#ff8a75');
      } else if (def.id === 'pumpkin') {
        ctx.fillStyle = def.leaf;
        ctx.beginPath(); ctx.ellipse(cx - 18, base - 14, 16, 9, -0.3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 18, base - 14, 16, 9, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = def.color; circle(cx, base - 12, 22, def.color);
        ctx.strokeStyle = '#d96a00'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, base - 12, 14, -1.2, 1.2); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, base - 12, 14, Math.PI - 1.2, Math.PI + 1.2); ctx.stroke();
      } else { // sunflower
        ctx.strokeStyle = '#3d8b40'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(cx, base); ctx.lineTo(cx, base - 52); ctx.stroke();
        ctx.fillStyle = def.leaf;
        ctx.beginPath(); ctx.ellipse(cx - 12, base - 22, 12, 6, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 12, base - 34, 12, 6, 0.5, 0, Math.PI * 2); ctx.fill();
        for (var p = 0; p < 12; p++) {
          var a = (p / 12) * Math.PI * 2;
          ctx.fillStyle = '#ffc93c';
          ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * 15, base - 58 + Math.sin(a) * 15, 8, 4, a, 0, Math.PI * 2); ctx.fill();
        }
        circle(cx, base - 58, 11, '#7a4a12');
      }
      // ready sparkle + "READY" tag
      ctx.fillStyle = '#fff';
      var tw = 0.6 + 0.4 * Math.sin(S.time * 4 + bed.col + bed.row);
      ctx.globalAlpha = 0.5 + 0.5 * tw;
      ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#1c5c22';
      rr(r.x + r.w / 2 - 34, r.y + 4, 68, 18, 9); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText('READY!', r.x + r.w / 2, r.y + 14);
      ctx.globalAlpha = 1;
    }
  }

  // ---- the gardener, watering can in hand ----
  function drawGardener() {
    var x = 1000, y = 560; // feet position
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(x, y + 4, 46, 10, 0, 0, Math.PI * 2); ctx.fill();
    // legs
    ctx.fillStyle = '#3b5bdb';
    rr(x - 16, y - 52, 13, 52, 5); ctx.fill();
    rr(x + 4, y - 52, 13, 52, 5); ctx.fill();
    // boots
    ctx.fillStyle = '#6b4423'; rr(x - 18, y - 8, 16, 10, 4); ctx.fill(); rr(x + 2, y - 8, 16, 10, 4); ctx.fill();
    // body: green apron over shirt
    ctx.fillStyle = '#e8590c'; rr(x - 24, y - 108, 48, 60, 10); ctx.fill();
    ctx.fillStyle = '#2f9e44'; rr(x - 20, y - 96, 40, 48, 8); ctx.fill();
    // head + straw hat
    circle(x, y - 126, 17, '#ffcf9e');
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.ellipse(x, y - 138, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 140, 15, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#c98f2d'; rr(x - 15, y - 146, 30, 5, 2); ctx.fill();
    // eyes + smile
    ctx.fillStyle = '#222'; circle(x - 6, y - 128, 2, '#222'); circle(x + 6, y - 128, 2, '#222');
    ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y - 122, 6, 0.2, Math.PI - 0.2); ctx.stroke();
    // arm holding the watering can out front
    ctx.strokeStyle = '#e8590c'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 18, y - 96); ctx.lineTo(x + 52, y - 78); ctx.stroke();
    // WATERING CAN — galvanised blue-green, spout pouring
    var canX = x + 56, canY = y - 92;
    ctx.fillStyle = '#4dabf7';
    rr(canX, canY, 44, 30, 6); ctx.fill();
    ctx.fillStyle = '#339af0'; rr(canX + 6, canY - 8, 20, 10, 4); ctx.fill();
    ctx.strokeStyle = '#1971c2'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(canX + 44, canY + 8); ctx.lineTo(canX + 66, canY + 22); ctx.stroke();
    ctx.fillStyle = '#1971c2'; circle(canX + 68, canY + 24, 5, '#1971c2');
    ctx.strokeStyle = '#1971c2'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(canX + 4, canY + 6, 12, Math.PI * 0.6, Math.PI * 1.5); ctx.stroke();
    // water drops from the spout
    ctx.fillStyle = '#74c0fc';
    var dropY = ((S.time * 90) % 46);
    circle(canX + 68, canY + 32 + dropY, 3, '#74c0fc');
    circle(canX + 64, canY + 32 + ((dropY + 20) % 46), 2.5, '#74c0fc');
    circle(canX + 72, canY + 32 + ((dropY + 34) % 46), 2, '#74c0fc');
    // label
    text('YOU', x, y - 168, 13, '#fff', 'center', true);
  }

  // ---- main draw ----
  function draw() {
    var s = season();
    // sky
    var sky = ctx.createLinearGradient(0, 0, 0, 420);
    sky.addColorStop(0, s.skyTop); sky.addColorStop(1, s.skyBot);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 420);
    // sun + clouds
    circle(1120, 74, 34, '#ffd94d');
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    var clouds = [[180, 70], [520, 52], [820, 96]];
    for (var ci = 0; ci < clouds.length; ci++) {
      var cxp = clouds[ci][0], cyp = clouds[ci][1];
      ctx.beginPath(); ctx.ellipse(cxp, cyp, 46, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cxp + 30, cyp + 6, 34, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cxp - 32, cyp + 6, 30, 12, 0, 0, Math.PI * 2); ctx.fill();
    }
    // ground + fence
    ctx.fillStyle = s.ground; ctx.fillRect(0, 420, W, 300);
    ctx.fillStyle = '#8d6e4a';
    ctx.fillRect(0, 128, W, 10); ctx.fillRect(0, 148, W, 6);
    for (var fx = 20; fx < W; fx += 90) ctx.fillRect(fx, 118, 10, 44);
    // flowers along the fence
    for (var fl = 0; fl < 14; fl++) {
      var fx2 = 40 + fl * 88, fy2 = 176 + (fl % 3) * 4;
      circle(fx2, fy2, 5, ['#ff6b9d', '#fff', '#ffd43b'][fl % 3]);
      circle(fx2, fy2, 2, '#e8590c');
    }
    // title ribbon
    ctx.fillStyle = 'rgba(20,60,25,0.85)'; rr(24, 16, 420, 56, 12); ctx.fill();
    text('🌻 Sunpetal Acres', 40, 36, 28, '#ffe066', 'left', true);
    text('Grow • Water • Harvest', 42, 60, 13, '#d3f9d8', 'left');

    // ---- HUD top-right: coins, day, goal ----
    ctx.fillStyle = 'rgba(20,60,25,0.85)'; rr(700, 16, 556, 56, 12); ctx.fill();
    text('🪙 ' + S.coins + ' coins', 724, 36, 22, '#ffe066', 'left', true);
    text('Goal ' + GOAL, 724, 60, 13, '#d3f9d8', 'left');
    ctx.fillStyle = '#1c3d24'; rr(880, 50, 150, 12, 6); ctx.fill();
    ctx.fillStyle = '#ffd43b'; rr(880, 50, 150 * Math.min(1, S.coins / GOAL), 12, 6); ctx.fill();
    text('Day ' + S.day + ' / ' + YEAR_DAYS, 1060, 36, 20, '#fff', 'left', true);
    text(S.won && S.over ? '🏆 Goal reached!' : (S.over ? 'Year over' : 'Keep growing!'), 1060, 60, 13, '#d3f9d8', 'left');

    // ---- season calendar strip ----
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; rr(460, 16, 224, 56, 12); ctx.fill();
    text('SEASONS', 472, 30, 11, '#495057', 'left', true);
    for (var si = 0; si < 4; si++) {
      var sx = 472 + si * 52, cur = si === seasonIndex();
      ctx.fillStyle = cur ? SEASONS[si].color : '#e9ecef';
      rr(sx, 38, 46, 26, 6); ctx.fill();
      if (cur) { ctx.strokeStyle = '#2b8a3e'; ctx.lineWidth = 3; rr(sx, 38, 46, 26, 6); ctx.stroke(); }
      text(SEASONS[si].name.slice(0, 3), sx + 23, 52, 11, cur ? '#1b4332' : '#868e96', 'center', cur);
    }
    // (season progress: the highlighted season box + Day counter above show progress)

    // ---- water meter ----
    ctx.fillStyle = 'rgba(20,60,25,0.85)'; rr(24, 84, 240, 34, 10); ctx.fill();
    text('💧 Water', 36, 101, 15, '#a5d8ff', 'left', true);
    ctx.fillStyle = '#123a5c'; rr(108, 92, 140, 16, 8); ctx.fill();
    ctx.fillStyle = '#4dabf7'; rr(108, 92, 140 * (S.water / 100), 16, 8); ctx.fill();

    // ---- beds ----
    for (var bi = 0; bi < S.beds.length; bi++) {
      var bed = S.beds[bi], r = bedRect(bed.col, bed.row);
      // soil
      ctx.fillStyle = bed.moisture > 0.6 ? '#6b4423' : '#8a5a33';
      rr(r.x, r.y, r.w, r.h, 10); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (var row = 0; row < 3; row++) { ctx.fillRect(r.x + 8, r.y + 18 + row * 30, r.w - 16, 5); }
      // hover highlight
      var hov = bedAt(mouse.x, mouse.y) === bed;
      if (hov && !SHOT) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; rr(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 12); ctx.stroke(); }
      // moisture drops icon
      if (bed.crop && bed.moisture < 0.35) { text('💧', r.x + r.w - 22, r.y + 16, 14, '#fff', 'center'); }
      if (bed.crop) drawCrop(bed, r);
      else { text('＋ plant', r.x + r.w / 2, r.y + r.h / 2, 15, 'rgba(255,255,255,0.55)', 'center'); }
    }

    // gardener with the watering can
    drawGardener();

    // ---- seed inventory panel (bottom-left) ----
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; rr(24, 560, 420, 116, 12); ctx.fill();
    text('🌱 SEED INVENTORY  —  click a bed to plant', 40, 578, 13, '#495057', 'left', true);
    for (var ci2 = 0; ci2 < 4; ci2++) {
      var d = CROPS[ci2], px = 40 + ci2 * 102;
      var sel = S.selected === ci2;
      ctx.fillStyle = sel ? '#d3f9d8' : '#f1f3f5';
      rr(px, 590, 90, 72, 10); ctx.fill();
      if (sel) { ctx.strokeStyle = '#2b8a3e'; ctx.lineWidth = 3; rr(px, 590, 90, 72, 10); ctx.stroke(); }
      circle(px + 45, 610, 10, d.color);
      if (d.id === 'sunflower') circle(px + 45, 610, 4, '#7a4a12');
      text(d.name, px + 45, 628, 12, '#212529', 'center', true);
      text('×' + S.seeds[d.id] + '  ·  ' + d.value + 'c', px + 45, 644, 11, '#495057', 'center');
      text('[' + d.key + '] best ' + d.best.slice(0, 3), px + 45, 658, 10, '#868e96', 'center');
    }

    // ---- harvest inventory panel (bottom-right of beds area) ----
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; rr(700, 560, 260, 76, 12); ctx.fill();
    text('🧺 HARVEST — earned ' + S.earned + 'c', 716, 578, 13, '#495057', 'left', true);
    text('Carrot ×' + S.harvest.carrot + '     Tomato ×' + S.harvest.tomato, 716, 602, 13, '#212529', 'left');
    text('Pumpkin ×' + S.harvest.pumpkin + '   Sunflower ×' + S.harvest.sunflower, 716, 624, 13, '#212529', 'left');

    // ---- message bar + Next Day button ----
    ctx.fillStyle = 'rgba(20,60,25,0.85)'; rr(460, 640, 580, 46, 10); ctx.fill();
    text('💬 ' + S.message, 476, 663, 14, '#fff', 'left');
    ctx.fillStyle = '#2b8a3e'; rr(1060, 640, 180, 46, 10); ctx.fill();
    text(S.over ? 'Year over' : 'Next Day  [N] ▶', 1150, 663, 16, '#fff', 'center', true);

    // ---- overlays ----
    if (SHOT === 'start') drawTitleOverlay();
    if (S.over) drawEndOverlay();
  }

  function drawTitleOverlay() {
    ctx.fillStyle = 'rgba(10,40,15,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.97)'; rr(340, 150, 600, 380, 18); ctx.fill();
    text('🌻', 640, 210, 52, '#000', 'center');
    text('Sunpetal Acres', 640, 268, 44, '#2b8a3e', 'center', true);
    text('A tiny gardening game', 640, 308, 18, '#495057', 'center');
    text('Plant seeds • Water them • Harvest for coins', 640, 344, 16, '#212529', 'center');
    text('Reach 300 coins before Day 28 ends!', 640, 372, 16, '#e8590c', 'center', true);
    text('Carrot 12c  •  Tomato 20c  •  Pumpkin 35c  •  Sunflower 28c', 640, 406, 14, '#495057', 'center');
    ctx.fillStyle = '#2b8a3e'; rr(520, 436, 240, 48, 12); ctx.fill();
    text('▶  Start Gardening', 640, 461, 18, '#fff', 'center', true);
    text('Click a bed to plant  •  Keys 1–4 pick seeds  •  Space waters  •  H harvests', 640, 508, 12, '#868e96', 'center');
  }

  function drawEndOverlay() {
    ctx.fillStyle = 'rgba(10,40,15,0.6)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.97)'; rr(340, 130, 600, 430, 18); ctx.fill();
    text(S.won ? '🏆 Harvest Festival!' : '🌾 Season\'s End', 640, 180, 36, '#2b8a3e', 'center', true);
    text(S.won ? 'You reached the goal — Sunpetal Acres thrives!' : 'The year is over — so close! Try again next spring.', 640, 220, 15, '#495057', 'center');
    text('Final coins: ' + S.coins + '  (goal ' + GOAL + ')', 640, 262, 20, '#212529', 'center', true);
    text('Coins earned: ' + S.earned, 640, 296, 16, '#212529', 'center');
    text('Harvested:  Carrot ×' + S.harvest.carrot + '   Tomato ×' + S.harvest.tomato, 640, 330, 16, '#212529', 'center');
    text('Pumpkin ×' + S.harvest.pumpkin + '   Sunflower ×' + S.harvest.sunflower, 640, 358, 16, '#212529', 'center');
    var total = S.harvest.carrot + S.harvest.tomato + S.harvest.pumpkin + S.harvest.sunflower;
    text('Total crops harvested: ' + total + '   •   Days played: ' + Math.min(S.day, YEAR_DAYS), 640, 392, 16, '#2b8a3e', 'center', true);
    ctx.fillStyle = '#2b8a3e'; rr(520, 430, 240, 48, 12); ctx.fill();
    text('↻  Play Again  [R]', 640, 455, 18, '#fff', 'center', true);
    text('Thanks for playing Sunpetal Acres!', 640, 516, 13, '#868e96', 'center');
  }

  // ---- boot ----
  draw();
  if (!SHOT) requestAnimationFrame(tick);
  else document.title = 'Sunpetal Acres — shot ' + SHOT;
})();
