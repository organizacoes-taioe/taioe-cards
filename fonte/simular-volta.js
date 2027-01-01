#!/usr/bin/env node
/* ────────────────────────────────────────────────────────────────
   fonte/simular-volta.js — protótipo do «fim dos degraus» (pedido do Gere, 19/12/2026).

   Só ida e volta. A ida segue como hoje (escolher, escrever, escrever). A volta é um
   sorteio só, sem data marcada: todo card que fechou a ida entra, e o peso de cada um é

       peso = E × N × T
       E = 1 + K_ERRO × e          e: taxa de erro em que cada resposta vale MEMORIA da seguinte
       N = 1 + K_NOVO / (1 + n)    n: quantas vezes o card já apareceu na volta
       T = min(x, TETO_X) ^ EXP_T  x: tempo parado ÷ maior espera seguida de acerto (S; piso PISO_S)

   Nas línguas mortas (--latim) não há ida: o card já estreia na volta, e a chance de card
   novo persegue a meta dos «frescos» (S menor que 1 dia), no lugar da meta da ida.

   O aluno é de mentira: a memória de cada card (m, em dias) cresce com o acerto depois de
   espera e cai com o erro; a chance de acerto cai com a espera ÷ m. O começo é o estado
   real do Gere em 19/12/2026, resumido em faixas (--zero começa sem card nenhum).

   Uso: node fonte/simular-volta.js [--dias=60] [--pausa=30] [--ida=50] [--latim] [--zero]
                                    [--semente=11] [--exp=2] [--depois=10] [--todos]
   ──────────────────────────────────────────────────────────────── */
'use strict';
const arg = (n, p) => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? Number(a.split('=')[1]) : p; };
const tem = n => process.argv.includes('--' + n);
const DIAS = arg('dias', 60), PAUSA = arg('pausa', 0), LATIM = tem('latim'), ZERO = tem('zero'), TODOS = tem('todos');
const PARTE_DA_IDA = arg('ida', 40) / 100;      // das revisões, quanto vai para a ida (quando há card pronto)
const K_ERRO = arg('kerro', 6), MEMORIA = 0.7, K_NOVO = arg('knovo', 3), EXP_T = arg('exp', 2), TETO_X = arg('teto', 4), PISO_S = arg('piso', 0.02), PISO_T = 0.0004, EXP_ALEM = arg('alem', 1);
const DEPOIS = arg('depois', LATIM ? 0 : 10) / 100;   // depois de um erro, que parte da maior espera conta (0: só o piso)
const META = LATIM ? 60 : 40, MINIMO_ENTRE = 6;
const REGULA = arg('regula', LATIM ? 60 : 100);   // meta de ida + frescos (0: só a ida, sem regulador)

let semente = arg('semente', 11);
const rnd = () => { semente = (semente + 0x6D2B79F5) | 0; let t = Math.imul(semente ^ (semente >>> 15), 1 | semente); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const entre = (a, b) => a + (b - a) * rnd();
const normal = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());

/* ── o estado real, em faixas: S (maior espera com acerto) × dias parado ── */
const FS = [[0, 0], [0.5, 4], [4, 8], [8, 20], [20, 45]];
const FD = [[1, 4], [4, 8], [8, 15], [15, 30], [30, 60], [60, 90]];
const REAL = LATIM
  ? { junta: [[0, 0, 0, 79, 188, 0], [0, 0, 0, 2, 5, 0], [0, 0, 0, 86, 16, 0], [0, 0, 0, 94, 87, 0], [0, 0, 0, 0, 13, 0]], erro: [0.15, 0.2, 0.14, 0.11, 0.02], vistas: [2, 5, 6, 6, 5], ida: 0 }
  : { junta: [[0, 3, 0, 79, 66, 5], [0, 2, 0, 30, 43, 5], [0, 3, 0, 70, 80, 2], [0, 35, 0, 129, 197, 75], [0, 2, 0, 51, 209, 22]], erro: [0.19, 0.1, 0.13, 0.13, 0.1], vistas: [0, 2, 3, 4, 4], ida: 51 };

let AGORA = 0;                    // em dias
let respostas = 0, proximoId = 1;
const volta = [], ida = [];
function novoCard() { return { id: proximoId++, f: Math.exp(0.5 * normal()), m: 1, S: 0, e: 0.15, n: 0, ultima: AGORA, ultimaResp: respostas, etapa: 0, livreEm: 0, nasceu: AGORA }; }
if (!ZERO) {
  REAL.junta.forEach((linha, i) => linha.forEach((q, j) => {
    for (let k = 0; k < q; k++) {
      const c = novoCard(); c.S = entre(FS[i][0], FS[i][1]); c.m = Math.max(1, c.S * 1.2); c.e = REAL.erro[i]; c.n = REAL.vistas[i];
      c.ultima = -entre(FD[j][0], FD[j][1]); c.ultimaResp = -1000; c.nasceu = -100; volta.push(c);
    }
  }));
  for (let k = 0; k < REAL.ida; k++) { const c = novoCard(); c.etapa = Math.floor(rnd() * 3); c.nasceu = -5; ida.push(c); }
}

