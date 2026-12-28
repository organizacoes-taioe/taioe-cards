#!/usr/bin/env node
/* ────────────────────────────────────────────────────────────────
   fonte/estoque-de-textos.js — quantos textos o Gere ainda tem para escolher com poucas palavras
   faltando (pedido dele, 27/12/2026: «garantir que sempre tenha textos com poucas palavras
   faltando para eu escolher»). Usa o motor e os textos de verdade e o progresso dele, que o
   workflow Pendências do taioe-infra exporta (estoque-<curso>.json).

   Uso:  node fonte/estoque-de-textos.js <pasta-da-exportação> [--ate=5] [--lista] [--json]
     --ate=N   conta os textos a que faltam até N palavras (padrão 5)
     --lista   mostra todos os textos escolhíveis, do que falta menos ao que falta mais
     --json    a saída que a conferência semanal lê (taioe/rotinas/estoque/estoque.py)
   ──────────────────────────────────────────────────────────────── */
'use strict';
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..');
const args = process.argv.slice(2);
const pasta = args.find(a => !a.startsWith('--'));
const ATE = Number((args.find(a => a.startsWith('--ate=')) || '--ate=5').slice(6));
const LISTA = args.includes('--lista'), JSON_ = args.includes('--json');
if (!pasta) { console.error('uso: node fonte/estoque-de-textos.js <pasta-da-exportação>'); process.exit(2); }

const CURSOS = { 'es-pt': { lingua: 'es' }, 'la-pt': { lingua: 'la', modo: 'trilhas', escada: 'mortas' } };
const carregar = (arq, janela) => new Function('window', fs.readFileSync(path.join(RAIZ, arq), 'utf8'))(janela);
const saida = {};

for (const [curso, c] of Object.entries(CURSOS)) {
  const arq = path.join(pasta, 'estoque-' + curso + '.json');
  if (!fs.existsSync(arq)) { if (!JSON_) console.log(curso + ': sem exportação'); continue; }
  const dados = JSON.parse(fs.readFileSync(arq, 'utf8'));
  const janela = {};   // um motor por curso: ele guarda o baralho em uso
  carregar('js/motor.js', janela);
  carregar('public/cards/data/cards-' + curso + '.js', janela);
  carregar('public/cards/data/textos-' + c.lingua + '.js', janela);
  const M = janela.Motor;
  /* a mesma preparação do app.js: baralho, modo, escada, transparências e extras */
  M.usarBaralho(c.lingua, 'pt');
  M.usarModo(c.modo || 'livre');
  M.usarEscada(c.escada || 'vivas');
  const cards = janela.BARALHOS[c.lingua].cards.map(x => M.formaDoCard(x, 0));
  const porId = new Map(cards.map(x => [x.id, x]));
  M.usarTransparencias(cards);
  const x = dados.extras || {}, reativados = {};
  for (const [id, em] of Object.entries(x.reativados || {})) if (!String(em).startsWith('-')) reativados[id] = em;
  M.usarExtras({ nivelamento: x.nivelamento, reativados });
  const estados = {};
  for (const e of dados.estados || []) estados[e.id] = e;
  const lidos = (x.textos || {}).lidos || {}, arquivados = x.arquivados || {};
  const textos = janela.TEXTOS[c.lingua].textos;
  const abertos = textos.filter(t => M.textoEscolhivel(t, textos, lidos)).map(t => {
    const a = M.andamentoDoTexto(t, estados, arquivados, M.versosVistos(t, lidos));
    return { id: t.id, faltam: a.faltam, versos: a.versos, prontos: a.prontos,
      quais: a.quais.slice(0, ATE).map(id => (porId.get(id) || {})[c.lingua] || id) };
  }).sort((a, b) => a.faltam - b.faltam);
  const perto = abertos.filter(t => t.faltam <= ATE);
  saida[curso] = { exportado_em: dados.exportado_em, estados: (dados.estados || []).length, textos: textos.length,
    escolhiveis: abertos.length, ate: ATE, perto: perto.length, lista: LISTA || !JSON_ ? abertos : perto };
  if (!JSON_) {
    console.log(curso + ': ' + perto.length + ' de ' + abertos.length + ' textos por ler com até ' + ATE + ' palavras faltando (' + dados.exportado_em + ')');
    for (const t of LISTA ? abertos : abertos.slice(0, 12)) console.log('  ' + String(t.faltam).padStart(3) + '  ' + t.id + (t.faltam <= ATE && t.quais.length ? ' (' + t.quais.join(', ') + ')' : ''));
  }
}
if (JSON_) console.log(JSON.stringify(saida));
if (!Object.keys(saida).length) process.exit(1);
