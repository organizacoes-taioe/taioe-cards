#!/usr/bin/env node
/* fonte/testar-volta.js — o fim dos degraus (19/12/2026): confere, com o motor real, o peso de
   cada card no sorteio da volta, o regulador do card novo e a escolha entre ida e volta. */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const w = {};
new Function('window', fs.readFileSync(path.join(__dirname, '..', 'js', 'motor.js'), 'utf8'))(w);
const M = w.Motor;
M.usarBaralho('es', 'pt');
const AGORA = Date.parse('2026-12-19T12:00:00Z');
const ha = dias => new Date(AGORA - dias * 864e5).toISOString();
const card = (id, o) => Object.assign({ id, etapa: 'dominado', vistas: 10, acertos: 9, erros: 1, seguidas: 3, errosSeguidos: 0, ultima: ha(5) }, o);
let n = 0;
const ok = (cond, nome) => { assert.ok(cond, nome); n++; };

/* o peso */
const p = (o, espera) => M.pesoNaVolta(card('a', o), espera, AGORA);
ok(p({ ultima: ha(3) }, 90) < p({ ultima: ha(3) }, 3) / 100, 'quem aguentou 90 dias e apareceu há 3 quase não entra');
ok(p({ ultima: ha(10) }, 3) > p({ ultima: ha(2) }, 3), 'parado há mais tempo, mais chance');
ok(p({ erros: 5 }, 5) > p({ erros: 0 }, 5), 'quem erra mais, mais chance');
ok(p({ erros: 2, vistas: 10, errosSeguidos: 1, seguidas: 0 }, 5) > p({ erros: 2, vistas: 10, seguidas: 4 }, 5), 'o erro recente pesa mais que o antigo');
ok(p({ vistas: 4, acertos: 4, erros: 0 }, 5) > p({ vistas: 30, acertos: 30, erros: 0 }, 5), 'quem apareceu menos, mais chance');
ok(p({ ultima: ha(400) }, 3) > p({ ultima: ha(40) }, 3), 'depois do teto o tempo ainda conta');
ok(M.taxaDeErro(card('a', { erros: 0 })) === 0 && M.taxaDeErro(card('a', { errosSeguidos: 2, seguidas: 0 })) >= 0.75, 'a taxa de erro');

/* depois de um erro: nas vivas, 1/10 da maior espera; nas mortas, o piso (01/01/2027) */
const errou = { errosSeguidos: 1, seguidas: 0 };
const quase = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(a, b);
ok(p(Object.assign({ ultima: ha(0.3) }, errou), 14) < p(Object.assign({ ultima: ha(0.3) }, errou), 0.1) / 50, 'quem aguentou 14 dias e errou não volta em horas');
ok(p(Object.assign({ ultima: ha(3) }, errou), 30) > 50 * p({ ultima: ha(3) }, 30), 'mas volta bem antes de quem não errou');
M.usarEscada('mortas');
ok(quase(p(Object.assign({ ultima: ha(0.3) }, errou), 14), p(Object.assign({ ultima: ha(0.3) }, errou), 0)), 'nas mortas, depois do erro a maior espera não conta');
M.usarEscada('vivas');

/* os últimos respondidos saem das datas: valem também com o app reaberto */
const recentes = {};
for (let i = 0; i < 10; i++) recentes['r' + i] = card('r' + i, { ultima: ha(10 - i) });
recentes.nunca = card('nunca', { vistas: 0, ultima: undefined });
assert.deepStrictEqual(M.ultimosRespondidos(recentes), ['r4', 'r5', 'r6', 'r7', 'r8', 'r9']); n++;
ok(M.ultimosRespondidos({}).length === 0, 'sem resposta nenhuma, lista vazia');

/* quem está na volta */
ok(M.naVolta(card('a')) && M.naVolta(card('a', { etapa: 'inversa-multipla' })) && !M.naVolta(card('a', { etapa: 'escrita' })), 'nas vivas, a volta começa quando a ida fecha');
ok(!M.naVolta(card('a', { vistas: 0 })), 'card nunca visto não está na volta');
M.usarModo('trilhas');
ok(M.naVolta(card('a', { etapa: 'multipla' })), 'nas mortas, o card já estreia na volta');
M.usarModo('fila');

