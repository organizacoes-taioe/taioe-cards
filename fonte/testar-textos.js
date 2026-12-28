#!/usr/bin/env node
/* ────────────────────────────────────────────────────────────────
   fonte/testar-textos.js — confere no motor os textos da Biblioteca
   (PLANO.md, seção 9): o card de leitura, a fila dos textos (os 3 com menos palavras
   faltando e o pedido na Biblioteca), os versos prontos e o rodízio das palavras. Node puro; sai
   com 1 se alguma conferência falhar.

   Uso:  node fonte/testar-textos.js
   ──────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const janela = {};
new Function('window', fs.readFileSync(path.join(RAIZ, 'js', 'motor.js'), 'utf8'))(janela);
const M = janela.Motor;

let falhas = 0, feitas = 0;
function ok(cond, msg) {
  feitas++;
  if (!cond) { falhas++; console.log('  ✗ ' + msg); }
}
function secao(t) { console.log('\n  ' + t); }

const IDA = M.direcoes().ida, VOLTA = M.direcoes().volta;
const dominado = id => ({ id, etapa: 'dominado', vistas: 5, acertos: 5, erros: 0, dominadoEm: '2026-10-01T10:00:00Z' });
const visto = id => ({ id, etapa: 'multipla', vistas: 1, acertos: 0, erros: 1 });

/* ═══════════ 1. o card de leitura ═══════════ */
secao('card de leitura');
M.usarTransparencias([
  { id: 'r1', tipo: 'palavra', leitura: true },
  { id: 'r2', tipo: 'palavra', leitura: true, transp: 'parecida' },
  { id: 'c1', tipo: 'palavra' }
]);
M.usarExtras({});
ok(M.ehLeitura('r1') && !M.ehLeitura('c1'), 'ehLeitura distingue o card de leitura');
ok(M.transparenteTotal('r2'), 'a «parecida» de leitura conta como total');
ok(M.transparencia({ id: 'r2', transp: 'parecida', leitura: true }) === 'total', 'transparencia() também');

let est = M.estadoInicial('r1');
const responder = (e, acertou) => M.registrar(e, { acertou, modo: M.modoDe(e), direcao: M.direcaoDe(e), resposta: 'x' });
ok(M.direcaoDe(est) === IDA && M.modoDe(est) === 'multipla', 'estreia na ida, em múltipla escolha');
responder(est, true);
ok(est.etapa === 'escrita', 'a múltipla certa leva à escrita');
for (let i = 0; i < 3 && est.etapa !== 'dominado'; i++) responder(est, true);
ok(est.etapa === 'dominado', 'a ida fechada já é o domínio (sem volta)');
ok(!!est.dominadoEm && !!est.voltaEm, 'ganha a data do domínio e a da volta');
ok(M.direcaoDe(est) === IDA && M.modoDe(est) === 'escrita', 'a revisão do dominado é na ida, por escrito');
responder(est, false);
ok(est.etapa === 'dominado', 'errar a revisão não tira o domínio');

let comum = M.estadoInicial('c1');
responder(comum, true);
for (let i = 0; i < 3 && comum.etapa === 'escrita'; i++) responder(comum, true);
ok(comum.etapa === 'inversa-multipla', 'o card comum continua indo para a volta');
const dpn = M.dominioPorNivel([{ id: 'r1', nivel: 'C2', leitura: true }], { r1: est });
ok(dpn.C2 === 0.5, 'o card de leitura fica fora do domínio por nível');

/* ═══════════ 2. versos prontos ═══════════ */
secao('versos prontos');
M.usarTransparencias([]);
const poema = (id, fila, versos) => ({
  id, fila, tipo: 'poema', titulo: id, autor: 'x',
  blocos: [versos.map(r => ({ t: r.join(' '), requer: r }))],
  requerTodas: [...new Set(versos.flat())]
});
const P1 = poema('p1', 1, [['a', 'b'], [], ['c'], ['d']]);
ok(M.versosProntos(P1, {}) === 0, 'nada sabido, nada pronto');
ok(M.versosProntos(P1, { a: dominado('a') }) === 0, 'meio verso não basta');
ok(M.versosProntos(P1, { a: dominado('a'), b: dominado('b') }) === 1,
  'verso 1 pronto; o verso sem palavra de card espera o seguinte');
