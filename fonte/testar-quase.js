/* Confere a régua do «deu quase» (Motor.conferir e Motor.parecido), a de 12/11/2026:
     1. um erro só: pergunta (letra trocada, a mais, a menos, duas letras vizinhas invertidas ou
        duas palavras vizinhas invertidas);
     2. mais de um: pergunta se os erros não passam de 20% das letras da resposta certa; ou de
        10%, quando tudo o que foi escrito são palavras de verdade (as dos cards do baralho).
   Sem piso de tamanho e sem erro seco por tipo de erro (gênero, forma do verbo, ñ).

   uso: node fonte/testar-quase.js */
const fs = require('fs');
const path = require('path');

const janela = {};
new Function('window', fs.readFileSync(path.join(__dirname, '..', 'js', 'motor.js'), 'utf8'))(janela);
const M = janela.Motor;

let falhas = 0, feitos = 0;
function ok(cond, nome) {
  feitos++;
  if (!cond) { falhas++; console.log('  ✗ ' + nome); }
}
const palavra = (es, pt, mais) => Object.assign({ id: 'x', tipo: 'palavra', es: es, pt: pt }, mais);
const frase = (es, pt, mais) => Object.assign({ id: 'y', tipo: 'frase', es: es, pt: pt }, mais);
const ida = (c, t) => M.conferir(c, t, 'es-pt');      // responde em português
const volta = (c, t) => M.conferir(c, t, 'pt-es');    // responde em espanhol

/* ── regra 1: um erro ── */
const carta = palavra('la carta', 'a carta');
ok(volta(carta, 'la carta') === 'certo', 'igual: certo');
ok(volta(carta, 'la cata') === 'quase', 'uma letra a menos');
ok(volta(carta, 'la cartas') !== 'errado', 'uma letra a mais');
ok(volta(carta, 'la corta') === 'quase', 'uma letra trocada');
ok(volta(carta, 'la crata') === 'quase', 'duas letras vizinhas invertidas');
ok(volta(carta, 'la corte') === 'errado', 'dois erros em cinco letras: erro');

const sol = palavra('el sol', 'o sol');
ok(volta(sol, 'sal') === 'quase' && ida(sol, 'sal') === 'quase', 'sem piso: um erro em palavra de três letras');
const ya = palavra('ya', 'já');
ok(volta(ya, 'ys') === 'quase', 'sem piso: um erro em palavra de duas letras');
ok(volta(ya, 'no') === 'errado', 'duas letras erradas de duas: erro');

const sitio = frase('No hay sitio.', 'Não há lugar.');
ok(volta(sitio, 'hay no sitio') === 'quase', 'duas palavras vizinhas invertidas: um erro');
ok(volta(sitio, 'no hoy sitio') === 'quase', 'o erro que cai num advérbio de tempo (sem o funil)');
ok(ida(sitio, 'há não lugar') === 'quase', 'palavras invertidas, em português');

/* ── regra 2: até 20% das letras ── */
const mariposa = palavra('la mariposa', 'a borboleta');       // 9 letras em português: 1 erro só
ok(ida(mariposa, 'borbolwta') === 'quase', '1 erro em 9 letras');
ok(ida(mariposa, 'borbolwtq') === 'errado', '2 erros em 9 letras (22%): erro');
const desayuno = palavra('el desayuno', 'o café da manhã');      // «cafe da manha»: 11 letras
ok(ida(desayuno, 'cafw da manhq') === 'quase', '2 erros em 11 letras (18%)');
ok(ida(desayuno, 'cafw de manhq') === 'errado', '3 erros em 11 letras: erro');
const agua = frase('Necesito un poco de agua.', 'Preciso de um pouco de água.');   // 20 letras em espanhol
ok(volta(agua, 'necesito um poco de agua') === 'quase', '1 erro numa frase');
ok(volta(agua, 'necesto um pco de agua') === 'quase', '3 erros em 20 letras (15%)');
ok(volta(agua, 'necesto um pco de agwa') === 'quase', '4 erros em 20 letras (20%)');
ok(volta(agua, 'necesto um pco da agwa') === 'errado', '5 erros em 20 letras: erro');
ok(M.parecido('ab cd ef gh ij kl', 'cd ab ef gh ij kx', 'pt'), 'palavras invertidas e mais uma letra: 2 erros em 12 letras');

