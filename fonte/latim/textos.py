"""Monta os textos latinos do app (fonte/textos/la/<autor>--<pasta>.json) a partir dos versos anotados.

    python -I fonte/latim/textos.py

No latim, o texto são os versos anotados (fonte/latim/versos.json: o verso e, palavra por palavra,
a forma no texto, o card do lema, o rótulo da forma e a função), e os cards são os trechos (as
frases, que podem atravessar o verso: cortes.py, desde 04/11/2026), com «texto», «linha» (a ordem)
e «versos» (o primeiro e o último que tocam). Daqui sai o texto no formato que o build e o app leem
(PLANO.md, 9.1): os versos em «blocos», cada um com as palavras em «p» e as flexões das formas dele
em «flexoes», e, em «destinos», o que cada chave é (o card do lema, ou «nome» e «gramatical» para o
que não tem card). A Biblioteca tem o mesmo texto com o glossário dela; o endereço vai em
«biblioteca». Os dados de cada texto (título, autor, endereço) ficam em TEXTOS, abaixo.
"""

import json
import re
import sys
import unicodedata
from pathlib import Path

AQUI = Path(__file__).resolve().parent
BARALHO = AQUI.parent / 'cards' / 'la'
DESTINO = AQUI.parent / 'textos' / 'la'
VERSOS = AQUI / 'versos.json'