ok(M.versosProntos(P1, { a: dominado('a'), b: dominado('b'), c: dominado('c') }) === 3, 'com o 3, vêm o 2 e o 3');
ok(M.versosProntos(P1, { a: dominado('a'), b: dominado('b'), c: dominado('c'), d: dominado('d') }) === 4, 'o poema inteiro');
ok(M.versosProntos(P1, { a: dominado('a'), b: dominado('b') }, { c: { ativo: true, em: '2026-10-01T00:00:00Z' } }) === 3,
  'a palavra arquivada («Já conheço») conta como sabida');
const naVolta = id => ({ id, etapa: 'inversa-multipla', vistas: 4, acertos: 4, erros: 0 });
const naIda = id => ({ id, etapa: 'escrita', vistas: 2, acertos: 2, erros: 0 });
ok(M.versosProntos(P1, { a: naVolta('a'), b: dominado('b') }) === 1,
  'a palavra com a ida fechada (já na volta) conta: o verso espera só o reconhecimento');
ok(M.versosProntos(P1, { a: naIda('a'), b: dominado('b') }) === 0, 'a palavra ainda na ida não conta');
ok(M.andamentoDoTexto(P1, { a: naVolta('a'), b: naIda('b') }).faltam === 3, 'o andamento conta as que faltam reconhecer');
const P0 = poema('p0', 0, [[], ['a']]);
ok(M.versosProntos(P0, {}) === 0 && M.versosProntos(P0, { a: dominado('a') }) === 2, 'o primeiro verso vazio vem com o segundo');
ok(M.versosVistos(P1, { 'p1#1': 'x', 'p1#3': 'y' }) === 3 && M.versosVistos(P1, { p1: 'x' }) === 4, 'versosVistos lê os lidos');
/* relato do Gere, 22/11/2026: palavra de verso já lido que volta a faltar não trava os seguintes */
ok(M.versosProntos(P1, { a: naIda('a'), b: dominado('b'), c: dominado('c') }) === 0, 'sem os lidos, a palavra que voltou trava');
ok(M.versosProntos(P1, { a: naIda('a'), b: dominado('b'), c: dominado('c') }, {}, 1) === 3,
  'com o verso 1 já lido, os seguintes abrem pelas palavras deles');
ok(M.versosProntos(P1, { a: naIda('a'), b: dominado('b') }, {}, 1) === 1, 'e esperam as palavras deles');
const and1 = M.andamentoDoTexto(P1, { a: naIda('a'), b: dominado('b') }, {}, 1);
ok(and1.faltam === 2 && and1.quais.join() === 'c,d', 'o andamento com os lidos conta só os versos não lidos, e diz quais');

/* ═══════════ 3. a fila: os 3 com menos palavras faltando (28/12/2026) ═══════════ */
secao('a fila dos textos');
const P2 = poema('p2', 2, [['e'], ['f']]);
const P3 = poema('p3', 3, [['g'], ['h']]);
const SEM_FILA = Object.assign(poema('livre', undefined, [['i']]), { fila: undefined });
const TEXTOS = [P3, SEM_FILA, P2, P1];
const ids = l => l.map(t => t.id).join();
const fila = (textos, estados, lidos, escolha) => ids(M.filaDosTextos(escolha || null, textos, estados || {}, {}, lidos || {}));
const emEstudo = (textos, estados, lidos, escolha) => ids(M.textosAtivos(escolha || null, textos, estados || {}, {}, lidos || {}));
const soltam = (textos, estados, lidos, escolha) => ids(M.textosQueSoltamPalavras(escolha || null, textos, estados || {}, {}, lidos || {}));
const todas = (...ts) => Object.fromEntries(ts.flatMap(x => x.requerTodas).map(id => [id, visto(id)]));
ok(fila(TEXTOS) === 'livre,p2,p3,p1', 'do que falta menos ao que falta mais; no empate, o campo «fila»');
ok(emEstudo(TEXTOS) === 'livre,p2,p3', 'em estudo, os 3 primeiros, sem ninguém escolher');
ok(emEstudo(TEXTOS, {}, { livre: 'x' }) === 'p2,p3,p1', 'terminou um, entra o seguinte');
ok(emEstudo(TEXTOS, {}, { livre: 'x', p1: 'x', p2: 'x', p3: 'x' }) === '', 'todos lidos: nenhum');
ok(fila(TEXTOS, { a: dominado('a'), b: dominado('b'), c: dominado('c'), d: dominado('d') }) === 'p1,livre,p2,p3', 'a troca é na hora: o que passou a faltar menos vai para a frente');
ok(fila(TEXTOS, {}, { 'p3#1': 'x' }) === 'p3,livre,p2,p1', 'no empate, o que já começou a ser lido');
ok(fila(TEXTOS, {}, {}, { textos: ['p1'], em: 'z', propria: true }) === 'livre,p2,p3,p1', 'a escolha que a pessoa fazia até 28/12/2026 não vale mais');
ok(fila(TEXTOS, {}, {}, { textos: [], em: 'z', propria: true }) === 'livre,p2,p3,p1', 'nem o «nenhum texto»');

