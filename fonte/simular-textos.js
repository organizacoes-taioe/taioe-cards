#!/usr/bin/env node
/* ────────────────────────────────────────────────────────────────
   fonte/simular-textos.js — quanto tempo um texto leva para ser lido, poema × prosa, com o
   motor real (js/motor.js), sem degraus, e os textos de verdade do curso (pedido do Gere,
   27/12/2026: os poemas saíam depressa e as prosas travavam).

   Repete o que o app faz em escolherProximoId e na ordem dos inéditos: 2 de cada 5 cards novos
   são palavra de texto (Motor.vezDoTexto), em rodízio entre os textos; o verso é lido assim que
   as palavras dele fecham a ida. O aluno é de mentira (as chances de simular-fila.js) e começa
   com uma volta parecida com a do Gere em 19/12 e parte das palavras dos textos já sabida.
   Ficam em estudo os 3 com menos palavras faltando, como no app (até 28/12/2026, um poema e uma prosa).

   Uso: node fonte/simular-textos.js [--regra=peso|atual|semfuro|varia] [--peso=2] [--fim=3] [--poucas=6] [--latim]
                                     [--dias=120] [--semente=11] [--sabe=50] [--lingua=es] [--todos]
     peso     a regra no ar desde 27/12/2026: Motor.pesosDosTextos (o padrão)
     atual    a de 27/11 a 27/12: a única palavra que falta no próximo verso passa à frente de tudo
     semfuro  sem isso, e sem peso nenhum
     varia    para experimentar: a palavra que um texto ativo espera pesa --peso, e sobe até
              --fim quando faltam --poucas ou menos no texto inteiro
     --latim  o modo trilhas (o card já estreia na volta), com --lingua=la
   ──────────────────────────────────────────────────────────────── */
'use strict';
const fs = require('fs'), path = require('path');
const arg = (n, p) => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.split('=')[1] : p; };
const tem = n => process.argv.includes('--' + n);
const REGRA = arg('regra', 'peso'), DIAS = Number(arg('dias', 120)), SABE = Number(arg('sabe', 50)) / 100, LINGUA = arg('lingua', 'es');
const PESO = Number(arg('peso', 2)), FIM = Number(arg('fim', 3)), POUCAS = Number(arg('poucas', 6)), TODOS = tem('todos'), CALADO = tem('calado');