# «ordem» é a da tela Textos: as orações e os clássicos intercalados (pedido de 22/10: menos
# religioso), do mais curto ao mais difícil
TEXTOS = {
    'oracoes/gloria-patri': {'titulo': 'Gloria Patri', 'autor': 'Orações', 'tipo': 'prosa', 'ordem': 1},
    'oracoes/pater-noster': {'titulo': 'Pater Noster', 'autor': 'Orações', 'tipo': 'prosa', 'ordem': 4},
    'oracoes/ave-maria': {'titulo': 'Ave Maria', 'autor': 'Orações', 'tipo': 'prosa', 'ordem': 5},
    'marcial/non-amo-te': {'titulo': 'Non amo te', 'autor': 'Marcial', 'tipo': 'poema', 'ordem': 2,
                           'fonte': 'Epigramas, livro I, 32'},
    'oracoes/regina-caeli': {'titulo': 'Regina caeli', 'autor': 'Orações', 'tipo': 'prosa', 'ordem': 6},
    'catulo/odi-et-amo': {'titulo': 'Odi et amo', 'autor': 'Catulo', 'tipo': 'poema', 'ordem': 3,
                          'fonte': 'Poemas, 85'},
    'fedro/lupus-et-agnus': {'titulo': 'Lupus et agnus', 'autor': 'Fedro', 'tipo': 'poema', 'ordem': 7,
                             'fonte': 'Fábulas, livro I, 1 (os oito primeiros versos)'},
    # texto longo em partes (PLANO.md §9.6): cada parte é um texto, com «obra», «parte» e «trecho»,
    # e todas apontam para a mesma página da Biblioteca
    'vergilio/eneida-parte-1': {'titulo': 'Aeneis', 'autor': 'Vergílio', 'tipo': 'poema', 'ordem': 8,
                                'fonte': 'Eneida, livro I, 1–7', 'obra': 'vergilio/eneida', 'parte': 1,
                                'trecho': 'I, 1–7', 'biblioteca': '/biblioteca/vergilio/eneida/'},
    'vergilio/eneida-parte-2': {'titulo': 'Aeneis', 'autor': 'Vergílio', 'tipo': 'poema', 'ordem': 9,
                                'fonte': 'Eneida, livro I, 8–11', 'obra': 'vergilio/eneida', 'parte': 2,
                                'trecho': 'I, 8–11', 'biblioteca': '/biblioteca/vergilio/eneida/'},
    # leva de 03/11/2026: Horácio e o começo da Bucólica IV (o resto da écloga fica para depois)
    'horacio/tu-ne-quaesieris': {'titulo': 'Tu ne quaesieris', 'autor': 'Horácio', 'tipo': 'poema', 'ordem': 10,
                                 'fonte': 'Odes, livro I, 11'},
    'horacio/exegi-monumentum-parte-1': {'titulo': 'Exegi monumentum', 'autor': 'Horácio', 'tipo': 'poema', 'ordem': 11,
                                         'fonte': 'Odes, livro III, 30, 1–9', 'obra': 'horacio/exegi-monumentum',
                                         'parte': 1, 'trecho': '1–9',
                                         'biblioteca': '/biblioteca/horacio/exegi-monumentum/'},
    'horacio/exegi-monumentum-parte-2': {'titulo': 'Exegi monumentum', 'autor': 'Horácio', 'tipo': 'poema', 'ordem': 12,
                                         'fonte': 'Odes, livro III, 30, 10–16', 'obra': 'horacio/exegi-monumentum',
                                         'parte': 2, 'trecho': '10–16',
                                         'biblioteca': '/biblioteca/horacio/exegi-monumentum/'},
    'vergilio/bucolica-iv-parte-1': {'titulo': 'Ecloga IV', 'autor': 'Vergílio', 'tipo': 'poema', 'ordem': 13,
                                     'fonte': 'Bucólicas, IV, 1–7', 'obra': 'vergilio/bucolica-iv', 'parte': 1,
                                     'trecho': '1–7', 'biblioteca': '/biblioteca/vergilio/bucolica-iv/'},
    'vergilio/bucolica-iv-parte-2': {'titulo': 'Ecloga IV', 'autor': 'Vergílio', 'tipo': 'poema', 'ordem': 14,
                                     'fonte': 'Bucólicas, IV, 8–14', 'obra': 'vergilio/bucolica-iv', 'parte': 2,
                                     'trecho': '8–14', 'biblioteca': '/biblioteca/vergilio/bucolica-iv/'},
    # orações, leva A (16/11/2026; LATIM.md §19)
    'oracoes/memorare': {"titulo": "Memorare", "autor": "Orações", "tipo": "prosa", "ordem": 15, "fonte": "Memorare"},
    'oracoes/alma-redemptoris-mater': {"titulo": "Alma Redemptoris Mater", "autor": "Orações", "tipo": "poema", "ordem": 16, "fonte": "Alma Redemptoris Mater"},
    'oracoes/ave-regina-caelorum': {"titulo": "Ave, Regina caelorum", "autor": "Orações", "tipo": "poema", "ordem": 17, "fonte": "Ave, Regina caelorum"},
    'oracoes/veni-sancte-spiritus': {"titulo": "Veni, Sancte Spiritus", "autor": "Orações", "tipo": "prosa", "ordem": 18, "fonte": "Veni, Sancte Spiritus"},
    'oracoes/symbolum-apostolorum': {"titulo": "Symbolum Apostolorum", "autor": "Orações", "tipo": "prosa", "ordem": 19, "fonte": "Credo dos Apóstolos"},
    'oracoes/credo-parte-1': {"titulo": "Credo", "autor": "Orações", "tipo": "prosa", "ordem": 20, "fonte": "Credo niceno-constantinopolitano", "obra": "oracoes/credo", "parte": 1, "trecho": "parte 1", "biblioteca": "/biblioteca/oracoes/credo/"},
    'oracoes/credo-parte-2': {"titulo": "Credo", "autor": "Orações", "tipo": "prosa", "ordem": 21, "fonte": "Credo niceno-constantinopolitano", "obra": "oracoes/credo", "parte": 2, "trecho": "parte 2", "biblioteca": "/biblioteca/oracoes/credo/"},
    'oracoes/adoro-te-devote-parte-1': {"titulo": "Adoro te devote", "autor": "Orações", "tipo": "poema", "ordem": 22, "fonte": "Adoro te devote (Santo Tomás de Aquino)", "obra": "oracoes/adoro-te-devote", "parte": 1, "trecho": "parte 1", "biblioteca": "/biblioteca/oracoes/adoro-te-devote/"},
    'oracoes/adoro-te-devote-parte-2': {"titulo": "Adoro te devote", "autor": "Orações", "tipo": "poema", "ordem": 23, "fonte": "Adoro te devote (Santo Tomás de Aquino)", "obra": "oracoes/adoro-te-devote", "parte": 2, "trecho": "parte 2", "biblioteca": "/biblioteca/oracoes/adoro-te-devote/"},
    'oracoes/adoro-te-devote-parte-3': {"titulo": "Adoro te devote", "autor": "Orações", "tipo": "poema", "ordem": 24, "fonte": "Adoro te devote (Santo Tomás de Aquino)", "obra": "oracoes/adoro-te-devote", "parte": 3, "trecho": "parte 3", "biblioteca": "/biblioteca/oracoes/adoro-te-devote/"},
    'oracoes/adoro-te-devote-parte-4': {"titulo": "Adoro te devote", "autor": "Orações", "tipo": "poema", "ordem": 25, "fonte": "Adoro te devote (Santo Tomás de Aquino)", "obra": "oracoes/adoro-te-devote", "parte": 4, "trecho": "parte 4", "biblioteca": "/biblioteca/oracoes/adoro-te-devote/"},
    'oracoes/pange-lingua-parte-1': {"titulo": "Pange lingua", "autor": "Orações", "tipo": "poema", "ordem": 26, "fonte": "Pange lingua (Santo Tomás de Aquino)", "obra": "oracoes/pange-lingua", "parte": 1, "trecho": "parte 1", "biblioteca": "/biblioteca/oracoes/pange-lingua/"},
    'oracoes/pange-lingua-parte-2': {"titulo": "Pange lingua", "autor": "Orações", "tipo": "poema", "ordem": 27, "fonte": "Pange lingua (Santo Tomás de Aquino)", "obra": "oracoes/pange-lingua", "parte": 2, "trecho": "parte 2", "biblioteca": "/biblioteca/oracoes/pange-lingua/"},
    'oracoes/pange-lingua-parte-3': {"titulo": "Pange lingua", "autor": "Orações", "tipo": "poema", "ordem": 28, "fonte": "Pange lingua (Santo Tomás de Aquino)", "obra": "oracoes/pange-lingua", "parte": 3, "trecho": "parte 3", "biblioteca": "/biblioteca/oracoes/pange-lingua/"},
    'oracoes/psalmus-2-parte-1': {"titulo": "Psalmus II", "autor": "Orações", "tipo": "prosa", "ordem": 29, "fonte": "Sl 2, com antífona e oração", "obra": "oracoes/psalmus-2", "parte": 1, "trecho": "parte 1", "biblioteca": "/biblioteca/oracoes/psalmus-2/"},
    'oracoes/psalmus-2-parte-2': {"titulo": "Psalmus II", "autor": "Orações", "tipo": "prosa", "ordem": 30, "fonte": "Sl 2, com antífona e oração", "obra": "oracoes/psalmus-2", "parte": 2, "trecho": "parte 2", "biblioteca": "/biblioteca/oracoes/psalmus-2/"},
    'oracoes/psalmus-2-parte-3': {"titulo": "Psalmus II", "autor": "Orações", "tipo": "prosa", "ordem": 31, "fonte": "Sl 2, com antífona e oração", "obra": "oracoes/psalmus-2", "parte": 3, "trecho": "parte 3", "biblioteca": "/biblioteca/oracoes/psalmus-2/"},
    'oracoes/ne-recorderis-parte-1': {"titulo": "Ne recorderis", "autor": "Orações", "tipo": "prosa", "ordem": 32, "fonte": "Responso pelos defuntos", "obra": "oracoes/ne-recorderis", "parte": 1, "trecho": "parte 1", "biblioteca": "/biblioteca/oracoes/ne-recorderis/"},
    'oracoes/ne-recorderis-parte-2': {"titulo": "Ne recorderis", "autor": "Orações", "tipo": "prosa", "ordem": 33, "fonte": "Responso pelos defuntos", "obra": "oracoes/ne-recorderis", "parte": 2, "trecho": "parte 2", "biblioteca": "/biblioteca/oracoes/ne-recorderis/"},
    'oracoes/ne-recorderis-parte-3': {"titulo": "Ne recorderis", "autor": "Orações", "tipo": "prosa", "ordem": 34, "fonte": "Responso pelos defuntos", "obra": "oracoes/ne-recorderis", "parte": 3, "trecho": "parte 3", "biblioteca": "/biblioteca/oracoes/ne-recorderis/"},
    # poemas curtos de 16/11/2026 (só por escolha)
    'horacio/persicos-odi': {'titulo': 'Persicos odi', 'autor': 'Horácio', 'tipo': 'poema', 'ordem': 35,
                             'fonte': 'Odes, livro I, 38'},
    'catulo/vivamus-mea-lesbia': {'titulo': 'Vivamus, mea Lesbia', 'autor': 'Catulo', 'tipo': 'poema', 'ordem': 36,
                                  'fonte': 'Poemas, 5'},
    'catulo/multas-per-gentes': {'titulo': 'Multas per gentes', 'autor': 'Catulo', 'tipo': 'poema', 'ordem': 37,
                                 'fonte': 'Poemas, 101'},
    # leva 1a de 19/11/2026 (LATIM.md §21): textos curtos fora da liturgia e diálogos curtos da Missa (só por escolha);
    # a liturgia fica só nos Cards, sem página na Biblioteca (o Gere, 19/11): «biblioteca» None
    'marcial/sunt-bona': {"titulo": "Sunt bona", "autor": "Marcial", "tipo": "poema", "ordem": 38, "fonte": "Epigramas, I,16"},
    'marcial/quem-recitas': {"titulo": "Quem recitas", "autor": "Marcial", "tipo": "poema", "ordem": 39, "fonte": "Epigramas, I,38"},
    'marcial/nuper-erat-medicus': {"titulo": "Nuper erat medicus", "autor": "Marcial", "tipo": "poema", "ordem": 40, "fonte": "Epigramas, I,47"},
    'marcial/bella-es': {"titulo": "Bella es", "autor": "Marcial", "tipo": "poema", "ordem": 41, "fonte": "Epigramas, I,64"},
    'marcial/versiculos-in-me': {"titulo": "Versiculos in me", "autor": "Marcial", "tipo": "poema", "ordem": 42, "fonte": "Epigramas, III,9"},
    'marcial/thais-habet': {"titulo": "Thais habet", "autor": "Marcial", "tipo": "poema", "ordem": 43, "fonte": "Epigramas, V,43"},
    'marcial/semper-pauper-eris': {"titulo": "Semper pauper eris", "autor": "Marcial", "tipo": "poema", "ordem": 44, "fonte": "Epigramas, V,81"},
    'marcial/miraris-veteres': {"titulo": "Miraris veteres", "autor": "Marcial", "tipo": "poema", "ordem": 45, "fonte": "Epigramas, VIII,69"},
    'marcial/difficilis-facilis': {"titulo": "Difficilis facilis", "autor": "Marcial", "tipo": "poema", "ordem": 46, "fonte": "Epigramas, XII,46"},
    'catulo/nulli-se-dicit': {"titulo": "Nulli se dicit", "autor": "Catulo", "tipo": "poema", "ordem": 47, "fonte": "Poemas, 70"},
    'publilio-siro/sententiae-parte-1': {"titulo": "Sententiae", "autor": "Publílio Siro", "tipo": "prosa", "ordem": 48, "fonte": "Sentenças", "obra": "publilio-siro/sententiae", "parte": 1, "trecho": "parte 1", "biblioteca": "/biblioteca/publilio-siro/sententiae/"},
    'publilio-siro/sententiae-parte-2': {"titulo": "Sententiae", "autor": "Publílio Siro", "tipo": "prosa", "ordem": 49, "fonte": "Sentenças", "obra": "publilio-siro/sententiae", "parte": 2, "trecho": "parte 2", "biblioteca": "/biblioteca/publilio-siro/sententiae/"},
    'publilio-siro/sententiae-parte-3': {"titulo": "Sententiae", "autor": "Publílio Siro", "tipo": "prosa", "ordem": 50, "fonte": "Sentenças", "obra": "publilio-siro/sententiae", "parte": 3, "trecho": "parte 3", "biblioteca": "/biblioteca/publilio-siro/sententiae/"},
    'inscricoes/admiror-paries': {"titulo": "Admiror, paries", "autor": "Inscrições", "tipo": "poema", "ordem": 51, "fonte": "Grafites de Pompeia e epitáfios"},
    'missal-romano/in-nomine-patris': {"titulo": "In nomine Patris", "autor": "Missal Romano", "tipo": "prosa", "ordem": 52, "fonte": "Ritos iniciais da Missa", "biblioteca": None},
    'missal-romano/per-dominum-nostrum': {"titulo": "Per Dominum nostrum", "autor": "Missal Romano", "tipo": "prosa", "ordem": 53, "fonte": "A conclusão das orações da Missa", "biblioteca": None},
    'missal-romano/verbum-domini': {"titulo": "Verbum Domini", "autor": "Missal Romano", "tipo": "prosa", "ordem": 54, "fonte": "As leituras da Missa", "biblioteca": None},
    'missal-romano/sursum-corda': {"titulo": "Sursum corda", "autor": "Missal Romano", "tipo": "prosa", "ordem": 55, "fonte": "O diálogo do Prefácio", "biblioteca": None},
    'missal-romano/sanctus': {"titulo": "Sanctus", "autor": "Missal Romano", "tipo": "prosa", "ordem": 56, "fonte": "Ordinário da Missa", "biblioteca": None},
    'missal-romano/agnus-dei': {"titulo": "Agnus Dei", "autor": "Missal Romano", "tipo": "prosa", "ordem": 57, "fonte": "Ordinário da Missa", "biblioteca": None},
    'missal-romano/ite-missa-est': {"titulo": "Ite, missa est", "autor": "Missal Romano", "tipo": "prosa", "ordem": 58, "fonte": "Ritos finais da Missa", "biblioteca": None},
    # leva 1b de 19/11/2026 (LATIM.md §21): textos curtos fora da liturgia (só por escolha)
    'fedro/vulpes-et-uva': {"titulo": "Vulpes et uva", "autor": "Fedro", "tipo": "poema", "ordem": 59, "fonte": "Fábulas, IV,3"},
    'fedro/canis-per-fluvium': {"titulo": "Canis per fluvium", "autor": "Fedro", "tipo": "poema", "ordem": 60, "fonte": "Fábulas, I,4"},
    'fedro/vulpes-et-corvus': {"titulo": "Vulpes et corvus", "autor": "Fedro", "tipo": "poema", "ordem": 61, "fonte": "Fábulas, I,13"},
    'fedro/rana-rupta-et-bos': {"titulo": "Rana rupta et bos", "autor": "Fedro", "tipo": "poema", "ordem": 62, "fonte": "Fábulas, I,24"},
    'anonimo/gaudeamus-igitur': {"titulo": "Gaudeamus igitur", "autor": "Anônimo", "tipo": "poema", "ordem": 63, "fonte": "Canção estudantil, estrofes 1 a 3 (Kindleben, 1781)", "biblioteca": "/biblioteca/cancoes-estudantis/gaudeamus-igitur/"},
    'carmina-burana/o-fortuna-parte-1': {"titulo": "O Fortuna", "autor": "Carmina Burana", "tipo": "poema", "ordem": 64, "fonte": "Carmina Burana, 17", "obra": "carmina-burana/o-fortuna", "parte": 1, "trecho": "parte 1", "biblioteca": "/biblioteca/carmina-burana/o-fortuna/"},
    'carmina-burana/o-fortuna-parte-2': {"titulo": "O Fortuna", "autor": "Carmina Burana", "tipo": "poema", "ordem": 65, "fonte": "Carmina Burana, 17", "obra": "carmina-burana/o-fortuna", "parte": 2, "trecho": "parte 2", "biblioteca": "/biblioteca/carmina-burana/o-fortuna/"},
    'carmina-burana/o-fortuna-parte-3': {"titulo": "O Fortuna", "autor": "Carmina Burana", "tipo": "poema", "ordem": 66, "fonte": "Carmina Burana, 17", "obra": "carmina-burana/o-fortuna", "parte": 3, "trecho": "parte 3", "biblioteca": "/biblioteca/carmina-burana/o-fortuna/"},
    'cesar/gallia-est-omnis': {"titulo": "Gallia est omnis", "autor": "César", "tipo": "prosa", "ordem": 67, "fonte": "Guerra das Gálias, I,1 (começo)"},
    'cicero/quo-usque-tandem': {"titulo": "Quo usque tandem", "autor": "Cícero", "tipo": "prosa", "ordem": 68, "fonte": "Primeira Catilinária, 1–2 (começo)"},
    'seneca/ita-fac-mi-lucili': {"titulo": "Ita fac, mi Lucili", "autor": "Sêneca", "tipo": "prosa", "ordem": 69, "fonte": "Cartas a Lucílio, I,1 (começo)"},
    'ovidio/in-nova-fert-animus': {"titulo": "In nova fert animus", "autor": "Ovídio", "tipo": "poema", "ordem": 70, "fonte": "Metamorfoses, I,1–4", "biblioteca": "/biblioteca/ovidio/metamorfoses-i/"},
    # leva 2 de 19/11/2026 (LATIM.md §21): o resto da Missa (só por escolha, sem Biblioteca)
    'missal-romano/confiteor': {"titulo": "Confiteor", "autor": "Missal Romano", "tipo": "prosa", "ordem": 71, "fonte": "Ato penitencial da Missa", "biblioteca": None},
    'missal-romano/gloria-parte-1': {"titulo": "Gloria in excelsis", "autor": "Missal Romano", "tipo": "prosa", "ordem": 72, "fonte": "Ordinário da Missa", "obra": "missal-romano/gloria", "parte": 1, "trecho": "parte 1", "biblioteca": None},
    'missal-romano/gloria-parte-2': {"titulo": "Gloria in excelsis", "autor": "Missal Romano", "tipo": "prosa", "ordem": 73, "fonte": "Ordinário da Missa", "obra": "missal-romano/gloria", "parte": 2, "trecho": "parte 2", "biblioteca": None},
    'missal-romano/benedictus-es-domine-parte-1': {"titulo": "Benedictus es, Domine", "autor": "Missal Romano", "tipo": "prosa", "ordem": 74, "fonte": "A apresentação dos dons", "obra": "missal-romano/benedictus-es-domine", "parte": 1, "trecho": "parte 1", "biblioteca": None},
    'missal-romano/benedictus-es-domine-parte-2': {"titulo": "Benedictus es, Domine", "autor": "Missal Romano", "tipo": "prosa", "ordem": 75, "fonte": "A apresentação dos dons", "obra": "missal-romano/benedictus-es-domine", "parte": 2, "trecho": "parte 2", "biblioteca": None},
    'missal-romano/orate-fratres': {"titulo": "Orate, fratres", "autor": "Missal Romano", "tipo": "prosa", "ordem": 76, "fonte": "A apresentação dos dons", "biblioteca": None},
    'missal-romano/accipite': {"titulo": "Accipite et manducate", "autor": "Missal Romano", "tipo": "prosa", "ordem": 77, "fonte": "A consagração (igual em todas as Orações Eucarísticas)", "biblioteca": None},
    'missal-romano/mysterium-fidei': {"titulo": "Mysterium fidei", "autor": "Missal Romano", "tipo": "prosa", "ordem": 78, "fonte": "A aclamação depois da consagração", "biblioteca": None},
    'missal-romano/per-ipsum': {"titulo": "Per ipsum", "autor": "Missal Romano", "tipo": "prosa", "ordem": 79, "fonte": "A doxologia da Oração Eucarística", "biblioteca": None},
    'missal-romano/libera-nos': {"titulo": "Libera nos", "autor": "Missal Romano", "tipo": "prosa", "ordem": 80, "fonte": "O rito da comunhão", "biblioteca": None},
    'missal-romano/pacem-relinquo-vobis': {"titulo": "Pacem relinquo vobis", "autor": "Missal Romano", "tipo": "prosa", "ordem": 81, "fonte": "O rito da paz", "biblioteca": None},
    'missal-romano/ecce-agnus-dei': {"titulo": "Ecce Agnus Dei", "autor": "Missal Romano", "tipo": "prosa", "ordem": 82, "fonte": "O rito da comunhão", "biblioteca": None},
    # leva 3 de 19/11/2026 (LATIM.md §21): a Liturgia das Horas (só por escolha, sem Biblioteca)
    'liturgia-das-horas/deus-in-adiutorium': {"titulo": "Deus, in adiutorium", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 83, "fonte": "O começo das Horas", "biblioteca": None},
    'liturgia-das-horas/venite-exsultemus-parte-1': {"titulo": "Venite, exsultemus", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 84, "fonte": "Salmo invitatório, 94 (95), pela Nova Vulgata", "obra": "liturgia-das-horas/venite-exsultemus", "parte": 1, "trecho": "parte 1", "biblioteca": None},
    'liturgia-das-horas/venite-exsultemus-parte-2': {"titulo": "Venite, exsultemus", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 85, "fonte": "Salmo invitatório, 94 (95), pela Nova Vulgata", "obra": "liturgia-das-horas/venite-exsultemus", "parte": 2, "trecho": "parte 2", "biblioteca": None},
    'liturgia-das-horas/venite-exsultemus-parte-3': {"titulo": "Venite, exsultemus", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 86, "fonte": "Salmo invitatório, 94 (95), pela Nova Vulgata", "obra": "liturgia-das-horas/venite-exsultemus", "parte": 3, "trecho": "parte 3", "biblioteca": None},
    'liturgia-das-horas/benedictus-parte-1': {"titulo": "Benedictus", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 87, "fonte": "Cântico de Zacarias (Lc 1,68–79), nas Laudes", "obra": "liturgia-das-horas/benedictus", "parte": 1, "trecho": "parte 1", "biblioteca": None},
    'liturgia-das-horas/benedictus-parte-2': {"titulo": "Benedictus", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 88, "fonte": "Cântico de Zacarias (Lc 1,68–79), nas Laudes", "obra": "liturgia-das-horas/benedictus", "parte": 2, "trecho": "parte 2", "biblioteca": None},
    'liturgia-das-horas/benedictus-parte-3': {"titulo": "Benedictus", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 89, "fonte": "Cântico de Zacarias (Lc 1,68–79), nas Laudes", "obra": "liturgia-das-horas/benedictus", "parte": 3, "trecho": "parte 3", "biblioteca": None},
    'liturgia-das-horas/magnificat-parte-1': {"titulo": "Magnificat", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 90, "fonte": "Cântico de Maria (Lc 1,46–55), nas Vésperas", "obra": "liturgia-das-horas/magnificat", "parte": 1, "trecho": "parte 1", "biblioteca": None},
    'liturgia-das-horas/magnificat-parte-2': {"titulo": "Magnificat", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 91, "fonte": "Cântico de Maria (Lc 1,46–55), nas Vésperas", "obra": "liturgia-das-horas/magnificat", "parte": 2, "trecho": "parte 2", "biblioteca": None},
    'liturgia-das-horas/nunc-dimittis': {"titulo": "Nunc dimittis", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 92, "fonte": "Cântico de Simeão (Lc 2,29–32) e o fim das Completas", "biblioteca": None},
    'liturgia-das-horas/salve-regina': {"titulo": "Salve, Regina", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 93, "fonte": "Antífona de Nossa Senhora, nas Completas", "biblioteca": None},
    'liturgia-das-horas/te-deum-parte-1': {"titulo": "Te Deum", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 94, "fonte": "Hino do Ofício das Leituras, nos domingos e festas", "obra": "liturgia-das-horas/te-deum", "parte": 1, "trecho": "parte 1", "biblioteca": None},
    'liturgia-das-horas/te-deum-parte-2': {"titulo": "Te Deum", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 95, "fonte": "Hino do Ofício das Leituras, nos domingos e festas", "obra": "liturgia-das-horas/te-deum", "parte": 2, "trecho": "parte 2", "biblioteca": None},
    'liturgia-das-horas/te-deum-parte-3': {"titulo": "Te Deum", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 96, "fonte": "Hino do Ofício das Leituras, nos domingos e festas", "obra": "liturgia-das-horas/te-deum", "parte": 3, "trecho": "parte 3", "biblioteca": None},
    'liturgia-das-horas/te-deum-parte-4': {"titulo": "Te Deum", "autor": "Liturgia das Horas", "tipo": "prosa", "ordem": 97, "fonte": "Hino do Ofício das Leituras, nos domingos e festas", "obra": "liturgia-das-horas/te-deum", "parte": 4, "trecho": "parte 4", "biblioteca": None},
    # orações, leva B (17/11/2026; LATIM.md §19)
    'oracoes/litaniae-lauretanae-parte-1': {"titulo": "Litaniae Lauretanae", "autor": "Orações", "tipo": "prosa", "ordem": 98, "fonte": "Ladainha lauretana", "obra": "oracoes/litaniae-lauretanae", "parte": 1, "trecho": "parte 1", "biblioteca": "/biblioteca/oracoes/litaniae-lauretanae/"},
    'oracoes/litaniae-lauretanae-parte-2': {"titulo": "Litaniae Lauretanae", "autor": "Orações", "tipo": "prosa", "ordem": 99, "fonte": "Ladainha lauretana", "obra": "oracoes/litaniae-lauretanae", "parte": 2, "trecho": "parte 2", "biblioteca": "/biblioteca/oracoes/litaniae-lauretanae/"},
    'oracoes/litaniae-lauretanae-parte-3': {"titulo": "Litaniae Lauretanae", "autor": "Orações", "tipo": "prosa", "ordem": 100, "fonte": "Ladainha lauretana", "obra": "oracoes/litaniae-lauretanae", "parte": 3, "trecho": "parte 3", "biblioteca": "/biblioteca/oracoes/litaniae-lauretanae/"},
    'oracoes/trium-puerorum-parte-1': {"titulo": "Trium puerorum", "autor": "Orações", "tipo": "prosa", "ordem": 101, "fonte": "Trium puerorum (ação de graças depois da Missa)", "obra": "oracoes/trium-puerorum", "parte": 1, "trecho": "parte 1", "biblioteca": "/biblioteca/oracoes/trium-puerorum/"},
    'oracoes/trium-puerorum-parte-2': {"titulo": "Trium puerorum", "autor": "Orações", "tipo": "prosa", "ordem": 102, "fonte": "Trium puerorum (ação de graças depois da Missa)", "obra": "oracoes/trium-puerorum", "parte": 2, "trecho": "parte 2", "biblioteca": "/biblioteca/oracoes/trium-puerorum/"},
    'oracoes/trium-puerorum-parte-3': {"titulo": "Trium puerorum", "autor": "Orações", "tipo": "prosa", "ordem": 103, "fonte": "Trium puerorum (ação de graças depois da Missa)", "obra": "oracoes/trium-puerorum", "parte": 3, "trecho": "parte 3", "biblioteca": "/biblioteca/oracoes/trium-puerorum/"},
    'oracoes/trium-puerorum-parte-4': {"titulo": "Trium puerorum", "autor": "Orações", "tipo": "prosa", "ordem": 104, "fonte": "Trium puerorum (ação de graças depois da Missa)", "obra": "oracoes/trium-puerorum", "parte": 4, "trecho": "parte 4", "biblioteca": "/biblioteca/oracoes/trium-puerorum/"},
    'oracoes/trium-puerorum-parte-5': {"titulo": "Trium puerorum", "autor": "Orações", "tipo": "prosa", "ordem": 105, "fonte": "Trium puerorum (ação de graças depois da Missa)", "obra": "oracoes/trium-puerorum", "parte": 5, "trecho": "parte 5", "biblioteca": "/biblioteca/oracoes/trium-puerorum/"},
    'oracoes/quicumque-parte-1': {"titulo": "Quicumque", "autor": "Orações", "tipo": "prosa", "ordem": 106, "fonte": "Símbolo Quicumque", "obra": "oracoes/quicumque", "parte": 1, "trecho": "parte 1", "biblioteca": "/biblioteca/oracoes/quicumque/"},
    'oracoes/quicumque-parte-2': {"titulo": "Quicumque", "autor": "Orações", "tipo": "prosa", "ordem": 107, "fonte": "Símbolo Quicumque", "obra": "oracoes/quicumque", "parte": 2, "trecho": "parte 2", "biblioteca": "/biblioteca/oracoes/quicumque/"},
    'oracoes/quicumque-parte-3': {"titulo": "Quicumque", "autor": "Orações", "tipo": "prosa", "ordem": 108, "fonte": "Símbolo Quicumque", "obra": "oracoes/quicumque", "parte": 3, "trecho": "parte 3", "biblioteca": "/biblioteca/oracoes/quicumque/"},
    'oracoes/quicumque-parte-4': {"titulo": "Quicumque", "autor": "Orações", "tipo": "prosa", "ordem": 109, "fonte": "Símbolo Quicumque", "obra": "oracoes/quicumque", "parte": 4, "trecho": "parte 4", "biblioteca": "/biblioteca/oracoes/quicumque/"},
    'oracoes/quicumque-parte-5': {"titulo": "Quicumque", "autor": "Orações", "tipo": "prosa", "ordem": 110, "fonte": "Símbolo Quicumque", "obra": "oracoes/quicumque", "parte": 5, "trecho": "parte 5", "biblioteca": "/biblioteca/oracoes/quicumque/"},
    'oracoes/quicumque-parte-6': {"titulo": "Quicumque", "autor": "Orações", "tipo": "prosa", "ordem": 111, "fonte": "Símbolo Quicumque", "obra": "oracoes/quicumque", "parte": 6, "trecho": "parte 6", "biblioteca": "/biblioteca/oracoes/quicumque/"},
    # leva de 27/12/2026: textos curtos, só por escolha (Vulgata sem Biblioteca)
    'vulgata/sic-deus-dilexit': {"titulo": "Sic Deus dilexit mundum", "autor": "Vulgata", "tipo": "prosa", "ordem": 112, "fonte": "Vulgata Clementina, Io 3,16–17", "biblioteca": None},
    'vulgata/benedicat-tibi-dominus': {"titulo": "Benedicat tibi Dominus", "autor": "Vulgata", "tipo": "prosa", "ordem": 113, "fonte": "Vulgata Clementina, Nm 6,24–26", "biblioteca": None},
    'marcial/cum-te-non-nossem': {"titulo": "Cum te non nossem", "autor": "Marcial", "tipo": "poema", "ordem": 114, "fonte": "Epigramas, I,112"},
    'vulgata/ego-sum-resurrectio': {"titulo": "Ego sum resurrectio et vita", "autor": "Vulgata", "tipo": "prosa", "ordem": 115, "fonte": "Vulgata Clementina, Io 11,25–27", "biblioteca": None},
    'vulgata/in-principio-erat-verbum': {"titulo": "In principio erat Verbum", "autor": "Vulgata", "tipo": "prosa", "ordem": 116, "fonte": "Vulgata Clementina, Io 1,1–5", "biblioteca": None},
    'marcial/esse-nihil-dicis': {"titulo": "Esse nihil dicis", "autor": "Marcial", "tipo": "poema", "ordem": 117, "fonte": "Epigramas, III,61"},
    'vulgata/laudate-dominum': {"titulo": "Laudate Dominum", "autor": "Vulgata", "tipo": "prosa", "ordem": 118, "fonte": "Vulgata Clementina, Sl 116 (117)", "biblioteca": None},
    'vulgata/ecce-nunc-benedicite': {"titulo": "Ecce nunc benedicite", "autor": "Vulgata", "tipo": "prosa", "ordem": 119, "fonte": "Vulgata Clementina, Sl 133 (134)", "biblioteca": None},
    'marcial/cum-voco-te-dominum': {"titulo": "Cum voco te dominum", "autor": "Marcial", "tipo": "poema", "ordem": 120, "fonte": "Epigramas, V,57"},
    'vulgata/fiat-lux': {"titulo": "Fiat lux", "autor": "Vulgata", "tipo": "prosa", "ordem": 121, "fonte": "Vulgata Clementina, Gn 1,1–5", "biblioteca": None},
    'vulgata/sicut-cervus': {"titulo": "Quemadmodum desiderat cervus", "autor": "Vulgata", "tipo": "prosa", "ordem": 122, "fonte": "Vulgata Clementina, Sl 41 (42),2–4", "biblioteca": None},
    'marcial/di-tibi-dent': {"titulo": "Di tibi dent", "autor": "Marcial", "tipo": "poema", "ordem": 123, "fonte": "Epigramas, VI,87"},
    'vulgata/deus-caritas-est': {"titulo": "Deus caritas est", "autor": "Vulgata", "tipo": "prosa", "ordem": 124, "fonte": "Vulgata Clementina, 1Io 4,7–10", "biblioteca": None},
    'vulgata/audi-israel': {"titulo": "Audi, Israel", "autor": "Vulgata", "tipo": "prosa", "ordem": 125, "fonte": "Vulgata Clementina, Dt 6,4–7", "biblioteca": None},
    'marcial/oplomachus-nunc-es': {"titulo": "Oplomachus nunc es", "autor": "Marcial", "tipo": "poema", "ordem": 126, "fonte": "Epigramas, VIII,74"},
    'vulgata/miserere': {"titulo": "Miserere mei, Deus", "autor": "Vulgata", "tipo": "prosa", "ordem": 127, "fonte": "Vulgata Clementina, Sl 50 (51),3–6", "biblioteca": None},
    'vulgata/parvulus-natus-est': {"titulo": "Parvulus natus est nobis", "autor": "Vulgata", "tipo": "prosa", "ordem": 128, "fonte": "Vulgata Clementina, Is 9,6", "biblioteca": None},
    'marcial/nescio-tam-multis': {"titulo": "Nescio tam multis", "autor": "Marcial", "tipo": "poema", "ordem": 129, "fonte": "Epigramas, XI,64"},
    'vulgata/de-profundis': {"titulo": "De profundis", "autor": "Vulgata", "tipo": "prosa", "ordem": 130, "fonte": "Vulgata Clementina, Sl 129 (130)", "biblioteca": None},
    'vulgata/speret-israel': {"titulo": "Domine, non est exaltatum", "autor": "Vulgata", "tipo": "prosa", "ordem": 131, "fonte": "Vulgata Clementina, Sl 130 (131)", "biblioteca": None},
    'marcial/omnia-promittis': {"titulo": "Omnia promittis", "autor": "Marcial", "tipo": "poema", "ordem": 132, "fonte": "Epigramas, XII,12"},
    'vulgata/beatitudines': {"titulo": "Beati pauperes spiritu", "autor": "Vulgata", "tipo": "prosa", "ordem": 133, "fonte": "Vulgata Clementina, Mt 5,3–10", "biblioteca": None},
    'marcial/ne-laudet-dignos': {"titulo": "Ne laudet dignos", "autor": "Marcial", "tipo": "poema", "ordem": 134, "fonte": "Epigramas, XII,80"},
    'vulgata/ego-sum-via': {"titulo": "Ego sum via", "autor": "Vulgata", "tipo": "prosa", "ordem": 135, "fonte": "Vulgata Clementina, Io 14,1–6", "biblioteca": None},
    'catulo/iucundum-mea-vita': {"titulo": "Iucundum, mea vita", "autor": "Catulo", "tipo": "poema", "ordem": 136, "fonte": "Poemas, 109"},
    'vulgata/ecce-ancilla-domini': {"titulo": "Ecce ancilla Domini", "autor": "Vulgata", "tipo": "prosa", "ordem": 137, "fonte": "Vulgata Clementina, Lc 1,34–38", "biblioteca": None},
    'catulo/quinti-si-tibi-vis': {"titulo": "Quinti, si tibi vis", "autor": "Catulo", "tipo": "poema", "ordem": 138, "fonte": "Poemas, 82"},
    'vulgata/si-linguis-hominum': {"titulo": "Si linguis hominum loquar", "autor": "Vulgata", "tipo": "prosa", "ordem": 139, "fonte": "Vulgata Clementina, 1Cor 13,1–3", "biblioteca": None},
    'catulo/huc-est-mens-deducta': {"titulo": "Huc est mens deducta", "autor": "Catulo", "tipo": "poema", "ordem": 140, "fonte": "Poemas, 75"},
    'vulgata/caritas-patiens-est': {"titulo": "Caritas patiens est", "autor": "Vulgata", "tipo": "prosa", "ordem": 141, "fonte": "Vulgata Clementina, 1Cor 13,4–8", "biblioteca": None},
    'fedro/vulpes-ad-personam-tragicam': {"titulo": "Vulpes ad personam tragicam", "autor": "Fedro", "tipo": "poema", "ordem": 142, "fonte": "Fábulas, I,7"},
    # leva de 28/12/2026: frases de autores, só por escolha
    'cicero/ubi-est-veritas': {"titulo": "Sed ubi est veritas?", "autor": "Cícero", "tipo": "prosa", "ordem": 143, "fonte": "Da natureza dos deuses, I,67"},
    'ovidio/qui-nimium-multis': {"titulo": "Qui nimium multis", "autor": "Ovídio", "tipo": "poema", "ordem": 144, "fonte": "Remédios do amor, 648"},
    'cicero/patria-est': {"titulo": "Patria est, ubicumque est bene", "autor": "Cícero", "tipo": "poema", "ordem": 145, "fonte": "Tusculanas, V,108 (verso de um poeta trágico)"},
    'ovidio/quidquid-id-est': {"titulo": "Quidquid id est, timeo", "autor": "Ovídio", "tipo": "poema", "ordem": 146, "fonte": "Heroides, XIX,203"},
    'fedro/non-qui-fuerimus': {"titulo": "Non qui fuerimus", "autor": "Fedro", "tipo": "poema", "ordem": 147, "fonte": "Fábulas, apêndice, 29,10"},
    'cicero/plena-errorum': {"titulo": "Plena errorum omnia", "autor": "Cícero", "tipo": "prosa", "ordem": 148, "fonte": "Tusculanas, I,104"},
    'ovidio/dum-loquor': {"titulo": "Dum loquor, hora fugit", "autor": "Ovídio", "tipo": "poema", "ordem": 149, "fonte": "Amores, I,11,15"},
    'seneca/bene-vivere': {"titulo": "Non enim vivere bonum est", "autor": "Sêneca", "tipo": "prosa", "ordem": 150, "fonte": "Cartas a Lucílio, 70,4"},
    'seneca/nusquam-est': {"titulo": "Nusquam est, qui ubique est", "autor": "Sêneca", "tipo": "prosa", "ordem": 151, "fonte": "Cartas a Lucílio, 2,2"},
    'seneca/non-quia-difficilia-sunt': {"titulo": "Non quia difficilia sunt", "autor": "Sêneca", "tipo": "prosa", "ordem": 152, "fonte": "Cartas a Lucílio, 104,26"},
    'seneca/non-potest-amor': {"titulo": "Non potest amor cum timore misceri", "autor": "Sêneca", "tipo": "prosa", "ordem": 153, "fonte": "Cartas a Lucílio, 47,18"},
    'fedro/periculosum-est-credere': {"titulo": "Periculosum est credere", "autor": "Fedro", "tipo": "poema", "ordem": 154, "fonte": "Fábulas, III,10,1"},
    'fedro/non-semper-ea-sunt': {"titulo": "Non semper ea sunt", "autor": "Fedro", "tipo": "poema", "ordem": 155, "fonte": "Fábulas, IV,2,5"},
    'seneca/omnia-aliena-sunt': {"titulo": "Omnia aliena sunt", "autor": "Sêneca", "tipo": "prosa", "ordem": 156, "fonte": "Cartas a Lucílio, 1,3"},
    'seneca/prope-est-a-te-deus': {"titulo": "Prope est a te deus", "autor": "Sêneca", "tipo": "prosa", "ordem": 157, "fonte": "Cartas a Lucílio, 41,1"},
    'ovidio/video-meliora': {"titulo": "Video meliora proboque", "autor": "Ovídio", "tipo": "poema", "ordem": 158, "fonte": "Metamorfoses, VII,20–21"},
    'seneca/ducunt-volentem-fata': {"titulo": "Ducunt volentem fata", "autor": "Sêneca", "tipo": "poema", "ordem": 159, "fonte": "Cartas a Lucílio, 107,11"},
    'ovidio/est-deus-in-nobis': {"titulo": "Est deus in nobis", "autor": "Ovídio", "tipo": "poema", "ordem": 160, "fonte": "Fastos, VI,5"},
    'cicero/alter-idem': {"titulo": "Tamquam alter idem", "autor": "Cícero", "tipo": "prosa", "ordem": 161, "fonte": "Da amizade, 80"},
    'fedro/numquam-est-fidelis': {"titulo": "Numquam est fidelis", "autor": "Fedro", "tipo": "poema", "ordem": 162, "fonte": "Fábulas, I,5,1"},
    # leva de 01/01/2027: Confissões, Padres, Imitação e Vulgata, só por escolha
    'santo-agostinho/fecisti-nos-ad-te': {"titulo": "Fecisti nos ad te", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 163, "fonte": "Confissões, I,1,1"},
    'santo-agostinho/salus-tua-ego-sum': {"titulo": "Salus tua ego sum", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 164, "fonte": "Confissões, I,5,5"},
    'santo-agostinho/interior-intimo-meo': {"titulo": "Interior intimo meo", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 165, "fonte": "Confissões, III,6,11"},
    'santo-agostinho/sed-noli-modo': {"titulo": "Sed noli modo", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 166, "fonte": "Confissões, VIII,7,17"},
    'santo-agostinho/sero-te-amavi-parte-1': {"titulo": "Sero te amavi", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 167, "fonte": "Confissões, X,27,38", "obra": "santo-agostinho/sero-te-amavi", "parte": 1, "trecho": "Sero te amavi, pulchritudo tam antiqua…", "biblioteca": "/biblioteca/santo-agostinho/sero-te-amavi/"},
    'santo-agostinho/sero-te-amavi-parte-2': {"titulo": "Sero te amavi", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 168, "fonte": "Confissões, X,27,38", "obra": "santo-agostinho/sero-te-amavi", "parte": 2, "trecho": "Et ecce intus eras et ego foris…", "biblioteca": "/biblioteca/santo-agostinho/sero-te-amavi/"},
    'santo-agostinho/sero-te-amavi-parte-3': {"titulo": "Sero te amavi", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 169, "fonte": "Confissões, X,27,38", "obra": "santo-agostinho/sero-te-amavi", "parte": 3, "trecho": "Mecum eras, et tecum non eram.", "biblioteca": "/biblioteca/santo-agostinho/sero-te-amavi/"},
    'santo-agostinho/da-quod-iubes': {"titulo": "Da quod iubes", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 170, "fonte": "Confissões, X,29,40"},
    'santo-agostinho/pondus-meum-amor-meus': {"titulo": "Pondus meum amor meus", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 171, "fonte": "Confissões, XIII,9,10"},
    'santo-agostinho/quid-est-ergo-tempus': {"titulo": "Quid est ergo tempus?", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 172, "fonte": "Confissões, XI,14,17"},
    'santo-agostinho/quid-autem-amo': {"titulo": "Quid autem amo, cum te amo?", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 173, "fonte": "Confissões, X,6,8"},
    'santo-agostinho/dilige-et-quod-vis-fac': {"titulo": "Dilige, et quod vis fac", "autor": "Santo Agostinho", "tipo": "prosa", "ordem": 174, "fonte": "Sobre a Primeira Carta de São João, VII,8"},
    'sao-bernardo/amo-quia-amo': {"titulo": "Amo, quia amo", "autor": "São Bernardo", "tipo": "prosa", "ordem": 175, "fonte": "Sermões sobre o Cântico dos Cânticos, 83,4"},
    'santo-anselmo/credo-ut-intelligam': {"titulo": "Credo, ut intelligam", "autor": "Santo Anselmo", "tipo": "prosa", "ordem": 176, "fonte": "Proslógio, 1"},
    'tomas-de-kempis/homo-proponit': {"titulo": "Homo proponit, sed Deus disponit", "autor": "Tomás de Kempis", "tipo": "prosa", "ordem": 177, "fonte": "Imitação de Cristo, I,19,2"},
    'sao-jeronimo/ignoratio-scripturarum': {"titulo": "Ignoratio Scripturarum", "autor": "São Jerônimo", "tipo": "prosa", "ordem": 178, "fonte": "Comentário a Isaías, prólogo"},
    'vulgata/si-deus-pro-nobis': {"titulo": "Si Deus pro nobis", "autor": "Vulgata", "tipo": "prosa", "ordem": 179, "fonte": "Vulgata Clementina, Rom 8,31", "biblioteca": None},
    'vulgata/omnia-possum': {"titulo": "Omnia possum", "autor": "Vulgata", "tipo": "prosa", "ordem": 180, "fonte": "Vulgata Clementina, Phil 4,13", "biblioteca": None},
    'vulgata/gaudete-in-domino': {"titulo": "Gaudete in Domino", "autor": "Vulgata", "tipo": "prosa", "ordem": 181, "fonte": "Vulgata Clementina, Phil 4,4", "biblioteca": None},
    'vulgata/dominus-regit-me': {"titulo": "Dominus regit me", "autor": "Vulgata", "tipo": "poema", "ordem": 182, "fonte": "Vulgata Clementina, Sl 22 (23),1", "biblioteca": None},
    'vulgata/venite-ad-me': {"titulo": "Venite ad me omnes", "autor": "Vulgata", "tipo": "prosa", "ordem": 183, "fonte": "Vulgata Clementina, Mt 11,28", "biblioteca": None},
    'vulgata/domine-ad-quem-ibimus': {"titulo": "Domine, ad quem ibimus?", "autor": "Vulgata", "tipo": "prosa", "ordem": 184, "fonte": "Vulgata Clementina, Io 6,69", "biblioteca": None},
}