/* ── o que era erro seco agora passa pela régua ── */
const servilleta = palavra('la servilleta', 'o guardanapo');
ok(volta(servilleta, 'el servilleta') === 'quase', 'o artigo do outro gênero: pergunta, e não acerto');
ok(volta(servilleta, 'el servilleto') === 'quase', 'a palavra inteira no outro gênero: pergunta');
ok(volta(servilleta, 'servilleta') === 'certo', 'sem artigo continua certo');
const ano = palavra('el año', 'o ano');
ok(volta(ano, 'el ano') === 'quase', '«n» por «ñ»: um erro, pergunta');
const facil = palavra('fácil', 'fácil');
ok(volta(facil, 'facil') === 'certo', 'só o acento: continua certo, com aviso');
const apetece = frase('¿Te apetece un café?', 'Você está a fim de um café?');
ok(volta(apetece, 'te apeteces un cafe') === 'quase', 'o «-s» a mais no verbo: pergunta, e não acerto');
const dijo = frase('Él dijo la verdad.', 'Ele disse a verdade.',
  { formasEs: { 'Él dice la verdad': 'presente', 'Él dijo la verdad': 'pretérito' } });
ok(volta(dijo, 'el dice la verdad') === 'quase', 'outra forma do verbo, 2 erros em 12 letras (17%): pergunta');
const dijoSo = palavra('dijo', 'disse', { formasEs: { dice: 'presente', dijo: 'pretérito' } });
ok(volta(dijoSo, 'dice') === 'errado', 'outra forma do verbo, 2 erros em 4 letras: erro');
const hablan = frase('Ellos hablan mucho.', 'Eles falam muito.');
ok(volta(hablan, 'ellos hablamos mucho') === 'errado', 'outra pessoa do verbo, três letras em 16: erro');
ok(volta(hablan, 'ellos habla mucho') === 'quase', 'outra pessoa do verbo, uma letra: pergunta');

/* ── o latim: as mesmas palavras em outra ordem ── */
ok(M.parecidoDeFrase('a b c', 'c b a'), 'as mesmas palavras em qualquer ordem');
ok(!M.parecidoDeFrase('a b c', 'a b d'), 'uma palavra trocada não vale mais');

/* ── o erro no artigo e a letra que a língua não tem ── */
const tijeras = palavra('las tijeras', 'a tesoura');
ok(volta(tijeras, 'lsa tijeras') === 'quase', 'o artigo com as letras invertidas: um erro');
ok(volta(tijeras, 'las tijeras') === 'certo' && volta(tijeras, 'tijeras') === 'certo', 'com e sem o artigo: certo');
const paro = frase('Lleva un año en el paro.', 'Está desempregado há um ano.');
ok(volta(paro, 'lleva un aõ en el paro') === 'quase', '«aõ» por «año»: um erro');
ok(volta(paro, 'lleva un siglo en el paro') === 'errado', 'outra palavra, longe da certa, continua erro');

/* ── regra 2 com palavras de verdade: 10% ──
   Com o baralho carregado, quando tudo o que foi escrito é palavra de algum card, o limite cai
   de 20% para 10%: a tecla errada quase nunca dá palavra que existe. */
const pastor = frase('Ego sum pastor bonus.', 'Eu sou o bom pastor.');                 // «sou bom pastor»: 12 letras
const pastorLongo = frase('x', 'Eu sou o bom pastor de todas as ovelhas do campo.');
const era = palavra('erat', 'era');
M.usarVocabulario([pastor, pastorLongo, era, mariposa, desayuno]);
ok(ida(pastor, 'eu era o bom pastor') === 'errado', 'palavra de verdade trocada, 2 erros em 12 letras (17%): erro');
ok(ida(pastor, 'eu sqi o bom pastor') === 'quase', 'os mesmos 2 erros numa palavra que não existe: pergunta');
ok(ida(pastor, 'eu sou o bom pastos') === 'quase', 'um erro só: pergunta, exista a palavra ou não');
ok(ida(pastor, 'eu sou o bom era') === 'errado', 'longe demais continua erro');
ok(ida(pastorLongo, 'eu era o bom pastor de todas as ovelhas do campo') === 'quase', 'palavra de verdade trocada, 3 erros em 35 letras (9%): pergunta');
ok(ida(desayuno, 'cafw da manhq') === 'quase', 'com o baralho carregado, o erro de dedo segue com os 20%');
M.usarVocabulario([]);
ok(ida(pastor, 'eu era o bom pastor') === 'quase', 'sem baralho não há como saber: valem os 20%');

