#!/usr/bin/env node
/* ────────────────────────────────────────────────────────────────
   fonte/testar-textos.js — confere no motor os textos da Biblioteca
   (PLANO.md, seção 9): o card de leitura, a escolha dos textos (o automático
   e a da pessoa), os versos prontos e o rodízio das palavras. Node puro; sai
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

/* ═══════════ 3. a escolha ═══════════ */
secao('escolha dos textos');
const P2 = poema('p2', 2, [['e'], ['f']]);
const P3 = poema('p3', 3, [['g'], ['h']]);
const SEM_FILA = Object.assign(poema('livre', undefined, [['i']]), { fila: undefined });
const TEXTOS = [P3, SEM_FILA, P2, P1];
const AGORA = Date.parse('2026-10-20T12:00:00Z');

let e = M.escolhaDosTextos(null, TEXTOS, {}, {}, {}, AGORA);
ok(e.textos.length === 1 && e.textos[0] === 'p1' && e.propria === false, 'sem escolha, o primeiro da fila');
ok(M.escolhaDosTextos(e, TEXTOS, {}, {}, {}, AGORA + 1000) === e, 'nada mudou: o mesmo objeto (nada a gravar)');
const sabeP1 = { a: dominado('a'), b: dominado('b'), c: dominado('c') };
ok(M.escolhaDosTextos(null, TEXTOS, sabeP1, {}, {}, AGORA).textos[0] === 'p2', 'pula o automático que já lê pela metade');
ok(M.escolhaDosTextos(e, TEXTOS, sabeP1, {}, {}, AGORA) === e, 'o automático em andamento não troca por saber muito');
const terminouP1 = { p1: '2026-10-19T00:00:00Z' };
const e2 = M.escolhaDosTextos(e, TEXTOS, sabeP1, {}, terminouP1, AGORA);
ok(e2.textos[0] === 'p2' && !e2.propria && e2 !== e, 'terminado o automático, entra o próximo da fila');
const tudo = { p1: 'x', p2: 'x', p3: 'x' };
ok(M.escolhaDosTextos(e2, TEXTOS, {}, {}, tudo, AGORA).textos.length === 0, 'fila acabada: sem texto');

const minha = { textos: ['livre', 'p3'], em: '2026-10-20T10:00:00Z', propria: true };
ok(M.escolhaDosTextos(minha, TEXTOS, {}, {}, {}, AGORA) === minha, 'a escolha da pessoa manda');
const nenhuma = { textos: [], em: '2026-10-20T10:00:00Z', propria: true };
ok(M.escolhaDosTextos(nenhuma, TEXTOS, {}, {}, {}, AGORA) === nenhuma, 'tudo desmarcado fica sem texto');
const sumiu = M.escolhaDosTextos({ textos: ['p3', 'velho'], em: 'z', propria: true }, TEXTOS, {}, {}, {}, AGORA);
ok(sumiu.textos.join() === 'p3' && sumiu.propria, 'texto que saiu do baralho sai da escolha');
ok(M.textosAtivos({ textos: ['p1', 'p3'], propria: true }, TEXTOS, {}, {}, { p1: 'x' }).map(t => t.id).join() === 'p3',
  'o texto terminado não está ativo');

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
const AUTO = [parte(1, 1), parte(2, 2)];
ok(M.escolhaDosTextos(null, AUTO, {}, {}, {}, AGORA).textos.join() === 'obra-1', 'no automático, a parte 1 primeiro');
ok(M.escolhaDosTextos(null, AUTO, { q1: dominado('q1') }, {}, {}, AGORA).textos.join() === 'obra-1',
  'o automático não pula para a parte 2 enquanto a 1 não terminou');
ok(M.escolhaDosTextos(null, AUTO, {}, {}, { 'obra-1': 'x' }, AGORA).textos.join() === 'obra-2', 'terminada a 1, vem a 2');