const fresco = c => c.S < 1;
function chanceDeNovo() {
  const fr = volta.filter(fresco).length;
  if (REGULA) return Math.min(0.5, Math.max(0.05, 0.15 + 0.02 * (REGULA - ida.length - fr)));
  const em = LATIM ? fr : ida.length;
  return Math.min(0.5, Math.max(0.05, 0.15 + 0.02 * (META - em)));
}
function peso(c) {
  const x = Math.max(0, AGORA - c.ultima) / Math.max(c.S * (c.errou ? DEPOIS : 1), PISO_S);   // quem errou da última vez volta antes
  return (1 + K_ERRO * c.e) * (1 + K_NOVO / (1 + c.n)) * Math.max(PISO_T, Math.pow(Math.min(x, TETO_X), EXP_T) * (x > TETO_X ? Math.pow(x / TETO_X, EXP_ALEM) : 1));
}
function sortearDaVolta() {
  let total = 0; const ps = [];
  for (const c of volta) { const p = respostas - c.ultimaResp > MINIMO_ENTRE ? peso(c) : 0; ps.push(p); total += p; }
  if (!total) return null;
  let r = rnd() * total;
  for (let i = 0; i < volta.length; i++) { r -= ps[i]; if (r <= 0) return volta[i]; }
  return volta[volta.length - 1];
}
function acerta(c) {
  if (c.n === 0 && c.etapa === 0 && c.nasceu === AGORA) return rnd() < 0.55;        // a estreia
  const w = Math.max(0, AGORA - c.ultima);
  return rnd() < (c.n < 2 ? 0.87 : 1) * (0.55 + 0.42 * Math.exp(-w / (6 * c.m * c.f)));
}

const medidas = { x: [], porS: {}, intervalos: {}, erro: {} };
const classe = S => S < 1 ? '0 (fresco)' : S < 4 ? '1–4 d' : S < 8 ? '4–8 d' : S < 20 ? '8–20 d' : S < 45 ? '20–45 d' : S < 90 ? '45–90 d' : '90+ d';
function responderNaVolta(c, medir) {
  const w = AGORA - c.ultima, ok = acerta(c);
  if (medir) {
    if (c.errou) { const g = medidas.erro[classe(c.S)] || (medidas.erro[classe(c.S)] = { w: [], ok: 0 }); g.w.push(w); if (ok) g.ok++; }
    const k = classe(c.S); const g = medidas.porS[k] || (medidas.porS[k] = { n: 0, ok: 0, w: 0 });
    g.n++; g.w += w; if (ok) g.ok++;
  }
  c.e = MEMORIA * c.e + (1 - MEMORIA) * (ok ? 0 : 1);
  c.errou = !ok;
  if (ok) { if (w > c.S) c.S = w; c.m = Math.max(c.m * 1.1, Math.min(w, 4 * c.m) * 1.3); } else c.m = Math.max(1, c.m * 0.5);
  c.n++; c.ultima = AGORA; c.ultimaResp = respostas;
  return ok;
}
function responderNaIda(c) {
  const p = c.etapa === 0 ? (c.vistas ? 0.92 : 0.55) : 0.82, ok = rnd() < p;
  c.vistas = (c.vistas || 0) + 1;
  if (ok) c.etapa++; else c.etapa = 0;
  c.livreEm = respostas + (ok ? (c.etapa === 1 ? 32 : 64) : 12);
  c.ultima = AGORA; c.ultimaResp = respostas;
  if (c.etapa >= 3) { ida.splice(ida.indexOf(c), 1); c.n = 0; c.fechouIda = AGORA; volta.push(c); }
  return ok;
}