/* o acento que separa palavras («tú» × «tu»): o funil tira o sujeito «tú» e guarda o «tu» (v096) */
const yoQueTu = frase('Yo que tú, no lo haría.', 'Se eu fosse você, não faria isso.');
ok(volta(yoQueTu, 'Yo que tu, no lo haria') === 'certo', 'tú sem acento: certo, com aviso');
ok(!!M.acentoRelevado(yoQueTu, 'yo que tu no lo haria', 'pt-es'), 'tú sem acento: o aviso do acento');
ok(volta(yoQueTu, 'yo que tú no lo haría') === 'certo', 'com os acentos: certo');

/* número em algarismos vale pelo número por extenso (15/11) */
const conocimos = frase('Nos conocimos en dos mil diez.', 'Nós nos conhecemos em 2010.');
ok(volta(conocimos, 'Nos conocimos en 2010') === 'certo', 'algarismo no espanhol: certo');
ok(volta(conocimos, 'Nos conocimos en 2011') !== 'certo', 'outro número: não é certo');
const horas = frase('Tardé dos horas en llegar.', 'Demorei duas horas para chegar.');
ok(ida(horas, 'demorei 2 horas para chegar') === 'certo', 'algarismo no português, no feminino: certo');
const vinte = frase('x', 'Tenho vinte e um anos.');
ok(ida(vinte, 'tenho 21 anos') === 'certo', 'número composto: certo');
ok(M.porExtenso('1920', 'en').includes('nineteen twenty'), 'o ano em inglês');
ok(M.porExtenso('1945', 'it').includes('millenovecentoquarantacinque'), 'o ano em italiano');
ok(M.porExtenso('71', 'fr').includes('soixante et onze'), 'o 71 em francês');

/* «ao» antes de «meio-dia» é opcional no português falado (16/11, u580) */
const cume = frase('Llegamos a la cumbre a mediodía.', 'Chegamos ao cume ao meio-dia.');
ok(ida(cume, 'chegamos ao cume meio-dia') === 'certo', 'sem o «ao» antes de «meio-dia»: certo');
ok(ida(cume, 'chegamos ao cume ao meio dia') === 'certo', 'com o «ao»: certo');
const noite = frase('x', 'Ele chegou à meia-noite.');
ok(ida(noite, 'ele chegou meia noite') === 'certo', 'sem o «à» antes de «meia-noite»: certo');

/* ── revisão de 21/12/2026: o funil do português ── */
ok(ida(palavra('x', 'atrever-se'), 'se atrever') === 'certo', 'próclise: «se atrever» vale por «atrever-se»');
ok(ida(palavra('x', 'o coração'), 'os corações') === 'certo', 'plural em -ões');
ok(ida(palavra('x', 'o pão'), 'os pães') === 'certo', 'plural em -ães');
ok(ida(palavra('x', 'a mãe'), 'as mães') === 'certo', '«mães» continua «mãe»');
ok(ida(palavra('x', 'a viagem'), 'as viagens') === 'certo', 'plural em -ns');
ok(ida(palavra('x', 'melhor'), 'melhores') === 'certo', 'plural em -res');
ok(ida(palavra('x', 'uma vez'), 'às vezes') !== 'certo', '«às vezes» não é «uma vez»');
ok(ida(palavra('x', 'mal'), 'mais') !== 'certo', '«mais» não é «mal»');

/* ── no latim, o pronome-sujeito na frente não muda nada ── */
M.usarBaralho('la', 'pt'); M.usarModo('trilhas');
const odi = { id: 'z', tipo: 'palavra', idioma: 'la', la: 'odi', pt: 'odiar', aceitas: ['odeio'] };
ok(M.conferir(odi, 'eu odeio', 'la-pt') === 'certo', 'latim: «eu odeio» vale onde vale «odeio»');
ok(M.conferir(odi, 'eu amo', 'la-pt') !== 'certo', 'latim: o resto continua sendo conferido');
const non = { id: 'w', tipo: 'frase', idioma: 'la', la: 'non sum alienus', pt: 'não sou um estranho', aceitas: [] };
ok(M.conferir(non, 'eu não sou um estranho', 'la-pt') === 'certo', 'latim: «eu» na frente da frase');
M.usarModo('livre'); M.usarBaralho('es', 'pt');

console.log(falhas ? falhas + ' de ' + feitos + ' falharam' : 'testar-quase: ' + feitos + ' conferências, tudo certo');
process.exit(falhas ? 1 : 0);