/* ═══════════ 6. sem gargalo entre um texto e o outro (pedido de 29/10/2026) ═══════════ */
secao('as palavras do texto que vem adiante');
const ids = l => l.map(t => t.id).join();
const soltam = (escolha, textos, estados, lidos) => M.textosQueSoltamPalavras(escolha, textos, estados, {}, lidos || {});
const minhaObra = { textos: ['obra-1'], em: 'z', propria: true };
ok(ids(soltam(minhaObra, COM_PARTES, {})) === 'obra-1', 'com palavra por estrear, só a parte ativa');
ok(ids(soltam(minhaObra, COM_PARTES, { q1: visto('q1') })) === 'obra-1,obra-2', 'todas as da parte 1 em jogo: solta a 2');
ok(ids(soltam(minhaObra, COM_PARTES, { q1: visto('q1'), q2: visto('q2') })) === 'obra-1,obra-2,obra-3',
  'a 3 vem quando a 2 também já soltou todas');
const PA = Object.assign(poema('oa-1', undefined, [['u1']]), { obra: 'oa', parte: 1 });
const PB = Object.assign(poema('oa-2', undefined, [['u2']]), { obra: 'oa', parte: 2 });
const PC = Object.assign(poema('oa-3', undefined, [['u3']]), { obra: 'oa', parte: 3 });
const obraA = { textos: ['oa-1'], em: 'z', propria: true };
ok(ids(soltam(obraA, [PA, PB, PC], { u1: visto('u1') })) === 'oa-1,oa-2', 'adiante, só até a primeira parte com palavra por estrear');
const autoP1 = { textos: ['p1'], em: 'z', propria: false };
const p1Visto = { a: visto('a'), b: visto('b'), c: visto('c'), d: visto('d') };
ok(ids(soltam(autoP1, TEXTOS, p1Visto)) === 'p1,p2', 'no automático, o próximo da fila');
/* pedido de 29/11/2026: sempre palavra de texto em jogo */
const meuP1 = { textos: ['p1'], em: 'z', propria: true };
ok(ids(soltam(meuP1, TEXTOS, p1Visto)) === 'p1,livre',
  'texto escolhido sem seguinte, todas em jogo: empresta o não escolhido com menos palavras por estrear');
ok(ids(soltam(meuP1, TEXTOS, Object.assign({ i: visto('i') }, p1Visto))) === 'p1,p2',
  'acabou o que emprestava: vem o seguinte, e no empate a ordem da fila (p2 antes de p3)');
ok(ids(soltam(meuP1, TEXTOS, Object.assign({ i: visto('i'), e: visto('e') }, p1Visto))) === 'p1,p2',
  'o que já emprestou uma continua: é o que tem menos por estrear');
ok(ids(soltam(meuP1, TEXTOS, {})) === 'p1', 'com palavra por estrear no escolhido, nada emprestado');
ok(ids(soltam(meuP1, TEXTOS, p1Visto, { livre: 'x', p2: 'x', p3: 'x' })) === 'p1', 'lidos não emprestam');
ok(ids(soltam({ textos: [], em: 'z', propria: true }, TEXTOS, p1Visto)) === '', 'com «nenhum texto», nada');
ok(ids(soltam(meuP1, [P1, PA, PB, PC], p1Visto)) === 'p1,oa-1', 'de obra em partes, só a parte da vez empresta');
ok(ids(soltam(meuP1, [P1, PA, PB, PC], p1Visto, { 'oa-1': 'x' })) === 'p1,oa-2', 'terminada a 1, empresta a 2');
const tudoVisto = Object.assign({ e: visto('e'), f: visto('f'), g: visto('g'), h: visto('h'), i: visto('i') }, p1Visto);
ok(ids(soltam(autoP1, TEXTOS, Object.assign({}, tudoVisto, { i: undefined }))) === 'p1,p2,p3,livre',
  'no automático, depois dos 2 adiante, empresta o que não está na fila');