{ /* a conta rápida da fila é a mesma da tela: palavra repetida em dois versos, verso lido, palavra sem card */
  const R = poema('r', undefined, [['a', 'b'], ['a', 'c'], ['+w', 'd']]);
  const S = n => poema('s' + n, undefined, [Array.from({ length: n }, (_, i) => 's' + n + i)]);
  const T7 = [S(1), S(2), S(3), S(4), S(5), S(6), R];
  for (const [est, lid] of [[{}, {}], [{}, { 'r#1': 'x' }], [{ a: dominado('a') }, { 'r#1': 'x' }], [{ d: dominado('d') }, { 'r#2': 'x' }]]) {
    const n = M.faltamNoTexto(R, est, {}, M.versosVistos(R, lid)).length;
    const f = M.filaDosTextos(null, T7, est, {}, lid).map(t => M.faltamNoTexto(t, est, {}, M.versosVistos(t, lid)).length);
    ok(f.every((x, i) => !i || f[i - 1] <= x), 'a fila sai em ordem com ' + n + ' faltando no texto conferido: ' + f.join());
  }
}

/* ═══════════ 3b. o texto pedido na Biblioteca ═══════════ */
secao('o texto pedido na Biblioteca');
const pedir = (...ts) => M.escolhaDosPedidos(ts, 0);
ok(JSON.stringify(pedir(P1)) === '{"textos":["pedido:p1"],"em":"1970-01-01T00:00:00.000Z","propria":true}', 'o formato que o servidor guarda');
ok(emEstudo(TEXTOS, {}, {}, pedir(P1)) === 'p1,livre,p2', 'o pedido passa na frente');
ok(fila(TEXTOS, {}, {}, pedir(P1, P3)) === 'p1,p3,livre,p2', 'dois pedidos, na ordem');
ok(fila(TEXTOS, {}, { p1: 'x' }, pedir(P1)) === 'livre,p2,p3', 'terminado, o pedido acaba');
ok(fila(TEXTOS, {}, {}, { textos: ['pedido:velho', 'pedido:p1', 'pedido:p1'], em: 'z', propria: true }) === 'p1,livre,p2,p3', 'o que saiu do baralho e o repetido não contam');

/* ═══════════ 4. o rodízio das palavras ═══════════ */
secao('palavras dos textos');
const rod = M.palavrasDosTextos([P1, P2], { a: visto('a') }, {});
ok(rod.join() === 'b,e,c,f,d', 'na ordem de leitura, em rodízio entre os textos, sem as já vistas: ' + rod.join());
M.usarTransparencias([{ id: 'e', tipo: 'palavra', transp: 'total' }]);
ok(M.palavrasDosTextos([P2], {}, {}).join() === 'f', 'a transparente total não estreia');
M.usarTransparencias([]);

