{
'use strict';
const P = window.PRICES, SH = window.SHAPES;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rub = n => Math.round(n).toLocaleString('ru-RU') + ' ₽';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d) => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : d; };
const isDbl = f => P.doubles.includes(String(f)) || /^(gh|pd)/.test(f) || !!(SH[f] && SH[f].dbl);
const NM = f => SH[f] && SH[f].nm; // скульптурные и литые модели (по фото)
const FZ = f => !!(SH[f] && SH[f].fz); // фрезерные (ЧПУ) стелы по каталогу
const fzName = f => SH[f].fzn ? '3D-модель «' + SH[f].fzn + '»' : 'ЧПУ №' + SH[f].fz;
const fzPrice = f => { const v = (P.frez || {})[SH[f].fzp] || [0, 0]; return +(P.frezMode === 'opt' ? v[1] : v[0]) || 0; };
const nmTitle = f => (SH[f].cat === 'cast' ? 'Литьё' : 'Скульптурная') + ' «' + SH[f].nm + '»';
const isExF = f => /^p[dkm]?\d/.test(f);
const exName = f => f === 'p0' ? 'По примеру «С колонной»' : 'По примеру ' + (f[1] === 'k' ? 'к' : f[1] === 'm' ? 'м' : '') + f.replace(/\D/g, '');
const polys = f => SH[f].parts || [SH[f].pts];
const tracePolys = (x, f, fx, fy) => { x.beginPath(); for (const pp of polys(f)) { pp.forEach((p, i) => { const X = fx(p[0]), Y = fy(p[1]); i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.closePath(); } };
/* parametric stela forms: top profile × side profile */
const GEN_TOPS = [
  ['flat', 'Прямая', t => 1, 0], ['round', 'Скруглённые углы', t => 1 - 0.07 * (1 - Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, Math.abs(2 * t - 1) - 0.86) / 0.14, 2)))), 1],
  ['arch', 'Арка', t => 0.8 + 0.2 * Math.sqrt(Math.max(0, 1 - Math.pow(2 * t - 1, 2))), 1], ['seg', 'Пологая арка', t => 0.9 + 0.1 * Math.sqrt(Math.max(0, 1 - Math.pow(2 * t - 1, 2))), 1],
  ['concave', 'Вогнутый верх', t => 1 - 0.1 * Math.sin(Math.PI * t), 1], ['wave', 'Волна', t => 0.9 + 0.1 * Math.sin(2 * Math.PI * t), 2],
  ['wave2', 'Волна плавная', t => 0.88 + 0.12 * (0.5 - 0.5 * Math.cos(1.5 * Math.PI * t)), 2], ['slantL', 'Скос влево', t => 0.86 + 0.14 * t, 0.5], ['slantR', 'Скос вправо', t => 1 - 0.14 * t, 0.5],
  ['gable', 'Домик', t => 0.85 + 0.15 * (1 - Math.abs(2 * t - 1)), 0.5], ['stepL', 'Уступ слева', t => t < 0.38 ? 1 : 0.88, 0.5], ['stepR', 'Уступ справа', t => t > 0.62 ? 1 : 0.88, 0.5],
  ['steps', 'Ступени', t => t < 0.25 || t > 0.75 ? 0.86 : t < 0.4 || t > 0.6 ? 0.93 : 1, 1], ['shoulder', 'Плечики', t => t < 0.18 || t > 0.82 ? 0.9 : 0.9 + 0.1 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.5) / 0.32, 2))), 2],
  ['book', 'Двойная арка', t => 0.86 + 0.14 * Math.sqrt(Math.abs(Math.sin(2 * Math.PI * t))), 2], ['drop', 'Капля', t => 0.7 + 0.3 * Math.pow(1 - Math.abs(2 * t - 1), 0.6), 3],
  ['flame', 'Пламя', t => 0.72 + 0.28 * Math.pow(Math.max(0, 1 - Math.abs(2 * t - 1.3) / 1.3), 0.7), 3], ['heart', 'Сердце', t => { const u = t < 0.5 ? t * 2 : (1 - t) * 2; return 0.8 + 0.2 * Math.sqrt(Math.max(0, 1 - Math.pow(2 * u - 1, 2))) - (u > 0.97 ? 0.04 : 0); }, 3]
];
const GEN_SIDES = [['s', 'прямые бока', y => 0], ['t', 'сужение кверху', y => 0.07 * y], ['w', 'талия', y => 0.06 * Math.sin(Math.PI * y)]];
const GEN = {};
function genPts(topF, sideF) {
  const N = 40, L = [], R = [], top = [];
  for (let i = 0; i <= 12; i++) { const y = i / 12; L.push([sideF(y), y]); }
  for (let i = 12; i >= 0; i--) { const y = i / 12; R.push([1 - sideF(y), y]); }
  const xl = sideF(1), xr = 1 - sideF(1);
  for (let i = 0; i <= N; i++) { const t = i / N; top.push([xl + (xr - xl) * t, topF(t)]); }
  const yl = top[0][1], yr = top[N][1];
  const left = L.filter(p => p[1] < yl - 0.001).concat([[sideF(yl), yl]]), right = [[1 - sideF(yr), yr]].concat(R.filter(p => p[1] < yr - 0.001));
  const pts = left.concat(top.slice(1, N), right);
  const ys = pts.map(p => p[1]), mx = Math.max(...ys);
  return pts.map(p => [+(p[0]).toFixed(4), +(p[1] / mx).toFixed(4)]);
}
{
  let n = 0, hn = 0;
  for (const [tid, tn, tf, cx] of GEN_TOPS) for (const [sid, sn, sf] of GEN_SIDES) {
    if (['heart', 'drop', 'flame'].includes(tid) && sid === 'w') continue;
    n++; const id = 'g' + n; GEN[id] = {name:`${tn}, ${sn}`, cx}; SH[id] = {ar:0.5, pts:genPts(tf, sf), gen:1};
  }
  for (const [tid, tn, tf, cx] of GEN_TOPS.filter(t => ['flat', 'round', 'seg', 'wave', 'wave2', 'concave', 'shoulder', 'book', 'gable', 'steps'].includes(t[0]))) {
    const id = 'gh' + (++hn); GEN[id] = {name:`Горизонтальная: ${tn.toLowerCase()}`, cx}; SH[id] = {ar:2, pts:genPts(t => 0.7 + (tf(t) - 0.7) * 0.75 / 0.75 * 1, () => 0), gen:1};
  }
  if (SH['1112']) SH['1112'].plain = 1;
}
for (const k in window.CXN || {}) GEN[k] = {name:CXN[k], cx:0, cxo:1};
const genCut = f => GEN[f] ? (P.genCut || [0, 0, 0, 0])[Math.min(3, Math.round(GEN[f].cx))] : 0;
const svgForm = f => { const p = SH[f].pts, ar = isDbl(f) ? 2 : 0.5, W = 60 * (ar > 1 ? 1.6 : 0.8), Hh = W / ar; return `<svg viewBox="-4 -4 ${W + 8} ${Hh + 8}" xmlns="http://www.w3.org/2000/svg"><path d="M${p.map(q => (q[0] * W).toFixed(1) + ' ' + ((1 - q[1]) * Hh).toFixed(1)).join('L')}Z" fill="#1d1e21" stroke="#55585e" stroke-width="1"/></svg>`; };

const crossName = f => f === 'k0' ? 'Православный крест' : 'Крест ' + f.replace('k', 'к');
const isCross = f => /^k/.test(f) || f === '86';
const fRank = f => /^zs/.test(f) ? 5 : /^z/.test(f) ? 4 : /^g/.test(f) ? 3 : /^k/.test(f) ? 2 : /^p/.test(f) ? 1 : 0;
const FORMS = Object.keys(SH).sort((a, b) => (fRank(a) - fRank(b)) || (parseInt(a.replace(/\D/g, '')) - parseInt(b.replace(/\D/g, ''))));
const FB_H = 10, FB_PL = 8, FB_REST = 0, GR_CM = 40; // FB_REST — на сколько плита опирается на переднюю палку
// стандартные цветники под надгробную плиту: [длина цветника, ширина цветника, длина плиты, ширина плиты]
const FB_STD = [[80, 50, 80, 40], [100, 60, 100, 50], [120, 70, 120, 60]];
const fbStd = lm => FB_STD.find(s => String(s[0]) === String(lm));
// размер цветника — как в прайсе: длина боковой палки × ширина; передняя палка (8 см) стоит снаружи, o.l — длина вместе с ней
const fbDim = o => `${o.sk ? o.l : o.l - FB_PL}×${o.w} см`;
const normLen = lm => lm === '97' ? '100' : lm === '117' ? '120' : lm === '77' ? '80' : lm;
// цветник из «Набора» прайса: до 110 см высоты — 100×60, от 120 см — 120×70; двойник — 100×100 / 120×120
const fbAutoDim = (m, many) => m.sw > m.sh * 1.2 ? (many ? (m.sw >= 120 ? [120, 70] : [100, 60]) : m.sw >= 120 ? [120, 120] : [100, 100]) : m.sh >= 120 ? [120, 70] : [100, 60];
const FONTS = [['Forum','Классический'],['PT Serif','Строгий'],['Old Standard TT','Старинный'],['Marck Script','Рукописный'],['Ruslan Display','Славянский']];
const PT_NAMES = {portrait:'Портрет (гравировка)', bust:'Бюст (гравировка)', full:'Полный рост (гравировка)', color:'Цветной портрет'};
const CAT_NAMES = {g:'Графика', i:'Иконы', f:'Фоновое оформление', l:'Пейзажи'};
const TYPE_NAMES = {arch:'Архитектура', thuja:'Туя (растение)', monument:'Памятник', flowerbed:'Цветник', slab:'Надгробная плита', vase:'Ваза', lamp:'Лампадка', cube:'Кубик', book:'Рояль (книга)', table:'Стол', bench:'Лавка'};
const SURF = [['soil','Грунт'],['grass','Газон'],['gravel','Щебень'],['paving','Тротуарная плитка'],['tiles','Гранитная плитка (Индия)']];
/* granite looks per stone: base colour, crystals [colour, share], crystal size px (512 px = 40 cm) */
const GRAIN = {
  ua_gabbro:{b:'#141516', d:[['#2a2c2f',.45],['#3b3e42',.25],['#08090a',.35],['#5d6166',.05]], s:2.2},
  ua_pokost:{b:'#76726c', d:[['#2a2826',.32],['#b8b3ab',.32],['#57534e',.4],['#e6e1d8',.12],['#8d877f',.3]], s:4.2},
  ua_leznik:{b:'#7a3327', d:[['#2a1612',.32],['#a2533e',.3],['#5a231a',.4],['#c99f8b',.08],['#8e4030',.3]], s:4},
  ru_karel:{b:'#16171a', d:[['#2c2e33',.45],['#3f434a',.2],['#09090b',.35],['#626872',.04]], s:2},
  ru_dymov:{b:'#5a4434', d:[['#2b1f17',.35],['#7d634f',.3],['#43322a',.4],['#b39a85',.08]], s:3.4},
  in_red:{b:'#5c241f', d:[['#1d0e0c',.38],['#8b3b2f',.3],['#3e1612',.4],['#b9897a',.07],['#6e2e26',.3]], s:3},
  in_black:{b:'#0c0c0e', d:[['#1c1d20',.45],['#2a2b2f',.18],['#050506',.3]], s:1.6}
};

/* part types: k = surcharge share (est when not 0), add = fixed extra */
const SVGW = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 56"';
const ic = body => `<svg ${SVGW}><g fill="#2b2c2f" stroke="#1a1a1c" stroke-width="1">${body}</g></svg>`;
const BASE_T = [
  ['flat', 'Прямая', 0, ic('<rect x="10" y="22" width="60" height="22"/>')],
  ['chamfer', 'С фаской', 0.05, ic('<path d="M14 22h52l4 4v18H10V26z"/><path d="M14 22h52" stroke="#8a8a8a"/>')],
  ['round', 'Скруглённая', 0.1, ic('<path d="M10 44V30a8 8 0 0 1 8-8h44a8 8 0 0 1 8 8v14z"/>')],
  ['trap', 'Трапеция', 0.15, ic('<path d="M16 22h48l6 22H10z"/>')],
  ['roof', 'Со скатами', 0.15, ic('<path d="M10 44V30l12-8h36l12 8v14z"/><path d="M22 22v22M58 22v22" stroke="#666"/>')],
  ['step', 'Двухступенчатая', 0.3, ic('<rect x="8" y="34" width="64" height="10"/><rect x="16" y="22" width="48" height="12"/>')],
  ['pots', 'С цветочницами', 0.8, ic('<rect x="22" y="24" width="36" height="20"/><rect x="4" y="30" width="16" height="14"/><rect x="60" y="30" width="16" height="14"/><path d="M6 30h12M62 30h12" stroke="#6c9a45" stroke-width="3"/>')]
];
const FB_T = [
  ['classic', 'Прямой', 0, ic('<path d="M12 8h56v42H12z" fill="none" stroke-width="5"/>')],
  ['open', 'Открытый, 3 балки', -0.15, ic('<path d="M12 8v42h56V8" fill="none" stroke-width="5"/>')],
  ['chamfer', 'С фаской', 0.1, ic('<path d="M12 8h56v42H12z" fill="none" stroke-width="6"/><path d="M12 8h56v42H12z" fill="none" stroke="#8a8a8a" stroke-width="1.5"/>')],
  ['round', 'Скруглённый', 0.2, ic('<path d="M12 8h56v28a14 14 0 0 1-14 14H26a14 14 0 0 1-14-14z" fill="none" stroke-width="5"/>')],
  ['arch', 'Фигурный, дуга', 0.3, ic('<path d="M12 8h56v34Q40 58 12 42z" fill="none" stroke-width="5"/>')],
  ['posts', 'С угловыми столбиками', 0, ic('<path d="M12 8h56v42H12z" fill="none" stroke-width="4"/><rect x="6" y="2" width="12" height="12"/><rect x="62" y="2" width="12" height="12"/><rect x="6" y="44" width="12" height="12"/><rect x="62" y="44" width="12" height="12"/>')]
];
const SLAB_T = [
  ['flat', 'Прямая', 0, ic('<rect x="6" y="30" width="68" height="10"/>')],
  ['chamfer', 'С широкой фаской', 0.05, ic('<path d="M12 30h56l6 10H6z"/>')],
  ['pillow', 'Подушка', 0.3, ic('<path d="M6 40v-6q34-14 68 0v6z"/>')],
  ['roof', 'Домиком', 0.25, ic('<path d="M6 40v-6l34-10 34 10v6z"/>')],
  ['steps', 'Двухступенчатая', 0.3, ic('<rect x="6" y="34" width="68" height="6"/><rect x="14" y="27" width="52" height="7"/>')],
  ['tilted', 'С наклоном', 0.15, ic('<path d="M6 40l66-14 2 6-66 14z"/><rect x="62" y="34" width="8" height="10"/>')]
];
const SLAB_MODE = [
  ['inner', 'На цветнике (ступенькой)', ic('<path d="M12 8h56v42H12z" fill="none" stroke-width="5"/><rect x="18" y="14" width="44" height="30" fill="#55575c"/>')],
  ['cover', 'Закрывает целиком', ic('<rect x="9" y="5" width="62" height="48" fill="#55575c"/>')],
  ['flush', 'Внутри, вровень с палками', ic('<path d="M12 8h56v42H12z" fill="none" stroke-width="5"/><path d="M17 13h46v32H17z" fill="#8b8c90"/>')],
  ['half', 'Полуоткрытая', ic('<path d="M12 8h56v42H12z" fill="none" stroke-width="5"/><rect x="18" y="14" width="44" height="15" fill="#55575c"/><g fill="#6c9a45" stroke="none"><circle cx="28" cy="38" r="3"/><circle cx="40" cy="40" r="3"/><circle cx="52" cy="37" r="3"/></g>')]
];
const FENCE_T = [['posts', 'Столбики с цепью', 0, ic('<rect x="8" y="18" width="8" height="26"/><rect x="36" y="18" width="8" height="26"/><rect x="64" y="18" width="8" height="26"/><path d="M16 26q10 6 20 0M44 26q10 6 20 0" fill="none" stroke="#555"/>')],
  ['o1', 'О1: гранитные панели', 0, '<img src="parts/o1.webp" alt="">'], ['o2', 'О2: панели и шары', 0, '<img src="parts/o2.webp" alt="">'], ['o3', 'О3: волна и шары', 0, '<img src="parts/o3.webp" alt="">'],
  ['o4', 'О4: балясины', 0, '<img src="parts/o4.webp" alt="">'], ['o5', 'О5: высокие углы', 0, '<img src="parts/o5.webp" alt="">']];
const TABLE_ST = [['rect', 'Прямоугольный, опора-плита'], ['bal', 'Прямоугольный, точёные ножки'], ['round', 'Круглый, точёная ножка']];
const BENCH_ST = [['slab', 'Прямые опоры'], ['bal', 'Точёные ножки'], ['arc', 'Полукруглая на точёных ножках'], ['metal', 'Кованая с деревянным сиденьем'], ['wood', 'Деревянная на стальных опорах']];
function buildFence(W, D, hp) {
  const FG = new THREE.Group(); FG.userData.fence = 1; plotRoot.add(FG);
  const F = S.fence, tp = F.type || 'posts', p = P.posts[F.post] || P.posts[0], st = Math.max(20, F.step), sid = partStone(F).id, M = stoneMat(sid), MB = stoneMat(sid, false), ins = 6;
  const PM = stoneMat(F.pstone || ((tp === 'o2' || tp === 'o4') ? 'ua_leznik' : sid)), PMu = stoneMat(F.pstone || ((tp === 'o2' || tp === 'o4') ? 'ua_leznik' : sid), false);
  const ph = Math.max(18, p.h - 8), corners = [[-W / 2 + ins, -D / 2 + ins], [W / 2 - ins, -D / 2 + ins], [W / 2 - ins, D / 2 - ins], [-W / 2 + ins, D / 2 - ins]];
  const ballG = new THREE.SphereGeometry(5, 24, 16), balG = baluster(ph - 8, 3.2);
  for (let s = 0; s < 4; s++) {
    const a = corners[s], b = corners[(s + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / st)), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, ang = -Math.atan2(dz, dx), seg = len / n;
    for (let i = 0; i < n; i++) {
      const x = a[0] + dx * seg * i, z = a[1] + dz * seg * i, corner = i === 0, tall = tp === 'o5' && corner ? 22 : 0;
      FG.add(sbox(12, p.h + tall, 12, M, x, hp + (p.h + tall) / 2, z, 0.6));
      if (F.ball || tp === 'o2' || tp === 'o3' || tp === 'o4') { const bm = new THREE.Mesh(ballG, MB); bm.position.set(x, hp + p.h + tall + 5, z); bm.castShadow = true; FG.add(bm); }
      const cx = a[0] + dx * seg * (i + 0.5), cz = a[1] + dz * seg * (i + 0.5), L = seg - 12;
      if (s === 2 && F.gate !== false && Math.abs(cx) < Math.max(36, seg / 2)) continue;
      const g = new THREE.Group(); g.position.set(cx, hp, cz); g.rotation.y = ang;
      if (tp === 'posts') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, L, 8), mat('chain', {color:0x2a2a2a, roughness:0.35, metalness:0.8})); c.rotation.z = Math.PI / 2; c.position.y = p.h - 7; g.add(c); }
      else if (tp === 'o1' || tp === 'o2') g.add(sbox(L, ph, 6, PM, 0, ph / 2, 0, 0.5));
      else if (tp === 'o3') { const pts = [[-L / 2, 0], [L / 2, 0]]; for (let k = 0; k <= 16; k++) { const t = 1 - k / 16; pts.push([-L / 2 + L * t, ph * (0.62 + 0.38 * Math.sin(Math.PI * t))]); } g.add(prism(pts, 6, PM, 0.5)); }
      else if (tp === 'o5') { const pts = [[-L / 2, 0], [L / 2, 0]]; for (let k = 0; k <= 16; k++) { const t = 1 - k / 16, e = Math.min(t, 1 - t) * 2; pts.push([-L / 2 + L * t, ph * (0.55 + 0.45 * Math.pow(1 - e, 2))]); } g.add(prism(pts, 6, PM, 0.5)); }
      else if (tp === 'o4') { g.add(sbox(L, 5, 9, PM, 0, 2.5, 0, 0.5), sbox(L, 5, 11, PM, 0, ph - 2.5, 0, 0.8)); const nb = Math.max(1, Math.floor(L / 11)); for (let k = 0; k < nb; k++) { const bm = new THREE.Mesh(balG, PMu); bm.position.set(-L / 2 + (k + 0.5) * L / nb, 5, 0); bm.castShadow = true; g.add(bm); } }
      FG.add(g);
    }
  }
}
const fenceLen = () => 2 * (S.plot.w + S.plot.d) / 100 - (S.fence.gate !== false ? 0.7 : 0);

const DECO = {dmal:'Декоративная малая', dmid:'Декоративная средняя', d23:'Декоративная 2/3', dbig:'Декоративная большая', petal:'«Лепесток»', brook:'«Ручеёк»', concave:'Декоративная вогнутая', double:'Декоративная двойная'};
const isDeco = t => t in DECO;
const SLAB_DECO = Object.entries(DECO).map(([k, n]) => [k, n, 0.25, `<img src="parts/${k}.webp" alt="">`]);
// контуры сняты с фото каталога (стр. 4–5) с исправлением перспективы: u — поперёк плиты (слева направо), v — от подставки (0) к передней кромке (1)
const DECO_C = {
  dmal: [[-0.5, 0.29], [-0.4, 0.292], [-0.26, 0.288], [-0.1, 0.274], [0.05, 0.245], [0.19, 0.208], [0.33, 0.178], [0.42, 0.163], [0.5, 0.155]],
  dmid: [[-0.5, 0.44], [-0.4, 0.438], [-0.3, 0.43], [-0.18, 0.415], [-0.05, 0.385], [0.06, 0.345], [0.17, 0.293], [0.26, 0.236], [0.34, 0.188], [0.43, 0.156], [0.5, 0.143]],
  d23: [[-0.5, 0.72], [-0.4, 0.712], [-0.3, 0.7], [-0.18, 0.682], [-0.06, 0.65], [0.05, 0.598], [0.14, 0.52], [0.21, 0.43], [0.28, 0.345], [0.36, 0.283], [0.43, 0.24], [0.5, 0.205]],
  dbig: [[-0.17, 1], [-0.165, 0.93], [-0.152, 0.85], [-0.13, 0.775], [-0.092, 0.7], [-0.035, 0.632], [0.05, 0.57], [0.15, 0.513], [0.25, 0.457], [0.35, 0.405], [0.43, 0.367], [0.5, 0.345]],
  arc: [[-0.27, 0.47], [-0.235, 0.405], [-0.17, 0.335], [-0.09, 0.28], [0.015, 0.228], [0.14, 0.181], [0.28, 0.147], [0.41, 0.128], [0.5, 0.122]],
  br1: [[-0.5, 0.437], [-0.38, 0.433], [-0.27, 0.42], [-0.15, 0.396], [-0.04, 0.366], [0.055, 0.33], [0.147, 0.288], [0.235, 0.238], [0.32, 0.189], [0.41, 0.151], [0.5, 0.128]],
  leafL: [[0.0, 0.06], [-0.12, 0.105], [-0.2, 0.16], [-0.268, 0.23], [-0.315, 0.305], [-0.33, 0.38], [-0.31, 0.45], [-0.255, 0.51], [-0.175, 0.56], [-0.095, 0.61], [-0.03, 0.672], [0.012, 0.735], [0.03, 0.795], [0.03, 0.852]]
};
function spline(P, n = 10) { // плавная кривая через точки
  const out = [], g = i => P[Math.max(0, Math.min(P.length - 1, i))];
  for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } }
  out.push(P[P.length - 1].slice()); return out;
}
const decoCache = {};
function decoPieces(t) {
  if (decoCache[t]) return decoCache[t];
  const z = p => [p[0], p[1] - 0.5], rot = P => P.map(p => [-p[0], 1 - p[1]]).reverse(), S = k => spline(DECO_C[k]);
  const back = c => ({pts:[[-0.5, 0], ...(c[0][0] > -0.499 ? [[-0.5, c[0][1]]] : []), ...c, [0.5, 0]].map(z).reverse()}); // верхняя плита: от подставки до кривой
  const front = c => ({pts:[[-0.5, 1], ...c, ...(c[c.length - 1][0] < 0.499 ? [[0.5, c[c.length - 1][1]]] : []), [0.5, 1]].map(z)}); // нижняя плита: от кривой до переднего края
  let r;
  switch (t) {
    case 'dmal': case 'dmid': case 'd23': case 'dbig': r = [back(S(t))]; break;
    case 'concave': r = [back(S('arc'))]; break;
    case 'double': r = [back(S('arc')), front(rot(S('arc')).map(p => [p[0], p[1] - 0.06]))]; break;
    case 'brook': r = [back(S('br1')), front(rot(S('br1')))]; break;
    case 'petal': { const L = S('leafL'), R = L.map(p => [0.03 - p[0], 0.912 - p[1]]); r = [{pts:[[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].map(z), hole:[...L, ...R.slice(1, -1)].map(z)}]; break; }
    default: r = [{pts:[[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].map(z)}];
  }
  return decoCache[t] = r;
}
const inPoly = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
function decoHit(q, x, z) { const a = q.rot * Math.PI / 180, dx = x - q.x, dz = z - q.z, u = (dx * Math.cos(a) - dz * Math.sin(a)) / q.w, v = (dx * Math.sin(a) + dz * Math.cos(a)) / q.l; return decoPieces(q.stype).some(pc => inPoly(pc.pts, u, v) && !(pc.hole && inPoly(pc.hole, u, v))); }
const polyArea = p => Math.abs(p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
const decoCover = t => decoPieces(t).reduce((a, pc) => a + polyArea(pc.pts) - (pc.hole ? polyArea(pc.hole) : 0), 0);
const SHOW_THUJA = false; // туи временно убраны из конструктора
const PRESETS = [
  ['p1', 'На цоколе, цветник с газоном'], ['p2', 'На цоколе, плита и ваза'], ['p3', 'На цоколе, лежачая плита'], ['p4', 'На цоколе, плита в цветнике'],
  ['p5', 'Двойной, два цветника'], ['p6', 'Двойной, один цветник'], ['p7', 'Двойной, цветник во всю ширину'], ['p8', 'Двойной, широкий цветник']
];
const FIGURE_FORMS = ['24', '30', '42', '43', '56', '59', '60', '65', '67', '70', '72', '73', '74', '86'];
const tOf = (list, id) => list.find(t => t[0] === id) || list[0];
const CUT_T = [['', 'Нет'], ['latin', 'Крест'], ['orth', 'Православный крест']];
function cutPts(m) { // cross-shaped hole in stela cm coordinates (x from left, y from bottom)
  if (!m.cut) return null;
  const H = Math.min(m.sh * 0.66, m.sw * 1.3), t = Math.max(4, Math.round(H * 0.09)), cx = m.sw / 2, y0 = m.sh * 0.14, y1 = y0 + H, b = H * 0.5, yM = y0 + H * 0.68, tm = t;
  if (m.cut === 'latin') return [[cx + t / 2, y0], [cx + t / 2, yM - tm / 2], [cx + b / 2, yM - tm / 2], [cx + b / 2, yM + tm / 2], [cx + t / 2, yM + tm / 2], [cx + t / 2, y1], [cx - t / 2, y1], [cx - t / 2, yM + tm / 2], [cx - b / 2, yM + tm / 2], [cx - b / 2, yM - tm / 2], [cx - t / 2, yM - tm / 2], [cx - t / 2, y0]];
  const a = b * 0.55, yT = y0 + H * 0.86, tt = t * 0.85, c = b * 0.62, yB = y0 + H * 0.27, sl = H * 0.06, tb = t * 0.85, k = (t / 2) / (c / 2) * sl;
  return [[cx + t / 2, y0], [cx + t / 2, yB - k], [cx + c / 2, yB - sl], [cx + c / 2, yB - sl + tb], [cx + t / 2, yB - k + tb], [cx + t / 2, yM - tm / 2], [cx + b / 2, yM - tm / 2], [cx + b / 2, yM + tm / 2], [cx + t / 2, yM + tm / 2], [cx + t / 2, yT - tt / 2], [cx + a / 2, yT - tt / 2], [cx + a / 2, yT + tt / 2], [cx + t / 2, yT + tt / 2], [cx + t / 2, y1],
    [cx - t / 2, y1], [cx - t / 2, yT + tt / 2], [cx - a / 2, yT + tt / 2], [cx - a / 2, yT - tt / 2], [cx - t / 2, yT - tt / 2], [cx - t / 2, yM + tm / 2], [cx - b / 2, yM + tm / 2], [cx - b / 2, yM - tm / 2], [cx - t / 2, yM - tm / 2], [cx - t / 2, yB + k + tb], [cx - c / 2, yB + sl + tb], [cx - c / 2, yB + sl], [cx - t / 2, yB + k], [cx - t / 2, y0]];
}
function stelaShape(m, mirror) {
  const shs = polys(m.form).map(pp => new THREE.Shape(pp.map(p => new THREE.Vector2((mirror ? 1 - p[0] : p[0]) * m.sw, p[1] * m.sh)))), cp = cutPts(m);
  if (cp) shs[0].holes.push(new THREE.Path(cp.slice().reverse().map(([x, y]) => new THREE.Vector2(mirror ? m.sw - x : x, y))));
  return shs.length > 1 ? shs : shs[0];
}

/* ---------------- state & history ---------------- */
let S, uid = 1;
function defaultDecals(m) {
  const hn = (typeof SH !== 'undefined' && SH[m.form] && SH[m.form].dec) || {}, px = m.sw * (hn.px || 0.5), pw = Math.round(m.sw * (hn.pw || 0.44));
  return fitAllD(m, [
    {id:uid++, kind:'portrait', cx:px, cy:m.sh*(hn.py || 0.68), w:pw, h:Math.round(pw*1.3), rot:0, shape:'oval', pt:'portrait', src:null},
    {id:uid++, kind:'text', role:'metrika', text:'ИВАНОВ\nИван Иванович', font:'Forum', fs:Math.max(2.5, +(m.sw*0.075).toFixed(1)), cx:px, cy:m.sh*0.36, rot:0, cut:false},
    {id:uid++, kind:'text', role:'metrika', text:'12.03.1948 – 05.11.2025', font:'Forum', fs:Math.max(2, +(m.sw*0.05).toFixed(1)), cx:px, cy:m.sh*0.25, rot:0, cut:false}
  ]);
}
function fitAllD(m, arr) {
  if (typeof SH === 'undefined' || !SH[m.form]) return arr;
  if (isCross(m.form)) for (const d of arr) if (d.kind === 'portrait') { // put the photo where the cross is widest (the crossing)
    let best = d.cy, bw = 0; for (let y = m.sh * 0.4; y <= m.sh * 0.92; y += 1) { const w = roomAt(m, d.cx, y - 6, y + 6); if (w > bw) { bw = w; best = y; } }
    d.cy = Math.round(best);
  }
  for (const d of arr) fitDecal(d, m); return arr;
}
function mkDefault() {
  uid = 1;
  const s = {v:3, plot:{w:180, d:220}, stone:'ua_gabbro', grid:true, surface:'soil', env:true, fence:{on:false, post:0, step:50, ball:false, stone:null}, objs:[], decals:[]};
  const m = {id:uid++, type:'monument', x:0, z:-s.plot.d/2 + 25, rot:0, form:'1', sw:50, sh:100, st:5, polS:false, stS:null, baseOn:true, bl:60, bw:20, bh:15, autoBase:true, polB:false, stB:null, btype:'flat'};
  s.objs.push(m);
  s.objs.push({id:uid++, type:'flowerbed', ftype:'classic', fh:10, x:0, z:0, rot:0, w:60, l:108, auto:true, lenMode:'std', attach:true, fill:'soil', pol:false, stone:null});
  s.decals = defaultDecals(m); s.dl = {w:m.sw, h:m.sh, dbl:false};
  return s;
}
const H = {u:[], r:[]};
let cur = '', sel = null, dSel = null;
const snapshot = () => JSON.stringify({S, uid});
function load(str) { const o = JSON.parse(str); S = o.S; uid = o.uid; for (const o of S.objs) if (o.type === 'monument' && !SH[o.form]) o.form = o.form === 'zs070' ? 'z33' : '1'; if (!SHOW_THUJA) S.objs = S.objs.filter(x => x.type !== 'thuja'); if (!S.objs.find(o => o.id === sel)) sel = null; if (!S.decals.concat(S.back || []).find(d => d.id === dSel)) dSel = null; }
function commit(opts = {}) {
  fitAll(); resolveOverlaps();
  const now = snapshot();
  if (now !== cur) { H.u.push(cur); if (H.u.length > 60) H.u.shift(); H.r = []; cur = now; save(); }
  refresh(opts);
}
function undo() { if (!H.u.length) return; H.r.push(cur); cur = H.u.pop(); load(cur); save(); refresh(); }
function redo() { if (!H.r.length) return; H.u.push(cur); cur = H.r.pop(); load(cur); save(); refresh(); }
function save() { try { localStorage.setItem('pamyatnik-v3', cur.length < 4e6 ? cur : snapshot().replace(/"src":"data:[^"]*"/g, '"src":null')); } catch (e) {} }
const mon = () => S.objs.find(o => o.type === 'monument');
const obj = id => S.objs.find(o => o.id === +id);
let fSide = 'f';
const DL = () => fSide === 'b' ? (S.back || (S.back = [])) : S.decals;
const setDL = a => { if (fSide === 'b') S.back = a; else S.decals = a; };
const dec = id => DL().find(d => d.id === +id);
const stoneRaw = id => P.stones.find(s => s.id === id) || P.stones.find(s => s.id === S.stone) || P.stones[0];
/* все цветные камни стоят как лезник (красные строки прайса): цена берётся у лезника, название и вид — свои */
const stoneOf = id => { const s = stoneRaw(id); if (!s || !s.cv) return s; if (s.id === 'ua_leznik') return Object.assign({}, s, {est:1}); const L = P.stones.find(x => x.id === 'ua_leznik'); return L ? Object.assign({}, s, {k:L.k, kb:L.kb, est:1, pid:'ua_leznik'}) : s; };
const stone = () => stoneOf(S.stone);
const partStone = (o, f = 'stone') => stoneOf((o && o[f]) || S.stone);
const firstFb = () => S.objs.find(o => o.type === 'flowerbed');

/* ---------------- auto fit & attachments ---------------- */
const sideExt = () => S.objs.filter(q => isSide(q) && q.attach && q.side !== 'c').reduce((a, q) => Math.max(a, (q.kind === 'pillar' ? q.w : q.c) + 4), 0);
function autoBase(o) {
  if (!o.autoBase) return;
  const ext2 = sideExt();
  const dbl = isDbl(o.form), needL = Math.max(o.minBl || 0, (dbl && !o.split ? Math.max(40, Math.round(o.sw * 0.55)) : o.sw + (o.sw <= 45 ? 5 : 10)) + 2 * ext2), needW = Math.max(18, o.st + 12), needH = o.sw >= (dbl ? 120 : 60) ? 20 : 15; // 50/20/15, 60/20/15, 70/20/20 — тумбы из строк «Набор»
  const c = P.base.filter(b => b.l >= needL && b.w >= needW && b.h >= needH).sort((a, b) => a.p - b.p)[0];
  if (c) { o.bl = c.l; o.bw = c.w; o.bh = c.h; } else { o.bl = Math.ceil(needL / 5) * 5; o.bw = Math.ceil(needW / 5) * 5; o.bh = needH; }
}
function monFoot(m) { return {w:m.baseOn ? Math.max(m.bl + (m.btype === 'pots' ? 44 : 0), m.sw) : m.sw, d:m.baseOn ? Math.max(m.bw, m.st) : m.st}; }
function placeFront(o, m, dist, lx = 0) {
  const th = -m.rot * Math.PI / 180;
  o.x = Math.round((m.x + dist * Math.sin(th) + lx * Math.cos(th)) * 2) / 2; o.z = Math.round((m.z + dist * Math.cos(th) - lx * Math.sin(th)) * 2) / 2; o.rot = m.rot;
}
const DEF_TXT = ['ИВАНОВ\nИван Иванович', '12.03.1948 – 05.11.2025', 'ИВАНОВ\nИван Иванович\n1940 – 2020', 'ИВАНОВА\nМария Петровна\n1942 – 2021', 'Имя\nОтчество\n01.01.1900 – 01.01.2000', 'ФАМИЛИЯ', 'Фамилия\nИмя Отчество\n01.01.1960 – 01.01.2000', 'Вознесенский', 'Руслан Александрович', '1956 – 2014', 'талантливый\nмузыкант и композитор'];
const isDefDecals = () => S.decals.every(d => (d.def && d.kind === 'gfx') || (d.kind === 'portrait' && !d.src) || (d.kind === 'text' && DEF_TXT.includes(d.text)));
let mctx = null;
function textW(d) { mctx = mctx || document.createElement('canvas').getContext('2d'); mctx.font = `100px "${d.font}"`; return Math.max(...d.text.split('\n').map(l => mctx.measureText(l).width)) / 100 * d.fs; }
function spanAt(m, y, cx) { // free width of the stela contour at height y (cm) around cx
  const yn = y / m.sh, xn = cx / m.sw, xs = [];
  for (const pts of polys(m.form)) for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= yn) !== (b[1] <= yn)) xs.push(a[0] + (yn - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
  xs.sort((p, q) => p - q); for (let i = 0; i + 1 < xs.length; i += 2) if (xn >= xs[i] && xn <= xs[i + 1]) return 2 * Math.min(xn - xs[i], xs[i + 1] - xn) * m.sw;
  return 0;
}
function roomAt(m, cx, y0, y1) { let r = 1e9; for (let i = 0; i <= 6; i++) { const w = spanAt(m, y0 + (y1 - y0) * i / 6, cx); if (w > 0) r = Math.min(r, w); } return r === 1e9 ? 0 : r; }
function fitDecal(d, m) { // shrink text / picture so it stays inside the stela outline (crosses, figured stelas)
  if (d.kind === 'text') {
    for (let it = 0; it < 4; it++) { const n = d.text.split('\n').length, hh = d.fs * 1.15 * n / 2, room = roomAt(m, d.cx, d.cy - hh, d.cy + hh) - 2, w = textW(d); if (room <= 4 || w <= room) break; d.fs = Math.max(1, +(d.fs * room / w).toFixed(1)); }
  } else if (d.kind === 'portrait' && !d.rot) {
    for (let it = 0; it < 14; it++) { const room = roomAt(m, d.cx, d.cy - d.h / 2, d.cy + d.h / 2) - 2; if (room <= 4 || d.w <= room) break; const k = room / d.w; d.w = Math.max(3, +(d.w * k).toFixed(1)); d.h = Math.max(3, +(d.h * k).toFixed(1)); }
  }
}
// колонка полированного поля, свободная от резьбы: середина и ширина, см
function freeCol(m) { const L = SH[m.form] && SH[m.form].lay, t = L && L.length === 1 && L[0].t; return t ? {cx:t[0] * m.sw, w:Math.max(8, t[2] * m.sw), lay:1} : {cx:m.sw * (((SH[m.form] || {}).dec || {}).px || 0.5), w:m.sw * 0.94}; }
function decBox(d) { const w = d.kind === 'text' ? textW(d) : d.w, h = d.kind === 'text' ? d.fs * 1.15 * d.text.split('\n').length : d.kind === 'portrait' ? d.h : d.w * (d.ar || 1); return {x0:d.cx - w / 2, x1:d.cx + w / 2, y0:d.cy - h / 2, y1:d.cy + h / 2, w, h}; }
function freeSpot(m, d, list, dir) { // первое место, где новый рисунок или надпись не ложится на резьбу, край стелы и другие элементы
  const fc = freeCol(m), b = decBox(d), o = list.map(decBox), ys = []; for (let y = b.h / 2 + 3; y <= m.sh - b.h / 2 - 2; y += 1.5) ys.push(y); if (dir > 0) ys.reverse();
  const xs = [fc.cx]; for (let q = 4; q <= fc.w / 2 - b.w / 2; q += 4) xs.push(fc.cx - q, fc.cx + q);
  if (b.w > fc.w) return false;
  for (const cx of xs) for (const cy of ys) { if (roomAt(m, cx, cy - b.h / 2, cy + b.h / 2) < b.w + 2) continue; if (o.some(q => cx - b.w / 2 < q.x1 + 1 && cx + b.w / 2 > q.x0 - 1 && cy - b.h / 2 < q.y1 + 1.5 && cy + b.h / 2 > q.y0 - 1.5)) continue; d.cx = +cx.toFixed(1); d.cy = +cy.toFixed(1); return true; }
  return false;
}
function fitText(d, m) { // shrink a text so its widest line fits its free width on the stela
  const fc = freeCol(m), room = Math.min(Math.max(6, 2 * Math.min(d.cx, m.sw - d.cx) - m.sw * 0.06), fc.lay && Math.abs(d.cx - fc.cx) < 3 ? fc.w : 1e9), w = textW(d);
  if (w > room) d.fs = Math.max(1.2, +(d.fs * room / w).toFixed(1));
  fitDecal(d, m);
}
function autoLayout(m) { // place portrait(s) and name/dates into the free polished area of this stela (precomputed per model)
  const lay = typeof SH !== 'undefined' && SH[m.form] && SH[m.form].lay; if (!lay) return false;
  const dbl = lay.length > 1, ps = S.decals.filter(d => d.kind === 'portrait'), ts = S.decals.filter(d => d.kind === 'text' && d.role === 'metrika').sort((a, b) => b.cy - a.cy);
  const slot = i => lay[Math.min(i, lay.length - 1)];
  const nP = dbl ? 1 : Math.max(1, ps.length); // several portraits on one single stela: side by side in the portrait area
  ps.forEach((d, i) => { const s = slot(dbl ? i : 0), r = d.h && d.w ? d.h / d.w : 1.3, wAll = s.p[2] * m.sw, w = nP > 1 ? wAll * 1.15 / nP : wAll;
    d.cx = +((s.p[0] * m.sw) + (nP > 1 ? (i - (nP - 1) / 2) * w * 1.06 : 0)).toFixed(1); d.cy = +(s.p[1] * m.sh).toFixed(1); d.rot = 0; d.w = Math.max(3, Math.round(w)); d.h = Math.max(3, Math.round(d.w * r)); });
  const two = dbl && (ps.length >= 2 || ts.length >= 3), groups = two ? [ts.filter((d, i) => i % 2 === 0), ts.filter((d, i) => i % 2 === 1)] : [ts];
  if (two && ts.length >= 2) { const byX = ts.slice().sort((a, b) => a.cx - b.cx); groups[0] = byX.slice(0, Math.ceil(byX.length / 2)).sort((a, b) => b.cy - a.cy); groups[1] = byX.slice(Math.ceil(byX.length / 2)).sort((a, b) => b.cy - a.cy); }
  groups.forEach((g, gi) => {
    if (!g.length) return; const s = slot(gi).t; if (!s) return;
    const room = Math.min(s[2], 0.86) * m.sw * 0.92, gap = m.sw * 0.012;
    g.forEach((d, i) => { const cap = m.sw * (dbl ? (i ? 0.03 : 0.04) : (i ? 0.05 : 0.075)), per = textW(d) / d.fs; d.fs = Math.max(1.2, +Math.min(cap, room / Math.max(per, 0.01)).toFixed(1)); d.rot = 0; d.cx = +(s[0] * m.sw).toFixed(1); });
    let hs = g.map(d => d.text.split('\n').length * d.fs * 1.15), tot = hs.reduce((a, b) => a + b, 0) + gap * (g.length - 1);
    const pp0 = ps.find((d, i) => (dbl ? i === gi : i === 0)), pp = pp0 && s[1] * m.sh < pp0.cy - pp0.h / 2 ? pp0 : null, topY = pp ? pp.cy - pp.h / 2 - m.sh * 0.02 : s[1] * m.sh + tot / 2, maxH = topY - m.sh * 0.06;
    if (s[3] && tot > s[3] * m.sh * 1.08) { const k = s[3] * m.sh * 1.08 / tot; g.forEach(d => { d.fs = Math.max(1.2, +(d.fs * k).toFixed(1)); }); hs = g.map(d => d.text.split('\n').length * d.fs * 1.15); tot = hs.reduce((a, b) => a + b, 0) + gap * (g.length - 1); }
    if (tot > maxH && maxH > 4) { const k = maxH / tot; g.forEach(d => { d.fs = Math.max(1.2, +(d.fs * k).toFixed(1)); }); hs = g.map(d => d.text.split('\n').length * d.fs * 1.15); tot = hs.reduce((a, b) => a + b, 0) + gap * (g.length - 1); }
    let y = Math.min(topY, s[1] * m.sh + tot / 2); g.forEach((d, i) => { d.cy = +(y - hs[i] / 2).toFixed(1); y -= hs[i] + gap; });
  });
  for (const d of S.decals) fitDecal(d, m);
  return true;
}
function syncDecals(m) {
  // цельная фигура без полированного поля: заготовку портрета и надписи не кладём поверх резьбы, при смене модели возвращаем
  const nf = FZ(m.form) && SH[m.form].cnc && !SH[m.form].lay;
  if (nf && isDefDecals()) { S.decals = []; S.decNone = 1; S.dl = {w:m.sw, h:m.sh, dbl:isDbl(m.form), form:m.form}; return; }
  if (nf && S.decNone && !S.decals.length) { S.dl = {w:m.sw, h:m.sh, dbl:isDbl(m.form), form:m.form}; return; }
  if (!nf && S.decNone) { delete S.decNone; if (!S.decals.length) { S.decals = isDbl(m.form) ? doubleDecals(m) : defaultDecals(m); S.dl = null; } }
  const L = S.dl, dbl = isDbl(m.form);
  if (!L) { if (isDefDecals()) S.decals = dbl ? doubleDecals(m) : defaultDecals(m); for (const d of S.decals) fitDecal(d, m); autoLayout(m); S.dl = {w:m.sw, h:m.sh, dbl, form:m.form}; return; }
  if (L.form === undefined) L.form = m.form;
  if ((L.dbl !== dbl || L.form !== m.form) && isDefDecals()) { S.decals = dbl ? doubleDecals(m) : defaultDecals(m); }
  else if (L.form !== m.form && L.w === m.sw && L.h === m.sh) { /* keep positions, only fit below */ }
  else if (L.w !== m.sw || L.h !== m.sh || L.form !== m.form) {
    if (L.w === m.sw && L.h === m.sh) { /* same size, new outline */ } else {
    const kx = m.sw / L.w, ky = m.sh / L.h, k = Math.min(kx, ky);
    for (const d of S.decals.concat(S.back || [])) { d.cx = +(d.cx * kx).toFixed(1); d.cy = +(d.cy * ky).toFixed(1); if (d.kind === 'text') d.fs = Math.max(1.2, +(d.fs * k).toFixed(1)); else { d.w = Math.max(3, Math.round(d.w * k)); if (d.h) d.h = Math.max(3, Math.round(d.h * k)); } }
    }
  } else return;
  for (const d of S.decals.concat(S.back || [])) { if (d.kind === 'text') fitText(d, m); else fitDecal(d, m); }
  autoLayout(m);
  S.dl = {w:m.sw, h:m.sh, dbl, form:m.form};
}
/* надгробие на цветнике (вид сверху): лежит на боковых палках от подставки стелы вперёд и НЕ закрывает переднюю палку.
   Берём самую большую плиту из прайса, которая помещается; если ни одна не подходит — свой размер */
function slabFit(fb, ovh) {
  const room = fb.l - FB_PL + FB_REST, wMax = fb.w - 4, wMin = fb.w - 2 * FB_PL + 4;
  const ok = (P.plates || []).filter(p => p.l <= room && p.w <= wMax && p.w >= wMin).sort((a, b) => b.l * b.w - a.l * a.w);
  return ok.length ? {l:ok[0].l, w:ok[0].w, t:ok[0].t, std:true} : {l:Math.max(30, Math.floor(room)), w:Math.max(20, fb.w - 10), std:false};
}
const slabRoom = fb => fb.l - FB_PL + FB_REST;
function fitAll() {
  if (mon()) syncDecals(mon());
  const m = mon(); if (!m) return;
  autoBase(m);
  const f = monFoot(m);
  const fbs = S.objs.filter(o => o.type === 'flowerbed'), att = fbs.filter(o => o.attach), tot = m.baseOn ? Math.max(m.bl - 2 * sideExt(), m.sw + 10) : m.sw, gap = 10;
  for (const fb of fbs) {
    if (!fb.auto) continue;
    fb.w = att.length > 1 && fb.attach ? Math.max(30, Math.round((tot - gap * (att.length - 1)) / att.length)) : Math.max(30, Math.round(tot));
    if (fb.lenMode === 'std') { const many = att.length > 1 && fb.attach, d = fbAutoDim(m, many); fb.l = d[0] + FB_PL; if (!(many && d[1] * att.length + gap > Math.max(tot, m.sw) + 60)) fb.w = d[1]; continue; }
    fb.lenMode = normLen(fb.lenMode); const sd = fbStd(fb.lenMode);
    if (sd) { fb.l = sd[0] + FB_PL; if (!(att.length > 1 && fb.attach && sd[1] * att.length + gap > tot + 40)) fb.w = sd[1]; continue; }
    if (fb.lenMode === 'plot') { const room = m.rot === 0 ? S.plot.d / 2 - (m.z + f.d / 2) : m.rot === 180 ? (m.z - f.d / 2) + S.plot.d / 2 : S.plot.w / 2 - Math.abs(m.x) - f.d / 2; fb.l = clamp(Math.floor((room - 10) / 5) * 5, 40, 300); }
    else if (fb.lenMode !== 'custom') fb.l = +fb.lenMode + FB_PL;
    if (fb.fw) fb.w = fb.fw;
  }
  const cov = S.objs.find(o => o.type === 'slab' && o.attach && (isDeco(o.stype) || o.mode === 'cover' || o.mode === 'inner'));
  if (cov) cov.mode = 'cover'; // плита всегда лежит на цветнике ступенькой
  const ovh = 0; // цветник стоит вплотную к подставке; плита 100 см лежит на боковых палках 100 см, передняя палка остаётся открытой
  const totW = att.reduce((a, fb) => a + fb.w, 0) + gap * Math.max(0, att.length - 1); let cx = -totW / 2;
  for (const fb of att) { if (fb.lx != null) { placeFront(fb, m, f.d / 2 + ovh + fb.l / 2, fb.lx); continue; } if (fb.fx != null) { placeFront(fb, m, f.d / 2 + ovh + fb.l / 2, (fb.fx - 0.5) * m.sw); continue; } placeFront(fb, m, f.d / 2 + ovh + fb.l / 2, cx + fb.w / 2); cx += fb.w + gap; }
  for (const sl of S.objs.filter(o => o.type === 'slab')) {
    const fb = att[sl.fbi || 0] || firstFb();
    if (sl.auto && fb) { if (sl.mode === 'cover') { const z = slabFit(fb, ovh); sl.w = z.w; sl.l = z.l; if (z.t) sl.t = z.t; /* плита от подставки до передней палки: передняя палка открыта */ } else if (sl.mode === 'half') { sl.w = fb.w - 2 * FB_PL; sl.l = Math.round((fb.l - 2 * FB_PL) / 2); } else { sl.w = fb.w - 2 * FB_PL; sl.l = fb.l - 2 * FB_PL; } }
    if (sl.attach) {
      if (fb) { sl.rot = fb.rot; let sh = 0; if (sl.mode === 'cover') sh = sl.l / 2 - fb.l / 2 - ovh; if (sl.mode === 'half') sh = -((fb.l - 2 * FB_PL) / 2 - sl.l / 2); const th = -fb.rot * Math.PI / 180; sl.x = fb.x + sh * Math.sin(th); sl.z = fb.z + sh * Math.cos(th); }
      else placeFront(sl, m, f.d / 2 + sl.l / 2);
    }
  }
  for (const a of S.objs) if (isFrame(a)) fitFrame(a, m, a.attach); else if (isSide(a) && a.attach) fitSide(a, m); else if (isPart(a) && a.attach) fitPart(a, m);
}


/* ---------------- architecture: columns, portals, arches, kiots, balustrades ---------------- */
const ARCH_K = [['pillar', 'Пилон-вставка у стелы'], ['post', 'Пилон отдельный'], ['cross', 'Крест у стелы'], ['column', 'Колонна'], ['portal', 'Портал (рама)'], ['arch', 'Арка'], ['kiot', 'Киот с куполом'], ['balustrade', 'Балюстрада']];
const COL_ST = [['square', 'Квадратные'], ['round', 'Круглые'], ['turned', 'Точёные (балясины)']];
const ARCH_DEF = {
  column: () => ({c:22, h:180, col:'square', attach:false, auto:false}),
  portal: () => ({c:20, col:'square', attach:true, auto:true}),
  arch: () => ({c:18, col:'square', top:'round', attach:true, auto:true}),
  kiot: () => ({c:20, col:'turned', attach:true, auto:true}),
  balustrade: () => ({c:14, h:70, len:150, col:'turned', attach:false, auto:false}),
  pillar: () => ({w:16, c:16, side:'l', attach:true, auto:true}),
  post: () => ({v:Math.max(0, (P.pylons || []).findIndex(e => e[0] === 65)), stone:'ua_leznik', attach:false, auto:false}),
  cross: () => ({w:50, c:12, side:'l', ctype:'latin', attach:true, auto:true})
};
const postSz = o => (P.pylons || [])[o.v] || (P.pylons || [])[0] || [65, 10, 15, 0];   // [высота, ширина, толщина, цена]
const isFrame = o => o.type === 'arch' && ['portal', 'arch', 'kiot'].includes(o.kind);
const isSide = o => o.type === 'arch' && ['pillar', 'cross'].includes(o.kind);
const isPart = o => o.type === 'arch' && o.kind === 'part'; // деталь комплекса с контуром по фото каталога
function fitPart(o, m) { placeFront(o, m, (o.prof === 'bed' ? monFoot(m).d / 2 : 0) + (o.lz || 0), o.lx || 0); }
const partY = o => o.prof === 'bed' ? (firstFb() ? firstFb().fh || FB_H : FB_H) : (mon() && mon().baseOn ? mon().bh : 0) + (o.ly || 0);
function partBox(o) { if (o.prof === 'stack') { const w = Math.max(...o.pts.map(b => b[0])), d = Math.max(...o.pts.map(b => b[2])); return {x0:-w / 2, x1:w / 2, z0:-d / 2, z1:d / 2, h:Math.max(...o.pts.map(b => b[3] + b[1]))}; }
  const xs = o.pts.map(p => p[0]), ys = o.pts.map(p => p[1]), b = {x0:Math.min(...xs), x1:Math.max(...xs)}; return o.prof === 'front' ? Object.assign(b, {z0:-o.c / 2, z1:o.c / 2, h:Math.max(...ys)}) : Object.assign(b, {z0:Math.min(...ys), z1:Math.max(...ys), h:o.c}); }
function partHit(o, x, z) { const a = o.rot * Math.PI / 180, dx = x - o.x, dz = z - o.z; return inPoly(o.pts, dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)); }
const CROSS_T = [['latin', 'Латинский'], ['orth', 'Православный (с косой перекладиной)'], ['flared', 'Расширенные концы']];
const SIDE_T = [['l', 'Слева от стелы'], ['r', 'Справа от стелы'], ['c', 'По центру (сквозь стелу)']];
const stelaY = m => (m.baseOn ? m.bh : 0) + (m.sy || 0); // низ стелы над землёй (подставка + промежуточная деталь комплекса)
const baseTop = () => { const m = mon(); return m ? stelaY(m) : 0; };
function fitSide(o, m) { // pillar / cross standing on the base next to (or through) the stela
  if (o.auto !== false) {
    if (o.kind === 'pillar') { const T = (P.pylons || []).filter(r => r[2] === 8).sort((a, b) => a[0] - b[0] || a[1] - b[1]), r = o.side === 'c' ? null : T.find(r => r[0] >= m.sh + 12) || T[T.length - 1]; o.h = o.hk ? Math.round(m.sh * o.hk) : r ? r[0] : m.sh + 12; o.w = o.pw || (r && !o.hk ? r[1] : o.side === 'c' ? 14 : 16); }
    else if (o.side === 'c') { o.h = o.hk ? Math.round(m.sh * o.hk) : m.sh + 55; o.w = 42; o.c = 9; }
    else { const r = o.hk ? null : (P.crosses || []).slice().sort((a, b) => Math.abs(a[0] - m.sh - 40) - Math.abs(b[0] - m.sh - 40))[0]; o.h = o.hk ? Math.round(m.sh * o.hk) : r ? r[0] : m.sh + 40; o.w = r && !o.wk ? r[1] : Math.round(o.h * (o.wk || 0.48)); o.c = Math.max(9, Math.round(o.h / 13)); }
  }
  const half = o.kind === 'pillar' ? o.w / 2 : o.c / 2, dz = o.side === 'c' ? 0 : o.kind === 'cross' ? (o.front ? 1 : -1) * (m.st / 2 + 4.5) : 0;
  const lx = o.side === 'c' ? 0 : (o.side === 'r' ? 1 : -1) * (m.sw / 2 + half + (o.kind === 'pillar' ? 0 : 1) - (o.ov || 0));
  placeFront(o, m, dz, lx);
}
const archName = o => isPart(o) ? o.pn : (ARCH_K.find(k => k[0] === o.kind) || ARCH_K[0])[1].replace(' (рама)', '');
const topK = o => o.kind === 'arch' && o.top === 'ogee' ? 1.3 : 1;
function monHeight(m) { return stelaY(m) + m.sh; }
function archDims(o) { // spring height of arches, outer radius etc.
  const r = o.w / 2, R = r + o.c, k = topK(o);
  if (o.kind === 'portal') return {r, R, hc:Math.max(40, o.h - 20)};
  if (o.kind === 'arch') return {r, R, k, hs:Math.max(40, o.h - R * k - 4)};
  const ρ = Math.min(R * 0.6, 34), dh = ρ * 1.6;
  return {r, R, ρ, dh, hs:Math.max(40, o.h - (r + o.c * 0.6 + 8) - 7 - dh)};
}
function fitFrame(o, m, place) {
  if (o.auto !== false) {
    const f = monFoot(m), H = monHeight(m);
    o.w = Math.round(f.w + 12);
    const r = o.w / 2, R = r + o.c;
    if (o.kind === 'portal') o.h = Math.round(H + 36);
    else if (o.kind === 'arch') { const hs = Math.max(H + 6 - r * ogeeY(Math.min(0.98, (m.sw / 2 + 3) / r), 1, topK(o)), H * 0.62, 50); o.h = Math.round(hs + R * topK(o) + 4); }
    else { const hs = Math.max(H + 6 - r * ogeeY(Math.min(0.98, (m.sw / 2 + 3) / r), 1, 1), H + 22 - r, H * 0.62, 50), ρ = Math.min(R * 0.6, 34); o.h = Math.round(hs + r + o.c * 0.6 + 8 + 7 + ρ * 1.6); }
  }
  if (place) placeFront(o, m, 0);
}
function cmUV(geo, cw, ch) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * cw, uv.getY(i) * ch); return geo; }
function column(h, c, st, M) {
  const g = new THREE.Group(), sh = Math.max(10, h - 18);
  g.add(sbox(c + 6, 8, c + 6, M, 0, 4, 0, 0.6), sbox(c + 3, 2, c + 3, M, 0, 9, 0, 0.3));
  if (st === 'square') g.add(sbox(c, sh - 2, c, M, 0, 10 + (sh - 2) / 2, 0, 0.6));
  else if (st === 'round') { const geo = cmUV(new THREE.CylinderGeometry(c * 0.43, c * 0.48, sh - 2, 40, 1), Math.PI * c, sh); const me = new THREE.Mesh(geo, M); me.position.y = 10 + (sh - 2) / 2; me.castShadow = me.receiveShadow = true; g.add(me); }
  else { const geo = cmUV(baluster(sh - 2, c * 0.5), Math.PI * c, sh); const me = new THREE.Mesh(geo, M); me.position.y = 10; me.castShadow = me.receiveShadow = true; g.add(me); }
  g.add(sbox(c + 4, 4, c + 4, M, 0, h - 8, 0, 0.4), sbox(c + 8, 6, c + 8, M, 0, h - 3, 0, 0.6));
  return g;
}
function ogeeY(a, ρ, k) { return ρ * (Math.sqrt(Math.max(0, 1 - a * a)) + (k - 1) * Math.pow(Math.max(0, 1 - a / 0.38), 2)); }
function arcPts(ρ, k, rev, N = 40) { const p = []; for (let i = 0; i <= N; i++) { const t = rev ? 1 - i / N : i / N, ang = Math.PI * (1 - t), x = ρ * Math.cos(ang), a = Math.abs(x) / ρ; p.push([x, k > 1 ? ogeeY(a, ρ, k) : ρ * Math.sin(ang)]); } return p; }
const TRIM = {gold:() => mat('trimGold', {color:lin(0xe0b04a), metalness:0.85, roughness:0.3, envMapIntensity:1.1}), silver:() => mat('trimSilver', {color:lin(0xd6d9db), metalness:0.6, roughness:0.35}), groove:() => mat('trimGroove', {color:0x050505, roughness:0.95, envMapIntensity:0.05, polygonOffset:true, polygonOffsetFactor:-8, polygonOffsetUnits:-8}), line:() => mat('trimLine', {color:lin(0x646a64), roughness:0.8, envMapIntensity:0.2, polygonOffset:true, polygonOffsetFactor:-6, polygonOffsetUnits:-6})};
function addTrim(g, t, z) { // накладной крест, паз, линия на лицевой стороне
  const M = TRIM[t.m] ? TRIM[t.m]() : stoneMat(t.m), flat = t.m === 'groove' || t.m === 'line', d = flat ? 0.12 : 1, q = new THREE.Group(); q.position.set(t.x || 0, t.y || 0, z + d / 2 + 0.03); q.add(prism(t.pts, d, M, flat ? 0 : 0.15)); if (t.m === 'groove') { const e = prism(t.pts, 0.08, TRIM.line(), 0); e.position.set(0.3, -0.3, -0.03); q.add(e); } g.add(q);
  if (t.christ) { const h = t.h, w = t.w, ay = h * 0.75, sp = (r, x, y, sx = 1, sy = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), M); m.scale.set(sx, sy, 0.8); m.position.set(x, y, d / 2 + r * 0.5); q.add(m); };
    sp(h * 0.026, 0, ay + h * 0.03); sp(h * 0.034, 0, ay - h * 0.07, 1, 2.1); sp(h * 0.024, h * 0.006, ay - h * 0.2, 1, 3.4); sp(h * 0.016, 0, ay - h * 0.31, 1, 2.8);
    for (const sx of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.011, h * 0.014, w * 0.42, 8), M); a.rotation.z = Math.PI / 2 + sx * 0.16; a.position.set(sx * w * 0.21, ay - h * 0.005, d / 2 + h * 0.012); q.add(a); } }
}
function buildArch(g, o) {
  if (isPart(o)) { const M = stoneMat(partStone(o).id), y = partY(o), q = new THREE.Group(); q.position.y = y; g.add(q);
    if (o.prof === 'front') { q.add(prism(o.pts, o.c, M, 0.45)); for (const t of o.trim || []) addTrim(q, t, o.c / 2); }
    else if (o.prof === 'stack') for (const [w, h, d, yy] of o.pts) q.add(sbox(w, h, d, M, 0, yy + h / 2, 0, 0.3));
    else q.add(footPrism(o.pts, o.c, M, 0.5));
    return; }
  const M = stoneMat(partStone(o).id), c = o.c;
  if (o.kind === 'pillar') { const y0 = o.attach ? baseTop() : 0, d = mon().st + (o.side === 'c' ? 1.2 : 4); g.add(sbox(o.w, o.h, d, M, 0, y0 + o.h / 2, 0, 0.8));
    if (o.ctop) { const Hc = Math.round(o.h * 0.45), t = 6, Mc = stoneMat(o.ctop); g.add(sbox(t, Hc, t, Mc, 0, y0 + o.h + Hc / 2, 0, 0.4), sbox(Math.round(Hc * 0.6), t, t, Mc, 0, y0 + o.h + Hc * 0.7, 0, 0.4)); }
    return; }
  if (o.kind === 'post') { const [h, w, t] = postSz(o); g.add(sbox(w, h, t, M, 0, h / 2, 0, 0.6)); return; }
  if (o.kind === 'cross') {
    const y0 = o.attach ? baseTop() : 0, t = o.c, d = o.side === 'c' ? mon().st + 1.2 : 8, H = o.h, sp = o.w, mid = o.side === 'c' && o.attach, top = mid ? Math.min(H - 25, mon().sh) : 0, Lt = H - top, ay = y0 + top + Lt * (mid ? 0.55 : 0.72) * (mid ? 1 : 1);
    if (o.ctype === 'flared') { // arms widening to the ends
      const A = mid ? (top + Lt * 0.5) / H : 0.62, a = t * 0.5, b = t * 1.15, pts = [[-a, 0], [a, 0], [a, H * A], [sp / 2, H * A - (b - t) / 2 - t * 0.3], [sp / 2, H * A + t + (b - t) / 2 + t * 0.3], [a, H * A + t], [a, H - t * 0.4], [b * 0.9, H], [-b * 0.9, H], [-a, H - t * 0.4], [-a, H * A + t], [-sp / 2, H * A + t + (b - t) / 2 + t * 0.3], [-sp / 2, H * A - (b - t) / 2 - t * 0.3], [-a, H * A]];
      const me = prism(pts, d, M, 0.6); me.position.y = y0; g.add(me); return;
    }
    g.add(sbox(t, H, d, M, 0, y0 + H / 2, 0, 0.6), sbox(sp, t, d, M, 0, ay, 0, 0.6));
    if (o.ctype === 'orth') { g.add(sbox(sp * 0.45, t * 0.7, d, M, 0, y0 + (mid ? top + Lt * 0.86 : H * 0.9), 0, 0.5)); const sl = sbox(sp * 0.55, t * 0.75, d, M, 0, y0 + (mid ? top + Lt * 0.2 : H * 0.3), 0, 0.5); sl.rotation.z = -0.38; g.add(sl); }
    return;
  }
  if (o.kind === 'column') { g.add(column(o.h, c, o.col, M)); return; }
  if (o.kind === 'balustrade') {
    const L = o.len, H = o.h, pw = c + 8, d = c + 4;
    g.add(sbox(L, 10, d + 2, M, 0, 5, 0, 0.6), sbox(L, 7, d + 4, M, 0, H - 3.5, 0, 0.8));
    for (const sx of [-1, 1]) g.add(sbox(pw, H + 4, pw, M, sx * (L / 2 - pw / 2), (H + 4) / 2, 0, 0.8), sbox(pw + 4, 4, pw + 4, M, sx * (L / 2 - pw / 2), H + 6, 0, 0.6));
    const inner = L - 2 * pw, n = Math.max(1, Math.floor(inner / 13)), bh = H - 17, geo = cmUV(baluster(bh, c * 0.42), Math.PI * c, bh);
    for (let i = 0; i < n; i++) { const me = new THREE.Mesh(geo, M); me.position.set(-inner / 2 + (i + 0.5) * inner / n, 10, 0); me.castShadow = true; g.add(me); }
    return;
  }
  const D = archDims(o), r = D.r, R = D.R, cx = r + c / 2;
  if (o.kind === 'portal') {
    for (const sx of [-1, 1]) { const cl = column(D.hc, c, o.col, M); cl.position.x = sx * cx; g.add(cl); }
    g.add(sbox(o.w + 2 * c + 6, 14, c + 6, M, 0, D.hc + 7, 0, 0.6), sbox(o.w + 2 * c + 18, 6, c + 14, M, 0, D.hc + 17, 0, 0.8));
    return;
  }
  const hs = D.hs;
  for (const sx of [-1, 1]) { const cl = column(hs, c, o.col, M); cl.position.x = sx * cx; g.add(cl); }
  if (o.kind === 'arch') {
    const band = prism(arcPts(R + 2, D.k, false).concat(arcPts(r, D.k, true)), c + 4, M, 0.6); band.position.y = hs; g.add(band);
    const ks = sbox(10, 14, c + 6, M, 0, hs + r * (D.k > 1 ? 1.3 : 1) + 4, 0, 0.5); if (D.k === 1) g.add(ks);
    return;
  }
  // kiot: arched spandrel block, cornice, onion dome, cross, bell
  const top = r + o.c * 0.6 + 8, sp = prism([[-R - 4, 0], [-r, 0]].concat(arcPts(r, 1, false).slice(1, -1).map(p => p)).concat([[r, 0], [R + 4, 0], [R + 4, top], [-R - 4, top]]), c + 6, M, 0.6);
  sp.position.y = hs; g.add(sp);
  g.add(sbox(2 * R + 18, 7, c + 16, M, 0, hs + top + 3.5, 0, 0.8));
  const ρ = D.ρ, dh = D.dh, y0 = hs + top + 7;
  const drum = new THREE.Mesh(cmUV(new THREE.CylinderGeometry(ρ * 0.62, ρ * 0.7, dh * 0.22, 32), Math.PI * ρ * 1.3, dh * 0.22), M); drum.position.y = y0 + dh * 0.11; drum.castShadow = true; g.add(drum);
  const on = [[0, 0], [ρ * 0.62, 0], [ρ * 0.9, dh * 0.12], [ρ, dh * 0.26], [ρ * 0.9, dh * 0.42], [ρ * 0.6, dh * 0.58], [ρ * 0.3, dh * 0.7], [ρ * 0.12, dh * 0.8], [ρ * 0.1, dh * 0.86], [0, dh * 0.88]];
  const dome = new THREE.Mesh(cmUV(new THREE.LatheGeometry(on.map(p => new THREE.Vector2(p[0], p[1])), 40), Math.PI * ρ * 2, dh), M); dome.position.y = y0 + dh * 0.2; dome.castShadow = true; g.add(dome);
  const yc = y0 + dh * 1.06, gold = mat('gold', {color:0xc9a24a, metalness:1, roughness:0.28}, true);
  for (const [w, h, y] of [[2.6, 26, yc + 13], [14, 2.6, yc + 19], [9, 2.4, yc + 25], [9, 2.4, yc + 7]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 2.6), gold); b.position.y = y; if (y === yc + 7) b.rotation.z = -0.35; b.castShadow = true; g.add(b); }
  const bell = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [5.5, 0], [5, 1.5], [3.6, 4], [3.2, 7.5], [2, 9], [0, 9.4]].map(p => new THREE.Vector2(p[0], p[1])), 24), gold);
  bell.position.y = hs + r - 16; bell.castShadow = true; g.add(bell);
  const rope = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 0.6), gold); rope.position.y = hs + r - 3; g.add(rope);
}
// деталь комплекса: для камня из прайса — цена прайса, для другого камня — пропорция коэффициентов (все цветные камни стоят одинаково)
function partPrice(o) { const s = partStone(o), k = x => x.kb || x.k || 1, s0 = o.stone0 ? stoneOf(o.stone0) : stoneOf('ua_gabbro'), r = k(s) / k(s0); if (r > 1.5 && s.cv) { if (o.plc) return {p:o.plc, est:false}; const d = cxDims(o.pd); if (d && d.length > 2) return redPrice(Math.min(...d) > 8 ? 'bar' : 'flat', d); } if (r < 0.7 && o.plg) return {p:o.plg, est:false}; return {p:o.pl * r, est:Math.abs(r - 1) > 0.001}; }
function archItems(o, add, s, ask) {
  if (isPart(o)) { const q = partPrice(o); add(`${o.pn} ${o.pd} см, ${s.n.toLowerCase()}`, q.p, q.est); return; }
  if (o.kind === 'pillar') { const q = pylonPrice(o.h, o.w, s); add(`Пилон ${o.h}×${o.w}×8 см, ${s.n.toLowerCase()}`, q.p, q.est); return; }
  if (o.kind === 'post') { const [h, w, t] = postSz(o), q = pylonPrice(h, w, s); add(`Пилон ${h}×${w}×${t} см, ${s.n.toLowerCase()}`, q.p, q.est); return; }
  if (o.kind === 'cross') { add(`Крест «${(CROSS_T.find(t => t[0] === o.ctype) || CROSS_T[0])[1].toLowerCase()}» ${o.h}×${o.w} см, ${s.n.toLowerCase()}`, ...(q => [q.p, q.est])(crossPrice(o.h, o.w, s))); return; }
  const A = P.archP, k = s.k, cs = (o.c / 20) * (o.c / 20), rk = o.col === 'square' ? 1 : A.roundK, col = h => A.colM * h / 100 * cs * rk * k;
  const cn = ({square:'квадратные', round:'круглые', turned:'точёные'})[o.col] || 'квадратные', sn = s.n.toLowerCase();
  const put = (n, p) => p > 0 ? add(n, p, true) : ask(n); // колонн, арок и балюстрад в прайсе нет
  if (o.kind === 'column') { put(`Колонна ${({square:'квадратная', round:'круглая', turned:'точёная'})[o.col] || ''} ${o.c}×${o.c}, высота ${o.h} см, ${sn}`, col(o.h)); return; }
  if (o.kind === 'balustrade') { put(`Балюстрада ${o.len} см, высота ${o.h} см, ${sn}`, A.balM * o.len / 100 * k); return; }
  const D = archDims(o), span = (o.w + 2 * o.c) / 100;
  if (o.kind === 'portal') { put(`Портал: 2 колонны (${cn}), высота ${o.h} см, проём ${o.w} см, ${sn}`, 2 * col(D.hc)); put('Перекладина и карниз портала', A.lintelM * span * k); return; }
  put(`${o.kind === 'kiot' ? 'Киот' : 'Арка'}: 2 колонны (${cn}), высота ${o.h} см, проём ${o.w} см, ${sn}`, 2 * col(D.hs));
  put(o.kind === 'arch' ? `Арочное перекрытие${o.top === 'ogee' ? ' «кокошник»' : ''}` : 'Арочный свод и карниз киота', A.archM * span * k * (o.top === 'ogee' ? 1.25 : 1));
  if (o.kind === 'kiot') put('Купол киота, крест и колокольчик', A.kiotTop * k);
}

/* ---------------- pricing ---------------- */
function interpBy(list, keyFn, val) {
  const a = list.map(e => ({k:keyFn(e), p:e.p})).sort((x, y) => x.k - y.k);
  if (val <= a[0].k) return a[0].p * val / a[0].k;
  const L = a[a.length-1]; if (val >= L.k) return L.p * val / L.k;
  for (let i = 0; i < a.length-1; i++) if (val >= a[i].k && val <= a[i+1].k) { const t = (val - a[i].k) / ((a[i+1].k - a[i].k) || 1); return a[i].p + t * (a[i+1].p - a[i].p); }
  return L.p;
}
// размера нет в прайсе — берём цену ближайшего большего размера прайса (заготовка), своих цен не придумываем
const upTo = (list, fits) => list.filter(fits).sort((a, b) => a.p - b.p)[0];
function stelaRaw(w, h, t) { return Object.assign(stelaRaw0(w, h, t), {d:[h, w, t]}); }
function stelaRaw0(w, h, t) {
  const a = Math.min(w, h), b = Math.max(w, h), e = P.stela.find(e => e.t === t && ((e.h === h && e.w === w) || (e.h === b && e.w === a))); if (e) return {p:e.p, est:false};
  const u = upTo(P.stela, e => e.h >= b && e.w >= a && e.t >= t); if (u) return {p:u.p, est:true, as:`${u.h}×${u.w}×${u.t}`};
  const ts = [...new Set(P.stela.map(e => e.t))]; const tt = ts.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a);
  return {p:interpBy(P.stela.filter(e => e.t === tt), e => e.h*e.w*e.t, h*w*t), est:true};
}
/* Цветной камень: ВСЕ цветные стоят как красные строки прайса (лезник).
   1) размер есть в красных строках — цена строки; 2) размера нет — цена ближайшей большей красной строки;
   3) больше всех красных — цена габбро этого размера × отношение «красная строка / габбро» ближайшей меньшей строки;
   4) таких изделий в красном нет (тумбы, палки цветника, кубики) — по объёму от красных брусков. Пункты 2–4 помечаются «≈». */
const sd3 = d => d.slice(0, 3).map(Number).sort((a, b) => b - a), vol3 = d => d[0] * d[1] * d[2];
function redRows(kind) {
  const flat = r => Math.min(r[0], r[1], r[2]) <= 8 && r[1] >= 20, all = [...(P.red || []), ...(P.pylons || []), ...(P.crosses || [])].filter(r => r[3] > 0).map(r => ({d:sd3(r), p:+r[3], n:`${r[0]}×${r[1]}×${r[2]}`, f:flat(r)}));
  const T = kind === 'flat' ? all.filter(r => r.f) : [...all.filter(r => !r.f), ...(P.redB || []).filter(r => r[3] > 0).map(r => ({d:sd3(r), p:+r[3], n:`${r[0]}×${r[1]}×${r[2]}`}))];
  return kind === 'stick' ? T.filter(r => r.d[0] >= 60) : T;
}
function redPrice(kind, dims, raw) {
  const T = redRows(kind), d = sd3(dims), v = vol3(d), eq = r => r.d.every((x, i) => Math.abs(x - d[i]) < 0.01), e = T.find(eq); if (!T.length) return {p:0, est:true, red:1};
  if (e) return {p:e.p, est:false, red:1};
  const u = T.filter(r => r.d.every((x, i) => x >= d[i]) && vol3(r.d) <= 1.6 * v).sort((a, b) => a.p - b.p)[0]; if (u) return {p:u.p, est:true, red:1, as:u.n};
  const under = T.filter(r => r.d.every((x, i) => x <= d[i])).sort((a, b) => b.p - a.p), lo = under.length ? under[0].p : 0;
  if (kind === 'flat' && raw > 0) for (const c of under) { const g = [...P.plates.map(e => ({d:sd3([e.l, e.w, e.t]), p:e.p})), ...P.stela.map(e => ({d:sd3([e.h, e.w, e.t]), p:e.p}))].find(e => e.d.every((x, i) => x === c.d[i])); if (g) return {p:Math.max(lo, raw * c.p / g.p), est:true, red:1, calc:1}; }
  let m = 0; const M = T.map(r => ({x:vol3(r.d), p:r.p})).sort((a, b) => a.x - b.x || a.p - b.p).map(r => ({x:r.x, p:m = Math.max(m, r.p)}));
  return {p:Math.max(lo, interpBy(M, r => r.x, v)), est:true, red:1, calc:1};
}
// столы, лавки: в красном их нет — отношение плиты 100×50×5 (цветная / габбро)
const redK = () => { const g = P.plates.find(e => e.l === 100 && e.w === 50 && e.t === 5) || P.plates[0], q = redPrice('flat', [g.l, g.w, g.t], g.p); return q.p / g.p; };
const smallK = s => s.cv ? redK() : s.k;
const barPrice = (d, p, s) => s.cv ? redPrice('bar', d) : {p:p * s.k, est:!!s.est};
function bigStone(kind, key, raw, s) {
  if (s.cv) {
    if (kind === 'fb') { const sk = raw.sk || []; return {p:sk.reduce((a, k) => a + redPrice('stick', [k.l, k.h, k.t]).p, 0), est:true, red:1, calc:1}; }
    const q = redPrice(kind === 'base' ? 'bar' : 'flat', raw.d || key.split('x').map(Number), raw.n ? raw.p / raw.n : raw.p); return raw.n ? Object.assign(q, {p:q.p * raw.n}) : q;
  }
  const kb = s.kb || s.k; return {p:raw.p * kb, est:raw.est || !!s.est || (!!s.kb && kb !== 1)};
}
function pylonPrice(h, w, s) {
  const T = P.pylons || [], e = T.find(r => r[0] === h && r[1] === w), u = e || upTo(T.map(r => ({h:r[0], w:r[1], p:r[3]})), r => r.h >= h && r.w >= w);
  const p = e ? e[3] : u ? u.p : interpBy(T.map(r => ({x:r[0] * r[1], p:r[3]})), r => r.x, h * w);
  if (s.cv) return e ? {p, est:false, red:1} : redPrice('flat', [h, w, 8]);
  return {p:p * (s.kb || s.k) / 3.5, est:true};
}
// кресты — из комплексов прайса: цветной камень и габбро
function crossPrice(h, w, s) {
  const T = s.cv ? P.crosses : P.crossesG, e = T.find(r => r[0] === h && r[1] === w), u = e || T.filter(r => r[0] >= h && r[1] >= w).sort((a, b) => a[3] - b[3])[0], L = T[T.length - 1];
  return {p:u ? u[3] : L[3] * h * w / (L[0] * L[1]), est:!e};
}
function stelaPrice(o) { const tw = SH[o.form] && SH[o.form].two; if (tw) { const w = Math.round(o.sw * tw[0] / (SH[o.form].ar * tw[1])), r = stelaRaw(w, o.sh, o.st); return {p:2 * r.p, est:r.est, d:[o.sh, w, o.st], n:2}; } const l = Math.max(o.sw, o.sh), s = Math.min(o.sw, o.sh); return isDbl(o.form) ? stelaRaw(s, l, o.st) : stelaRaw(o.sw, o.sh, o.st); }
// надбавка «с резн.» из прайса комплексов: разница между аркой с резьбой и простой аркой того же размера
const CX_CARVE = {gx107:[23800, 25400], gx109:[23800, 25400], gx108:[9000, 9000], gx110:[9000, 9000], gx11:[3800, 3800], gx112:[3000, 3000], gx39:[14800, 16400]};
function cxCarve(o) { const c = CX_CARVE[o.form] || [14800, 16400], q = SH[o.form].two ? 2 : 1; return q * c[o.sh >= 120 ? 1 : 0]; }
function carvePrice(o) { const c = P.carve[o.form] || (isExF(o.form) ? P.exCarve : null); if (!c) return 0; const l = Math.max(o.sw, o.sh), s = Math.min(o.sw, o.sh); return c[(l >= 120 && s >= 60 && o.st >= 8) ? 1 : 0]; }
function baseRaw(l, w, h) { return Object.assign(baseRaw0(l, w, h), {d:[l, w, h]}); }
function baseRaw0(l, w, h) { const e = P.base.find(e => e.l === l && e.w === w && e.h === h); if (e) return {p:e.p, est:false}; const u = upTo(P.base, e => e.l >= l && e.w >= w && e.h >= h); if (u) return {p:u.p, est:true, as:`${u.l}×${u.w}×${u.h}`}; return {p:interpBy(P.base, e => e.l*e.w*e.h, l*w*h), est:true}; }
/* цветник = 4 палки (у «открытого» — 3). Передняя палка стоит СНАРУЖИ — во всю ширину, перед концами боковых;
   боковые — длина цветника минус передняя палка; задняя (у памятника) — между боковыми. Надгробие лежит на боковых и не закрывает переднюю */
function fbSticks(o) {
  if (o.sk && o.sk.length) return o.sk;
  const H = o.fh || FB_H, t = FB_PL, sh = Math.max(10, o.w - 2 * t), ln = Math.max(10, o.l - t);
  const d = [{n:'Левая', l:ln, h:H, t}, {n:'Правая', l:ln, h:H, t}, {n:'Передняя (снаружи, во всю ширину)', l:Math.max(10, o.w), h:H, t}];
  if (o.ftype !== 'open') d.push({n:'Задняя (у памятника, между боковыми)', l:sh, h:H, t});
  return d;
}
function stickPrice(s) {
  const T = (P.fbSticks || []).slice().sort((x, y) => x[0] - y[0]); if (!T.length) return {p:0, est:true};
  const e = T.find(x => x[0] >= s.l), base = e ? e[1] : T[T.length - 1][1] * s.l / T[T.length - 1][0], sec = (s.h * s.t) / 80;
  return {p:Math.round(base * sec), est:!e || Math.abs(sec - 1) > 0.01, len:e ? e[0] : null};
}
function fbStickPrice(o) {
  const sk = fbSticks(o); let p = 0, est = false; const cnt = {};
  for (const s of sk.slice().sort((a, b) => b.l - a.l)) { const r = stickPrice(s); p += r.p; est = est || r.est; const k = s.l + ' см' + (s.h !== 10 || s.t !== 8 ? ` ${s.h}×${s.t}` : ''); cnt[k] = (cnt[k] || 0) + 1; }
  return {p, est, sticks:'палки ' + Object.entries(cnt).map(([k, n]) => n > 1 ? `${k} ×${n}` : k).join(', ')};
}
// цветник стандартного размера — цена строки «Цветник» прайса целиком; нестандартный — из палок, но не дороже большего стандартного
function fbPrice(o) { return Object.assign(fbPrice0(o), {sk:fbSticks(o)}); }
function fbPrice0(o) {
  const L = o.l - FB_PL, a = Math.max(L, o.w), b = Math.min(L, o.w); if (o.sk || (o.fh && o.fh !== FB_H)) return fbStickPrice(o);
  const e = P.flowerbeds.find(e => Math.max(e.l, e.w) === a && Math.min(e.l, e.w) === b); if (e) return {p:e.p, est:false};
  const u = upTo(P.flowerbeds, e => Math.max(e.l, e.w) >= a && Math.min(e.l, e.w) >= b), k = fbStickPrice(o);
  return u && u.p <= k.p ? {p:u.p, est:true, as:`${u.l}×${u.w}`} : k;
}
function slabRaw(l, w, t) { return Object.assign(slabRaw0(l, w, t), {d:[l, w, t]}); }
function slabRaw0(l, w, t) { const a = Math.max(l, w), b = Math.min(l, w); const e = P.plates.find(e => e.l === a && e.w === b && e.t === t); if (e) return {p:e.p, est:false}; const u = upTo(P.plates, e => e.l >= a && e.w >= b && e.t >= t); if (u) return {p:u.p, est:true, as:`${u.l}×${u.w}×${u.t}`}; return {p:interpBy(P.plates, e => e.l*e.w*e.t, a*b*t), est:true}; }
const formTxt = f => (SH[f] || {}).cxo ? 'по форме комплекса' : isCross(f) ? crossName(f) : FZ(f) ? fzName(f).replace(/^ЧПУ\s*/, '') : fTitle(f);
const gfxNo = d => d.cat === 'g' && d.n === 97 ? '«Ноты» (не из каталога)' : '№' + d.n;
function gfxPrice(d) { const r = P.gfxPrice[d.cat].find(r => d.n >= r[0] && d.n <= r[1]) || P.gfxPrice[d.cat][0]; const big = d.cat === 'g' && Math.max(d.w, d.w * d.ar) > 20; return r[big ? 3 : 2]; }
const letters = s => s.replace(/\s/g, '').length;
function fencePosts() { const st = Math.max(20, S.fence.step); return 2 * (Math.ceil(S.plot.w / st) + Math.ceil(S.plot.d / st)); }
function tileArea() {
  let a = S.plot.w * S.plot.d; if (mpRect()) a -= MP_W * MP_D; else
  for (const o of S.objs) { if (o.type === 'monument' || o.type === 'flowerbed') { const e = ext(o); a -= 4 * e.hx * e.hz; } if (o.type === 'slab' && !inFlowerbed(o)) { const e = ext(o); a -= 4 * e.hx * e.hz; } }
  return Math.max(0, a) / 10000;
}
const cleanN = n => n.replace(/ — Комплекс (№|К|со стр).*$/, '').replace(/ \((цена как за [^)]*|в прайсе нет, расчёт по красным строкам)\)/, ''); // для клиента: без служебных пометок
function objItems(o) {
  const out = [];
  const ask = n => out.push({n:n + ' — цена по запросу', p:0, est:true}), as = (q, z) => { const x = z && z.red ? z : z && !z.est ? {} : q; return x.as ? ` (цена как за ${x.as})` : x.calc ? ' (в прайсе нет, расчёт по красным строкам)' : ''; };
  const add = (n, p, est) => { if (p > 0) out.push({n, p:est ? Math.round(p / 10) * 10 : p, est:!!est}); };   // ориентировочные цены — без копеечной точности
  const ps = (f = 'stone') => partStone(o, f);
  switch (o.type) {
    case 'monument': {
      const s1 = ps('stS'), r = stelaPrice(o);
      if (NM(o.form)) { const np = (P.nmPrice || {})[o.form] || 0; add(`${nmTitle(o.form)}, ${isDbl(o.form) ? o.sw + '×' + o.sh : o.sh + '×' + o.sw}×${o.st} см${np ? '' : ' — цена по запросу'}`, np, !np); }
      else add(`${FZ(o.form) ? 'Стела под фрезеровку ' + fzName(o.form) : /^k/.test(o.form) ? crossName(o.form) : GEN[o.form] ? 'Стела «' + GEN[o.form].name.toLowerCase() + '»' : isExF(o.form) ? 'Стела ' + exName(o.form).toLowerCase() : 'Стела №' + o.form}, ${isDbl(o.form) ? o.sw + '×' + o.sh : o.sh + '×' + o.sw}×${o.st} см, ${s1.n.toLowerCase()}${as(r, bigStone('stela', `${o.sh}x${o.sw}x${o.st}`, r, s1))}`, ...(q => [q.p, q.est])(bigStone('stela', `${o.sh}x${o.sw}x${o.st}`, r, s1)));
      if (NM(o.form)) {} else if (FZ(o.form)) { const fp = fzPrice(o.form), fn = SH[o.form].fzn ? `3D-модель «${SH[o.form].fzn}»` : `модель №${SH[o.form].fz}`; if (fp > 0) add(`Фрезерная работа (ЧПУ), ${fn}${P.frezMode === 'opt' ? ' (опт)' : ''}`, fp); else out.push({n:`Фрезерная работа (ЧПУ), ${fn} — цена по запросу`, p:0, est:true}); } else if (GEN[o.form] && GEN[o.form].cxo) { const c = cxCarve(o); if (c > 0) add('Резьба контура стелы (по прайсу комплексов)', c, true); } else if (GEN[o.form]) { const gc = genCut(o.form); if (gc > 0) add(`Фигурная резка: ${GEN[o.form].name.toLowerCase()}`, gc, true); else if (GEN[o.form].cx >= 1.5) ask(`Фигурный контур: ${GEN[o.form].name.toLowerCase()}`); } else if (o.form === 'k0') { const cp = carvePrice(o); if (cp > 0) add('Резьба: православный крест (IC XC, рельеф)', cp); else ask('Резьба: православный крест (IC XC, рельеф)'); } else if (isExF(o.form)) add(`Фигурная резка и резьба: ${exName(o.form).toLowerCase()}`, carvePrice(o), true); else add(`Художественная резьба, модель №${o.form}`, carvePrice(o));
      if (P.doubleSurcharge > 0 && isDbl(o.form) && !NM(o.form) && !FZ(o.form) && !SH[o.form].two) add('Двойная горизонтальная стела', P.doubleSurcharge);
      if (o.polS) add('Полировка фасок стелы', P.polish.stela);
      if (o.cut) { const cn = `Прорезь насквозь: ${tOf(CUT_T, o.cut)[1].toLowerCase()}`; if (P.cutHole > 0) add(cn, P.cutHole); else ask(cn); }
      if (o.baseOn) { const s2 = ps('stB'), b = baseRaw(o.bl, o.bw, o.bh), bt = tOf(BASE_T, o.btype); add(`Подставка «${bt[1].toLowerCase()}» ${o.bl}×${o.bw}×${o.bh} см, ${s2.n.toLowerCase()}${as(b, bigStone('base', `${o.bl}x${o.bw}x${o.bh}`, b, s2))}`, ...(q => [q.p * (1 + bt[2]), q.est || bt[2] !== 0])(bigStone('base', `${o.bl}x${o.bw}x${o.bh}`, b, s2))); if (o.btype !== 'flat' && !bt[2]) ask(`Форма подставки «${bt[1].toLowerCase()}»`); if (o.polB) add('Полировка фасок подставки', P.polish.base); if (o.shelf) { const s3 = stoneOf(o.shelf), sb = slabRaw(o.bl + 12, o.bw + 10, 5); add(`Полка-плита на подставку ${o.bl + 12}×${o.bw + 10}×5 см, ${s3.n.toLowerCase()}`, bigStone('slab', '', sb, s3).p, true); } }
      break; }
    case 'flowerbed': { const s = ps(), r = fbPrice(o), ft = tOf(FB_T, o.ftype), key = `${Math.max(o.l - FB_PL, o.w)}x${Math.min(o.l - FB_PL, o.w)}`;
      add(`Цветник «${ft[1].toLowerCase()}» ${fbDim(o)}${r.sticks && !s.cv ? ' (' + r.sticks + ')' : ''}${o.fh && o.fh !== FB_H ? ', высота ' + o.fh + ' см' : ''}, ${s.n.toLowerCase()}${as(r, bigStone('fb', key, r, s))}`, ...(q => [q.p * (1 + ft[2]), q.est || ft[2] !== 0])(bigStone('fb', key, r, s)));
      if (['chamfer', 'round', 'arch'].includes(o.ftype) && !ft[2]) ask(`Форма цветника «${ft[1].toLowerCase()}»`);
      if (o.ftype === 'posts') { const q = barPrice([20, 20, 20], P.cubes[1].p, s); add('Угловые столбики (кубик 20/20/20), 4 шт.', 4 * q.p, q.est); }; if (o.pol) add('Полировка фасок цветника', P.polish.flowerbed); break; }
    case 'slab': { const s = ps(), r = slabRaw(o.l, o.w, o.t), st = tOf(SLAB_T, o.stype); if (isDeco(o.stype)) { add(`Декоративная плита ${DECO[o.stype].replace('Декоративная ', '').toLowerCase()} ${o.l}×${o.w}×${o.t} см, ${s.n.toLowerCase()}`, bigStone('slab', '', r, s).p * (P.decoK || 1), true); if (!(P.decoK > 1)) ask('Рисунок декоративной плиты'); if (o.pol) add('Полировка фасок плиты', P.polish.slab); break; } add(`Надгробие «${st[1].toLowerCase()}» ${o.l}×${o.w}×${o.t} см, ${s.n.toLowerCase()}${as(r, bigStone('slab', `${Math.max(o.l, o.w)}x${Math.min(o.l, o.w)}x${o.t}`, r, s))}`, ...(q => [q.p * (1 + st[2]), q.est || st[2] !== 0])(bigStone('slab', `${Math.max(o.l, o.w)}x${Math.min(o.l, o.w)}x${o.t}`, r, s))); if (o.stype !== 'flat' && !st[2]) ask(`Форма плиты «${st[1].toLowerCase()}»`); if (o.pol) add('Полировка фасок плиты', P.polish.slab); break; }
    case 'vase': { const v = P.vases[o.v]; if (o.free) out.push({n:`${v.n}, ${ps().n.toLowerCase()} — как на фото, цены в прайсе комплекса нет`, p:0, est:true}); else add(v.n, v.p); if (o.ped) { const q = barPrice([20, 20, 20], P.cubes[1].p, ps()); add('Постамент под вазу (кубик 20/20/20)', q.p, q.est); } break; }
    case 'lamp': { const v = P.lamps[o.v]; add(v.n, v.p); break; }
    case 'cube': { const s = ps(), v = P.cubes[o.v]; const q = barPrice(cxDims(v.s), v.p, s); add(`Кубик ${v.s}`, q.p, q.est); break; }
    case 'book': { const s = ps(), v = P.books[o.v]; const q = s.cv ? redPrice('flat', [v.l, v.w, 5], v.p) : {p:v.p * s.k, est:s.est}; add(v.n + as({}, q), q.p, q.est); break; }
    case 'table': { const s = ps(), v = P.tables[o.v]; add(`${v.n}${o.pol ? ', полир. фаска' : ', техн. фаска'}`, v.p[o.pol ? 1 : 0] * smallK(s), s.est); if (tStyle(o) !== 'rect') add(tStyle(o) === 'round' ? 'Круглая столешница, точёная ножка' : 'Точёные ножки стола', P.fancyLeg.table * (tStyle(o) === 'bal' && (v.two || v.l >= 80) ? 2 : 1)); break; }
    case 'arch': archItems(o, add, ps(), ask); break;
    case 'bench': { if (tStyle(o) === 'wood') { const mv = P.metalBench[o.v] || P.metalBench[0]; ask(`Скамья: деревянное сиденье на стальных опорах, ${mv.l} см`); break; } if (tStyle(o) === 'metal') { const mv = P.metalBench[o.v] || P.metalBench[0]; if (mv.p > 0) add(mv.n, mv.p); else ask(mv.n); break; } const s = ps(), v = P.benches[o.v]; add(`${v.n}${o.pol ? ', полир. фаска' : ', техн. фаска'}`, v.p[o.pol ? 1 : 0] * smallK(s), s.est); if (tStyle(o) !== 'slab') add(tStyle(o) === 'arc' ? 'Полукруглая лавка на точёных ножках' : 'Точёные ножки лавки', P.fancyLeg.bench * (tStyle(o) === 'arc' ? 3 : 2)); if (tStyle(o) === 'arc') ask('Полукруглое сиденье лавки'); break; }
  }
  return out;
}
function resetEstimate() { S.ovr = {}; S.extra = []; S.disc = null; commit(); if (!$('#report').hidden && typeof rebuildReport === 'function') rebuildReport(); }
function armTwice(b, ask, fn) { // защита от случайного нажатия без окон confirm (в окне артефакта они не работают)
  if (b._arm) { clearTimeout(b._arm); b._arm = 0; b.classList.remove('warn'); fn(); return; }
  const t0 = b.textContent; b.textContent = ask; b.classList.add('warn'); b._arm = setTimeout(() => { b._arm = 0; b.textContent = t0; b.classList.remove('warn'); }, 3500);
}
/* ---------------- комплексы из прайса «Декоративные элементы, январь 2026» ----------------
   Комплекс собирается в 3D из примера каталога, размеры — из прайса. Пока часть комплекса не тронута, её цена = строки прайса;
   если клиент поменял часть (камень, размер, вазу…), цена этой части пересчитывается по обычным правилам. */
const CX = window.CX || [];
const CX_G = {stela:'Памятник', base:'Памятник', color:'Памятник', extra:'Памятник', fb:'Цветник и плита', slab:'Цветник и плита', vase:'Декор', lamp:'Декор', cube:'Декор'};
function cxLineCat(n, idx, st) {
  if (idx === 0 || (idx === 1 && /^арка, габбро/i.test(n))) return 'stela'; // №32: две арки
  if (/полировка фасок|широкая фаска|накладной|латунь/i.test(n)) return 'extra';
  if (/^цветник/i.test(n)) return 'fb'; if (/^надгробная плита/i.test(n)) return 'slab'; if (/^ваза/i.test(n)) return 'vase'; if (/^лампадка/i.test(n)) return 'lamp'; if (/^кубик/i.test(n)) return 'cube';
  if (/^подставка, габбро/i.test(n) && !st.base) { st.base = true; return 'base'; }
  return 'color';
}
function itemCat(o, it) {
  if (o.type === 'monument') return /^Подставка|подставки$/.test(it.n) ? 'base' : /^Полка-плита/.test(it.n) ? 'color' : o.cxSt || 'stela';
  if (isPart(o)) return o.cat || 'color';
  return ({arch:'color', flowerbed:'fb', slab:'slab', vase:'vase', lamp:'lamp', cube:'cube'})[o.type] || 'misc';
}
function cxSigs() { const g = {}; for (const o of S.objs) for (const it of objItems(o)) { const c = itemCat(o, it); (g[c] = g[c] || []).push(it.n + '=' + Math.round(it.p)); } const r = {}; for (const c in g) r[c] = g[c].join('|'); return r; }
const cxCur = () => { const c = S.cx && CX.find(x => x.id === S.cx.id); return c && c.vars[S.cx.vi] ? {C:c, V:c.vars[S.cx.vi]} : null; };
function cxLinesByCat(V) { const st = {}, r = {}; V.lines.forEach((l, i) => { const c = cxLineCat(l[0], i, st); (r[c] = r[c] || []).push(l); }); return r; }
const cxDims = sz => String(sz).split(/[\/хx×]/).map(Number).filter(n => n > 0);
// строки «Набор» и «Двойники» прайса: [высота, ширина, толщина, цена, двойник]
const SETS = [[60, 40, 8, 39700], [80, 40, 5, 37900], [80, 40, 8, 44800], [90, 45, 8, 47000], [100, 50, 5, 43000], [100, 50, 8, 52200], [110, 50, 8, 56350], [100, 60, 8, 63300], [120, 50, 8, 62000], [120, 60, 8, 68600], [100, 50, 5, 50000, 1], [100, 50, 8, 59200, 1], [120, 60, 8, 75100, 1]];
let setOpen = false;
function applySet(i, port) {
  const [h, w, t, , d] = SETS[i];
  applyConfig({form:d ? 'gh1' : 'g1', size:d ? [h, w, t] : [w, h, t], fb:[{lenMode:'std', fill:'soil'}], pw:d ? 240 : 200, pd:d ? 240 : 230}, true);
  const m = mon(); S.decals = port ? (d ? [{id:uid++, kind:'portrait', cx:m.sw * 0.27, cy:m.sh * 0.52, w:Math.round(m.sh * 0.5), h:Math.round(m.sh * 0.65), rot:0, shape:'oval', pt:'portrait', src:null}, {id:uid++, kind:'text', role:'metrika', text:DEF_TXT[2], font:'Forum', fs:6, cx:m.sw * 0.68, cy:m.sh * 0.52, rot:0, cut:false}] : defaultDecals(m)) : [];
  S.back = []; delete S.decNone; S.dl = {w:m.sw, h:m.sh, dbl:isDbl(m.form), form:m.form}; fitAll(); commit(); setView('cx');
}
function applyComplex(id, vi) {
  const C = CX.find(x => x.id === id), mk = C && (window.CXB || {})[id]; if (!mk) return; const V = C.vars[vi] || C.vars[0], ix = C.vars.indexOf(V), B = mk(ix), L = cxLinesByCat(V);
  applyConfig({form:B.form, size:B.size, fb:[], pw:B.beds && B.beds.length > 1 ? 280 : 200, pd:240}, true);
  const m = mon(), b = L.base && cxDims(L.base[0][1]);
  Object.assign(m, {sx:B.sx || 0, sy:B.sy || 0, sz:B.sz || 0, trim:B.trim || null, trim0:[B.size[0], B.size[1]], bush:B.bush || null, cxSt:B.cxSwap ? 'color' : null, baseOn:true, autoBase:false, stS:null, stB:null}, b && b.length === 3 ? {bl:b[0], bw:b[1], bh:b[2]} : {});
  const add = o => { const q = Object.assign({id:uid++, x:0, z:0, rot:0, stone:null, pol:false, fancy:false, v:0}, o); S.objs.push(q); return q; };
  const f = L.fb && cxDims(L.fb[0][1]), p = L.slab && cxDims(L.slab[0][1]), sn = n => /лезник/i.test(n) ? 'ua_leznik' : /покост/i.test(n) ? 'ua_pokost' : null, fr = m.bw / 2;
  if (f && f.length >= 2) (B.beds || [0]).forEach((lx, i) => { // длина в прайсе — боковая палка, передняя палка снаружи
    add({type:'flowerbed', ftype:'classic', fh:10, w:f[1], fw:f[1], l:f[0] + FB_PL - (p ? FB_REST : 0), lx, auto:true, lenMode:'custom', attach:true, fill:'grass'});
    if (p && p.length === 3) add({type:'slab', stype:'flat', mode:'cover', fbi:i, auto:false, attach:true, l:p[0], w:p[1], t:p[2], stone:B.slabStone || sn(L.slab[0][0])});
  });
  for (const q of B.parts || []) add(Object.assign({type:'arch', kind:'part', attach:true, auto:false}, JSON.parse(JSON.stringify(q)), {stone0:q.stone || null}));
  fitAll();
  const at = q => { const z = q.front != null ? fr + q.front : q.lz || 0; return {x:m.x + (q.lx || 0), z:m.z + z, attach:q.front == null}; };
  if (B.cube) add(Object.assign({type:'cube', v:B.cube.v}, at(B.cube)));
  for (const q of B.vases || []) add(Object.assign({type:'vase', v:q.v, ped:false, fl:q.fl || 'none', stone:q.stone || null}, at(q), q.free ? {free:1, vh:q.h} : {}));
  for (const q of B.lamps || []) add(Object.assign({type:'lamp', v:q.v}, at(q)));
  S.decals = (B.dlay || []).map(([k, fx, fy, v, t, col]) => k === 'g' ? {id:uid++, kind:'gfx', cat:'g', n:t, w:v, ar:col, cx:+(m.sw * fx).toFixed(1), cy:+(m.sh * fy).toFixed(1), rot:0, def:1} : k === 'r' ? {id:uid++, kind:'portrait', cx:+(m.sw * fx).toFixed(1), cy:+(m.sh * fy).toFixed(1), w:v, h:Math.round(v * 1.3), rot:0, shape:'rect', pt:'portrait', src:null} : {id:uid++, kind:'text', role:k === 'e' ? 'text' : 'metrika', text:t, font:col ? 'Old Standard TT' : 'PT Serif', color:col ? 'gold' : 'auto', fs:v, cx:+(m.sw * fx).toFixed(1), cy:+(m.sh * fy).toFixed(1), rot:0, cut:false});
  S.back = []; delete S.decNone; S.dl = {w:m.sw, h:m.sh, dbl:isDbl(m.form), form:m.form};
  fitAll();
  S.cx = {id, vi:ix, sig:cxSigs()}; commit(); setView('cx');
}
function priceItems() {
  const groups = [['Памятник',[]],['Цветник и плита',[]],['Благоустройство',[]],['Декор',[]],['Оформление',[]]];
  const G = n => groups.find(g => g[0] === n)[1];
  const gOf = {monument:'Памятник', flowerbed:'Цветник и плита', slab:'Цветник и плита', table:'Благоустройство', bench:'Благоустройство'};
  const cx = cxCur(), cxL = cx ? cxLinesByCat(cx.V) : null, cxNow = cx ? cxSigs() : null, keep = c => !cx || !cxL[c] || cxNow[c] !== S.cx.sig[c]; // keep = считать по деталям
  for (const o of S.objs) G(o.type === 'arch' ? (o.kind === 'balustrade' ? 'Благоустройство' : 'Памятник') : gOf[o.type] || 'Декор').push(...objItems(o).filter(it => keep(itemCat(o, it))));
  if (cx) for (const c in cxL) if (c === 'extra' || !keep(c)) G(CX_G[c] || 'Памятник').push(...cxL[c].map(l => ({n:`${l[0]}${l[1] ? ' ' + l[1] + (/х/.test(l[1]) || /^\d+$/.test(l[1]) ? ' см' : ' см') : ''} — ${cx.C.name}`, p:l[2], cx:1})));
  if (S.fence.on) { const tp = S.fence.type || 'posts', n = fencePosts(), p = P.posts[S.fence.post] || P.posts[0], s = partStone(S.fence); G('Благоустройство').push({n:`Ограда: ${p.n.toLowerCase()}, ${n} шт.`, p:n * (s.cv ? redPrice('bar', [p.h, 12, 12]).p : p.p * s.k), est:!!s.est}); if (S.fence.ball || ['o2', 'o3', 'o4'].includes(tp)) G('Благоустройство').push({n:`Шары на столбики, ${n} шт.`, p:n * P.ball}); if (tp !== 'posts') { const L = fenceLen(), ft = FENCE_T.find(t => t[0] === tp); const fm = +(P.fenceM || {})[tp] || 0; G('Благоустройство').push({n:`${ft[1]}, ${L.toFixed(1).replace('.', ',')} пог. м${fm ? '' : ' — цена по запросу'}`, p:L * fm, est:true}); } }
  if (S.mplate && S.mplate !== 'none') G('Благоустройство').push({n:`Плиты установочные 2 шт. (${MP_W}×${MP_D}×${MP_H} см, рисунок «${S.mplate === 'brick' ? 'кирпич' : 'плитка'}»)`, p:P.mountPlate || 0});
  if (S.surface === 'tiles') { const a = tileArea(); G('Благоустройство').push({n:`Плитка (Индия), ${a.toFixed(2).replace('.', ',')} м²`, p:a * P.tileM2}); }
  const E = G('Оформление');
  for (const [arr, sfx] of [[S.decals, ''], [S.back || [], ' — тыльная сторона']]) {
    let metr = false, let20 = 0, paint = 0; const part = [], cuts = [];
    for (const d of arr) {
      if (d.kind === 'text') { if (d.cut) cuts.push(d); else if (d.role === 'metrika') metr = true; else let20 += letters(d.text); if (txtColor(d, mon()) !== '#e9e5dc' && txtColor(d, mon()) !== '#f3eee3') paint += letters(d.text); }
      else if (d.kind === 'portrait') part.push({n:PT_NAMES[d.pt] + sfx, p:P.engr[d.pt]});
      else part.push({n:`${CAT_NAMES[d.cat]} ${gfxNo(d)}${d.cat === 'g' ? (Math.max(d.w, d.w*d.ar) > 20 ? ', большая' : ', средняя') : ''}${sfx}`, p:gfxPrice(d)});
    }
    if (metr) part.unshift({n:'Метрика: ФИО и даты' + sfx, p:P.engr.metrika});
    for (const d of cuts) { const n = letters(d.text); if (!n) continue; const t = d.text.replace(/\s+/g, ' ').trim(); part.push({n:`Резные буквы «${t.length > 28 ? t.slice(0, 27) + '…' : t}»: ${n} шт. × ${rub(P.engr.cutLetter)}${sfx}`, p:n * P.engr.cutLetter}); }
    if (let20) part.push({n:`Текст, ${let20} букв${sfx}`, p:let20 * P.engr.letter});
    if (paint && P.engr.paintLetter > 0) part.push({n:`Покраска букв (краска / золото), ${paint} букв${sfx}`, p:paint * P.engr.paintLetter}); // в прайсе цены нет: считаем, только если её вписали
    E.push(...part);
  }
  // правки сотрудника для этого заказа: своя цена строки, свои строки, скидка
  const ov = S.ovr || {};
  for (const [, arr] of groups) for (const i of arr) if (ov[i.n] != null) { i.base = i.p; i.p = ov[i.n]; i.est = false; i.ovr = true; }
  for (const x of S.extra || []) { const it = {n:x.n || 'Без названия', p:+x.p || 0, xid:x.id}, g = groups.find(g => g[0] === (x.g || 'Дополнительно')); if (g) g[1].push(it); else groups.push([x.g || 'Дополнительно', [it]]); }
  const out = groups.filter(g => g[1].length), d = S.disc;
  if (d && +d.v > 0) { const sub = totalOf(out), v = Math.min(sub, d.pct ? Math.round(sub * Math.min(100, +d.v) / 100) : +d.v); out.push(['Скидка', [{n:d.pct ? `Скидка ${+d.v}%` : 'Скидка', p:-v, disc:true}]]); }
  return out;
}
const totalOf = gs => gs.reduce((s, g) => s + g[1].reduce((a, i) => a + i.p, 0), 0);

/* ---------------- geometry helpers ---------------- */
function size(o) { // l = along x, w = along z (before rotation)
  switch (o.type) {
    case 'monument': { const f = monFoot(o); return {l:f.w, w:f.d, h:stelaY(o) + o.sh}; }
    case 'flowerbed': return {l:o.w, w:o.l, h:o.fh || FB_H};
    case 'slab': return {l:o.w, w:o.l, h:o.t * (o.stype === 'steps' ? 2 : 1) + (o.stype === 'pillow' || o.stype === 'roof' ? 4 : 0)};
    case 'vase': { const v = P.vases[o.v]; const d = Math.max(v.sq ? 14 : Math.round(v.h * 0.5), o.ped ? 20 : 0); return {l:d, w:d, h:v.h + (o.ped ? 20 : 0)}; }
    case 'arch': { if (isPart(o)) { const b = partBox(o); return {l:2 * Math.max(-b.x0, b.x1), w:2 * Math.max(-b.z0, b.z1), h:partY(o) + b.h}; } if (o.kind === 'pillar') return {l:o.w, w:mon().st + 4, h:o.h + (o.attach ? baseTop() : 0)}; if (o.kind === 'cross') return {l:o.w, w:9, h:o.h + (o.attach ? baseTop() : 0)}; if (o.kind === 'post') { const [h, w, t] = postSz(o); return {l:w, w:t, h}; } if (o.kind === 'column') return {l:o.c + 8, w:o.c + 8, h:o.h}; if (o.kind === 'balustrade') return {l:o.len, w:o.c + 8, h:o.h + 8};
      return {l:o.w + 2 * o.c + (o.kind === 'kiot' ? 18 : o.kind === 'portal' ? 18 : 4), w:o.c + (o.kind === 'arch' ? 6 : 16), h:o.h}; }
    case 'thuja': return {l:30, w:30, h:o.h || 160};
    case 'lamp': return {l:14, w:14, h:30};
    case 'cube': { const s = P.cubes[o.v].s.split('/').map(Number); return {l:s[0], w:s[1], h:s[2]}; }
    case 'book': { const v = P.books[o.v]; return {l:v.l, w:24, h:24}; }
    case 'table': { const v = P.tables[o.v]; return tStyle(o) === 'round' ? {l:v.l, w:v.l, h:75} : {l:v.l, w:v.w, h:75}; }
    case 'bench': { const st = tStyle(o); if (st === 'wood') { const v = P.metalBench[o.v] || P.metalBench[0]; return {l:v.l, w:36, h:47}; } if (st === 'metal') { const v = P.metalBench[o.v] || P.metalBench[0]; return {l:v.l + 6, w:58, h:92}; } const v = P.benches[o.v]; return st === 'arc' ? {l:Math.round(v.l * 1.05), w:Math.round(v.l * 0.42), h:45} : {l:v.l, w:v.w + 2, h:45}; }
  }
  return {l:20, w:20, h:20};
}
function ext(o, x = o.x, z = o.z) { const s = size(o), sw = (o.rot / 90) % 2 === 1; const hx = (sw ? s.w : s.l) / 2, hz = (sw ? s.l : s.w) / 2; return {hx, hz, h:s.h, x0:x - hx, x1:x + hx, z0:z - hz, z1:z + hz}; }
function inFlowerbed(o) { return S.objs.some(f => f.type === 'flowerbed' && Math.abs(f.x - o.x) < ext(f).hx && Math.abs(f.z - o.z) < ext(f).hz); }
function outside(o) { const e = ext(o), W = S.plot.w/2, D = S.plot.d/2; return e.x0 < -W - 0.5 || e.x1 > W + 0.5 || e.z0 < -D - 0.5 || e.z1 > D + 0.5; }

/* ---------------- images & stone faces ---------------- */
const imgs = {};
let composeQueued = false;
const ASSET_V = '20261225b';
/* фрезерные стелы ЧПУ: текстуры (fzx*), карты высот (fzh*) и миниатюры (fzt*) лежат в общих листах, картинка модели вырезается из листа */
const FZA = window.FZA || {}, FZP = {t:'fzx', h:'fzh', s:'fzt'}, fzSheets = {}, fzURL = {}, fzWait = {};
const fzKey = (k, f) => k + ':' + f, fzFile = (k, r) => 'forms/' + (typeof r[0] === 'string' ? r[0] : FZP[k] + r[0]) + '.webp';
/* загрузка картинки с повторами: обрыв, отказ сервера или зависшее соединение не оставляют модель без резьбы */
const NET = {bad:new Set()};
function loadImg(im, url, n = 0) {
  let done = false; const next = () => { if (done) return; done = true; clearTimeout(tm); if (n < 6) setTimeout(() => loadImg(im, url, n + 1), [400, 1000, 2500, 5000, 8000, 12000][n]); else { NET.bad.add(im); im._url = url; busyUI(); } };
  const tm = setTimeout(next, 25000 + n * 10000);
  im.addEventListener('load', () => { if (!done && im.naturalWidth) { done = true; clearTimeout(tm); NET.bad.delete(im); busyUI(); } }, {once:true});
  im.onerror = next; im.src = url + (n ? (url.includes('?') ? '&' : '?') + 'r=' + n + Date.now().toString(36) : '');
}
document.addEventListener('error', e => { const el = e.target; if (!el || el.tagName !== 'IMG' || !/^(https?:|forms|parts|gfx|stone)/.test(el.getAttribute('src') || '')) return; const n = +(el.dataset.rt || 0); if (n >= 5) return; el.dataset.rt = n + 1; const u = el.getAttribute('src').replace(/[?&]rt=\w+/, ''); setTimeout(() => { el.src = u + (u.includes('?') ? '&' : '?') + 'rt=' + (n + 1); }, 500 * 2 ** n); }, true); // миниатюры тоже догружаем
document.addEventListener('click', e => { if (e.target.closest('[data-retry]')) retryImgs(); });
function retryImgs() { const a = [...NET.bad]; NET.bad.clear(); a.forEach(im => loadImg(im, im._url, 1)); busyUI(); }
function stelaPending(m) { // картинки, без которых выбранная стела ещё не готова
  if (!m) return []; const sh = SH[m.form]; if (!sh || sh.gen || sh.plain) return [];
  const V = sh.vol, q = FZ(m.form) ? [fzImg('t', m.form), sh.keepTex ? null : fzImg('h', m.form)] : [getImg(`forms/f${m.form}.webp`)]; if (V) for (const k of ['hb', 'b', 's']) if (V[k]) q.push(getImg(V[k] + '?v=' + ASSET_V));
  return q.filter(im => im && !ready(im));
}
function busyUI() { const el = document.getElementById('busy'); if (!el) return; const p = stelaPending(mon()), bad = p.length && (NET.bad.size > 0); el.hidden = !p.length; if (p.length) el.innerHTML = bad ? 'Модель не загрузилась: нет связи. <button class="btn sm" data-retry>Повторить</button>' : '<i></i>Загружаю модель…'; }
function fzSlice(k, f) {
  const A = FZA[k], r = A && A[1][f]; if (!r) return;
  const sk = fzFile(k, r);
  const sh = fzSheets[sk] || (fzSheets[sk] = (() => { const im = new Image(); im.decoding = 'async'; im.onload = () => { for (const key in fzWait) { const [kk, g] = key.split(':'); if (fzFile(kk, FZA[kk][1][g]) === sk) fzCut(kk, g); } }; loadImg(im, sk + '?v=' + ASSET_V); return im; })());
  fzWait[fzKey(k, f)] = 1; if (sh.complete && sh.naturalWidth) fzCut(k, f);
}
function fzCut(k, f) {
  const key = fzKey(k, f), r = FZA[k][1][f], sh = fzSheets[fzFile(k, r)]; delete fzWait[key]; if (fzURL[key]) return;
  const c = document.createElement('canvas'); c.width = r[3]; c.height = r[4]; c.getContext('2d').drawImage(sh, r[1], r[2], r[3], r[4], 0, 0, r[3], r[4]);
  let u; try { u = c.toDataURL(k === 'h' ? 'image/png' : 'image/webp', 0.95); } catch (e) { u = c.toDataURL(); } if (u.length < 30) u = c.toDataURL(); fzURL[key] = u;
  const im = imgs[k === 't' ? 'forms/f' + f + '.webp' : 'fz' + k + ':' + f]; if (im && !im.src) im.src = u;
  if (k === 's') document.querySelectorAll('img[data-fz="' + f + '"]').forEach(el => { el.src = u; });
}
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const fzSrc = f => SH[f] && SH[f].cnc && SH[f].cnc.t ? SH[f].cnc.t + '?v=' + ASSET_V : SH[f] && SH[f].vol ? SH[f].vol.f + '?v=' + ASSET_V : fzURL[fzKey('s', f)] || (fzSlice('s', f), BLANK);
function fzImg(k, f) { // texture ('t') or height map ('h') of a CNC model as an Image
  const V = SH[f] && (SH[f].vol || SH[f].cnc); if (V && (V.f || V.t)) return getImg((k === 't' ? (V.f || V.t) : (V.hf || V.h)) + '?v=' + ASSET_V);
  const src = k === 't' ? 'forms/f' + f + '.webp' : 'fz' + k + ':' + f; if (imgs[src]) return imgs[src];
  const im = new Image(); im.decoding = 'async'; im.onload = () => { scheduleCompose(); if (fOpen) renderBoard(); }; imgs[src] = im;
  const u = fzURL[fzKey(k, f)]; if (u) im.src = u; else fzSlice(k, f); return im;
}
function getImg(src) {
  if (imgs[src]) return imgs[src];
  const fzm = /^forms\/f(z\w+)\.webp$/.exec(src);
  if (fzm && (FZA.t && FZA.t[1][fzm[1]] || SH[fzm[1]] && (SH[fzm[1]].vol || SH[fzm[1]].cnc))) return fzImg('t', fzm[1]);
  const im = new Image(); im.decoding = 'async';
  im.onload = () => { scheduleCompose(); if (fOpen) renderBoard(); };
  imgs[src] = im; const u = /^forms\//.test(src) && !/\?v=/.test(src) ? src + '?v=' + ASSET_V : src; if (/^data:|^blob:/.test(u)) im.src = u; else loadImg(im, u); return im;
}
const ready = im => im && (im instanceof HTMLCanvasElement || (im.complete && im.naturalWidth > 0));
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
const granCache = {}, STONE_IMG = {};
function flattenTile(d, N, r = 56) { // even out large-scale light/dark patches so tile repeats don't show as a grid
  const L = new Float32Array(N * N); let mean = 0;
  for (let i = 0; i < N * N; i++) { L[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]; mean += L[i]; } mean /= N * N;
  const T = new Float32Array(N * N), B = new Float32Array(N * N), w = 2 * r + 1;
  for (let y = 0; y < N; y++) { let s = 0; for (let k = -r; k <= r; k++) s += L[y * N + ((k + N) % N)]; for (let x = 0; x < N; x++) { T[y * N + x] = s / w; s += L[y * N + (x + r + 1) % N] - L[y * N + (x - r + N) % N]; } }
  for (let x = 0; x < N; x++) { let s = 0; for (let k = -r; k <= r; k++) s += T[((k + N) % N) * N + x]; for (let y = 0; y < N; y++) { B[y * N + x] = s / w; s += T[((y + r + 1) % N) * N + x] - T[((y - r + N) % N) * N + x]; } }
  for (let i = 0; i < N * N; i++) { const f = Math.max(0.7, Math.min(1.4, mean / Math.max(1, B[i]))); d[i * 4] = Math.min(255, d[i * 4] * f); d[i * 4 + 1] = Math.min(255, d[i * 4 + 1] * f); d[i * 4 + 2] = Math.min(255, d[i * 4 + 2] * f); }
}
function granite(id) { // 512px canvas = 40 cm of stone (procedural) or 30 cm (catalog swatch)
  if (granCache[id]) return granCache[id];
  if (STONE_IMG[id]) { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.drawImage(STONE_IMG[id], 0, 0, 512, 512); const im = x.getImageData(0, 0, 512, 512); flattenTile(im.data, 512); x.putImageData(im, 0, 0); c._data = im.data; c._N = 512; c._cm = 21; return granCache[id] = c; }
  const g = GRAIN[id] || GRAIN.ua_gabbro, N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  x.fillStyle = g.b; x.fillRect(0, 0, N, N);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tot = g.d.reduce((a, d) => a + d[1], 0);
  for (let i = 0; i < 26000; i++) {
    let r = rnd() * tot, col = g.d[0][0]; for (const d of g.d) { if ((r -= d[1]) <= 0) { col = d[0]; break; } }
    const s = g.s * (0.35 + rnd() * rnd() * 2.2), px = rnd() * N, py = rnd() * N;
    x.globalAlpha = 0.45 + rnd() * 0.5; x.fillStyle = col; x.beginPath();
    const k = 3 + (rnd() * 3 | 0), a0 = rnd() * 6.28;
    for (let j = 0; j < k; j++) { const a = a0 + j / k * 6.28, rr = s * (0.6 + rnd() * 0.6); const X = px + Math.cos(a) * rr, Y = py + Math.sin(a) * rr; j ? x.lineTo(X, Y) : x.moveTo(X, Y); }
    x.closePath(); x.fill();
    if (px < s * 2 || py < s * 2) { x.save(); x.translate(px < s * 2 ? N : 0, py < s * 2 ? N : 0); x.fill(); x.restore(); }
  }
  x.globalAlpha = 1;
  const id2 = x.getImageData(0, 0, N, N), d = id2.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 10; d[i] = clamp(d[i] + n, 0, 255); d[i+1] = clamp(d[i+1] + n, 0, 255); d[i+2] = clamp(d[i+2] + n, 0, 255); }
  x.putImageData(id2, 0, 0);
  c._data = d; c._N = N; c._cm = GR_CM;
  return granCache[id] = c;
}
const granUrl = id => { const c = granite(id); return c._url || (c._url = c.toDataURL('image/jpeg', 0.7)); };
const faceCache = {};
const backCache = {};
function backFace(m, CW, CH) { // plain polished back: stone pattern inside the mirrored contour
  const st = partStone(m, 'stS'), key = [m.form, st.id, m.sw, m.sh, CW, CH].join('|');
  if (backCache[key]) return backCache[key];
  for (const k in backCache) delete backCache[k];
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const x = c.getContext('2d'), G = granite(st.id), pat = x.createPattern(G, 'repeat'), sc = CW / m.sw * G._cm / G._N;
  pat.setTransform(new DOMMatrix().translate(CW * 0.37, CH * 0.21).scale(sc, sc)); x.fillStyle = pat;
  tracePolys(x, m.form, p => (1 - p) * CW, p => (1 - p) * CH); x.fill();
  return backCache[key] = c;
}
function stoneFace(m, CW, CH) {
  const st = partStone(m, 'stS'), key = [m.form, st.id, m.sw, m.sh, CW, CH].join('|');
  if (faceCache[key]) return faceCache[key];
  const plain = SH[m.form].gen || SH[m.form].plain;
  const im = plain ? null : getImg(`forms/f${m.form}.webp`); if (!plain && !ready(im)) return null;
  for (const k in faceCache) delete faceCache[k];
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  if (plain) {
    const x = c.getContext('2d'), G = granite(st.id), pat = x.createPattern(G, 'repeat'), sc = CW / m.sw * G._cm / G._N;
    pat.setTransform(new DOMMatrix().scale(sc, sc)); x.fillStyle = pat;
    tracePolys(x, m.form, p => p * CW, p => (1 - p) * CH); x.fill();
    const gr = x.createLinearGradient(0, 0, CW, CH); gr.addColorStop(0, 'rgba(255,255,255,.05)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.08)'); x.globalCompositeOperation = 'source-atop'; x.fillStyle = gr; x.fillRect(0, 0, CW, CH);
    return faceCache[key] = c;
  }
  const fzH = FZ(m.form) ? fzImg('h', m.form) : null; if (fzH && !ready(fzH)) return null;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, CW, CH);
  if (SH[m.form].keepTex) return faceCache[key] = c; // скульптура / литьё — как на фото
  const sgn = SH[m.form].cnc && SH[m.form].cnc.up > 0; // фигура выступает вперёд: 128 — полированная плоскость
  let HD = null; if (fzH) { const hc = document.createElement('canvas'); hc.width = CW; hc.height = CH; const hx = hc.getContext('2d'); hx.imageSmoothingQuality = 'high'; hx.drawImage(fzH, 0, 0, CW, CH); HD = hx.getImageData(0, 0, CW, CH).data; }
  const id = x.getImageData(0, 0, CW, CH), d = id.data, G = granite(st.id), gd = G._data, N = G._N;
  let sum = 0, cnt = 0;
  for (let i = 0; i < d.length; i += 64) if (d[i+3] > 200) { sum += (0.3*d[i] + 0.59*d[i+1] + 0.11*d[i+2]) / 255; cnt++; }
  const Lb = cnt ? Math.min(0.3, sum / cnt) : 0.15;
  const gxk = m.sw / CW / G._cm * N, gyk = m.sh / CH / G._cm * N;
  for (let y = 0; y < CH; y++) {
    const gy = ((y * gyk) | 0) % N;
    for (let xx = 0; xx < CW; xx++) {
      const i = (y * CW + xx) * 4; if (!d[i+3]) continue;
      const gi = (gy * N + ((xx * gxk) | 0) % N) * 4;
      const L = (0.3*d[i] + 0.59*d[i+1] + 0.11*d[i+2]) / 255;
      const f = HD ? 1 : clamp(1 + (L - Lb) * 1.5, 0.6, 1.7);
      const t = HD ? clamp((sgn ? Math.abs(HD[i] - 128) * 2 : HD[i]) / 255 * 30 - (sgn ? 0.35 : 0), 0, 1) : clamp((L - Lb - 0.07) / 0.28, 0, 1), tt = t * t * (3 - 2 * t);
      const gl = clamp(L * 255 * 1.06, 0, 255);
      d[i]   = clamp(gd[gi] * f * (1 - tt) + (gl * 0.72 + gd[gi] * 0.28 + 18) * tt, 0, 255);
      d[i+1] = clamp(gd[gi+1] * f * (1 - tt) + (gl * 0.72 + gd[gi+1] * 0.28 + 18) * tt, 0, 255);
      d[i+2] = clamp(gd[gi+2] * f * (1 - tt) + (gl * 0.72 + gd[gi+2] * 0.28 + 18) * tt, 0, 255);
    }
  }
  x.putImageData(id, 0, 0);
  return faceCache[key] = c;
}
let phCanvas = null, phRect = null;
function placeholder(rect) {
  if (rect ? phRect : phCanvas) return rect ? phRect : phCanvas;
  const c = document.createElement('canvas'); c.width = 300; c.height = 390; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 300, 390);
  x.strokeStyle = '#9a9a9a'; x.lineWidth = 5; if (rect) x.strokeRect(8, 8, 284, 374); else { x.beginPath(); x.ellipse(150, 195, 138, 183, 0, 0, Math.PI * 2); x.stroke(); }
  x.strokeStyle = '#6e6e6e'; x.lineWidth = 4; x.beginPath(); x.ellipse(150, 150, 50, 64, 0, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.moveTo(62, 330); x.quadraticCurveTo(70, 238, 150, 232); x.quadraticCurveTo(230, 238, 238, 330); x.stroke();
  x.fillStyle = '#8a8a8a'; x.font = '600 30px "PT Sans",sans-serif'; x.textAlign = 'center'; x.fillText('фото', 150, 300);
  return rect ? phRect = c : phCanvas = c;
}
const procCache = {};
function procImg(d) {
  const key = [d.id, d.shape, d.pt, d.src ? d.src.length + d.src.slice(-40) : 'ph', (d.w / d.h).toFixed(2)].join('|');
  if (procCache[key]) return procCache[key];
  const src = d.src ? getImg(d.src) : placeholder(d.shape === 'rect'); if (!ready(src)) return null;
  const W = 480, Hh = Math.round(480 * d.h / d.w), c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const x = c.getContext('2d'), sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
  const s = Math.max(W / sw, Hh / sh); x.drawImage(src, (W - sw * s) / 2, (Hh - sh * s) / 2, sw * s, sh * s);
  if (d.pt !== 'color') {
    const id = x.getImageData(0, 0, W, Hh), p = id.data;
    for (let i = 0; i < p.length; i += 4) { const L = 0.3*p[i] + 0.59*p[i+1] + 0.11*p[i+2]; const v = clamp((L - 128) * 1.2 + 128, 0, 255); p[i] = p[i+1] = p[i+2] = v; }
    x.putImageData(id, 0, 0);
  }
  x.globalCompositeOperation = 'destination-in';
  if (!d.src) { x.fillStyle = '#000'; x.fillRect(0, 0, W, Hh); }
  else if (d.shape === 'oval') {
    x.save(); x.translate(W / 2, Hh / 2); x.scale(1, Hh / W);
    const g = x.createRadialGradient(0, 0, W * 0.36, 0, 0, W * 0.5); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(-W / 2, -W / 2, W, W); x.restore();
  } else { x.fillStyle = '#000'; x.beginPath(); x.roundRect ? x.roundRect(0, 0, W, Hh, 12) : x.rect(0, 0, W, Hh); x.fill(); }
  c._url = c.toDataURL('image/png');
  return procCache[key] = c;
}
const lumCache = {};
function stoneLum(id) { if (lumCache[id] !== undefined) return lumCache[id]; const G = granite(id), d = G._data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 37) { s += (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255; n++; } return lumCache[id] = s / n; }
const isLightStone = m => stoneLum(partStone(m, 'stS').id) > 0.22;
const isPale = m => stoneLum(partStone(m, 'stS').id) > 0.38;   // светлый камень: рисунок и буквы тёмные; красные и коричневые — светлые
function stonePad(m, k, a) { const G = granite(partStone(m, 'stS').id); if (!G._avg) { const d = G._data; let q = [0, 0, 0], n = 0; for (let i = 0; i < d.length; i += 148) { q[0] += d[i]; q[1] += d[i + 1]; q[2] += d[i + 2]; n++; } G._avg = q.map(v => v / n); } return `rgba(${G._avg.map(v => Math.min(255, Math.round(v * k))).join(',')},${a})`; }
const TXT_C = [['auto', 'Авто (по цвету камня)'], ['white', 'Белая гравировка'], ['gold', 'Золото'], ['black', 'Чёрная краска']];
function txtColor(d, m) { const c = d.color || 'auto'; return c === 'gold' ? '#d8b24c' : c === 'black' ? '#151515' : c === 'white' ? (d.cut ? '#f3eee3' : '#e9e5dc') : isPale(m) ? '#151515' : isLightStone(m) ? '#fff4dc' : (d.cut ? '#f3eee3' : '#e9e5dc'); }
const decH = d => d.kind === 'portrait' ? d.h : d.w * (d.ar || 1);
function decImg(d) { return d.kind === 'portrait' ? procImg(d) : getImg(`gfx/${d.cat}${d.n}.webp`); }
/* резная (рубленая) буква: V-образный рез — две грани, одна на свету, другая в тени, дно реза тёмное, камень внутри матовый */
const carveCache = new Map();
function carvedText(d, fpx, col) {
  const key = [d.text, d.font, Math.round(fpx * 4), col].join('|'); if (carveCache.has(key)) return carveCache.get(key);
  const L = d.text.split('\n'), lh = fpx * 1.15, font = `${fpx}px "${d.font}"`, mc = document.createElement('canvas'), mx = mc.getContext('2d'); mx.font = font;
  const pad = Math.ceil(fpx * 0.25), W = Math.ceil(Math.max(1, ...L.map(t => mx.measureText(t).width))) + 2 * pad, H = Math.ceil(lh * L.length) + 2 * pad;
  if (W * H > 9e6) return null;
  mc.width = W; mc.height = H; mx.font = font; mx.textAlign = 'center'; mx.textBaseline = 'middle'; mx.fillStyle = '#fff';
  L.forEach((t, i) => mx.fillText(t, W / 2, H / 2 + (i - (L.length - 1) / 2) * lh));
  const md = mx.getImageData(0, 0, W, H), a = new Float32Array(W * H); for (let i = 0; i < a.length; i++) a[i] = md.data[i * 4 + 3] / 255;
  const r = Math.max(1, Math.round(fpx * 0.035)), h = boxBlur(boxBlur(a, W, H, r), W, H, r); // глубина реза растёт к середине штриха
  const c0 = parseInt(col.slice(1, 3), 16), c1 = parseInt(col.slice(3, 5), 16), c2 = parseInt(col.slice(5, 7), 16), K = fpx * 0.9, Lx = -0.48, Ly = -0.58, Lz = 0.66;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, o = i * 4, al = a[i]; if (al < 0.01) { md.data[o + 3] = 0; continue; }
    const gx = (h[y * W + Math.min(W - 1, x + 1)] - h[y * W + Math.max(0, x - 1)]) * 0.5 * K / r, gy = (h[Math.min(H - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x]) * 0.5 * K / r;
    const nl = Math.hypot(gx, gy, 1), sh = Math.max(0, (gx * Lx + gy * Ly + Lz) / nl), deep = Math.min(1, h[i] * 1.25), f = (0.42 + 0.78 * sh) * (1 - 0.28 * deep * deep);
    const sp = 62 * sh * sh * (1 - 0.5 * deep); md.data[o] = Math.min(255, c0 * f + sp); md.data[o + 1] = Math.min(255, c1 * f + sp); md.data[o + 2] = Math.min(255, c2 * f + sp * 0.9); md.data[o + 3] = Math.min(255, al * 255); }
  mx.putImageData(md, 0, 0);
  if (carveCache.size > 120) carveCache.delete(carveCache.keys().next().value);
  carveCache.set(key, mc); return mc;
}
function drawDecal(ctx, d, ppc, CH) {
  ctx.save(); ctx.translate(d.cx * ppc, CH - d.cy * ppc); ctx.rotate((d.rot || 0) * Math.PI / 180);
  if (d.kind === 'text') {
    const fpx = d.fs * ppc; ctx.font = `${fpx}px "${d.font}"`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const L = d.text.split('\n'), lh = fpx * 1.15;
    const col = txtColor(d, mon()), dark = col === '#151515';
    if (d.cut && fpx >= 9) { const cv = carvedText(d, fpx, col); if (cv) { ctx.drawImage(cv, -cv.width / 2, -cv.height / 2); ctx.restore(); return; } }
    if (dark || col === '#d8b24c' || col === '#fff4dc') { // под буквами на пёстром камне — ровный тон самого камня: зерно не мешает читать
      const pad = dark ? stonePad(mon(), 1.95, 0.8) : stonePad(mon(), 0.42, 0.66);
      ctx.lineJoin = 'round'; ctx.strokeStyle = pad; ctx.lineWidth = fpx * (dark ? 0.42 : 0.3); ctx.shadowColor = pad; ctx.shadowBlur = fpx * 0.3;
      L.forEach((s2, i) => ctx.strokeText(s2, 0, (i - (L.length - 1) / 2) * lh)); ctx.shadowBlur = 0; ctx.strokeStyle = col; ctx.lineWidth = fpx * (dark ? 0.065 : 0.03); L.forEach((s2, i) => ctx.strokeText(s2, 0, (i - (L.length - 1) / 2) * lh));
    } else if (d.cut) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowOffsetY = fpx * 0.05; ctx.shadowBlur = fpx * 0.04; }
    else { if ((S.decals.includes(d) ? S.decals : S.back || []).some(q => q !== d && q.kind !== 'text' && Math.abs(q.cx - d.cx) < q.w / 2 && Math.abs(q.cy - d.cy) < decH(q) / 2 + d.fs * 0.4)) { ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(8,8,8,.62)'; ctx.lineWidth = fpx * 0.34; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = fpx * 0.3; L.forEach((s2, i) => ctx.strokeText(s2, 0, (i - (L.length - 1) / 2) * lh)); } // надпись поверх рисунка: тёмная подложка, чтобы читалась
      ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = fpx * 0.06; }
    ctx.fillStyle = col;
    L.forEach((s, i) => ctx.fillText(s, 0, (i - (L.length - 1) / 2) * lh));
  } else {
    const im = decImg(d); if (d.flip) ctx.scale(-1, 1);
    if (ready(im)) { const w = d.w * ppc, h = decH(d) * ppc, light = isPale(mon()), mott = isLightStone(mon()), photo = d.kind === 'portrait' && d.pt === 'color' && d.src; if (d.kind === 'portrait' && !d.src) ctx.globalAlpha = 0.75;
      if (photo) { ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(im, -w / 2, -h / 2, w, h); }
      else if (light) { const b = Math.max(1, Math.min(w, h) * 0.012), ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = ga * 0.8; ctx.filter = `blur(${b * 1.6}px)`; ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'multiply'; ctx.filter = 'invert(1)'; ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.filter = 'none'; }
      else if (mott) { const b = Math.max(1, Math.min(w, h) * 0.012), ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = ga * 0.8; ctx.filter = `blur(${b}px) invert(1)`; ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'screen'; ctx.drawImage(im, -w / 2, -h / 2, w, h); }
      else { ctx.globalCompositeOperation = 'screen'; ctx.drawImage(im, -w / 2, -h / 2, w, h); } }
  }
  ctx.restore();
}


/* ---------------- 3D relief of carved parts (from the catalog photo) ---------------- */
const reliefCache = {};
function boxBlur(a, W, H, r) { const t = new Float32Array(W * H), o = new Float32Array(W * H), w = 2 * r + 1;
  for (let y = 0; y < H; y++) { let s = 0; for (let k = -r; k <= r; k++) s += a[y * W + Math.min(W - 1, Math.max(0, k))]; for (let x = 0; x < W; x++) { t[y * W + x] = s / w; s += a[y * W + Math.min(W - 1, x + r + 1)] - a[y * W + Math.max(0, x - r)]; } }
  for (let x = 0; x < W; x++) { let s = 0; for (let k = -r; k <= r; k++) s += t[Math.min(H - 1, Math.max(0, k)) * W + x]; for (let y = 0; y < H; y++) { o[y * W + x] = s / w; s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; } }
  return o; }
function minMax(a, W, H, r, mx) { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = mx ? 0 : 1; for (let dy = -r; dy <= r; dy++) { const yy = Math.min(H - 1, Math.max(0, y + dy)); for (let dx = -r; dx <= r; dx++) { const q = a[yy * W + Math.min(W - 1, Math.max(0, x + dx))]; v = mx ? Math.max(v, q) : Math.min(v, q); } } o[y * W + x] = v; } return o; }
function reliefOf(form) {
  if (SH[form] && SH[form].keepTex) return null;
  if (reliefCache[form] !== undefined) return reliefCache[form];
  const sh = SH[form]; if (!sh || sh.gen || sh.plain || GEN[form]) return reliefCache[form] = null;
  if (FZ(form)) return reliefFz(form);
  const im = getImg(`forms/f${form}.webp`);
  if (!ready(im)) { if (!im._rlf) { im._rlf = 1; im.addEventListener('load', () => { delete reliefCache[form]; if (mon() && mon().form === form) buildObjects(); }, {once:true}); } return null; }
  const W = 220, H = Math.max(60, Math.min(600, Math.round(W * im.naturalHeight / im.naturalWidth))), c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, N = W * H;
  const L = new Float32Array(N), A = new Uint8Array(N), L2 = new Float32Array(N);
  for (let i = 0; i < N; i++) { L[i] = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255; L2[i] = L[i] * L[i]; A[i] = d[i * 4 + 3] > 128 ? 1 : 0; }
  const mu = boxBlur(L, W, H, 2), mu2 = boxBlur(L2, W, H, 2); let cv = new Float32Array(N), inside = 0, area = 0;
  for (let i = 0; i < N; i++) { const sd = Math.sqrt(Math.max(0, mu2[i] - mu[i] * mu[i])); let v = clamp((mu[i] - 0.26) / 0.14, 0, 1) * clamp((sd - 0.02) / 0.03, 0, 1); v = Math.max(v, clamp((mu[i] - 0.5) / 0.15, 0, 1)); cv[i] = A[i] ? v : 0; inside += A[i]; }
  cv = minMax(minMax(cv, W, H, 2, false), W, H, 2, true); // opening: drop thin highlight lines along the edges
  cv = boxBlur(cv, W, H, 2);
  const hgt = new Float32Array(N); for (let i = 0; i < N; i++) { if (!A[i]) continue; hgt[i] = cv[i] * (0.55 + 0.45 * clamp((L[i] - mu[i]) * 4 + 0.5, 0, 1)); area += cv[i] > 0.3 ? 1 : 0; }
  if (area < inside * 0.01) return reliefCache[form] = null;
  return reliefCache[form] = {W, H, A, h:boxBlur(hgt, W, H, 1)};
}
function reliefFz(form) { // объёмная резьба ЧПУ: карта высот, посчитанная по фото модели
  const im = fzImg('t', form), hm = fzImg('h', form);
  for (const q of [im, hm]) if (!ready(q)) { if (!q._rlf) { q._rlf = 1; q.addEventListener('load', () => { delete reliefCache[form]; if (mon() && mon().form === form) buildObjects(); }, {once:true}); } return null; }
  const CN = SH[form].cnc || SH[form].sunk, W = Math.min(CN ? 360 : 300, hm.naturalWidth), H = Math.max(60, Math.min(CN ? 1000 : 700, Math.round(W * im.naturalHeight / im.naturalWidth))), N = W * H;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.drawImage(im, 0, 0, W, H); const ad = x.getImageData(0, 0, W, H).data; x.clearRect(0, 0, W, H); x.drawImage(hm, 0, 0, W, H); const hd = x.getImageData(0, 0, W, H).data;
  const A = new Uint8Array(N), h = new Float32Array(N), up = SH[form].cnc && SH[form].cnc.up ? SH[form].cnc.up / SH[form].cnc.D : 0;
  for (let i = 0; i < N; i++) { A[i] = ad[i * 4 + 3] > 128 ? 1 : 0; const v = hd[i * 4] / 255; if (up) { const w = (hd[i * 4] - 128) / 127; h[i] = A[i] ? (Math.abs(w) < 0.03 ? 0 : w > 0 ? w * w : -w * w * up) : 0; } else h[i] = A[i] ? (CN ? v * v : v) : 0; }
  if (CN) { // у самого края высота «грязная» (смесь с фоном) — берём её с соседних точек внутри
    let ok = A.slice(); for (let r = 0; r < 2; r++) { const o = ok.slice(); for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const i = y * W + xx; if (o[i] && ((xx > 0 && !o[i-1]) || (xx < W-1 && !o[i+1]) || (y > 0 && !o[i-W]) || (y < H-1 && !o[i+W]))) ok[i] = 0; } }
    for (let r = 0; r < 5; r++) { const o = ok.slice(); let left = 0; for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const i = y * W + xx; if (o[i]) continue; let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = xx + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && o[Y * W + X]) { s += h[Y * W + X]; n++; } } if (n) { h[i] = s / n; ok[i] = 1; } else if (A[i]) left++; } }
  }
  if (SH[form].cnc) for (let r = 0; r < 2; r++) { // сглаживаем «ступеньки» 8-битной карты, резкие грани не трогаем
    const o = h.slice(), lim = 0.05 * Math.max(1, up); for (let y = 1; y < H - 1; y++) for (let xx = 1; xx < W - 1; xx++) { const i = y * W + xx, c = o[i]; if (!A[i] || c === 0) continue; let s = c * 2, n = 2; for (const q of [i-1, i+1, i-W, i+W]) if (A[q] && Math.abs(o[q] - c) < lim) { s += o[q]; n++; } h[i] = s / n; } }
  return reliefCache[form] = {W, H, A, h, fz:1, cnc:!!CN};
}
/* полностью объёмная модель (№11): лицо + спина + боковины по профилям */
const volGeo = m => { const V = SH[m.form] && SH[m.form].vol; if (!V) return null; const T = (V.D || 0.32) * m.sw; return {T, core:T * 0.5, Df:T * 0.33, Db:T * 0.17}; };
const volTexCache = {};
function volCarve(src, stId) { // фото резьбы -> матовая резьба в цвете выбранного камня
  const key = src + '|' + stId; if (volTexCache[key]) return volTexCache[key];
  const im = getImg(src); if (!ready(im)) return null;
  const W = im.naturalWidth, H = im.naturalHeight, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const id = x.getImageData(0, 0, W, H), d = id.data, G = granite(stId), gd = G._data, N = G._N, k = N / G._cm * 0.12;
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const i = (y * W + xx) * 4, gi = ((((y * k) | 0) % N) * N + (((xx * k) | 0) % N)) * 4, L = (0.3 * d[i] + 0.59 * d[i+1] + 0.11 * d[i+2]) * 1.06;
    d[i] = clamp(L * 0.72 + gd[gi] * 0.28 + 18, 0, 255); d[i+1] = clamp(L * 0.72 + gd[gi+1] * 0.28 + 18, 0, 255); d[i+2] = clamp(L * 0.72 + gd[gi+2] * 0.28 + 18, 0, 255); }
  x.putImageData(id, 0, 0); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = R.capabilities.getMaxAnisotropy();
  return volTexCache[key] = t;
}
function volMat(tex) { return new THREE.MeshPhysicalMaterial({map:tex, color:0xa0a0a0, roughness:0.86, metalness:0, clearcoat:0.08, clearcoatRoughness:0.7, envMapIntensity:0.4, side:THREE.DoubleSide}); }
function volMeshes(m) {
  const V = SH[m.form].vol, G = volGeo(m), Rf = reliefOf(m.form), hbI = getImg(V.hb + '?v=' + ASSET_V), stId = partStone(m, 'stS').id;
  const tb = volCarve(V.b + '?v=' + ASSET_V, stId), ts = volCarve(V.s + '?v=' + ASSET_V, stId);
  if (!Rf || !ready(hbI) || !tb || !ts) { for (const q of [hbI, getImg(V.b + '?v=' + ASSET_V), getImg(V.s + '?v=' + ASSET_V)]) if (!ready(q) && !q._vlf) { q._vlf = 1; q.addEventListener('load', () => { if (mon() && mon().form === m.form) buildObjects(); }, {once:true}); } return null; }
  const W = Rf.W, H = Rf.H, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(hbI, 0, 0, W, H); const hd = x.getImageData(0, 0, W, H).data;
  const nx = Math.min(W, 240), ny = clamp(Math.round(nx * m.sh / m.sw), 60, 560), V1 = (nx + 1) * (ny + 1);
  const zf = new Float32Array(V1), zb = new Float32Array(V1), inV = new Uint8Array(V1), X = new Float32Array(V1), Y = new Float32Array(V1);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i, u = i / nx, v = j / ny, px = Math.min(W - 1, Math.round(u * (W - 1))), py = Math.min(H - 1, Math.round((1 - v) * (H - 1))), q = py * W + px;
    inV[k] = Rf.A[q]; X[k] = u * m.sw; Y[k] = v * m.sh; zf[k] = G.core / 2 + 0.05 + Rf.h[q] * G.Df; zb[k] = -(G.core / 2 + hd[q * 4] / 255 * G.Db); }
  const bp = [], bu = [], bi = [], on = new Uint8Array(nx * ny);
  for (let k = 0; k < V1; k++) { bp.push(X[k], Y[k], zb[k]); bu.push(X[k] / m.sw, Y[k] / m.sh); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, cc = a + nx + 1, d = cc + 1; if (inV[a] && inV[b] && inV[cc] && inV[d]) { bi.push(a, d, b, a, cc, d); on[j * nx + i] = 1; } }
  const gB = new THREE.BufferGeometry(); gB.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); gB.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2)); gB.setIndex(bi); gB.computeVertexNormals();
  const zmin = -(G.core / 2 + G.Db), zr = G.core / 2 + G.Df - zmin, wp = [], wu = [];
  const su = (k, z) => clamp((z - zmin) / zr, 0.01, 0.99) * 0.5 + (X[k] < m.sw / 2 ? 0 : 0.5);
  const edge = (p, q) => { const P = [p, q, q, p], F = [1, 1, 0, 0]; for (const t of [0, 1, 2, 0, 2, 3]) { const k = P[t], z = F[t] ? zf[k] : zb[k]; wp.push(X[k], Y[k], z); wu.push(su(k, z), Y[k] / m.sh); } };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (!on[j * nx + i]) continue; const a = j * (nx + 1) + i, b = a + 1, cc = a + nx + 1, d = cc + 1;
    if (j === 0 || !on[(j - 1) * nx + i]) edge(b, a); if (j === ny - 1 || !on[(j + 1) * nx + i]) edge(cc, d); if (i === 0 || !on[j * nx + i - 1]) edge(a, cc); if (i === nx - 1 || !on[j * nx + i + 1]) edge(d, b); }
  const gW = new THREE.BufferGeometry(); gW.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); gW.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2)); gW.computeVertexNormals();
  const back = new THREE.Mesh(gB, volMat(tb)), wall = new THREE.Mesh(gW, volMat(ts));
  back.castShadow = back.receiveShadow = wall.castShadow = wall.receiveShadow = true;
  return [back, wall];
}
let cncFaceMat = null, cncHidden = null; const cncMaskCache = {};
function cncFace(form) { // глянцевое лицо стелы с «дырками» там, где фреза ушла в камень
  const hm = fzImg('h', form); if (!ready(hm)) return null; const sg = SH[form].cnc && SH[form].cnc.up > 0;
  if (!cncMaskCache[form]) { const W = hm.naturalWidth, H = hm.naturalHeight, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(hm, 0, 0); const id = x.getImageData(0, 0, W, H), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const v = (sg ? Math.abs(d[i] - 128) > 5 : d[i] > 8) ? 0 : 255; d[i] = d[i+1] = d[i+2] = v; d[i+3] = 255; } x.putImageData(id, 0, 0); cncMaskCache[form] = new THREE.CanvasTexture(c); }
  if (!cncFaceMat) cncFaceMat = faceMat.clone();
  cncFaceMat.map = faceTex; cncFaceMat.alphaMap = cncMaskCache[form]; cncFaceMat.alphaTest = 0.5; cncFaceMat.needsUpdate = true; return cncFaceMat;
}
/* глубина резьбы в см: всегда остаётся не меньше 15 % толщины камня, насквозь рельеф не уходит */
function cncDepth(m) { const s = SH[m.form], d = s.cnc ? s.cnc.D * m.sw / (s.cnc.mm[0] / 10) : s.sunk * m.sw; return -Math.min(d, m.st * 0.85); }
/* боковина ЧПУ-модели: идёт по контуру от поверхности рельефа до задней стенки, поэтому край повторяет резьбу */
function cncWalls(m, material) {
  const R = reliefOf(m.form); if (!R) return null;
  const depth = cncDepth(m), z1 = m.st / 2, z0 = -m.st / 2, P = [];
  const hAt = (x, y, nx, ny) => { let b = 0; for (const e of [0.004, 0.008, 0.014]) { const px = clamp(Math.round((x / m.sw + nx * e) * (R.W - 1)), 0, R.W - 1), py = clamp(Math.round((1 - y / m.sh - ny * e * m.sw / m.sh) * (R.H - 1)), 0, R.H - 1), q = py * R.W + px; if (R.A[q]) { b = R.h[q]; break; } } return b; };
  const pos = [], uv = [];
  for (const sh of [].concat(stelaShape(m))) { let pts = sh.getPoints(4).map(p => [p.x, p.y]); if (pts.length < 3) continue;
    let ar = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; ar += a[0] * b[1] - b[0] * a[1]; } if (ar < 0) pts.reverse();
    let run = 0; const step = Math.max(0.25, m.sw / 240);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue; const n = Math.max(1, Math.ceil(L / step)), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
      let pz = null; for (let k = 0; k <= n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = z1 + hAt(x, y, nx, ny) * depth, r = run + L * t;
        if (pz) { const [x0, y0, zz, r0] = pz; pos.push(x0, y0, z0, x, y, z0, x, y, z, x0, y0, z0, x, y, z, x0, y0, zz); uv.push(r0 / 40, 0, r / 40, 0, r / 40, (z - z0) / 40, r0 / 40, 0, r / 40, (z - z0) / 40, r0 / 40, (zz - z0) / 40); }
        pz = [x, y, z, r]; }
      run += L; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const w = new THREE.Mesh(g, material); w.castShadow = w.receiveShadow = true; return w;
}
function reliefMeshes(m) { // raised, matte carved areas on top of the flat polished face
  const R = reliefOf(m.form); if (!R) return null;
  const VG = volGeo(m), CN = SH[m.form].cnc || SH[m.form].sunk, depth = CN ? cncDepth(m) : VG ? VG.Df : R.fz ? Math.min(8, Math.max(4.5, m.st * 0.9)) : Math.min(4, Math.max(2, m.st * 0.6)), nx = CN ? Math.min(R.W, 360) : VG ? Math.min(R.W, 240) : R.fz ? Math.min(R.W, 280) : 200, ny = clamp(Math.round(nx * m.sh / m.sw), 60, CN ? 1000 : VG ? 560 : R.fz ? 640 : 480), cp = cutPts(m);
  const inHole = (px, py) => { if (!cp) return false; let c = false; for (let i = 0, j = cp.length - 1; i < cp.length; j = i++) { const a = cp[i], b = cp[j]; if ((a[1] > py) !== (b[1] > py) && px < (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const V = (nx + 1) * (ny + 1), pos = new Float32Array(V * 3), uv = new Float32Array(V * 2), hv = new Float32Array(V), inV = new Uint8Array(V);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const k = j * (nx + 1) + i, u = i / nx, v = j / ny, px = Math.min(R.W - 1, Math.round(u * (R.W - 1))), py = Math.min(R.H - 1, Math.round((1 - v) * (R.H - 1))), q = py * R.W + px;
    const xx = u * m.sw, yy = v * m.sh; inV[k] = R.A[q] && !inHole(xx, yy) ? 1 : 0; hv[k] = inV[k] ? R.h[q] : 0;
    pos[k * 3] = xx; pos[k * 3 + 1] = yy; pos[k * 3 + 2] = hv[k] * depth; uv[k * 2] = u; uv[k * 2 + 1] = v;
  }
  if (CN) { // край сетки притягиваем к контуру стелы — без «зубчиков»; дырки внутри контура заполняем
    const pl = []; for (const sh of [].concat(stelaShape(m))) pl.push(sh.getPoints(4).map(p => [p.x, p.y]));
    const add = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i; if (inV[k]) continue; let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii > nx || jj > ny) continue; const q = jj * (nx + 1) + ii; if (inV[q]) { s += hv[q]; n++; } } if (n) add.push([k, s / n]); }
    for (const [k, hh] of add) { const x = pos[k * 3], y = pos[k * 3 + 1]; let bd = 1e9, bx = x, by = y; for (const p of pl) for (let a = 0; a < p.length; a++) { const A = p[a], B = p[(a + 1) % p.length], dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy || 1e-9, t = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / l2, 0, 1), qx = A[0] + dx * t, qy = A[1] + dy * t, dd = (qx - x) ** 2 + (qy - y) ** 2; if (dd < bd) { bd = dd; bx = qx; by = qy; } }
      if (bd < (2.5 * m.sw / nx) ** 2) { pos[k * 3] = bx; pos[k * 3 + 1] = by; uv[k * 2] = clamp(bx / m.sw, 0, 1); uv[k * 2 + 1] = clamp(by / m.sh, 0, 1); } hv[k] = hh; inV[k] = 1; pos[k * 3 + 2] = hh * depth; }
  }
  const idx = [], wall = [], wuv = [], on = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    if (inV[a] && inV[b] && inV[c] && inV[d] && Math.max(Math.abs(hv[a]), Math.abs(hv[b]), Math.abs(hv[c]), Math.abs(hv[d])) > (CN ? 0.0004 : 0.015)) { idx.push(a, b, d, a, d, c); on[j * nx + i] = 1; }
  }
  if (!idx.length) return null;
  const outer = k => { const i = k % (nx + 1), j = (k / (nx + 1)) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii > nx || jj > ny || !inV[jj * (nx + 1) + ii]) return true; } return false; };
  const edge = (p, q) => { if (CN) return; if (hv[p] < (CN ? 0.0004 : 0.015) && hv[q] < (CN ? 0.0004 : 0.015)) return; if (VG && (!inV[p] || !inV[q] || outer(p) || outer(q))) return; const P = [p, q, q, p], Z = [1, 1, 0, 0];
    for (const t of [0, 1, 2, 0, 2, 3]) { const k = P[t]; wall.push(pos[k * 3], pos[k * 3 + 1], Z[t] ? pos[k * 3 + 2] : 0); wuv.push(uv[k * 2], uv[k * 2 + 1]); } };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (!on[j * nx + i]) continue; const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    if (j === 0 || !on[(j - 1) * nx + i]) edge(b, a); if (j === ny - 1 || !on[(j + 1) * nx + i]) edge(c, d); if (i === 0 || !on[j * nx + i - 1]) edge(a, c); if (i === nx - 1 || !on[j * nx + i + 1]) edge(d, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const top = new THREE.Mesh(g, reliefMat); top.castShadow = top.receiveShadow = true;
  const out = [top];
  if (wall.length) { const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); w.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2)); w.computeVertexNormals(); const wm = new THREE.Mesh(w, reliefMat); wm.castShadow = true; out.push(wm); }
  return out;
}

/* ---------------- three.js scene ---------------- */
let reliefMat = null;
let R, scene, cam, ctl, faceTex, faceMat, objRoot, plotRoot, envRoot, selLine, ray, groundPl, sun;
const FC = document.createElement('canvas'); const FX = FC.getContext('2d');
const FCB = document.createElement('canvas'); const FXB = FCB.getContext('2d'); let backTex = null, backMat = null;
const texCache = {}, matCache = {};
function canvasTex(c, rep = 1) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = R.capabilities.getMaxAnisotropy(); t.repeat.set(rep, rep); return t; }
function natureTex(key, base, cols, n, sz, blades) {
  if (texCache[key]) return texCache[key];
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, N, N);
  if (blades) for (let i = 0; i < 40; i++) { const px = Math.random() * N, py = Math.random() * N, rr = 30 + Math.random() * 90, gr = x.createRadialGradient(px, py, 0, px, py, rr); const c = i % 2 ? 'rgba(255,255,210,' : 'rgba(20,30,10,'; gr.addColorStop(0, c + '0.10)'); gr.addColorStop(1, c + '0)'); x.fillStyle = gr; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { x.save(); x.translate(ox, oy); x.fillRect(px - rr, py - rr, rr * 2, rr * 2); x.restore(); } }
  for (let i = 0; i < n; i++) {
    x.globalAlpha = 0.3 + Math.random() * 0.5; x.fillStyle = x.strokeStyle = cols[i % cols.length];
    const px = Math.random() * N, py = Math.random() * N;
    if (blades) { x.lineWidth = 1 + Math.random(); x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 6, py - 4 - Math.random() * 8); x.stroke(); }
    else { const s = sz * (0.4 + Math.random() * 1.4); x.beginPath(); x.ellipse(px, py, s, s * (0.6 + Math.random() * 0.4), Math.random() * 3, 0, 6.28); x.fill(); }
  }
  x.globalAlpha = 1;
  return texCache[key] = canvasTex(c);
}
function pavingTex() {
  if (texCache.paving) return texCache.paving;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  x.fillStyle = '#7d766f'; x.fillRect(0, 0, N, N);
  const cols = ['#ada49b', '#a39a92', '#b4aba3', '#9c938b', '#a99e98'];
  for (let r = 0; r < 10; r++) for (let q = -1; q < 6; q++) { const X = q * 102.4 + (r % 2) * 51.2, Y = r * 51.2; x.fillStyle = cols[(r * 7 + q * 3 + 20) % 5]; x.fillRect(X + 2, Y + 2, 98.4, 47.2); }
  for (let i = 0; i < 9000; i++) { x.globalAlpha = 0.25; x.fillStyle = i % 2 ? '#8a827b' : '#c4bdb6'; x.fillRect(Math.random() * N, Math.random() * N, 1.5, 1.5); }
  x.globalAlpha = 1; return texCache.paving = canvasTex(c);
}
function tileTex() {
  if (texCache.tile) return texCache.tile;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), G = granite('in_red');
  x.drawImage(G, 0, 0, N, N);
  const sh = ['rgba(0,0,0,.08)', 'rgba(255,255,255,.04)', 'rgba(0,0,0,.14)', 'rgba(255,255,255,.07)'];
  for (let r = 0; r < 4; r++) for (let q = -1; q < 3; q++) { x.fillStyle = sh[(r * 3 + q + 4) % 4]; x.fillRect(q * 256 + (r % 2) * 128, r * 128, 256, 128); }
  x.strokeStyle = '#2b1714'; x.lineWidth = 3;
  for (let r = 0; r <= 4; r++) { x.beginPath(); x.moveTo(0, r * 128); x.lineTo(N, r * 128); x.stroke(); for (let q = -1; q <= 2; q++) { const X = q * 256 + (r % 2) * 128; x.beginPath(); x.moveTo(X, r * 128); x.lineTo(X, r * 128 + 128); x.stroke(); } }
  return texCache.tile = canvasTex(c);
}
const STONE_TINT = {ua_leznik:[0.64, 1.0, 1.36], ua_pokost:[0.9, 0.9, 0.9]}; // подгонка цвета под фото каталога
function stoneMat(id, unitUV = true) { // unitUV: geometry uv in cm (extrude) -> repeat 1/40
  const key = id + (unitUV ? '|cm' : '|uv');
  if (!matCache[key]) {
    const G = granite(id), t = canvasTex(G, unitUV ? 1 / G._cm : 1);
    matCache[key] = new THREE.MeshPhysicalMaterial({map:t, roughness:0.32, roughnessMap:grainMap(id, t), metalness:0, clearcoat:1, clearcoatRoughness:0.035, envMapIntensity:1.05, specularIntensity:0.6});
    matCache[key].userData.stone = {id, unitUV}; if (STONE_TINT[id]) matCache[key].color.setRGB(...STONE_TINT[id]); if ((stoneRaw(id) || {}).cv || STONE_TINT[id]) { matCache[key].envMapIntensity = 0.45; matCache[key].clearcoat = 0.55; } else { matCache[key].envMapIntensity = 0.62; matCache[key].clearcoat = 0.75; } // цветной камень сверху не выбеливается небом
  }
  return matCache[key];
}
function grainMap(id, t) { // per-crystal roughness/bump from the stone's own pattern
  const k = 'gm|' + id; if (texCache[k]) { const r = texCache[k].clone(); r.repeat.copy(t.repeat); r.needsUpdate = true; return r; }
  const G = granite(id), N = G._N, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), d = G._data, o = im.data;
  for (let i = 0; i < d.length; i += 4) { const L = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255, v = 150 + (0.5 - L) * 120; o[i] = o[i + 1] = o[i + 2] = Math.max(60, Math.min(230, v)); o[i + 3] = 255; }
  x.putImageData(im, 0, 0); const r = new THREE.CanvasTexture(c); r.wrapS = r.wrapT = THREE.RepeatWrapping; r.repeat.copy(t.repeat); texCache[k] = r; return r;
}
// unpolished (sawn / honed) granite: same pattern, washed-out lighter tone, no gloss
function stoneMatte(id, unitUV = true) {
  const key = 'stm|' + id + (unitUV ? '|cm' : '|uv');
  if (!matCache[key]) { const pm = stoneMat(id, unitUV); matCache[key] = new THREE.MeshStandardMaterial({map:pm.map, bumpMap:pm.roughnessMap, bumpScale:0.35, color:0x9c9c9c, roughness:0.9, metalness:0, emissive:0x0b0c0c, envMapIntensity:0.25}); }
  return matCache[key];
}
const _up = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function splitTop(geo, up, thr = 0.55) { // reorder triangles: faces looking up first (group 0), the rest (group 1)
  const pos = geo.attributes.position, idx = geo.index ? Array.from(geo.index.array) : [...Array(pos.count).keys()], top = [], rest = [];
  for (let i = 0; i < idx.length; i += 3) {
    _a.fromBufferAttribute(pos, idx[i]); _b.fromBufferAttribute(pos, idx[i + 1]); _c.fromBufferAttribute(pos, idx[i + 2]);
    _b.sub(_a); _c.sub(_a); _b.cross(_c); const l = _b.length();
    ((l > 1e-9 && _b.dot(up) / l > thr) ? top : rest).push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const g2 = geo.clone(); g2.setIndex(top.concat(rest)); g2.clearGroups(); g2.addGroup(0, top.length, 0); g2.addGroup(top.length, rest.length, 1);
  return g2;
}
// apply "полировка фасок": polished -> everything glossy; otherwise only upward faces stay polished, sides and edges are matte
function applyPolish(root, polished) {
  if (polished) return;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), done = new Map();
  root.traverse(me => {
    if (!me.isMesh || Array.isArray(me.material) || !me.material.userData.stone) return;
    const st = me.material.userData.stone;
    _m4.multiplyMatrices(inv, me.matrixWorld).invert(); _up.set(0, 1, 0).transformDirection(_m4);
    const k = me.geometry.uuid + _up.toArray().map(v => v.toFixed(2)).join();
    if (!done.has(k)) done.set(k, [me.geometry, splitTop(me.geometry, _up.clone())]);
    me.geometry = done.get(k)[1];
    me.material = [me.material, stoneMatte(st.id, st.unitUV)];
  });
  for (const [g0] of done.values()) g0.dispose();
}
function mat(key, opts, phys) { return matCache[key] || (matCache[key] = phys ? new THREE.MeshPhysicalMaterial(opts) : new THREE.MeshStandardMaterial(opts)); }
function sbox(w, h, d, m, x = 0, y = 0, z = 0, b = 0.4) { // bevelled box with uv in cm
  b = Math.min(b, w / 4, h / 4, d / 4);
  const s = new THREE.Shape(), hw = w / 2 - b, hh = h / 2 - b;
  s.moveTo(-hw, -hh); s.lineTo(hw, -hh); s.lineTo(hw, hh); s.lineTo(-hw, hh); s.closePath();
  const dep = Math.max(0.01, d - 2 * b), g = new THREE.ExtrudeGeometry(s, {depth:dep, bevelEnabled:b > 0.01, bevelThickness:b, bevelSize:b, bevelSegments:2});
  g.translate(0, 0, -dep / 2);
  const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.castShadow = me.receiveShadow = true; return me;
}
function makeEnv() {
  const pm = new THREE.PMREMGenerator(R), es = new THREE.Scene();
  const W = 1024, Hh = 512, c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d');
  let sd = 3; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const sky = x.createLinearGradient(0, 0, 0, Hh / 2); sky.addColorStop(0, '#6f93bd'); sky.addColorStop(0.65, '#b9cfe2'); sky.addColorStop(1, '#e6ecef'); x.fillStyle = sky; x.fillRect(0, 0, W, Hh / 2);
  for (let i = 0; i < 26; i++) { const cx = rnd() * W, cy = 40 + rnd() * 150, rx = 40 + rnd() * 90, ry = 10 + rnd() * 22, gr = x.createRadialGradient(cx, cy, 0, cx, cy, rx); gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.save(); x.translate(cx, cy); x.scale(1, ry / rx); x.translate(-cx, -cy); x.fillStyle = gr; x.fillRect(cx - rx, cy - rx, rx * 2, rx * 2); x.restore(); }
  const gnd = x.createLinearGradient(0, Hh / 2, 0, Hh); gnd.addColorStop(0, '#7d8a5e'); gnd.addColorStop(0.25, '#56663a'); gnd.addColorStop(1, '#3b3a2c'); x.fillStyle = gnd; x.fillRect(0, Hh / 2, W, Hh / 2);
  x.fillStyle = '#2f4426'; x.beginPath(); x.moveTo(0, Hh / 2 + 2); for (let X = 0; X <= W; X += 8) x.lineTo(X, Hh / 2 - 6 - Math.abs(Math.sin(X * 0.031) * 9 + Math.sin(X * 0.11) * 5) - rnd() * 4); x.lineTo(W, Hh / 2 + 2); x.closePath(); x.fill();
  for (let i = 0; i < 18; i++) { const X = rnd() * W, h = 14 + rnd() * 26; x.fillStyle = '#26381f'; x.beginPath(); x.moveTo(X - 6, Hh / 2); x.quadraticCurveTo(X, Hh / 2 - h * 1.4, X + 6, Hh / 2); x.fill(); }
  x.fillStyle = 'rgba(120,120,118,.55)'; for (let i = 0; i < 30; i++) { const X = rnd() * W, w = 3 + rnd() * 5, h = 4 + rnd() * 9; x.fillRect(X, Hh / 2 + 4 - h, w, h); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  es.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), new THREE.MeshBasicMaterial({map:t, side:THREE.BackSide})));
  const sun = new THREE.MeshBasicMaterial({color:0xffffff}); sun.color.setScalar(9);
  const sp = new THREE.Mesh(new THREE.CircleGeometry(4, 24), sun); sp.position.set(55, 62, 45); sp.lookAt(0, 0, 0); es.add(sp);
  const lm = new THREE.MeshBasicMaterial({color:0xffffff}); lm.color.setScalar(2.2);
  for (const [px, py, pz, w, h] of [[-55, 40, 50, 40, 26], [0, 85, -30, 80, 30]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lm); p.position.set(px, py, pz); p.lookAt(0, 0, 0); es.add(p); }
  scene.environment = pm.fromScene(es, 0.012).texture; pm.dispose();
}
function skyTex() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#a9bfd3'); g.addColorStop(0.7, '#dde4e7'); g.addColorStop(1, '#e8e7e1');
  x.fillStyle = g; x.fillRect(0, 0, 4, 512); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
function initScene() {
  R = new THREE.WebGLRenderer({canvas:$('#gl'), antialias:true, preserveDrawingBuffer:true});
  R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.88;
  scene = new THREE.Scene(); scene.background = skyTex(); scene.fog = new THREE.Fog(0xe3e5e2, 1100, 3600);
  makeEnv();
  cam = new THREE.PerspectiveCamera(36, 1, 2, 8000);
  ctl = new THREE.OrbitControls(cam, R.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.12; ctl.maxPolarAngle = 1.5; ctl.minDistance = 40; ctl.maxDistance = 1600;
  scene.add(new THREE.HemisphereLight(0xeef2f6, 0x6b6153, 0.35));
  sun = new THREE.DirectionalLight(0xfff4e6, 1.4); sun.position.set(260, 430, 300); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.35; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.3); fill.position.set(-260, 150, 260); scene.add(fill);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshStandardMaterial({map:natureTex('grass', '#71804f', ['#5f6f3f', '#86955f', '#55653a', '#9aa672', '#6c7b47'], 26000, 2, true), roughness:1, envMapIntensity:0.4}));
  g.material.map = g.material.map.clone(); g.material.map.needsUpdate = true; g.material.map.repeat.set(80, 80);
  g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  plotRoot = new THREE.Group(); envRoot = new THREE.Group(); objRoot = new THREE.Group(); scene.add(plotRoot, envRoot, objRoot);
  selLine = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color:0xf0b44a, depthTest:false})); selLine.renderOrder = 10; scene.add(selLine);
  faceTex = new THREE.CanvasTexture(FC); faceTex.encoding = THREE.sRGBEncoding; faceTex.anisotropy = R.capabilities.getMaxAnisotropy();
  faceMat = new THREE.MeshPhysicalMaterial({map:faceTex, roughness:0.32, metalness:0, clearcoat:1, clearcoatRoughness:0.035, specularIntensity:0.6, envMapIntensity:1.05, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2});
  backTex = new THREE.CanvasTexture(FCB); backTex.encoding = THREE.sRGBEncoding; backMat = faceMat.clone(); backMat.map = backTex;
  reliefMat = new THREE.MeshPhysicalMaterial({map:faceTex, color:0xa0a0a0, roughness:0.86, metalness:0, clearcoat:0.08, clearcoatRoughness:0.7, envMapIntensity:0.4, side:THREE.DoubleSide, polygonOffset:true, polygonOffsetFactor:-4, polygonOffsetUnits:-4});
  ray = new THREE.Raycaster(); groundPl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ro = new ResizeObserver(onResize); ro.observe($('#stage'));
  setView('p34', true);
  bindStage();
  (function loop() { requestAnimationFrame(loop); tweenStep(); shiftStep(); ctl.update(); nbStep(); R.render(scene, cam); drawDims(); })();
}
// карточка свойств справа не закрывает элемент: сцена плавно отъезжает влево на половину карточки
let vShift = 0, vT = 0;
function shiftStep() { const now = performance.now(), k = 1 - Math.exp(-Math.min(400, now - vT) / 90); vT = now; if (drag || rsz) return; const st = $('#stage'), p = $('#props'), W = st.clientWidth, H = st.clientHeight, want = p && !p.hidden && !fOpen && W > 700 ? (p.offsetWidth + 12) / 2 : 0;
  if (vShift === want && (!want || (cam.view && cam.view.fullWidth === W && cam.view.fullHeight === H))) return;
  vShift = Math.abs(want - vShift) < 1 ? want : vShift + (want - vShift) * k; if (vShift) cam.setViewOffset(W, H, vShift, 0, W, H); else cam.clearViewOffset(); }
function nbStep() { const vx = cam.position.x - ctl.target.x, vz = cam.position.z - ctl.target.z, vl = Math.hypot(vx, vz) || 1; for (const g of envRoot.children) if (g.userData.nb) { const [nx, nz] = g.userData.nb, ax = nx - ctl.target.x, az = nz - ctl.target.z; g.visible = (vx * ax + vz * az) / (vl * (Math.hypot(ax, az) || 1)) < 0.7; } } // соседний памятник не заслоняет наш, когда камеру повели вбок
function noShift() { vShift = 0; cam.clearViewOffset(); }
function onResize() { const st = $('#stage'), w = st.clientWidth, h = st.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (fOpen) renderBoard(); }
function disposeTree(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
function foliageTex() {
  if (texCache.fol) return texCache.fol;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  x.fillStyle = '#22381d'; x.fillRect(0, 0, N, N);
  const cols = ['#2c4a25', '#365a2c', '#1a2d16', '#41682f', '#2f5228', '#4f7a37'];
  for (let i = 0; i < 2600; i++) { const px = Math.random() * N, py = Math.random() * N, s = 2 + Math.random() * 5; x.fillStyle = cols[i % cols.length]; x.globalAlpha = 0.55 + Math.random() * 0.4; x.beginPath(); x.ellipse(px, py, s, s * 0.45, Math.random() * 3.14, 0, 6.28); x.fill(); }
  x.globalAlpha = 1; return texCache.fol = canvasTex(c);
}
function thuja(h) {
  const prof = []; for (let i = 0; i <= 24; i++) { const t = i / 24; prof.push(new THREE.Vector2(Math.max(0.3, Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.8) * h * 0.17 * (1 - t * 0.55) + (t < 0.04 ? 0 : 0)), t * h)); }
  const g = new THREE.LatheGeometry(prof, 32), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), a = Math.atan2(Z, X), k = 1 + 0.09 * Math.sin(a * 5 + Y * 0.11) + 0.06 * Math.sin(a * 11 - Y * 0.23) + 0.05 * Math.sin(Y * 0.37); p.setX(i, X * k); p.setZ(i, Z * k); }
  g.computeVertexNormals();
  const t = foliageTex().clone(); t.needsUpdate = true; t.repeat.set(3, 6);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({map:t, color:0xffffff, roughness:1, envMapIntensity:0.15})); m.castShadow = m.receiveShadow = true;
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(2, 3, 12, 8), mat('trunk', {color:0x4a3b2c})); tr.position.set(0, -2, 0); const gr = new THREE.Group(); gr.add(m, tr); return gr;
}
function personFig() { // neutral grey 175 cm figure for scale
  const g = new THREE.Group(), mt = mat('person', {color:0x8d9399, roughness:0.85, transparent:true, opacity:0.85});
  const add = (geo, x, y, z, rx = 0) => { const me = new THREE.Mesh(geo, mt); me.position.set(x, y, z); me.rotation.x = rx; me.castShadow = true; g.add(me); };
  for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(6, 5, 82, 12), sx * 9, 41, 0); add(new THREE.CylinderGeometry(4.2, 3.6, 62, 10), sx * 23, 112, 0); }
  add(new THREE.CylinderGeometry(17, 14, 62, 16), 0, 112, 0); add(new THREE.SphereGeometry(11, 16, 12), 0, 157, 0); add(new THREE.CylinderGeometry(5, 5, 8, 10), 0, 145, 0);
  return g;
}
const mpTexC = {};
function mpTex(kind) { // бетонная плита 65×195: рамка по краю + рисунок «плитка» или «кирпич»
  if (mpTexC[kind]) return mpTexC[kind];
  const k = 4, W = 65 * k, H = 195 * k, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = kind === 'brick' ? '#d9d8d2' : '#a9a7a0'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) { const v = (kind === 'brick' ? 205 : 160) + Math.random() * 30 - 15 | 0; x.fillStyle = `rgba(${v},${v},${v - 4},0.35)`; x.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  const b = 7 * k; x.strokeStyle = 'rgba(60,58,54,0.55)'; x.lineWidth = 2; x.strokeRect(b, b, W - 2 * b, H - 2 * b);
  x.strokeStyle = 'rgba(70,68,64,0.45)'; x.lineWidth = 1.6;
  if (kind === 'brick') { const bw = 18 * k, bh = 7 * k; for (let y = b, r = 0; y < H - b; y += bh, r++) { x.beginPath(); x.moveTo(b, y); x.lineTo(W - b, y); x.stroke(); for (let xx = b + (r % 2 ? bw / 2 : 0); xx < W - b; xx += bw) { x.beginPath(); x.moveTo(xx, y); x.lineTo(xx, Math.min(y + bh, H - b)); x.stroke(); } } }
  else { const st = 11.4 * k; for (let xx = b + st; xx < W - b - 1; xx += st) { x.beginPath(); x.moveTo(xx, b); x.lineTo(xx, H - b); x.stroke(); } for (let y = b + st; y < H - b - 1; y += st) { x.beginPath(); x.moveTo(b, y); x.lineTo(W - b, y); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = R.capabilities.getMaxAnisotropy(); return mpTexC[kind] = t;
}
function buildPlot() {
  disposeTree(plotRoot); plotRoot.clear(); disposeTree(envRoot); envRoot.clear();
  const W = S.plot.w, D = S.plot.d;
  if (S.human) { const pf = personFig(); pf.position.set(W / 2 + 40, 0, D / 2 - 40); pf.rotation.y = -0.5; plotRoot.add(pf); }
  const sm = {soil:() => natureTex('soil', '#7d6c58', ['#6b5a47', '#8f7d67', '#5e4f3e', '#a08f78'], 22000, 1.6), grass:() => natureTex('lawn2', '#4f6d32', ['#42602a', '#5f7f3b', '#38531f', '#6a8a45'], 26000, 2, true), gravel:() => natureTex('gravel', '#b9b4aa', ['#9d978c', '#d6d2ca', '#8a847a', '#e8e4dc', '#a8a296'], 26000, 2.4), tiles:tileTex, paving:pavingTex}[S.surface] || (() => natureTex('soil', '#7d6c58', ['#6b5a47'], 100, 2));
  const hp = S.podium || 0;
  const t = sm().clone(); t.needsUpdate = true; t.repeat.set(W / 100, D / 100);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat('plot' + S.surface, {map:t, roughness:S.surface === 'tiles' ? 0.45 : 1, envMapIntensity:S.surface === 'tiles' ? 0.8 : 0.3}));
  p.material.map = t; p.rotation.x = -Math.PI / 2; p.position.y = hp + 0.3; p.receiveShadow = true; plotRoot.add(p);
  if (hp) { const conc = mat('concrete', {map:natureTex('conc', '#a9a59d', ['#9a968e', '#b8b4ac', '#8e8a82'], 14000, 1), roughness:0.95}); plotRoot.add(sbox(W + 20, hp, D + 20, conc, 0, hp / 2, 0, 0.6)); }
  objRoot.position.y = hp; selLine.position.y = hp; groundPl.constant = -hp;
  const mr = mpRect(); if (mr) { const pg = new THREE.Group(), tm = mat('mplate' + S.mplate, {map:mpTex(S.mplate), roughness:0.9, envMapIntensity:0.3}), side = mat('mpside', {color:0xb9b6ae, roughness:0.95});
    for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(MP_W / 2 - 0.4, MP_H, MP_D), [side, side, tm, side, side, side]); b.position.set(sx * MP_W / 4, MP_H / 2, 0); b.castShadow = b.receiveShadow = true; pg.add(b); }
    pg.position.set(mr.x, hp + 0.3, mr.z); pg.rotation.y = mr.th; plotRoot.add(pg); }
  const curb = mat('curb', {color:0x7f7b74, roughness:0.85});
  plotRoot.add(sbox(W + 10, 3, 5, curb, 0, hp + 1.5, D / 2 + 2.5), sbox(W + 10, 3, 5, curb, 0, hp + 1.5, -D / 2 - 2.5), sbox(5, 3, D, curb, W / 2 + 2.5, hp + 1.5, 0), sbox(5, 3, D, curb, -W / 2 - 2.5, hp + 1.5, 0));
  if (S.grid) {
    const pts = [], pts5 = [];
    for (let x = -W / 2; x <= W / 2 + 0.01; x += 10) (Math.round(x + W / 2) % 50 === 0 ? pts5 : pts).push(x, hp + 0.6, -D / 2, x, hp + 0.6, D / 2);
    for (let z = -D / 2; z <= D / 2 + 0.01; z += 10) (Math.round(z + D / 2) % 50 === 0 ? pts5 : pts).push(-W / 2, hp + 0.6, z, W / 2, hp + 0.6, z);
    const mk = (a, op) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); return new THREE.LineSegments(g, new THREE.LineBasicMaterial({color:0xffffff, transparent:true, opacity:op})); };
    plotRoot.add(mk(pts, 0.14), mk(pts5, 0.38));
  }
  if (S.fence.on) buildFence(W, D, hp);
  if (S.env) {
    for (const [x, z, h] of [[-W / 2 - 55, -D / 2 - 45, 190], [W / 2 + 60, -D / 2 - 35, 160], [-W / 2 - 140, D / 2 - 30, 120]]) { if (!SHOW_THUJA) break; const t3 = thuja(h); t3.position.set(x, 0, z); envRoot.add(t3); }
    const nb = mat('curbN', {color:0x77736c, roughness:0.9});
    const nbs = [[-1, 'ua_pokost', 'g7', 55, 110], [1, 'ua_gabbro', 'g10', 50, 100]];
    for (const [sx, sid, f, sw, sh] of nbs) { const ng = new THREE.Group(); envRoot.add(ng);
      const cx = sx * (W / 2 + 70 + 90), bz = -D / 2 + 30, Mn = stoneMat(sid), shp = new THREE.Shape(SH[f].pts.map(p => new THREE.Vector2(p[0] * sw - sw / 2, p[1] * sh))); ng.userData.nb = [cx, bz + 50];
      const st = new THREE.Mesh(new THREE.ExtrudeGeometry(shp, {depth:6, bevelEnabled:true, bevelThickness:0.4, bevelSize:0.3, bevelSegments:1}), Mn); st.position.set(cx, 18, bz - 3); st.castShadow = st.receiveShadow = true;
      ng.add(sbox(sw + 10, 18, 22, Mn, cx, 9, bz, 0.4), st);
      ng.add(sbox(sw + 10, 10, 8, Mn, cx, 5, bz + 11 + 96, 0.3), sbox(8, 10, 96, Mn, cx + (sw + 10) / 2 - 4, 5, bz + 11 + 48, 0.3), sbox(8, 10, 96, Mn, cx - (sw + 10) / 2 + 4, 5, bz + 11 + 48, 0.3));
      const soil = new THREE.Mesh(new THREE.PlaneGeometry(sw - 6, 90), new THREE.MeshStandardMaterial({map:natureTex('fsoil', '#4f3f30', ['#3f3226', '#5f4c3a', '#2f261d'], 20000, 1.6), roughness:1})); soil.rotation.x = -Math.PI / 2; soil.position.set(cx, 6, bz + 11 + 48); ng.add(soil);
    }
    for (const sx of [-1, 1]) { const cx = sx * (W / 2 + 70 + 90); envRoot.add(sbox(180, 3, 5, nb, cx, 1.5, D / 2), sbox(180, 3, 5, nb, cx, 1.5, -D / 2), sbox(5, 3, D, nb, cx + 90, 1.5, 0), sbox(5, 3, D, nb, cx - 90, 1.5, 0)); }
  }
  const M = Math.max(W, D) / 2 + 160; Object.assign(sun.shadow.camera, {left:-M, right:M, top:M, bottom:-M, near:50, far:1600}); sun.shadow.camera.updateProjectionMatrix();
}
function prism(pts, depth, m, b = 0.3) { // profile in (u,v), extruded along z, centred
  b = Math.min(b, depth / 4);
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  const dep = Math.max(0.01, depth - 2 * b);
  const g = new THREE.ExtrudeGeometry(s, {depth:dep, bevelEnabled:b > 0.01, bevelThickness:b, bevelSize:b * 0.6, bevelSegments:2, curveSegments:12});
  g.translate(0, 0, -dep / 2);
  const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; return me;
}
function rrPts(w, l, rf, rb, n = 8) { // footprint (x,z); front = +z
  const pts = [], hw = w / 2, hl = l / 2;
  const arc = (cx, cz, r, a0, a1) => { if (r <= 0.01) { pts.push([cx, cz]); return; } for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } };
  arc(hw - rf, hl - rf, rf, 0, Math.PI / 2); arc(-hw + rf, hl - rf, rf, Math.PI / 2, Math.PI);
  arc(-hw + rb, -hl + rb, rb, Math.PI, 1.5 * Math.PI); arc(hw - rb, -hl + rb, rb, 1.5 * Math.PI, 2 * Math.PI);
  return pts;
}
function archPts(w, l, a, n = 18) { const hw = w / 2, hl = l / 2, pts = [[hw, -hl], [hw, hl]]; for (let i = 1; i < n; i++) { const t = i / n, x = (1 - t) * (1 - t) * hw + t * t * (-hw), z = (1 - t) * (1 - t) * hl + 2 * (1 - t) * t * (hl + 2 * a) + t * t * hl; pts.push([x, z]); } pts.push([-hw, hl], [-hw, -hl]); return pts; }
const toShape = pts => new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1])));
function footPrism(outer, h, m, b = 0.35, inner = null) { // vertical extrusion of a footprint, optional hole
  b = Math.min(b, h / 4);
  const s = toShape(outer); if (inner) s.holes.push(new THREE.Path(inner.slice().reverse().map(p => new THREE.Vector2(p[0], -p[1]))));
  const dep = Math.max(0.01, h - 2 * b), g = new THREE.ExtrudeGeometry(s, {depth:dep, bevelEnabled:b > 0.01, bevelThickness:b, bevelSize:b * 0.6, bevelSegments:2, curveSegments:12});
  g.translate(0, 0, b); g.rotateX(-Math.PI / 2);
  const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; return me;
}
function fillMesh(inner, y, fill) {
  const fm = {soil:() => natureTex('fsoil', '#4f3f30', ['#3f3226', '#5f4c3a', '#2f261d'], 20000, 1.6), gravel:() => natureTex('marble', '#e6e3dc', ['#cfcac1', '#f6f4ef', '#bdb7ad', '#ffffff'], 26000, 2.6), grass:() => natureTex('lawn2', '#4f6d32', ['#42602a', '#5f7f3b', '#38531f', '#6a8a45'], 26000, 2, true)}[fill] || (() => natureTex('fsoil', '#4f3f30', ['#3f3226'], 100, 2));
  const tx = fm().clone(); tx.needsUpdate = true; tx.repeat.set(1 / 60, 1 / 60);
  const g = new THREE.ShapeGeometry(toShape(inner)); g.rotateX(-Math.PI / 2);
  const f = new THREE.Mesh(g, new THREE.MeshStandardMaterial({map:tx, color:fill === 'grass' ? 0x9db587 : 0xffffff, roughness:1, envMapIntensity:0.2})); f.position.y = y; f.receiveShadow = true; return f;
}
function buildBase(g, o, M) {
  const l = o.bl, w = o.bw, h = o.bh, b = o.polB ? 0.8 : 0.35;
  switch (o.btype) {
    case 'chamfer': g.add(sbox(l, h, w, M, 0, h / 2, 0, Math.min(1.6, h / 5))); break;
    case 'round': g.add(footPrism(rrPts(l, w, Math.min(7, w / 2.5), Math.min(7, w / 2.5)), h, M, b)); break;
    case 'trap': { const me = prism([[-l / 2, 0], [l / 2, 0], [l / 2 - 5, h], [-l / 2 + 5, h]], w, M, b); g.add(me); break; }
    case 'roof': { const tw = Math.max(o.st / 2 + 2.5, w * 0.3), me = prism([[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.5], [tw, h], [-tw, h], [-w / 2, h * 0.5]], l, M, b); me.geometry.rotateY(Math.PI / 2); g.add(me); break; }
    case 'step': g.add(sbox(l, h * 0.5, w, M, 0, h * 0.25, 0, b), sbox(l - 8, h * 0.5, Math.max(w - 6, o.st + 4), M, 0, h * 0.75, 0, b)); break;
    case 'pots': {
      g.add(sbox(l, h, w, M, 0, h / 2, 0, b));
      for (const sx of [-1, 1]) { const pg = new THREE.Group(); pg.position.x = sx * (l / 2 + 11); const hh = h * 0.85, inn = rrPts(14, w - 8, 0, 0, 1);
        pg.add(footPrism(rrPts(22, w, 0, 0, 1), hh, M, b, inn), fillMesh(inn, hh * 0.8, 'soil')); flowers(pg, 14, w - 8, hh * 0.8); g.add(pg); }
      break; }
    default: g.add(sbox(l, h, w, M, 0, h / 2, 0, b));
  }
}
function buildFlowerbed(g, o, M) {
  const L = o.l, Wd = o.w, t = FB_PL, H = o.fh || FB_H, bv = o.ftype === 'chamfer' ? 2.2 : o.pol ? 0.8 : 0.35;
  let inner = rrPts(Wd - 2 * t, L - 2 * t, 0, 0, 1);
  switch (o.ftype) {
    case 'round': { const R = Math.min(18, Wd / 3); inner = rrPts(Wd - 2 * t, L - 2 * t, Math.max(0.5, R - t), 0); g.add(footPrism(rrPts(Wd, L, R, 0), H, M, bv, inner)); break; }
    case 'arch': { const out = archPts(Wd, L, 10); inner = archPts(Wd - 2 * t, L - 2 * t, 10); g.add(footPrism(out, H, M, bv, inner)); break; }
    default: {
      const sk = fbSticks(o), [sl, sr, sf, sb] = sk, Lm = Math.max(sl.l, sr.l), gap = Math.max(10, sb ? sb.l : sf.l - sl.t - sr.t), z0 = -(Lm + sf.t) / 2;
      // боковые от задней кромки, передняя снаружи во всю ширину, задняя между боковыми
      g.add(sbox(sl.t, sl.h, sl.l, M, -(gap / 2 + sl.t / 2), sl.h / 2, z0 + sl.l / 2, bv), sbox(sr.t, sr.h, sr.l, M, gap / 2 + sr.t / 2, sr.h / 2, z0 + sr.l / 2, bv), sbox(sf.l, sf.h, sf.t, M, 0, sf.h / 2, z0 + Lm + sf.t / 2, bv));
      if (sb) g.add(sbox(sb.l, sb.h, sb.t, M, 0, sb.h / 2, z0 + sb.t / 2, bv));
      const bt = sb ? sb.t : 0; inner = rrPts(gap, Lm - bt, 0, 0, 1).map(p => [p[0], p[1] + z0 + bt + (Lm - bt) / 2]);
      if (o.ftype === 'posts') for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(sbox(20, H + 10, 20, M, sx * (Wd / 2 - 6), (H + 10) / 2, sz * (L / 2 - 6), 0.6));
    }
  }
  const full = S.objs.some(s => s.type === 'slab' && s.attach && !isDeco(s.stype) && (s.mode === 'cover' || s.mode === 'flush') && Math.abs(s.x - o.x) < 5 && Math.abs(s.z - o.z) < 20); // под сплошной плитой газона не видно
  g.add(fillMesh(inner, H * (o.fill === 'grass' && !full ? 0.94 : 0.6), full ? 'soil' : o.fill));
  const covered = S.objs.some(s => s.type === 'slab' && s.attach && (s.mode !== 'half' || isDeco(s.stype)) || isPart(s) && s.prof === 'bed');
  if (o.fill === 'soil' && !covered) {
    const half = S.objs.some(s => s.type === 'slab' && s.attach && s.mode === 'half');
    const fg = new THREE.Group(); if (half) fg.position.z = (L - 2 * t) / 4; flowers(fg, Wd - 2 * t - 4, half ? (L - 2 * t) / 2 - 4 : L - 2 * t - 4, H * 0.6); g.add(fg);
  }
}
function buildSlab(g, o, M) {
  const fb = firstFb(), fh = fb ? (fb.fh || FB_H) : FB_H;
  if (isDeco(o.stype)) { const y0 = fb && o.attach ? fh : 0; for (const pc of decoPieces(o.stype)) { const sc = p => [p[0] * o.w, p[1] * o.l]; const me = footPrism(pc.pts.map(sc), o.t, M, o.pol ? 0.7 : 0.3, pc.hole ? pc.hole.map(sc) : null); me.position.y = y0; g.add(me); } return; }
  const y = o.attach && fb ? (o.mode === 'cover' ? fh : o.mode === 'flush' ? fh - o.t + 0.05 : fh * 0.6) : (inFlowerbed(o) ? fh * 0.6 : 0);
  const w = o.w, l = o.l, t = o.t, b = o.pol ? 0.8 : 0.35;
  switch (o.stype) {
    case 'chamfer': g.add(sbox(w, t, l, M, 0, y + t / 2, 0, Math.min(2.2, t / 2.2))); break;
    case 'pillow': { const pts = [[-w / 2, 0], [w / 2, 0], [w / 2, t * 0.6]]; for (let i = 1; i < 16; i++) { const a = i / 16; pts.push([w / 2 - a * w, t * 0.6 + (t * 0.4 + 4) * Math.sin(Math.PI * a)]); } pts.push([-w / 2, t * 0.6]); const me = prism(pts, l, M, b); me.position.y = y; g.add(me); break; }
    case 'roof': { const me = prism([[-w / 2, 0], [w / 2, 0], [w / 2, t], [0, t + 4], [-w / 2, t]], l, M, b); me.position.y = y; g.add(me); break; }
    case 'tilted': { const ang = Math.atan(8 / l), me = sbox(w, t, l, M, 0, 0, 0, b), pv = new THREE.Group(); pv.add(me); pv.rotation.x = ang; pv.position.y = y + t / 2 + (l / 2) * Math.sin(ang); g.add(pv); g.add(sbox(w * 0.6, 8, 6, M, 0, y + 4, -l / 2 + 6, 0.3)); break; }
    case 'steps': g.add(sbox(w, t, l, M, 0, y + t / 2, 0, b), sbox(w - 14, t, l - 14, M, 0, y + t * 1.5, 0, b)); break;
    default: g.add(sbox(w, t, l, M, 0, y + t / 2, 0, b));
  }
}
function baluster(h, r) { // turned table pedestal
  const pr = [[0, 0], [1, 0], [1, 0.06], [0.75, 0.1], [0.62, 0.18], [0.8, 0.3], [0.62, 0.45], [0.5, 0.6], [0.55, 0.75], [0.7, 0.86], [0.85, 0.94], [0.9, 1], [0, 1]];
  return new THREE.LatheGeometry(pr.map(p => new THREE.Vector2(p[0] * r, p[1] * h)), 40);
}
function benchLeg(h, d, thick, fancy, M) { // profile in (z,y), extruded along x
  let pts;
  if (fancy) { pts = []; const N = 14; for (let i = 0; i <= N; i++) { const t = i / N; pts.push([d / 2 - 2 - Math.sin(Math.PI * t) * d * 0.22 + (t > 0.85 ? (t - 0.85) * d * 0.6 : 0), t * h]); } for (let i = N; i >= 0; i--) { const t = i / N; pts.push([-(d / 2 - 2 - Math.sin(Math.PI * t) * d * 0.22 + (t > 0.85 ? (t - 0.85) * d * 0.6 : 0)), t * h]); } pts[0][0] = d / 2; pts[pts.length - 1][0] = -d / 2; }
  else pts = [[-d / 2, 0], [d / 2, 0], [d / 2 - 3, 4], [d / 2 - 5, h - 4], [d / 2 - 2, h], [-d / 2 + 2, h], [-d / 2 + 5, h - 4], [-d / 2 + 3, 4]];
  const me = prism(pts, thick, M, 0.8); me.geometry.rotateY(Math.PI / 2); return me;
}
const tStyle = o => o.style || (o.fancy ? (o.type === 'table' ? 'bal' : 'bal') : (o.type === 'table' ? 'rect' : 'slab'));
function buildTable(g, o, M) {
  const v = P.tables[o.v], top = 8, H = 75, bv = o.pol ? 2 : 1, stl = tStyle(o), legH = H - top, MU = stoneMat(partStone(o).id, false);
  if (stl === 'round') { const tg = new THREE.CylinderGeometry(v.l / 2, v.l / 2, top, 48), t = new THREE.Mesh(tg, MU); t.position.y = H - top / 2; t.castShadow = t.receiveShadow = true; g.add(t); const b = new THREE.Mesh(baluster(legH - 6, 12), MU); b.position.y = 6; b.castShadow = true; g.add(b); const ft = new THREE.Mesh(new THREE.CylinderGeometry(20, 22, 6, 40), MU); ft.position.y = 3; ft.castShadow = ft.receiveShadow = true; g.add(ft); return; }
  g.add(sbox(v.l, top, v.w, M, 0, H - top / 2, 0, bv));
  if (stl === 'bal') { for (const sx of (v.two || v.l >= 80 ? [-1, 1] : [0])) { const b = new THREE.Mesh(baluster(legH - 6, 10), MU); b.position.set(sx * v.l / 3, 6, 0); b.castShadow = true; g.add(b, sbox(26, 6, 26, M, sx * v.l / 3, 3, 0, 1)); } return; }
  if (v.two) { for (const sx of [-1, 1]) { const lg = benchLeg(legH, v.w * 0.75, 12, false, M); lg.position.x = sx * v.l / 3; g.add(lg); } }
  else g.add(sbox(16, legH - 6, 16, M, 0, 6 + (legH - 6) / 2, 0, 1), sbox(40, 6, 40, M, 0, 3, 0, 1));
}
function buildBench(g, o, M) {
  const stl = tStyle(o); if (stl === 'metal') return buildMetalBench(g, o); if (stl === 'wood') return buildWoodBench(g, o);
  const v = P.benches[o.v], seat = 8, H = 45, d = v.w, bv = o.pol ? 2 : 1, MU = stoneMat(partStone(o).id, false);
  if (stl === 'arc') {
    const dd = v.w + 8, R = v.l * 0.62, r0 = R - dd, a0 = Math.PI * 0.22, a1 = Math.PI * 0.78, pts = [];
    for (let i = 0; i <= 24; i++) { const a = a0 + (a1 - a0) * i / 24; pts.push([Math.cos(a) * R, -Math.sin(a) * R + R * 0.75]); }
    for (let i = 24; i >= 0; i--) { const a = a0 + (a1 - a0) * i / 24; pts.push([Math.cos(a) * r0, -Math.sin(a) * r0 + R * 0.75]); }
    const me = footPrism(pts, seat, M, 2.2); me.position.y = H - seat; g.add(me);
    for (const a of [a0 + 0.12, (a0 + a1) / 2, a1 - 0.12]) { const rm = (R + r0) / 2, b = new THREE.Mesh(cmUV(baluster(H - seat, 7), 44, H), MU); b.position.set(Math.cos(a) * rm, 0, Math.sin(a) * rm - R * 0.75); b.castShadow = true; g.add(b); }
    return;
  }
  if (stl === 'bal') { // thick seat with rounded edges on two turned legs (catalog 2, 3)
    g.add(sbox(v.l, seat, d + 2, M, 0, H - seat / 2, 0, 2.6));
    for (const sx of [-1, 1]) { const b = new THREE.Mesh(cmUV(baluster(H - seat, d * 0.4), 50, H), MU); b.position.set(sx * (v.l / 2 - 17), 0, 0); b.castShadow = true; g.add(b); }
    return;
  }
  // straight: seat on two rectangular stone posts (catalog 1)
  g.add(sbox(v.l, seat - 1, d + 2, M, 0, H - (seat - 1) / 2, 0, bv));
  for (const sx of [-1, 1]) g.add(sbox(10, H - seat + 1, d - 6, M, sx * (v.l / 2 - 16), (H - seat + 1) / 2, 0, 0.8));
}
function woodTex() {
  if (texCache.wood) return texCache.wood;
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#6b4024'; x.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 70; i++) { const y = rnd() * 64, a = 0.05 + rnd() * 0.12; x.strokeStyle = rnd() > 0.5 ? `rgba(40,20,8,${a})` : `rgba(150,95,55,${a})`; x.lineWidth = 0.6 + rnd() * 1.8; x.beginPath(); x.moveTo(0, y); for (let X = 0; X <= 512; X += 32) x.lineTo(X, y + Math.sin(X / 70 + i) * 1.6 + (rnd() - 0.5)); x.stroke(); }
  for (let i = 0; i < 4; i++) { const cx = rnd() * 512, cy = rnd() * 64; const gr = x.createRadialGradient(cx, cy, 0, cx, cy, 6); gr.addColorStop(0, 'rgba(35,18,6,.55)'); gr.addColorStop(1, 'rgba(35,18,6,0)'); x.fillStyle = gr; x.fillRect(cx - 8, cy - 8, 16, 16); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return texCache.wood = t;
}
function spiral(cz, cy, r0, turns, a0, dir = 1, N = 26) { const p = []; for (let i = 0; i <= N; i++) { const t = i / N, a = a0 + dir * t * turns * Math.PI * 2, r = r0 * (1 - t * 0.78); p.push([cz + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; }
function buildWoodBench(g, o) { // simple bench: wooden slats on two black steel legs
  const L = (P.metalBench[o.v] || P.metalBench[0]).l, iron = mat('iron', {color:0x121212, metalness:0.55, roughness:0.42, envMapIntensity:0.8}), wood = mat('woodM', {map:woodTex(), roughness:0.62, metalness:0, envMapIntensity:0.5});
  for (const sx of [-1, 1]) { const x = sx * (L / 2 - 14); g.add(sbox(5, 40, 30, iron, x, 20, 0, 0.3), sbox(7, 3, 34, iron, x, 41.5, 0, 0.2)); }
  for (let i = 0; i < 4; i++) g.add(sbox(L, 3, 7.4, wood, 0, 44.5, -12 + i * 8, 0.6));
}
function buildMetalBench(g, o) { // wrought-iron sides, wooden slats (customer photo)
  const v = P.metalBench[o.v] || P.metalBench[0], L = v.l;
  const iron = mat('iron', {color:0x121212, metalness:0.55, roughness:0.42, envMapIntensity:0.8}), wood = mat('woodM', {map:woodTex(), roughness:0.62, metalness:0, envMapIntensity:0.5});
  const tube = (pts, r = 1.3) => { const cv = new THREE.CatmullRomCurve3(pts.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal'); const me = new THREE.Mesh(new THREE.TubeGeometry(cv, Math.max(12, pts.length * 6), r, 8, false), iron); me.castShadow = true; return me; };
  for (const sx of [-1, 1]) {
    const sg = new THREE.Group(); sg.position.x = sx * (L / 2 - 1);
    // front leg rising into the armrest support, with an outward scroll at the foot
    sg.add(tube([[23, 1.5], [19, 10], [20, 24], [22, 36], [20, 44], [18, 54], [20, 62], [22, 65]]));
    sg.add(tube(spiral(26.5, 5, 4.5, 1.1, Math.PI, -1), 1.1));
    // armrest with a scroll at the front
    sg.add(tube([[21, 65], [8, 66.5], [-6, 66], [-18, 64.5]], 1.4));
    sg.add(tube(spiral(25, 62.5, 4.2, 1.15, Math.PI * 0.55, -1), 1.2));
    // rear leg running up into the back post, scroll at the top
    sg.add(tube([[-24, 1.5], [-21, 14], [-20, 30], [-21, 44], [-24, 58], [-28, 74], [-31, 88]]));
    sg.add(tube(spiral(-27.5, 91, 4, 1.15, -Math.PI * 0.15, 1), 1.1));
    // seat rail and decorative C-scrolls under the seat
    sg.add(tube([[21, 41], [0, 41], [-21, 41]], 1.2));
    sg.add(tube(spiral(-6, 30, 7.5, 0.9, Math.PI * 0.5, 1), 1.0), tube(spiral(7, 30, 6.5, 0.9, Math.PI * 1.5, -1), 1.0));
    sg.add(tube([[19, 18], [0, 22], [-20, 18]], 1.0));
    g.add(sg);
  }
  // stretcher between the sides
  const st = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, L - 2, 8), iron); st.rotation.z = Math.PI / 2; st.position.set(0, 16, -1); st.castShadow = true; g.add(st);
  // seat slats
  const slat = (w, t, y, z, rx) => { const geo = new THREE.BoxGeometry(L + 4, t, w); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (L + 4) / 120, uv.getY(i) * 0.25); const me = new THREE.Mesh(geo, wood); me.position.set(0, y, z); me.rotation.x = rx || 0; me.castShadow = me.receiveShadow = true; g.add(me); };
  for (let i = 0; i < 5; i++) slat(7, 2.6, 43.5, 19 - i * 8.6);
  // backrest slats, leaning back ~14°
  for (let i = 0; i < 4; i++) { const y = 52 + i * 9, z = -22.5 - (y - 52) * 0.25; slat(7, 2.4, y, z, -0.24); }
}
const FL_T = [['mix', 'Красные розы'], ['yellow', 'Жёлтые розы'], ['pink', 'Розовые розы'], ['none', 'Без цветов']];
const FL_C = {mix:[0x9c0f1c, 0xb3172a], red:[0x9c0f1c, 0xb3172a], yellow:[0xe9b21c, 0xf3c93a], pink:[0xe8a79c, 0xf1bdb2], white:[0xf3eee6, 0xe9b9b4]};
const lin = c => new THREE.Color(c).convertSRGBToLinear();
function roseGeo() { // бутон: чаша из лепестков и закрученная середина
  if (texCache.roseG) return texCache.roseG;
  const P0 = [], I = [], ring = (n, r0, r1, h0, h1, tw, wob) => { const b = P0.length / 3, N = 30; for (let k = 0; k <= 5; k++) for (let i = 0; i < N; i++) { const t = k / 5, a = i / N * 6.2832 + tw * t, lob = 1 + wob * Math.abs(Math.cos(a * n / 2)), r = (r0 + (r1 - r0) * Math.sin(t * 1.5708)) * (0.86 + 0.14 * lob); P0.push(Math.cos(a) * r, h0 + (h1 - h0) * t * (0.9 + 0.1 * lob), Math.sin(a) * r); }
    for (let k = 0; k < 5; k++) for (let i = 0; i < N; i++) { const p = b + k * N + i, q = b + k * N + (i + 1) % N; I.push(p, p + N, q, q, p + N, q + N); } };
  ring(5, 0.25, 1.9, 0, 2.5, 0.2, 0.35); ring(4, 0.2, 1.35, 0.35, 2.9, 0.9, 0.3); ring(3, 0.1, 0.75, 0.6, 3.05, 1.6, 0.3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3)); g.setIndex(I); g.computeVertexNormals(); return texCache.roseG = g;
}
function leafGeo() { if (texCache.leafG) return texCache.leafG; const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(1.7, 1.6, 0, 5); sh.quadraticCurveTo(-1.7, 1.6, 0, 0); const g = new THREE.ShapeGeometry(sh, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * 0.35 + p.getY(i) * p.getY(i) * 0.03); g.computeVertexNormals(); return texCache.leafG = g; }
function scatter(g, geo, m, list) { // много одинаковых листьев / цветов одним вызовом отрисовки: list = [x, y, z, масштаб, поворотX, Y, Z]
  if (!list.length) return; const me = new THREE.InstancedMesh(geo, m, list.length), o = new THREE.Object3D();
  list.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.scale.setScalar(q[3]); o.rotation.set(q[4], q[5], q[6]); o.updateMatrix(); me.setMatrixAt(i, o.matrix); }); me.instanceMatrix.needsUpdate = true; me.castShadow = true; me.frustumCulled = false; g.add(me);
}
const leafMats = () => [0x2c5a26, 0x3d7032, 0x24491f].map((c, i) => mat('leafR' + i, {color:lin(c), roughness:0.7, envMapIntensity:0.3, side:THREE.DoubleSide}));
const roseMats = (C, k) => C.map((c, i) => mat('rose' + k + i, {color:lin(c), roughness:0.6, envMapIntensity:0.35, side:THREE.DoubleSide}));
function vaseFlowers(g, y, r, col = 'mix') {
  if (col === 'none') return; let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, ms = roseMats(FL_C[col] || FL_C.mix, col), stem = mat('stemR', {color:lin(0x3a6a2a), roughness:1}), lm = leafMats(), RO = [[], []], LE = [[], [], []];
  const N = 19; for (let i = 0; i < N; i++) { const k = Math.sqrt((i + 0.5) / N), a = i * 2.39996, R = k * r * 2.35, h = 23 - k * k * 7 + rnd() * 3, x = Math.cos(a) * R, z = Math.sin(a) * R;
    RO[i % 2].push([x, y + h, z, 0.95 + rnd() * 0.25, z * 0.05, rnd() * 6, -x * 0.05]);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, Math.hypot(h, R * 0.85), 5), stem); st.position.set(x * 0.57, y + h / 2, z * 0.57); st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x * 0.85, h, z * 0.85).normalize()); g.add(st); }
  for (let i = 0; i < 70; i++) { const a = i * 2.39996, k = Math.sqrt((i + 0.5) / 70), R = r * (0.55 + 1.6 * k), h = 2 + k * 5 + rnd() * 9; LE[i % 3].push([Math.cos(a) * R * 0.72, y + h, Math.sin(a) * R * 0.72, 1.25 + rnd() * 0.6, 0.9 + rnd() * 0.5, -a + 1.57, 0]); }
  RO.forEach((l, i) => scatter(g, roseGeo(), ms[i], l)); LE.forEach((l, i) => scatter(g, leafGeo(), lm[i], l));
}
function bushAt(rnd, RO, LE, cx, y, cz, rx, rz, H, nl, nf, k = 1) { // кустик: листва куполом и цветы сверху
  for (let i = 0; i < nl; i++) { const a = rnd() * 6.283, q = Math.sqrt(rnd()); LE[i % 3].push([cx + Math.cos(a) * q * rx, y + 0.5 + rnd() * H * 0.9 * Math.sqrt(1 - q * q), cz + Math.sin(a) * q * rz, (0.5 + rnd() * 0.35) * k, rnd() * 1.8, rnd() * 6, rnd()]); }
  for (let i = 0; i < nf; i++) { const a = rnd() * 6.283, q = Math.sqrt(rnd()) * 0.95; RO[i % RO.length].push([cx + Math.cos(a) * q * rx, y + H * (0.25 + 0.72 * Math.sqrt(1 - q * q)), cz + Math.sin(a) * q * rz, (0.42 + rnd() * 0.22) * k, rnd() - 0.5, rnd() * 6, rnd() - 0.5]); } }
function roseBush(g) { let sd = 9; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, RO = [[], []], LE = [[], [], []]; bushAt(rnd, RO, LE, 0, 0, 0, 25, 15, 20, 420, 60); roseMats(FL_C.white, 'white').forEach((m, i) => scatter(g, roseGeo(), m, RO[i])); leafMats().forEach((m, i) => scatter(g, leafGeo(), m, LE[i])); }
function flowers(g, w, l, y) { // клумба в цветнике с грунтом
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, cols = [[0xb3172a], [0xe9b21c], [0xf3eee6], [0x8a3a86], [0xd9762f]], LE = [[], [], []], nx = Math.max(1, Math.round(w / 17)), nz = Math.max(1, Math.round(l / 19)), RS = cols.map(() => [[]]);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = (i + 0.5) / nx * w - w / 2 + (rnd() - 0.5) * 4, z = (j + 0.5) / nz * l - l / 2 + (rnd() - 0.5) * 4, r = 5.2 + rnd() * 1.6; bushAt(rnd, RS[(i * 2 + j * 3) % 5], LE, x, y, z, r, r, 8 + rnd() * 2, 46, 8, 0.9); }
  RS.forEach((R, i) => scatter(g, roseGeo(), mat('bed' + i, {color:lin(cols[i][0]), roughness:0.7, envMapIntensity:0.3, side:THREE.DoubleSide}), R[0])); leafMats().forEach((m, i) => scatter(g, leafGeo(), m, LE[i]));
}
const DECOR_T = ['vase', 'lamp', 'cube', 'book', 'table', 'bench', 'thuja', 'arch'];
const groupKey = o => (o.type === 'monument' || ((o.type === 'flowerbed' || o.type === 'slab' || isFrame(o) || isSide(o) || isPart(o)) && o.attach)) ? 'cx' : 'o' + o.id;
const SMALL_T = ['vase', 'lamp', 'cube', 'book'];
function slabTop(sl) {
  const fb = firstFb(), fh = fb ? (fb.fh || FB_H) : FB_H;
  const tt = sl.t * (sl.stype === 'steps' ? 2 : 1);
  if (sl.attach && fb) return sl.mode === 'flush' ? fh + 0.05 : (sl.mode === 'cover' ? fh : fh * 0.6) + tt;
  return (inFlowerbed(sl) ? fh * 0.6 : 0) + tt;
}
const covers = (q, x, z) => { const e = ext(q); return Math.abs(x - q.x) < e.hx - 1 && Math.abs(z - q.z) < e.hz - 1; };
function baseLocal(x, z) { const m = mon(), th = -m.rot * Math.PI / 180, dx = x - m.x, dz = z - m.z; return [dx * Math.cos(th) - dz * Math.sin(th), dx * Math.sin(th) + dz * Math.cos(th)]; }
function onBase(o, x = o.x, z = o.z) { const m = mon(); if (!m || !m.baseOn || !SMALL_T.includes(o.type)) return false; const [lx, d] = baseLocal(x, z), sh = m.shelf ? 1 : 0; if (S.objs.some(q => isPart(q) && q.prof === 'plan' && partHit(q, x, z))) return true; return Math.abs(lx) <= m.bl / 2 + sh * 6 && d >= -m.bw / 2 - sh * 2 && d <= m.bw / 2 + sh * 8; }
/* установочные плиты: 2 шт. по 65×195×5, комплекс стоит на них */
const MP_W = 130, MP_D = 195, MP_H = 5;
function mpRect() { const m = mon(); if (!S.mplate || S.mplate === 'none' || !m) return null; const f = monFoot(m), th = -m.rot * Math.PI / 180, dist = -f.d / 2 - 5 + MP_D / 2;
  return {x:m.x + dist * Math.sin(th), z:m.z + dist * Math.cos(th), th}; }
function onMP(x, z) { const r = mpRect(); if (!r) return false; const dx = x - r.x, dz = z - r.z, c = Math.cos(r.th), sn = Math.sin(r.th), lx = dx * c - dz * sn, lz = dx * sn + dz * c; return Math.abs(lx) <= MP_W / 2 + 0.5 && Math.abs(lz) <= MP_D / 2 + 0.5; }
function supportAt(o, x = o.x, z = o.z) { const y0 = onMP(x, z) ? MP_H : 0; if (!SMALL_T.includes(o.type)) return y0; let y = onBase(o, x, z) ? mon().bh : 0; for (const q of S.objs) if (q.type === 'slab' && (isDeco(q.stype) ? decoHit(q, x, z) : covers(q, x, z))) y = Math.max(y, slabTop(q)); else if (isPart(q) && (q.prof === 'plan' || q.prof === 'bed') && partHit(q, x, z)) y = Math.max(y, partY(q) + q.c); else if (q.type === 'cube' && q.id !== o.id && o.type !== 'cube' && covers(q, x, z)) y = Math.max(y, supportAt(q) - (onMP(q.x, q.z) ? MP_H : 0) + size(q).h); return y + y0; }
function ignorePair(a, b) { if (groupKey(a) === groupKey(b)) return true; const t = [a.type, b.type]; return t.includes('slab') && t.includes('flowerbed'); }
function hits(o, x = o.x, z = o.z) {
  const e = ext(o, x, z), pad = 1, onSlab = supportAt(o, x, z) > 0;
  const ob = onBase(o, x, z);
  for (const q of S.objs) { if (q.id === o.id || ignorePair(o, q) || isPart(q) || isPart(o)) continue; if ((q.type === 'cube' && SMALL_T.includes(o.type) && covers(q, x, z)) || (o.type === 'cube' && SMALL_T.includes(q.type) && Math.abs(q.x - x) < 9 && Math.abs(q.z - z) < 9)) continue; if (onSlab && (q.type === 'slab' || q.type === 'flowerbed') && covers(q, x, z)) continue;
    if (ob && q.type === 'monument') { const [lx, d] = baseLocal(x, z), r = (e.x1 - e.x0) / 2; if (Math.abs(lx - (q.sx || 0)) < q.sw / 2 + r && Math.abs(d - (q.sz || 0)) < q.st / 2 + r - (q.sy ? 3 : 0)) return q; continue; }
    const f = ext(q); if (e.x0 < f.x1 + pad && e.x1 > f.x0 - pad && e.z0 < f.z1 + pad && e.z1 > f.z0 - pad) return q; }
  return null;
}
const insidePlot = (o, x, z) => { const e = ext(o, x, z); return e.x0 >= -S.plot.w / 2 - 0.5 && e.x1 <= S.plot.w / 2 + 0.5 && e.z0 >= -S.plot.d / 2 - 0.5 && e.z1 <= S.plot.d / 2 + 0.5; };
function groupHits(o) { const mem = groupKey(o) === 'cx' ? S.objs.filter(q => groupKey(q) === 'cx') : [o]; return mem.some(q => hits(q)); }
function findFree(o, px, pz) {
  for (let d = 0; d <= 400; d += 5) {
    const c = []; if (d === 0) c.push([0, 0]); else for (let i = -d; i <= d; i += 5) c.push([i, -d], [i, d], [-d, i], [d, i]);
    c.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    for (const [dx, dz] of c) { const x = px + dx, z = pz + dz; if (insidePlot(o, x, z) && !hits(o, x, z)) return [x, z]; }
  }
  return null;
}
function resolveOverlaps() { for (const o of S.objs) if (DECOR_T.includes(o.type) && !o.attach && hits(o)) { const p = findFree(o, o.x, o.z); if (p) { o.x = p[0]; o.z = p[1]; } } }
function doubleDecals(m) {
  const pr = polys(m.form).map(pp => [Math.min(...pp.map(p => p[0])), Math.max(...pp.map(p => p[0]))]).sort((p, q) => p[0] - q[0]);
  const xs = pr.length >= 2 ? [(pr[0][0] + pr[0][1]) / 2, (pr[pr.length - 1][0] + pr[pr.length - 1][1]) / 2] : [0.26, 0.74];
  const w = Math.round(Math.min(m.sw * 0.19, pr.length >= 2 ? (pr[0][1] - pr[0][0]) * m.sw * 0.55 : 1e9)), out = [];
  for (const [i, sx] of [[0, xs[0]], [1, xs[1]]]) {
    out.push({id:uid++, kind:'portrait', cx:m.sw * sx, cy:m.sh * 0.66, w, h:Math.round(w * 1.3), rot:0, shape:'oval', pt:'portrait', src:null});
    out.push({id:uid++, kind:'text', role:'metrika', text:i ? 'ИВАНОВА\nМария Петровна\n1942 – 2021' : 'ИВАНОВ\nИван Иванович\n1940 – 2020', font:'Forum', fs:+(m.sw * 0.028).toFixed(1), cx:m.sw * sx, cy:m.sh * 0.25, rot:0, cut:false});
  }
  for (const d of out) if (d.kind === 'text') fitText(d, m);
  return out;
}
const SHOW_EX = false;
const SHOW_SCULPT = false; // скульптурные модели (по фото) пока убраны // примеры работ временно скрыты — возвращаем поэтапно
const EX = [
  ['e0', 'С колонной', {form:'p0', size:[60, 125, 8], fb:[{fill:'soil'}], slab:{stype:'flat', mode:'cover'}, vb:[['r', 'vase', 'side', 6]], arch:{kind:'column', h:170, c:24, stone:'in_red'}}], ['k0', 'Православный крест', {form:'k0', size:[70,100,12], btype:'step', fb:[{fill:'soil'}], slab:{}}],
  ['e1', 'Пример 1', {form:'p1', fb:[{fill:'grass'}], slab:{stype:'dmal', stone:'ua_pokost'}}], ['e2', 'Пример 2', {form:'p2', fb:[{fill:'grass'}], slab:{stype:'dmid'}}],
  ['e3', 'Пример 3', {form:'p3', fb:[{fill:'grass'}], slab:{stype:'dmal'}}], ['e4', 'Пример 4', {form:'p4', shelf:'ua_leznik', fb:[{fill:'grass'}], slab:{stype:'dmal', stone:'ua_leznik'}, vb:[['l', 'vase']]}],
  ['e5', 'Пример 5', {form:'p5', fb:[{fill:'grass'}], slab:{stype:'dmid'}, vb:[['l', 'vase']]}], ['e6', 'Пример 6', {form:'p6', fb:[{fill:'grass'}], slab:{stype:'dmid'}, vb:[['r', 'vase']]}],
  ['e7', 'Пример 7', {form:'p7', shelf:'ua_leznik', fb:[{fill:'soil'}], slab:{stype:'flat', mode:'inner', stone:'ua_leznik'}, vb:[['l', 'vase'], ['r', 'lamp']]}], ['e8', 'Пример 8', {form:'p8', shelf:'ua_leznik', fb:[{fill:'grass'}], vb:[['r', 'vase']]}],
  ['e11', 'Пример 11', {form:'p11', shelf:'ua_leznik', fb:[{fill:'grass'}], slab:{stype:'dbig', stone:'ua_leznik'}, vb:[['l', 'vase']]}], ['e12', 'Пример 12', {form:'p12', stB:'ua_leznik', fb:[{fill:'soil', stone:'ua_leznik'}], slab:{stype:'flat', mode:'cover', stone:'ua_leznik'}, arch:{kind:'pillar', side:'l', stone:'ua_leznik', hk:1, pw:18, ctop:'ua_gabbro'}, vb:[['r', 'vase']], thuja:1}],
  ['e13', 'Пример 13', {form:'p13', shelf:'ua_leznik', fb:[{fill:'soil'}], slab:{stype:'steps', mode:'cover'}, arch:{kind:'pillar', side:'l', stone:'ua_leznik'}, vb:[['l', 'vase', 'front']]}], ['e14', 'Пример 14', {form:'p14', fb:[{fill:'grass'}], slab:{stype:'brook', stone:'ua_pokost'}, vb:[['l', 'lamp']], vped:'r'}],
  ['e15', 'Пример 15', {form:'p15', shelf:'ua_leznik', fb:[{fill:'soil'}], slab:{stype:'steps', mode:'cover'}, arch:{kind:'pillar', side:'l', stone:'ua_leznik'}, vb:[['l', 'vase', 'front']]}], ['e16', 'Пример 16', {form:'p16', shelf:'ua_pokost', fb:[{fill:'soil'}], slab:{stype:'steps', mode:'cover'}, arch:{kind:'pillar', side:'l', stone:'ua_pokost'}, vb:[['l', 'vase', 'front']]}],
  ['e18', 'Пример 18', {form:'p18', shelf:'ua_leznik', fb:[{fill:'soil'}], slab:{stype:'steps', mode:'cover'}, arch:{kind:'pillar', side:'l', stone:'ua_leznik'}, vb:[['l', 'vase', 'front']]}], ['e19', 'Пример 19', {form:'p19', shelf:'ua_pokost', fb:[{fill:'soil'}], slab:{stype:'steps', mode:'cover'}, arch:{kind:'pillar', side:'l', stone:'ua_pokost'}, vb:[['l', 'vase', 'front']]}],
  ['e20', 'Пример 20', {form:'p20', size:[55, 115, 8], fb:[{fill:'grass'}], vb:[['l', 'vase']], bench:1, table:1, thuja:1, pw:240, pd:240}], ['e21', 'Пример 21', {form:'p21', size:[70, 106, 8], fb:[{fill:'grass'}], bench:1, benchStyle:'wood', pw:240, pd:240}],
  ['e22', 'Пример 22: арка «кокошник»', {form:'63', btype:'step', stB:'ua_leznik', fb:[{fill:'grass'}], slab:{mode:'half', stone:'ua_leznik'}, arch:{kind:'arch', top:'ogee', stone:'ua_leznik'}}], ['e23', 'Пример 23: киот с куполом', {form:'63', btype:'step', fb:[{fill:'grass'}], arch:{kind:'kiot'}}],
  ['e24', 'Пример 24', {form:'pd24', size:[120, 130, 8], minBl:130, fb:[{fill:'grass'}, {fill:'grass'}]}], ['e25', 'Пример 25', {form:'pd25', size:[170, 95, 8], split:1, minBl:180, fb:[{fill:'grass', fx:0.165, fw:70}, {fill:'grass', fx:0.835, fw:70}], vasec:1}],
  ['e26', 'Пример 26', {form:'pd26', size:[120, 110, 8], minBl:130, fb:[{fill:'grass'}, {fill:'grass'}], arch:{kind:'cross', side:'c', stone:'ua_leznik'}}], ['e27', 'Пример 27', {form:'pd27', size:[130, 105, 8], minBl:140, fb:[{fill:'grass'}, {fill:'grass'}], arch:{kind:'cross', side:'c', stone:'ua_pokost'}}],
  ['e28', 'Пример 28', {form:'pd28', size:[120, 120, 10], minBl:130, btype:'step', fb:[], arch:{kind:'cross', side:'c', ctype:'flared', stone:'ua_pokost'}}], ['e29', 'Пример 29', {form:'pd29', size:[130, 100, 8], fb:[{fill:'grass'}, {fill:'grass'}], vb:[['l', 'vase'], ['r', 'vase']]}],
  ['e30', 'Пример 30: прорезь-крест', {form:'pd30', size:[120, 108, 8], minBl:130, fb:[{fill:'grass'}]}], ['e31', 'Пример 31', {form:'pd31', size:[130, 118, 8], split:1, minBl:140, fb:[{fill:'soil', fx:0.235, fw:56, lenMode:'custom', l:45}, {fill:'soil', fx:0.765, fw:56, lenMode:'custom', l:45}], dlay:[['r', 0.235, 0.7, 30], ['t', 0.235, 0.3, 2.6], ['r', 0.765, 0.7, 30, ], ['t', 0.765, 0.3, 2.6, 'ИВАНОВ\nПётр Иванович\n1965 – 2016']], arch:{kind:'cross', side:'c', ctype:'orth', stone:'ua_leznik'}, vasec:1, thuja:2, bench:1, table:1, pw:320, pd:260}],
  ['e32', 'Пример 32', {form:'pd32', size:[130, 140, 10], minBl:140, fb:[{fill:'soil', stone:'ua_pokost'}, {fill:'soil', stone:'ua_pokost'}], slab:{stype:'flat', stone:'ua_pokost'}, arch:{kind:'pillar', side:'c', stone:'ua_pokost'}}], ['e33', 'Пример 33', {form:'pd33', size:[150, 122, 8], minBl:160, fb:[{fill:'grass'}], vasec:'base'}],
  ['k5', 'Крест к5', {form:'pk5', size:[60, 130, 8], dlay:[['t', 0.5, 0.13, 2.4]], fb:[{fill:'grass'}], vped:'r', thuja:1, pw:220}], ['k6', 'Крест к6', {form:'pk6', size:[60, 126, 10], btype:'step', dlay:[['t', 0.5, 0.14, 2.2]], fb:[{fill:'soil'}], slab:{}}],
  ['k7', 'Крест к7', {form:'pk7', fb:[], arch:{kind:'cross', side:'l', ctype:'orth', stone:'ua_leznik', hk:0.85, wk:0.5, front:true, ov:8}}], ['k8', 'Крест к8', {form:'pk8', fb:[], arch:{kind:'cross', side:'l', stone:'ua_pokost', hk:1.25, wk:0.55, front:true, ov:5}}],
  ['k9', 'Крест к9', {form:'pk9', shelf:'ua_leznik', fb:[], arch:{kind:'cross', side:'l', stone:'ua_leznik', hk:1.25, wk:0.5}}], ['k10', 'Крест к10', {form:'pk10', fb:[], arch:{kind:'cross', side:'l', ctype:'flared', stone:'ua_pokost', hk:1.25, wk:0.62}}],
  ['k11', 'Крест к11', {form:'pk11', size:[60, 128, 8], base:false, fb:[{fill:'grass', ftype:'chamfer', lenMode:'120'}], dlay:[['t', 0.5, 0.17, 2.2]]}], ['k12', 'Крест к12', {form:'pk12', size:[70, 127, 8], dlay:[['r', 0.3, 0.2, 20], ['t', 0.72, 0.2, 2.2, DEF_TXT[3]]], fb:[{fill:'grass'}]}],
  ['m3', 'Мемориальный комплекс 3', {form:'63', fb:[{fill:'grass'}], arch:{kind:'arch', c:16, stone:'ua_leznik'}, vases:2, thuja:2, fence:{on:true, type:'o4', ball:true}, pw:240, pd:260, podium:15, surface:'tiles'}],
  ['m4', 'Мемориальный комплекс 4', {form:'pm4', size:[75, 150, 10], btype:'step', fb:[{fill:'soil'}], slab:{}, vb:[['l', 'vase', 'side', 1]], podium:20, surface:'tiles'}],
  ['m5', 'Мемориальный комплекс 5', {form:'pm5', size:[65, 136, 8], fb:[{fill:'grass'}], arch:{kind:'pillar', side:'l', stone:'ua_leznik', hk:1.1, pw:22}, vb:[['r', 'vase']], thuja:1, fence:{on:true, type:'o5', stone:'ua_leznik'}, pw:220}],
  ['m6', 'Мемориальный комплекс 6', {form:'pm6', size:[70, 120, 8], stB:'ua_pokost', fb:[{fill:'grass'}], arch:{kind:'portal', stone:'ua_pokost'}, thuja:2, fence:{on:true, type:'o1', stone:'ua_pokost'}, pw:240, pd:250, surface:'tiles'}],
  ['m7', 'Мемориальный комплекс 7', {form:'pm7', size:[60, 120, 8], stB:'ua_pokost', fb:[{fill:'soil'}], slab:{stype:'flat'}, arch:{kind:'cross', side:'l', stone:'ua_pokost', hk:1.3, wk:0.55}, vb:[['r', 'vase', 'front']], thuja:1, fence:{on:true, type:'o1', stone:'ua_gabbro'}, pw:230, pd:250}],
  ['m8', 'Мемориальный комплекс 8', {form:'25', stS:'ua_leznik', stB:'ua_leznik', fb:[{fill:'soil'}], arch:{kind:'portal', col:'round', stone:'ua_leznik'}, vases:2, table:1, fence:{on:true, type:'o4', ball:true}, pw:280, pd:260, podium:20, surface:'tiles'}],
  ['m9', 'Мемориальный комплекс 9', {form:'pm9', size:[70, 146, 8], dlay:[['p', 0.5, 0.3, 16], ['t', 0.5, 0.12, 2.6]], fb:[{fill:'grass'}], vb:[['l', 'vase', 'front']], thuja:2, fence:{on:true, type:'o5', stone:'ua_pokost'}, pw:250, pd:240, surface:'gravel'}]
];
const NO_CX = {sx:0, sy:0, sz:0, trim:null, trim0:null, bush:null, cxSt:null}; // у обычного памятника сдвигов и деталей комплекса нет
function applyConfig(c, quiet) {
  S.cx = null;
  const m = mon(), wasDbl = isDbl(m.form), dbl = isDbl(c.form);
  S.objs = S.objs.filter(o => o.type === 'monument'); sel = null;
  Object.assign(m, {rot:0, x:0, polS:false, polB:false, baseOn:c.base !== false, autoBase:true, btype:c.btype || 'flat', form:c.form, stS:c.stS || null, stB:c.stB || null, shelf:c.shelf || null, split:!!c.split, minBl:c.minBl || 0}, NO_CX);
  S.stone = c.stone || 'ua_gabbro'; S.decals = []; S.back = [];
  const sz = c.size || (isExF(c.form) && !dbl ? [Math.round(Math.min(80, Math.max(45, 110 * SH[c.form].ar)) / 5) * 5, 110, 8] : dbl ? [120, 60, 8] : [60, 120, 8]); Object.assign(m, {sw:sz[0], sh:sz[1], st:sz[2], cut:c.cut || ''}); if (!c.minBl && (c.vb || []).some(v => v[2] !== 'front')) m.minBl = m.sw + 36;
  S.plot = {w:c.pw || (dbl ? 280 : 200), d:c.pd || (dbl ? 230 : 230)}; S.surface = c.surface || 'paving'; S.podium = c.podium || 0;
  S.fence = Object.assign({on:false, post:0, step:50, ball:false, stone:null, type:'posts', gate:true}, c.fence || {});
  m.z = -S.plot.d / 2 + 25;
  for (const e of c.fb || []) S.objs.push(Object.assign({id:uid++, type:'flowerbed', ftype:'classic', fh:10, x:0, z:0, rot:0, w:60, l:100, auto:true, lenMode:c.fbl || (dbl ? '100' : '120'), attach:true, fill:'grass', pol:false, stone:null}, e));
  if (c.slab) S.objs.push(Object.assign({id:uid++, type:'slab', stype:'flat', w:60, l:100, t:5, auto:true, mode:'cover', attach:true, x:0, z:0, rot:0, pol:false, stone:null}, c.slab));
  fitAll();
  const f = monFoot(m), W = S.plot.w / 2, D = S.plot.d / 2, zv = m.z + f.d / 2 + 18, vx = Math.min(W - 16, Math.max(m.sw, f.w) / 2 + 22);
  const add = o => S.objs.push(Object.assign({id:uid++, rot:0, stone:null, pol:false, fancy:false, v:0}, o));
  for (const a of [].concat(c.arch || [])) { const o = Object.assign({id:uid++, type:'arch', x:0, z:0, rot:0, stone:null, pol:false}, ARCH_DEF[a.kind](), a); if (!isSide(o)) placeArch(o, m, a.side || -1); S.objs.push(o); }
  fitAll();
  fitAll();
  if (c.vases) { add({type:'vase', v:3, ped:true, x:-vx, z:zv}); if (c.vases > 1) add({type:'vase', v:3, ped:true, x:vx, z:zv}); }
  if (c.vasec) add(c.vasec === 'base' ? {type:'vase', v:1, ped:false, attach:true, x:m.x, z:m.z} : {type:'vase', v:3, ped:true, x:0, z:zv});
  for (const [side, kind, how, vv] of c.vb || []) { // vase / lamp standing on the base (or shelf) beside the stela, as on the photos
    const sx = side === 'r' ? 1 : -1, foot = kind === 'lamp' ? 14 : Math.max(10, Math.round(P.vases[1].h * 0.42)), pil = S.objs.find(q => isSide(q) && q.side === side), pw = pil ? (pil.kind === 'pillar' ? pil.w : pil.c) : 0;
    const lx = how === 'front' ? sx * (m.sw / 2 + pw / 2 - 2) : sx * (m.sw / 2 + pw + foot / 2 + 2), d = how === 'front' ? m.bw / 2 + (m.shelf ? 8 : 0) - foot / 2 - 0.5 : 0, th = -m.rot * Math.PI / 180;
    add({type:kind, v:kind === 'lamp' ? 0 : vv || 1, ped:false, attach:true, x:Math.round(m.x + d * Math.sin(th) + lx * Math.cos(th)), z:Math.round(m.z + d * Math.cos(th) - lx * Math.sin(th))});
  }
  if (c.lamp) add({type:'lamp', x:vx, z:zv});
  if (c.vped) add({type:'vase', v:3, ped:true, x:(c.vped === 'r' ? 1 : -1) * vx, z:zv});
  if (c.thuja && SHOW_THUJA) { const tx = Math.min(W - 20, vx + 40); add({type:'thuja', h:180, x:-tx, z:m.z + 5}); if (c.thuja > 1) add({type:'thuja', h:180, x:tx, z:m.z + 5}); }
  if (c.bench) add({type:'bench', style:c.benchStyle || 'slab', x:-(W - 60), z:D - 25});
  if (c.table) add({type:'table', style:'round', v:0, x:W - 40, z:D - 40});
  S.decals = c.dlay ? c.dlay.map(([k, fx, fy, v, t]) => k === 'p' || k === 'r' ? {id:uid++, kind:'portrait', cx:Math.round(m.sw * fx), cy:Math.round(m.sh * fy), w:v, h:Math.round(v * 1.3), rot:0, shape:k === 'r' ? 'rect' : 'oval', pt:'portrait', src:null} : {id:uid++, kind:'text', role:'metrika', text:t || DEF_TXT[2], font:'Forum', fs:v, cx:Math.round(m.sw * fx), cy:Math.round(m.sh * fy), rot:0, cut:false}) : dbl ? doubleDecals(m) : defaultDecals(m);
  S.dl = {w:m.sw, h:m.sh, dbl, form:m.form};
  if (!SH[m.form].gen) getImg(`forms/f${m.form}.webp`);
  if (quiet) return;
  commit(); setView('p34');
}


function applyPreset(id) {
  S.cx = null;
  const m = mon(), wasDbl = isDbl(m.form);
  S.objs = S.objs.filter(o => o.type === 'monument'); sel = null;
  Object.assign(m, {rot:0, x:0, polS:false, polB:false, baseOn:true, autoBase:true, btype:'flat', stS:null, stB:null, shelf:null, split:false, minBl:0}, NO_CX);
  S.fence = {on:false, post:0, step:50, ball:false, stone:null, type:'posts', gate:true};
  const dbl = ['p5', 'p6', 'p7', 'p8'].includes(id);
  S.plot = dbl ? {w:300, d:230} : {w:180, d:230}; S.surface = 'paving'; S.podium = 0; S.env = !dbl || id === 'p7' ? S.env : S.env;
  m.z = -S.plot.d / 2 + 25;
  const fb = (e = {}) => S.objs.push(Object.assign({id:uid++, type:'flowerbed', ftype:'classic', fh:10, x:0, z:0, rot:0, w:60, l:108, auto:true, lenMode:'std', attach:true, fill:'grass', pol:false, stone:null}, e));
  const slab = (e = {}) => S.objs.push(Object.assign({id:uid++, type:'slab', stype:'flat', w:60, l:100, t:5, auto:true, mode:'cover', attach:true, x:0, z:0, rot:0, pol:false, stone:null}, e));
  const put = o => S.objs.push(Object.assign({id:uid++, rot:0, stone:null, pol:false, fancy:false, v:0}, o));
  if (!dbl) { // стр. 1 каталога: прямая стела без оформления на цоколе, брусчатка на плите
    Object.assign(m, {form:'g1', sw:60, sh:120, st:8}); S.podium = 15;
    if (id === 'p1') fb({lenMode:'117'});
    if (id === 'p2') { fb({lenMode:'117'}); slab(); }
    if (id === 'p3') slab({auto:false, w:70, l:120, t:5});
    if (id === 'p4') { fb({lenMode:'117'}); slab({mode:'flush'}); }
  } else { // стр. 2–3: прямая горизонтальная стела на узком цоколе, вазы с розами на кубиках по бокам
    Object.assign(m, {form:'gh1', sw:120, sh:60, st:8, minBl:70});
    if (id === 'p5') { fb({lx:-49}); fb({lx:49}); }
    if (id === 'p6') fb();
    if (id === 'p7') fb({auto:true, fw:130, w:130, l:78, lenMode:'custom'});
    if (id === 'p8') fb({auto:true, fw:155, w:155, l:72, lenMode:'custom'});
  }
  S.decals = !dbl ? [] : [['g', 8.5, 47.5, 19, 2], ['p', 48.5, 37.5, 18], ['p', 70, 36, 18], ['t', 17.5, 26, 2.5, 'Имя\nОтчество\n01.01.1900 – 01.01.2000'], ['t', 101.5, 27.5, 2.5, 'Имя\nОтчество\n01.01.1900 – 01.01.2000'], ['t', 60, 9.5, 5.2, 'ФАМИЛИЯ'],
    ['g', 26, 9.5, 25, id === 'p7' ? 13 : 21, 1], ['g', 93, 9.5, 25, id === 'p7' ? 19 : 21]].map(([k, cx, cy, v, t, fl]) => k === 'p' ? {id:uid++, kind:'portrait', cx, cy, w:v, h:Math.round(v * 1.35), rot:0, shape:'rect', pt:'portrait', src:null} : k === 'g' ? {id:uid++, kind:'gfx', cat:'g', n:t, w:v, ar:1, cx, cy, rot:0, flip:!!fl, def:1} : {id:uid++, kind:'text', role:'metrika', text:t, font:'PT Serif', fs:v, cx, cy, rot:0, cut:false});
  S.back = []; delete S.decNone; S.dl = {w:m.sw, h:m.sh, dbl, form:m.form};
  fitAll();
  const f = monFoot(m), z0 = m.z + f.d / 2;
  if (id === 'p2') put({type:'vase', v:1, ped:false, fl:'none', x:-17, z:z0 + 11});
  if (id === 'p3') { const sl = S.objs.find(o => o.type === 'slab'); sl.w = f.w; }
  if (dbl) { const vx = m.sw / 2 + {p5:44, p6:20, p7:22, p8:36}[id], vz = z0 + 4; for (const sx of [-1, 1]) { put({type:'cube', v:0, x:sx * vx, z:vz}); put({type:'vase', v:2, ped:false, fl:'red', x:sx * vx, z:vz}); } }
  commit(); setView(dbl ? 'front' : 'cx');
}
function vaseGeom(h, sq) {
  const r = h * 0.22;
  if (sq) { const prof = [[1.02, 0], [1.02, 0.1], [0.82, 0.12], [0.8, 0.17], [0.7, 0.2], [0.72, 0.27], [0.95, 0.42], [1.08, 0.54], [1.08, 0.66], [0.88, 0.76], [0.82, 0.86], [0.95, 0.97], [0.95, 1], [0.7, 1]], P0 = [], U = [], I = []; // четырёхгранная ваза
    for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, c = Math.cos(a), sn = Math.sin(a), b0 = P0.length / 3; prof.forEach(([q, v], i) => { for (const e of [-1, 1]) { const x = e * q * r, z = q * r; P0.push(x * c + z * sn, v * h, -x * sn + z * c); U.push(e * q * r / 40, v * h / 40); } if (i) { const k = b0 + (i - 1) * 2; I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; }
  // точёная ваза, как на фото каталога: ножка, шар, горло с раструбом
  const prof = [[0, 0], [0.74, 0], [0.76, 0.03], [0.7, 0.06], [0.56, 0.075], [0.6, 0.1], [0.5, 0.125], [0.42, 0.17], [0.46, 0.215], [0.6, 0.27], [0.8, 0.37], [0.96, 0.48], [1.02, 0.57], [1, 0.65], [0.88, 0.72], [0.74, 0.765], [0.72, 0.79], [0.78, 0.8], [0.76, 0.82], [0.7, 0.85], [0.72, 0.9], [0.84, 0.955], [0.96, 0.98], [0.96, 1], [0.78, 1], [0.6, 0.93], [0, 0.93]];
  return new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0] * r, p[1] * h)), 48);
}
function buildObj(o) {
  const g = new THREE.Group();
  switch (o.type) {
    case 'monument': {
      const sS = partStone(o, 'stS').id, sB = partStone(o, 'stB').id, bh = o.baseOn ? o.bh : 0;
      if (o.baseOn) {
        const bg = new THREE.Group(), Mb = stoneMat(sB), pp = polys(o.form);
        const segs = o.split && pp.length > 1 ? pp.map(q => { const a0 = Math.min(...q.map(p => p[0])), a1 = Math.max(...q.map(p => p[0])); return [(a0 + a1) / 2 * o.sw - o.sw / 2, Math.round((a1 - a0) * o.sw + 12)]; }) : [[0, o.bl]];
        for (const [x0, L] of segs) { const sub = new THREE.Group(); sub.position.x = x0; buildBase(sub, Object.assign({}, o, {bl:L, bh:o.shelf ? o.bh - 5 : o.bh}), Mb); if (o.shelf) sub.add(sbox(L + 12, 5, o.bw + 10, stoneMat(o.shelf), 0, o.bh - 2.5, 3, 0.6)); bg.add(sub); }
        applyPolish(bg, o.polB); g.add(bg); }
      const shape = stelaShape(o), b = o.polS ? 0.6 : 0.3;
      const dep = Math.max(0.5, o.st - 2 * b);
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {depth:dep, bevelEnabled:true, bevelThickness:b, bevelSize:b * 0.5, bevelSegments:2, curveSegments:2}), o.polS ? stoneMat(sS) : [stoneMat(sS), stoneMatte(sS)]);
      body.position.z = -dep / 2;
      const fg = new THREE.ShapeGeometry(shape), pa = fg.attributes.position, uv = fg.attributes.uv;
      for (let i = 0; i < pa.count; i++) uv.setXY(i, pa.getX(i) / o.sw, pa.getY(i) / o.sh);
      const face = new THREE.Mesh(fg, faceMat); face.position.z = o.st / 2 + 0.03;
      body.castShadow = body.receiveShadow = true; face.receiveShadow = true;
      const VG = volGeo(o), sg = new THREE.Group(); sg.position.set(-o.sw / 2 + (o.sx || 0), bh + (o.sy || 0), o.sz || 0);
      const CNo = SH[o.form].cnc || SH[o.form].sunk, rel = reliefMeshes(o), cf = CNo && rel ? cncFace(o.form) : null; // пока рельеф не готов, стела остаётся целой
      if (cf) { face.material = cf; if (!cncHidden) cncHidden = new THREE.MeshBasicMaterial({visible:false}); body.material = [cncHidden, o.polS ? stoneMat(sS) : stoneMatte(sS)];
        const bgeo = new THREE.ShapeGeometry(stelaShape(o, true)), bpa = bgeo.attributes.position, buv = bgeo.attributes.uv; for (let i = 0; i < bpa.count; i++) buv.setXY(i, bpa.getX(i) / 40, bpa.getY(i) / 40);
        const bc = new THREE.Mesh(bgeo, stoneMat(sS)); bc.rotation.y = Math.PI; bc.position.set(o.sw, 0, -o.st / 2 + 0.01); bc.receiveShadow = true; sg.add(bc); }
      if (VG) { face.position.z = VG.core / 2 + 0.03; sg.add(face); const vm = volMeshes(o); if (vm) sg.add(...vm); else { body.scale.z = VG.core / Math.max(0.5, o.st); sg.add(body); } }
      else if (cf && reliefOf(o.form)) { const cw = cncWalls(o, o.polS ? stoneMat(sS) : stoneMatte(sS)); sg.add(cw, face); }
      else sg.add(body, face);
      if (rel) for (const r of rel) { r.position.z = (VG ? VG.core : o.st) / 2 + (CNo ? 0.03 : 0.05); sg.add(r); }
      if (S.back && S.back.length && !VG) {
        const bgeo = new THREE.ShapeGeometry(stelaShape(o, true)), bpa = bgeo.attributes.position, buv = bgeo.attributes.uv;
        for (let i = 0; i < bpa.count; i++) buv.setXY(i, bpa.getX(i) / o.sw, bpa.getY(i) / o.sh);
        const back = new THREE.Mesh(bgeo, backMat); back.rotation.y = Math.PI; back.position.set(o.sw, 0, -o.st / 2 - 0.03); back.receiveShadow = true; sg.add(back);
      }
      if (o.trim && SH[o.form].cxo) { const tg = new THREE.Group(), t0 = o.trim0 || [o.sw, o.sh]; tg.scale.set(o.sw / t0[0], o.sh / t0[1], 1); for (const t of o.trim) addTrim(tg, t, o.st / 2 + 0.02); sg.add(tg); }
      if (o.bush) { const bg = new THREE.Group(); bg.position.set(o.bush.lx, 15, monFoot(o).d / 2 + o.bush.front); roseBush(bg); g.add(bg); }
      g.add(sg); break; }
    case 'flowerbed': buildFlowerbed(g, o, stoneMat(partStone(o).id)); applyPolish(g, o.pol); break;
    case 'slab': buildSlab(g, o, stoneMat(partStone(o).id)); applyPolish(g, o.pol); break;
    case 'vase': { const v = P.vases[o.v], y0 = o.ped ? 20 : 0, vs = o.free && o.stone ? o.stone : v.stone || 'ua_gabbro', vh = o.vh || v.h, vm = stoneMat(vs, false), foot = Math.max(9, Math.round(vh * 0.36)); if (o.ped) g.add(sbox(20, 20, 20, stoneMat(partStone(o).id), 0, 10, 0, 0.8));
      if (v.sq) { const gm = vaseGeom(vh, 1), me = new THREE.Mesh(gm, new THREE.MeshPhysicalMaterial().copy(vm)); me.material.flatShading = false; me.castShadow = true; me.position.y = y0; g.add(me); vaseFlowers(g, y0 + vh - 3, vh * 0.17, o.fl); break; }
      g.add(sbox(foot, 3, foot, stoneMat(vs), 0, y0 + 1.5, 0, 0.5)); const me = new THREE.Mesh(vaseGeom(vh - 3, v.sq), vm); me.castShadow = true; me.position.y = y0 + 3; g.add(me); vaseFlowers(g, y0 + vh - 3, vh * 0.17, o.fl); break; }
    case 'thuja': g.add(thuja(o.h || 160)); break;
    case 'lamp': { const gm = stoneMat('ua_gabbro');
      if ((P.lamps[o.v] || {}).glass) { const gr = stoneMat('ua_gabbro', false), cy = (r0, r1, h, y, m) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 36), m); q.position.y = y + h / 2; q.castShadow = true; g.add(q); }; // круглая лампадка со стеклом и крестиком (№14)
        cy(7.6, 7.6, 2, 0, gr); cy(6.6, 7.2, 1.6, 2, gr); cy(7.2, 6.8, 2.2, 3.6, gr); const gd = TRIM.gold(); cy(6.4, 6.4, 1, 5.8, gd); cy(6.4, 6.4, 1, 23, gd);
        for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, q = new THREE.Mesh(new THREE.BoxGeometry(3.4, 17, 0.8), gd); q.position.set(Math.sin(a) * 6, 14.6, Math.cos(a) * 6); q.rotation.y = a; g.add(q); }
        const gl = new THREE.Mesh(new THREE.CylinderGeometry(5.7, 5.7, 16.4, 30, 1, true), mat('glassR', {color:lin(0xe9cf9f), transparent:true, opacity:0.45, roughness:0.05, emissive:0xff9a3c, emissiveIntensity:0.18, side:THREE.DoubleSide})); gl.position.y = 14.8; g.add(gl); cy(2.4, 2.4, 9, 6.8, mat('candle', {color:lin(0x8a6f55), roughness:0.6}));
        const dm = new THREE.Mesh(new THREE.SphereGeometry(7.6, 32, 14, 0, 6.2832, 0, 1.5708), gr); dm.scale.y = 0.72; dm.position.y = 24; dm.castShadow = true; g.add(dm); cy(7.6, 7.6, 0.6, 23.6, gr);
        g.add(sbox(0.7, 6, 0.5, gd, 0, 32.2, 0, 0), sbox(3.4, 0.7, 0.5, gd, 0, 33.4, 0, 0)); break; } g.add(sbox(14, 4, 14, gm, 0, 2, 0), sbox(3, 18, 3, gm, -5.5, 13, -5.5), sbox(3, 18, 3, gm, 5.5, 13, 5.5), sbox(3, 18, 3, gm, 5.5, 13, -5.5), sbox(3, 18, 3, gm, -5.5, 13, 5.5));
      const glass = new THREE.Mesh(new THREE.BoxGeometry(9, 16, 9), mat('glass', {color:0xfff3d6, transparent:true, opacity:0.5, roughness:0.05, emissive:0xff9a3c, emissiveIntensity:0.25})); glass.position.y = 13; g.add(glass);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(10.5, 8, 4), stoneMat('ua_gabbro', false)); roof.rotation.y = Math.PI / 4; roof.position.y = 26; roof.castShadow = true; g.add(roof); break; }
    case 'cube': { const s = size(o); g.add(sbox(s.l, s.h, s.w, stoneMat(partStone(o).id), 0, s.h / 2, 0)); break; }
    case 'book': { const v = P.books[o.v], M = stoneMat(partStone(o).id); g.add(sbox(v.l * 0.7, 10, 12, M, 0, 5, 0));
      for (const sg of [-1, 1]) { const pg = sbox(v.l / 2, 4, v.w, M, sg * v.l / 4, 18, 0); pg.rotation.x = -0.55; pg.rotation.z = sg * 0.1; g.add(pg); } break; }
    case 'table': buildTable(g, o, stoneMat(partStone(o).id)); applyPolish(g, o.pol); break;
    case 'bench': buildBench(g, o, stoneMat(partStone(o).id)); applyPolish(g, o.pol); break;
    case 'arch': buildArch(g, o); break;
  }
  return g;
}
function aoTex() {
  if (texCache.ao) return texCache.ao;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.shadowColor = 'rgba(0,0,0,1)'; x.shadowBlur = 16; x.shadowOffsetX = 400; x.fillStyle = '#000'; x.fillRect(22 - 400, 22, 84, 84);
  const t = new THREE.CanvasTexture(c); return texCache.ao = t;
}
function addAO(g, o) {
  if (o.type === 'thuja') return;
  const s = size(o), pad = o.type === 'monument' ? 22 : 14, m = new THREE.Mesh(new THREE.PlaneGeometry(s.l + pad, s.w + pad), mat('aoM', {color:0x000000, transparent:true, opacity:0.5, depthWrite:false}));
  if (!m.material.map) { m.material.alphaMap = aoTex(); m.material.needsUpdate = true; }
  m.rotation.x = -Math.PI / 2; m.position.y = 0.45; m.renderOrder = 1; m.raycast = () => {}; g.add(m);
}
function buildObjects() {
  disposeTree(objRoot); objRoot.clear();
  for (const o of S.objs) { let g; try { g = buildObj(o); addAO(g, o); } catch (e) { console.error('buildObj', o.type, e); if (!g) g = new THREE.Group(); } g.userData.oid = o.id; objRoot.add(g); }
  syncPositions(); busyUI();
}
function syncPositions() { for (const g of objRoot.children) { const o = obj(g.userData.oid); if (o) { g.position.set(o.x, supportAt(o), o.z); g.rotation.y = -o.rot * Math.PI / 180; } } updateSelLine(); }
function updateSelLine() {
  const o = obj(sel); selLine.visible = !!o; if (!o) return;
  const e = ext(o), y = 1.2, pad = 2;
  selLine.geometry.dispose(); selLine.geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(e.x0 - pad, y, e.z0 - pad), new THREE.Vector3(e.x1 + pad, y, e.z0 - pad), new THREE.Vector3(e.x1 + pad, y, e.z1 + pad), new THREE.Vector3(e.x0 - pad, y, e.z1 + pad)]);
  selLine.material.color.set(outside(o) ? 0xd9412b : 0xf0b44a);
}
function faceSize(m) { let CW = 1280, CH = Math.round(1280 * m.sh / m.sw); if (CH > 2048) { CH = 2048; CW = Math.round(2048 * m.sw / m.sh); } return [CW, CH]; }
function compose() {
  composeQueued = false; const m = mon(); if (!m || !faceTex) return;
  const [CW, CH] = faceSize(m);
  if (FC.width !== CW || FC.height !== CH) {
    FC.width = CW; FC.height = CH; faceTex.dispose(); faceTex = new THREE.CanvasTexture(FC); faceTex.encoding = THREE.sRGBEncoding; faceTex.anisotropy = R.capabilities.getMaxAnisotropy(); faceMat.map = faceTex; faceMat.needsUpdate = true; if (cncFaceMat) { cncFaceMat.map = faceTex; cncFaceMat.needsUpdate = true; } if (reliefMat) { reliefMat.map = faceTex; reliefMat.needsUpdate = true; }
  }
  FX.globalCompositeOperation = 'source-over'; FX.fillStyle = partStone(m, 'stS').col; FX.fillRect(0, 0, CW, CH);
  const sf = stoneFace(m, CW, CH); if (sf) FX.drawImage(sf, 0, 0);
  const ppc = CW / m.sw; if (step !== MOD_STEP) for (const d of S.decals) drawDecal(FX, d, ppc, CH); // во вкладке «3D модели» резьбу видно без портрета и надписей
  faceTex.needsUpdate = true;
  if (backMat && S.back && S.back.length) {
    if (FCB.width !== CW || FCB.height !== CH) { FCB.width = CW; FCB.height = CH; if (backTex) backTex.dispose(); backTex = new THREE.CanvasTexture(FCB); backTex.encoding = THREE.sRGBEncoding; backTex.anisotropy = R.capabilities.getMaxAnisotropy(); backMat.map = backTex; backMat.needsUpdate = true; }
    FXB.globalCompositeOperation = 'source-over'; FXB.fillStyle = partStone(m, 'stS').col; FXB.fillRect(0, 0, CW, CH);
    FXB.drawImage(backFace(m, CW, CH), 0, 0); for (const d of S.back) drawDecal(FXB, d, ppc, CH);
    backTex.needsUpdate = true;
  }
}
function scheduleCompose() { if (!composeQueued) { composeQueued = true; requestAnimationFrame(compose); } }

/* camera views */
let tween = null;
function setView(v, instant) {
  $$('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'facade') { openFacade(); return; }
  const W = S.plot.w, D = S.plot.d, m = mon(), mz = m ? m.z : 0, M = Math.max(W, D), TH = Math.max(120, ...S.objs.map(o => size(o).h || 0)) + (S.podium || 0), ex = Math.max(0, TH - 170);
  let pos, tgt;
  if (v === 'p34') { const k = Math.max(1, 1.25 / Math.max(0.6, cam.aspect)) * (1 + ex / 380); pos = [(W * 0.95 + 70) * k, (140 + M * 0.33) * k + ex * 0.5, (D * 0.8 + 180) * k]; tgt = [0, 35 + ex * 0.45, 0]; }
  else if (v === 'cx') { const el = 0.23, az = S.objs.filter(o => o.type === 'flowerbed').length > 1 ? 0.38 : 0.56, tf = Math.tan(cam.fov * Math.PI / 360), d = Math.max(TH * 0.66 / tf, 118 / (tf * Math.max(0.5, cam.aspect))) + 40; tgt = [m ? m.x : 0, TH * 0.44, mz + 42]; pos = [tgt[0] + Math.sin(az) * Math.cos(el) * d, tgt[1] + Math.sin(el) * d, tgt[2] + Math.cos(az) * Math.cos(el) * d]; } // ракурс как на фото каталога
  else if (v === 'back') { const hh = Math.max((m ? size(m).h : 120) + (S.podium || 0), TH), tf = Math.tan(cam.fov * Math.PI / 360), dist = Math.max(hh * 0.6 / tf, (W * 0.55) / (tf * Math.max(0.6, cam.aspect))) + 30; tgt = [0, hh * 0.45, mz - 10]; pos = [0, hh * 0.55 + 20, mz - 10 - dist]; }
  else if (v === 'front') { const hh = Math.max((m ? size(m).h : 120) + (S.podium || 0), TH), tf = Math.tan(cam.fov * Math.PI / 360), dist = Math.max(hh * 0.6 / tf, (W * 0.55) / (tf * Math.max(0.6, cam.aspect))) + 30; tgt = [0, hh * 0.45, mz + 30]; pos = [0, hh * 0.55 + 20, mz + 30 + dist]; }
  else { const tf = Math.tan(cam.fov * Math.PI / 360); pos = [0, Math.max(D * 0.62 / tf, W * 0.62 / (tf * Math.max(0.6, cam.aspect))) + 40, 0.01]; tgt = [0, 0, 0]; }
  const to = {p:new THREE.Vector3(...pos), t:new THREE.Vector3(...tgt)};
  if (instant) { cam.position.copy(to.p); ctl.target.copy(to.t); return; }
  tween = {fp:cam.position.clone(), ft:ctl.target.clone(), to, t0:performance.now()};
}
function tweenStep() {
  if (!tween) return; let t = (performance.now() - tween.t0) / 650; if (t >= 1) t = 1;
  const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  cam.position.lerpVectors(tween.fp, tween.to.p, e); ctl.target.lerpVectors(tween.ft, tween.to.t, e); if (t === 1) tween = null;
}

/* dimensions overlay */
const V3 = new THREE.Vector3();
function proj(x, y, z, W, Hh) { V3.set(x, y + (S.podium || 0), z).project(cam); if (V3.z > 1 || V3.z < -1) return null; return [(V3.x + 1) / 2 * W, (1 - V3.y) / 2 * Hh]; }
function dline(a, b, label, W, Hh, cls) {
  const p = proj(...a, W, Hh), q = proj(...b, W, Hh); if (!p || !q) return '';
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 18) return '';
  const col = cls === 'd' ? '#8c3a2c' : cls === 'p' ? '#ffffff' : '#1c1d1f', dash = cls === 'd' ? ' stroke-dasharray="5 4"' : '';
  const nx = -(q[1] - p[1]) / len * 5, ny = (q[0] - p[0]) / len * 5;
  return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${col}" stroke-width="1.3"${dash}/>` +
    `<line x1="${p[0] - nx}" y1="${p[1] - ny}" x2="${p[0] + nx}" y2="${p[1] + ny}" stroke="${col}" stroke-width="1.3"/><line x1="${q[0] - nx}" y1="${q[1] - ny}" x2="${q[0] + nx}" y2="${q[1] + ny}" stroke="${col}" stroke-width="1.3"/>` +
    `<text x="${(p[0] + q[0]) / 2}" y="${(p[1] + q[1]) / 2 - 4}" text-anchor="middle"${cls === 'd' ? ' style="fill:#8c3a2c"' : ''}>${esc(label)}</text>`;
}
function drawDims() {
  const svg = $('#dims'), W = R.domElement.clientWidth, Hh = R.domElement.clientHeight; if (!W || fOpen) { svg.innerHTML = ''; return; }
  const PW = S.plot.w / 2, PD = S.plot.d / 2; let h = '';
  h += dline([-PW, 0, PD + 22], [PW, 0, PD + 22], `участок ${S.plot.w} см`, W, Hh, 'p');
  h += dline([PW + 22, 0, -PD], [PW + 22, 0, PD], `участок ${S.plot.d} см`, W, Hh, 'p');
  if (S.human) h += dline([PW + 70, 0, PD - 40], [PW + 70, 175, PD - 40], 'человек 175 см', W, Hh, '');
  const o = obj(sel);
  if (o) {
    const e = ext(o), cxm = (e.x0 + e.x1) / 2, czm = (e.z0 + e.z1) / 2;
    h += dline([e.x0, 1, e.z1 + 10], [e.x1, 1, e.z1 + 10], `${Math.round(e.x1 - e.x0)} см`, W, Hh, '');
    h += dline([e.x1 + 10, 1, e.z0], [e.x1 + 10, 1, e.z1], `${Math.round(e.z1 - e.z0)} см`, W, Hh, '');
    h += dline([e.x0 - 8, 0, e.z1], [e.x0 - 8, e.h, e.z1], `выс. ${Math.round(e.h)} см`, W, Hh, '');
    if (drag) {
    if (e.x0 + PW > 0.5) h += dline([-PW, 1, czm], [e.x0, 1, czm], `${Math.round(e.x0 + PW)} см до края`, W, Hh, 'd');
    if (PW - e.x1 > 0.5) h += dline([e.x1, 1, czm], [PW, 1, czm], `${Math.round(PW - e.x1)} см до края`, W, Hh, 'd');
    if (e.z0 + PD > 0.5) h += dline([cxm, 1, -PD], [cxm, 1, e.z0], `${Math.round(e.z0 + PD)} см до края`, W, Hh, 'd');
    if (PD - e.z1 > 0.5) h += dline([cxm, 1, e.z1], [cxm, 1, PD], `${Math.round(PD - e.z1)} см до края`, W, Hh, 'd');
    }
  }
  svg.innerHTML = h;
}

/* stage interactions */
let drag = null, rsz = null;
function plotEdge(e) { // is the pointer on the plot border? -> 'w' (left/right edge) or 'd' (front/back edge)
  const g = groundAt(e); if (!g) return null; const PW = S.plot.w / 2, PD = S.plot.d / 2, tol = Math.max(6, cam.position.distanceTo(ctl.target) * 0.018);
  if (Math.abs(Math.abs(g.x) - PW) < tol && Math.abs(g.z) < PD + tol) return 'w';
  if (Math.abs(Math.abs(g.z) - PD) < tol && Math.abs(g.x) < PW + tol) return 'd';
  return null;
}
function ndc(e) { const r = R.domElement.getBoundingClientRect(); return new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); }
function groundAt(e) { ray.setFromCamera(ndc(e), cam); const p = new THREE.Vector3(); return ray.ray.intersectPlane(groundPl, p) ? p : null; }
function pick(e) {
  ray.setFromCamera(ndc(e), cam);
  for (const h of ray.intersectObjects(objRoot.children, true)) { let n = h.object; while (n && !n.userData.oid) n = n.parent; if (n) return n.userData.oid; }
  return null;
}
function rootOf(o) { if ((isFrame(o) || isSide(o)) && o.attach) return mon(); if (o.type === 'slab' && o.attach && firstFb()) return rootOf(firstFb()); if (o.type === 'flowerbed' && o.attach) return mon(); return o; }
function attachedIds(m) { return S.objs.filter(o => o.attach).map(o => o.id).concat(m.id); }
function snapPos(o, nx, nz) {
  const s = ext(o, nx, nz), th = 4, skip = o.type === 'monument' ? attachedIds(o) : [o.id]; let bx = null, bz = null;
  const xs = [-S.plot.w / 2, S.plot.w / 2, 0], zs = [-S.plot.d / 2, S.plot.d / 2];
  for (const q of S.objs) if (!skip.includes(q.id)) { const e = ext(q); xs.push(e.x0, e.x1, q.x); zs.push(e.z0, e.z1, q.z); }
  for (const t of xs) for (const m of [s.x0, s.x1, nx]) { const d = t - m; if (Math.abs(d) < th && (bx === null || Math.abs(d) < Math.abs(bx))) bx = d; }
  for (const t of zs) for (const m of [s.z0, s.z1, nz]) { const d = t - m; if (Math.abs(d) < th && (bz === null || Math.abs(d) < Math.abs(bz))) bz = d; }
  const step = S.grid ? 5 : 1;
  return [bx !== null ? Math.round((nx + bx) * 2) / 2 : Math.round(nx / step) * step, bz !== null ? Math.round((nz + bz) * 2) / 2 : Math.round(nz / step) * step];
}
function bindStage() {
  const st = $('#stage'), cv = R.domElement; let downAt = null;
  st.addEventListener('pointerdown', e => {
    if (e.target !== cv || e.button !== 0) return;
    downAt = [e.clientX, e.clientY];
    const id = pick(e), ed = !id && plotEdge(e);
    if (ed) { ctl.enabled = false; rsz = {ax:ed}; cv.setPointerCapture(e.pointerId); return; }
    if (id) {
      ctl.enabled = false; const o = rootOf(obj(id));
      const g = groundAt(e);
      drag = {id:o.id, ox:g ? o.x - g.x : 0, oz:g ? o.z - g.z : 0, moved:false};
      if (sel !== id) { sel = id; renderProps(); updateSelLine(); }
      cv.setPointerCapture(e.pointerId);
    }
  }, true);
  cv.addEventListener('pointermove', e => {
    if (rsz) { const g = groundAt(e); if (!g) return; const w_ = rsz.ax === 'w', mn = Math.min(600, Math.max(80, ...S.objs.map(q => { const e_ = ext(q); return Math.ceil(2 * Math.max(...(w_ ? [-e_.x0, e_.x1] : [-e_.z0, e_.z1])) / 10) * 10; }))), v = Math.round(clamp(2 * Math.abs(w_ ? g.x : g.z), Math.min(mn, S.plot[rsz.ax]), 600) / 10) * 10; // мышью участок нельзя сжать меньше того, что на нём стоит
      if (v !== S.plot[rsz.ax]) { S.plot[rsz.ax] = v; rsz.moved = true; buildPlot(); } return; }
    if (!drag) { cv.style.cursor = plotEdge(e) === 'w' ? 'ew-resize' : plotEdge(e) === 'd' ? 'ns-resize' : ''; return; } const g = groundAt(e); if (!g) return; const o = obj(drag.id);
    const [x, z] = snapPos(o, g.x + drag.ox, g.z + drag.oz);
    if (x === o.x && z === o.z) return;
    const ox = o.x, oz = o.z, grp = () => groupKey(o) === 'cx' ? S.objs.filter(q => groupKey(q) === 'cx') : [o], tryAt = (a, b) => { o.x = a; o.z = b; fitAll(); if (!groupHits(o) && grp().every(q => insidePlot(q, q.x, q.z))) return true; o.x = ox; o.z = oz; fitAll(); return false; };
    if (tryAt(x, z) || tryAt(x, oz) || tryAt(ox, z)) { drag.moved = true; syncPositions(); }
  });
  const up = e => {
    if (rsz) { const mv = rsz.moved; rsz = null; ctl.enabled = true; if (mv) commit(); return; }
    if (drag) { const moved = drag.moved; drag = null; ctl.enabled = true; if (moved) commit(); else renderProps(); return; }
    if (downAt && e.target === cv && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 4 && !pick(e)) { sel = null; renderProps(); updateSelLine(); }
    downAt = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  const hideTip = () => { const t = $('#tip'); if (t) t.style.display = 'none'; }; $('#tip').addEventListener('click', hideTip); cv.addEventListener('pointerup', () => setTimeout(hideTip, 1500), {once:true}); setTimeout(hideTip, 20000);
  cv.addEventListener('dblclick', e => { const id = pick(e); if (id && obj(id).type === 'monument') openFacade(); });
  $('#views').onclick = e => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); };
  $('#zin').onclick = () => zoom(0.8); $('#zout').onclick = () => zoom(1.25);
  $('#gridT').onclick = () => { S.grid = !S.grid; commit(); };
  $('#humT').onclick = () => { S.human = !S.human; commit(); };
  $('#plotChip').onclick = () => { if (fOpen) closeFacade(); step = 5; renderPane(); $('#pane').scrollTop = 0; const i = $('#pane [data-g="pw"]'); if (i) { i.focus(); i.select(); } };
}
function zoom(f) { if (f < 1 && mon()) { const m = mon(), c = new THREE.Vector3(m.x, Math.min(70, size(m).h * 0.4), m.z + 35 * Math.cos((m.rot || 0) * Math.PI / 180)), d = c.sub(ctl.target).multiplyScalar(0.35); ctl.target.add(d); cam.position.add(d); } // приближаемся к памятнику, а не к середине участка
  const v = cam.position.clone().sub(ctl.target).multiplyScalar(f); if (v.length() > 40 && v.length() < 1600) cam.position.copy(ctl.target.clone().add(v)); }

/* ---------------- facade editor ---------------- */
let fOpen = false, fScale = 1;
function setSide(sd) {
  if (fSide === sd) return; fSide = sd; dSel = null; renderPane(); if (fOpen) renderBoard(); else setView(sd === 'b' ? 'back' : 'front');
}
function openFacade() { fOpen = true; $('#props').hidden = true; $('#facade').classList.add('on'); $('#tip').hidden = true; if (step !== FACADE_STEP) { step = FACADE_STEP; renderPane(); } requestAnimationFrame(renderBoard); }
function closeFacade() { fOpen = false; setTimeout(renderPane, 0); $('#facade').classList.remove('on'); $('#tip').hidden = false; scheduleCompose(); if (fSide === 'b') { buildObjects(); setView('back'); } else setView('front'); renderProps(); }
function posEl(el, d) {
  const m = mon();
  el.style.left = d.cx * fScale + 'px'; el.style.top = (m.sh - d.cy) * fScale + 'px';
  el.style.transform = `translate(-50%,-50%) rotate(${d.rot || 0}deg)`;
  if (d.kind !== 'text') { el.style.width = d.w * fScale + 'px'; el.style.height = decH(d) * fScale + 'px'; }
  else { el.querySelector('.tx').style.fontSize = d.fs * fScale + 'px'; }
  const sz = el.querySelector('.sz');
  if (sz) sz.textContent = d.kind === 'text' ? `буква ${(d.fs * 0.7).toFixed(1).replace('.', ',')} см · ${Math.round(el.offsetWidth / fScale)}×${Math.round(el.offsetHeight / fScale)} см` : `${Math.round(d.w)}×${Math.round(decH(d))} см`;
}
function renderBoard() {
  if (!fOpen) return; const m = mon(), wrap = $('#fwrap'), B = $('#board');
  const aw = wrap.clientWidth - 110, ah = wrap.clientHeight - 80; if (aw <= 0 || ah <= 0) return;
  fScale = Math.min(aw / m.sw, ah / m.sh);
  B.style.width = m.sw * fScale + 'px'; B.style.height = m.sh * fScale + 'px'; B.innerHTML = '';
  const c = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.round(m.sw * fScale * dpr); c.height = Math.round(m.sh * fScale * dpr);
  const [CW, CH] = faceSize(m), sf = fSide === 'b' ? backFace(m, CW, CH) : stoneFace(m, CW, CH), x = c.getContext('2d');
  if (sf) x.drawImage(sf, 0, 0, c.width, c.height); else { x.fillStyle = partStone(m, 'stS').col; x.fillRect(0, 0, c.width, c.height); }
  const cp = cutPts(m); if (cp) { const k = c.width / m.sw; x.globalCompositeOperation = 'destination-out'; x.beginPath(); cp.forEach(([px, py], i) => { const X = (fSide === 'b' ? m.sw - px : px) * k, Y = (m.sh - py) * k; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.closePath(); x.fill(); x.globalCompositeOperation = 'source-over'; }
  B.classList.toggle('lt', isPale(m));
  B.append(c);
  B.insertAdjacentHTML('beforeend', `<div class="ruler h">${m.sw} см</div><div class="ruler v">${m.sh} см</div><div class="guide" id="guide"></div>`);
  $$('#fside button').forEach(b => b.classList.toggle('on', b.dataset.side === fSide)); $('#ftitle').textContent = fSide === 'b' ? 'Тыльная сторона стелы' : 'Фасад стелы';
  for (const d of DL()) {
    const el = document.createElement('div'); el.className = 'dc' + (d.kind === 'gfx' ? ' gx' : d.kind === 'portrait' && d.pt !== 'color' ? ' bw' : '') + (d.id === dSel ? ' sel' : ''); el.dataset.id = d.id;
    if (d.kind === 'text') { const t = document.createElement('div'); t.className = 'tx'; t.textContent = d.text; t.style.fontFamily = `"${d.font}"`; const tc = txtColor(d, mon()); t.style.color = tc; t.style.textShadow = tc === '#151515' ? '0 0 2px rgba(255,236,222,.95),0 0 5px rgba(255,236,222,.8),0 0 9px rgba(255,236,222,.5)' : tc === '#d8b24c' || tc === '#fff4dc' ? '0 0 2px rgba(0,0,0,.9),0 0 6px rgba(0,0,0,.6)' : d.cut ? '0 -1px 0 rgba(0,0,0,.75),0 1px 0 rgba(255,255,255,.35),0 0 2px rgba(0,0,0,.5)' : '0 0 3px rgba(0,0,0,.6)'; t.style.fontWeight = tc === '#151515' ? '600' : ''; el.append(t); }
    else { const im = decImg(d), i = document.createElement('img'); i.alt = ''; if (im) i.src = im._url || im.src; if (d.flip) i.style.transform = 'scaleX(-1)'; el.append(i); }
    el.insertAdjacentHTML('beforeend', '<span class="hd rs"></span><span class="hd rt"></span><span class="sz"></span>');
    B.append(el); posEl(el, d);
  }
}
function bindBoard() {
  const B = $('#board'); let st = null;
  B.addEventListener('pointerdown', e => {
    const el = e.target.closest('.dc');
    if (!el) { if (dSel !== null) { dSel = null; $$('.dc', B).forEach(x => x.classList.remove('sel')); renderPane(); } return; }
    const d = dec(el.dataset.id), m = mon();
    if (dSel !== d.id) { dSel = d.id; $$('.dc', B).forEach(x => x.classList.toggle('sel', x === el)); renderPane(); }
    const r = B.getBoundingClientRect();
    st = {el, d, mode:e.target.classList.contains('rs') ? 'rs' : e.target.classList.contains('rt') ? 'rt' : 'mv', x:e.clientX, y:e.clientY, cx:d.cx, cy:d.cy, w:d.w, h:d.h, fs:d.fs, cxp:r.left + d.cx * fScale, cyp:r.top + (m.sh - d.cy) * fScale, moved:false};
    st.d0 = Math.hypot(st.x - st.cxp, st.y - st.cyp) || 1;
    B.setPointerCapture(e.pointerId); e.preventDefault();
  });
  B.addEventListener('pointermove', e => {
    if (!st) return; const d = st.d, m = mon(); st.moved = true;
    if (st.mode === 'mv') {
      d.cx = clamp(st.cx + (e.clientX - st.x) / fScale, 0, m.sw); d.cy = clamp(st.cy - (e.clientY - st.y) / fScale, 0, m.sh);
      const snapC = Math.abs(d.cx - m.sw / 2) < 1.2; if (snapC) d.cx = m.sw / 2; $('#guide').classList.toggle('on', snapC);
      d.cx = Math.round(d.cx * 2) / 2; d.cy = Math.round(d.cy * 2) / 2;
    } else if (st.mode === 'rs') {
      const f = Math.hypot(e.clientX - st.cxp, e.clientY - st.cyp) / st.d0;
      if (d.kind === 'text') d.fs = +clamp(st.fs * f, 0.8, 25).toFixed(1);
      else { d.w = +clamp(st.w * f, 2, m.sw * 1.2).toFixed(1); if (d.kind === 'portrait') d.h = +(st.h * d.w / st.w).toFixed(1); }
    } else {
      let a = Math.atan2(e.clientY - st.cyp, e.clientX - st.cxp) * 180 / Math.PI + 90; a = ((a + 540) % 360) - 180;
      for (const s of [-90, 0, 90, 180, -180]) if (Math.abs(a - s) < 4) a = s; d.rot = Math.round(a);
    }
    posEl(st.el, d);
  });
  const up = () => { if (!st) return; const moved = st.moved; st = null; const g = $('#guide'); if (g) g.classList.remove('on'); if (moved) commit(); };
  B.addEventListener('pointerup', up); B.addEventListener('pointercancel', up);
}
function addDecal(kind) {
  const m = mon(); let d;
  if (kind === 'name') d = {kind:'text', role:'metrika', text:'ФАМИЛИЯ\nИмя Отчество', font:'Forum', fs:+(m.sw * 0.07).toFixed(1), cx:m.sw / 2, cy:m.sh * 0.4, rot:0, cut:false};
  else if (kind === 'dates') d = {kind:'text', role:'metrika', text:'01.01.1950 – 01.01.2025', font:'Forum', fs:+(m.sw * 0.05).toFixed(1), cx:m.sw / 2, cy:m.sh * 0.3, rot:0, cut:false};
  else if (kind === 'epit') d = {kind:'text', role:'text', text:'Помним, любим, скорбим', font:'Marck Script', fs:+(m.sw * 0.055).toFixed(1), cx:m.sw / 2, cy:m.sh * 0.15, rot:0, cut:false};
  else if (kind === 'portrait') {
    // на стеле уже есть место под портрет без фото — фото ставим в него, а не добавляем второй портрет
    const ph = DL().find(x => x.kind === 'portrait' && !x.src);
    if (ph) { dSel = ph.id; if (!fOpen) openFacade(); photoFor = ph.id; $('#photoIn').click(); commit(); return; }
    d = {kind:'portrait', cx:m.sw / 2, cy:m.sh * 0.68, w:Math.round(m.sw * 0.4), h:Math.round(m.sw * 0.52), rot:0, shape:'oval', pt:'portrait', src:null};
  }
  else return openGfx();
  if (fSide !== 'b') { const fc = freeCol(m); if (d.kind === 'text') { d.cx = fc.cx; fitText(d, m); const low = Math.min(m.sh * 0.5, ...DL().filter(x => x.kind === 'text').map(x => decBox(x).y0)), was = d.cy; d.cy = low - decBox(d).h / 2 - 2.5; if (kind !== 'epit' && !DL().some(x => x.kind === 'text')) d.cy = was; else if (d.cy < decBox(d).h / 2 + 2 || DL().some(x => { const p = decBox(x), q = decBox(d); return p.x0 < q.x1 && p.x1 > q.x0 && p.y0 < q.y1 && p.y1 > q.y0; })) freeSpot(m, d, DL(), -1); d.cy = +d.cy.toFixed(1); } else if (DL().length) freeSpot(m, d, DL(), 1); }
  d.id = uid++; DL().push(d); dSel = d.id; if (!fOpen) openFacade(); commit();
}
function addGfx(cat, n) {
  const m = mon(), im = getImg(`gfx/${cat}${n}.webp`);
  const mk = ar => { const w = cat === 'g' ? 14 : cat === 'i' ? Math.round(m.sw * 0.4) : Math.round(m.sw * 0.9); const d = {id:uid++, kind:'gfx', cat, n, w, ar, cx:m.sw / 2, cy:clamp(m.sh - w * ar / 2 - 4, 0, m.sh), rot:0}; if (fSide !== 'b' && (cat === 'g' || cat === 'i')) { const w0 = d.w; for (const k of [1, 0.8, 0.6, 0.45]) { d.w = Math.round(w0 * k); if (freeSpot(m, d, DL(), 1)) break; } } DL().push(d); dSel = d.id; closeModal(); if (!fOpen) openFacade(); commit(); };
  if (ready(im)) mk(im.naturalHeight / im.naturalWidth); else im.addEventListener('load', () => mk(im.naturalHeight / im.naturalWidth), {once:true});
}

/* ---------------- side pane ---------------- */
const STEPS = ['Стела', 'Тумба', 'Цветник', 'Надгробие', 'Камень', 'Участок', 'Оформление', 'Декор', 'Смета', '3D модели'];
const FACADE_STEP = 6, SMETA_STEP = 8, MOD_STEP = 9;
const SHOW_MODS = !/github\.io$/.test(location.hostname) || /[?&]3d\b/.test(location.search); // рабочая вкладка сверки: на открытом сайте прячем, видна по ссылке ?3d
let step = 0, formFilter = 'all', exOpen = false, cxOpen = true, fzQuery = '';
function renderTabs() { $('#tabs').innerHTML = STEPS.map((s, i) => i === MOD_STEP && !SHOW_MODS ? '' : `<button class="${i === step ? 'on' : ''}" data-s="${i}"><i>${i + 1}</i>${s}</button>`).join(''); $('#prev').disabled = step === 0; $('#next').textContent = step >= SMETA_STEP ? 'Оставить заявку' : 'Далее →'; }
const optSel = (opts, val) => opts.map(o => `<option value="${esc(o[0])}"${String(o[0]) === String(val) ? ' selected' : ''}>${esc(o[1])}</option>`).join('');
function grouped(opts, val) { return opts.map(o => Array.isArray(o[1]) ? `<optgroup label="${esc(o[0])}">${optSel(o[1], val)}</optgroup>` : optSel([o], val)).join(''); }
function stoneSel(o, f, label = 'Камень') {
  const cur = o[f] || '';
  const by = {}; P.stones.forEach(s => (by[s.c] = by[s.c] || []).push(s));
  return `<label class="f">${label}<select data-o="${o.id || ''}" data-f="${f}"${o === S.fence ? ' data-g="fstone"' : ''}><option value=""${cur ? '' : ' selected'}>Как основной — ${esc(stone().n)}</option>${Object.entries(by).map(([c, a]) => `<optgroup label="${esc(c)}">${optSel(a.map(s => [s.id, s.n + (s.cv ? ' (цветной)' : '')]), cur)}</optgroup>`).join('')}</select></label>`;
}
function stelaOpts(o) {
  if (isDbl(o.form)) return P.doubleSizes.map(s => [`${s.w}x${s.h}x${s.t}`, `${s.w}×${s.h}×${s.t} (Ш×В×Т)`]);
  const groups = {}; P.stela.forEach(s => (groups[s.g] = groups[s.g] || []).push(s));
  return Object.entries(groups).map(([g, a]) => [g, a.map(s => [`${s.w}x${s.h}x${s.t}`, `${s.h}×${s.w}×${s.t} — ${rub(bigStone('stela', `${s.h}x${s.w}x${s.t}`, {p:s.p}, partStone(o, 'stS')).p)}`])]);
}
function nIn(o, f, label, v, min = 1, max = 400) { return `<label class="f">${label}<input type="number" inputmode="decimal" min="${min}" max="${max}" data-o="${o.id}" data-f="${f}" value="${v}"></label>`; }
const chk = (o, f, label, on) => `<label class="chk"><input type="checkbox" data-o="${o.id}" data-f="${f}"${on ? ' checked' : ''}>${label}</label>`;
const sumOf = items => items.reduce((a, i) => a + i.p, 0);
// цена на плитке и в списке размеров = та же функция, что считает смету, поэтому они всегда совпадают
const isPol = i => /^Полировка фасок/.test(i.n);
const priceIf = (o, ch) => sumOf(objItems(Object.assign({}, o, ch)).filter(i => !isPol(i)));
const partIf = (m, ch, cat) => { const q = Object.assign({}, m, ch, {cxSt:null}); return sumOf(objItems(q).filter(i => !isPol(i) && itemCat(q, i) === cat && !/^Прорезь/.test(i.n))); };
const FB_NEW = {type:'flowerbed', ftype:'classic', fh:10, w:60, l:100 + FB_PL, stone:null}, SLAB_NEW = {type:'slab', stype:'flat', mode:'cover', w:50, l:100, t:5, stone:null};
// фрезерная модель ставится на стелу из прайса: берём размер с самой близкой пропорцией (высота 100–130), толщина 8 (или 10)
const fzSizes = {};
function fzSize(f) {
  if (fzSizes[f]) return fzSizes[f]; const z = SH[f].sz, w = z[0], h = z[1], land = w > h, ar = SH[f].ar || w / h, a = Math.min(ar, 1 / ar), H0 = Math.max(w, h) >= 112 ? 120 : 100; let best = null;
  for (const e of P.stela) { if (e.t < 8 || e.h < 100 || e.h > 150) continue; const d = Math.abs(Math.log(e.w / e.h / a)), c = d + 0.45 * Math.abs(Math.log(e.h / H0)) + (e.t > 8 ? 0.04 : 0); if (d < 0.1 && (!best || c < best.c)) best = {c, d, e}; }
  if (best) { const e = best.e; return fzSizes[f] = land ? [e.h, e.w, e.t] : [e.w, e.h, e.t]; }
  const k = Math.min(1, 80 / Math.min(w, h), 120 / Math.max(w, h)); return fzSizes[f] = [Math.round(w * k), Math.round(h * k), 8]; // почти квадратные: в прайсе такой пропорции нет
}
function formSize(m, f) { // размер, который получит стела при выборе формы
  const was = isDbl(m.form), wasK = /^k/.test(m.form), r = {sw:m.sw, sh:m.sh, st:m.st};
  if (NM(f)) { const z = SH[f].sz; Object.assign(r, {sw:z[0], sh:z[1], st:z[2]}); }
  else if (FZ(f)) { const z = fzSize(f); Object.assign(r, {sw:z[0], sh:z[1], st:z[2]}); }
  else if (f === 'k0') Object.assign(r, {sw:70, sh:120, st:10});
  else if (isExF(f) && !isDbl(f)) Object.assign(r, {sh:110, sw:Math.round(Math.min(80, Math.max(45, 110 * SH[f].ar)) / 5) * 5, st:8});
  else if (/^k/.test(f) && !wasK) Object.assign(r, {sw:60, sh:120, st:8}); else if (!/^k/.test(f) && wasK && !isDbl(f)) Object.assign(r, {sw:50, sh:100, st:5});
  if (isDbl(f) !== was && !NM(f) && !FZ(f)) Object.assign(r, isDbl(f) ? {sw:100, sh:50, st:5} : {sw:50, sh:100, st:5});
  return r;
}
const priceTxt = items => (items.some(i => i.est) ? '≈ ' : '') + rub(sumOf(items));
function stelaCard(o) {
  const key = `${o.sw}x${o.sh}x${o.st}`, std = isDbl(o.form) ? P.doubleSizes.some(s => `${s.w}x${s.h}x${s.t}` === key) : P.stela.some(s => `${s.w}x${s.h}x${s.t}` === key);
  const p = objItems(o).filter(i => !/^Подставка|подставки/.test(i.n));
  return `<section class="card"><div class="ch">${GEN[o.form] ? svgForm(o.form) : FZ(o.form) ? `<img data-fz="${o.form}" src="${fzSrc(o.form)}" alt="">` : `<img src="forms/f${esc(o.form)}.webp?v=${ASSET_V}" alt="">`}<div><b>${NM(o.form) ? esc(nmTitle(o.form)) : FZ(o.form) ? 'Фрезерная стела ' + esc(fzName(o.form)) : GEN[o.form] ? esc(GEN[o.form].name) : /^k/.test(o.form) ? esc(crossName(o.form)) : isExF(o.form) ? 'Стела ' + exName(o.form).toLowerCase() : 'Стела №' + esc(o.form)}</b><small>${isDbl(o.form) ? 'двойная, горизонтальная' : 'высота × ширина × толщина'}</small></div><em>${priceTxt(p)}</em></div>
  <button class="btn sm" data-goform>Сменить форму</button>
  <label class="f">Размер по прайсу<select data-o="${o.id}" data-f="stelaPreset">${std ? '' : '<option value="">Свой размер</option>'}${grouped(stelaOpts(o), std ? key : '')}</select></label>
  <div class="row">${nIn(o, 'sh', 'Высота', o.sh, 20, 250)}${nIn(o, 'sw', 'Ширина', o.sw, 20, 250)}${nIn(o, 'st', 'Толщина', o.st, 3, 20)}</div>
  ${stoneSel(o, 'stS')}${chk(o, 'polS', `Полировка фасок (+${rub(P.polish.stela)})`, o.polS)}<label class="f">Прорезь насквозь<select data-o="${o.id}" data-f="cut">${optSel(CUT_T, o.cut || '')}</select></label></section>`;
}
function baseCard(o) {
  const bkey = `${o.bl}x${o.bw}x${o.bh}`, bstd = P.base.some(b => `${b.l}x${b.w}x${b.h}` === bkey), k = partStone(o, 'stB').k;
  const p = objItems(o).filter(i => /^Подставка|подставки/.test(i.n));
  return `<section class="card${o.baseOn ? '' : ' off'}"><div class="ch"><div><b>Подставка (тумба)</b><small>длина × ширина × высота</small></div><em>${o.baseOn ? priceTxt(p) : 'нет'}</em></div>
  ${chk(o, 'baseOn', 'Подставка есть', o.baseOn)}
  ${o.baseOn ? `<label class="f">Тип<select data-o="${o.id}" data-f="btype">${optSel(BASE_T.map(t => [t[0], t[1]]), o.btype)}</select></label>${chk(o, 'autoBase', 'Подбирать под стелу автоматически', o.autoBase)}
  <label class="f">Размер по прайсу<select data-o="${o.id}" data-f="basePreset">${bstd ? '' : '<option value="">Свой размер</option>'}${optSel(P.base.map(b => [`${b.l}x${b.w}x${b.h}`, `${b.l}×${b.w}×${b.h} — ${rub(partIf(o, {bl:b.l, bw:b.w, bh:b.h}, 'base'))}`]), bstd ? bkey : '')}</select></label>
  <div class="row">${nIn(o, 'bl', 'Длина', o.bl, 20, 300)}${nIn(o, 'bw', 'Ширина', o.bw, 10, 100)}${nIn(o, 'bh', 'Высота', o.bh, 5, 60)}</div>
  ${stoneSel(o, 'stB')}${chk(o, 'polB', `Полировка фасок (+${rub(P.polish.base)})`, o.polB)}` : ''}</section>`;
}
function fbPresetPrice(o, f) { return priceIf(o, {l:f.l + FB_PL, w:f.w, sk:null, fh:FB_H}); }
function fbCard(o) {
  const ln = o.l - FB_PL, key = `${Math.max(ln, o.w)}x${Math.min(ln, o.w)}`, std = !o.sk && P.flowerbeds.some(f => `${f.l}x${f.w}` === key), whole = std && (o.fh || FB_H) === FB_H;
  return `<section class="card"><div class="ch"><div><b>Цветник</b><small>${fbDim(o)}, палка 10×8 см${o.sk ? '' : `; снаружи с передней палкой ${o.l}×${o.w}`}</small></div><em>${priceTxt(objItems(o))}</em></div>
  <div class="row2"><label class="f">Тип<select data-o="${o.id}" data-f="ftype">${optSel(FB_T.map(t => [t[0], t[1]]), o.ftype)}</select></label><label class="f">Высота балки<select data-o="${o.id}" data-f="fh">${optSel([[10, '10 см'], [15, '15 см'], [20, '20 см']], o.fh || 10)}</select></label></div>
  ${chk(o, 'auto', 'Ширина по подставке автоматически', o.auto)}
  <label class="f">Длина<select data-o="${o.id}" data-f="lenMode">${optSel([['std', 'По стеле, как в наборе прайса']].concat(FB_STD.map(s => [String(s[0]), `${s[0]}×${s[1]} — под плиту ${s[2]}×${s[3]}`])).concat([['plot', 'До края участка'], ['custom', 'Своя']]), o.auto ? normLen(o.lenMode) : 'custom')}</select></label>
  <label class="f">Размер по прайсу<select data-o="${o.id}" data-f="fbPreset">${std ? '' : '<option value="">Свой размер</option>'}${optSel(P.flowerbeds.map(f => [`${f.l}x${f.w}`, `${f.l}×${f.w} — ${rub(fbPresetPrice(o, f))}`]), std ? key : '')}</select></label>
  <div class="row2">${nIn(o, 'fl', 'Длина, см', o.l - FB_PL, 30, 300)}${nIn(o, 'w', 'Ширина, см', o.w, 30, 300)}</div>
  ${o.ftype === 'round' || o.ftype === 'arch' ? '' : `<div class="skt"><div class="skh"><b>Палки цветника</b>${o.sk ? `<button class="lnk" data-skreset="${o.id}">↺ по размеру цветника</button>` : '<small>считаются по размеру цветника</small>'}</div>
  <table><tr><th></th><th>Длина</th><th>Высота</th><th>Толщ.</th><th>Цена</th></tr>${fbSticks(o).map((s, i) => { const r = stickPrice(s); return `<tr><td>${esc(s.n)}</td>${['l', 'h', 't'].map(k => `<td><input type="number" inputmode="decimal" min="3" max="300" data-o="${o.id}" data-f="sk.${i}.${k}" value="${s[k]}"></td>`).join('')}<td>${whole ? '—' : rub(r.p * (partStone(o).kb || partStone(o).k)) + (r.est ? '*' : '')}</td></tr>`; }).join('')}</table>
  <small class="hint">${whole ? 'Стандартный размер: в прайсе у него одна цена за весь цветник.' : 'Нестандартный размер считается из палок прайса (ближайшая длина вверх), но не дороже большего стандартного цветника.'}</small></div>`}
  <label class="f">Наполнение<select data-o="${o.id}" data-f="fill">${optSel([['soil', 'Грунт с цветами'], ['gravel', 'Мраморная крошка'], ['grass', 'Газон']], o.fill)}</select></label>
  ${chk(o, 'attach', 'Стоит вплотную к памятнику', o.attach)}${stoneSel(o, 'stone')}${chk(o, 'pol', `Полировка фасок (+${rub(P.polish.flowerbed)})`, o.pol)}
  <div class="acts"><button class="btn sm" data-del="${o.id}">Убрать цветник</button></div></section>`;
}
function slabCard(o) {
  const k = partStone(o).k, key = `${Math.max(o.l, o.w)}x${Math.min(o.l, o.w)}x${o.t}`, std = P.plates.some(f => `${f.l}x${f.w}x${f.t}` === key);
  return `<section class="card"><div class="ch"><div><b>Надгробная плита</b><small>длина × ширина × толщина</small></div><em>${priceTxt(objItems(o))}</em></div>
  ${chk(o, 'auto', 'Подгонять под цветник автоматически', o.auto)}
  <div class="row2"><label class="f">Тип<select data-o="${o.id}" data-f="stype">${optSel(SLAB_T.concat(SLAB_DECO).map(t => [t[0], t[1]]), o.stype)}</select></label><label class="f">Как лежит<select data-o="${o.id}" data-f="mode">${optSel(SLAB_MODE.map(t => [t[0], t[1]]), o.mode)}</select></label></div>
  <label class="f">Размер по прайсу<select data-o="${o.id}" data-f="slabPreset">${std ? '' : '<option value="">Свой размер</option>'}${optSel(P.plates.map(f => [`${f.l}x${f.w}x${f.t}`, `${f.l}×${f.w}×${f.t} — ${rub(priceIf(o, {l:f.l, w:f.w, t:f.t}))}`]), std ? key : '')}</select></label>
  <div class="row">${nIn(o, 'l', 'Длина', o.l, 30, 300)}${nIn(o, 'w', 'Ширина', o.w, 20, 300)}${nIn(o, 't', 'Толщина', o.t, 3, 15)}</div>
  ${(() => { const fb = firstFb(); if (!fb || !o.attach || o.mode !== 'cover' ) return ''; const room = Math.floor(slabRoom(fb)); return o.l > room ? `<p class="hint warn">Плита ${o.l} см закроет переднюю палку цветника: помещается ${room} см. Уменьшите плиту или удлините цветник до ${o.l - room + fb.l} см.</p>` : `<p class="hint">Плита лежит от подставки и опирается на переднюю палку на ${Math.max(0, FB_REST - (room - o.l))} см, остальная палка открыта (место ${room} см).</p>`; })()}
  ${chk(o, 'attach', 'Привязана к цветнику / памятнику', o.attach)}${stoneSel(o, 'stone')}${chk(o, 'pol', `Полировка фасок (+${rub(P.polish.slab)})`, o.pol)}
  <div class="acts"><button class="btn sm" data-del="${o.id}">Убрать плиту</button></div></section>`;
}
function objFields(o) {
  const vsel = (list, nameFn) => `<label class="f">Вариант<select data-o="${o.id}" data-f="v">${optSel(list.map((v, i) => [i, nameFn(v)]), o.v)}</select></label>`;
  switch (o.type) {
    case 'monument': return stelaCard(o) + baseCard(o);
    case 'flowerbed': return fbCard(o);
    case 'slab': return slabCard(o);
    case 'vase': return vsel(P.vases, v => `${v.n} — ${rub(v.p)}`) + `<label class="f">Цветы в вазе (для вида)<select data-o="${o.id}" data-f="fl">${optSel(FL_T, o.fl === 'red' ? 'mix' : o.fl || 'mix')}</select></label>` + chk(o, 'ped', `На постаменте 20×20×20 (+${rub(P.cubes[1].p * partStone(o).k)})`, o.ped);
    case 'thuja': return `<label class="f">Высота<select data-o="${o.id}" data-f="h">${optSel([[120, '120 см'], [160, '160 см'], [200, '200 см']], o.h || 160)}</select></label><p class="hint">Живое растение для наглядности, в смету не входит.</p>`;
    case 'lamp': return vsel(P.lamps, v => `${v.n} — ${rub(v.p)}`);
    case 'arch': { if (isPart(o)) return `<p class="hint">Деталь комплекса, размер ${esc(o.pd)} см. Можно сменить камень или удалить деталь: цена пересчитается.</p>` + stoneSel(o, 'stone'); const fr = isFrame(o);
      if (isSide(o)) return `<label class="f">Элемент<select data-o="${o.id}" data-f="kind">${optSel(ARCH_K, o.kind)}</select></label>`
        + `<label class="f">Где стоит<select data-o="${o.id}" data-f="side">${optSel(SIDE_T, o.side)}</select></label>`
        + (o.kind === 'cross' ? `<label class="f">Форма креста<select data-o="${o.id}" data-f="ctype">${optSel(CROSS_T, o.ctype)}</select></label>` : '')
        + `<div class="row2">${nIn(o, 'ah', 'Высота, см', o.h, 30, 300)}${nIn(o, 'aw', o.kind === 'cross' ? 'Размах перекладины, см' : 'Ширина, см', o.w, 8, 150)}${o.kind === 'cross' ? nIn(o, 'ac', 'Толщина бруса, см', o.c, 6, 30) : ''}</div>`
        + chk(o, 'auto', 'Размер — по стеле', o.auto !== false) + chk(o, 'attach', 'Стоит на тумбе у стелы', o.attach)
        + stoneSel(o, 'stone') + `<p class="hint">Обычно другого цвета, чем стела: красный, серый. Цена ориентировочная.</p>`;
      if (o.kind === 'post') return `<label class="f">Элемент<select data-o="${o.id}" data-f="kind">${optSel(ARCH_K, o.kind)}</select></label><label class="f">Размер по прайсу<select data-o="${o.id}" data-f="v">${optSel((P.pylons || []).map((e, i) => [i, `${e[0]}×${e[1]}×${e[2]} — ${rub(pylonPrice(e[0], e[1], partStone(o)).p)}`]), o.v || 0)}</select></label>` + stoneSel(o, 'stone');
      return `<label class="f">Элемент<select data-o="${o.id}" data-f="kind">${optSel(ARCH_K, o.kind)}</select></label>`
        + `<label class="f">${o.kind === 'column' ? 'Колонна' : o.kind === 'balustrade' ? 'Балясины' : 'Колонны'}<select data-o="${o.id}" data-f="col">${optSel(o.kind === 'balustrade' ? COL_ST.slice(2) : COL_ST, o.col)}</select></label>`
        + (o.kind === 'arch' ? `<label class="f">Верх арки<select data-o="${o.id}" data-f="top">${optSel([['round', 'Полукруглый'], ['ogee', 'Кокошник (луковичный)']], o.top || 'round')}</select></label>` : '')
        + `<div class="row2">${o.kind === 'balustrade' ? nIn(o, 'alen', 'Длина, см', o.len, 40, 600) : fr ? nIn(o, 'aw', 'Ширина проёма, см', o.w, 30, 400) : ''}${nIn(o, 'ah', 'Высота, см', o.h, 30, 400)}${nIn(o, 'ac', o.kind === 'balustrade' ? 'Толщина, см' : 'Сечение колонн, см', o.c, 8, 60)}</div>`
        + (fr ? chk(o, 'auto', 'Размер — по памятнику', o.auto !== false) + chk(o, 'attach', 'Стоит вокруг памятника', o.attach) : '')
        + stoneSel(o, 'stone') + `<p class="hint">Цена ориентировочная — уточняется по проекту.</p>`; }
    case 'cube': return vsel(P.cubes, v => `Кубик ${v.s} — ${rub(v.p * partStone(o).k)}`) + stoneSel(o, 'stone');
    case 'book': return vsel(P.books, v => `${v.n} — ${rub(v.p * partStone(o).k)}`) + stoneSel(o, 'stone');
    case 'table': case 'bench': { const list = o.type === 'table' ? P.tables : P.benches;
      if (o.type === 'bench' && (tStyle(o) === 'metal' || tStyle(o) === 'wood')) return `<label class="f">Размер<select data-o="${o.id}" data-f="v">${optSel(P.metalBench.map((v, i) => [i, `${v.n} — ≈ ${rub(v.p)}`]), o.v || 0)}</select></label><label class="f">Исполнение<select data-o="${o.id}" data-f="style">${optSel(BENCH_ST, tStyle(o))}</select></label><p class="hint">Боковины — художественная ковка, сиденье и спинка — дерево. Цена ориентировочная.</p>`;
      return vsel(list, v => `${v.n} — от ${rub(v.p[0] * partStone(o).k)}`) + `<label class="f">Исполнение<select data-o="${o.id}" data-f="style">${optSel((o.type === 'table' ? TABLE_ST : BENCH_ST), tStyle(o))}</select></label>` + stoneSel(o, 'stone') + chk(o, 'pol', 'Полированная фаска', o.pol); }
  }
  return '';
}
function posFields(o) {
  if (o.attach) return `<p class="hint" style="margin-top:10px">Двигается вместе с памятником. Снимите галочку привязки, чтобы ставить отдельно.</p>`;
  const e = ext(o);
  return `<h3>Положение на участке</h3><div class="row2">${nIn(o, 'posL', 'От левого края, см', Math.round(e.x0 + S.plot.w / 2), -50, 1000)}${nIn(o, 'posB', 'От заднего края, см', Math.round(e.z0 + S.plot.d / 2), -50, 1000)}</div>`;
}
const askT = t => !t[2] && !['flat', 'classic', 'open', 'posts', 'none'].includes(t[0]) ? ' + по запросу' : ''; // доплаты за форму в прайсе нет
function typeTiles(list, cur, attr, priceFn, none) {
  const no = none ? `<button data-${attr}="none" class="${cur === 'none' ? 'on' : ''}">${ic('<path d="M22 12l36 32M58 12L22 44" stroke="#9a9a9a" stroke-width="3" fill="none"/>')}<span>Без ${none}</span></button>` : '';
  return `<div class="types">${no}${list.map(t => `<button data-${attr}="${t[0]}" class="${cur === t[0] ? 'on' : ''}">${t[3]}<span>${esc(t[1])}</span>${priceFn ? `<small>${priceFn(t)}</small>` : ''}</button>`).join('')}</div>`;
}
let lastPaneStep = -1;
/* ---------------- вкладка «3D модели»: сверка файлов с номерами каталога ---------------- */
const MD = window.MODS || {ss:[], cs:[], list:[], cat:{}};
let modF = 'all', modQ = '', modCur = -1, modBare = false, modTimer = 0, modSt = '';
let MN = {at:0, m:{}}; // имя файла -> {n:'136, 220', ok:1} или {no:1}
try { const q = JSON.parse(localStorage.getItem('pamyatnik-stlnum') || 'null'); if (q && q.m) MN = q; } catch (e) {}
const catShow = k => k.replace(/^47a$/, '47-1').replace(/^47b$/, '47-2');
const catKey = t => { t = t.toLowerCase().replace(/^№/, ''); return t === '47-1' || t === '47а' ? '47a' : t === '47-2' || t === '47б' ? '47b' : t; };
const modNums = s => String(s || '').split(/[\s,;+]+/).map(catKey).filter(Boolean);
function modSprite(r, pre, sizes, bw, bh) {
  const k = Math.min(bw / r[3], bh / r[4]), [W, H] = sizes[r[0]];
  return `<i class="spr" style="width:${(r[3] * k).toFixed(1)}px;height:${(r[4] * k).toFixed(1)}px;background:url(forms/${pre}${r[0]}.webp?v=${ASSET_V}) ${(-r[1] * k).toFixed(1)}px ${(-r[2] * k).toFixed(1)}px/${(W * k).toFixed(1)}px ${(H * k).toFixed(1)}px"></i>`;
}
const modVal = i => { const x = MD.list[i], u = MN.m[x[0]]; return u && u.n !== undefined ? u.n : u && u.no ? '' : x[3].map(catShow).join(', '); };
const modDone = i => { const u = MN.m[MD.list[i][0]]; return !!(u && (u.ok || u.no)); };
function modCat(i) {
  const u = MN.m[MD.list[i][0]]; if (u && u.no) return '<em>Нет в каталоге</em>';
  const ns = modNums(modVal(i)); if (!ns.length) return '<em>Номера пока нет</em>';
  const a = ns.filter(n => MD.cat[n]).slice(0, 2), bad = ns.filter(n => !MD.cat[n]);
  return a.map(n => `<span>${modSprite(MD.cat[n], 'lk', MD.cs, a.length > 1 ? 68 : 146, 178)}<small>№${catShow(n)}</small></span>`).join('') + (bad.length ? `<em>№${esc(bad.join(', '))} в каталоге нет</em>` : '');
}
const modBadge = i => { const x = MD.list[i], u = MN.m[x[0]]; return u && u.no ? '<b class="ok">нет в каталоге</b>' : u && u.ok ? '<b class="ok">проверено</b>' : x[3].length ? `<b>сейчас №${x[3].map(catShow).join(', ')}</b>` : '<b class="no">без номера</b>'; };
function modCard(i) {
  const x = MD.list[i], u = MN.m[x[0]] || {};
  return `<section class="mcard${i === modCur ? ' on' : ''}" data-mc="${i}"><header><u>${i + 1}</u><span>${esc(x[0])}</span><i class="bdg">${modBadge(i)}</i></header>
  <div class="mimg">${x[2] ? `<button data-mform="${x[1]}" data-mi="${i}" title="Поставить в 3D и покрутить">${modSprite(x[2], 'ls', MD.ss, 146, 178)}<small>3D-файл · показать</small></button>` : '<div><em>Файл битый</em></div>'}<div class="mcat">${modCat(i)}</div></div>
  ${x[6] ? `<p>${esc(x[6])}</p>` : ''}${x[4].length ? `<p>Элемент уже стоит в №${x[4].map(catShow).join(', ')}</p>` : ''}
  <div class="mrow"><label>Номер <input data-mn="${i}" value="${esc(modVal(i))}" placeholder="—" autocomplete="off" aria-label="Номер по каталогу для ${esc(x[0])}"></label><button class="btn sm${u.ok ? ' pri' : ''}" data-mok="${i}">Верно</button><button class="btn sm${u.no ? ' pri' : ''}" data-mno="${i}">Нет в каталоге</button></div></section>`;
}
function modList() {
  const q = modQ.trim().toLowerCase(), n = catKey(q);
  return MD.list.map((x, i) => i).filter(i => { const x = MD.list[i]; return (modF === 'num' ? x[3].length : modF === 'nonum' ? !x[3].length : modF === 'left' ? !modDone(i) : modF === 'done' ? modDone(i) : true) && (!q || x[0].toLowerCase().includes(q) || modNums(modVal(i)).includes(n) || String(i + 1) === q); });
}
const modStat = () => `Проверено ${MD.list.filter((x, i) => modDone(i)).length} из ${MD.list.length}${modSt ? ' · ' + modSt : ''}`;
function modChips() {
  const c = f => MD.list.filter((x, i) => f(x, i)).length;
  return [['all', 'Все', MD.list.length], ['nonum', 'Без номера', c(x => !x[3].length)], ['num', 'С номером', c(x => x[3].length)], ['left', 'Не проверены', c((x, i) => !modDone(i))], ['done', 'Проверены', c((x, i) => modDone(i))]].map(([k, n, q]) => `<button class="${modF === k ? 'on' : ''}" data-mfl="${k}">${n} <small>${q}</small></button>`).join('');
}
function modsPane() {
  const L = modList();
  return `<h2>3D модели</h2><p class="hint">Слева файл, справа фото каталога с этим номером. Нажмите на файл, чтобы покрутить модель в 3D. Несколько номеров пишите через запятую. Всё сохраняется само.</p>
  <div class="mfl" id="modFl">${modChips()}</div>
  <div class="fzbar"><label>Найти <input id="modQ" type="search" placeholder="имя файла или номер" value="${esc(modQ)}"></label></div>
  <div class="mst"><span id="modSt">${modStat()}</span><button class="btn sm" data-mcopy>Скопировать список</button></div><textarea id="modTx" hidden readonly rows="6" aria-label="Список номеров"></textarea>
  <div id="modL">${L.length ? L.map(modCard).join('') : '<p class="hint">Здесь пусто. Выберите другой фильтр или измените поиск.</p>'}</div>`;
}
function modUpd(i, inp) {
  const c = $(`[data-mc="${i}"]`); if (!c) return; const u = MN.m[MD.list[i][0]] || {};
  c.querySelector('.bdg').innerHTML = modBadge(i); c.querySelector('.mcat').innerHTML = modCat(i);
  c.querySelector('[data-mok]').classList.toggle('pri', !!u.ok); c.querySelector('[data-mno]').classList.toggle('pri', !!u.no); if (!inp) c.querySelector('[data-mn]').value = modVal(i);
  $('#modSt').textContent = modStat(); $('#modFl').innerHTML = modChips();
}
function modSave() {
  MN.at = Date.now(); const json = JSON.stringify(MN); try { localStorage.setItem('pamyatnik-stlnum', json); } catch (e) {}
  modSt = 'сохраняю…'; clearTimeout(modTimer);
  modTimer = setTimeout(async () => {
    if (DB && CAN_EDIT) { try { await DB.doc('config/stlnum').set({json:JSON.stringify(MN), at:new Date().toISOString()}); modSt = 'сохранено'; } catch (e) { modSt = 'сохранено только в этом браузере'; } } else modSt = 'сохранено в этом браузере';
    const q = $('#modSt'); if (q) q.textContent = modStat();
  }, 700);
}
function modMark(i, k) {
  const f = MD.list[i][0], u = MN.m[f] || {};
  if (k === 'ok') { if (u.ok) { delete u.ok; MN.m[f] = u; if (u.n === undefined) delete MN.m[f]; } else { const n = modVal(i); if (!modNums(n).length) { const q = $(`[data-mn="${i}"]`); if (q) q.focus(); return; } MN.m[f] = {n, ok:1}; } }
  else if (u.no) delete MN.m[f]; else MN.m[f] = {no:1};
  modSave(); modUpd(i);
}
function modType(i, v) {
  const f = MD.list[i][0], was = MD.list[i][3].map(catShow).join(', '); v = v.trim();
  if (v === was || (!v && !was)) delete MN.m[f]; else if (!v) MN.m[f] = {n:''}; else MN.m[f] = modNums(v).every(n => MD.cat[n]) ? {n:v, ok:1} : {n:v};
  modSave(); modUpd(i, true);
}
const modText = () => MD.list.map((x, i) => { const u = MN.m[x[0]]; if (!u) return ''; const was = x[3].map(catShow).join(', '); return `${i + 1}. ${x[0]} → ${u.no ? 'нет в каталоге' : u.n ? '№' + u.n : 'номер убран'}${was && (u.no || u.n !== was) ? ` (было №${was})` : ''}`; }).filter(Boolean).join('\n');
async function modCopy() {
  const t = modText(); if (!t) { modSt = 'пока нечего копировать: отметьте хотя бы одну модель'; $('#modSt').textContent = modStat(); return; }
  const a = $('#modTx'); a.hidden = false; a.value = t; a.select();
  try { await navigator.clipboard.writeText(t); modSt = 'список скопирован'; } catch (e) { modSt = 'список выделен — нажмите Ctrl+C'; } $('#modSt').textContent = modStat();
}
function leaveMods() { if (step === MOD_STEP) { step = SMETA_STEP; renderPane(); compose(); } }
document.addEventListener('input', e => {
  const t = e.target; if (!t) return;
  if (t.dataset && t.dataset.mn !== undefined) modType(+t.dataset.mn, t.value);
  else if (t.id === 'modQ') { modQ = t.value; const L = modList(); $('#modL').innerHTML = L.length ? L.map(modCard).join('') : '<p class="hint">Здесь пусто. Выберите другой фильтр или измените поиск.</p>'; }
});
function modLoad(json) { try { const q = JSON.parse(json); if (q && q.m && (q.at || 0) > (MN.at || 0)) { MN = q; if (step === MOD_STEP) renderPane(); } } catch (e) {} }
function renderPane() {
  const keep = lastPaneStep === step ? $('#pane').scrollTop : 0; lastPaneStep = step;
  if ((step === MOD_STEP) !== modBare) { modBare = step === MOD_STEP; scheduleCompose(); }
  renderTabs(); const m = mon(); let h = '';
  if (step === 0) {
    if (!SHOW_EX && formFilter === 'ex') formFilter = 'all';
    const fzq = (fzQuery || '').trim().replace(/\s+/g, ''); const flt = f => GEN[f] && GEN[f].cxo ? f === m.form : !SHOW_SCULPT && NM(f) && SH[f].cat === 'sculpt' ? false : FZ(f) ? formFilter === 'frez' && (!fzq || SH[f].fz === fzq || SH[f].fz.startsWith(fzq + '-') || (fzq.length >= 2 && SH[f].fz.startsWith(fzq)) || (fzq.length >= 2 && !!SH[f].fzn && SH[f].fzn.toLowerCase().replace(/\s+/g, '').includes(fzq.toLowerCase()))) : formFilter === 'frez' ? false : !SHOW_EX && isExF(f) ? f === m.form : formFilter === 'all' ? true : formFilter === 'sculpt' || formFilter === 'cast' ? !!NM(f) && SH[f].cat === formFilter : NM(f) ? false : formFilter === 'ex' ? isExF(f) : isExF(f) ? false : formFilter === 'gen' ? !!GEN[f] : GEN[f] && formFilter !== 'dbl' ? false : formFilter === 'cross' ? isCross(f) : formFilter === 'dbl' ? isDbl(f) : formFilter === 'fig' ? FIGURE_FORMS.includes(f) && !isCross(f) : (!isDbl(f) && !isCross(f) && !FIGURE_FORMS.includes(f) && ((P.carve[f] || [0])[0] <= 3500) === (formFilter === 'simple'));
    const list = FORMS.filter(flt), k = partStone(m, 'stS').k;
    h = `<h2>Готовые комплексы</h2><p class="hint">Из каталога мастерской. Нажмите — и комплекс соберётся на участке, дальше любую часть можно поменять.</p><div class="presets">${PRESETS.map(([k, n]) => `<button data-preset="${k}"><img src="parts/${k}.webp" alt="" loading="lazy"><span>${n}</span></button>`).join('')}</div>
    <details class="pe" id="cxBox" style="margin-bottom:14px"${cxOpen ? ' open' : ''}><summary>Комплексы из каталога — цены по прайсу <small>${CX.length}</small></summary><p class="hint" style="margin:0 12px 8px">Цена комплекса — как в прайсе. Если поменять часть комплекса (камень, размер, вазу), цена этой части пересчитается. Стела пустая, как на фото каталога.${cxCur() && !S.decals.length ? ' <button class="lnk" data-cxdec>Добавить портрет, ФИО и даты</button>' : ''}${cxCur() ? ` Сейчас: <b>${esc(cxCur().C.name)}, ${esc(cxCur().V.lab)}</b>.` : ''}</p><div class="cxl">${CX.map(c => `<div class="cxi${S.cx && S.cx.id === c.id ? ' on' : ''}"><img src="parts/${c.ex || 'c39'}.webp" alt="" loading="lazy"><div><b>${esc(c.name)}</b><span>${c.vars.map((v, i) => `<button class="btn sm${S.cx && S.cx.id === c.id && S.cx.vi === i ? ' on' : ''}" data-cx="${c.id}" data-cxv="${i}">${esc(v.lab)} — ${rub(v.tot)}</button>`).join('')}</span></div></div>`).join('')}</div></details>
    <details class="pe" id="setBox" style="margin-bottom:14px"${setOpen ? ' open' : ''}><summary>Наборы по прайсу <small>${SETS.length}</small></summary><p class="hint" style="margin:0 12px 8px">Стела + подставка + цветник из габбро, цена строки «Набор» прайса. «С портретом» — ещё портрет, ФИО и даты. Резьба и полировка фасок считаются отдельно.</p><div class="setl">${SETS.map(([h, w, t, p, d], i) => `<div><b>${d ? 'Двойник ' : ''}${h}×${w}×${t}</b><button class="btn sm" data-set="${i}">${rub(p)}</button><button class="btn sm" data-set="${i}" data-sp="1">с портретом ${rub(p + P.engr.portrait + P.engr.metrika)}</button></div>`).join('')}</div></details>
    ${SHOW_EX ? `<details class="pe" id="exBox" style="margin-bottom:16px"${exOpen ? ' open' : ''}><summary>Примеры работ из каталога <small>${EX.length}</small></summary><p class="hint" style="margin:0 12px 8px">Соберётся похожий комплекс из ваших элементов. Колонны, арки, киоты и порталы собираются из 3D-элементов, их цена ориентировочная.</p><div class="presets" style="margin:0 12px">${EX.map(([k, n]) => `<button data-ex="${k}"><img src="parts/${k}.webp" alt="" loading="lazy"><span>${esc(n)}</span></button>`).join('')}</div></details>` : ''}
    <h2>Стела</h2><p class="hint">${SHOW_EX ? FORMS.length : FORMS.filter(f => !isExF(f)).length} моделей из каталога. Цена — стела текущего размера с резьбой.</p>
    ${stelaCard(m)}
    <div class="seg">${[['all', 'Все']].concat(SHOW_EX ? [['ex', 'Как в примерах']] : [], [['gen', 'Без резьбы (новые)'], ['simple', 'Простые'], ['carved', 'С резьбой'], ['fig', 'Фигурные'], ['dbl', 'Двойные'], ['cross', 'Кресты'], ...(SHOW_SCULPT ? [['sculpt', 'Скульптурные']] : []), ['cast', 'Литьё'], ['frez', 'Фрезерные (ЧПУ)']]).map(([kk, n]) => `<button data-ff="${kk}" class="${formFilter === kk ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${formFilter === 'frez' ? `<div class="fzbar"><label>Номер или название <input id="fzQ" type="search" placeholder="например 136 или розы" value="${esc(fzQuery)}"></label><small>${FORMS.filter(FZ).length} моделей: каталог №10–286 (из них «· 3D» — с настоящей 3D-моделью) и ${FORMS.filter(f => FZ(f) && SH[f].fzn).length} 3D-моделей из папки STL. Цена в карточке: стела текущего камня + фрезерная работа${P.frezMode === 'opt' ? ' (оптовая)' : ''}; у 3D-моделей без номера цена фрезеровки — по запросу.</small></div>` : ''}
    ${list.length ? '' : `<p class="hint">Ничего не нашлось. Номера в каталоге фрезерных — от 10 до 286; можно искать и по слову: «роза», «крест», «ангел».</p>`}<div class="forms">${list.map(f => { const p = partIf(m, Object.assign({form:f}, formSize(m, f)), 'stela');
      return `<button data-form="${f}" class="${f === m.form ? 'on' : ''}"${GEN[f] ? ` title="${esc(GEN[f].name)}"` : ''}>${GEN[f] ? svgForm(f) : FZ(f) ? `<img data-fz="${f}" src="${fzSrc(f)}" alt="ЧПУ ${SH[f].fz}">` : `<img src="forms/f${f}.webp?v=${ASSET_V}" alt="Модель ${f}" loading="lazy">`}<span>${FZ(f) ? (SH[f].fzn ? esc(SH[f].fzn) : '№' + SH[f].fz + (SH[f].stl ? ' · 3D' : '')) : NM(f) ? esc(SH[f].nm) : /^k/.test(f) ? crossName(f) : isExF(f) ? exName(f) : GEN[f] ? f.toUpperCase().replace('GH', 'Г-').replace('G', 'Ф-') : '№' + f}</span><small>${NM(f) ? ((P.nmPrice || {})[f] ? rub(P.nmPrice[f]) : 'цена по запросу') : rub(p)}</small></button>`; }).join('')}</div>`;
  } else if (step === 1) {
    const k = partStone(m, 'stB').k, b = baseRaw(m.bl, m.bw, m.bh);
    h = `<h2>Тумба (подставка)</h2><p class="hint">Цены — для текущего размера ${m.bl}×${m.bw}×${m.bh} см. Размер подбирается под стелу автоматически.</p>
    ${typeTiles(BASE_T, m.baseOn ? m.btype : 'none', 'btype', t => (t[2] ? '≈ ' : '') + rub(partIf(m, {btype:t[0], baseOn:true}, 'base')) + askT(t), 'тумбы')}
    ${m.baseOn ? baseCard(m) : ''}`;
  } else if (step === 2) {
    const fb = firstFb();
    h = `<h2>Цветник</h2><p class="hint">Размеры из прайса. По умолчанию как в наборе: 100×60 для стел до 110 см, 120×70 для стел от 120 см.</p>
    ${typeTiles(FB_T, fb ? fb.ftype : 'none', 'ftype', t => (t[2] ? '≈ ' : '') + rub(priceIf(fb || FB_NEW, {ftype:t[0]})) + askT(t), 'цветника')}
    ${S.objs.filter(o => o.type === 'flowerbed').map(fbCard).join('')}${fb ? '<button class="btn" data-add3="flowerbed" style="width:100%">Добавить ещё цветник</button>' : ''}`;
  } else if (step === 3) {
    const sl = S.objs.find(o => o.type === 'slab'), fz0 = firstFb() ? slabFit(firstFb()) : null, s0 = sl || Object.assign({}, SLAB_NEW, fz0 ? {l:fz0.l, w:fz0.w} : {});
    h = `<h2>Надгробие</h2><p class="hint">Надгробная плита: форма и то, как она лежит относительно цветника.</p>
    <h3>Форма</h3>${typeTiles(SLAB_T, sl ? sl.stype : 'none', 'stype', t => (t[2] ? '≈ ' : '') + rub(priceIf(s0, {stype:t[0]})) + askT(t), 'надгробия')}
    <h3>Декоративные плиты из каталога</h3><p class="hint">Лежат на палках цветника, как на фото каталога. Размер подбирается под цветник, передняя палка открыта.</p>${typeTiles(SLAB_DECO, sl ? sl.stype : 'none', 'stype', t => '≈ ' + rub(priceIf(s0, Object.assign({stype:t[0]}, fz0 && (!sl || sl.auto) ? {l:fz0.l, w:fz0.w} : {}))) + (P.decoK > 1 ? '' : ' + рисунок по запросу'), null)}
    ${sl && !isDeco(sl.stype) ? `<h3>Как лежит</h3>${typeTiles(SLAB_MODE.map(t => [t[0], t[1], 0, t[2]]), sl.mode, 'smode', null, null)}` : ''}${sl ? slabCard(sl) : ''}`;
  } else if (step === 4) {
    const by = {}; P.stones.forEach(s => (by[s.c] = by[s.c] || []).push(s));
    const parts = [[m, 'stS', 'Стела'], ...(m.baseOn ? [[m, 'stB', 'Подставка']] : []), ...S.objs.filter(o => o.type === 'flowerbed' || o.type === 'slab').map(o => [o, 'stone', TYPE_NAMES[o.type]])];
    h = `<h2>Камень</h2><p class="hint">Основной камень — для всего комплекса. Ниже можно выбрать другой камень для отдельной части.</p>` + Object.entries(by).map(([c, a]) => `<h3>${esc(c)}</h3><div class="stones">${a.map(s => `<button data-stone="${s.id}" class="${s.id === S.stone ? 'on' : ''}"><span class="sw" style="background-image:url(${granUrl(s.id)});background-size:180%"></span><span><b>${esc(s.n)}</b><small>${s.cv ? 'цветной — по красным строкам прайса' : s.k === 1 ? 'базовая цена' : '+' + Math.round((s.k - 1) * 100) + '%'}${s.est && !s.cv ? ' · цена уточняется' : ''}</small></span></button>`).join('')}</div>`).join('')
      + `<h3>Камень по частям</h3>${parts.map(([o, f, n]) => stoneSel(o, f, n)).join('')}${S.fence.on ? stoneSel(S.fence, 'stone', 'Ограда') : ''}`;
  } else if (step === 5) {
    h = `<h2>Участок</h2><p class="hint" style="margin-top:-4px">Размер можно ввести, выбрать ниже или потянуть мышью за край участка на сцене.</p><div class="seg" style="margin-bottom:8px;flex-wrap:wrap">${[[180, 220], [200, 250], [220, 250], [250, 250], [280, 230], [300, 300]].map(([w, d]) => `<button data-plot="${w}x${d}" class="${S.plot.w === w && S.plot.d === d ? 'on' : ''}">${w}×${d}</button>`).join('')}</div><div class="row2"><label class="f">Ширина участка, см<input type="number" data-g="pw" value="${S.plot.w}" min="80" max="600"></label><label class="f">Длина участка, см<input type="number" data-g="pd" value="${S.plot.d}" min="80" max="800"></label></div>
    <button class="btn" data-center style="width:100%;margin-bottom:6px">Поставить комплекс по центру у заднего края</button>
    <h3>На чём стоит памятник</h3><div class="seg">${[['none', 'На земле'], ['grid', 'Плиты «плитка»'], ['brick', 'Плиты «кирпич»']].map(([k, n]) => `<button data-mplate="${k}" class="${(S.mplate || 'none') === k ? 'on' : ''}">${n}</button>`).join('')}</div><p class="hint">Установочные плиты — 2 шт. по 65×195×5 см (всего 130×195), бетон с рисунком, 286 кг. ${rub(P.mountPlate || 0)} за комплект. Памятник и цветник ставятся на них.</p>
    <h3>Покрытие участка</h3><div class="seg">${SURF.map(([k, n]) => `<button data-surf="${k}" class="${S.surface === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${S.surface === 'tiles' ? `<p class="hint">Плитка ${rub(P.tileM2)}/м². Площадь без памятника и цветника: ${tileArea().toFixed(2).replace('.', ',')} м²</p>` : (S.surface === 'paving' ? '<p class="hint">Тротуарная плитка — цена по замеру, в смету не входит.</p>' : '<p class="hint">Грунт, газон и щебень в смету не входят.</p>')}
    <h3>Ограда</h3><label class="chk"><input type="checkbox" data-g="fence"${S.fence.on ? ' checked' : ''}>Гранитные столбики по периметру</label>
    ${S.fence.on ? `${typeTiles(FENCE_T, S.fence.type || 'posts', 'fence', null, null)}<label class="chk"><input type="checkbox" data-g="gate"${S.fence.gate !== false ? ' checked' : ''}>Проход спереди</label><div class="row2"><label class="f">Столбик<select data-g="post">${optSel(P.posts.map((p, i) => [i, `${p.n} — ${rub(p.p * partStone(S.fence).k)}`]), S.fence.post)}</select></label><label class="f">Шаг, см<input type="number" data-g="step" value="${S.fence.step}" min="20" max="200"></label></div>
    <label class="chk"><input type="checkbox" data-g="ball"${S.fence.ball ? ' checked' : ''}>Шары на столбики (+${rub(P.ball)} за шт.)</label><p class="hint">Столбиков: ${fencePosts()}</p>` : ''}
    <h3>Цоколь</h3><div class="seg">${[[0, 'Нет'], [10, '10 см'], [15, '15 см'], [20, '20 см']].map(([v, n]) => `<button data-podium="${v}" class="${(S.podium || 0) === v ? 'on' : ''}">${n}</button>`).join('')}</div><p class="hint">Приподнятая площадка на бетонном основании, как в каталоге. Цена — по замеру.</p>
    <h3>Вид</h3><label class="chk"><input type="checkbox" data-g="grid"${S.grid ? ' checked' : ''}>Сетка 10 см и привязка 5 см</label><label class="chk"><input type="checkbox" data-g="env"${S.env ? ' checked' : ''}>Окружение (туи, соседние участки)</label>`;
  } else if (step === 6) {
    const d = dec(dSel);
    h = `<h2>Оформление</h2><p class="hint">Двигайте надписи и рисунки на фасаде мышью или пальцем. Уголок — размер, кружок сверху — поворот.</p>
    <div class="seg" style="margin-bottom:10px"><button data-side="f" class="${fSide === 'f' ? 'on' : ''}">Лицевая сторона</button><button data-side="b" class="${fSide === 'b' ? 'on' : ''}">Тыльная сторона${S.back && S.back.length ? ` (${S.back.length})` : ''}</button></div>
    <button class="btn pri" data-facade style="width:100%;margin-bottom:10px">${fOpen ? 'Редактор открыт' : fSide === 'b' ? 'Открыть тыльную сторону' : 'Открыть фасад стелы'}</button>
    <div class="adds"><button data-addd="name">ФИО<small>метрика ${rub(P.engr.metrika)}</small></button><button data-addd="dates">Даты жизни<small>входит в метрику</small></button><button data-addd="epit">Эпитафия<small>${P.engr.letter} ₽ за букву</small></button><button data-addd="portrait">Портрет<small>от ${rub(P.engr.portrait)}</small></button><button data-addd="gfx" style="grid-column:1/-1">Крест, икона, цветы, фон<small>каталог графики: ${P.gfxCount.g + P.gfxCount.i + P.gfxCount.f + P.gfxCount.l} работ</small></button></div>
    <h3>${fSide === 'b' ? 'На тыльной стороне' : 'На лицевой стороне'}</h3><div class="list">${DL().map(x => `<div class="li${x.id === dSel ? ' on' : ''}" data-dpick="${x.id}"><span>${esc(x.kind === 'text' ? x.text.replace(/\n/g, ' / ') : x.kind === 'portrait' ? PT_NAMES[x.pt] : CAT_NAMES[x.cat] + ' №' + x.n)}</span></div>`).join('') || `<p class="hint">${fSide === 'b' ? 'Пусто. Сзади обычно пишут эпитафию, стихи, «От родных», ставят крест или икону.' : 'Пусто'}</p>`}</div>
    ${d ? decalFields(d) : ''}`;
  } else if (step === 7) {
    const items = S.objs.filter(o => DECOR_T.includes(o.type));
    h = `<h2>Декор и благоустройство</h2><p class="hint">Добавьте элемент — он появится на участке, дальше перетащите его куда нужно.</p>
    <div class="adds">${[['vase', 'Ваза', P.vases[0].p], ['lamp', 'Лампадка', P.lamps[0].p], ['cube', 'Кубик', P.cubes[0].p], ['book', 'Рояль (книга)', P.books[0].p], ['table', 'Стол', P.tables[0].p[0]], ['bench', 'Лавка', P.benches[0].p[0]], ['bench:metal', 'Лавка кованая', P.metalBench[0].p]].concat(SHOW_THUJA ? [['thuja', 'Туя', 0]] : []).map(([t, n, p]) => `<button data-add3="${t}">${n}<small>${p ? 'от ' + rub(p) : 'растение, вне сметы'}</small></button>`).join('')}</div>
    <h3>Архитектура</h3><p class="hint" style="margin-top:-4px">Колонны, порталы, арки и киоты встают вокруг памятника и подстраиваются под его размер.</p>
    <div class="adds">${ARCH_K.map(([k, n]) => `<button data-add3="arch:${k}">${n.replace(' (рама)', '')}<small>${k === 'balustrade' ? rub(P.archP.balM) + ' за м' : k === 'post' ? 'от ' + rub(Math.min(...(P.pylons || [[0, 0, 0, 0]]).map(e => e[3]))) : k === 'pillar' || k === 'cross' ? 'другой камень, ≈' : 'цена по проекту, ≈'}</small></button>`).join('')}</div>
    <h3>На участке</h3><div class="list">${items.map(o => `<div class="li${o.id === sel ? ' on' : ''}" data-pick="${o.id}"><span>${esc(objItems(o)[0] ? objItems(o)[0].n : TYPE_NAMES[o.type])}</span><em>${objItems(o).length ? priceTxt(objItems(o)) : '—'}</em></div>`).join('') || '<p class="hint">Пока ничего</p>'}</div>`;
  } else if (step === MOD_STEP) {
    h = modsPane();
  } else {
    const gs = priceItems(), tot = totalOf(gs), anyEst = gs.some(g => g[1].some(i => i.est));
    const pin = i => i.disc ? `<b>${rub(i.p)}</b>` : `<span class="pe2">${i.est ? '≈' : ''}<input type="number" step="100" min="0" inputmode="numeric" ${i.xid != null ? `data-xp="${i.xid}"` : `data-ovr="${esc(i.n)}"`} value="${Math.round(i.p)}" aria-label="Цена: ${esc(i.n)}"> ₽</span>${i.ovr ? `<button class="lnk" data-ovrx="${esc(i.n)}" title="Вернуть цену по прайсу">↺ ${rub(i.base)}</button>` : ''}${i.xid != null ? `<button class="lnk" data-xdel="${i.xid}" title="Удалить строку">✕</button>` : ''}`;
    const nm = i => i.xid != null ? `<input class="xn" data-xn="${i.xid}" value="${esc(i.n)}" aria-label="Название строки">` : esc(i.n);
    const d = S.disc || {v:'', pct:true};
    const addRow = g => `<tr class="xa"><td colspan="2"><button class="lnk" data-xadd="${esc(g)}">+ позиция в «${esc(g)}»</button></td></tr>`;
    h = `<h2>Смета</h2><p class="hint">Любую цену можно поправить прямо в строке — правка действует только для этого заказа и попадает в отчёт. Прайс целиком меняется кнопкой «Цены».</p>
    <div class="est"><table><tbody>${gs.map(([g, a]) => `<tr class="g"><td colspan="2">${esc(g)}</td></tr>` + a.map(i => `<tr${i.ovr ? ' class="ovr"' : ''}><td>${nm(i)}</td><td class="p">${pin(i)}</td></tr>`).join('') + (g === 'Скидка' ? '' : addRow(g))).join('')}</tbody><tfoot><tr><td>Итого</td><td class="p">${anyEst ? '≈ ' : ''}${rub(tot)}</td></tr></tfoot></table></div>
    <div class="fxadd"><b>Свободная позиция</b><div class="fxr"><input id="xN" placeholder="Что добавить (например, доставка)"><input id="xP" type="number" min="0" step="100" inputmode="numeric" placeholder="Цена, ₽"></div><div class="fxr"><select id="xG">${[...new Set(gs.map(g => g[0]).filter(g => g !== 'Скидка').concat(['Дополнительно']))].map(g => `<option${g === 'Дополнительно' ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select><button class="btn sm pri" data-xaddf>Добавить в смету</button></div></div>
    <div class="estx"><button class="btn sm" data-xadd="Дополнительно">+ Своя строка</button>
    <label class="f">Скидка<span class="dsc"><input type="number" min="0" step="1" data-disc value="${esc(d.v || '')}" placeholder="0"><select data-dpct><option value="1"${d.pct ? ' selected' : ''}>%</option><option value="0"${d.pct ? '' : ' selected'}>₽</option></select></span></label>
    <button class="btn sm" data-ovrall title="Вернуть все цены по прайсу, убрать свои строки и скидку">Сбросить смету</button></div>
    <p class="note">Цены по прайсу мастерской 2026 года. Установка, доставка, фундамент и демонтаж в смету не входят — считаются после замера участка.${anyEst ? ' «≈» — ориентировочная цена: нестандартный размер или камень, цена которого уточняется у менеджера.' : ''}</p>` + clientPane();
  }
  $('#pane').innerHTML = h; $('#pane').scrollTop = keep;
}
function decalFields(d) {
  let h = `<h3>Свойства</h3>`;
  if (d.kind === 'text') {
    h += `<label class="f">Текст<textarea data-d="${d.id}" data-df="text">${esc(d.text)}</textarea></label>
    <div class="row2"><label class="f">Шрифт<select data-d="${d.id}" data-df="font">${optSel(FONTS.map(f => [f[0], f[1]]), d.font)}</select></label><label class="f">Кегль, см<input type="number" step="0.1" min="0.8" max="25" data-d="${d.id}" data-df="fs" value="${d.fs}"></label></div>
    <label class="f">Цвет букв<select data-d="${d.id}" data-df="color">${optSel(TXT_C, d.color || 'auto')}</select></label>
    <label class="f">Тип<select data-d="${d.id}" data-df="role">${optSel([['metrika', 'Метрика (ФИО, даты)'], ['text', 'Текст / эпитафия (за букву)']], d.role)}</select></label>
    <label class="chk"><input type="checkbox" data-d="${d.id}" data-df="cut"${d.cut ? ' checked' : ''}>Резные буквы (рубленые, V-образный рез) — ${rub(P.engr.cutLetter)} за букву${d.cut ? ` · здесь ${letters(d.text)} шт. = ${rub(letters(d.text) * P.engr.cutLetter)}` : ''}</label>`;
  } else if (d.kind === 'portrait') {
    h += `<button class="btn" data-photo="${d.id}" style="width:100%;margin-bottom:10px">${d.src ? 'Заменить фото' : 'Загрузить фото'}</button>
    <div class="row2"><label class="f">Вид<select data-d="${d.id}" data-df="pt">${optSel(Object.entries(PT_NAMES).map(([k, n]) => [k, `${n.replace(' (гравировка)', '')} — ${rub(P.engr[k])}`]), d.pt)}</select></label><label class="f">Форма<select data-d="${d.id}" data-df="shape">${optSel([['oval', 'Овал'], ['rect', 'Прямоугольник']], d.shape)}</select></label></div>
    <div class="row2"><label class="f">Ширина, см<input type="number" step="0.5" data-d="${d.id}" data-df="w" value="${d.w}"></label><label class="f">Высота, см<input type="number" step="0.5" data-d="${d.id}" data-df="h" value="${d.h}"></label></div>`;
  } else {
    h += `<p class="hint">${CAT_NAMES[d.cat]} ${gfxNo(d)} · ${rub(gfxPrice(d))}${d.cat === 'g' ? ' (больше 20 см — большая)' : ''}</p><label class="f">Ширина, см<input type="number" step="0.5" data-d="${d.id}" data-df="w" value="${d.w}"></label><label class="chk"><input type="checkbox" data-d="${d.id}" data-df="flip"${d.flip ? ' checked' : ''}>Отразить зеркально</label>`;
  }
  h += `<div class="row2"><label class="f">Поворот, °<input type="number" data-d="${d.id}" data-df="rot" value="${d.rot || 0}"></label><label class="f">&nbsp;<button class="btn" data-dcenter="${d.id}">По центру</button></label></div>
  <div class="row2"><button class="btn" data-ddup="${d.id}">Копировать</button><button class="btn" data-ddel="${d.id}">Удалить</button></div>`;
  return h;
}
function renderProps() {
  const o = obj(sel), el = $('#props');
  if (!o || fOpen) { el.hidden = true; if ([1, 2, 3, 7].includes(step)) renderPane(); return; }
  const items = objItems(o), p = sumOf(items);
  el.hidden = false;
  el.innerHTML = `${false ? '' : `<h4>${o.type === 'arch' ? archName(o) : TYPE_NAMES[o.type]}${o.type === 'monument' ? ' ' + esc(formTxt(o.form)) : ''}<em>${items.some(i => i.est) ? '≈ ' : ''}${rub(p)}</em></h4>`}
  ${outside(o) ? '<div class="warn">Элемент выходит за границы участка</div>' : ''}${hits(o) ? '<div class="warn">Элемент пересекается с другим — сдвиньте его</div>' : ''}
  ${['monument', 'flowerbed', 'slab'].includes(o.type) ? `<p class="hint" style="margin:4px 0 8px">${esc(items.map(i => i.n).join(' · '))}</p><div class="acts"><button class="btn sm pri" data-gostep="${o.type === 'monument' ? 0 : o.type === 'flowerbed' ? 2 : 3}">Настроить</button>${o.type === 'monument' ? '<button class="btn sm" data-gostep="1">Тумба</button><button class="btn sm" data-facade>Фасад</button>' : ''}</div>` : objFields(o)}${posFields(o)}<label class="f" style="margin-top:8px">Примечание к элементу<textarea data-o="${o.id}" data-f="note" rows="2" style="min-height:44px" placeholder="Попадёт в отчёт">${esc(o.note || '')}</textarea></label>
  <div class="acts">${o.attach ? '' : `<button class="btn sm" data-rot="${o.id}">Повернуть на 90°</button>`}${['monument', 'flowerbed', 'slab'].includes(o.type) ? '' : `<button class="btn sm" data-dup="${o.id}">Копия</button><button class="btn sm" data-del="${o.id}">Удалить</button>`}<button class="btn sm" data-desel>Скрыть</button></div>`;
  if ([1, 2, 3, 7].includes(step)) renderPane();
}
function refresh() {
  const m = mon(); for (const d of S.decals.concat(S.back || [])) { d.cx = clamp(d.cx, 0, m.sw); d.cy = clamp(d.cy, 0, m.sh); }
  buildPlot(); buildObjects(); scheduleCompose(); $('#plotChip').textContent = `Участок ${S.plot.w} × ${S.plot.d} см ✎`; $('#humT').classList.toggle('on', !!S.human);
  const gs = priceItems(); $('#total').textContent = (gs.some(g => g[1].some(i => i.est)) ? '≈ ' : '') + rub(totalOf(gs));
  renderPane(); renderProps(); if (fOpen) renderBoard();
  $('#undo').disabled = !H.u.length; $('#redo').disabled = !H.r.length;
}

/* field changes */
function applyField(o, f, el) {
  const v = el.type === 'checkbox' ? el.checked : el.value;
  const split = s => s.split('x').map(Number);
  if (f === 'stelaPreset') { if (!v) return; const [w, h, t] = split(v); Object.assign(o, {sw:w, sh:h, st:t}); }
  else if (o.type === 'arch' && ['ah', 'aw', 'ac', 'alen'].includes(f)) { const n = num(v, 0); if (f === 'ah') { o.h = Math.round(clamp(n, 30, 400)); o.auto = false; } else if (f === 'aw') { o.w = Math.round(clamp(n, isSide(o) ? 8 : 30, 400)); o.auto = false; } else if (f === 'ac') o.c = Math.round(clamp(n, 8, 60)); else o.len = Math.round(clamp(n, 40, 600)); }
  else if (o.type === 'arch' && f === 'kind') setArchKind(o, v);
  else if (f === 'basePreset') { if (!v) return; const [l, w, h] = split(v); Object.assign(o, {bl:l, bw:w, bh:h, autoBase:false}); }
  else if (f === 'fl') { o.l = Math.round(clamp(num(v, o.l - FB_PL), 20, 400)) + FB_PL; delete o.sk; o.lenMode = 'custom'; }
  else if (f === 'fbPreset') { if (!v) return; delete o.sk; o.fh = FB_H; const [a, b] = split(v); Object.assign(o, {l:a + FB_PL, w:b, auto:false, lenMode:'custom'}); }
  else if (f === 'slabPreset') { if (!v) return; const [a, b, t] = split(v); Object.assign(o, {l:a, w:b, t, auto:false}); }
  else if (f === 'posL') { const e = ext(o); o.x = num(v, 0) - S.plot.w / 2 + e.hx; }
  else if (f === 'posB') { const e = ext(o); o.z = num(v, 0) - S.plot.d / 2 + e.hz; }
  else if (['sw', 'sh', 'st'].includes(f)) o[f] = Math.round(clamp(num(v, o[f]), f === 'st' ? 3 : 20, 250));
  else if (['bl', 'bw', 'bh'].includes(f)) { o[f] = Math.round(clamp(num(v, o[f]), 5, 300)); o.autoBase = false; }
  else if (['l', 'w', 't'].includes(f)) { o[f] = Math.round(clamp(num(v, o[f]), f === 't' ? 3 : 20, 400)); if (o.type === 'flowerbed') { delete o.sk; if (f === 'w') o.auto = false; else o.lenMode = 'custom'; } else if (o.type === 'slab') o.auto = false; }
  else if (f === 'lenMode') { o.lenMode = v; o.auto = true; delete o.sk; }
  else if (f.startsWith('sk.') && o.type === 'flowerbed') { const [, i, k] = f.split('.'), sk = fbSticks(o).map(s => ({...s})), n = Math.round(clamp(num(v, sk[+i][k]), 3, 300)); sk[+i][k] = n;
    o.sk = sk; const gap = Math.max(sk[2].l, sk[3] ? sk[3].l : 0); o.l = Math.max(sk[0].l, sk[1].l) + sk[2].t; o.w = gap + sk[0].t + sk[1].t; o.auto = false; o.lenMode = 'custom'; }
  else if (f === 'v') o.v = +v;
  else if (f === 'fh') { o.fh = +v; if (o.sk) o.sk.forEach(s => { s.h = +v; }); }
  else if (f === 'h') o.h = +v;
  else if (f === 'mode') { o.mode = v; o.auto = true; }
  else if (['stS', 'stB', 'stone'].includes(f)) o[f] = v || null;
  else o[f] = v;
}
function applyGlobal(f, el) {
  const v = el.type === 'checkbox' ? el.checked : el.value;
  if (f === 'pw') S.plot.w = Math.round(clamp(num(v, S.plot.w), 80, 600));
  else if (f === 'pd') S.plot.d = Math.round(clamp(num(v, S.plot.d), 80, 800));
  else if (f === 'grid') S.grid = v; else if (f === 'env') S.env = v;
  else if (f === 'fence') S.fence.on = v; else if (f === 'ball') S.fence.ball = v;
  else if (f === 'post') S.fence.post = +v; else if (f === 'step') S.fence.step = Math.round(clamp(num(v, 50), 20, 200));
  else if (f === 'fstone') S.fence.stone = v || null;
  else if (f === 'gate') S.fence.gate = v;
}
function applyDecal(d, f, el) {
  const v = el.type === 'checkbox' ? el.checked : el.value;
  if (['fs', 'w', 'h', 'rot'].includes(f)) { const n = num(v, d[f]); if (f === 'w' && d.kind === 'portrait') d.h = +(d.h * n / d.w).toFixed(1); d[f] = f === 'rot' ? Math.round(n) : clamp(n, 0.8, 300); }
  else { d[f] = v; if (d.kind === 'text' && (f === 'text' || f === 'font')) fitText(d, mon()); }
}
document.addEventListener('input', e => { if (e.target && e.target.id === 'fzQ') { fzQuery = e.target.value; renderPane(); const q = $('#fzQ'); if (q) { q.focus(); try { q.setSelectionRange(q.value.length, q.value.length); } catch (er) {} } } });
function setForm(f) {
  const m = mon(), z = formSize(m, String(f)); m.form = String(f); Object.assign(m, z);
  if (!SH[f].gen) getImg(`forms/f${f}.webp`); commit();
}
function autoAll() {
  const m = mon(); m.autoBase = true; m.baseOn = true;
  for (const o of S.objs) { if (o.type === 'flowerbed') { o.auto = true; o.attach = true; if (o.lenMode === 'custom') o.lenMode = 'std'; } if (o.type === 'slab') { o.auto = true; o.attach = true; } }
  commit();
}
function centerComplex() { const m = mon(), f = monFoot(m); m.rot = 0; m.x = 0; m.z = Math.round(-S.plot.d / 2 + f.d / 2 + 15); commit(); }
function setArchKind(o, k) {
  const m = mon(), keep = {stone:o.stone}; for (const f of ['w', 'h', 'c', 'len', 'top', 'col', 'auto']) delete o[f];
  Object.assign(o, ARCH_DEF[k](), keep, {kind:k, rot:(isFrame({type:'arch', kind:k}) || isSide({type:'arch', kind:k})) ? m.rot : o.rot});
  if (!o.attach) { placeArch(o, m); fitAll(); const p = findFree(o, o.x, o.z); if (p) { o.x = p[0]; o.z = p[1]; } }
}
function placeArch(o, m, side = -1) {
  const f = monFoot(m), D = S.plot.d / 2;
  if (o.kind === 'column') { placeFront(o, m, 0, side * (f.w / 2 + (o.c + 8) / 2 + 4)); o.rot = 0; }
  else if (o.kind === 'post') { placeFront(o, m, 0, side * (f.w / 2 + postSz(o)[1] / 2 + 6)); o.rot = 0; }
  else if (o.kind === 'balustrade') { o.x = 0; o.z = D - (o.c + 8) / 2 - 3; o.rot = 0; }
}
function addObj(type, extra = {}) {
  const m = mon(), W = S.plot.w / 2, D = S.plot.d / 2, n = S.objs.filter(o => o.type === type).length;
  const o = {id:uid++, type, x:0, z:0, rot:0, v:0, pol:false, fancy:false, stone:null};
  if (type === 'flowerbed') Object.assign(o, {ftype:'classic', fh:10, w:60, l:108, auto:true, lenMode:'std', attach:!firstFb(), fill:'soil'});
  else if (type === 'slab') Object.assign(o, {stype:'flat', w:44, l:84, t:5, auto:true, mode:'inner', attach:true});
  else if (['vase', 'lamp', 'cube', 'book'].includes(type)) { const side = n % 2 ? 1 : -1; o.x = side * (monFoot(m).w / 2 + 14); o.z = m.z; if (type === 'book') { o.x = 0; o.z = m.z + monFoot(m).d / 2 + 30; } }
  else if (type === 'table') { o.x = W - 45 - n * 10; o.z = D - 35; }
  else if (type === 'bench') { Object.assign(o, extra); const side = n % 2 ? 1 : -1, fb = firstFb(); o.rot = side < 0 ? 270 : 90; { const fr = W - (fb ? ext(fb).hx : monFoot(m).w / 2) - 2 * ext(o).hx; o.x = side * (W - ext(o).hx - clamp(fr / 2, 0.5, 3)); } o.z = fb ? fb.z : m.z + 60; }
  else if (type === 'arch') { Object.assign(o, ARCH_DEF[extra.kind || 'column'](), {kind:extra.kind || 'column'}); placeArch(o, m, n % 2 ? 1 : -1); }
  else if (type === 'thuja') { o.h = 160; o.x = (n % 2 ? 1 : -1) * (monFoot(m).w / 2 + 40); o.z = m.z; }
  if (!o.attach) { o.x = clamp(o.x, -W + ext(o).hx, W - ext(o).hx); o.z = clamp(o.z, -D + ext(o).hz, D - ext(o).hz); }
  if (type === 'flowerbed' && !o.attach) { o.x = 0; o.z = D - o.l / 2 - 5; }
  Object.assign(o, extra); S.objs.push(o); sel = o.id;
  if (!o.attach) { fitAll(); const p = findFree(o, o.x, o.z); if (p) { o.x = p[0]; o.z = p[1]; } }
  commit();
}

// ---------- Подбор под бюджет ----------
const BUD = {b:'', dbl:null, keepForm:true, keepStone:true, tb:false, keepSite:true};
const fTitle = f => FZ(f) ? fzName(f) : NM(f) ? '«' + SH[f].nm + '»' : /^k/.test(f) ? crossName(f) : GEN[f] ? '«' + GEN[f].name.toLowerCase() + '»' : isExF(f) ? exName(f).toLowerCase() : '№' + f;
const stoneName = id => (P.stones.find(s => s.id === id) || {n:id}).n;
function budBuild(c, o) { // composition for one candidate, built into the current S (no commit)
  const m = mon();
  S.objs = S.objs.filter(x => x.type === 'monument' || x.type === 'thuja');
  if (!o.keepSite) { S.fence.on = false; if (S.surface === 'tiles') S.surface = 'paving'; S.podium = 0; }
  Object.assign(m, {form:c.form, sw:c.size[0], sh:c.size[1], st:c.size[2], autoBase:true, baseOn:true, cut:'', shelf:null, split:false, minBl:0, rot:0}, NO_CX);
  S.stone = c.stone;
  const fb = () => S.objs.push({id:uid++, type:'flowerbed', ftype:'classic', fh:10, x:0, z:0, rot:0, w:60, l:108, auto:true, lenMode:'std', attach:true, fill:c.slab === 'cover' ? 'soil' : 'grass', pol:false, stone:null});
  fb(); // двойник по прайсу — один широкий цветник 100×100 или 120×120
  if (c.slab) S.objs.push({id:uid++, type:'slab', stype:'flat', w:60, l:100, t:5, auto:true, mode:c.slab, attach:true, x:0, z:0, rot:0, pol:false, stone:null});
  fitAll();
  const f = monFoot(m), zv = m.z + f.d / 2 + 20, sx = m.sw / 2 + 22;
  const xs = c.vases === 2 ? [-sx, sx] : c.vases === 1 ? [-sx] : [];
  for (const x of xs) S.objs.push({id:uid++, type:'vase', v:1, ped:true, x, z:zv, rot:0, stone:null, pol:false, fancy:false});
  if (c.lamp) S.objs.push({id:uid++, type:'lamp', v:0, x:c.vases === 2 ? 0 : sx, z:zv, rot:0, stone:null});
  if (o.tb) { const W = S.plot.w / 2, D = S.plot.d / 2; S.objs.push({id:uid++, type:'table', v:0, x:W - 45, z:D - 35, rot:0, pol:false, fancy:false, stone:null}); S.objs.push({id:uid++, type:'bench', v:0, x:W - 45, z:D - 75, rot:0, pol:false, fancy:false, stone:null}); }
  fitAll();
}
function budForms(dbl, cur0) {
  const pool = FORMS.filter(f => isDbl(f) === dbl && !NM(f) && !FZ(f) && !isExF(f) && !/^k/.test(f) && f !== '86' && f !== '1112');
  const cv = f => (P.carve[f] || [0])[0];
  const cheap = pool.slice().sort((a, b) => cv(a) - cv(b));
  const out = []; if (isDbl(cur0) === dbl && pool.includes(cur0)) out.push(cur0);
  for (const f of cheap) { if (out.length >= 3) break; if (!out.includes(f) && (!GEN[f] || !out.some(x => GEN[x]))) out.push(f); }
  return out;
}
async function budgetSearch(o) {
  const keepStr = snapshot(), keepUid = uid, keepSel = sel, light = JSON.parse(keepStr.replace(/"src":"data:[^"]*"/g, '"src":null'));
  const m0 = light.S.objs.find(x => x.type === 'monument'), dbl = o.dbl;
  const forms = o.keepForm && isDbl(m0.form) === dbl && !NM(m0.form) ? [m0.form] : budForms(dbl, m0.form);
  const sizes = dbl ? P.doubleSizes.map(s => [s.w, s.h, s.t]) : P.stela.map(s => [s.w, s.h, s.t]);
  const stones = o.keepStone ? [light.S.stone] : [...new Set(['ua_gabbro', light.S.stone])];
  const out = []; let n = 0;
  const quote = c => { S = JSON.parse(JSON.stringify(light.S)); uid = light.uid; budBuild(c, o); const gs = priceItems(); return [totalOf(gs), gs.some(g => g[1].some(i => i.est))]; };
  try {
    const dv = {}, dl = {};
    for (const stone of stones) { const c0 = {form:forms[0], size:sizes[0], stone, slab:'', vases:0, lamp:0}, t0 = quote(c0)[0]; dv[stone] = quote(Object.assign({}, c0, {vases:1}))[0] - t0; dl[stone] = quote(Object.assign({}, c0, {lamp:1}))[0] - t0; }
    for (const form of forms) for (const size of sizes) for (const stone of stones) for (const slab of dbl ? [''] : ['', 'cover']) {
      const [t0, est] = quote({form, size, stone, slab, vases:0, lamp:0});
      for (const vases of dbl ? [0, 2] : [0, 1, 2]) for (const lamp of [0, 1]) out.push({form, size, stone, slab, vases, lamp, t:t0 + vases * dv[stone] + lamp * dl[stone], est});
      if (++n % 25 === 0) await new Promise(r => setTimeout(r, 0));
    }
  } finally { load(keepStr); uid = keepUid; sel = keepSel; }
  return out;
}
function budPick(all, B) {
  const ok = all.filter(c => c.t <= B), area = c => c.size[0] * c.size[1], extras = c => (c.slab ? 1 : 0) + (c.slab === 'cover' ? 0.5 : 0) + c.vases * 0.6 + c.lamp * 0.4;
  if (!ok.length) { const min = all.reduce((a, c) => c.t < a.t ? c : a); return {none:true, min}; }
  const best = (arr, key) => arr.reduce((a, c) => key(c) > key(a) ? c : a);
  const big = best(ok, c => area(c) * 1e7 + c.t);                                  // самая большая стела
  const maxA = Math.max(...ok.map(area)), U = c => 0.68 * Math.sqrt(area(c) / maxA) + 0.32 * ((c.slab === 'cover' ? 1 : c.slab ? 0.6 : 0) * 0.5 + c.vases / 2 * 0.35 + c.lamp * 0.15);
  const minH = (dbl => dbl ? 50 : 80)(isDbl(ok[0].form)), norm = ok.filter(c => c.size[1] >= minH), bal = best(norm.length ? norm : ok, c => U(c) * 1e6 + c.t / 1e3); // разумная стела + плита, вазы, лампадка
  const eco = (ok.filter(c => c.size[1] >= minH && c.vases >= 1).length ? ok.filter(c => c.size[1] >= minH && c.vases >= 1) : ok).reduce((a, c) => c.t < a.t ? c : a);
  const res = []; for (const [k, c] of [['Сбалансированный', bal], ['Больше памятник', big], ['Экономный', eco]]) if (!res.some(r => r[1] === c)) res.push([k, c]);
  return {res};
}
function budDesc(c) {
  const sl = {'':'без плиты', inner:'плита на цветнике (ступенькой)', cover:'плита на цветнике (ступенькой)'}[c.slab];
  return [`Стела ${fTitle(c.form)}, ${isDbl(c.form) ? c.size[0] + '×' + c.size[1] : c.size[1] + '×' + c.size[0]}×${c.size[2]} см`, `Камень: ${stoneName(c.stone)}`, `Тумба и ${isDbl(c.form) ? 'два цветника' : 'цветник'} по размеру`, sl[0].toUpperCase() + sl.slice(1), c.vases ? `Ваз на постаменте: ${c.vases}` : 'Без ваз', c.lamp ? 'Лампадка' : ''].filter(Boolean);
}
let budRes = null;
function openBudget() {
  const m = mon(); if (BUD.dbl === null) BUD.dbl = isDbl(m.form);
  if (!BUD.b) BUD.b = String(Math.round(totalOf(priceItems()) / 1000) * 1000);
  $('#budget').hidden = false; renderBudget();
}
function renderBudget(msg) {
  const m = mon(), cf = fTitle(m.form);
  $('#bDoc').innerHTML = `<h2>Подобрать под ваш бюджет</h2>
  <p class="hint">Введите сумму — подберём размер стелы, камень, плиту, вазы и лампадку так, чтобы уложиться. Надписи, портрет и оформление сохраняются и входят в цену. Установка не считается.</p>
  <div class="bgrid"><label class="f">Бюджет, ₽<input id="bSum" type="number" inputmode="numeric" min="0" step="1000" value="${esc(BUD.b)}"></label>
  <div class="seg" role="group" aria-label="Тип">${[[false, 'Одинарный'], [true, 'Двойной']].map(([v, n]) => `<button data-bdbl="${v}" class="${BUD.dbl === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
  <label class="chk"><input type="checkbox" id="bKF" ${BUD.keepForm ? 'checked' : ''}> Оставить форму стелы ${esc(cf)}${isDbl(m.form) !== BUD.dbl ? ' (не подходит к типу — подберём похожую)' : ''}</label>
  <label class="chk"><input type="checkbox" id="bKS" ${BUD.keepStone ? 'checked' : ''}> Оставить камень: ${esc(stoneName(S.stone))}</label>
  <label class="chk"><input type="checkbox" id="bTB" ${BUD.tb ? 'checked' : ''}> Добавить стол и лавку</label>
  <label class="chk"><input type="checkbox" id="bSite" ${BUD.keepSite ? 'checked' : ''}> Оставить ограду и покрытие участка как сейчас</label>
  <p><button class="btn pri" id="bGo">Подобрать</button></p><div id="bOut">${msg || ''}</div>`;
}
async function runBudget() {
  const B = Math.round(+($('#bSum').value || 0)); BUD.b = String(B || '');
  if (!B || B < 1000) { $('#bOut').innerHTML = '<p class="hint">Укажите сумму в рублях.</p>'; return; }
  Object.assign(BUD, {keepForm:$('#bKF').checked, keepStone:$('#bKS').checked, tb:$('#bTB').checked, keepSite:$('#bSite').checked});
  $('#bOut').innerHTML = '<p class="hint">Считаю варианты…</p>'; $('#bGo').disabled = true;
  const all = await budgetSearch(BUD); $('#bGo').disabled = false;
  const r = budPick(all, B); budRes = r;
  if (r.none) { $('#bOut').innerHTML = `<p>В ${rub(B)} при этих условиях не уложиться. Самый недорогой вариант — <b>${rub(r.min.t)}</b> (не хватает ${rub(r.min.t - B)}).</p><p class="hint">Попробуйте снять галочки «Оставить форму» или «Оставить камень», убрать стол и лавку или ограду.</p>${budCard('Минимальный', r.min, B, 0)}`; budRes = {res:[['Минимальный', r.min]]}; return; }
  $('#bOut').innerHTML = `<div class="bcards">${r.res.map(([k, c], i) => budCard(k, c, B, i)).join('')}</div>`;
}
function budCard(k, c, B, i) {
  return `<section class="bcard"><h3>${esc(k)}</h3><b class="bt">${c.est ? '≈ ' : ''}${rub(c.t)}</b><small>${c.t <= B ? 'остаётся ' + rub(B - c.t) : 'сверх бюджета на ' + rub(c.t - B)}</small>
  <ul>${budDesc(c).map(s => `<li>${esc(s)}</li>`).join('')}${BUD.tb ? '<li>Стол и лавка</li>' : ''}</ul><button class="btn pri" data-bapply="${i}">Применить</button></section>`;
}
function applyBudget(i) {
  const c = budRes && budRes.res[i] && budRes.res[i][1]; if (!c) return;
  budBuild(c, BUD); getImg(`forms/f${c.form}.webp`); sel = null; commit(); setView('p34'); $('#budget').hidden = true;
}

let photoFor = null;
function bindPane() {
  const pane = $('#pane'), props = $('#props');
  const onChange = e => {
    const el = e.target;
    if (el.dataset.cl) return;
    if (el.dataset.g) { applyGlobal(el.dataset.g, el); commit(); }
    else if (el.dataset.o) { const o = obj(el.dataset.o); if (o) { applyField(o, el.dataset.f, el); commit(); } }
    else if (el.dataset.d) { const d = dec(el.dataset.d); if (d) { applyDecal(d, el.dataset.df, el); commit(); } }
  };
  pane.addEventListener('change', onChange); props.addEventListener('change', onChange);
  pane.addEventListener('input', e => { const el = e.target; if (el.dataset.cl) { cl()[el.dataset.cl] = el.value; saveClient(); } });
  pane.addEventListener('dragover', e => { const d = e.target.closest && e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.add('on'); } });
  pane.addEventListener('dragleave', e => { const d = e.target.closest && e.target.closest('#drop'); if (d) d.classList.remove('on'); });
  pane.addEventListener('drop', e => { const d = e.target.closest && e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.remove('on'); addFiles([...e.dataTransfer.files]); } });
  pane.addEventListener('input', e => {
    const el = e.target; if (!el.dataset.d || el.dataset.df !== 'text') return;
    dec(el.dataset.d).text = el.value; if (fOpen) renderBoard(); scheduleCompose(); $('#total').textContent = rub(totalOf(priceItems()));
  });
  const onClick = e => {
    const b = e.target.closest('button,[data-pick],[data-dpick]'); if (!b) return; const ds = b.dataset;
    if (ds.side) { setSide(ds.side); return; }
    if (ds.plot) { const [w, d] = ds.plot.split('x').map(Number); S.plot = {w, d}; commit(); return; }
    if (ds.fadd !== undefined) { $('#fileIn').click(); return; }
    if (ds.fdel) { delFile(ds.fdel); return; }
    if (ds.report !== undefined) { openReport(); return; }
    if (ds.set !== undefined) { applySet(+ds.set, ds.sp); return; }
    if (ds.mform) { modCur = +ds.mi; S.cx = null; sel = null; setForm(ds.mform); setView('front'); return; }
    if (ds.mfl) { modF = ds.mfl; renderPane(); $('#pane').scrollTop = 0; return; }
    if (ds.mok !== undefined) { modMark(+ds.mok, 'ok'); return; }
    if (ds.mno !== undefined) { modMark(+ds.mno, 'no'); return; }
    if (ds.mcopy !== undefined) { modCopy(); return; }
    if (ds.form) { S.cx = null; setForm(ds.form); }
    else if (ds.ff) { formFilter = ds.ff; if (ds.ff !== 'frez') fzQuery = ''; renderPane(); }
    else if (ds.stone) { S.stone = ds.stone; commit(); }
    else if (ds.surf) { S.surface = ds.surf; commit(); }
    else if (ds.mplate) { S.mplate = ds.mplate; if (ds.mplate !== 'none') { S.plot.w = Math.max(S.plot.w, MP_W + 20); S.plot.d = Math.max(S.plot.d, MP_D + 25); } commit(); }
    else if (ds.podium !== undefined) { S.podium = +ds.podium; commit(); }
    else if (ds.fence) { S.fence.type = ds.fence; commit(); }
    else if (ds.ex) { const e = EX.find(x => x[0] === ds.ex); if (e) applyConfig(e[2]); }
    else if (ds.cx) applyComplex(ds.cx, +(ds.cxv || 0));
    else if (ds.cxdec !== undefined) { const m = mon(); S.decals = isDbl(m.form) ? doubleDecals(m) : defaultDecals(m); S.dl = {w:m.sw, h:m.sh, dbl:isDbl(m.form), form:m.form}; commit(); }
    else if (ds.preset) applyPreset(ds.preset);
    else if (ds.btype) { const m = mon(); if (ds.btype === 'none') m.baseOn = false; else { m.baseOn = true; m.btype = ds.btype; } commit(); }
    else if (ds.ftype) { if (ds.ftype === 'none') { S.objs = S.objs.filter(o => o.type !== 'flowerbed'); sel = null; commit(); } else if (firstFb()) { firstFb().ftype = ds.ftype; commit(); } else addObj('flowerbed', {ftype:ds.ftype}); }
    else if (ds.stype) { const sl = S.objs.find(o => o.type === 'slab'); if (isDeco(ds.stype)) { if (!firstFb()) S.objs.push({id:uid++, type:'flowerbed', ftype:'classic', fh:10, x:0, z:0, rot:0, w:60, l:108, auto:true, lenMode:'std', attach:true, fill:'grass', pol:false, stone:null}); else if (firstFb().fill === 'soil') firstFb().fill = 'grass'; } if (ds.stype === 'none') { S.objs = S.objs.filter(o => o.type !== 'slab'); sel = null; commit(); } else if (sl) { sl.stype = ds.stype; commit(); } else addObj('slab', {stype:ds.stype}); }
    else if (ds.smode) { const sl = S.objs.find(o => o.type === 'slab'); if (sl) { sl.mode = ds.smode; sl.auto = true; commit(); } else addObj('slab', {mode:ds.smode}); }
    else if (ds.add3) { const [t, k] = ds.add3.split(':'); addObj(t, k ? (t === 'arch' ? {kind:k} : {style:k}) : {}); }
    else if (ds.addd) addDecal(ds.addd);
    else if ('autoall' in ds) autoAll();
    else if ('center' in ds) centerComplex();
    else if (ds.pick) { sel = +ds.pick; renderProps(); updateSelLine(); }
    else if (ds.dpick) { dSel = +ds.dpick; if (!fOpen) openFacade(); else renderBoard(); renderPane(); }
    else if ('facade' in ds) openFacade();
    else if ('goform' in ds) { step = 0; renderPane(); }
    else if (ds.gostep !== undefined) { step = +ds.gostep; renderPane(); $('#pane').scrollTop = 0; if (fOpen) closeFacade(); }
    else if (ds.rot) { const o = obj(ds.rot); o.rot = (o.rot + 90) % 360; commit(); }
    else if (ds.dup) { const o = obj(ds.dup); const c = {...o, id:uid++, x:o.x + 15, z:o.z + 15}; S.objs.push(c); sel = c.id; commit(); }
    else if (ds.skreset) { const o = S.objs.find(q => q.id === +ds.skreset); if (o) { delete o.sk; const lm = normLen(String(o.l - FB_PL)); if (fbStd(lm)) { o.auto = true; o.lenMode = lm; } } commit(); }
    else if (ds.del) { S.objs = S.objs.filter(o => o.id !== +ds.del); sel = null; commit(); }
    else if ('desel' in ds) { sel = null; renderProps(); updateSelLine(); }
    else if (ds.ddel) { setDL(DL().filter(d => d.id !== +ds.ddel)); dSel = null; commit(); }
    else if (ds.ddup) { const d = dec(ds.ddup); const c = {...d, id:uid++, cx:d.cx + 3, cy:d.cy - 3}; DL().push(c); dSel = c.id; commit(); }
    else if (ds.dcenter) { dec(ds.dcenter).cx = mon().sw / 2; commit(); }
    else if (ds.photo) { photoFor = +ds.photo; $('#photoIn').click(); }
  };
  pane.addEventListener('click', onClick); props.addEventListener('click', onClick);
  pane.addEventListener('toggle', e => { if (e.target.id === 'exBox') exOpen = e.target.open; if (e.target.id === 'cxBox') cxOpen = e.target.open; if (e.target.id === 'setBox') setOpen = e.target.open; }, true);
  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) { step = +b.dataset.s; renderPane(); $('#pane').scrollTop = 0; } };
  $('#prev').onclick = () => { if (step > 0) { step--; renderPane(); $('#pane').scrollTop = 0; } };
  $('#next').onclick = () => { if (step < SMETA_STEP) { step++; renderPane(); $('#pane').scrollTop = 0; if (step === FACADE_STEP) openFacade(); else if (fOpen) closeFacade(); } else openReq(); };
  $$('#facade [data-add]').forEach(b => b.onclick = () => addDecal(b.dataset.add));
  $('#fside').onclick = e => { const b = e.target.closest('[data-side]'); if (b) setSide(b.dataset.side); };
  $('#fClose').onclick = closeFacade;
}
$('#photoIn').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), s = Math.min(1, 900 / Math.max(im.width, im.height)); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const d = dec(photoFor); if (d) { d.src = c.toDataURL('image/jpeg', 0.85); commit(); } }; im.src = rd.result; };
  rd.readAsDataURL(f);
});


/* ---------------- client data, notes, files ---------------- */
const LOGO_SVG = '<svg class="logo" role="img" aria-label="Сонет" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 126 56"><path fill="#ad383c" fill-rule="evenodd" d="M106.65 21.36 L106.25 21.59 L106.03 21.85 L105.70 23.05 L105.80 24.25 L105.80 31.55 L105.70 32.25 L105.70 35.95 L105.86 36.75 L105.97 36.91 L106.25 37.06 L106.75 36.95 L107.25 36.55 L109.84 33.95 L110.66 32.75 L110.70 24.05 L110.95 23.05 L111.26 22.67 L111.65 22.40 L112.65 22.30 L112.95 22.38 L113.35 22.65 L113.81 23.35 L113.90 23.85 L113.90 53.95 L114.16 54.53 L114.75 54.86 L116.35 54.90 L117.15 54.74 L117.63 54.43 L117.80 53.85 L117.80 24.15 L117.96 23.35 L118.39 22.61 L119.15 22.24 L120.05 22.39 L120.61 22.75 L120.84 23.15 L120.99 23.85 L120.90 25.15 L120.90 27.65 L121.07 28.75 L121.55 29.55 L124.75 32.85 L125.25 33.25 L125.78 33.36 L125.90 33.15 L125.90 21.45 L125.75 21.30 L106.97 21.30 Z M92.84 21.30 L91.85 21.61 L91.05 22.25 L89.69 23.65 L89.32 24.55 L88.46 26.15 L88.22 27.75 L87.36 29.35 L87.30 29.75 L87.31 42.35 L87.57 43.35 L88.25 44.35 L88.38 44.75 L88.41 49.95 L89.22 51.45 L89.79 52.75 L90.25 53.23 L90.85 53.62 L91.65 53.86 L92.85 54.06 L94.25 54.81 L94.75 54.90 L96.15 54.89 L97.05 54.67 L98.25 53.99 L99.75 53.79 L100.15 53.62 L100.75 53.15 L103.33 50.55 L103.60 49.55 L103.54 44.65 L103.31 44.25 L103.05 44.03 L101.95 43.81 L99.95 43.82 L99.25 44.00 L98.86 44.27 L98.60 44.85 L98.60 49.75 L98.53 50.05 L98.05 50.85 L96.45 52.41 L95.75 52.79 L95.05 52.71 L94.35 52.31 L93.79 51.75 L93.22 50.45 L92.41 48.95 L92.34 40.85 L92.55 40.15 L93.16 39.37 L95.25 38.19 L97.75 35.94 L99.65 34.91 L102.85 31.75 L103.26 31.25 L103.51 30.75 L103.60 30.25 L103.59 24.45 L103.38 23.75 L102.75 23.09 L101.95 22.52 L101.15 22.23 L99.95 21.56 L98.75 21.30 Z M96.25 23.74 L96.75 24.05 L97.26 24.65 L97.68 25.65 L98.54 27.25 L98.60 27.65 L98.54 31.75 L98.15 32.45 L95.55 35.04 L94.45 35.72 L93.35 36.14 L93.05 36.16 L92.51 35.81 L92.31 35.25 L92.40 33.95 L92.40 30.25 L92.30 29.05 L92.46 28.25 L93.62 25.85 L93.97 25.35 L95.45 23.91 L95.68 23.80 Z M70.85 21.40 L70.32 21.85 L70.10 22.65 L70.10 53.95 L70.18 54.25 L70.65 54.75 L71.25 54.90 L73.95 54.88 L74.55 54.67 L74.94 54.25 L75.04 38.55 L75.26 38.15 L75.75 37.72 L76.55 37.42 L79.05 36.08 L79.55 35.94 L80.01 36.26 L80.28 36.95 L80.20 37.55 L80.20 53.65 L80.26 54.05 L80.66 54.61 L81.25 54.86 L84.05 54.90 L84.35 54.83 L84.94 54.43 L85.20 53.85 L85.20 22.95 L85.00 22.05 L84.55 21.52 L83.75 21.30 L82.05 21.30 L81.15 21.41 L80.76 21.59 L80.51 21.85 L80.20 22.55 L80.16 31.65 L79.74 32.45 L78.75 33.29 L76.15 34.57 L75.75 34.47 L75.37 34.24 L75.10 33.85 L75.01 33.45 L75.00 22.45 L74.93 22.15 L74.44 21.51 L73.75 21.32 L71.24 21.30 Z M61.15 1.75 L60.45 1.23 L59.46 0.82 L58.86 0.11 L58.54 0.01 L43.74 0.00 L43.45 0.55 L43.05 0.84 L42.35 0.99 L40.65 1.04 L39.75 1.42 L39.15 1.80 L38.55 1.96 L36.55 2.06 L34.85 2.87 L33.25 3.19 L31.55 3.99 L30.65 4.10 L29.25 3.99 L27.85 3.26 L26.75 3.01 L25.15 2.96 L23.75 2.17 L23.15 2.01 L14.55 2.00 L13.65 2.20 L12.65 2.88 L11.65 3.20 L10.65 3.88 L9.55 4.25 L8.85 4.77 L6.46 7.15 L6.23 7.55 L5.81 8.75 L4.66 9.95 L4.22 10.55 L3.90 11.55 L3.35 12.35 L2.85 13.65 L2.22 14.55 L1.90 15.55 L1.19 16.85 L1.01 17.65 L1.00 19.05 L0.90 19.55 L0.63 19.94 L0.12 20.31 L0.01 20.56 L0.04 26.21 L0.17 26.42 L0.61 26.75 L0.80 27.05 L1.04 28.35 L1.31 29.15 L2.55 30.54 L3.25 30.96 L3.45 30.94 L3.73 30.73 L3.90 30.15 L3.92 17.45 L4.18 16.55 L4.68 15.75 L5.18 14.55 L5.68 13.75 L6.36 12.25 L9.75 8.85 L10.55 8.21 L11.55 7.85 L12.65 7.13 L14.55 6.84 L16.05 6.06 L16.45 6.00 L19.35 6.06 L20.55 6.72 L21.45 7.08 L21.83 7.37 L21.90 7.65 L21.64 8.25 L20.55 9.34 L19.75 9.95 L18.65 10.43 L18.15 10.77 L12.07 16.75 L11.48 17.55 L10.59 19.25 L9.59 20.35 L8.61 22.25 L7.31 23.75 L6.18 26.15 L5.91 27.85 L5.28 28.95 L5.04 29.75 L4.94 31.75 L4.28 32.95 L4.02 33.85 L4.00 42.15 L4.18 43.25 L4.94 44.45 L5.19 46.25 L5.95 47.45 L6.23 48.35 L6.46 48.75 L11.25 53.51 L12.15 53.88 L13.75 54.74 L15.35 54.97 L15.85 55.29 L16.10 55.73 L16.29 55.86 L29.14 55.89 L29.39 55.78 L29.76 55.27 L30.15 55.00 L31.75 54.76 L33.05 54.06 L34.25 53.86 L35.05 53.62 L35.55 53.31 L36.95 52.08 L37.85 51.72 L39.05 51.03 L40.45 50.41 L42.25 48.75 L43.35 47.59 L44.15 47.03 L45.35 46.49 L46.05 45.94 L47.05 44.95 L47.53 44.15 L47.94 43.15 L49.19 41.75 L50.01 40.25 L50.35 39.92 L50.95 39.73 L51.55 40.05 L51.86 40.55 L51.91 45.85 L52.05 46.35 L52.62 47.15 L52.86 47.75 L52.96 50.15 L53.49 50.95 L54.66 52.25 L55.31 53.61 L55.56 53.80 L56.55 54.12 L57.45 54.75 L57.75 54.86 L60.55 54.90 L61.45 54.70 L62.45 54.03 L63.45 53.70 L63.85 53.43 L64.68 52.45 L64.97 51.65 L65.68 50.45 L65.97 49.65 L66.68 48.45 L66.86 47.95 L66.92 42.95 L67.10 42.25 L67.74 41.25 L67.99 39.75 L67.90 38.85 L67.90 35.15 L68.00 34.35 L67.82 33.25 L67.12 32.05 L66.94 31.55 L66.88 27.35 L66.72 26.85 L66.09 25.75 L65.71 23.85 L65.35 23.25 L63.95 21.86 L63.35 21.46 L62.55 21.30 L56.05 21.30 L55.75 21.38 L54.95 21.85 L54.22 22.65 L53.92 23.45 L53.22 24.65 L52.67 25.95 L52.17 26.75 L51.69 28.85 L51.25 29.31 L50.25 29.89 L49.97 30.25 L49.81 30.85 L49.90 31.85 L49.79 32.75 L48.94 34.35 L48.67 36.05 L48.12 36.95 L47.62 38.15 L46.88 39.45 L46.52 40.35 L45.14 41.95 L44.34 43.65 L41.65 46.34 L39.85 47.21 L38.35 48.52 L36.05 49.67 L34.05 50.09 L32.65 50.84 L30.25 51.04 L28.65 51.84 L27.65 51.97 L27.05 51.90 L23.35 51.90 L21.65 51.13 L20.95 50.94 L19.35 50.90 L18.85 50.81 L17.35 49.97 L16.55 49.67 L15.35 48.97 L14.55 48.67 L13.85 48.15 L11.76 46.05 L11.32 45.45 L10.82 44.25 L10.04 42.85 L9.96 40.65 L9.77 40.15 L9.23 39.25 L9.00 38.25 L9.02 35.55 L9.18 35.05 L9.77 34.05 L9.96 33.35 L10.04 30.35 L10.82 28.95 L11.32 27.75 L11.87 26.85 L12.09 25.25 L13.43 22.55 L14.85 20.85 L16.33 17.75 L16.97 16.85 L23.45 10.49 L26.05 9.18 L26.35 9.14 L26.95 9.30 L28.05 9.93 L28.75 10.18 L29.55 10.68 L30.75 11.18 L31.55 11.68 L32.75 12.18 L34.05 12.93 L35.65 13.16 L37.15 13.94 L37.75 14.08 L38.55 14.11 L38.94 14.29 L39.19 14.75 L39.09 15.25 L36.16 18.25 L34.80 20.75 L34.60 21.65 L34.64 23.55 L35.15 24.45 L36.25 25.53 L37.35 26.26 L38.35 26.40 L41.65 26.40 L42.75 26.26 L43.35 26.10 L43.95 25.73 L47.45 24.05 L48.55 23.35 L49.65 22.88 L51.35 21.44 L52.75 20.79 L54.75 18.89 L55.45 18.38 L56.45 17.98 L57.05 17.54 L59.65 14.95 L60.44 14.05 L61.24 12.35 L62.33 11.15 L62.72 10.55 L62.88 10.05 L62.99 8.85 L63.78 7.45 L63.90 7.05 L63.89 6.05 L63.81 5.65 L63.61 5.25 L63.08 4.55 L62.67 3.35 Z M59.95 23.33 L60.34 23.48 L60.72 23.86 L61.25 25.05 L61.83 26.05 L61.98 26.55 L62.06 27.65 L62.72 28.85 L62.98 29.75 L63.00 43.25 L62.77 44.25 L62.22 45.15 L62.04 45.65 L61.99 48.55 L61.80 49.35 L61.20 50.25 L60.97 51.05 L60.61 51.75 L59.95 52.39 L59.46 52.56 L59.29 52.49 L59.03 52.15 L58.75 51.45 L58.08 50.45 L57.67 49.25 L57.19 48.65 L56.99 48.25 L56.80 47.35 L56.86 44.95 L56.62 44.15 L56.09 43.45 L55.91 43.05 L55.80 42.15 L55.80 30.85 L55.97 30.15 L56.84 28.55 L56.90 27.65 L56.83 27.05 L56.91 26.35 L57.22 25.65 L58.85 23.87 L59.45 23.48 Z M59.25 4.85 L59.78 5.55 L59.99 6.25 L59.99 9.75 L59.67 10.85 L51.95 18.74 L50.35 19.48 L48.75 20.86 L47.45 21.45 L46.55 22.08 L46.05 22.26 L44.65 22.44 L42.95 23.24 L42.25 23.39 L40.95 23.36 L40.35 23.21 L39.65 22.88 L39.07 22.35 L38.80 21.95 L38.62 21.25 L38.66 20.95 L38.89 20.55 L46.85 12.55 L47.12 12.15 L47.26 11.66 L46.94 11.28 L45.25 10.36 L44.15 10.11 L42.75 10.10 L42.25 10.00 L41.65 9.62 L40.25 9.00 L38.75 8.18 L38.05 7.93 L36.75 7.18 L36.15 6.95 L35.79 6.64 L35.54 6.05 L35.58 5.75 L35.85 5.39 L36.55 5.01 L37.25 4.93 L37.75 4.97 L39.15 4.74 L40.55 4.01 L41.25 3.92 L41.85 4.00 L45.45 3.96 L46.45 3.70 L47.45 3.06 L48.35 2.90 L53.25 2.90 L54.15 3.01 L54.55 3.19 L55.15 3.67 L55.55 3.84 L56.25 3.99 L58.25 4.04 L58.65 4.26 Z"/></svg>';
const COMPANY = {name:'Сонет Жалю', sub:'Мастерская гранитных памятников · ИП Калиниченко А.А.', phone:'+7 (949) 863-59-49', addr:'г. Донецк, ул. Светлого пути, 1', site:'sonetjalu.ru', hours:'Пн–Пт 8:00–17:00, Сб 8:00–13:00',
  terms:['Предоплата 50%, остаток — после фотоотчёта о готовом памятнике.', 'Гарантия на памятник — бессрочная, на установку — 5 лет.', 'Установка, доставка, фундамент и демонтаж старого памятника считаются после замера участка.']};
const cl = () => S.client || (S.client = {});
const CL_F = [['name', 'Имя', 'text'], ['phone', 'Телефон', 'tel'], ['contact', 'Telegram / e-mail', 'text'], ['place', 'Кладбище, участок', 'text'], ['date', 'Желаемый срок', 'text']];
let FILES = [], fdb = null, fileWarn = '';
const MAX_FILE = 25 * 1024 * 1024;
function idb() { return fdb || (fdb = new Promise((ok, no) => { try { const r = indexedDB.open('pamyatnik-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f', {keyPath:'id'}); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } })); }
async function idbDo(mode, fn) { try { const db = await idb(); return await new Promise((ok, no) => { const tx = db.transaction('f', mode), st = tx.objectStore('f'), r = fn(st); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => no(tx.error); }); } catch (e) { return null; } }
async function loadFiles() { const all = await idbDo('readonly', st => st.getAll()); FILES = (all || []).sort((a, b) => a.at - b.at).map(f => Object.assign(f, {url:URL.createObjectURL(f.blob)})); if (step === SMETA_STEP) renderPane(); }
async function addFiles(list) {
  const skip = [];
  for (const f of list) {
    if (f.size > MAX_FILE) { skip.push(f.name); continue; }
    const rec = {id:'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name:f.name, type:f.type || '', size:f.size, at:Date.now(), blob:f};
    await idbDo('readwrite', st => st.put(rec)); rec.url = URL.createObjectURL(f); FILES.push(rec);
  }
  fileWarn = skip.length ? 'Не добавлены (больше 25 МБ): ' + skip.join(', ') : ''; renderPane();
}
async function delFile(id) { const f = FILES.find(x => x.id === id); if (f) URL.revokeObjectURL(f.url); FILES = FILES.filter(x => x.id !== id); await idbDo('readwrite', st => st.delete(id)); renderPane(); }
const isImg = f => /^image\//.test(f.type);
const fSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' МБ' : Math.max(1, Math.round(b / 1024)) + ' КБ';
const fExt = n => (n.split('.').pop() || '').slice(0, 4).toUpperCase();
function clientPane() {
  const c = cl();
  return `<h2>Данные клиента и пожелания</h2>
    <div class="row2">${CL_F.map(([k, l, t]) => `<label class="f">${l}<input type="${t === 'tel' ? 'tel' : 'text'}" data-cl="${k}" value="${esc(c[k] || '')}"></label>`).join('')}</div>
    <label class="f">Пожелания клиента<textarea data-cl="wish" placeholder="Что важно: надпись, эпитафия, фото, цвет камня, сроки, бюджет…">${esc(c.wish || '')}</textarea></label>
    <label class="f">Примечания к смете<textarea data-cl="note" placeholder="Уточнения по размерам, установке, демонтажу старого памятника…">${esc(c.note || '')}</textarea></label>
    <h3>Файлы клиента</h3><p class="hint" style="margin-top:-4px">Фото участка и старого памятника, портреты, эскизы, документы — до 25 МБ каждый. Хранятся в этом браузере и попадают в отчёт.</p>
    ${fileWarn ? `<p class="hint" style="color:#b0412e">${esc(fileWarn)}</p>` : ''}<div class="files">${FILES.map(f => `<div class="fi" title="${esc(f.name)}">${isImg(f) ? `<img src="${f.url}" alt="">` : `<div class="doc">${esc(fExt(f.name) || 'ФАЙЛ')}</div>`}<span>${esc(f.name.length > 28 ? f.name.slice(0, 25) + '…' : f.name)} · ${fSize(f.size)}</span><button data-fdel="${f.id}" aria-label="Удалить файл">×</button></div>`).join('')}</div>
    <div class="drop" id="drop">Перетащите файлы сюда или <button class="btn sm" data-fadd>Прикрепить файлы</button></div>
    <button class="btn pri" data-report style="width:100%;margin-top:16px">Сформировать отчёт для клиента</button>`;
}
function syncClientInputs() { for (const [k, id] of [['name', '#rName'], ['phone', '#rPhone'], ['wish', '#rCom']]) { const e = $(id); if (e) e.value = cl()[k] || ''; } }
function saveClient() { cur = snapshot(); save(); }

/* ---------------- report ---------------- */
function shot(v, w = 1400, hh = 900, only) {
  noShift();
  const was = sel, cp = cam.position.clone(), ct = ctl.target.clone(), sz = R.getSize(new THREE.Vector2()), pr = R.getPixelRatio(), asp = cam.aspect;
  sel = null; updateSelLine(); tween = null;
  R.setPixelRatio(1); R.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix();
  const off = []; if (only) { objRoot.children.forEach(g => { const o = obj(g.userData.oid); if (g.visible && o && ['bench', 'table', 'thuja'].includes(o.type)) { g.visible = false; off.push(g); } }); plotRoot.children.forEach(g => { if (g.userData.fence && g.visible) { g.visible = false; off.push(g); } }); }
  setView(v, true); cam.lookAt(ctl.target); R.render(scene, cam); off.forEach(g => { g.visible = true; });
  const url = R.domElement.toDataURL('image/jpeg', 0.9);
  R.setPixelRatio(pr); R.setSize(sz.x, sz.y, false); cam.aspect = asp; cam.updateProjectionMatrix();
  cam.position.copy(cp); ctl.target.copy(ct); cam.lookAt(ct); sel = was; updateSelLine(); R.render(scene, cam);
  return url;
}
function faceShot() { try { const m = mon(), w = 520, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * FC.height / FC.width); const x = c.getContext('2d'), W = c.width, H = c.height; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  const sh = SH[m.form] || {}, P0 = sh.parts || (sh.pts ? [sh.pts] : []); if (P0.length) { x.beginPath(); for (const p of P0) { p.forEach(([a, b], i) => i ? x.lineTo(a * W, H - b * H) : x.moveTo(a * W, H - b * H)); x.closePath(); } x.clip(); }
  x.drawImage(FC, 0, 0, W, H); return c.toDataURL('image/jpeg', 0.92); } catch (e) { return ''; } }
const toDataURL = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(''); r.readAsDataURL(blob); });
async function imgURL(src, max = 420) { try { const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }); const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL(/\.(png|webp)$/.test(src) ? 'image/png' : 'image/jpeg', 0.88); } catch (e) { return ''; } }
const uniqN = a => [...new Set(a)].map(t => { const n = a.filter(x => x === t).length; return n > 1 ? `${n} шт. — ${t}` : t; }).join('; ');
function objLabel(o) { return o.type === 'monument' ? (NM(o.form) ? nmTitle(o.form) : FZ(o.form) ? 'Фрезерная стела ' + fzName(o.form) : `Стела №${o.form}`) : o.type === 'arch' ? archName(o) : (objItems(o)[0] ? objItems(o)[0].n : TYPE_NAMES[o.type]); }
async function buildReport() {
  const m = mon(), c = cl(), gs = priceItems(), tot = totalOf(gs), anyEst = gs.some(g => g[1].some(i => i.est)), now = new Date();
  const fmt = now.toLocaleDateString('ru-RU', {day:'2-digit', month:'long', year:'numeric'}), num = [now.getFullYear() % 100, now.getMonth() + 1, now.getDate()].map(x => String(x).padStart(2, '0')).join('') + '-' + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
  const vOn = $('#views button.on'), s34 = shot('cx', 1080, 840, true), sF = shot('p34', 840, 840), sT = shot('top', 840, 840), face = faceShot(); $$('#views button').forEach(b => b.classList.toggle('on', b === vOn));
  const st = id => stoneOf(id), sn = k => (SURF.find(x => x[0] === k) || [k, k || ''])[1];
  const f = monFoot(m), fb = firstFb(), sl = S.objs.find(o => o.type === 'slab');
  const kv = [
    ...(cxCur() ? [['Комплекс', `${cxCur().C.name}, ${cxCur().V.lab}`]] : []),
    ['Стела', `${(SH[m.form] || {}).cxo ? (SH[m.form].parts && SH[m.form].parts.length > 1 ? 'две стелы по форме комплекса, вместе' : 'по форме комплекса') : isCross(m.form) ? crossName(m.form) : FZ(m.form) ? 'фрезерная ' + fzName(m.form).replace(/^ЧПУ\s*/, '') : (/^\d/.test(m.form) ? 'модель ' : '') + fTitle(m.form)}, ${m.sh}×${m.sw}×${m.st} см${m.polS ? ', полировка фасок' : ''}`],
    ['Камень стелы', `${st(m.stS || S.stone).n} (${st(m.stS || S.stone).c})`],
    ['Тумба', m.baseOn ? `${tOf(BASE_T, m.btype)[1]}, ${m.bl}×${m.bw}×${m.bh} см, ${st(m.stB || S.stone).n.toLowerCase()}` : 'без тумбы'],
    ['Цветник', fb ? uniqN(S.objs.filter(o => o.type === 'flowerbed').map(o => `${tOf(FB_T, o.ftype)[1].toLowerCase()} ${fbDim(o)}, ${st(o.stone || S.stone).n.toLowerCase()}, ${sn(o.fill).toLowerCase()}`)) : 'нет'],
    ['Надгробие', sl ? uniqN(S.objs.filter(o => o.type === 'slab').map(q => `${isDeco(q.stype) ? DECO[q.stype].toLowerCase() : tOf(SLAB_T, q.stype)[1].toLowerCase()}, ${q.l}×${q.w}×${q.t} см, ${st(q.stone || S.stone).n.toLowerCase()}`)) : 'нет'],
    ...(S.objs.some(isPart) ? [['Детали', S.objs.filter(isPart).map(o => `${o.pn.toLowerCase()} ${o.pd}, ${st(o.stone || S.stone).n.toLowerCase()}`).join('; ')]] : []),
    ['Основной камень', `${stone().n} (${stone().c})`],
    ['Участок', `${S.plot.w}×${S.plot.d} см${S.podium ? `, цоколь ${S.podium} см` : ''}${S.mplate && S.mplate !== 'none' ? ', на установочных плитах 130×195' : ', на земле'}, покрытие: ${sn(S.surface).toLowerCase()}`],
    ['Ограда', S.fence.on ? `${(FENCE_T.find(t => t[0] === (S.fence.type || 'posts')) || [0, 'столбики'])[1]}` : 'нет']
  ];
  const texts = S.decals.filter(d => d.kind === 'text'), ports = S.decals.filter(d => d.kind === 'portrait'), gfx = S.decals.filter(d => d.kind === 'gfx');
  const BK = S.back || [], bTexts = BK.filter(d => d.kind === 'text'), bPorts = BK.filter(d => d.kind === 'portrait'), bGfx = BK.filter(d => d.kind === 'gfx');
  const bGfxImgs = await Promise.all(bGfx.map(d => imgURL(`gfx/${d.cat}${d.n}.webp`, 260))), bPortImgs = await Promise.all(bPorts.map(d => d.src ? imgURL(d.src) : Promise.resolve('')));
  let backImg = ''; if (BK.length) { try { compose(); const w = 520, cc = document.createElement('canvas'); cc.width = w; cc.height = Math.round(w * FCB.height / FCB.width); cc.getContext('2d').drawImage(FCB, 0, 0, cc.width, cc.height); backImg = cc.toDataURL('image/jpeg', 0.9); } catch (e) {} }
  const portImgs = await Promise.all(ports.map(d => d.src ? imgURL(d.src) : Promise.resolve('')));
  const gfxImgs = await Promise.all(gfx.map(d => imgURL(`gfx/${d.cat}${d.n}.webp`, 260)));
  const fileImgs = await Promise.all(FILES.map(f => isImg(f) ? imgURL(f.url, 700) : Promise.resolve('')));
  const notes = S.objs.filter(o => o.note && o.note.trim());
  const sec = (t, b) => b ? `<h2>${t}</h2>${b}` : '';
  const html = `<div class="co"><div>${LOGO_SVG}<div class="cosub">${esc(COMPANY.sub)}</div></div><div style="text-align:right">${esc(COMPANY.phone)}<br>${esc(COMPANY.addr)}<br>${esc(COMPANY.site)} · ${esc(COMPANY.hours)}</div></div>
  <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px"><h1 style="font-size:26px">Проект памятника № ${num}</h1><span class="small">${fmt}</span></div>
  <div class="two"><div>${sec('Клиент', `<dl class="kv">${CL_F.filter(([k]) => c[k]).map(([k, l]) => `<dt>${l}</dt><dd>${esc(c[k])}</dd>`).join('') || '<dt>—</dt><dd>данные клиента не заполнены</dd>'}</dl>`)}</div><div>${sec('Состав комплекса', `<dl class="kv">${kv.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`)}</div></div>
  <h2>Эскиз</h2><div class="shots sk"><img src="${s34}" alt="Общий вид"><img src="${sF}" alt="Участок"><img src="${sT}" alt="Вид сверху"></div>
  <p class="small">Комплекс, участок целиком и вид сверху. Цвет и рисунок камня на эскизе могут отличаться от натурального.</p>
  ${sec('Оформление стелы', `<div class="shots" style="grid-template-columns:1fr 1.4fr"><div>${face ? `<img class="face" src="${face}" alt="Фасад стелы">` : ''}</div><div>
    ${texts.length ? `<p><b>Надписи</b></p>${texts.map(d => `<div class="txt" style="margin-bottom:6px">${esc(d.text)}</div><p class="small" style="margin:0 0 8px">${d.cut ? 'резные буквы' : 'гравировка'}, шрифт ${esc(d.font)}, высота букв ≈ ${d.fs} см</p>`).join('')}` : ''}
    ${ports.length ? `<p><b>Портреты: ${ports.length}</b> — ${[...new Set(ports.map(d => PT_NAMES[d.pt].toLowerCase()))].join(', ')}</p>` : ''}${gfx.length ? `<p><b>Графика: ${gfx.length}</b> — ${gfx.map(d => `${esc((CAT_NAMES[d.cat] || '').toLowerCase())} ${gfxNo(d)}`).join(', ')}</p>` : ''}
    ${ports.length || gfx.length ? `<div class="imgs">${portImgs.map((u, i) => u ? `<figure><img src="${u}" alt=""><figcaption>Фото ${i + 1}</figcaption></figure>` : `<figure><div class="small">Фото не загружено</div></figure>`).join('')}${gfx.map((d, i) => `<figure class="gfxr">${gfxImgs[i] ? `<img src="${gfxImgs[i]}" alt="">` : ''}<figcaption>${esc(CAT_NAMES[d.cat] || '')} ${gfxNo(d)}</figcaption></figure>`).join('')}</div>` : ''}
    ${!texts.length && !ports.length && !gfx.length ? '<p class="small">Оформление не выбрано.</p>' : ''}</div></div>`)}
  ${BK.length ? `<h2>Тыльная сторона стелы</h2><div class="shots" style="grid-template-columns:1fr 1.4fr"><div>${backImg ? `<img class="face" src="${backImg}" alt="Тыльная сторона">` : ''}</div><div>
    ${bTexts.length ? `<p><b>Надписи</b></p>${bTexts.map(d => `<div class="txt" style="margin-bottom:6px">${esc(d.text)}</div><p class="small" style="margin:0 0 8px">${d.cut ? 'резные буквы' : 'гравировка'}, шрифт ${esc(d.font)}, высота букв ≈ ${d.fs} см</p>`).join('')}` : ''}
    ${bPorts.length ? `<p><b>Портреты: ${bPorts.length}</b></p><div class="imgs">${bPortImgs.map((u, i) => u ? `<figure><img src="${u}" alt=""><figcaption>Фото ${i + 1}</figcaption></figure>` : '<figure><div class="small">Фото не загружено</div></figure>').join('')}</div>` : ''}
    ${bGfx.length ? `<p><b>Графика: ${bGfx.length}</b></p><div class="imgs gfxr">${bGfx.map((d, i) => `<figure>${bGfxImgs[i] ? `<img src="${bGfxImgs[i]}" alt="">` : ''}<figcaption>${esc(CAT_NAMES[d.cat] || '')} ${gfxNo(d)}</figcaption></figure>`).join('')}</div>` : ''}</div></div>` : ''}
  <h2>Смета</h2><p class="small noprint">Менеджер может поправить любую цену прямо здесь и добавить свою позицию в любой раздел — всё сразу пересчитается и попадёт в печать.</p><table class="rest"><tbody>${gs.map(([g, a]) => `<tr class="g"><td colspan="2">${esc(g)}</td></tr>` + a.map(i => `<tr${i.ovr ? ' class="ovr"' : ''}><td>${i.xid != null ? `<input class="rin rn" data-xn="${i.xid}" value="${esc(i.n)}" aria-label="Название позиции">` : esc(cleanN(i.n))}</td><td class="p">${i.disc ? rub(i.p) : `${i.est && i.p ? '≈ ' : ''}<input class="rin rp" type="number" min="0" step="100" ${i.xid != null ? `data-xp="${i.xid}"` : `data-ovr="${esc(i.n)}"`} value="${Math.round(i.p)}" aria-label="Цена"><span class="noprint"> ₽</span><span class="pv">${i.p ? rub(i.p) : 'уточняется'}</span>`}${i.ovr ? ` <button class="lnk noprint" data-ovrx="${esc(i.n)}" title="Вернуть цену по прайсу">↺</button>` : ''}${i.xid != null ? ` <button class="lnk noprint" data-xdel="${i.xid}" title="Удалить">✕</button>` : ''}</td></tr>`).join('') + (g === 'Скидка' ? '' : `<tr class="noprint"><td colspan="2"><button class="lnk" data-xadd="${esc(g)}">+ позиция в «${esc(g)}»</button></td></tr>`)).join('')}</tbody>
  <tfoot><tr><td>Итого без установки</td><td class="p">${anyEst ? '≈ ' : ''}${rub(tot)}</td></tr></tfoot></table>
  <p class="small">Цены по прайсу мастерской. ${anyEst ? '«≈» — ориентировочная цена: нестандартный размер, форма или камень, уточняется у менеджера. ' : ''}Установка, доставка, фундамент и демонтаж в смету не входят.</p>
  ${sec('Пожелания клиента', c.wish ? `<div class="txt">${esc(c.wish)}</div>` : '')}
  ${sec('Примечания', (c.note ? `<div class="txt">${esc(c.note)}</div>` : '') + (notes.length ? `<table style="margin-top:8px">${notes.map(o => `<tr><td style="width:34%"><b>${esc(objLabel(o))}</b></td><td>${esc(o.note)}</td></tr>`).join('')}</table>` : ''))}
  ${sec('Файлы клиента', FILES.length ? `<div class="imgs">${FILES.map((f, i) => `<figure>${fileImgs[i] ? `<img src="${fileImgs[i]}" alt="">` : `<div class="txt" style="aspect-ratio:1;display:grid;place-items:center">${esc(fExt(f.name))}</div>`}<figcaption>${esc(f.name)} · ${fSize(f.size)}</figcaption></figure>`).join('')}</div>${FILES.some(f => !isImg(f)) ? '<p class="small">Документы (не картинки) перечислены по названию — оригиналы передаются вместе с заявкой.</p>' : ''}` : '')}
  <h2>Условия</h2><ul>${COMPANY.terms.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
  <div class="sign"><div>Заказчик</div><div>Менеджер «${esc(COMPANY.name)}»</div></div>`;
  return {html, num};
}
let repNum = '';
function shotEx(w, hh) { // close 3/4 view of the complex, like the catalog renders
  noShift();
  const was = sel, cp = cam.position.clone(), ct = ctl.target.clone(), sz = R.getSize(new THREE.Vector2()), pr = R.getPixelRatio(), asp = cam.aspect;
  sel = null; updateSelLine(); tween = null;
  const m = mon(), xs = [], zs = []; let top = 100; for (const o of S.objs) { const e = ext(o); if (o.type === 'thuja' || o.type === 'bench' || o.type === 'table') continue; xs.push(e.x0, e.x1); zs.push(e.z0, e.z1); top = Math.max(top, size(o).h + (S.podium || 0)); }
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), top);
  R.setPixelRatio(1); R.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix();
  const tg = new THREE.Vector3(cx, top * 0.5, cz), d = (span * 0.62 + 40) / Math.tan(cam.fov * Math.PI / 360); cam.position.set(cx + d * 0.5, top * 0.5 + d * 0.38, cz + d * 0.78); cam.lookAt(tg); R.render(scene, cam);
  const url = R.domElement.toDataURL('image/jpeg', 0.88);
  R.setPixelRatio(pr); R.setSize(sz.x, sz.y, false); cam.aspect = asp; cam.updateProjectionMatrix(); cam.position.copy(cp); ctl.target.copy(ct); cam.lookAt(ct); sel = was; updateSelLine(); R.render(scene, cam);
  return url;
}
// service view: every catalog example next to the model it builds (Ctrl+Shift+E)
async function compareExamples(only) {
  const keep = cur, hu = H.u.slice(), hr = H.r.slice(), list = only ? EX.filter(e => only.includes(e[0])) : EX, out = [];
  $('#rDoc').innerHTML = '<p>Собираю примеры…</p>'; $('#report').hidden = false;
  for (const [k, n, c] of list) {
    applyConfig(c); await new Promise(r => setTimeout(r, 350)); compose(); await new Promise(r => setTimeout(r, 120)); compose();
    out.push([k, n, shotEx(640, 480)]);
  }
  cur = keep; load(keep); H.u = hu; H.r = hr; save(); refresh(); setView('p34', true);
  $('#rDoc').style.maxWidth = 'none'; $('#rDoc').style.padding = '8px';
  $('#rDoc').innerHTML = `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:4px">${out.map(([k, n, u]) => `<div style="position:relative"><img src="parts/${k}.webp" style="width:100%;height:190px;object-fit:contain;background:#fff;border:1px solid #ccc;display:block"><b style="position:absolute;left:4px;top:2px;font:700 13px system-ui;color:#c00">${k}</b></div><img src="${u}" style="width:100%;height:190px;object-fit:cover;border:1px solid #ccc;display:block">`).join('')}</div>`;
}
async function openReport() {
  leaveMods();
  if (fOpen) closeFacade(); closeModal();
  $('#rDoc').innerHTML = '<p>Готовлю отчёт…</p>'; $('#report').hidden = false;
  await new Promise(r => setTimeout(r, 30));
  const {html, num} = await buildReport(); repNum = num; $('#rDoc').innerHTML = html; $('#report .rwrap').scrollTop = 0;
}
$('#repBtn').onclick = openReport;
async function rebuildReport(focusSel) { const sc = $('#report .rwrap').scrollTop; const {html, num} = await buildReport(); repNum = num; $('#rDoc').innerHTML = html; $('#report .rwrap').scrollTop = sc; if (focusSel) { const i = $(focusSel); if (i) { i.focus(); i.select && i.select(); } } }
$('#rDoc').addEventListener('change', e => {
  const el = e.target, v = Math.max(0, Math.round(+el.value || 0));
  if (el.dataset.ovr != null) { S.ovr = Object.assign({}, S.ovr); S.ovr[el.dataset.ovr] = v; }
  else if (el.dataset.xp != null) { const x = (S.extra || []).find(x => x.id === +el.dataset.xp); if (x) x.p = v; }
  else if (el.dataset.xn != null) { const x = (S.extra || []).find(x => x.id === +el.dataset.xn); if (x) x.n = el.value.trim(); }
  else return;
  commit(); rebuildReport();
});
$('#rDoc').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ovrx != null) { S.ovr = Object.assign({}, S.ovr); delete S.ovr[b.dataset.ovrx]; }
  else if (b.dataset.xdel != null) S.extra = (S.extra || []).filter(x => x.id !== +b.dataset.xdel);
  else if (b.dataset.xadd != null) { const id = uid++; S.extra = (S.extra || []).concat([{id, n:'Новая позиция', p:0, g:b.dataset.xadd}]); commit(); rebuildReport(`#rDoc [data-xn="${id}"]`); return; }
  else return;
  commit(); rebuildReport();
});
$('#budBtn').onclick = openBudget;
$('#pane').addEventListener('change', e => {
  const el = e.target, v = Math.max(0, Math.round(+el.value || 0));
  if (el.dataset.ovr != null) { S.ovr = Object.assign({}, S.ovr); S.ovr[el.dataset.ovr] = v; commit(); }
  else if (el.dataset.xp != null) { const x = (S.extra || []).find(x => x.id === +el.dataset.xp); if (x) { x.p = v; commit(); } }
  else if (el.dataset.xn != null) { const x = (S.extra || []).find(x => x.id === +el.dataset.xn); if (x) { x.n = el.value.trim(); commit(); } }
  else if (el.dataset.disc != null || el.dataset.dpct != null) { const w = $('#pane [data-disc]'), p = $('#pane [data-dpct]'); S.disc = {v:Math.max(0, +w.value || 0), pct:p.value === '1'}; commit(); }
});
$('#pane').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ovrx != null) { S.ovr = Object.assign({}, S.ovr); delete S.ovr[b.dataset.ovrx]; commit(); }
  else if (b.dataset.xaddf != null) { const n = ($('#xN').value || '').trim(), p = Math.max(0, Math.round(+$('#xP').value || 0)); if (!n) { $('#xN').focus(); return; } S.extra = (S.extra || []).concat([{id:uid++, n, p, g:$('#xG').value || 'Дополнительно'}]); commit(); }
  else if (b.dataset.xadd != null) { const id = uid++; S.extra = (S.extra || []).concat([{id, n:'Новая позиция', p:0, g:b.dataset.xadd || 'Дополнительно'}]); commit(); setTimeout(() => { const i = $(`#pane [data-xn="${id}"]`); if (i) { i.focus(); i.select(); } }, 0); }
  else if (b.dataset.xdel != null) { S.extra = (S.extra || []).filter(x => x.id !== +b.dataset.xdel); commit(); }
  else if (b.dataset.ovrall != null) { armTwice(b, 'Точно сбросить смету?', resetEstimate); }
});
$('#bClose').onclick = () => { $('#budget').hidden = true; };
$('#budget').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'bGo') runBudget();
  else if (t.dataset.bdbl) { BUD.b = $('#bSum').value; BUD.keepForm = $('#bKF').checked; BUD.keepStone = $('#bKS').checked; BUD.tb = $('#bTB').checked; BUD.keepSite = $('#bSite').checked; BUD.dbl = t.dataset.bdbl === 'true'; renderBudget(); }
  else if (t.dataset.bapply) applyBudget(+t.dataset.bapply);
});
$('#budget').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'bSum') runBudget(); if (e.key === 'Escape') $('#budget').hidden = true; });
$('#reqRep').onclick = openReport;
$('#rClose').onclick = () => { $('#report').hidden = true; };
$('#rPrint').onclick = () => window.print();
$('#rReset').onclick = e => armTwice(e.currentTarget, 'Точно сбросить смету?', resetEstimate);
$('#rSave').onclick = () => {
  const cl = $('#rDoc').cloneNode(true); cl.querySelectorAll('.noprint').forEach(n => n.remove()); cl.querySelectorAll('.pv').forEach(n => n.replaceWith(document.createTextNode(n.textContent))); cl.querySelectorAll('input.rin').forEach(n => n.classList.contains('rp') ? n.remove() : n.replaceWith(document.createTextNode(n.value)));
  const css = [...document.querySelectorAll('style')].map(x => x.textContent).join('\n').match(/#rDoc[^{]*\{[^}]*\}/g) || [];
  const doc = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Проект памятника № ${repNum}</title><link href="https://fonts.googleapis.com/css2?family=Forum&display=swap" rel="stylesheet"><style>body{background:#eee;margin:0;padding:18px}${css.join('\n')}@media print{body{background:#fff;padding:0}#rDoc{box-shadow:none;padding:0}}</style></head><body><div id="rDoc">${cl.innerHTML}</div></body></html>`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([doc], {type:'text/html'})); a.download = `Проект памятника ${repNum}.html`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
};
$('#fileIn').addEventListener('change', e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) addFiles(l); });

/* ---------------- modals ---------------- */
let gCat = 'g';
function openGfx() {
  $('#gTabs').innerHTML = Object.entries(CAT_NAMES).map(([k, n]) => `<button data-c="${k}" class="${k === gCat ? 'on' : ''}">${n}</button>`).join('');
  const arr = Array.from({length:P.gfxCount[gCat]}, (_, i) => i + 1);
  $('#gGrid').innerHTML = arr.map(n => { const d = {cat:gCat, n, w:10, ar:1}; const pr = gCat === 'g' ? `${rub(gfxPrice(d))} / ${rub(gfxPrice({...d, w:30}))}` : rub(gfxPrice(d)); return `<button data-n="${n}"><img src="gfx/${gCat}${n}.webp" alt="${CAT_NAMES[gCat]} ${n}" loading="lazy"><span>№${n} · ${pr}</span></button>`; }).join('');
  $('#mGfx').classList.add('on');
}
$('#gTabs').onclick = e => { const b = e.target.closest('button'); if (b) { gCat = b.dataset.c; openGfx(); } };
$('#gGrid').onclick = e => { const b = e.target.closest('button'); if (b) addGfx(gCat, +b.dataset.n); };
function closeModal() { $$('.modal').forEach(m => m.classList.remove('on')); }
$$('[data-close]').forEach(b => b.onclick = closeModal);
$$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) closeModal(); }));
function openReq() {
  leaveMods();
  const was = sel; sel = null; updateSelLine(); if (fOpen) closeFacade();
  noShift(); const cp = cam.position.clone(), ct = ctl.target.clone(); tween = null; setView('p34', true); cam.lookAt(ctl.target); R.render(scene, cam); $('#snap').src = R.domElement.toDataURL('image/jpeg', 0.88); cam.position.copy(cp); ctl.target.copy(ct); cam.lookAt(ct); sel = was; updateSelLine();
  syncClientInputs(); $('#reqOut').hidden = true; $('#reqForm').hidden = false; $('#mReq').classList.add('on');
}
$('#reqBtn').onclick = openReq;
$('#reqForm').addEventListener('submit', e => {
  e.preventDefault(); const gs = priceItems(), m = mon(), c = cl(); c.name = $('#rName').value; c.phone = $('#rPhone').value; c.wish = $('#rCom').value; saveClient();
  const lines = ['Заявка с конструктора памятника', `Имя: ${c.name || '—'}`, `Телефон: ${c.phone || '—'}`, ...(c.contact ? [`Связь: ${c.contact}`] : []), ...(c.place ? [`Кладбище, участок: ${c.place}`] : []), ...(c.date ? [`Срок: ${c.date}`] : []), `Пожелания: ${c.wish || '—'}`, ...(c.note ? [`Примечания: ${c.note}`] : []), '',
    `Участок: ${S.plot.w}×${S.plot.d} см. Основной камень: ${stone().n} (${stone().c}). ${cxCur() ? cxCur().C.name + ', ' + cxCur().V.lab + '.' : 'Модель стелы: ' + formTxt(m.form) + '.'}`, ''];
  for (const [g, a] of gs) { lines.push(g + ':'); a.forEach(i => lines.push(`  ${cleanN(i.n)} — ${i.est ? '≈ ' : ''}${rub(i.p)}`)); }
  lines.push('', `Итого без установки: ${rub(totalOf(gs))}`);
  const txt = S.decals.filter(d => d.kind === 'text').map(d => d.text.replace(/\n/g, ' / ')).concat((S.back || []).filter(d => d.kind === 'text').map(d => 'сзади: ' + d.text.replace(/\n/g, ' / ')));
  if (txt.length) lines.push('', 'Надписи: ' + txt.join(' | '));
  const nn = S.objs.filter(o => o.note && o.note.trim()); if (nn.length) lines.push('', 'Примечания к элементам:', ...nn.map(o => `  ${objLabel(o)}: ${o.note}`));
  if (FILES.length) lines.push('', `Файлы клиента (${FILES.length}): ` + FILES.map(f => f.name).join(', '));
  $('#reqText').textContent = lines.join('\n'); $('#reqForm').hidden = true; $('#reqOut').hidden = false;
});
$('#reqCopy').onclick = async () => {
  try { await navigator.clipboard.writeText($('#reqText').textContent); $('#reqCopy').textContent = 'Скопировано'; }
  catch (e) { const r = document.createRange(); r.selectNodeContents($('#reqText')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); $('#reqCopy').textContent = 'Выделено — нажмите Ctrl+C'; }
};
document.addEventListener('keydown', e => {
  const t = e.target; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'e') { e.preventDefault(); compareExamples(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (e.key === 'Escape') { if ($('.modal.on')) closeModal(); else if (fOpen) closeFacade(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (fOpen && dSel) { setDL(DL().filter(d => d.id !== dSel)); dSel = null; commit(); }
    else if (!fOpen && sel && obj(sel).type !== 'monument') { S.objs = S.objs.filter(o => o.id !== sel); sel = null; commit(); }
    return;
  }
  const ar = {ArrowLeft:[-1, 0], ArrowRight:[1, 0], ArrowUp:[0, -1], ArrowDown:[0, 1]}[e.key];
  if (ar) {
    const k = e.shiftKey ? 10 : 1; e.preventDefault();
    if (fOpen && dSel) { const d = dec(dSel); d.cx += ar[0] * k * 0.5; d.cy -= ar[1] * k * 0.5; commit(); }
    else if (sel) { const o = rootOf(obj(sel)), ox = o.x, oz = o.z; o.x += ar[0] * k; o.z += ar[1] * k; fitAll(); if (groupHits(o)) { o.x = ox; o.z = oz; } commit(); }
  }
});
$('#undo').onclick = undo; $('#redo').onclick = redo;
{ const rb = $('#resetBtn'); let armed = 0; if (rb) rb.onclick = () => {
  if (!armed) { armed = setTimeout(() => { armed = 0; rb.textContent = 'Сбросить'; rb.classList.remove('warn'); }, 3500); rb.textContent = 'Точно сбросить?'; rb.classList.add('warn'); return; }
  clearTimeout(armed); armed = 0; rb.textContent = 'Сбросить'; rb.classList.remove('warn');
  S = mkDefault(); sel = null; dSel = null; step = 0; FILES.forEach(f => URL.revokeObjectURL(f.url)); FILES = []; idbDo('readwrite', st => st.clear()).catch(() => {}); commit();
}; }

/* ---------------- price editor ---------------- */
function applyTypeK() {
  P.typeK = P.typeK || {};
  for (const [g, list] of [['base', BASE_T], ['fb', FB_T], ['slab', SLAB_T]]) { P.typeK[g] = P.typeK[g] || {}; for (const t of list) { if (P.typeK[g][t[0]] === undefined) P.typeK[g][t[0]] = t[2]; t[2] = +P.typeK[g][t[0]] || 0; } }
  if (P.decoK === undefined) P.decoK = 1.25;
  if (!P.genCut) P.genCut = [0, 0, 0, 0];
  if (!P.fenceM) P.fenceM = {o1:6000, o2:7500, o3:9000, o4:16000, o5:9000};
  if (P.arcBenchK === undefined) P.arcBenchK = 1.4;
  if (!P.exCarve) P.exCarve = [4500, 5500];
  P.nmPrice = Object.assign({}, P.nmPrice || {});
  if (P.mountPlate == null) P.mountPlate = 15000;
  if (!P.fbSticks) P.fbSticks = [[50, 3000], [60, 3000], [70, 3000], [100, 5200], [120, 5800], [130, 7000]];
  if (!P.pylons) P.pylons = [[120, 20, 8, 63000], [140, 25, 8, 71000], [140, 40, 8, 101000], [170, 40, 8, 106000]];
  if (!P.pyl2) { P.pyl2 = 1; for (const e of [[65, 10, 15, 34500], [75, 10, 15, 43000]]) if (!P.pylons.some(q => q[0] === e[0] && q[1] === e[1])) P.pylons.push(e); }
  if (!P.stoneExact && !(P.pver >= 7)) P.stoneExact = {ua_leznik:{stela:{'80x40x5':55000, '90x45x5':62000}, slab:{'100x50x5':68000, '120x60x5':103000}, base:{'100x15x15':85000}}, ua_pokost:{stela:{'80x40x5':27000, '90x45x5':38000}, slab:{'120x60x5':70000}}};
  for (const [id, kb] of [['ua_leznik', 3.5], ['ua_pokost', 2]]) { const s = P.stones.find(x => x.id === id); if (s && s.kb == null) s.kb = kb; }
  for (const s of P.stones) if (s.cv == null) s.cv = ['ua_gabbro', 'ru_karel', 'in_black', 'crumb'].includes(s.id) ? 0 : 1;
  if ((P.pver || 0) < 3) { // прайс январь 2026: цветные = лезник, портреты, рубленая буква, графика
    P.pver = 3;
    for (const v of P.vases || []) if (v.stone && v.stone !== 'ua_leznik') { const lv = (P.vases || []).find(x => x.stone === 'ua_leznik' && x.h === v.h); if (lv) v.p = lv.p; }
    if (P.engr) { P.engr.full = 11000; P.engr.color = 18000; P.engr.cutLetter = 750; }
    if (P.gfxPrice && P.gfxPrice.g) P.gfxPrice.g = [[1, 12, 600, 800], [13, 96, 900, 1200]];
  }
  if (P.pver < 4) { // сверка с «Осн. элемент.» прайса января 2026
    P.pver = 4;
    const b = (P.base || []).find(x => x.l === 80 && x.w === 30 && x.h === 30); if (b && b.p === 43000) b.p = 29100;
    if (P.fancyLeg) { if (P.fancyLeg.table === 27000) P.fancyLeg.table = 20700; if (P.fancyLeg.bench === 16000) P.fancyLeg.bench = 10400; }
    const L = P.stoneExact.ua_leznik = P.stoneExact.ua_leznik || {}; L.base = Object.assign({'65x15x10':34500, '75x15x10':43000}, L.base || {});
  }
  if (P.pver < 5) { P.pver = 5; if (P.engr && (P.engr.paintLetter === undefined || P.engr.paintLetter === 15)) P.engr.paintLetter = 0; }
  if (P.cutHole === undefined) P.cutHole = 0;
  if (!P.metalBench) P.metalBench = [{n:'Лавка кованая с деревом, 120 см', l:120, p:0}, {n:'Лавка кованая с деревом, 150 см', l:150, p:0}];
  P.archP = Object.assign({colM:0, roundK:1.6, lintelM:0, archM:0, kiotTop:0, balM:0, pillarM:0, crossM:0}, P.archP || {});
  if (!P.crosses) P.crosses = [[80, 40, 8, 80000], [100, 50, 8, 95000], [120, 60, 8, 125000], [140, 60, 8, 150000]]; // К7–К10
  if (!P.crossesG) P.crossesG = [[80, 40, 8, 29800], [120, 60, 8, 58000]]; // №12, К12
  if (!P.red) P.red = [[80, 40, 5, 53000], [90, 45, 5, 62000], [100, 50, 5, 68000], [120, 60, 5, 103000], [90, 20, 5, 33000], [100, 20, 5, 39000]];   // красные строки: промежуток, надгробная плита
  if (!P.redB) P.redB = [[100, 15, 15, 85000], [25, 12, 15, 22500], [12, 12, 5, 9000]];   // красные строки: подставка, пятаки
  if (P.pver < 6) { // полная сверка с прайсом января 2026: убираем всё, чего в нём нет
    P.pver = 6; const z = (o, k, v) => { if (o && o[k] === v) o[k] = 0; };
    if (P.carve && P.carve.k0 && P.carve.k0[0] === 14000) P.carve.k0 = [0, 0];
    z(P, 'doubleSurcharge', 7000); z(P, 'cutHole', 9000); if (P.decoK === 1.25) P.decoK = 1; if (P.arcBenchK === 1.4) P.arcBenchK = 1;
    P.stela = P.stela.filter(e => !(e.h === 180 && e.w === 80 && e.t === 10 && e.p === 272000));
    if (P.flowerbeds && !P.flowerbeds.some(e => e.l === 100 && e.w === 60)) { const i = P.flowerbeds.findIndex(e => e.l === 100 && e.w === 50); if (i >= 0) P.flowerbeds.splice(i + 1, 0, {l:100, w:60, p:P.flowerbeds[i].p}); }
    [1200, 1800, 2500].forEach((v, i) => z(P.genCut, i + 1, v));
    for (const [k, v] of Object.entries({colM:16000, lintelM:18000, archM:42000, kiotTop:38000, balM:16000, pillarM:14000, crossM:26000})) z(P.archP, k, v);
    for (const [k, v] of Object.entries({o1:6000, o2:7500, o3:9000, o4:16000, o5:9000})) z(P.fenceM, k, v);
    for (const b of P.metalBench) { if (b.p === 18000 || b.p === 22000) b.p = 0; }
    const TK = {base:{chamfer:0.05, round:0.1, trap:0.15, roof:0.15, step:0.3, pots:0.8}, fb:{open:-0.15, chamfer:0.1, round:0.2, arch:0.3}, slab:{chamfer:0.05, pillow:0.3, roof:0.25, steps:0.3, tilted:0.15}};
    for (const g in TK) for (const k in TK[g]) z((P.typeK || {})[g], k, TK[g][k]);
    for (const [g, list] of [['base', BASE_T], ['fb', FB_T], ['slab', SLAB_T]]) for (const t of list) t[2] = +P.typeK[g][t[0]] || 0;
    for (const e of [[120, 30, 8, 72000], [85, 10, 15, 45000], [95, 10, 15, 47000]]) if (!P.pylons.some(q => q[0] === e[0] && q[1] === e[1])) P.pylons.push(e);
  }
  if (P.pver < 7) { // все цветные камни — как выделено красным
    P.pver = 7; delete P.stoneExact;
    for (const [h, w, was, now] of [[120, 20, 63000, 66000], [140, 25, 71000, 74000], [140, 40, 101000, 104000]]) { const e = P.pylons.find(q => q[0] === h && q[1] === w && q[3] === was); if (e) e[3] = now; }
  }
}
applyTypeK();
const DEFAULT_P = JSON.parse(JSON.stringify(P)); delete DEFAULT_P.pver; // сохранённые раньше цены без отметки версии получат правки прайса января 2026
function setPrices(obj) { for (const k of Object.keys(P)) delete P[k]; Object.assign(P, JSON.parse(JSON.stringify(obj))); if (typeof DEFAULT_P !== 'undefined' && P.stones) for (const st of DEFAULT_P.stones) if (!P.stones.some(x => x.id === st.id)) P.stones.push(JSON.parse(JSON.stringify(st))); applyTypeK(); for (const k in matCache) if (k.startsWith('st')) delete matCache[k]; }
try { const lp = localStorage.getItem('pamyatnik-prices'); if (lp) setPrices(Object.assign(JSON.parse(JSON.stringify(DEFAULT_P)), JSON.parse(lp))); } catch (e) {}
let DB = null, CAN_EDIT = false, priceDirty = false;
(async () => {
  try {
    if (!window.claude || !claude.use) return;
    DB = await claude.use('db'); const us = await claude.use('user');
    if (us && us.canEdit) { try { CAN_EDIT = !!(await us.canEdit()); } catch (e) {} }
    if (!DB) return;
    DB.doc('config/stlnum').get().then(q => { if (q.exists && q.data().json) modLoad(q.data().json); }).catch(() => {});
    const snap = await DB.doc('config/prices').get();
    if (snap.exists && snap.data().json) { setPrices(Object.assign(JSON.parse(JSON.stringify(DEFAULT_P)), JSON.parse(snap.data().json))); if (S && R) refresh(); }
  } catch (e) {}
})();
const getPath = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
function setPath(o, p, v) { const ks = p.split('.'), last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; }
const PSECT = [
  ['Стелы (обелиски)', 'stela', [['h', 'Высота'], ['w', 'Ширина'], ['t', 'Толщина'], ['g', 'Группа', 1], ['p', 'Цена, ₽']], {h:100, w:50, t:5, g:'Стандартный', p:0}],
  ['Подставки (тумбы)', 'base', [['l', 'Длина'], ['w', 'Ширина'], ['h', 'Высота'], ['p', 'Цена, ₽']], {l:60, w:20, h:15, p:0}],
  ['Цветники', 'flowerbeds', [['l', 'Длина'], ['w', 'Ширина'], ['p', 'Цена, ₽']], {l:100, w:50, p:0}],
  ['Надгробные плиты', 'plates', [['l', 'Длина'], ['w', 'Ширина'], ['t', 'Толщина'], ['p', 'Цена, ₽']], {l:100, w:50, t:5, p:0}],
  ['Камни (цветной = 1: цена как у лезника)', 'stones', [['n', 'Название', 1], ['c', 'Страна', 1], ['cv', 'Цветной (1/0)'], ['k', 'Коэф. мелочи (не для цветных)'], ['kb', 'Коэф. стелы, плиты (не для цветных)']], null],
  ['Цветник — палки 10×8 (2 боковые + передняя снаружи во всю ширину + задняя между боковыми)', 'fbSticks', [['0', 'Длина, см'], ['1', 'Цена, ₽']], [80, 0]],
  ['Цветной камень: стелы и плиты (красные строки прайса)', 'red', [['0', 'Длина'], ['1', 'Ширина'], ['2', 'Толщина'], ['3', 'Цена, ₽']], [100, 50, 8, 0]],
  ['Цветной камень: подставки, пятаки (красные строки прайса)', 'redB', [['0', 'Длина'], ['1', 'Ширина'], ['2', 'Высота'], ['3', 'Цена, ₽']], [60, 20, 15, 0]],
  ['Пилоны и промежутки (красные строки прайса)', 'pylons', [['0', 'Высота'], ['1', 'Ширина'], ['2', 'Толщина'], ['3', 'Цена, ₽']], [100, 20, 8, 0]],
  ['Кресты из цветного камня (комплексы К7–К10)', 'crosses', [['0', 'Высота'], ['1', 'Ширина'], ['2', 'Толщина'], ['3', 'Цена, ₽']], [100, 50, 8, 0]],
  ['Кресты из габбро (комплексы №12, К12)', 'crossesG', [['0', 'Высота'], ['1', 'Ширина'], ['2', 'Толщина'], ['3', 'Цена, ₽']], [100, 50, 8, 0]],
  ['Вазы', 'vases', [['n', 'Название', 1], ['h', 'Высота'], ['p', 'Цена, ₽']], {n:'Ваза', h:30, p:0}],
  ['Лампадки', 'lamps', [['n', 'Название', 1], ['p', 'Цена, ₽']], {n:'Лампадка', p:0}],
  ['Кубики', 'cubes', [['s', 'Размер', 1], ['p', 'Цена, ₽']], {s:'20/20/20', p:0}],
  ['Рояль (книга)', 'books', [['n', 'Название', 1], ['p', 'Цена, ₽']], null],
  ['Столы', 'tables', [['n', 'Название', 1], ['p.0', 'Техн. фаска'], ['p.1', 'Полир. фаска']], null],
  ['Лавки', 'benches', [['n', 'Название', 1], ['p.0', 'Техн. фаска'], ['p.1', 'Полир. фаска']], null],
  ['Столбики ограды', 'posts', [['n', 'Название', 1], ['p', 'Цена, ₽']], null]
];
const PSINGLE = [
  ['Отдельные цены', [['doubleSurcharge', 'Доплата за двойную стелу (в прайсе нет)'], ['ball', 'Шар на столбик'], ['tileM2', 'Плитка (Индия), за м²'], ['mountPlate', 'Плиты установочные 2 шт. 195×130'], ['fancyLeg.table', 'Фигурная ножка стола'], ['fancyLeg.bench', 'Фигурная ножка лавки'], ['polish.stela', 'Полировка фасок: стела'], ['polish.base', 'Полировка фасок: тумба'], ['polish.flowerbed', 'Полировка фасок: цветник'], ['polish.slab', 'Полировка фасок: плита']]],
  ['Оформление', [['engr.portrait', 'Портрет'], ['engr.bust', 'Бюст'], ['engr.full', 'Полный рост'], ['engr.color', 'Цветной портрет'], ['engr.metrika', 'Метрика (ФИО и даты)'], ['engr.letter', 'Текст, 1 буква'], ['engr.cutLetter', 'Резная (рубленая) буква']]],
  ['Новые формы без резьбы: фигурная резка', [['genCut.0', 'Прямой верх'], ['genCut.1', 'Простая фигура'], ['genCut.2', 'Волна, двойная арка'], ['genCut.3', 'Капля, пламя, сердце']]],
  ['Скульптурные и литые модели (цена стелы целиком, 0 — «по запросу»)', Object.keys(SH).filter(f => SH[f].nm).map(f => ['nmPrice.' + f, nmTitle(f)])],
  ['Декоративные плиты', [['decoK', 'Коэффициент за фигурный рез (×)']]],
  ['Ограды О1–О5, за погонный метр', [['fenceM.o1', 'О1: панели'], ['fenceM.o2', 'О2: панели (лезники)'], ['fenceM.o3', 'О3: волна'], ['fenceM.o4', 'О4: балясины'], ['fenceM.o5', 'О5: высокие углы']]],
  ['Стелы по примерам и прорези', [['exCarve.0', 'Резьба формы «по примеру», малая стела'], ['exCarve.1', 'Резьба формы «по примеру», большая стела'], ['cutHole', 'Прорезь-крест в стеле'], ['engr.paintLetter', 'Покраска буквы (в прайсе цены нет, 0 — не считать)']]],
  ['Мебель', [['arcBenchK', 'Полукруглая лавка, коэффициент к цене (×)'], ['metalBench.0.p', 'Лавка кованая с деревом, 120 см'], ['metalBench.1.p', 'Лавка кованая с деревом, 150 см']]],
  ['Архитектура: колонны, порталы, арки, киоты', [['archP.colM', 'Колонна 20×20, за 1 м высоты'], ['archP.roundK', 'Круглая или точёная колонна (×)'], ['archP.lintelM', 'Перекладина портала, за 1 м'], ['archP.archM', 'Арочное перекрытие, за 1 м пролёта'], ['archP.kiotTop', 'Купол киота с крестом'], ['archP.balM', 'Балюстрада, за пог. м'], ['archP.pillarM', 'Пилон-вставка 16 см, за 1 м высоты'], ['archP.crossM', 'Крест у стелы, за 1 м высоты']]]
];
function priceTable([title, key, cols, tpl]) {
  const rows = P[key] || [];
  return `<details class="pe"><summary>${esc(title)} <small>${rows.length}</small></summary><div class="scroll"><table><thead><tr>${cols.map(c => `<th>${esc(c[1])}</th>`).join('')}${tpl ? '<th></th>' : ''}</tr></thead><tbody>${rows.map((r, i) => `<tr>${cols.map(c => `<td><input ${c[2] ? 'type="text"' : 'type="number" step="any"'} data-pp="${key}.${i}.${c[0]}" value="${esc(getPath(r, c[0]) ?? '')}"></td>`).join('')}${tpl ? `<td><button class="btn sm" data-pdel="${key}.${i}" aria-label="Удалить строку">×</button></td>` : ''}</tr>`).join('')}</tbody></table></div>${tpl ? `<button class="btn sm" data-padd="${key}">+ строка</button>` : ''}</details>`;
}
function renderPrices() {
  let h = PSECT.map(priceTable).join('');
  h += PSINGLE.map(([t, fs]) => `<details class="pe"><summary>${esc(t)}</summary><div class="pg">${fs.map(([p, n]) => `<label class="f">${esc(n)}<input type="number" step="any" data-pp="${p}" value="${esc(getPath(P, p) ?? '')}"></label>`).join('')}</div></details>`).join('');
  h += `<details class="pe"><summary>Фрезерные работы (ЧПУ), каталог №1–286 <small>${Object.keys(P.frez || {}).length}</small></summary><p class="hint">Цена фрезерной работы добавляется к цене стелы. Две колонки: розница и опт.</p><label class="f" style="margin:0 12px 8px">Какую цену ставить в смету<select data-ppsel="frezMode"><option value="r"${P.frezMode === 'opt' ? '' : ' selected'}>Розница</option><option value="opt"${P.frezMode === 'opt' ? ' selected' : ''}>Опт</option></select></label><div class="pg">${Object.entries(P.frez || {}).map(([n, v]) => `<label class="f">${/^S/.test(n) ? esc((Object.values(SH).find(x => x.fzp === n) || {}).fzn || n) + ' (3D)' : '№' + esc(n)}<span class="row2"><input type="number" data-pp="frez.${n}.0" value="${v[0]}" title="Розница"><input type="number" data-pp="frez.${n}.1" value="${v[1]}" title="Опт"></span></label>`).join('')}</div></details>`;
  h += `<details class="pe"><summary>Художественная резьба по моделям <small>${Object.keys(P.carve).length}</small></summary><p class="hint">Две цены: для стел до 120/60/8 и от 120/60/8.</p><div class="pg">${Object.entries(P.carve).map(([n, v]) => `<label class="f">№${esc(n)}<span class="row2"><input type="number" data-pp="carve.${n}.0" value="${v[0]}"><input type="number" data-pp="carve.${n}.1" value="${v[1]}"></span></label>`).join('')}</div></details>`;
  h += `<details class="pe"><summary>Графика, иконы, фоны, пейзажи</summary><div class="scroll"><table><thead><tr><th>Каталог</th><th>С №</th><th>По №</th><th>Средняя</th><th>Большая</th></tr></thead><tbody>${Object.entries(P.gfxPrice).map(([c, rs]) => rs.map((r, i) => `<tr><td>${CAT_NAMES[c]}</td>${[0, 1, 2, 3].map(j => `<td><input type="number" data-pp="gfxPrice.${c}.${i}.${j}" value="${r[j]}"></td>`).join('')}</tr>`).join('')).join('')}</tbody></table></div></details>`;
  h += `<details class="pe"><summary>Надбавки за тип тумбы, цветника, надгробия, %</summary><div class="pg">${[['base', BASE_T, 'Тумба'], ['fb', FB_T, 'Цветник'], ['slab', SLAB_T, 'Надгробие']].map(([g, list, gn]) => list.map(t => `<label class="f">${gn}: ${esc(t[1].toLowerCase())}<input type="number" step="any" data-ppct="typeK.${g}.${t[0]}" value="${Math.round((P.typeK[g][t[0]] || 0) * 100)}"></label>`).join('')).join('')}</div></details>`;
  $('#pBody').innerHTML = h;
  $('#pState').textContent = priceDirty ? 'Есть несохранённые изменения' : (DB && CAN_EDIT ? 'Цены сохраняются для всех посетителей' : 'Цены сохраняются в этом браузере');
}
function openPrices() { renderPrices(); $('#mPrice').classList.add('on'); }
$('#pBody').addEventListener('change', e => {
  const el = e.target, pp = el.dataset.pp, pct = el.dataset.ppct;
  if (el.dataset.ppsel) P[el.dataset.ppsel] = el.value;
  else if (pp) { const cur = getPath(P, pp); setPath(P, pp, el.type === 'number' ? num(el.value, typeof cur === 'number' ? cur : 0) : el.value); }
  else if (pct) setPath(P, pct, num(el.value, 0) / 100);
  else return;
  applyTypeK(); for (const k in matCache) if (k.startsWith('st')) delete matCache[k];
  priceDirty = true; $('#pState').textContent = 'Есть несохранённые изменения'; refresh();
});
$('#pBody').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.padd) { const s = PSECT.find(x => x[1] === b.dataset.padd); P[s[1]].push(JSON.parse(JSON.stringify(s[3]))); priceDirty = true; renderPrices(); $$('#pBody details')[PSECT.indexOf(s)].open = true; }
  if (b.dataset.pdel) { const [k, i] = b.dataset.pdel.split('.'); const idx = PSECT.findIndex(x => x[1] === k); P[k].splice(+i, 1); priceDirty = true; renderPrices(); $$('#pBody details')[idx].open = true; refresh(); }
});
$('#priceBtn').onclick = openPrices;
$('#pSave').onclick = async () => {
  const json = JSON.stringify(P);
  try { localStorage.setItem('pamyatnik-prices', json); } catch (e) {}
  if (DB && CAN_EDIT) { try { await DB.doc('config/prices').set({json, at:new Date().toISOString()}); $('#pState').textContent = 'Сохранено для всех посетителей'; } catch (e) { $('#pState').textContent = 'Не удалось сохранить на сервере, сохранено в этом браузере'; } }
  else $('#pState').textContent = 'Сохранено в этом браузере';
  priceDirty = false;
};
$('#pReset').onclick = () => { setPrices(DEFAULT_P); priceDirty = true; renderPrices(); refresh(); };
$('#pExport').onclick = async () => { const t = $('#pJson'); t.hidden = false; t.value = JSON.stringify(P, null, 1); t.select(); try { await navigator.clipboard.writeText(t.value); $('#pState').textContent = 'Прайс скопирован в буфер обмена'; } catch (e) { $('#pState').textContent = 'Выделено — нажмите Ctrl+C'; } };
$('#pImport').onclick = () => { const t = $('#pJson'); if (t.hidden) { t.hidden = false; t.value = ''; t.placeholder = 'Вставьте сюда прайс в формате JSON и нажмите «Загрузить» ещё раз'; t.focus(); return; } try { setPrices(Object.assign(JSON.parse(JSON.stringify(DEFAULT_P)), JSON.parse(t.value))); priceDirty = true; t.hidden = true; renderPrices(); refresh(); } catch (e) { $('#pState').textContent = 'Не получилось прочитать прайс — проверьте текст'; } };

/* ---------------- boot ---------------- */
async function boot() {
  try { const s = localStorage.getItem('pamyatnik-v3'); if (s) load(s); else S = mkDefault(); } catch (e) { S = mkDefault(); }
  if (!S || !mon() || S.v !== 3) S = mkDefault();
  if (!SH[mon().form]) mon().form = '1';
  fitAll(); cur = snapshot(); loadFiles();
  if (!window.THREE || !THREE.OrbitControls) { $('#loading').textContent = 'Не удалось загрузить 3D-библиотеку. Проверьте интернет и обновите страницу.'; return; }
  initScene(); bindPane(); bindBoard();
  let booted = false; // камень, который догрузился позже старта, подставляем в уже собранную сцену
  const late = id => { delete granCache[id]; for (const c of [matCache, faceCache]) for (const k in c) if (k.includes(id)) delete c[k]; refresh(); };
  await Promise.race([Promise.all(P.stones.filter(s => s.tex).map(s => new Promise(res => { const im = new Image(); im.addEventListener('load', () => { if (STONE_IMG[s.id]) return; STONE_IMG[s.id] = im; res(); if (booted) late(s.id); }); loadImg(im, `stone/${s.id}.jpg`); }))), new Promise(r => setTimeout(r, 7000))]);
  booted = true;
  if (!SH[mon().form].gen) getImg(`forms/f${mon().form}.webp`);
  refresh();
  $('#loading').remove();
  Promise.all(FONTS.map(f => document.fonts.load(`32px "${f[0]}"`))).then(() => { scheduleCompose(); if (fOpen) renderBoard(); }).catch(() => {});
}
window.__P = () => P; window.__S = () => S; window.__FC = () => FC; window.__T3 = () => ({R, scene, cam, root:objRoot}); // для проверок
boot();
}
