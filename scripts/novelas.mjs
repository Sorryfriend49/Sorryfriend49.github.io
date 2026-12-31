/* ===================================
   FROZEN PROJECT: novelas coreanas y chinas
   AniList solo tiene novelas japonesas. Las coreanas y las chinas (casi todas salieron primero en internet,
   y de ellas vienen la mayoría de los manhwas y manhuas) se traen de MangaUpdates: nombres, autores, fechas,
   capítulos, géneros, dónde leerlas y su puntaje. La portada y otro puntaje salen de MyAnimeList si también
   está ahí; si no, la portada es la de MangaUpdates o, si es muy chica, la de Bangumi (una base china).
   Lo corre la tarea de la comunidad (.github/workflows/comunidad.yml) después de comunidad.mjs y antes de
   lista.mjs. Escribe datos/novelas.json; lista.mjs las junta con las demás.

   La lista está en "novelas", en catalogo.json. Para agregar una a mano, búscala en mangaupdates.com, copia el
   código de su dirección (en https://www.mangaupdates.com/series/bscy5i1/... es "bscy5i1") y ponla al final como
   { "mangaupdates": "bscy5i1" }. Lo demás se llena solo. Se puede cambiar "titulo", y fijar a mano "portada"
   (una dirección), "idioma" ("ko", "zh" o "en"), "inicio" y "fin" (los años en que salió), "mal" (su número en
   MyAnimeList, o false si no es ninguna), "nombres" (otros nombres para buscarla, como el de su edición en español)
   y "enlaces" (dónde leerla, si MangaUpdates no lo dice: [["Norma Editorial", "https://…", "es", "tomos"]]).
   Para quitar una, borra su línea: si había entrado sola, no vuelve.

   Cada día hábil entran solas hasta 5: primero las novelas originales de los manhwas y manhuas del catálogo
   (las anota comunidad.mjs en datos/ids.json) y después las que más se ven en MangaUpdates. Las que solo tienen
   una portada chica esperan ("enEspera", en datos/novelas.json) y completan los días en que faltan. Nunca obras
   para adultos, ni las que estén en "excluidas" (ahí también vale el código de MangaUpdates).
   Cada una se renueva por completo al llegar y después una vez por semana si sigue saliendo, o cada 4 semanas si
   ya terminó. Si MangaUpdates no responde, todo queda como estaba.
   Para probarlo en tu PC: node scripts/novelas.mjs   (--agregar: también las nuevas; --simular: sin cambiar nada)
=================================== */
import { appendFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crearCliente, leerJSON, escribirJSON, dormir, mangaUpdatesManual } from './comunidad.mjs';
import { escribirCatalogo, EDITORIALES } from './catalogo.mjs';
import { redondear, slug, normalizarTitulo } from './analisis.mjs';
import { ETIQUETAS, ETIQUETAS_OCULTAS } from './etiquetas.mjs';
import { diaHabil } from './niveles.mjs';
import { enEspanol, nombresEnEspanol } from './espanol.mjs';

const MANGAUPDATES = 'https://api.mangaupdates.com/v1';
const MAL = 'https://api.myanimelist.net/v2';
const BANGUMI = 'https://api.bgm.tv/v0';
// Bangumi pide que cada programa diga quién es y dónde encontrarlo
const AGENTE_BANGUMI = 'Sorryfriend49/frozen-project (https://github.com/Sorryfriend49/Sorryfriend49.github.io)';

export const POR_DIA = 5;                    // cuántas entran solas cada día hábil
const DIAS_SI_SALE = 7, DIAS_SI_TERMINO = 28;    // cada cuánto se renueva
const RENOVAR_POR_DIA = 60;                  // sin contar las nuevas: así ninguna vez tarda de más
const DIAS_PARA_REBUSCAR = 60;               // si no está en MyAnimeList o Bangumi, se vuelve a buscar
const DIAS_DESCARTADA = 90;                  // una que no cumple no se vuelve a mirar en este tiempo
const ANCHO_BUENO = 225;                     // desde aquí (en píxeles) una portada llena su lugar sin verse borrosa
const MIN_VOTOS = 30;                        // con menos, el puntaje de MangaUpdates es casi el promedio del sitio
const PAGINAS_POPULARES = 20, MAX_CONSULTAS = 90;   // hasta dónde se buscan las nuevas de cada día (de a 50 por página), y a cuántas se les mira la ficha
const MAX_SINONIMOS = 10, MAX_ETIQUETAS = 8;

const hoyEs = fecha => fecha.toISOString().slice(0, 10);
const diasEntre = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const lista = x => Array.isArray(x) ? x : [];
const dominioDe = url => { try { return new URL(url).hostname.replace(/^(www|m)\./, '').toLowerCase(); } catch { return ''; } };