let semente = Number(arg('semente', 11));
Math.random = function () {
  semente = (semente + 0x6D2B79F5) | 0;
  let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const entre = (a, b) => a + (b - a) * Math.random();

let AGORA = Date.UTC(2026, 9, 1, 11, 0, 0);
const DataReal = Date;
class DataFalsa extends DataReal {
  constructor(...a) { if (a.length === 0) super(AGORA); else super(...a); }
  static now() { return AGORA; }
}
const janela = {};
new Function('window', 'Date', fs.readFileSync(path.join(__dirname, '..', 'js', 'motor.js'), 'utf8'))(janela, DataFalsa);
const M = janela.Motor;
M.usarBaralho(LINGUA, 'pt');
if (tem('latim')) M.usarModo('trilhas');
const jt = { TEXTOS: {} };
new Function('window', fs.readFileSync(path.join(__dirname, '..', 'public', 'cards', 'data', 'textos-' + LINGUA + '.js'), 'utf8'))(jt);
const requerDe = t => [...new Set(M.versosDoTexto(t).flatMap(l => (l && l.requer) || []))];
const TEXTOS = jt.TEXTOS[LINGUA].textos.filter(t => !requerDe(t).some(id => String(id)[0] === '+'));

const ACERTO = { 'multipla': 0.92, 'escrita': 0.82, 'inversa-multipla': 0.88, 'inversa-escrita': 0.72, 'consolidado': 0.8, 'dominado': 0.93 };
const p = { cards: {}, ida: [], volta: [], esperas: {}, respostas: 0, diario: {}, arquivados: {}, lidos: {} };
const inicio = AGORA;
const ha = dias => new DataReal(AGORA - dias * 864e5).toISOString();

/* a volta do começo: as faixas do estado real do Gere em 19/12 (simular-volta.js) */
const FS = [[0.1, 1], [0.5, 4], [4, 8], [8, 20], [20, 45]], FD = [[1, 4], [4, 8], [8, 15], [15, 30], [30, 60], [60, 90]];
const JUNTA = [[0, 3, 0, 79, 66, 5], [0, 2, 0, 30, 43, 5], [0, 3, 0, 70, 80, 2], [0, 35, 0, 129, 197, 75], [0, 2, 0, 51, 209, 22]];
function sabido(id, i, j) {
  p.cards[id] = Object.assign(M.estadoInicialDo({ id }), { id, etapa: 'dominado', vistas: 8, acertos: 7, erros: 1, seguidas: 3, errosSeguidos: 0, ultima: ha(entre(FD[j][0], FD[j][1])), dominadoEm: ha(100) });
  p.esperas[id] = entre(FS[i][0], FS[i][1]);
  p.volta.push(id);
}
let b = 0;
JUNTA.forEach((l, i) => l.forEach((q, j) => { for (let k = 0; k < q; k++) sabido('b' + (b++), i, j); }));
/* parte das palavras dos textos a pessoa já sabe */
const DOS_TEXTOS = new Set(TEXTOS.flatMap(requerDe));
for (const id of DOS_TEXTOS) if (Math.random() < SABE) sabido(id, 3 + Math.floor(Math.random() * 2), 2 + Math.floor(Math.random() * 3));

/* em estudo, os 3 com menos palavras faltando (Motor.filaDosTextos, desde 28/12/2026); a marca é o
   dia em que o texto entrou em estudo pela primeira vez */
const MARCA = {};   // id → { tipo, desde, faltavam, versos }
let trocas = 0;
const ativos = () => M.textosAtivos(null, TEXTOS, p.cards, p.arquivados, p.lidos);
function marcar() {
  for (const t of ativos()) {
    if (MARCA[t.id]) continue;
    trocas++;
    MARCA[t.id] = { tipo: t.tipo, desde: AGORA, faltavam: M.faltamNoTexto(t, p.cards, p.arquivados, 0).length, versos: M.versosDoTexto(t).length };
  }
}
const FEITOS = [], VERSOS = { poema: 0, prosa: 0 };
let furos = { poema: 0, prosa: 0 };
function lerVersos() {
  marcar();
  for (const t of ativos()) {
    const vistos = M.versosVistos(t, p.lidos), total = M.versosDoTexto(t).length;
    const prontos = M.versosProntos(t, p.cards, p.arquivados, vistos);
    if (prontos <= vistos) continue;
    VERSOS[t.tipo] += prontos - vistos;
    for (let k = vistos + 1; k <= prontos; k++) p.lidos[t.id + '#' + k] = 1;
    if (prontos >= total) {
      p.lidos[t.id] = 1;
      const m = MARCA[t.id];
      FEITOS.push({ id: t.id, tipo: t.tipo, dias: (AGORA - m.desde) / 864e5, faltavam: m.faltavam, versos: m.versos, fim: (AGORA - inicio) / 864e5 });
    }
  }
}

/* o peso da palavra que um texto ativo ainda espera (a regra proposta) */
function pesosDosTextos() {
  const peso = new Map();
  for (const t of ativos()) {
    const faltam = M.faltamNoTexto(t, p.cards, p.arquivados, M.versosVistos(t, p.lidos));
    const w = faltam.length >= POUCAS ? PESO : PESO + (FIM - PESO) * (POUCAS - faltam.length) / Math.max(1, POUCAS - 1);
    faltam.forEach(id => peso.set(id, Math.max(peso.get(id) || 0, w)));
  }
  return peso;
}

let inedito = 1, ultimos = [], ultimaChance = 0;
const esperaDe = id => p.esperas[id] || 0;
function proximoNovo() {
  const soltam = M.textosQueSoltamPalavras(null, TEXTOS, p.cards, p.arquivados, p.lidos);
  const doTexto = M.palavrasDosTextos(soltam, p.cards, p.arquivados);
  if (doTexto.length) {
    const dos = new Set(soltam.flatMap(requerDe));
    const estreias = Object.keys(p.cards).filter(id => p.cards[id].estreouNa !== undefined).sort((x, y) => p.cards[y].estreouNa - p.cards[x].estreouNa);
    if (M.vezDoTexto(estreias, id => dos.has(id)).vez === 0) return doTexto[0];
  }
  return 'n' + (inedito++);
}
function escolher() {
  const livre = id => M.podeVoltar(p.cards[id], p.respostas);
  const c = {
    agora: new DataFalsa().toISOString(), estados: p.cards, arquivados: p.arquivados, alvo: M.alvoDaFila(p.diario), respostas: p.respostas,
    temIneditos: true, livres: { esPt: p.ida.filter(livre), ptEs: [] },
    volta: p.volta.filter(id => livre(id) && ultimos.indexOf(id) < 0), esperaDe
  };
  if (REGRA === 'atual') {
    for (const t of ativos()) {
      const id = M.palavraQueSeguraVerso(t, p.cards, p.arquivados, M.versosVistos(t, p.lidos));
      if (!id) continue;
      if (c.livres.esPt.indexOf(id) >= 0) { furos[t.tipo]++; return p.ida.splice(p.ida.indexOf(id), 1)[0]; }
      if (M.soIda() && c.volta.indexOf(id) >= 0) { furos[t.tipo]++; return p.volta.splice(p.volta.indexOf(id), 1)[0]; }
      if (!p.cards[id]) { furos[t.tipo]++; return id; }
    }
  }
  if (REGRA === 'varia') { const w = pesosDosTextos(); c.pesoDoTexto = id => w.get(id) || 1; }
  if (REGRA === 'peso') c.pesoDoTexto = M.pesosDosTextos(ativos(), p.cards, p.arquivados, p.lidos);
  ultimaChance = M.chanceDoProximoNovo(c);
  const e = M.escolherProximo(c);
  if (!e || e.grupo === 'novo') return proximoNovo();
  if (e.fila === 'volta') return p.volta.splice(p.volta.indexOf(e.id), 1)[0];
  return p.ida.splice(p.ida.indexOf(e.id), 1)[0];
}
function responder(id) {
  let est = p.cards[id];
  const estreia = !est;
  if (estreia) { est = M.estadoInicialDo({ id }); est.estreouNa = p.respostas; est.nasceu = AGORA; est.doTexto = DOS_TEXTOS.has(id); p.cards[id] = est; }
  const naVolta = M.naVolta(est), ultimaAntes = est.ultima;
  const f = M.faseDe(est);
  const r = { acertou: Math.random() < (estreia ? 0.55 : (ACERTO[est.etapa] || 0.85)), modo: f.modo, direcao: f.direcao };
  M.registrar(est, r);
  p.respostas++;
  if (naVolta && r.acertou && ultimaAntes) {
    const dias = (Date.parse(est.ultima) - Date.parse(ultimaAntes)) / 864e5;
    if (dias > esperaDe(id)) p.esperas[id] = dias;
  }
  ultimos = ultimos.concat([id]).slice(-M.INTERVALO_MINIMO);
  const dia = new DataReal(AGORA).toISOString().slice(0, 10);
  const g = p.diario[dia] || (p.diario[dia] = { n: 0, ok: 0 });
  g.n++; if (r.acertou) g.ok++;
  est.naFila = { desde: p.respostas, distancia: M.distanciaNaFila(est, r) };
  if (!est.fechouIda && M.idaFechada(id, p.cards, p.arquivados)) est.fechouIda = AGORA;
  if (M.filaDe(est) === 'esPt' && !M.soIda()) p.ida.push(id); else p.volta.push(id);
  return estreia;
}

lerVersos();
const PRONTOS = FEITOS.length;   // já dava para ler no primeiro dia
const SESSOES = [[8, 30], [12, 30], [18, 30], [21, 30]];
const pad = (x, n) => String(x).padStart(n);
const DIARIO = [];
for (let d = 0; d < DIAS; d++) {
  let novos = 0, n = 0, nIda = 0, somaIda = 0;
  for (const [hora, quantas] of SESSOES) {
    AGORA = inicio + d * 864e5 + (hora - 11) * 36e5;
    for (let k = 0; k < quantas; k++) {
      AGORA += 20000;
      const id = escolher();
      const eraIda = p.cards[id] && M.filaDe(p.cards[id]) === 'esPt';
      if (responder(id)) novos++; else if (eraIda) nIda++;
      lerVersos();
      somaIda += p.ida.length; n++;
    }
  }
  DIARIO.push({ d: d + 1, novos, nIda, ida: somaIda / n });
  if (!CALADO && (TODOS || (d + 1) % 20 === 0))
    console.log('dia ' + pad(d + 1, 3) + '  novos ' + pad(novos, 3) + '  ida ' + pad(Math.round(somaIda / n), 3) + '  respostas na ida ' + pad(nIda, 3) +
      '  textos lidos ' + FEITOS.length + '  ativos: ' + ativos().map(t => t.tipo + ' ' + M.versosVistos(t, p.lidos) + '/' + M.versosDoTexto(t).length).join(', '));
}

const media = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const med = a => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);
const resumo = {};
for (const tipo of ['poema', 'prosa']) {
  const f = FEITOS.filter(x => x.tipo === tipo);
  resumo[tipo] = { textos: f.length, dias: media(f.map(x => x.dias)), porPalavra: f.reduce((a, x) => a + x.dias, 0) / (f.reduce((a, x) => a + x.faltavam, 0) || 1),
    faltavam: media(f.map(x => x.faltavam)), versosDia: VERSOS[tipo] / DIAS, furos: furos[tipo] };
}
const meio = Object.values(p.cards).filter(e => e.nasceu && e.nasceu > inicio + 10 * 864e5 && e.nasceu < inicio + (DIAS - 15) * 864e5 && e.fechouIda);
const ateIda = doTexto => med(meio.filter(e => !!e.doTexto === doTexto).map(e => (e.fechouIda - e.nasceu) / 864e5));
resumo.geral = { novosDia: media(DIARIO.filter(r => r.d > 10).map(r => r.novos)), ida: media(DIARIO.filter(r => r.d > 10).map(r => r.ida)),
  idaTexto: ateIda(true), idaOutras: ateIda(false) };
