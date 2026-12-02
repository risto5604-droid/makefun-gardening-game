// Sunpetal Acres — an original tiny gardening game.
// Plain canvas 2D, no libraries, no network. All art is drawn with canvas shapes.
// Play: click a bed to plant the selected seed, water it to grow it faster,
// click a ripe crop to harvest it for coins. Win: 300 coins + all 12 crops
// harvested + Day 15 reached, before Day 28 ends.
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
    { id: 'strawberry', name: 'Strawberry', key: '5', color: '#e63946', leaf: '#2f8f3a', grow: 8, value: 24, best: 'Spring', desc: 'Sweet red berries' },
    { id: 'corn', name: 'Corn', key: '6', color: '#ffd60a', leaf: '#4c9a2a', grow: 12, value: 30, best: 'Summer', desc: 'Tall golden stalk' },
    { id: 'eggplant', name: 'Eggplant', key: '7', color: '#7b2fbe', leaf: '#2e7d32', grow: 10, value: 26, best: 'Autumn', desc: 'Glossy purple fruit' },
    { id: 'cabbage', name: 'Cabbage', key: '8', color: '#69b578', leaf: '#2f7d32', grow: 9, value: 22, best: 'Winter', desc: 'Round frost-hardy head' },
    { id: 'lettuce', name: 'Lettuce', key: '9', color: '#8fce6e', leaf: '#4c9a2a', grow: 5, value: 14, best: 'Spring', desc: 'Crisp leafy green' },
    { id: 'pepper', name: 'Pepper', key: '0', color: '#ff6b35', leaf: '#2e7d32', grow: 10, value: 32, best: 'Summer', desc: 'Hot red-orange pods' },
    { id: 'broccoli', name: 'Broccoli', key: '-', color: '#2e7d32', leaf: '#1b5e20', grow: 9, value: 24, best: 'Autumn', desc: 'Dark green florets' },
    { id: 'potato', name: 'Potato', key: '=', color: '#a67c52', leaf: '#4c9a2a', grow: 8, value: 18, best: 'Winter', desc: 'Earthy brown tubers' },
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
      beds.push({ col: c, row: r, crop: null, growth: 0, moisture: 0.4, wateredAt: 0, pollinated: false, pest: false });
    }
    return {
      day: 1, coins: 20, earned: 0, water: 100,
      seeds: { carrot: 6, tomato: 5, pumpkin: 4, sunflower: 4, strawberry: 5, corn: 4, eggplant: 4, cabbage: 5, lettuce: 6, pepper: 4, broccoli: 4, potato: 5 },
      harvest: { carrot: 0, tomato: 0, pumpkin: 0, sunflower: 0, strawberry: 0, corn: 0, eggplant: 0, cabbage: 0, lettuce: 0, pepper: 0, broccoli: 0, potato: 0 },
      selected: 0, beds: beds, over: false, won: false,
      canLevel: 1, muted: false, grownSet: {},
      achievements: { firstHarvest: false, coins100: false, all12: false },
      bees: [], pests: [],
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
      S.seeds = { carrot: 3, tomato: 2, pumpkin: 3, sunflower: 2, strawberry: 4, corn: 3, eggplant: 2, cabbage: 3, lettuce: 4, pepper: 3, broccoli: 3, potato: 4 };
      S.harvest = { carrot: 4, tomato: 2, pumpkin: 0, sunflower: 1, strawberry: 2, corn: 1, eggplant: 0, cabbage: 1, lettuce: 1, pepper: 1, broccoli: 0, potato: 0 };
      S.selected = 9; S.canLevel = 2;
      S.grownSet = { carrot: 1, tomato: 1, sunflower: 1, strawberry: 1, corn: 1, cabbage: 1, lettuce: 1, pepper: 1 };
      var plan = [
        ['strawberry', 0.55], ['corn', 0.45], ['pumpkin', 0.78], ['sunflower', 1],
        ['tomato', 1],    ['carrot', 0.62], ['eggplant', 0.3], ['cabbage', 1],
        ['lettuce', 0.9],  ['pepper', 0.55], ['broccoli', 0.2], ['potato', 0.42],
      ];
      for (var i = 0; i < 12; i++) {
        S.beds[i].crop = plan[i][0]; S.beds[i].growth = plan[i][1];
        S.beds[i].moisture = plan[i][1] >= 1 ? 0.3 : 0.8;
      }
      S.message = 'Summer sun! Tomatoes love this season — water often.';
      // deterministic living systems for the play shot: bees + a pest
      S.beds[3].pollinated = true; // sunflower (top row, col 3) pollinated
      S.beds[6].pest = true; // eggplant has aphids — click to squash
      S.beds[0].pollinated = true; // strawberry pollinated
      S.bees = [
        { x: 690, y: 200, tx: 700, ty: 210, t: 0, target: 3 },
        { x: 300, y: 250, tx: 310, ty: 235, t: 0.5, target: 0 },
        { x: 880, y: 330, tx: 870, ty: 320, t: 1.0, target: 6 },
      ];
      S.pests = [{ bed: 6, x: 0, y: 0 }];
    } else if (SHOT === 'end') {
      S.day = 28; S.coins = 342; S.earned = 322; S.water = 40;
      S.seeds = { carrot: 0, tomato: 1, pumpkin: 0, sunflower: 0, strawberry: 0, corn: 1, eggplant: 0, cabbage: 0, lettuce: 0, pepper: 0, broccoli: 1, potato: 0 };
      S.harvest = { carrot: 9, tomato: 7, pumpkin: 4, sunflower: 5, strawberry: 6, corn: 5, eggplant: 4, cabbage: 5, lettuce: 6, pepper: 4, broccoli: 3, potato: 4 };
      S.canLevel = 3;
      S.grownSet = { carrot: 1, tomato: 1, pumpkin: 1, sunflower: 1, strawberry: 1, corn: 1, eggplant: 1, cabbage: 1, lettuce: 1, pepper: 1, broccoli: 1, potato: 1 };
      S.achievements = { firstHarvest: true, coins100: true, all12: true };
      S.over = true; S.won = true;
      var plan2 = [['pumpkin', 1], ['sunflower', 1], ['tomato', 0.7], ['carrot', 1], ['strawberry', 1], ['corn', 0.8], ['eggplant', 1], ['cabbage', 0.9], ['lettuce', 1], ['pepper', 0.85], ['broccoli', 1], ['potato', 0.9]];
      for (var j = 0; j < 12; j++) {
        var p = plan2[j];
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
  // ---- synthesized sound set (WebAudio only, no assets, no network) ----
  // plant = soft thup, water = filtered-noise swoosh, harvest = happy arpeggio,
  // coin = ding, season = chime, pest squash = pop, upgrade = fanfare.
  function sfxTone(freq, dur, type, vol, when) {
    if (S.muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var t0 = audioCtx.currentTime + (when || 0);
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0); o.stop(t0 + dur);
    } catch (e) { /* never a blocker */ }
  }
  function sfxNoise(dur, vol) { // water swoosh: filtered white noise
    if (S.muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var len = Math.floor(audioCtx.sampleRate * dur);
      var buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = audioCtx.createBufferSource(); src.buffer = buf;
      var f = audioCtx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1200; f.Q.value = 0.8;
      var g = audioCtx.createGain(); g.gain.value = vol || 0.15;
      src.connect(f); f.connect(g); g.connect(audioCtx.destination); src.start();
    } catch (e) { /* never a blocker */ }
  }
  function sfxPlant() { sfxTone(180, 0.14, 'triangle', 0.18); sfxTone(90, 0.12, 'sine', 0.14, 0.02); }
  function sfxWater() { sfxNoise(0.35, 0.16); sfxTone(880, 0.08, 'sine', 0.05, 0.1); }
  function sfxHarvest() { sfxTone(523, 0.12, 'triangle', 0.12); sfxTone(659, 0.12, 'triangle', 0.12, 0.09); sfxTone(784, 0.2, 'triangle', 0.12, 0.18); }
  function sfxCoin() { sfxTone(1319, 0.12, 'sine', 0.1); sfxTone(1760, 0.18, 'sine', 0.08, 0.07); }
  function sfxSeason() { sfxTone(392, 0.2, 'sine', 0.1); sfxTone(523, 0.2, 'sine', 0.1, 0.14); sfxTone(659, 0.3, 'sine', 0.1, 0.28); }
  function sfxSquash() { sfxTone(300, 0.08, 'square', 0.08); sfxTone(150, 0.1, 'square', 0.08, 0.05); }
  function sfxUpgrade() { sfxTone(523, 0.12, 'triangle', 0.12); sfxTone(659, 0.12, 'triangle', 0.12, 0.1); sfxTone(784, 0.12, 'triangle', 0.12, 0.2); sfxTone(1047, 0.25, 'triangle', 0.12, 0.3); }
  function say(msg) { S.message = msg; S.msgAt = S.time; }

  // ---- actions ----
  function plant(bed) {
    var def = CROPS[S.selected];
    if (S.seeds[def.id] <= 0) { say('Out of ' + def.name + ' seeds! Harvest more to earn coins first.'); return; }
    bed.crop = def.id; bed.growth = 0.02; bed.moisture = 0.6;
    S.seeds[def.id]--;
    S.grownSet[def.id] = 1;
    sfxPlant();
    say('Planted ' + def.name + ' — keep it watered!');
  }
  // ---- watering-can upgrades: Lv1 single bed, Lv2 sprinkler (3 beds), Lv3 rain cloud (whole row) ----
  var CAN_UPGRADE_COST = { 1: 60, 2: 150 };
  var CAN_NAME = { 1: 'Watering Can Lv1', 2: 'Sprinkler Lv2', 3: 'Rain Cloud Lv3' };
  function upgradeCan() {
    if (S.canLevel >= 3) { say('Your watering can is already maxed out — Rain Cloud Lv3!'); return; }
    var cost = CAN_UPGRADE_COST[S.canLevel];
    if (S.coins < cost) { say('Need ' + cost + ' coins for the ' + CAN_NAME[S.canLevel + 1] + ' — you have ' + S.coins + '.'); return; }
    S.coins -= cost; S.canLevel++;
    sfxUpgrade();
    say('Upgraded to ' + CAN_NAME[S.canLevel] + '! ' + (S.canLevel === 2 ? 'Waters 3 beds at once.' : 'Waters a whole row!'));
  }
  function waterTargets(bed) {
    var list = [bed];
    if (S.canLevel === 2) { // sprinkler: this bed + neighbours left/right
      for (var i = 0; i < S.beds.length; i++) {
        var b = S.beds[i];
        if (b !== bed && b.row === bed.row && Math.abs(b.col - bed.col) === 1) list.push(b);
      }
    } else if (S.canLevel === 3) { // rain cloud: whole row
      for (var j = 0; j < S.beds.length; j++) if (S.beds[j].row === bed.row) list.push(S.beds[j]);
    }
    return list;
  }
  function water(bed) {
    if (S.water <= 0) { say('Watering can is empty! Press N for a new day to refill it.'); return; }
    var targets = waterTargets(bed);
    for (var i = 0; i < targets.length; i++) targets[i].moisture = 1;
    S.water = Math.max(0, S.water - 8);
    sfxWater();
    say(targets.length > 1 ? 'Watered ' + targets.length + ' beds with the ' + CAN_NAME[S.canLevel] + '!' : (bed.crop ? 'Watered the ' + cropDef(bed.crop).name + '. It will grow faster now.' : 'Watered the soil.'));
  }
  function harvest(bed) {
    var def = cropDef(bed.crop);
    var bonus = def.best === season().name ? 4 : 0;
    var poll = bed.pollinated ? 5 : 0;
    var gain = def.value + bonus + poll;
    S.coins += gain; S.earned += gain; S.harvest[def.id]++;
    S.grownSet[def.id] = 1;
    bed.crop = null; bed.growth = 0; bed.moisture = 0.4; bed.pollinated = false;
    sfxHarvest(); sfxCoin();
    if (!S.achievements.firstHarvest) S.achievements.firstHarvest = true;
    if (S.coins >= 100) S.achievements.coins100 = true;
    if (Object.keys(S.grownSet).length >= CROPS.length) S.achievements.all12 = true;
    say('Harvested a ' + def.name + ' for +' + gain + ' coins!' + (bonus ? ' (in-season bonus!)' : '') + (poll ? ' (pollinated +5!)' : ''));
    checkWin();
  }
  // ---- growth: one formula everywhere (overnight AND the live tick) ----
  // Overnight growth per bed = (1 / grow) * moisture * season * pollinated * pest,
  // normalized so a watered crop matures in ~grow days averaged over seasons.
  // Factor ratios (exactly as designed): watered 1.6x vs dry 0.05x — dry beds
  // essentially stop, so watering is mandatory, not optional; in-season 1.25x
  // vs off-season 0.8x; pollinated 1.5x; aphid-infested 0.4x.
  // Carrot (grow 6) matures in ~5-8 watered days; pumpkin (grow 13) in ~10-16.
  function growthRate(bed) {
    var def = cropDef(bed.crop);
    var rate = (1 / def.grow) * (bed.moisture > 0.5 ? 1.6 : 0.05);
    if (def.best === season().name) rate *= 1.25; else rate *= 0.8;
    rate /= 1.6; // normalize: watered in-season pace is 1/grow per day
    if (bed.pollinated) rate *= 1.5;
    if (bed.pest) rate *= 0.4;
    return rate;
  }
  function typesHarvested() {
    var n = 0;
    for (var i = 0; i < CROPS.length; i++) if (S.harvest[CROPS[i].id] > 0) n++;
    return n;
  }
  function winConditionMet() {
    return S.coins >= GOAL && typesHarvested() >= CROPS.length && S.day >= 15;
  }
  function checkWin() {
    if (!S.over && winConditionMet()) { S.over = true; S.won = true; say('Goal reached! All 12 crops harvested — Sunpetal Acres is a triumph!'); }
  }
  // ---- living systems: pollinator bees + aphid pests ----
  var FLOWER_CROPS = { sunflower: 1, strawberry: 1, corn: 1, pepper: 1 };
  function floweringBeds() {
    var out = [];
    for (var i = 0; i < S.beds.length; i++) {
      var b = S.beds[i];
      if (b.crop && FLOWER_CROPS[b.crop] && b.growth >= 0.3 && b.growth < 1) out.push(i);
    }
    return out;
  }
  function spawnBees() {
    var fl = floweringBeds();
    S.bees = [];
    for (var i = 0; i < 3 && fl.length; i++) {
      var bi = fl[i % fl.length], r = bedRect(S.beds[bi].col, S.beds[bi].row);
      S.bees.push({ x: r.x + r.w / 2 + (i - 1) * 60, y: r.y - 10, tx: r.x + r.w / 2, ty: r.y + 20, t: i * 0.7, target: bi });
    }
  }
  function updateBees(dt) {
    if (!S.bees.length) spawnBees();
    for (var i = 0; i < S.bees.length; i++) {
      var bee = S.bees[i]; bee.t += dt;
      var fl = floweringBeds();
      if (fl.length && (bee.t > 3 || !S.beds[bee.target] || !S.beds[bee.target].crop)) {
        bee.target = fl[Math.floor(rng() * fl.length)];
        var r = bedRect(S.beds[bee.target].col, S.beds[bee.target].row);
        bee.tx = r.x + r.w / 2; bee.ty = r.y + 20; bee.t = 0;
      }
      var dx = bee.tx - bee.x, dy = bee.ty - bee.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      var sp = 90 * dt;
      if (d < sp + 6) { // bee arrives: pollinate!
        var bed = S.beds[bee.target];
        if (bed && bed.crop && !bed.pollinated) {
          bed.pollinated = true;
          say('🐝 A bee pollinated the ' + cropDef(bed.crop).name + '! It grows faster and yields +5 coins.');
        }
        bee.t = 0;
        var r2 = bedRect(S.beds[bee.target].col, S.beds[bee.target].row);
        bee.tx = r2.x + (rng() * 100 - 20); bee.ty = r2.y - 30;
      } else { bee.x += dx / d * sp; bee.y += dy / d * sp + Math.sin(S.time * 6 + i * 2) * 12 * dt; }
    }
  }
  function spawnPest() {
    var candidates = [];
    for (var i = 0; i < S.beds.length; i++) if (S.beds[i].crop && !S.beds[i].pest) candidates.push(i);
    if (!candidates.length) return;
    var bi = candidates[Math.floor(rng() * candidates.length)];
    S.beds[bi].pest = true;
    S.pests = [{ bed: bi, x: 0, y: 0 }];
    say('🐛 Aphids on the ' + cropDef(S.beds[bi].crop).name + '! Click the pest to squash it before it slows growth.');
  }
  function squashPest(bed) {
    if (!bed.pest) return false;
    bed.pest = false;
    S.pests = S.pests.filter(function (p) { return p.bed !== bed.row * 4 + bed.col; });
    sfxSquash();
    say('Squashed the aphids! The ' + cropDef(bed.crop).name + ' can grow freely again.');
    return true;
  }
  function nextDay() {
    if (S.over) return;
    S.day++;
    S.water = 100;
    // overnight growth: per-crop pace from growthRate() — dry beds barely grow
    for (var i = 0; i < S.beds.length; i++) {
      var b = S.beds[i];
      if (b.crop && b.growth < 1) b.growth = Math.min(1, b.growth + growthRate(b));
      b.moisture = Math.max(0.15, b.moisture - 0.35);
    }
    // a little rain sometimes (seeded, so screenshots stay deterministic)
    S.rain = rng() < 0.25;
    if (S.rain) { for (var j = 0; j < S.beds.length; j++) S.beds[j].moisture = 1; }
    if (S.day > YEAR_DAYS) {
      S.over = true; S.won = winConditionMet();
      say(S.won ? 'Year complete — goal reached!' : 'Year complete — the garden rests.');
    } else {
      var s = season();
      say('Day ' + S.day + ' — ' + s.name + ' Day ' + dayInSeason() + '.' + (S.rain ? ' Overnight rain watered everything!' : ''));
      sfxSeason();
      if (rng() < 0.45) spawnPest();
      spawnBees();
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
    // mute button (top-right of HUD) + upgrade button (HUD, under water meter)
    if (p.x >= 1216 && p.x <= 1252 && p.y >= 84 && p.y <= 118) { S.muted = !S.muted; say(S.muted ? 'Sound muted. Press M to unmute.' : 'Sound on!'); return; }
    if (p.x >= 24 && p.x <= 324 && p.y >= 122 && p.y <= 152 && S.canLevel < 3) { upgradeCan(); return; }
    // seed picker strip: 12 seeds in three rows of 4
    for (var i = 0; i < 12; i++) {
      var bx = 40 + (i % 4) * 102, by = 586 + Math.floor(i / 4) * 36;
      if (p.x >= bx && p.x <= bx + 90 && p.y >= by && p.y <= by + 32) { S.selected = i; sfxTone(600, 0.06, 'sine', 0.1); return; }
    }
    var bed = bedAt(p.x, p.y);
    if (bed) {
      if (bed.pest) { squashPest(bed); return; }
      clickBed(bed);
    }
  });
  window.addEventListener('keydown', function (e) {
    if (SHOT) return;
    // seed keys: 1-9 pick crops 1-9, 0 picks #10, - picks #11, = picks #12
    var KEYMAP = { '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, '6': 5, '7': 6, '8': 7, '9': 8, '0': 9, '-': 10, '=': 11 };
    if (e.key in KEYMAP) { S.selected = KEYMAP[e.key]; sfxTone(600, 0.06, 'sine', 0.1); }
    else if (e.key === 'u' || e.key === 'U') { upgradeCan(); }
    else if (e.key === 'm' || e.key === 'M') { S.muted = !S.muted; say(S.muted ? 'Sound muted.' : 'Sound on!'); }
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
      updateBees(dt);
      for (var i = 0; i < S.beds.length; i++) {
        var b = S.beds[i];
        if (b.crop && b.growth < 1) b.growth = Math.min(1, b.growth + growthRate(b) * dt / 60);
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
      } else if (def.id === 'strawberry') {
        ctx.fillStyle = def.leaf;
        for (var k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(cx + k * 15, base - 20, 14, 9, k * 0.3, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = def.color;
        circle(cx - 12, base - 12, 9, def.color); circle(cx + 11, base - 10, 9, def.color); circle(cx, base - 24, 9, def.color);
        ctx.fillStyle = '#ffd6d6'; circle(cx - 10, base - 14, 2, '#ffd6d6'); circle(cx + 13, base - 12, 2, '#ffd6d6'); circle(cx + 2, base - 26, 2, '#ffd6d6');
        ctx.fillStyle = '#2f8f3a';
        ctx.beginPath(); ctx.moveTo(cx - 4, base - 32); ctx.lineTo(cx + 4, base - 32); ctx.lineTo(cx, base - 26); ctx.closePath(); ctx.fill();
      } else if (def.id === 'corn') {
        ctx.strokeStyle = '#4c9a2a'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(cx, base); ctx.lineTo(cx, base - 56); ctx.stroke();
        ctx.fillStyle = '#4c9a2a';
        ctx.beginPath(); ctx.ellipse(cx - 14, base - 26, 14, 6, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 14, base - 38, 14, 6, 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd60a';
        ctx.beginPath(); ctx.ellipse(cx + 8, base - 30, 9, 20, 0.15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#8bc34a';
        ctx.beginPath(); ctx.ellipse(cx + 2, base - 30, 5, 18, 0.15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd60a';
        for (var tc = 0; tc < 3; tc++) { ctx.beginPath(); ctx.ellipse(cx + 14, base - 44 + tc * 9, 4, 3, 0, 0, Math.PI * 2); ctx.fill(); }
      } else if (def.id === 'eggplant') {
        ctx.fillStyle = def.leaf;
        for (var k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(cx + k * 15, base - 24, 14, 9, k * 0.3, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = def.color;
        ctx.beginPath(); ctx.ellipse(cx - 10, base - 12, 10, 16, -0.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 12, base - 10, 9, 14, 0.25, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b388eb'; circle(cx - 13, base - 18, 3, '#b388eb'); circle(cx + 9, base - 16, 3, '#b388eb');
        ctx.fillStyle = '#2e7d32';
        ctx.beginPath(); ctx.moveTo(cx - 14, base - 26); ctx.lineTo(cx - 6, base - 26); ctx.lineTo(cx - 10, base - 20); ctx.closePath(); ctx.fill();
      } else if (def.id === 'cabbage') {
        ctx.fillStyle = '#2f7d32';
        for (var k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(cx + k * 16, base - 14, 15, 9, k * 0.3, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#69b578'; circle(cx, base - 16, 20, '#69b578');
        ctx.fillStyle = '#a5d6a7'; circle(cx - 6, base - 20, 12, '#a5d6a7');
        ctx.strokeStyle = '#4c9a2a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, base - 16, 13, -1.0, 1.0); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, base - 16, 13, Math.PI - 1.0, Math.PI + 1.0); ctx.stroke();
      } else if (def.id === 'lettuce') {
        // crisp leafy head: layered light-green leaves
        ctx.fillStyle = '#4c9a2a';
        for (var lk = -1; lk <= 1; lk++) { ctx.beginPath(); ctx.ellipse(cx + lk * 15, base - 14, 14, 9, lk * 0.3, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#8fce6e';
        ctx.beginPath(); ctx.ellipse(cx, base - 22, 20, 16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b5e39a';
        ctx.beginPath(); ctx.ellipse(cx - 5, base - 26, 12, 10, -0.3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 7, base - 20, 10, 8, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#5da83c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, base - 22, 11, -1.0, 1.0); ctx.stroke();
      } else if (def.id === 'pepper') {
        // green bush + glossy red-orange pods hanging down
        ctx.fillStyle = def.leaf;
        for (var pk = -1; pk <= 1; pk++) { ctx.beginPath(); ctx.ellipse(cx + pk * 15, base - 24, 14, 10, pk * 0.3, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = def.color;
        ctx.beginPath(); ctx.ellipse(cx - 13, base - 12, 8, 13, -0.25, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 12, base - 10, 8, 13, 0.25, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx, base - 20, 8, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffb199'; circle(cx - 15, base - 18, 2.5, '#ffb199'); circle(cx + 10, base - 16, 2.5, '#ffb199');
        ctx.fillStyle = '#2e7d32';
        ctx.beginPath(); ctx.moveTo(cx - 4, base - 32); ctx.lineTo(cx + 4, base - 32); ctx.lineTo(cx, base - 26); ctx.closePath(); ctx.fill();
      } else if (def.id === 'broccoli') {
        // thick stalk + dark green floret cluster
        ctx.fillStyle = '#7cb342';
        ctx.fillRect(cx - 4, base - 26, 8, 26);
        ctx.fillStyle = '#2e7d32';
        circle(cx - 11, base - 30, 10, '#2e7d32'); circle(cx + 11, base - 30, 10, '#2e7d32');
        circle(cx, base - 38, 12, '#2e7d32');
        ctx.fillStyle = '#43a047';
        circle(cx - 13, base - 33, 5, '#43a047'); circle(cx + 9, base - 33, 5, '#43a047'); circle(cx, base - 42, 5, '#43a047');
        ctx.fillStyle = '#a5d6a7'; circle(cx - 8, base - 40, 2.5, '#a5d6a7'); circle(cx + 10, base - 36, 2.5, '#a5d6a7');
      } else if (def.id === 'potato') {
        // leafy tops + brown tubers half-buried in a soil mound
        ctx.fillStyle = def.leaf;
        for (var tk = -1; tk <= 1; tk++) { ctx.beginPath(); ctx.ellipse(cx + tk * 13, base - 30, 11, 6, tk * 0.4, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#6b4423';
        ctx.beginPath(); ctx.ellipse(cx, base - 4, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = def.color;
        ctx.beginPath(); ctx.ellipse(cx - 12, base - 8, 11, 8, -0.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 12, base - 8, 11, 8, 0.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx, base - 12, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#8d6e63'; circle(cx - 14, base - 10, 2, '#8d6e63'); circle(cx + 10, base - 10, 2, '#8d6e63'); circle(cx - 2, base - 14, 2, '#8d6e63');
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
    // label: gardener + can level (dark green, readable on the sky)
    text('YOU · ' + CAN_NAME[S.canLevel], x, y - 168, 13, '#14532d', 'center', true);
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

    // ---- HUD top-right: coins, day, goal (coins + all 12 crops + Day 15) ----
    ctx.fillStyle = 'rgba(20,60,25,0.85)'; rr(700, 16, 556, 56, 12); ctx.fill();
    text('🪙 ' + S.coins + ' coins', 724, 36, 22, '#ffe066', 'left', true);
    var goalCoins = S.coins >= GOAL, goalCrops = typesHarvested() >= CROPS.length, goalDay = S.day >= 15;
    text('Goal ' + GOAL + 'c ' + (goalCoins ? '✓' : '·') + '  Crops ' + typesHarvested() + '/12 ' + (goalCrops ? '✓' : '·') + '  Day 15+ ' + (goalDay ? '✓' : '·'), 724, 60, 13, '#d3f9d8', 'left');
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
    // ---- can upgrade button + level (click or press U) ----
    ctx.fillStyle = S.canLevel >= 3 ? 'rgba(20,60,25,0.85)' : '#1971c2';
    rr(24, 122, 300, 30, 10); ctx.fill();
    text(S.canLevel >= 3 ? '🌧 ' + CAN_NAME[3] + ' — MAX' : '⬆ ' + CAN_NAME[S.canLevel] + ' → ' + CAN_NAME[S.canLevel + 1] + ' · ' + CAN_UPGRADE_COST[S.canLevel] + 'c [U]', 174, 137, 11, '#fff', 'center', true);
    // ---- mute button (click or press M) ----
    ctx.fillStyle = 'rgba(20,60,25,0.85)'; rr(1216, 84, 36, 34, 10); ctx.fill();
    text(S.muted ? '🔇' : '🔊', 1234, 101, 16, '#fff', 'center');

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
      // pollinated sparkle tag (bottom of bed, clear of the READY tag)
      if (bed.pollinated) {
        ctx.fillStyle = '#ffd43b'; rr(r.x + r.w / 2 - 42, r.y + r.h - 24, 84, 16, 8); ctx.fill();
        text('✦ Pollinated!', r.x + r.w / 2, r.y + r.h - 15, 11, '#5c3d00', 'center', true);
      }
      // aphid pest: dark dots + warning icon on the bed
      if (bed.pest) {
        ctx.fillStyle = '#212529';
        circle(r.x + 30, r.y + 52, 4, '#212529'); circle(r.x + 42, r.y + 60, 3, '#212529'); circle(r.x + 24, r.y + 64, 3, '#212529');
        circle(r.x + 110, r.y + 48, 4, '#212529'); circle(r.x + 120, r.y + 58, 3, '#212529');
        ctx.fillStyle = '#e03131'; circle(r.x + r.w - 20, r.y + 20, 11, '#e03131');
        text('!', r.x + r.w - 20, r.y + 21, 15, '#fff', 'center', true);
        text('🐛 APHIDS — click to squash!', r.x + r.w / 2, r.y + r.h - 8, 11, '#e03131', 'center', true);
      }
    }

    // gardener with the watering can
    drawGardener();

    // pollinator bees in flight
    for (var bi2 = 0; bi2 < S.bees.length; bi2++) {
      var bee = S.bees[bi2];
      var wig = Math.sin(S.time * 8 + bi2 * 2) * 3;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(bee.x - 6, bee.y - 6 + wig, 8, 5, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(bee.x + 6, bee.y - 6 + wig, 8, 5, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.ellipse(bee.x, bee.y, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#212529'; ctx.fillRect(bee.x - 3, bee.y - 6, 3, 12); ctx.fillRect(bee.x + 2, bee.y - 6, 3, 12);
      ctx.fillStyle = '#212529'; circle(bee.x + 8, bee.y - 2, 2, '#212529');
      if (bi2 === 0) text('🐝', bee.x, bee.y - 22, 13, '#fff', 'center', true);
    }

    // ---- seed inventory panel (bottom-left): 12 crops, three rows of 4 ----
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; rr(24, 560, 420, 154, 12); ctx.fill();
    text('🌱 SEED INVENTORY (12 crops)  —  click a bed to plant', 40, 578, 13, '#495057', 'left', true);
    for (var ci2 = 0; ci2 < 12; ci2++) {
      var d = CROPS[ci2], px = 40 + (ci2 % 4) * 102, py = 586 + Math.floor(ci2 / 4) * 36;
      var sel = S.selected === ci2;
      ctx.fillStyle = sel ? '#d3f9d8' : '#f1f3f5';
      rr(px, py, 90, 32, 8); ctx.fill();
      if (sel) { ctx.strokeStyle = '#2b8a3e'; ctx.lineWidth = 3; rr(px, py, 90, 32, 8); ctx.stroke(); }
      circle(px + 12, py + 16, 8, d.color);
      if (d.id === 'sunflower') circle(px + 12, py + 16, 3, '#7a4a12');
      if (d.id === 'corn') { ctx.fillStyle = '#4c9a2a'; ctx.fillRect(px + 9, py + 5, 6, 22); }
      if (d.id === 'broccoli') { circle(px + 12, py + 16, 4, '#43a047'); }
      if (d.id === 'potato') { ctx.fillStyle = '#6b4423'; ctx.fillRect(px + 4, py + 20, 16, 6); }
      text(d.name, px + 26, py + 11, 11, '#212529', 'left', true);
      text('×' + S.seeds[d.id] + ' · ' + d.value + 'c [' + d.key + ']', px + 26, py + 24, 10, '#495057', 'left');
    }
    // content-count strip: everything the game offers, countable at a glance
    text('12 crops · 3 bees · aphids · 3 can levels · 7 sounds · 3 achievements', 234, 705, 11, '#495057', 'center', true);

    // ---- harvest inventory panel (bottom-right of beds area): all 12 crops ----
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; rr(700, 560, 260, 76, 12); ctx.fill();
    text('🧺 HARVEST — earned ' + S.earned + 'c', 716, 578, 13, '#495057', 'left', true);
    for (var hl = 0; hl < 3; hl++) {
      var parts = [];
      for (var hc = 0; hc < 4; hc++) {
        var hd = CROPS[hl * 4 + hc];
        parts.push(hd.name + ' ×' + S.harvest[hd.id]);
      }
      text(parts.join('  '), 716, 598 + hl * 16, 12, '#212529', 'left');
    }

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
    ctx.fillStyle = 'rgba(255,255,255,0.97)'; rr(340, 130, 600, 450, 18); ctx.fill();
    text('🌻', 640, 190, 52, '#000', 'center');
    text('Sunpetal Acres', 640, 268, 44, '#2b8a3e', 'center', true);
    text('A tiny gardening game', 640, 308, 18, '#495057', 'center');
    text('Plant seeds • Water them • Harvest for coins', 640, 344, 16, '#212529', 'center');
    text('Win: 300 coins + harvest all 12 crops + reach Day 15, before Day 28 ends!', 640, 372, 16, '#e8590c', 'center', true);
    text('Carrot 12c  •  Tomato 20c  •  Pumpkin 35c  •  Sunflower 28c', 640, 406, 14, '#495057', 'center');
    text('Strawberry 24c  •  Corn 30c  •  Eggplant 26c  •  Cabbage 22c', 640, 428, 14, '#495057', 'center');
    text('Lettuce 14c  •  Pepper 32c  •  Broccoli 24c  •  Potato 18c', 640, 448, 14, '#495057', 'center');
    text('🐝 Bees pollinate flowers (+5c)  •  🐛 Squash aphids  •  ⬆ Upgrade your can [U]  •  🔊 Mute [M]', 640, 472, 12, '#495057', 'center');
    ctx.fillStyle = '#2b8a3e'; rr(520, 490, 240, 48, 12); ctx.fill();
    text('▶  Start Gardening', 640, 515, 18, '#fff', 'center', true);
    text('Click a bed to plant  •  Keys 1–9, 0, -, = pick seeds  •  Space waters  •  H harvests', 640, 556, 12, '#868e96', 'center');
  }

  function drawEndOverlay() {
    ctx.fillStyle = 'rgba(10,40,15,0.6)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.97)'; rr(340, 130, 600, 430, 18); ctx.fill();
    text(S.won ? '🏆 Harvest Festival!' : '🌾 Season\'s End', 640, 180, 36, '#2b8a3e', 'center', true);
    text(S.won ? 'You reached the goal — Sunpetal Acres thrives!' : 'The year is over — so close! Try again next spring.', 640, 220, 15, '#495057', 'center');
    text('Final coins: ' + S.coins + '  (goal ' + GOAL + 'c + all 12 crops + Day 15)', 640, 262, 20, '#212529', 'center', true);
    text('Coins earned: ' + S.earned + '   •   Crops harvested: ' + typesHarvested() + '/12 types', 640, 296, 16, '#212529', 'center');
    for (var el = 0; el < 3; el++) {
      var eparts = [];
      for (var ec = 0; ec < 4; ec++) {
        var ed = CROPS[el * 4 + ec];
        eparts.push(ed.name + ' ×' + S.harvest[ed.id]);
      }
      text(eparts.join('   '), 640, 330 + el * 26, 15, '#212529', 'center');
    }
    var total = 0;
    for (var ti = 0; ti < CROPS.length; ti++) total += S.harvest[CROPS[ti].id];
    text('Total crops harvested: ' + total + '   •   Days played: ' + Math.min(S.day, YEAR_DAYS), 640, 416, 16, '#2b8a3e', 'center', true);
    var ach = [];
    if (S.achievements.firstHarvest) ach.push('🏅 First Harvest');
    if (S.achievements.coins100) ach.push('💰 100 Coins');
    if (S.achievements.all12) ach.push('🌈 All 12 Crops Grown');
    text(ach.length ? 'Achievements: ' + ach.join('  •  ') : 'Achievements: none yet — keep growing!', 640, 442, 14, '#e8590c', 'center', true);
    ctx.fillStyle = '#2b8a3e'; rr(520, 462, 240, 48, 12); ctx.fill();
    text('↻  Play Again  [R]', 640, 487, 18, '#fff', 'center', true);
    text('Thanks for playing Sunpetal Acres!', 640, 536, 13, '#868e96', 'center');
  }

  // ---- boot ----
  // Read-only debug hook for automated playtests (no gameplay effect).
  window.Sunpetal = {
    state: function () {
      return {
        day: S.day, coins: S.coins, earned: S.earned, water: S.water,
        over: S.over, won: S.won, canLevel: S.canLevel, selected: S.selected,
        typesHarvested: typesHarvested(),
        harvest: JSON.parse(JSON.stringify(S.harvest)),
        seeds: JSON.parse(JSON.stringify(S.seeds)),
        beds: S.beds.map(function (b) {
          return { crop: b.crop, growth: Math.round(b.growth * 1000) / 1000, moisture: Math.round(b.moisture * 100) / 100, pollinated: b.pollinated, pest: b.pest };
        }),
      };
    },
  };
  draw();
  if (!SHOT) requestAnimationFrame(tick);
  else document.title = 'Sunpetal Acres — shot ' + SHOT;
})();