# o que não tem card: nomes próprios, «amen» e «alleluia»
SEM_CARD = {
    'alleluia': {'lema': 'alleluia', 'classe': 'interjeição', 'g': 'gramatical',
                 'def': ['Aleluia: louvai a Deus. Palavra hebraica de louvor, própria do tempo da Páscoa.'],
                 'wiki': 'https://en.wiktionary.org/wiki/alleluia#Latin'},
    'amen': {'lema': 'amen', 'classe': 'interjeição', 'g': 'gramatical',
             'def': ['Amém: assim seja. Palavra hebraica que fecha a oração.'],
             'wiki': 'https://en.wiktionary.org/wiki/amen#Latin'},
    'maria': {'lema': 'Maria', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Maria, a mãe de Jesus.'],
              'wiki': 'https://en.wiktionary.org/wiki/Maria#Latin'},
    'iesus': {'lema': 'Iesus', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Jesus.'],
              'wiki': 'https://en.wiktionary.org/wiki/Iesus#Latin'},
    'sabidi': {'lema': 'Sabidius', 'classe': 'nome próprio', 'g': 'nome',
               'def': ['Sabídio, o homem a quem o epigrama se dirige.']},
    # Eneida I,1–11
    'troiae': {'lema': 'Troia', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Troia, a cidade de Príamo, na Ásia Menor, destruída pelos gregos.'],
               'wiki': 'https://en.wiktionary.org/wiki/Troia#Latin'},
    'italiam': {'lema': 'Italia', 'classe': 'nome próprio', 'g': 'nome', 'def': ['A Itália.'],
                'wiki': 'https://en.wiktionary.org/wiki/Italia#Latin'},
    'lavinia': {'lema': 'Lavinius', 'classe': 'adjetivo (nome próprio)', 'g': 'nome',
                'def': ['De Lavínio, a cidade que Eneias fundou no Lácio.'],
                'wiki': 'https://en.wiktionary.org/wiki/Lavinius#Latin'},
    'iunonis': {'lema': 'Iuno', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Juno, a rainha dos deuses, mulher de Júpiter.'],
                'wiki': 'https://en.wiktionary.org/wiki/Iuno#Latin'},
    'latio': {'lema': 'Latium', 'classe': 'nome próprio', 'g': 'nome', 'def': ['O Lácio, a região da Itália onde fica Roma.'],
              'wiki': 'https://en.wiktionary.org/wiki/Latium#Latin'},
    'latinum': {'lema': 'Latinus', 'classe': 'adjetivo (nome próprio)', 'g': 'nome', 'def': ['Latino, do Lácio.'],
                'wiki': 'https://en.wiktionary.org/wiki/Latinus#Latin'},
    'albani': {'lema': 'Albanus', 'classe': 'adjetivo (nome próprio)', 'g': 'nome',
               'def': ['Albano, de Alba Longa, a cidade que o filho de Eneias fundou e de onde veio Rômulo.'],
               'wiki': 'https://en.wiktionary.org/wiki/Albanus#Latin'},
    'romae': {'lema': 'Roma', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Roma.'],
              'wiki': 'https://en.wiktionary.org/wiki/Roma#Latin'},
    # Horácio, Odes I,11 e III,30; Vergílio, Bucólica IV,1–14
    'leuconoë': {'lema': 'Leuconoe', 'classe': 'nome próprio', 'g': 'nome',
                 'def': ['Leucônoe, a moça a quem a ode se dirige.']},
    'babylonios': {'lema': 'Babylonius', 'classe': 'adjetivo (nome próprio)', 'g': 'nome',
                   'def': ['Babilônico, da Babilônia, a terra dos astrólogos.'],
                   'wiki': 'https://en.wiktionary.org/wiki/Babylonius#Latin'},
    'iuppiter': {'lema': 'Iuppiter', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Júpiter, o rei dos deuses.'],
                 'wiki': 'https://en.wiktionary.org/wiki/Iuppiter#Latin'},
    'tyrrhenum': {'lema': 'Tyrrhenus', 'classe': 'adjetivo (nome próprio)', 'g': 'nome',
                  'def': ['Tirreno: o mar Tirreno, a oeste da Itália.'],
                  'wiki': 'https://en.wiktionary.org/wiki/Tyrrhenus#Latin'},
    'aquilo': {'lema': 'Aquilo', 'classe': 'nome próprio', 'g': 'nome',
               'def': ['O Aquilão, o vento norte, frio e violento.'],
               'wiki': 'https://en.wiktionary.org/wiki/aquilo#Latin'},
    'libitinam': {'lema': 'Libitina', 'classe': 'nome próprio', 'g': 'nome',
                  'def': ['Libitina, a deusa dos funerais; daí, a morte.'],
                  'wiki': 'https://en.wiktionary.org/wiki/Libitina#Latin'},
    'capitolium': {'lema': 'Capitolium', 'classe': 'nome próprio', 'g': 'nome',
                   'def': ['O Capitólio, a colina do templo de Júpiter, em Roma.'],
                   'wiki': 'https://en.wiktionary.org/wiki/Capitolium#Latin'},
    'aufidus': {'lema': 'Aufidus', 'classe': 'nome próprio', 'g': 'nome',
                'def': ['O Áufido (hoje Ofanto), rio da Apúlia, a terra de Horácio.'],
                'wiki': 'https://en.wiktionary.org/wiki/Aufidus#Latin'},
    'daunus': {'lema': 'Daunus', 'classe': 'nome próprio', 'g': 'nome',
               'def': ['Dauno, rei lendário da Apúlia, terra seca.'],
               'wiki': 'https://en.wiktionary.org/wiki/Daunus#Latin'},
    'aeolium': {'lema': 'Aeolius', 'classe': 'adjetivo (nome próprio)', 'g': 'nome',
                'def': ['Eólio: da Eólia, a terra de Safo e Alceu, os poetas líricos gregos.'],
                'wiki': 'https://en.wiktionary.org/wiki/Aeolius#Latin'},
    'italos': {'lema': 'Italus', 'classe': 'adjetivo (nome próprio)', 'g': 'nome', 'def': ['Itálico, da Itália.'],
               'wiki': 'https://en.wiktionary.org/wiki/Italus#Latin'},
    'delphica': {'lema': 'Delphicus', 'classe': 'adjetivo (nome próprio)', 'g': 'nome',
                 'def': ['Délfico, de Delfos, o santuário de Apolo, a quem o louro é sagrado.'],
                 'wiki': 'https://en.wiktionary.org/wiki/Delphicus#Latin'},
    'melpomene': {'lema': 'Melpomene', 'classe': 'nome próprio', 'g': 'nome',
                  'def': ['Melpômene, uma das Musas.'],
                  'wiki': 'https://en.wiktionary.org/wiki/Melpomene#Latin'},
    'sicelides': {'lema': 'Sicelis', 'classe': 'adjetivo (nome próprio)', 'g': 'nome',
                  'def': ['Siciliana, da Sicília, a terra de Teócrito, o pai da poesia pastoril.'],
                  'wiki': 'https://en.wiktionary.org/wiki/Sicelis#Latin'},
    'cumaei': {'lema': 'Cumaeus', 'classe': 'adjetivo (nome próprio)', 'g': 'nome',
               'def': ['De Cumas, a cidade da Sibila, a profetisa.'],
               'wiki': 'https://en.wiktionary.org/wiki/Cumaeus#Latin'},
    'saturnia': {'lema': 'Saturnius', 'classe': 'adjetivo (nome próprio)', 'g': 'nome',
                 'def': ['De Saturno, o deus da idade de ouro.'],
                 'wiki': 'https://en.wiktionary.org/wiki/Saturnius#Latin'},
    'lucina': {'lema': 'Lucina', 'classe': 'nome próprio', 'g': 'nome',
               'def': ['Lucina, a deusa dos partos (aqui, Diana, irmã de Apolo).'],
               'wiki': 'https://en.wiktionary.org/wiki/Lucina#Latin'},
    'apollo': {'lema': 'Apollo', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Apolo, o deus da luz e da poesia.'],
               'wiki': 'https://en.wiktionary.org/wiki/Apollo#Latin'},
    'pollio': {'lema': 'Pollio', 'classe': 'nome próprio', 'g': 'nome',
               'def': ['Polião: na écloga de Vergílio, Caio Asínio Polião, cônsul em 40 a.C.; no epigrama de Marcial, um homem que promete tudo depois de beber.'],
               'wiki': 'https://en.wiktionary.org/wiki/Pollio#Latin'},
    # orações, leva A (16/11/2026)
    "christe": {"lema": "Christus", "classe": "nome próprio", "g": "nome", "def": ["Cristo, o Ungido: título de Jesus."], "wiki": "https://en.wiktionary.org/wiki/Christus#Latin"},
    "christi": {"lema": "Christus", "classe": "nome próprio", "g": "nome", "def": ["Cristo, o Ungido: título de Jesus."], "wiki": "https://en.wiktionary.org/wiki/Christus#Latin"},
    "christo": {"lema": "Christus", "classe": "nome próprio", "g": "nome", "def": ["Cristo, o Ungido: título de Jesus."], "wiki": "https://en.wiktionary.org/wiki/Christus#Latin"},
    "christum": {"lema": "Christus", "classe": "nome próprio", "g": "nome", "def": ["Cristo, o Ungido: título de Jesus."], "wiki": "https://en.wiktionary.org/wiki/Christus#Latin"},
    "eleison": {"lema": "eleison", "classe": "verbo (imperativo)", "g": "gramatical", "def": ["Tende piedade, em grego: «Kyrie, eleison»."], "wiki": "https://en.wiktionary.org/wiki/eleison#Latin"},
    "gabrielis": {"lema": "Gabriel", "classe": "nome próprio", "g": "nome", "def": ["Gabriel, o arcanjo que anunciou a Maria."]},
    "iesu": {"lema": "Iesus", "classe": "nome próprio", "g": "nome", "def": ["Jesus."], "wiki": "https://en.wiktionary.org/wiki/Iesus#Latin"},
    "iesum": {"lema": "Iesus", "classe": "nome próprio", "g": "nome", "def": ["Jesus."], "wiki": "https://en.wiktionary.org/wiki/Iesus#Latin"},
    "kyrie": {"lema": "Kyrie", "classe": "interjeição", "g": "gramatical", "def": ["Senhor, em grego: «Kyrie, eleison» é «Senhor, tende piedade»."], "wiki": "https://en.wiktionary.org/wiki/Kyrie#Latin"},
    "pilato": {"lema": "Pilatus", "classe": "nome próprio", "g": "nome", "def": ["Pilatos, o governador romano da Judeia que condenou Jesus."]},
    "pontio": {"lema": "Pontius", "classe": "nome próprio", "g": "nome", "def": ["Pôncio, nome de família romano, o de Pilatos."]},
    "sion": {"lema": "Sion", "classe": "nome próprio", "g": "nome", "def": ["Sião, o monte santo de Jerusalém, cidade de Deus."], "wiki": "https://en.wiktionary.org/wiki/Sion#Latin"},
    "thomas": {"lema": "Thomas", "classe": "nome próprio", "g": "nome", "def": ["Tomé, o apóstolo que só creu depois de ver as chagas do Senhor."]},
    # poemas curtos de 16/11/2026
    'lesbia': {'lema': 'Lesbia', 'classe': 'nome próprio', 'g': 'nome',
               'def': ['Lésbia, a amada dos poemas de Catulo.'],
               'wiki': 'https://en.wiktionary.org/wiki/Lesbia#Latin'},
    'persicos': {'lema': 'Persicus', 'classe': 'adjetivo (nome próprio)', 'g': 'nome',
                 'def': ['Persa, da Pérsia: para os romanos, a terra do luxo.'],
                 'wiki': 'https://en.wiktionary.org/wiki/Persicus#Latin'},
    # leva 1a de 19/11/2026
    'avite': {'lema': 'Avitus', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Avito, o amigo a quem Marcial dedica o epigrama.']},
    'fidentine': {'lema': 'Fidentinus', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Fidentino, o plagiário que recitava os versos de Marcial como seus.']},
    'diaulus': {'lema': 'Diaulus', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Diaulo, o médico que virou coveiro nos epigramas de Marcial.']},
    'fabulla': {'lema': 'Fabulla', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Fabula, a mulher vaidosa do epigrama.']},
    'cinna': {'lema': 'Cinna', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Cina, um dos alvos dos epigramas de Marcial.']},
    'thais': {'lema': 'Thais', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Taís, nome grego de mulher, comum nos epigramas.']},
    'laecania': {'lema': 'Laecania', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Lecânia, a mulher de dentes postiços do epigrama.']},
    'aemiliane': {'lema': 'Aemilianus', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Emiliano, o pobre a quem o epigrama se dirige.']},
    'vacerra': {'lema': 'Vacerra', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Vacerra, o que só admirava os poetas mortos.']},
    'matthaeum': {'lema': 'Matthaeus', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Mateus, o apóstolo e evangelista.']},
    'hosanna': {'lema': 'hosanna', 'classe': 'interjeição', 'g': 'gramatical', 'def': ['Hosana: salva, por favor! Aclamação hebraica de louvor.'], 'wiki': 'https://en.wiktionary.org/wiki/hosanna#Latin'},
    'sabaoth': {'lema': 'Sabaoth', 'classe': 'nome (hebraico)', 'g': 'gramatical', 'def': ['Dos exércitos: palavra hebraica, em «Senhor Deus Sabaoth», o Senhor dos exércitos (do céu).'], 'wiki': 'https://en.wiktionary.org/wiki/Sabaoth#Latin'},
    # leva 1b de 19/11/2026
    'gallia': {'lema': 'Gallia', 'classe': 'nome próprio', 'g': 'nome', 'def': ['A Gália, a terra dos gauleses (hoje, sobretudo a França e a Bélgica).']},
    'belgae': {'lema': 'Belgae', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Os belgas, o povo do norte da Gália.']},
    'aquitani': {'lema': 'Aquitani', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Os aquitanos, o povo do sudoeste da Gália.']},
    'celtae': {'lema': 'Celtae', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Os celtas: o nome que os gauleses do centro davam a si mesmos.']},
    'galli': {'lema': 'Galli', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Os gauleses: o nome romano dos celtas da Gália.']},
    'catilina': {'lema': 'Catilina', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Catilina, o senador que conspirou contra Roma em 63 a.C.']},
    'lucili': {'lema': 'Lucilius', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Lucílio, o amigo a quem Sêneca escreve as cartas.']},
    # leva 2 de 19/11/2026
    'mariam': {'lema': 'Maria', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Maria, a mãe de Jesus.'], 'wiki': 'https://en.wiktionary.org/wiki/Maria#Latin'},
    # leva 3 de 19/11/2026
    'israel': {'lema': 'Israel', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Israel, o povo de Deus (e o patriarca Jacó, que deu o nome ao povo).'], 'wiki': 'https://en.wiktionary.org/wiki/Israel#Latin'},
    'david': {'lema': 'David', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Davi, o rei de Israel, de cuja casa vem o Messias.'], 'wiki': 'https://en.wiktionary.org/wiki/David#Latin'},
    'abraham': {'lema': 'Abraham', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Abraão, o patriarca, pai do povo de Israel.'], 'wiki': 'https://en.wiktionary.org/wiki/Abraham#Latin'},
    'meriba': {'lema': 'Meriba', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Meribá, o lugar do deserto onde o povo discutiu com Deus por falta de água (Ex 17).']},
    'massa': {'lema': 'Massa', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Massá, o lugar do deserto onde o povo tentou a Deus (Ex 17); o mesmo episódio de Meribá.']},
    'evae': {'lema': 'Eva', 'classe': 'nome próprio', 'g': 'nome', 'def': ['Eva, a primeira mulher.'], 'wiki': 'https://en.wiktionary.org/wiki/Eva#Latin'},
    'cherubim': {'lema': 'Cherubim', 'classe': 'nome (hebraico)', 'g': 'nome', 'def': ['Os Querubins, uma das ordens dos anjos (plural hebraico de cherub).'], 'wiki': 'https://en.wiktionary.org/wiki/cherubim#Latin'},
    'seraphim': {'lema': 'Seraphim', 'classe': 'nome (hebraico)', 'g': 'nome', 'def': ['Os Serafins, uma das ordens dos anjos (plural hebraico de seraph).'], 'wiki': 'https://en.wiktionary.org/wiki/seraphim#Latin'},
    # orações, leva B (17/11/2026)
    "anania": {"lema": "Ananias", "classe": "nome próprio", "g": "nome", "def": ["Ananias, um dos três jovens na fornalha de Babilônia (Dn 3)."]},
    "azaria": {"lema": "Azarias", "classe": "nome próprio", "g": "nome", "def": ["Azarias, um dos três jovens na fornalha de Babilônia (Dn 3)."]},
    "christus": {"lema": "Christus", "classe": "nome próprio", "g": "nome", "def": ["Cristo, o Ungido: título de Jesus."], "wiki": "https://en.wiktionary.org/wiki/Christus#Latin"},
    "davidica": {"lema": "Davidicus", "classe": "adjetivo (nome próprio)", "g": "nome", "def": ["De Davi, o rei de Israel, antepassado de Jesus."]},
    "laurentio": {"lema": "Laurentius", "classe": "nome próprio", "g": "nome", "def": ["São Lourenço, diácono de Roma, mártir queimado numa grelha em 258."]},
    "mariae": {"lema": "Maria", "classe": "nome próprio", "g": "nome", "def": ["Maria, a mãe de Jesus (genitivo)."]},
    "misael": {"lema": "Misael", "classe": "nome próprio", "g": "nome", "def": ["Misael, um dos três jovens na fornalha de Babilônia (Dn 3)."]},
    # leva de 27/12/2026
    'caesar': {"lema": "Caesar", "classe": "nome próprio", "g": "nome", "def": ["César, o imperador (no epigrama, Domiciano)."]},
    'priscus': {"lema": "Priscus", "classe": "nome próprio", "g": "nome", "def": ["Prisco, o homem que perde o título de senhor no epigrama; o nome quer dizer «antigo», e o verso joga com isso: agora és só Prisco, como antes."]},
    'fauste': {"lema": "Faustus", "classe": "nome próprio", "g": "nome", "def": ["Fausto, o homem que se gaba das cartas às moças, no epigrama."]},
    'callistratus': {"lema": "Callistratus", "classe": "nome próprio", "g": "nome", "def": ["Calístrato, o que elogia todo o mundo, no epigrama."]},
    'quinti': {"lema": "Quintius", "classe": "nome próprio", "g": "nome", "def": ["Quíntio, o amigo a quem Catulo pede que não lhe tire a amada."]},
    'catullum': {"lema": "Catullus", "classe": "nome próprio", "g": "nome", "def": ["Catulo, o próprio poeta."]},
    'elisabeth': {"lema": "Elisabeth", "classe": "nome próprio", "g": "nome", "def": ["Isabel, a parenta de Maria, mãe de João Batista."]},
}

PALAVRA = re.compile(r'[A-Za-zÀ-ÿ]+')


def classe_de(card):
    tags = card.get('tags', [])
    if 'substantivo' in tags:
        fim = card.get('enunciado', '').rstrip().rstrip('.').split(',')[-1].strip()
        return {'m': 'substantivo masculino', 'f': 'substantivo feminino', 'n': 'substantivo neutro'}.get(fim, 'substantivo')
    for t, nome in (('verbo', 'verbo'), ('adjetivo', 'adjetivo'), ('pronomes', 'pronome'), ('preposição', 'preposição'),
                    ('advérbio', 'advérbio'), ('conjunção', 'conjunção'), ('interjeição', 'interjeição')):
        if t in tags:
            return nome
    return ''


def destino_de(entrada, cards):
    c = cards[entrada['c']]
    d = {'lema': c['la'], 'classe': classe_de(c)}
    if entrada.get('f'):
        d['forma'] = entrada['f']
    if entrada.get('fn'):
        d['funcao'] = entrada['fn']
    d['card'] = c['id']
    d['wiki'] = 'https://en.wiktionary.org/wiki/' + c['la'] + '#Latin'
    return d


def sem_card(entrada):
    k = entrada['w'].lower()
    if k not in SEM_CARD:
        raise SystemExit(f"«{entrada['w']}» não tem card nem destino em SEM_CARD")
    d = dict(SEM_CARD[k])
    if entrada.get('f'):
        d['forma'] = entrada['f']
    # no nome próprio, a função sem a repetição do nome («nome próprio, Maria: a quem se fala»)
    fn = entrada.get('fn', '')
    if d['g'] == 'nome' and ':' in fn:
        d['funcao'] = fn.split(':', 1)[1].strip()
    return d


def linha_de(trecho, cards, destinos):
    """A linha em pedaços [texto, chave]; cada palavra consome uma ou duas entradas de
    «palavras» (duas quando a palavra junta duas, como tecum = te + cum)."""
    fila = list(trecho['palavras'])
    p, pos = [], 0
    ms = list(PALAVRA.finditer(trecho['la']))
    for k, m in enumerate(ms):
        if m.start() > pos:
            p.append([trecho['la'][pos:m.start()], None])
        w = m.group(0)
        if not fila:
            raise SystemExit(f"{trecho['id']}: sobrou «{w}» sem anotação")
        partes = [fila.pop(0)]
        # a enclítica vem anotada à parte, com hífen: Longeque = Longe + -que
        while partes[0]['w'].lower() != w.lower() and ''.join(x['w'].lstrip('-') for x in partes).lower() != w.lower():
            if not fila or len(partes) > 2:
                raise SystemExit(f"{trecho['id']}: «{w}» não bate com a anotação")
            partes.append(fila.pop(0))
        # a mesma palavra repetida no texto («Sanctus, Sanctus», «fui, fui») é uma entrada cada
        prox = ms[k + 1].group(0).lower() if k + 1 < len(ms) else None
        if partes[0]['w'].lower() == w.lower() and fila and fila[0]['w'].lower() == w.lower() and prox != w.lower():
            partes.append(fila.pop(0))
        ds = [destino_de(x, cards) if x.get('c') else sem_card(x) for x in partes]
        d = ds[0] if len(ds) == 1 else {'partes': ds}
        p.append([w, chave_para(w.lower(), d, destinos)])
        pos = m.end()
    if pos < len(trecho['la']):
        p.append([trecho['la'][pos:], None])
    if fila:
        raise SystemExit(f"{trecho['id']}: anotação a mais: {[x['w'] for x in fila]}")
    return {'t': trecho['la'], 'p': p, 'card': trecho['id']}


def chave_para(base, d, destinos):
    """A mesma palavra com a mesma análise usa a mesma chave; com outra, «base#2», «base#3»…"""
    k, n = base, 1
    while k in destinos and destinos[k] != d:
        n += 1
        k = f'{base}#{n}'
    destinos[k] = d
    return k


def chave_latina(w):
    """A mesma chave do build (chaveLatina): minúscula, sem acento, sem o hífen da enclítica, j→i, v→u."""
    s = unicodedata.normalize('NFD', str(w).lower())
    s = ''.join(ch for ch in s if not unicodedata.combining(ch)).lstrip('-')
    return s.replace('j', 'i').replace('v', 'u')


def flexoes_do_verso(verso, flexao):
    """As flexões das formas do verso (LATIM.md §3.8), na ordem da leitura: o verso espera também
    elas, e não só os lemas (o build as põe logo depois do lema de cada uma)."""
    saida = []
    for p in verso['palavras']:
        if p.get('c') and not p['w'].startswith('-'):
            f = flexao.get(chave_latina(p['w']) + '|' + p['c'])
            if f and f not in saida:
                saida.append(f)
    return saida


def montar():
    cards = {}
    for f in sorted(BARALHO.glob('*.json')):
        for c in json.loads(f.read_text(encoding='utf-8')):
            cards[c['id']] = c
    flexao = {chave_latina(c['la']) + '|' + c['lema']: c['id'] for c in cards.values() if c.get('tipo') == 'flexao'}
    # o texto vem dos versos anotados; o card é o trecho (a frase), que pode atravessar o verso
    # (cortes.py, desde 04/11/2026)
    versos = json.loads(VERSOS.read_text(encoding='utf-8'))
    trechos = {}
    for c in cards.values():
        if c.get('tipo') == 'frase' and c.get('texto'):
            trechos.setdefault(c['texto'], []).append(c)
    DESTINO.mkdir(parents=True, exist_ok=True)
    for tid, vs in sorted(versos.items()):
        if tid not in TEXTOS:
            raise SystemExit(f'o texto {tid} não está em TEXTOS')
        meta = TEXTOS[tid]
        ts = sorted(trechos.get(tid, []), key=lambda c: c['linha'])
        if [c['linha'] for c in ts] != list(range(1, len(ts) + 1)):
            raise SystemExit(f'{tid}: os trechos não vão de 1 a {len(ts)} («linha» é a ordem deles)')
        cobertos = set()
        for c in ts:
            a, b = c.get('versos') or (0, 0)
            if not 1 <= a <= b <= len(vs):
                raise SystemExit(f"{c['id']}: «versos» fora do texto")
            cobertos.update(range(a, b + 1))
        # o verso repetido (a antífona que volta, «Oremus.») não ganha trecho de novo: basta que cada
        # palavra com card dele esteja em alguma frase do baralho (trecho ou frase de uso; cortes.py, so_letras)
        em_trecho = {w for c in cards.values() if c.get('tipo') == 'frase'
                     for w in re.findall(r'[a-z]+', c['la'].lower())}
        for n, v in enumerate(vs, 1):
            if n not in cobertos and all(w in em_trecho for p in v['palavras'] if p.get('c')
                                         for w in re.findall(r'[a-z]+', p['w'].lower())):
                cobertos.add(n)
        if cobertos != set(range(1, len(vs) + 1)):
            raise SystemExit(f'{tid}: versos sem trecho: {sorted(set(range(1, len(vs) + 1)) - cobertos)}')
        destinos = {}
        linhas = []
        for n, v in enumerate(vs, 1):
            linha = linha_de(dict(v, id=f'{tid}#{n}'), cards, destinos)
            del linha['card']
            fl = flexoes_do_verso(v, flexao)
            if fl:
                linha['flexoes'] = fl
            linhas.append(linha)
        autor, pasta = tid.split('/')
        texto = {'id': tid, 'idioma': 'la', 'tipo': meta['tipo'], 'titulo': meta['titulo'], 'autor': meta['autor'],
                 'ano': None, 'biblioteca': meta.get('biblioteca', f'/biblioteca/{autor}/{pasta}/'), 'ordem': meta['ordem']}
        for k in ('fonte', 'obra', 'parte', 'trecho'):
            if meta.get(k):
                texto[k] = meta[k]
        texto['blocos'] = [linhas]
        texto['destinos'] = destinos
        arq = DESTINO / f'{autor}--{pasta}.json'
        arq.write_text(json.dumps(texto, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
        print(f'{arq.name}: {len(linhas)} versos, {len(ts)} trechos, {len(destinos)} chaves')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    montar()