/* ═══════════ 5. as partes de um texto longo (PLANO.md §9.6) ═══════════ */
secao('partes de um texto longo');
const parte = (n, fila) => Object.assign(poema('obra-' + n, fila, [['q' + n]]), { obra: 'obra', parte: n, trecho: 'I, ' + n });
const PT1 = parte(1), PT2 = parte(2), PT3 = parte(3);
const COM_PARTES = [PT3, P1, PT1, PT2];
ok(M.partesDaObra('obra', COM_PARTES).map(t => t.parte).join() === '1,2,3', 'as partes da obra, em ordem');
ok(M.parteDaVez('obra', COM_PARTES, {}) === PT1, 'a parte da vez é a primeira que não terminou');
ok(M.parteDaVez('obra', COM_PARTES, { 'obra-1': 'x' }) === PT2, 'terminada a 1, a da vez é a 2');
ok(M.parteDaVez('obra', COM_PARTES, { 'obra-1': 'x', 'obra-2': 'x', 'obra-3': 'x' }) === null, 'todas lidas: nenhuma');
ok(M.parteSeguinte(PT1, COM_PARTES) === PT2 && M.parteSeguinte(PT3, COM_PARTES) === null, 'a seguinte, e a última sem seguinte');
ok(M.parteSeguinte(P1, COM_PARTES) === null, 'texto que não é parte não tem seguinte');
ok(M.textoEscolhivel(PT1, COM_PARTES, {}) && !M.textoEscolhivel(PT2, COM_PARTES, {}), 'só a parte da vez pode ser escolhida');
ok(M.textoEscolhivel(PT2, COM_PARTES, { 'obra-1': 'x' }) && !M.textoEscolhivel(PT1, COM_PARTES, { 'obra-1': 'x' }),
  'terminada a 1, a 2 passa a ser escolhível, e a 1 não');
ok(M.textoEscolhivel(P1, COM_PARTES, {}), 'o texto comum continua escolhível');
ok(fila(COM_PARTES) === 'obra-1,p1', 'na fila, só a parte da vez');
ok(fila(COM_PARTES, {}, { 'obra-1': 'x' }) === 'obra-2,p1', 'terminada a 1, a 2 entra sozinha');
ok(fila(COM_PARTES, { a: dominado('a'), b: dominado('b'), c: dominado('c'), d: dominado('d') }, { 'obra-1': 'x' }, pedir(PT1)) === 'obra-2,p1', 'o pedido vale até a obra terminar');
ok(fila(COM_PARTES, {}, { 'obra-1': 'x', 'obra-2': 'x', 'obra-3': 'x' }, pedir(PT1)) === 'p1', 'terminada a obra, o pedido acaba');

/* ═══════════ 6. sempre palavra de texto em jogo (29/10, 29/11 e 28/12/2026) ═══════════ */
secao('as palavras do texto que vem adiante');
ok(soltam(TEXTOS, {}) === 'livre,p2,p3', 'com palavra por estrear nos 3, só eles');
ok(soltam(TEXTOS, todas(SEM_FILA, P2)) === 'livre,p2,p3', 'mesmo que dois já tenham soltado as deles');
ok(soltam(TEXTOS, todas(SEM_FILA, P2, P3)) === 'livre,p2,p3,p1', 'acabadas as dos 3, adianta as do próximo da fila');
ok(soltam(TEXTOS, todas(SEM_FILA, P1, P2, P3)) === 'livre,p2,p3', 'nada mais por estrear em lugar nenhum');
ok(emEstudo(TEXTOS, todas(SEM_FILA, P2, P3)) === 'livre,p2,p3', 'o que adianta palavras não entra em estudo: o verso dele espera');
const Q = poema('q', 4, [['z1', 'z2', 'z3', 'z4', 'z5']]);
ok(soltam([P3, SEM_FILA, P2, P1, Q], todas(SEM_FILA, P1, P2, P3)) === 'livre,p2,p3,q', 'um de cada vez, na ordem da fila');
ok(soltam(COM_PARTES, todas(PT1, P1)) === 'obra-1,p1,obra-2', 'com a fila inteira em jogo, a parte seguinte da obra');
ok(soltam(COM_PARTES, todas(PT1, PT2, P1)) === 'obra-1,p1,obra-3', 'e a de depois');
ok(M.palavrasDosTextos(M.textosQueSoltamPalavras(null, TEXTOS, todas(SEM_FILA, P2, P3), {}, {}), todas(SEM_FILA, P2, P3), {}).join() === 'a,b,c,d', 'as palavras de adiante entram na ordem de leitura');