if (tem('json')) { console.log(JSON.stringify(resumo)); process.exit(0); }
console.log('\nregra: ' + REGRA + (REGRA === 'varia' ? ' (' + PESO + ' a ' + FIM + ', poucas = ' + POUCAS + ')' : '') + ' · ' + DIAS + ' dias · sabe ' + Math.round(SABE * 100) + '% das palavras dos textos');
for (const tipo of ['poema', 'prosa']) {
  const r = resumo[tipo];
  console.log('  ' + tipo + ': ' + r.textos + ' lidos · ' + r.dias.toFixed(1) + ' dias por texto (' + r.faltavam.toFixed(0) + ' palavras faltando, ' + r.porPalavra.toFixed(2) +
    ' dia por palavra) · ' + r.versosDia.toFixed(2) + ' versos/dia · furos ' + r.furos);
}
console.log('  prontos no primeiro dia: ' + PRONTOS + ' · textos que entraram em estudo: ' + trocas + ' · dia do último lido: ' + Math.round(FEITOS.length ? FEITOS[FEITOS.length - 1].fim : 0));
console.log('  cards novos por dia: ' + resumo.geral.novosDia.toFixed(1) + ' · ida média: ' + resumo.geral.ida.toFixed(0) +
  ' · da estreia ao fim da ida (mediana): palavra de texto ' + resumo.geral.idaTexto.toFixed(1) + ' d, outras ' + resumo.geral.idaOutras.toFixed(1) + ' d');