const SESSOES = [[8, 30], [12, 30], [18, 30], [21, 30]];
const pad = (x, n) => String(x).padStart(n);
const linhas = [];
for (let d = 0; d < DIAS; d++) {
  if (PAUSA && d >= 30 && d < 30 + PAUSA) continue;
  const depois = PAUSA && d >= 30 + PAUSA;
  let novos = 0, nIda = 0, nVolta = 0, okVolta = 0, n = 0, atrasadosVistos = 0;
  for (const [hora, quantas] of SESSOES) {
    AGORA = d + hora / 24;
    for (let k = 0; k < quantas; k++) {
      AGORA += 20 / 86400;
      let feito = false;
      const prontos = ida.filter(c => c.livreEm <= respostas);
      if (rnd() < chanceDeNovo()) {
        const c = novoCard(); novos++;
        if (LATIM) { volta.push(c); responderNaVolta(c, false); nVolta++; } else { ida.push(c); responderNaIda(c); nIda++; }
        feito = true;
      } else if (prontos.length && (rnd() < PARTE_DA_IDA || !volta.length)) {
        responderNaIda(prontos.sort((a, b) => a.livreEm - b.livreEm)[0]); nIda++; feito = true;
      }
      if (!feito) {
        const c = sortearDaVolta();
        if (c) { if (c.S >= 1 && (AGORA - c.ultima) > 2 * c.S) atrasadosVistos++; nVolta++; if (responderNaVolta(c, d >= 20)) okVolta++; }
        else if (prontos.length) { responderNaIda(prontos[0]); nIda++; }
        else { const c2 = novoCard(); novos++; if (LATIM) { volta.push(c2); responderNaVolta(c2, false); } else { ida.push(c2); responderNaIda(c2); } }
      }
      respostas++; n++;
    }
  }
  const atrasados = volta.filter(c => c.S >= 1 && (AGORA - c.ultima) > 2 * c.S).length;
  const muito = volta.filter(c => c.S >= 1 && (AGORA - c.ultima) > 4 * c.S).length;
  linhas.push({ d: d + 1, novos, nIda, nVolta, okVolta, ida: ida.length, volta: volta.length, frescos: volta.filter(fresco).length, atrasados, muito, depois });
  if (TODOS || d < 3 || (d + 1) % 10 === 0 || (PAUSA && d >= 30 + PAUSA && d < 34 + PAUSA))
    console.log('dia ' + pad(d + 1, 3) + '  novos ' + pad(novos, 3) + '  ida ' + pad(ida.length, 3) + '  respostas: ida ' + pad(nIda, 3) + ' volta ' + pad(nVolta, 3) +
      '  acerto na volta ' + pad(nVolta ? Math.round(100 * okVolta / nVolta) : 0, 3) + '%  volta ' + pad(volta.length, 5) + ' (frescos ' + pad(volta.filter(fresco).length, 3) +
      ')  parados além do dobro da espera ' + pad(atrasados, 4) + ', do quádruplo ' + pad(muito, 4));
}
const media = (a, f) => (a.reduce((x, r) => x + f(r), 0) / (a.length || 1));
const resumo = (nome, a) => a.length && console.log(nome.padEnd(26) + 'novos/dia ' + media(a, r => r.novos).toFixed(1) + '  ida/dia ' + media(a, r => r.nIda).toFixed(0) +
  '  volta/dia ' + media(a, r => r.nVolta).toFixed(0) + '  acerto na volta ' + (100 * a.reduce((x, r) => x + r.okVolta, 0) / a.reduce((x, r) => x + r.nVolta, 0)).toFixed(0) + '%');
console.log();
resumo('dias 1–10', linhas.filter(r => r.d <= 10));
resumo('dias 11–30', linhas.filter(r => r.d > 10 && r.d <= 30));
if (PAUSA) { resumo('10 dias depois da pausa', linhas.filter(r => r.depois).slice(0, 10)); resumo('o resto', linhas.filter(r => r.depois).slice(10)); }
else resumo('dias 31 em diante', linhas.filter(r => r.d > 30));
console.log('\nna volta, por maior espera com acerto (do dia 21 em diante): respostas, espera média de fato, acerto');
['0 (fresco)', '1–4 d', '4–8 d', '8–20 d', '20–45 d', '45–90 d', '90+ d'].forEach(k => { const g = medidas.porS[k]; if (g) console.log('  ' + k.padEnd(12) + pad(g.n, 6) + '  esperou ' + pad((g.w / g.n).toFixed(1), 6) + ' d  acerto ' + pad(Math.round(100 * g.ok / g.n), 3) + '%'); });
console.log('depois de um erro, por maior espera: respostas, espera mediana, acerto');
Object.keys(medidas.erro).forEach(k => { const g = medidas.erro[k], w = g.w.sort((a, b) => a - b); console.log('  ' + k.padEnd(12) + pad(w.length, 6) + '  esperou ' + pad(w[w.length >> 1].toFixed(1), 6) + ' d  acerto ' + pad(Math.round(100 * g.ok / w.length), 3) + '%'); });
const cont = {}; volta.forEach(c => { const k = classe(c.S); cont[k] = (cont[k] || 0) + 1; });
console.log('no fim, cards na volta por maior espera: ' + ['0 (fresco)', '1–4 d', '4–8 d', '8–20 d', '20–45 d', '45–90 d', '90+ d'].map(k => k + ': ' + (cont[k] || 0)).join(' · '));