ok(ids(soltam(meuP1, TEXTOS, tudoVisto)) === 'p1', 'nada mais por estrear em lugar nenhum: nada emprestado');
ok(ids(M.textosAtivos(meuP1, TEXTOS, {}, {}, {})) === 'p1', 'o emprestado não vira ativo: o verso espera a escolha');
ok(M.palavrasDosTextos(soltam(autoP1, TEXTOS, p1Visto), p1Visto, {}).join() === 'e,f', 'as palavras de adiante entram na fila');
ok(ids(M.textosAtivos(autoP1, TEXTOS, {}, {}, {})) === 'p1', 'mas o texto ativo, que mostra os versos, continua o mesmo');

/* ═══════════ a fila: mais de 3 textos escolhidos (28/12/2026) ═══════════ */
secao('a fila dos textos escolhidos');
{
  const F = (n, k) => poema(n, undefined, Array.from({ length: k }, (_, i) => [n + i]));
  const F5 = F('f5', 5), F2 = F('f2', 2), F4 = F('f4', 4), F1 = F('f1', 1), F3 = F('f3', 3), FORA = F('g1', 1);
  const TS = [F5, F2, F4, F1, F3, FORA];
  const cinco = { textos: ['f5', 'f2', 'f4', 'f1', 'f3'], em: 'z', propria: true };
  const fila = (est, lidos) => ids(M.filaDosTextos(cinco, TS, est || {}, {}, lidos || {}));
  const todas = (...ts) => Object.fromEntries(ts.flatMap(x => x.requerTodas).map(id => [id, visto(id)]));
  ok(M.escolhaDosTextos(cinco, TS, {}, {}, {}, AGORA) === cinco, 'a escolha com mais de 3 fica inteira');
  ok(fila() === 'f1,f2,f3,f4,f5', 'a fila vai do que falta menos ao que falta mais');
  ok(ids(M.textosAtivos(cinco, TS, {}, {}, {})) === 'f1,f2,f3', 'em estudo, só os 3 primeiros');
  ok(ids(M.textosAtivos({ textos: ['f5', 'f1', 'f3'], propria: true }, TS, {}, {}, {})) === 'f5,f1,f3', 'até 3, a ordem da escolha');
  ok(ids(M.textosAtivos(cinco, TS, {}, {}, { f1: 'x' })) === 'f2,f3,f4', 'terminou um, entra o seguinte');
  const quase5 = Object.fromEntries(['f50', 'f51', 'f52', 'f53'].map(id => [id, dominado(id)]));
  ok(fila(quase5) === 'f5,f1,f2,f3,f4', 'a troca é na hora: o que passou a faltar menos entra em estudo');
  const f1Antes = { textos: ['f1', 'f2', 'f3', 'f4', 'f5'], em: 'z', propria: true };
  ok(ids(M.filaDosTextos(f1Antes, TS, quase5, {}, {})) === 'f1,f5,f2,f3,f4', 'no empate, a ordem da escolha');
  ok(ids(M.filaDosTextos(f1Antes, TS, quase5, {}, { 'f5#4': 'x' })) === 'f5,f1,f2,f3,f4', 'e, antes dela, o que já começou a ser lido');
  ok(ids(soltam(cinco, TS, {})) === 'f1,f2,f3', 'com palavra por estrear nos 3, a fila espera');
  ok(ids(soltam(cinco, TS, todas(F1))) === 'f1,f2,f3', 'mesmo que um dos 3 já tenha soltado as dele');
  ok(ids(soltam(cinco, TS, todas(F1, F2, F3))) === 'f1,f2,f3,f4', 'acabadas as dos 3, adianta as do próximo da fila');
  ok(ids(soltam(cinco, TS, todas(F1, F2, F3, F4))) === 'f1,f2,f3,f5', 'e depois as do seguinte');
  ok(ids(soltam(cinco, TS, todas(F1, F2, F3, F4, F5))) === 'f1,f2,f3,g1', 'o não escolhido só empresta com a fila inteira em jogo');
  const comObra = { textos: ['oa-1', 'f1', 'f2', 'f3', 'f4'], em: 'z', propria: true };
  ok(ids(soltam(comObra, [PA, PB, F1, F2, F3, F4], todas(PA, F1, F2))) === 'oa-1,f1,f2,f3', 'a parte seguinte da obra também espera a fila');
}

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