/* o regulador */
const estados = {};
for (let i = 0; i < 40; i++) estados['i' + i] = card('i' + i, { etapa: 'escrita' });
for (let i = 0; i < 200; i++) estados['v' + i] = card('v' + i);
const alvo = { esPt: 40 };
const fortes = () => 30, fracos = id => (Number(id.slice(1)) < 150 && id[0] === 'v' ? 0 : 30);
ok(Math.abs(M.chanceDoNovo(estados, alvo, {}, fortes) - 0.5) < 1e-9, 'ida na meta e nenhum fresco: a chance vai ao teto');
ok(Math.abs(M.chanceDoNovo(estados, alvo, {}, fracos) - M.CHANCE_MINIMA) < 1e-9, 'muitos frescos seguram o card novo no piso');
const sessenta = id => (id[0] === 'v' && Number(id.slice(1)) < 60 ? 0 : 30);
ok(Math.abs(M.chanceDoNovo(estados, alvo, {}, sessenta) - M.CHANCE_NA_META) < 1e-9, 'ida na meta e 60 frescos: a chance da meta');

/* a escolha */
const ctx = (extra) => Object.assign({ agora: new Date(AGORA).toISOString(), estados, arquivados: {}, alvo, respostas: 1000, temIneditos: false,
  livres: { esPt: ['i0', 'i1'], ptEs: [] }, volta: ['v0', 'v1', 'v2'], esperaDe: fortes }, extra);
let ida = 0, volta = 0;
for (let i = 0; i < 2000; i++) { const e = M.escolherProximo(ctx()); if (e.fila === 'esPt') ida++; else if (e.fila === 'volta') volta++; }
ok(ida + volta === 2000 && Math.abs(ida / 2000 - M.SORTEIO.parteDaIda) < 0.05, 'das revisões, 40% para a ida');
ok(M.escolherProximo(ctx({ livres: { esPt: [], ptEs: [] } })).fila === 'volta', 'sem ida pronta, vem a volta');
ok(M.escolherProximo(ctx({ volta: [] })).fila === 'esPt', 'sem volta pronta, vem a ida');
ok(M.escolherProximo(ctx({ volta: [], livres: { esPt: [], ptEs: [] } })) === null, 'sem nada pronto, nada');
ok(M.escolherProximo(ctx({ volta: [], livres: { esPt: [], ptEs: [] }, temIneditos: true })).grupo === 'novo', 'só inéditos: card novo');

/* o sorteio segue os pesos */
const dois = { x: card('x', { ultima: ha(20) }), y: card('y', { ultima: ha(20) }) };
let x = 0;
for (let i = 0; i < 3000; i++) if (M.sortearDaVolta(['x', 'y'], id => dois[id], id => (id === 'x' ? 4 : 120), AGORA) === 'x') x++;
ok(x > 2900, 'entre dois parados há 20 dias, sai quase sempre o que só aguentou 4');

/* a palavra que um texto espera pesa mais no sorteio (27/12/2026) */
let y = 0;
for (let i = 0; i < 3000; i++) if (M.sortearDaVolta(['x', 'y'], id => dois[id], () => 4, AGORA, id => (id === 'y' ? M.PESO_DO_TEXTO : 1)) === 'y') y++;
ok(Math.abs(y / 3000 - M.PESO_DO_TEXTO_NA_VOLTA / (M.PESO_DO_TEXTO_NA_VOLTA + 1)) < 0.03, 'entre dois iguais, o do texto sai na proporção do peso da volta');

/* a regra antiga continua lá */
M.usarDegraus(true);
ok(!M.semDegraus() && M.escolherProximo(ctx({ vencidos: 0 })).fila !== 'volta', 'usarDegraus(true) devolve a regra antiga');
M.usarDegraus(false);
console.log('testar-volta: ' + n + ' conferências, tudo certo');