/* ---------- Nombres ---------- */
const HANGUL = /\p{Script=Hangul}/u, HAN = /\p{Script=Han}/u, KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
// MangaUpdates aclara muchos nombres: «(Novel)», «(Novela)», «(소설)», «(Soseol)», «(Xiaoshuo)»…
const ACLARACION = /\s*[(（[][^()（）[\]]*[)）\]]\s*$/;
export const sinAclaracion = t => String(t || '').replace(/([)）\]])['"]+\s*$/, '$1').replace(ACLARACION, '').replace(ACLARACION, '').replace(/^([^(]*?)\s*novela?\)$/i, '$1').replace(/\s+/g, ' ').trim();
// Letras latinas del inglés, del español y de la romanización (ā, ǎ…); deja afuera el vietnamita, el turco, el polaco…
const LATINO = /^[\x20-\x7e’‘“”–—…áéíóúüñÁÉÍÓÚÜÑ¿¡āēīōūǖǎěǐǒǔǚàèìòùǜ]+$/;
const EN_INGLES = /\b(the|of|a|an|is|in|to|my|and|for|with|i|i'm|how|who|from|by|as|on|at|not|was|be)\b/i;
const ROMANIZADO = /\((soseol|xiaoshuo)\)/i;
const TONOS = /[āēīōūǖǎěǐǒǔǚ]|[a-z][àèìòùǜ]/i;
const PINYIN = /[ǎěǐǒǔǖǘǚǜ]/i;                // tildes que solo lleva el chino en letras latinas (el japonés también usa ō y ū)
// Las sílabas del chino en letras latinas. Un título con tres palabras o más, todas de esas sílabas, está en pinyin
// («Gu Fang Bu Zi Shang»); casi ninguno japonés pasa: «Isekai Tensei» no, porque «i» y «ten» no existen en chino
const SILABAS = new RegExp('^(?:' + [
    '[bpm](?:iao|ian|ing|ang|eng|ai|an|ao|ei|en|ie|in|ou|a|e|i|o|u)', 'f(?:ang|eng|an|ei|en|ou|a|o|u)',
    'd(?:iao|ian|ing|ang|eng|ong|uan|ai|an|ao|ei|en|ia|ie|iu|ou|ui|un|uo|a|e|i|u)', 't(?:iao|ian|ing|ang|eng|ong|uan|ai|an|ao|ie|ou|ui|un|uo|a|e|i|u)',
    '[nl](?:iang|iao|ian|ing|ang|eng|ong|uan|ai|an|ao|ei|en|ia|ie|in|iu|ou|ue|un|uo|a|e|i|u|v)',
    '[gkh](?:uang|uai|uan|ang|eng|ong|ai|an|ao|ei|en|ou|ua|ui|un|uo|a|e|u)', '[jqx](?:iang|iong|iao|ian|ing|uan|ia|ie|in|iu|ue|un|i|u)',
    '(?:zh|ch|sh)(?:uang|uai|uan|ang|eng|ong|ai|an|ao|ei|en|ou|ua|ui|un|uo|a|e|i|u)', '[zcs](?:uan|ang|eng|ong|ai|an|ao|ei|en|ou|ui|un|uo|a|e|i|u)',
    'r(?:ang|eng|ong|uan|an|ao|en|ou|ua|ui|un|uo|e|i|u)', 'y(?:ang|ing|ong|uan|an|ao|in|ou|ue|un|a|e|i|o|u)', 'w(?:ang|eng|ai|an|ei|en|a|o|u)', 'ang|ai|an|ao|er|ou|a|e|o'
].join('|') + ')+$', 'i');
const enPinyin = t => { const palabras = String(t || '').replace(/['’]/g, '').split(/[^\p{L}]+/u).filter(Boolean); return palabras.length >= 3 && palabras.every(p => SILABAS.test(p)); };

// Los nombres de la serie, sin repetir: { principal, nativos, romanizados, otros }
export function nombresDe(serie){
    const principal = sinAclaracion(serie && serie.title);
    const vistos = new Set();
    const nuevos = t => t && !vistos.has(t.toLowerCase()) && vistos.add(t.toLowerCase());
    nuevos(principal);
    const nativos = [], romanizados = [], otros = [];
    for (const x of lista(serie && serie.associated)){
        const completo = String((x && x.title) || '');
        const nombre = sinAclaracion(completo);
        if (nombre.length < 2 || !nuevos(nombre)) continue;
        if ((HANGUL.test(nombre) || HAN.test(nombre)) && !KANA.test(nombre)) nativos.push(nombre);
        else if (!LATINO.test(nombre)) continue;
        else if (ROMANIZADO.test(completo)) romanizados.push(nombre);
        else otros.push(nombre);
    }
    // En español primero: es como la busca quien lee en español
    otros.sort((a, b) => Number(enEspanol(b)) - Number(enEspanol(a)));
    return { principal, nativos, romanizados, otros };
}

/* De qué país es: lo que dice la entrada de catalogo.json; si no, las categorías de MangaUpdates, el tipo de su
   adaptación, quién la publicó, la página donde salió y sus nombres. null: japonesa o no se sabe (no entra) */
const ORIGINALES = { ko: /(^|\.)(naver\.com|naver\.me|kakao\.com|ridibooks\.com|munpia\.com|joara\.com|novelpia\.com|bookcube\.com|onestory\.co\.kr|mrblue\.com)$/,
    zh: /(^|\.)(qidian\.com|jjwxc\.net|zongheng\.com|17k\.com|faloo\.com|sfacg\.com|ciweimao\.com|qimao\.com|fanqienovel\.com|shuqi\.com|tangsanshu\.com)$/ };
// Las páginas y editoriales que solo publican obras de su país, como las escribe MangaUpdates (sin espacios ni signos)
const PUBLICAN = { ko: /^(naver|munpia|kakao|ridi|novelpia|joara|bookcube|kwbooks|dcmedia|dcbooks|dncmedia|rokmedia|clproduction|breathe$|raonem|jcmedia|yeondam|papyrus|seednovel)/,
    zh: /^(qidian|jjwxc|jinjiang|17k|yuewen|zongheng|sfacg|zhulang|faloo|ciweimao|fanqie|qimao|shuqi|chuangshi|hongxiu|xiaoxiang|motie|tadu|heiyan|ueishiang|angelpublishing)/ };
// La descripción trae enlaces a la obra original y, aparte, a sus traducciones («**Official Translation:** [Korean](…)»): esas no cuentan
function sinTraducciones(descripcion){
    let traduccion = false;
    return String(descripcion || '').split('\n').filter(linea => {
        if (/official\s+(\w+\s+)?translation/i.test(linea)) traduccion = true;
        else if (/^\s*\*\*|\boriginal\b/i.test(linea)) traduccion = false;
        return !traduccion;
    }).join('\n');
}
export function idiomaDe(serie, { entrada = {}, adaptacion = null } = {}){
    if (['ko', 'zh', 'en'].includes(entrada.idioma)) return entrada.idioma;
    const categorias = new Set(lista(serie.categories).map(c => c.category));
    if (categorias.has('Korean Novel')) return 'ko';
    if (categorias.has('Chinese Novel')) return 'zh';
    if (categorias.has('Japanese Novel') || categorias.has('Light Novel')) return null;
    if (adaptacion && adaptacion.tipo === 'manhwa') return 'ko';
    if (adaptacion && adaptacion.tipo === 'manhua') return 'zh';
    if (['Adapted to Manhua', 'Adapted to Donghua', 'Adapted to Chinese Drama', 'Danmei', 'Xianxia'].some(c => categorias.has(c))) return 'zh';
    if (['Adapted to Manhwa', 'Adapted to Webtoon', 'Adapted to Korean Drama', 'South Korea'].some(c => categorias.has(c))) return 'ko';
    const originales = lista(serie.publishers).filter(p => p.type === 'Original').map(p => String(p.publisher_name || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
    const paises = Object.keys(PUBLICAN).filter(idioma => originales.some(p => PUBLICAN[idioma].test(p)));
    if (paises.length === 1) return paises[0];
    const dominios = [...sinTraducciones(serie.description).matchAll(/\((https?:[^)\s]+)\)/g)].map(m => dominioDe(m[1]));
    for (const [idioma, re] of Object.entries(ORIGINALES)) if (dominios.some(d => re.test(d))) return idioma;
    const nombres = lista(serie.associated).map(x => String((x && x.title) || ''));
    if (nombres.some(n => KANA.test(n))) return null;
    if (/\bXian(xia|huan)?\b|Wuxia|Cultivation/.test([...categorias].join(' ')) || nombres.some(n => PINYIN.test(n))) return 'zh';
    // Por sus nombres, solo si no hay duda. Un nombre en caracteres chinos no basta: muchas japonesas no llevan kana en
    // el suyo («異世界拷問姫»), y las chinas famosas también tienen nombre en coreano
    if (enPinyin(sinAclaracion(serie.title))) return 'zh';
    return nombres.some(n => HANGUL.test(n)) && !nombres.some(n => HAN.test(n)) ? 'ko' : null;
}

/* ---------- Capítulos, tomos y estado ----------
   «status» es texto libre, con una línea por formato y a veces el detalle debajo:
   «551 WN Chapters (Complete) ⏎ 23 Digital Volumes (Munpia; Complete) ⏎ Web Novel parts breakdown: …»
   «134 Chapters + Prologue + 40 Side Stories (Complete)», «**8** Volumes // **244** Chapters + **8** Extras» */
export function leerEstado(serie){
    const texto = String((serie && serie.status) || '').replace(/\*/g, '').replace(/(\d),(?=\d{3}\b)/g, '$1');
    const lineas = texto.split(/\n|\/\//).map(l => l.trim()).filter(Boolean);
    const numero = m => m ? Number(m[1]) : 0;
    let capitulos = 0, tomos = 0, deCapitulos = '';
    for (const l of lineas){
        // «Total Chapters: 432», «551 WN Chapters» o «1614 (1610) Chapters», más los extras de esa misma línea. Lo que va
        // entre paréntesis es el detalle, que ya está contado: «270 WN Chapters (243 + 27 SS Chapters; Complete)»
        const m = /total\s+chapters?\s*:?\s*(\d+)/i.exec(l) || /(\d+)\+?\s*(?:\([^)]*\)\s*)?(?:\b[a-z-]+\s+){0,2}chapters?\b/i.exec(l);
        if (!m || capitulos) continue;
        capitulos = numero(m);
        const extras = [...l.slice(m.index + m[0].length).replace(/\([^)]*\)/g, ' ').matchAll(/\+\s*(\d+)\s+(?:[a-z-]+\s+){0,2}(?:side stor(?:y|ies)|extras?|epilogues?|specials?|chapters?)\b/gi)];
        capitulos += extras.reduce((a, x) => a + numero(x), 0);
        deCapitulos = l;
    }
    for (const l of lineas){
        const m = /(\d+)(?:\.\d+)?\+?\s+(?:[a-z]+\s+){0,2}volumes?\b(?!\s*\(sequel)/i.exec(l);
        if (m){ tomos = numero(m); break; }
    }
    // Algunas solo se cuentan por tomos (las partes de la novela): los capítulos, de la edición en inglés
    if (!capitulos) capitulos = Math.max(0, ...lista(serie && serie.publishers).filter(p => p.type === 'English' && !/audio/i.test(p.notes || ''))
        .map(p => numero(/(\d+)\+?\s+chapters?\b/i.exec(String(p.notes || '').replace(/(\d),(?=\d{3}\b)/g, '$1')))));
    const dice = (re, donde) => re.test(donde);
    const donde = deCapitulos || lineas[0] || '';
    const estado = dice(/ongoing/i, donde) ? 'en-publicacion'
        : dice(/hiatus|discontinued/i, donde) ? 'pausado'
        : dice(/cancell?ed|dropped|axed/i, donde) ? 'cancelado'
        : dice(/complete/i, donde) || (serie && serie.completed) ? 'terminado'
        : dice(/ongoing/i, texto) ? 'en-publicacion' : dice(/hiatus|discontinued/i, texto) ? 'pausado' : dice(/complete/i, texto) ? 'terminado' : 'en-publicacion';
    return { capitulos: capitulos || null, tomos: tomos || null, estado };
}

/* ---------- Quién la escribió ---------- */
// «PARK Saenal» → «Park Saenal»; «Suna (서나)» y «Momo (III)» → «Suna» y «Momo»
const nombrePropio = n => sinAclaracion(n).replace(/(^|[\s-])(\p{Lu})(\p{Lu}{2,})(?=$|[\s-])/gu, (t, a, b, c, i, todo) => /\p{Ll}/u.test(todo) ? a + b + c.toLowerCase() : t);
export function autoresDe(serie, adaptacion = null){
    const latino = a => LATINO.test(a.nombre);
    const todos = lista(serie.authors).map(a => ({ nombre: nombrePropio(a.name), tipo: a.type })).filter(a => a.nombre);
    const unicos = tipo => {
        const suyos = todos.filter(a => a.tipo === tipo);
        const legibles = suyos.some(latino) ? suyos.filter(latino) : suyos;
        const vistos = new Set();
        return legibles.filter(a => { const c = a.nombre.toLowerCase().replace(/[\s-]/g, ''); return !vistos.has(c) && vistos.add(c); });
    };
    let historia = unicos('Author').slice(0, 3).map(a => ({ nombre: a.nombre, rol: 'historia' }));
    // Si la adaptación del catálogo nombra a un solo autor original, se usa su nombre: así quedan juntas en «Más de…»
    const original = adaptacion ? lista(adaptacion.autores).filter(a => /original/.test(a.rol || '')) : [];
    // (y se guarda el de MangaUpdates, que es el que traen sus otras novelas: «Ai Qianshui de Wuzei» es «Cuttlefish That Loves Diving»)
    if (historia.length <= 1 && original.length === 1) historia = [{ nombre: original[0].nombre, rol: 'historia', ...(original[0].nativo ? { nativo: original[0].nativo } : {}), ...(historia[0] && historia[0].nombre !== original[0].nombre ? { otro: historia[0].nombre } : {}) }];
    const yaEsta = new Set(historia.map(a => a.nombre.toLowerCase()));
    const arte = unicos('Artist').filter(a => !yaEsta.has(a.nombre.toLowerCase())).slice(0, 4 - historia.length).map(a => ({ nombre: a.nombre, rol: 'ilustraciones' }));
    return [...historia, ...arte];
}

/* ---------- Géneros y etiquetas ---------- */
const GENEROS_MU = { 'Action': 'accion', 'Adventure': 'aventura', 'Comedy': 'comedia', 'Drama': 'drama', 'Fantasy': 'fantasia', 'Horror': 'terror',
    'Mecha': 'mecha', 'Mystery': 'misterio', 'Psychological': 'psicologico', 'Romance': 'romance', 'Sci-fi': 'ciencia-ficcion',
    'Slice of Life': 'recuentos-de-la-vida', 'Sports': 'deportes', 'Supernatural': 'sobrenatural' };
export const generosDe = serie => [...new Set(lista(serie.genres).map(g => GENEROS_MU[g.genre]).filter(Boolean))];

/* Las categorías que votan los lectores de MangaUpdates, con el nombre de la etiqueta de AniList que dice lo mismo
   (así una novela y su manhwa salen con la misma etiqueta). Las demás no se muestran: hay miles, y muchas
   cuentan la historia */
const CATEGORIAS = Object.fromEntries(Object.entries({
    'Cultivation': ['Cultivation', 'Xianxia', 'Demonic Cultivation Technique/s'], 'Wuxia': ['Wuxia'], 'Martial Arts': ['Martial Artist/s'],
    'Reincarnation': ['Reincarnation', 'Reincarnated in Another World', 'Reincarnated in the Past'],
    'Isekai': ['Isekai', 'Transported to Another World', 'Transmigration', 'Transmigrated Protagonist', 'Transmigrated into a Book World', 'Transported to a Game World', 'Reincarnated in a Book World', 'Transmigrated into Another World'],
    'Time Manipulation': ['Time Rewind', 'Time Travel', 'Regression', 'Regressor Protagonist', 'Time Manipulation'], 'Time Loop': ['Time Loop'],
    'Revenge': ['Revenge'], 'War': ['War/s', 'Civil War'], 'Magic': ['Magic', 'Mage/s'], 'Swordplay': ['Sword/s', 'Swordsman/men', 'Swordswoman/women'],
    'Spearplay': ['Spear/s'], 'Archery': ['Archer/s', 'Archery'], 'Royalty': ['Royalty', 'Prince/s', 'Princess/es', 'Emperor/s', 'King/s', 'Crown Prince/s'],
    'Royal Affairs': ['Politics Involving Royalty', 'Court Politics', 'Royal Court', 'Fight for the Throne'], 'Politics': ['Politician/s', 'Political Intrigue'],
    'Gods': ['God/s', 'Goddess/es', 'Demigod/s'], 'Dragons': ['Dragon/s'], 'Demons': ['Demon/s', 'Demon Lord/King'], 'Angels': ['Angel/s', 'Fallen Angel/s'],
    'Dungeon': ['Dungeon/s', 'Tower Climbing', 'Dungeon/s Exploring', 'Hunter/s'], 'Elf': ['Elf/ves'], 'Goblin': ['Goblin/s'], 'Skeleton': ['Skeleton/s'],
    'Virtual World': ['Virtual Reality', 'VRMMORPG', 'MMORPG', 'Game World'], 'Video Games': ['Game/s', 'Gamer/s', 'Video Game/s'], 'E-Sports': ['E-Sports', 'eSports'],
    'Necromancy': ['Necromancer/s'], 'Alchemy': ['Alchemy', 'Alchemist/s'], 'Assassins': ['Assassin/s'], 'Orphan': ['Orphan/s', 'Orphan Protagonist', 'Orphan Male Lead', 'Orphan Female Lead'],
    'Survival': ['Survival'], 'Death Game': ['Survival Game', 'Death Game'], 'Post-Apocalyptic': ['Apocalypse', 'Post-Apocalyptic'], 'Dystopian': ['Dystopia'],
    'Slavery': ['Slavery'], 'Conspiracy': ['Conspiracy/ies'], 'Arranged Marriage': ['Arranged Marriage', 'Political Marriage'], 'Marriage': ['Marriage', 'Marriage of Convenience', 'Contract Marriage'],
    'Villainess': ['Villainess/es', 'Transmigrated as the Villain/ess'], 'Female Protagonist': ['Female Protagonist'],
    'Ancient China': ['Ancient China', 'Medieval China'], 'Vampire': ['Vampire/s'], 'Ghost': ['Ghost/s'], 'Zombie': ['Zombie/s'], 'Witch': ['Witch/es'], 'Fairy': ['Fairy/ies'],
    'Magic School': ['Magic School'], 'School': ['Academy', 'Battle Academy'], 'Mythology': ['Mythical Beast/s', 'Mythology'], 'Creature Taming': ['Monster/Beast Tamer', 'Summoner/s', 'Summoned Creatures'],
    'Cooking': ['Cooking'], 'Economics': ['Business', 'Economics', 'Businessman / Businesswoman'], 'Idol': ['Idol/s'], 'Acting': ['Actor/s', 'Actress/es', 'Showbiz'], 'Music': ['Music', 'Musician', 'Love through Music'],
    'Medicine': ['Doctor/s', 'Female Doctor', 'Medicine/s'], 'Kingdom Management': ['Kingdom Building', 'Territory Management'], 'Adoption': ['Adopted Protagonist', 'Adopted Child/ren', 'Adoption'],
    'Bullying': ['Bullying'], 'Gender Bending': ['Gender Transformation', 'Gender Bender'], 'Crossdressing': ['Cross-dressing', 'Male Disguised as Female', 'Female Disguised as Male'],
    'Love Triangle': ['Love Triangle/s'], 'Unrequited Love': ['Unrequited Love', 'Unrequited Love Becomes Requited'], 'Amnesia': ['Amnesia', 'Memory Loss'], 'Anti-Hero': ['Antihero / Antiheroine', 'Villain Protagonist'],
    'Military': ['Military', 'Military Background'], 'Detective': ['Detective/s'], 'Crime': ['Crime/s', 'Murder Mystery'], 'Mafia': ['Mafia'], 'Space': ['Outer Space', 'Space Travel'], 'Aliens': ['Alien/s'],
    'Artificial Intelligence': ['Artificial Intelligence'], 'Robots': ['Robot/s'], 'Curses': ['Curse/s'], 'Exorcism': ['Exorcism', 'Exorcist/s'], 'Prophecy': ['Prophecy/ies'], 'Religion': ['Religion'],
    'Body Horror': ['Body Horror'], 'Cosmic Horror': ['Cosmic Horror', 'Lovecraftian'], 'Steampunk': ['Steampunk'], 'Philosophy': ['Philosophical'], 'Disability': ['Disability/ies', 'Disabled Male Lead', 'Disabled Protagonist'],
    "Boys' Love": ["Boys' Love", 'Danmei'], 'Family Life': ['Family', 'Family Drama'], 'Travel': ['Travel/Journey', 'World Travel'], 'Teacher': ['Teacher/s'], 'College': ['University/College'], 'Twins': ['Twin/s']
}).flatMap(([etiqueta, categorias]) => categorias.map(c => [c, etiqueta])));
const GENEROS_A_ETIQUETA = { 'Historical': 'Historical', 'Martial Arts': 'Martial Arts', 'School Life': 'School', 'Tragedy': 'Tragedy', 'Harem': 'Female Harem',
    'Shounen Ai': "Boys' Love", 'Yaoi': "Boys' Love", 'Shoujo Ai': 'Yuri', 'Yuri': 'Yuri', 'Gender Bender': 'Gender Bending' };
const DE_PAREJAS = new Set(["Boys' Love", 'Yuri']);
export function etiquetasDe(serie){
    const votos = new Map();
    const sumar = (etiqueta, n) => { if (etiqueta && ETIQUETAS[etiqueta] && !ETIQUETAS_OCULTAS.has(etiqueta)) votos.set(etiqueta, Math.max(votos.get(etiqueta) || 0, n)); };
    // El género cuenta más que una categoría con un par de votos. Y si el romance es entre chicos o entre chicas, siempre se dice
    lista(serie.genres).forEach(g => { const e = GENEROS_A_ETIQUETA[g.genre]; sumar(e, DE_PAREJAS.has(e) ? 1000 : 5); });
    for (const c of lista(serie.categories)){
        const n = (c.votes_plus || 0) - (c.votes_minus || 0);
        if (n >= 0 && !(c.votes_minus > 0 && n < 2)) sumar(CATEGORIAS[c.category], n + 0.5);
    }
    return [...votos].sort((a, b) => b[1] - a[1]).slice(0, MAX_ETIQUETAS).map(([e]) => ({ id: slug(ETIQUETAS[e]), nombre: ETIQUETAS[e] }));
}

/* ---------- Para adultos: no entra nunca ----------
   Por sus géneros; y las que entran solas, además, por las categorías que describen escenas explícitas */
const SOLO_ADULTOS = /^(Adult|Smut|Hentai|Lolicon|Shotacon)$/;
const EXPLICITA = /\b(sex|explicit|smut|blowjob|handjob|intercourse|orgasm|bondage|bdsm|threesome|masturbat\w*|sex slave\/s|rape as a start)\b/i;
const NO_ES = /sexism|same-sex|gender|sexual harassment|sexual assault/i;
export const paraAdultos = (serie, { estricto = false } = {}) => {
    const generos = lista(serie.genres).map(g => g.genre);
    if (generos.some(g => SOLO_ADULTOS.test(g))) return true;
    if (!estricto) return false;
    if (generos.includes('Yaoi') && generos.includes('Mature')) return true;
    return lista(serie.categories).some(c => EXPLICITA.test(c.category) && !NO_ES.test(c.category) && (c.votes_plus || 0) - (c.votes_minus || 0) >= 1);
};

/* ---------- Dónde leerla: solo páginas oficiales ----------
   Vienen en la descripción, como enlaces: «Original Novel: [Naver](…), [Ridibooks](…)», «Official English: [Tapas](…)» */
const SITIOS = [
    [/(^|\.)series\.naver\.com$|^novel\.naver\.com$/, 'Naver Series', 'ko', 'original'], [/^page\.kakao\.com$/, 'KakaoPage', 'ko', 'original'],
    [/^ridibooks\.com$/, 'RIDI', 'ko', 'original'], [/(^|\.)munpia\.com$/, 'Munpia', 'ko', 'original'], [/^joara\.com$/, 'Joara', 'ko', 'original'],
    [/^novelpia\.com$/, 'Novelpia', 'ko', 'original'], [/(^|\.)qidian\.com$/, 'Qidian', 'zh', 'original'], [/^jjwxc\.net$/, 'JJWXC', 'zh', 'original'],
    [/(^|\.)zongheng\.com$/, 'Zongheng', 'zh', 'original'], [/^17k\.com$/, '17K', 'zh', 'original'], [/^fanqienovel\.com$/, 'Fanqie', 'zh', 'original'], [/^ciweimao\.com$/, 'Ciweimao', 'zh', 'original'],
    [/^webnovel\.com$/, 'Webnovel', 'en', 'leer'], [/^wuxiaworld\.com$/, 'Wuxiaworld', 'en', 'leer'], [/^tapas\.io$/, 'Tapas', 'en', 'leer'],
    [/^tappytoon\.com$/, 'Tappytoon', 'en', 'leer'], [/^manta\.net$/, 'Manta', 'en', 'leer'], [/^radishfiction\.com$/, 'Radish', 'en', 'leer'],
    [/^wattpad\.com$/, 'Wattpad', 'en', 'leer'], [/^genesistudio\.com$/, 'Genesis Studio', 'en', 'leer'], [/^global\.novelpia\.com$/, 'Novelpia Global', 'en', 'leer'],
    [/^kkaebi\.io$/, 'Kkaebi', 'en', 'leer'], [/^inkfiles\.io$/, 'Inkfiles', 'en', 'leer'], [/^yoru\.world$/, 'Yoru', 'en', 'leer'],
    [/^rosmeihey\.top$/, 'Rosmei', 'en', 'tomos'], [/^thecrossedhearts\.com$/, 'Crossed Hearts', 'en', 'tomos']
];
export function enlacesDe(serie, idioma, aMano = []){
    const texto = String(serie.description || '');
    const enlaces = aMano.filter(e => Array.isArray(e) && /^https:/.test(e[1])).map(([sitio, url, lengua, tipo]) => ({ sitio, url, idioma: lengua, tipo }));
    const vistos = new Set(enlaces.map(e => e.sitio + e.tipo));
    for (const m of texto.matchAll(/\[([^\]\n]*)\]\(\s*(https?:[^)\s]+)\s*\)([^[\n,]{0,40})/g)){
        const url = m[2].replace(/^http:/i, 'https:');
        const donde = dominioDe(url);
        // Una edición que ya no está, o la página de inicio de un sitio, no sirven para leerla
        if (/expired|dropped|defunct|discontinued|removed|unavailable/i.test(m[3])) continue;
        let ruta = '';
        try { ruta = new URL(url).pathname; } catch { continue; }
        if (ruta.length < 3 || /about-us/.test(ruta)) continue;
        const sitio = SITIOS.find(([re]) => re.test(donde));
        const editorial = !sitio && (EDITORIALES[donde] || EDITORIALES[donde.split('.').slice(-2).join('.')]);
        if (!sitio && !editorial) continue;
        const e = sitio ? { sitio: sitio[1], url, idioma: sitio[2], tipo: sitio[3] }
            : { sitio: editorial, url, idioma: /\.(es|ar|mx)$|normaeditorial|milkyway|planeta|kamite/.test(donde) ? 'es' : 'en', tipo: 'tomos' };
        if (e.tipo === 'original' && e.idioma !== idioma) continue;
        // En Wattpad hay de todo: solo cuenta si está bajo «Official English»
        if (e.sitio === 'Wattpad' && !/official/i.test(texto.slice(Math.max(0, m.index - 400), m.index))) continue;
        const clave = e.sitio + e.tipo;
        if (vistos.has(clave)) continue;
        vistos.add(clave);
        enlaces.push(e);
    }
    const orden = e => ({ leer: 0, tomos: 2, original: 4 }[e.tipo] + (e.idioma === 'es' ? 0 : 1));
    return enlaces.sort((a, b) => orden(a) - orden(b));
}

/* ---------- Cuánta gente la lee ----------
   Para ordenarlas con las demás hace falta un número parecido al de lectores de AniList. Con las 46 novelas
   japonesas que están en los tres sitios (30-12-2026): por cada 100 personas que la tienen en MyAnimeList hay unas
   45 en AniList, y por cada una de MangaUpdates, unas 10. Como en MangaUpdates casi todos los que la tienen la
   anotaron hace años, se combina con su puesto entre lo más visto del último año: así la que se lee hoy sube (con
   un tope por cada persona que la tiene: hay semanas en que una casi desconocida es lo más visto).
   Es solo para el orden: la página muestra el número de verdad, y de qué sitio sale. */
const TOPE_POR_PERSONA = 25;
const sumaListas = l => l ? ['reading', 'wish', 'complete', 'unfinished', 'custom'].reduce((a, k) => a + (Number(l[k]) || 0), 0) : 0;
export function popularidadDe(serie, mal = null){
    const rango = (serie && serie.rank) || {};
    const enMU = sumaListas(rango.lists);
    const enMAL = Number(mal && mal.num_list_users) || 0;
    const puesto = Number(rango.position && rango.position.year) || 0;
    const porPuesto = puesto ? 57000 * (100 / Math.max(puesto, 10)) ** 0.8 : 0;       // lectores de AniList en ese puesto, más o menos
    const deMU = enMU && porPuesto ? Math.min((enMU * 10) ** 0.35 * porPuesto ** 0.65, enMU * TOPE_POR_PERSONA) : enMU * 3;
    return { lectores: Math.round(Math.max(enMAL * 0.45, deMU)) || null,
        listas: enMAL > enMU ? [enMAL, 'myanimelist'] : enMU ? [enMU, 'mangaupdates'] : null };
}

/* ---------- Portada ---------- */
// Su tamaño y su color principal. Sin la librería de imágenes (sharp, que ya usa el modelo de sentimiento), solo el tamaño
let sharp;
async function cargarSharp(){
    if (sharp === undefined) sharp = await import('sharp').then(m => m.default, () => null);
    return sharp;
}
export function medidas(b){
    if (!b || b.length < 30) return [0, 0];
    if (b[0] === 0x89 && b[1] === 0x50) return [b.readUInt32BE(16), b.readUInt32BE(20)];
    for (let i = 2; i < b.length - 9;){
        if (b[i] !== 0xff){ i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
        i += 2 + b.readUInt16BE(i + 2);
    }
    return [0, 0];
}
/* El color que más se nota: de los que se repiten, el más vivo (ni casi negro ni casi blanco) */
export function colorDe(pixeles){
    const grupos = new Map();
    for (let i = 0; i + 2 < pixeles.length; i += 3){
        const [r, g, b] = [pixeles[i], pixeles[i + 1], pixeles[i + 2]];
        const max = Math.max(r, g, b), min = Math.min(r, g, b), luz = (max + min) / 510;
        const viveza = max === min ? 0 : (max - min) / 255;
        const peso = 0.02 + viveza * (1 - Math.abs(2 * luz - 1)) ** 0.5;
        const clave = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5);
        const x = grupos.get(clave) || [0, 0, 0, 0];
        x[0] += r * peso; x[1] += g * peso; x[2] += b * peso; x[3] += peso;
        grupos.set(clave, x);
    }
    const mejor = [...grupos.values()].sort((a, b) => b[3] - a[3])[0];
    return mejor ? '#' + mejor.slice(0, 3).map(v => Math.round(v / mejor[3]).toString(16).padStart(2, '0')).join('') : null;
}
async function mirarPortada(url, fetch){
    try {
        const r = await fetch(url, { headers: { 'User-Agent': AGENTE_BANGUMI }, signal: AbortSignal.timeout(20000) });
        if (!r.ok) return null;
        const imagen = Buffer.from(await r.arrayBuffer());
        const s = await cargarSharp();
        if (!s){ const [ancho, alto] = medidas(imagen); return ancho ? { url, ancho, alto, color: null } : null; }
        const { width, height } = await s(imagen).metadata();
        const { data } = await s(imagen).resize(48, 72, { fit: 'cover' }).flatten({ background: '#fff' }).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
        return width ? { url, ancho: width, alto: height, color: colorDe(data) } : null;
    } catch { return null; }
}

/* ---------- Encontrarla en MyAnimeList y en Bangumi ---------- */
const CAMPOS_MAL = 'id,title,main_picture,alternative_titles,start_date,end_date,mean,num_list_users,num_scoring_users,media_type,status,nsfw';
const normal = t => normalizarTitulo(sinAclaracion(t));
const todosLosNombres = serie => new Set([serie.title, ...lista(serie.associated).map(x => x.title)].map(normal).filter(t => t.length >= 2));
const esNovela = m => /novel/.test((m && m.media_type) || '');
export function elegirMAL(serie, resultados){
    const nombres = todosLosNombres(serie);
    const anio = Number(serie.year) || 0;
    return lista(resultados).map(x => (x && x.node) || x).filter(esNovela).filter(m => {
        const t = m.alternative_titles || {};
        if (![m.title, t.en, t.ja, ...lista(t.synonyms)].filter(Boolean).some(n => nombres.has(normal(n)))) return false;
        const suyo = Number(String(m.start_date || '').slice(0, 4)) || 0;
        return !anio || !suyo || Math.abs(suyo - anio) <= 8;       // la de los tomos puede ser de años después
    }).sort((a, b) => (b.num_list_users || 0) - (a.num_list_users || 0))[0] || null;
}
async function traerMAL(pedir, serie, clave, numero){
    const op = { headers: { 'X-MAL-CLIENT-ID': clave } };
    if (numero) return pedir(`${MAL}/manga/${numero}?fields=${CAMPOS_MAL}`, op);
    const { principal, nativos, otros } = nombresDe(serie);
    for (const q of [principal, otros.find(t => EN_INGLES.test(t)), nativos[0]].filter(t => t && t.length >= 3)){
        const r = await pedir(`${MAL}/manga?q=${encodeURIComponent(q.slice(0, 64))}&limit=15&nsfw=true&fields=${CAMPOS_MAL}`, op);
        const m = elegirMAL(serie, r && r.data);
        if (m) return m;
    }
    return null;
}
async function portadaDeBangumi(pedir, serie){
    const nombres = todosLosNombres(serie);
    for (const q of nombresDe(serie).nativos.slice(0, 2)){
        const r = await pedir(`${BANGUMI}/search/subjects?limit=8`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': AGENTE_BANGUMI },
            body: JSON.stringify({ keyword: q, filter: { type: [1], nsfw: false } }) });
        const x = lista(r && r.data).find(y => y && y.platform === '小说' && !y.nsfw && y.images && y.images.large && [y.name, y.name_cn].filter(Boolean).some(t => nombres.has(normal(t))));
        if (x) return x.images.large.replace('/pic/cover/l/', '/r/400/pic/cover/l/');       // la misma, a 400 píxeles de ancho
    }
    return null;
}

/* ---------- Su cómic en MangaUpdates ----------
   El de una novela que no tiene su manhwa o su manhua en el catálogo: ahí están los nombres en español con los que
   más se conoce («El príncipe problemático»), que en la página de la novela casi nunca están. MangaUpdates lo
   enlaza como «Spin-Off» o «Alternate Version», sin «(Novel)»: vale el que se llama igual o, si no, el único que hay */
export function comicDe(serie){
    const comics = lista(serie && serie.related_series).filter(x => /^(spin-off|alternate version|adapt)/i.test(x.relation_type || '') && !/\(novel\)\s*$/i.test(x.related_series_name || ''));
    const r = comics.find(x => normal(x.related_series_name) === normal(serie.title)) || (comics.length === 1 ? comics[0] : null);
    return r && Number.isInteger(r.related_series_id) ? r.related_series_id : null;
}

/* ---------- Una novela completa ---------- */
const RELACIONES = { 'Prequel': 'precuela', 'Sequel': 'secuela', 'Side Story': 'historia paralela', 'Main Story': 'historia principal' };
const fechaBuena = f => /^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(f || '')) ? String(f) : null;
export function armarNovela(serie, { entrada, adaptacion = null, mal = null, portada = null, previa = null, delComic = [], fecha }){
    // (si no se sabe, se corrige poniendo "idioma" en su línea de catalogo.json)
    const idioma = idiomaDe(serie, { entrada, adaptacion }) || (previa && previa.idioma) || 'ko';
    const { principal, nativos, romanizados, otros } = nombresDe(serie);
    const deMAL = (mal && mal.alternative_titles) || {};
    const nativo = nativos.find(n => normal(n) === normal(deMAL.ja)) || nativos.find(n => adaptacion && adaptacion.titulos && normal(n) === normal(adaptacion.titulos.nativo))
        || nativos.find(n => idioma === 'ko' ? HANGUL.test(n) && !HAN.test(n) : HAN.test(n) && !HANGUL.test(n)) || nativos.find(n => idioma === 'ko' && HANGUL.test(n)) || null;
    const mismoNombre = Boolean(adaptacion && nativo && adaptacion.titulos && normal(nativo) === normal(adaptacion.titulos.nativo));
    const romaji = (TONOS.test(principal) && principal) || romanizados[0] || (mismoNombre && adaptacion.titulos.romaji) || null;
    const titulo = entrada.titulo || principal;
    const propios = new Set([titulo, romaji, nativo].filter(Boolean).map(t => t.toLowerCase()));
    // Si su adaptación se llama igual, también sirven sus nombres en español («Lector omnisciente»)
    const deLaAdaptacion = mismoNombre ? [...lista(adaptacion.sinonimos).filter(enEspanol), adaptacion.titulo] : [];
    const sinonimos = [...new Set([...lista(entrada.nombres), ...delComic, ...otros.filter(enEspanol), principal, ...deLaAdaptacion, ...otros, ...romanizados, ...nativos])]
        .filter((t, i, todos) => t && !propios.has(t.toLowerCase()) && todos.findIndex(x => x.toLowerCase() === t.toLowerCase()) === i).slice(0, MAX_SINONIMOS);
    const { capitulos, tomos, estado } = leerEstado(serie);
    const anio = /^\d{4}/.test(String(serie.year || '')) ? String(serie.year).slice(0, 4) : null;
    // La fecha de MyAnimeList es más exacta si es la de internet: la de los tomos es de otro año, o salieron todos el mismo día
    const desdeMAL = fechaBuena(mal && mal.start_date), hastaMAL = fechaBuena(mal && mal.end_date);
    const deInternet = desdeMAL && desdeMAL !== hastaMAL && (!anio || desdeMAL.slice(0, 4) === anio);
    const inicio = fechaBuena(entrada.inicio) || (deInternet ? desdeMAL : anio);
    const fin = fechaBuena(entrada.fin) || (estado === 'terminado' && inicio === desdeMAL ? hastaMAL : null);
    const fuentes = {};
    if (mal && Number.isFinite(mal.mean) && mal.num_scoring_users >= MIN_VOTOS) fuentes.myanimelist = { puntaje: redondear(mal.mean * 10, 1), votos: mal.num_scoring_users };
    if (Number(serie.bayesian_rating) > 0 && serie.rating_votes >= MIN_VOTOS) fuentes.mangaupdates = { puntaje: redondear(serie.bayesian_rating * 10, 1), votos: serie.rating_votes };
    const { lectores, listas } = popularidadDe(serie, mal);
    const foto = portada || (previa && previa.portada ? { url: previa.portadaGrande || previa.portada, ancho: previa.chica ? 1 : ANCHO_BUENO, color: previa.color } : null);
    // MyAnimeList guarda dos tamaños de la misma portada: la grande termina en «l»
    const mediana = foto && /myanimelist\.net/.test(foto.url) ? foto.url.replace(/l(\.\w+)$/, '$1') : null;
    return Object.fromEntries(Object.entries({
        id: entrada.id,
        titulo,
        titulos: { romaji: romaji && romaji !== titulo ? romaji : null, ingles: null, nativo },
        sinonimos,
        tipo: 'novela',
        idioma,
        estado,
        inicio,
        fin,
        capitulos,
        tomos,
        autores: autoresDe(serie, adaptacion),
        generos: generosDe(serie),
        portada: mediana || (foto && foto.url),
        portadaGrande: mediana && mediana !== foto.url ? foto.url : null,
        chica: foto && foto.ancho < ANCHO_BUENO ? 1 : null,
        color: (foto && foto.color) || null,
        ids: { mu: serie.series_id, ...(mal ? { mal: mal.id } : {}) },
        codigo: Number(serie.series_id).toString(36),        // para enlazar a su página: mangaupdates.com/series/<código>
        enlaces: enlacesDe(serie, idioma, lista(entrada.enlaces)),
        etiquetas: etiquetasDe(serie),
        fuentes,
        lectores,
        listas,
        // Otras novelas de la misma historia, y las que recomiendan ahí (primero las que votó la gente): lista.mjs deja las del catálogo
        relacionadas: lista(serie.related_series).filter(r => RELACIONES[r.relation_type]).map(r => [r.related_series_id, RELACIONES[r.relation_type]]),
        // Las que recomiendan sus lectores (las otras que trae, «category_recommendations», las saca una cuenta y
        // salen disparejas; lista.mjs completa con las que de verdad se le parecen)
        recomendadas: [...new Set(lista(serie.recommendations).map(r => r.series_id))].filter(Number.isInteger).slice(0, 24),
        agregada: entrada.agregada,
        revisada: fecha
    }).filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && !v.length)));
}

/* ---------- Cuáles entran solas ----------
   Devuelve el motivo por el que una serie no puede entrar, o null */
export function motivoParaNo(serie, { adaptacion = null, titulos = new Set() } = {}){
    if (serie.type !== 'Novel') return 'no es una novela';
    if (paraAdultos(serie, { estricto: true })) return 'para adultos';
    const idioma = idiomaDe(serie, { adaptacion });
    if (!idioma) return 'no es coreana ni china';
    const { capitulos, tomos } = leerEstado(serie);
    if (!capitulos && !tomos) return 'no se sabe cuántos capítulos tiene';
    if (titulos.has(normal(serie.title))) return 'ya hay una con ese nombre';
    const imagen = serie.image || {};
    if (!imagen.url || !imagen.url.original) return 'no tiene portada';
    if (!adaptacion){
        const puesto = Number(((serie.rank || {}).position || {}).six_months) || Infinity;
        if (sumaListas((serie.rank || {}).lists) < 40 && puesto > 4000) return 'pocos lectores';
        if (/side stor|\bextras?\b|special/i.test(serie.title)) return 'es un extra';
    }
    return null;
}

/* Un nombre que se entienda: el principal, salvo que sea la romanización de otro idioma y haya uno en inglés */
export function tituloPara(serie, adaptacion = null){
    const { principal, otros } = nombresDe(serie);
    if (!TONOS.test(principal) && !enPinyin(principal)) return principal;
    return otros.find(t => EN_INGLES.test(t) && !TONOS.test(t)) || (adaptacion && adaptacion.titulo) || principal;
}

/* ---------- Programa principal ---------- */
export async function traerNovelas({
    raiz,
    fetch = globalThis.fetch,
    ahora = new Date(),
    esperar = dormir,
    registro = console.log,
    claveMAL = (process.env.MAL_CLIENT_ID || '').trim(),
    agregar = false,
    simular = false,
    cuantas = null,                // cuántas agregar esta vez (solo a mano); si no, las de cada día
    todas = /^(si|sí|true|1)$/i.test((process.env.TODAS || '').trim())
} = {}){
    const fecha = hoyEs(ahora);
    const ruta = nombre => join(raiz, nombre);
    const catalogo = await leerJSON(ruta('catalogo.json'));
    const comics = (await leerJSON(ruta('obras.json'), { obras: [] })).obras || [];
    const ids = (await leerJSON(ruta('datos/ids.json'), { obras: {} })).obras || {};
    const anterior = await leerJSON(ruta('datos/novelas.json'), { obras: [] });
    const historial = await leerJSON(ruta('datos/agregadas.json'), { obras: {} });
    const pedir = crearCliente({ fetch, esperar, registro });
    const numeroDe = e => mangaUpdatesManual({ mangaupdates: e && e.mangaupdates });
    const vistas = new Set();
    const entradas = lista(catalogo.novelas).filter(e => { const n = numeroDe(e); return n && !vistas.has(n) && vistas.add(n); });
    const previas = new Map(lista(anterior.obras).map(o => [o.ids && o.ids.mu, o]));
    const descartadas = Object.fromEntries(Object.entries(anterior.descartadas || {}).filter(([, f]) => diasEntre(f, fecha) < DIAS_DESCARTADA));

    let enEspera = lista(anterior.enEspera).filter(n => !descartadas[n]);

    // La adaptación de cada novela que está en el catálogo (la más leída, si hay varias)
    const lectoresDe = o => (o.comunidad && o.comunidad.anilist && o.comunidad.anilist.popularidad) || 0;
    const adaptaciones = new Map();
    for (const o of comics){
        const n = ids[String(o.ids && o.ids.anilist)] && ids[String(o.ids.anilist)].novela;
        if (!n || o.tipo === 'novela') continue;
        if (!adaptaciones.has(n) || lectoresDe(o) > lectoresDe(adaptaciones.get(n))) adaptaciones.set(n, o);
    }
    const series = new Map();        // las que se pidieron para decidir si entran, para no pedirlas dos veces
    const traerSerie = async n => { if (!series.has(n)) series.set(n, await pedir(`${MANGAUPDATES}/series/${n}`)); return series.get(n); };

    // 1. Las nuevas de hoy
    const nuevas = [];
    if (agregar && (simular || cuantas !== null || diaHabil(fecha) !== null)){
        const yaHoy = Object.values(historial.obras || {}).filter(x => x && x.fecha === fecha && x.origen && /^novela/.test(x.origen)).length;
        const cupo = cuantas ?? Math.max(0, POR_DIA - yaHoy);
        const titulos = new Set([...comics.filter(o => o.tipo === 'novela'), ...lista(anterior.obras)].flatMap(o => [o.titulo, o.titulos && o.titulos.romaji]).filter(Boolean).map(normal));
        const bloqueada = n => vistas.has(n) || descartadas[n] || (historial.obras || {})['mu' + n] || lista(catalogo.excluidas).map(String).includes(Number(n).toString(36));
        // ¿Su portada llena su lugar, en alguno de los tres sitios?
        const seVeBien = async serie => {
            if (serie.image.width >= ANCHO_BUENO) return true;
            const mal = claveMAL ? await traerMAL(pedir, serie, claveMAL).catch(() => null) : null;
            const url = (mal && mal.main_picture && mal.main_picture.large) || await portadaDeBangumi(pedir, serie).catch(() => null);
            const foto = url ? await mirarPortada(url, fetch) : null;
            return Boolean(foto && foto.ancho >= ANCHO_BUENO);
        };
        const probar = async (n, adaptacion, origen, leToca = Boolean(adaptacion)) => {
            if (nuevas.length >= cupo || bloqueada(n) || (!leToca && enEspera.includes(n))) return;
            const serie = await traerSerie(n);
            const motivo = motivoParaNo(serie, { adaptacion, titulos });
            if (motivo){ descartadas[n] = fecha; registro(`  ${sinAclaracion(serie.title)}: no entra (${motivo})`); return; }
            if (!leToca && !(await seVeBien(serie))){ enEspera.push(n); registro(`  ${sinAclaracion(serie.title)}: espera (su portada es chica)`); return; }
            vistas.add(n);
            titulos.add(normal(serie.title));
            nuevas.push({ entrada: { mangaupdates: Number(n).toString(36), titulo: tituloPara(serie, adaptacion), agregada: fecha }, origen });
        };
        try {
            const originales = [...adaptaciones].sort((a, b) => lectoresDe(b[1]) - lectoresDe(a[1]));
            for (const [n, o] of originales) await probar(n, o, 'novela original');
            for (let p = 1; p <= PAGINAS_POPULARES && nuevas.length < cupo && series.size < MAX_CONSULTAS; p++){
                const r = await pedir(`${MANGAUPDATES}/series/search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: ['Novel'], orderby: 'month3_pos', perpage: 50, page: p }) });
                for (const x of lista(r && r.results)) if (series.size < MAX_CONSULTAS) await probar(x.record && x.record.series_id, null, 'novela popular');
            }
            for (const n of [...enEspera]) await probar(n, null, 'novela popular', true);
        } catch (error){ registro(`No se pudieron buscar más novelas nuevas (${error.message}).`); }
        registro(`${simular ? 'Entrarían' : 'Entran'} ${nuevas.length} novelas coreanas o chinas: ${nuevas.map(x => x.entrada.titulo).join(', ') || 'ninguna'}.`);
        if (process.env.GITHUB_STEP_SUMMARY && nuevas.length) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### Novelas coreanas y chinas de hoy\n\n${nuevas.map(x => `- [${x.entrada.titulo}](https://www.mangaupdates.com/series/${x.entrada.mangaupdates}) (${x.origen})`).join('\n')}\n\n`);
        if (simular) return nuevas;
    }
    entradas.push(...nuevas.map(x => x.entrada));
    enEspera = enEspera.filter(n => !vistas.has(n) && !descartadas[n]);

    // 2. Nombre fijo en la dirección: solo la primera vez (los enlaces compartidos no cambian)
    const usados = new Set([...comics.map(o => o.id), ...entradas.map(e => e.id)].filter(Boolean));
    const ponerId = e => {
        const base = (slug(e.titulo) || 'novela').replace(/-novela$/, '') + '-novela';
        let id = base;
        for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
        usados.add(id);
        e.id = id;
    };

    // 3. Cada novela: se renueva si es nueva o si ya le toca; las demás quedan como estaban
    const obras = [];
    let renovadas = 0, fallos = 0, malActivo = Boolean(claveMAL);
    const vieja = o => !o ? Infinity : diasEntre(o.revisada, fecha) - (o.estado === 'terminado' ? DIAS_SI_TERMINO : DIAS_SI_SALE);
    const turno = new Set(entradas.map(e => [e, vieja(previas.get(numeroDe(e)))]).filter(([, d]) => todas || d >= 0)
        .sort((a, b) => b[1] - a[1]).filter(([, d], i) => todas || d === Infinity || i < RENOVAR_POR_DIA).map(([e]) => e));
    for (const entrada of entradas){
        const n = numeroDe(entrada);
        const previa = previas.get(n) || null;
        if (!turno.has(entrada) || fallos >= 5){
            if (previa) obras.push({ ...previa, titulo: entrada.titulo || previa.titulo });
            continue;
        }
        const adaptacion = adaptaciones.get(n) || null;
        try {
            const serie = await traerSerie(n);
            fallos = 0;
            if (paraAdultos(serie)){ registro(`  ${sinAclaracion(serie.title)}: es para adultos; no entra al catálogo`); continue; }
            if (!entrada.titulo) entrada.titulo = tituloPara(serie, adaptacion);
            if (!entrada.id) ponerId(entrada);
            if (!entrada.agregada) entrada.agregada = fecha;
            const busquedas = { ...((previa && previa.busquedas) || {}) };
            const toca = sitio => !busquedas[sitio] || diasEntre(busquedas[sitio], fecha) >= DIAS_PARA_REBUSCAR;

            // MyAnimeList: portada grande, fechas y puntaje. Si falla, se conserva lo que ya había
            const numeroMAL = Number.isInteger(entrada.mal) ? entrada.mal : (previa && previa.ids && previa.ids.mal) || null;
            let mal = null, sinMAL = false;
            if (malActivo && entrada.mal !== false && (numeroMAL || toca('mal'))){
                try { mal = await traerMAL(pedir, serie, claveMAL, numeroMAL); if (!mal) busquedas.mal = fecha; else delete busquedas.mal; }
                catch (error){
                    sinMAL = true;
                    if ([400, 401, 403].includes(error.status)) malActivo = false;
                    registro(`  ${entrada.titulo}: MyAnimeList falló (${error.message})`);
                }
            }

            // La portada: la primera que llene su lugar. Ninguna se vuelve a mirar si ya hay una buena
            let portada = null;
            const buena = p => p && p.ancho >= ANCHO_BUENO;
            const deMAL = mal && mal.main_picture && (mal.main_picture.large || mal.main_picture.medium);
            const deMU = serie.image && serie.image.url && serie.image.url.original;
            const igual = previa && !previa.chica && previa.color && [entrada.portada, deMAL, deMU].filter(Boolean)[0] === (previa.portadaGrande || previa.portada);
            if (!igual){
                const mirar = async url => { const p = url ? await mirarPortada(url, fetch) : null; return p; };
                const opciones = [await mirar(entrada.portada)];
                if (!opciones[0]){
                    opciones.push(await mirar(deMAL));
                    if (!opciones.some(buena)) opciones.push(await mirar(deMU));
                    if (!opciones.some(buena) && toca('bangumi')){
                        const deBangumi = await portadaDeBangumi(pedir, serie).catch(() => null);
                        if (deBangumi) opciones.push(await mirar(deBangumi)); else busquedas.bangumi = fecha;
                    }
                }
                portada = opciones.find(buena) || opciones.filter(Boolean).sort((a, b) => b.ancho - a.ancho)[0] || null;
                // Si ya tenía una buena (la de Bangumi, por ejemplo) y hoy no apareció otra, se queda
                if (previa && previa.portada && !previa.chica && !buena(portada)) portada = null;
            }
            const comic = adaptacion ? null : comicDe(serie);
            const delComic = comic ? await pedir(`${MANGAUPDATES}/series/${comic}`).then(nombresEnEspanol).catch(() => lista(previa && previa.sinonimos).filter(enEspanol)) : [];
            const novela = armarNovela(serie, { entrada, adaptacion, mal, portada, previa, delComic, fecha });
            if (sinMAL && previa){
                // Lo de MyAnimeList, como estaba
                if (previa.ids.mal) novela.ids.mal = previa.ids.mal;
                if (previa.fuentes && previa.fuentes.myanimelist) novela.fuentes = { ...novela.fuentes, myanimelist: previa.fuentes.myanimelist };
                for (const k of ['lectores', 'listas', 'inicio', 'fin']) if (previa[k]) novela[k] = previa[k];
            }
            if (Object.keys(busquedas).length) novela.busquedas = busquedas;
            if (!novela.portada){ registro(`  ${entrada.titulo}: no tiene portada; no entra por ahora`); continue; }
            obras.push(novela);
            renovadas++;
            registro(`  ${novela.titulo} (${novela.idioma}): ${novela.capitulos || '?'} cap., ${novela.tomos || '?'} tomos, ${novela.estado}; portada ${dominioDe(novela.portada)}${novela.chica ? ' (chica)' : ''}; ${Object.keys(novela.fuentes || {}).join(' y ') || 'sin puntaje'}`);
        } catch (error){
            fallos++;
            registro(`  ${entrada.titulo || entrada.mangaupdates}: MangaUpdates falló (${error.message}); ${previa ? 'queda como estaba' : 'se intenta otro día'}`);
            if (previa) obras.push(previa);
            if (fallos >= 5) registro('MangaUpdates falló 5 veces seguidas: las demás quedan como estaban.');
        }
    }

    // Una novela por línea: así se ve qué cambió entre un día y otro
    const cabeza = {
        esquema: 1,
        actualizado: fecha,
        fuente: 'MangaUpdates (https://www.mangaupdates.com): nombres, autores, capítulos, géneros, categorías, puntaje y dónde leerlas. Portadas y puntaje de MyAnimeList, y portadas de Bangumi (https://bgm.tv). Este archivo se genera solo a partir de "novelas", en catalogo.json (scripts/novelas.mjs).',
        descartadas,
        enEspera
    };
    await writeFile(ruta('datos/novelas.json'), ['{', ...Object.entries(cabeza).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)},`), '"obras":[', obras.map(o => JSON.stringify(o)).join(',\n'), ']}', ''].join('\n'));
    await escribirCatalogo(ruta('catalogo.json'), { ...catalogo, novelas: entradas }, catalogo.obras || []);
    if (nuevas.length){
        for (const { entrada, origen } of nuevas) (historial.obras || (historial.obras = {}))['mu' + numeroDe(entrada)] = { fecha, origen, titulo: entrada.titulo, tipo: 'novela' };
        await escribirJSON(ruta('datos/agregadas.json'), historial);
    }
    const chicas = obras.filter(o => o.chica).length;
    registro(`datos/novelas.json: ${obras.length} novelas (${renovadas} renovadas hoy, ${nuevas.length} nuevas); ${obras.filter(o => o.fuentes && Object.keys(o.fuentes).length).length} con puntaje y ${chicas} con portada chica.`);
    return obras;
}

// node scripts/novelas.mjs [--agregar] [--simular]
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
    const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
    const cuantas = /^\d+$/.test((process.env.NOVELAS_KZ || '').trim()) ? Number(process.env.NOVELAS_KZ) : null;
    traerNovelas({ raiz, agregar: process.argv.includes('--agregar') || process.argv.includes('--simular'), simular: process.argv.includes('--simular'), cuantas }).catch(error => {
        console.error('Error:', error.message);
        process.exit(1);
    });
}