/* ═══════════ a palavra que segura o verso (27/11/2026) ═══════════ */
secao('a palavra que segura o verso');
{
  const T = { id: 'ps', blocos: [[{ t: '1', requer: ['a', 'b'] }, { t: '2', requer: ['c'] }, { t: '3', requer: ['d', 'e'] }]] };
  const naIdaS = id => ({ id, etapa: 'escrita', vistas: 2, acertos: 2, erros: 0 });
  ok(M.palavraQueSeguraVerso(T, { a: naIdaS('a') }, {}, 0) === null, 'faltam duas no verso: nenhuma segura');
  ok(M.palavraQueSeguraVerso(T, { a: dominado('a'), b: naIdaS('b') }, {}, 0) === 'b', 'falta uma: é ela');
  ok(M.palavraQueSeguraVerso(T, { a: dominado('a'), b: dominado('b'), c: naIdaS('c') }, {}, 1) === 'c', 'conta a partir dos versos lidos');
  ok(M.palavraQueSeguraVerso(T, { c: dominado('c'), d: dominado('d') }, {}, 1) === 'e', 'pula o verso pronto e acha a do seguinte');
  ok(M.palavraQueSeguraVerso({ id: 'pz', blocos: [[{ t: '1', requer: ['+x'] }]] }, {}, {}, 0) === null, 'palavra sem card: nada a trazer');
  ok(M.palavraQueSeguraVerso(T, { a: dominado('a'), b: dominado('b'), c: dominado('c'), d: dominado('d'), e: dominado('e') }, {}, 0) === null, 'tudo pronto: nada');
}

/* ═══════════ o peso da palavra que o texto espera (27/12/2026) ═══════════ */
secao('o peso da palavra que o texto espera');
{
  const T = { id: 'pw', blocos: [[{ t: '1', requer: ['a', 'b'] }, { t: '2', requer: ['c'] }, { t: '3', requer: ['d', '+x'] }]] };
  const naIdaW = id => ({ id, etapa: 'escrita', vistas: 2, acertos: 2, erros: 0 });
  const est = { a: dominado('a'), b: naIdaW('b'), c: naIdaW('c') };
  const w = M.pesosDosTextos([T], est, {}, {});
  ok(w('b') === M.PESO_DO_TEXTO && w('c') === M.PESO_DO_TEXTO && w('d') === M.PESO_DO_TEXTO, 'toda palavra que falta no texto inteiro pesa, e não só a do próximo verso');
  ok(w('a') === 1 && w('zz') === 1 && w('+x') === 1, 'a que já fecha a ida, a de fora e a sem card não pesam');
  ok(M.pesosDosTextos([T], est, {}, { 'pw#1': 1 })('b') === 1, 'palavra de verso já lido não pesa');
  ok(M.pesosDosTextos([], est, {}, {}) === null && M.pesosDosTextos([T], est, {}, { pw: 1 }) === null, 'sem texto ativo, ou com o texto lido, nada');
  /* na ida, entre dois que já cumpriram a distância, sai o do texto mesmo tendo esperado menos */
  const fila = { x: Object.assign(naIdaW('x'), { naFila: { desde: 0, distancia: 60 } }), b: Object.assign(naIdaW('b'), { naFila: { desde: 30, distancia: 60 } }) };
  ok(M.escolherNaFila(['x', 'b'], fila, 100) === 0 && M.escolherNaFila(['x', 'b'], fila, 100, w) === 1, 'na ida, a palavra do texto passa na frente');
  ok(M.escolherNaFila(['x', 'b'], fila, 70, w) === 0, 'mas não antes de cumprir a distância, se outro já cumpriu');
}

console.log('\n  ' + feitas + ' conferências' + (falhas ? ', ' + falhas + ' falharam' : ', todas passaram') + '\n');
process.exit(falhas ? 1 : 0);
