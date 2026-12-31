/* ===================================
   FROZEN PROJECT: una página propia por obra y el mapa del sitio
   El catálogo es una sola página (index.html) y cada ficha se abre encima, con la dirección
   #catalogo?obra=<id>. Eso no alcanza para compartir ni para Google: WhatsApp, Discord y los
   buscadores leen la página sin correr su JavaScript, así que siempre ven la portada general.
   Este programa escribe, a partir de lo que ya baja la página (datos/lista.json y datos/fichas/):
   - obra/<id>/index.html: la ficha de cada obra como página propia. Al compartirla salen su
     portada, su título y una descripción, y Google la puede encontrar. Se ve como la ficha del
     catálogo, pero sin los números que cambian cada día (lectores, votos y tendencia): así una
     página solo cambia cuando cambia algo de la obra. «Guardar en mi biblioteca» abre su
     ficha en el catálogo.
   - sitemap.xml: la página principal, las legales y todas las obras, con la fecha en que
     cambió cada una (para Google).
   Las páginas de las obras que salen del catálogo se borran.
   Los nombres de géneros, estados, temas y grupos de «Dónde leer» son los mismos de
   catalogo.js: si cambias uno allá, cámbialo aquí también.
   Lo corre scripts/lista.mjs al terminar (la tarea de la comunidad, de lunes a viernes).
   Para probarlo en tu PC: node scripts/paginas.mjs
=================================== */
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { claveDe } from './analisis.mjs';

export const OFICIAL = 'https://frozen-project.vercel.app';
export const CARPETA_PAGINAS = 'obra';
const CARPETA_FICHAS = 'datos/fichas';
// Las direcciones de las obras: solo minúsculas, números y guiones (así son todas)
export const ID_VALIDO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Páginas fijas del mapa del sitio (las de las obras se agregan solas)
const FIJAS = ['/', '/privacidad.html', '/terminos.html'];

// ---------- Lo mismo que catalogo.js ----------
export const GENEROS = {
    'accion': 'Acción', 'aventura': 'Aventura', 'ciencia-ficcion': 'Ciencia ficción',
    'comedia': 'Comedia', 'chicas-magicas': 'Chicas mágicas', 'deportes': 'Deportes',
    'drama': 'Drama', 'fantasia': 'Fantasía', 'mecha': 'Mecha', 'misterio': 'Misterio',
    'musica': 'Música', 'psicologico': 'Psicológico', 'recuentos-de-la-vida': 'Recuentos de la vida',
    'romance': 'Romance', 'sobrenatural': 'Sobrenatural', 'suspenso': 'Suspenso', 'terror': 'Terror'
};
export const TIPOS = { manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', novela: 'Novela' };
// Las novelas que no son japonesas dicen de dónde son (vienen de MangaUpdates: ver novelas.mjs)
const DE_DONDE = { ko: 'Novela coreana', zh: 'Novela china', en: 'Novela en inglés' };
const nombreTipo = o => (o.tipo === 'novela' && DE_DONDE[o.idioma]) || TIPOS[o.tipo];
// Como la busca la gente en Google: «overlord novela ligera»
const tipoCompleto = o => o.tipo === 'novela' ? DE_DONDE[o.idioma] || 'Novela ligera' : TIPOS[o.tipo];
const enAniList = o => Number.isInteger(o.ids && o.ids.anilist);
export const ESTADOS = {
    'terminado': 'Terminada', 'en-publicacion': 'En publicación', 'pausado': 'En pausa',
    'cancelado': 'Cancelada', 'proximamente': 'Por estrenar'
};
export const IDIOMAS = { es: 'español', en: 'inglés', ja: 'japonés', ko: 'coreano', zh: 'chino' };
const GRUPOS_LECTURA = [
    { titulo: 'En español', cumple: e => e.tipo === 'leer' && e.idioma === 'es', conIdioma: false },
    { titulo: 'En inglés', cumple: e => e.tipo === 'leer' && e.idioma === 'en', conIdioma: false },
    { titulo: 'Tomos impresos y digitales', cumple: e => e.tipo === 'tomos', conIdioma: true },
    { titulo: 'En su idioma original', cumple: e => e.tipo === 'original', conIdioma: true }
];
export const IDIOMA_ORIGINAL = { manga: 'ja', manhwa: 'ko', manhua: 'zh', novela: 'ja' };
const idiomaOriginal = o => o.idioma || IDIOMA_ORIGINAL[o.tipo];
export const NOMBRES_FUENTES = { anilist: 'AniList', kitsu: 'Kitsu', mangaupdates: 'MangaUpdates', myanimelist: 'MyAnimeList' };
export const NOMBRES_TEMAS = {
    arte: 'el arte', historia: 'la historia', personajes: 'los personajes', ritmo: 'el ritmo', final: 'el final',
    accion: 'la acción', mundo: 'el mundo y su sistema', romance: 'el romance', humor: 'el humor', emocion: 'lo emotivo'
};
const TEMAS_CORTOS = {
    arte: 'Arte', historia: 'Historia', personajes: 'Personajes', ritmo: 'Ritmo', final: 'Final',
    accion: 'Acción', mundo: 'Mundo', romance: 'Romance', humor: 'Humor', emocion: 'Emoción'
};
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const trazo = (dibujo, tamano = 20, grosor = 2) => `<svg viewBox="0 0 24 24" width="${tamano}" height="${tamano}" fill="none" stroke="currentColor" stroke-width="${grosor}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dibujo}</svg>`;
const ICONO_ESTRELLA = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';
const ICONO_JOYA = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6.5 3.5h11l4 5.5L12 21 2.5 9z"/><path d="M2.5 9h19M9 3.5L12 9l3-5.5M12 9v12" fill="none" stroke="rgba(3,10,19,.55)" stroke-width="1.2"/></svg>';
const ICONO_COMPARTIR = trazo('<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.3 10.8l7.4-4.1M8.3 13.2l7.4 4.1"/>', 18);

const formatoNumero = new Intl.NumberFormat('es');
const ICONO_AFUERA = trazo('<path d="M14 5h5v5M19 5l-8.5 8.5M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4"/>', 14);
const ICONO_SIGUE = trazo('<path d="M9 5l7 7-7 7"/>', 12, 2.6);
const ICONO_ATRAS = trazo('<path d="M15 18l-6-6 6-6"/>', 18, 2.2);
const formatoLectores = new Intl.NumberFormat('es', { notation: 'compact' });
const formatoPuntaje = new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatoPorcentaje = new Intl.NumberFormat('es', { style: 'percent', maximumFractionDigits: 1 });
const textoPuntaje = p => formatoPuntaje.format(p / 10);
const portadaGrande = o => o.portadaGrande || o.portada.replace('/cover/medium/', '/cover/large/');
const op = o => o.op || {};
const puntaje = o => Number.isFinite(op(o).puntaje) ? op(o).puntaje : null;
export const enumerar = lista => lista.length <= 1 ? (lista[0] || '') : lista.slice(0, -1).join(', ') + ' y ' + lista[lista.length - 1];

export function textoFecha(iso){
    if (!iso) return '';
    const [a, m, d] = String(iso).split('-').map(Number);
    if (!m) return String(a);
    if (!d) return `${MESES[m - 1]} de ${a}`;
    return `${d} de ${MESES[m - 1]} de ${a}`;
}

// Fecha corta: "12 nov 2026", "mar 2025" o "2024" (igual que en catalogo.js)
export function textoFechaMedia(iso){
    if (!iso) return '';
    const [a, m, d] = String(iso).split('-').map(Number);
    if (!m) return String(a);
    return d ? `${d} ${MESES_CORTOS[m - 1]} ${a}` : `${MESES_CORTOS[m - 1]} ${a}`;
}

// Frase bajo el reparto de votos (igual que en catalogo.js)
export const fraseReparto = d => {
    const base = `Al ${Math.round(d.gusta * 100)} % le gusta (le pone 7/10 o más)`;
    const noGusta = Math.round((d.noGusta || 0) * 100);
    if (d.division === 'divididas' && noGusta >= 6) return `${base}, pero un ${noGusta} % le pone 4 o menos: hay opiniones muy opuestas.`;
    if (d.division === 'divididas') return `${base}. Las notas están muy repartidas.`;
    if (d.division === 'variadas') return `${base}. Las opiniones varían un poco.`;
    return `${base}. La mayoría coincide.`;
};

// ---------- HTML seguro ----------
// html`…` escapa todo lo que se le mete, salvo lo que ya es HTML (otro html`…` o crudo()).
class Html {
    constructor(texto){ this.texto = texto; }
    toString(){ return this.texto; }
}
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapar = texto => String(texto).replace(/[&<>"']/g, c => ESCAPES[c]);
const crudo = texto => new Html(texto);
const aTexto = v => v instanceof Html ? v.texto
    : Array.isArray(v) ? v.map(aTexto).join('')
    : (v === null || v === undefined || v === false || v === '') ? '' : escapar(v);
export const html = (partes, ...valores) => new Html(partes.reduce((s, parte, i) => s + parte + (i < valores.length ? aTexto(valores[i]) : ''), ''));

// Solo direcciones web de verdad (nada de javascript: ni comillas sueltas)
const esWeb = u => typeof u === 'string' && /^https?:\/\/[^\s"'<>\\]+$/i.test(u);
const esHttps = u => esWeb(u) && /^https:/i.test(u);
const esColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
export const direccionObra = id => `/${CARPETA_PAGINAS}/${id}/`;
export const urlObra = id => OFICIAL + direccionObra(id);
const fichaEnCatalogo = id => `/#catalogo?obra=${encodeURIComponent(id)}`;
const afuera = html` target="_blank" rel="noopener noreferrer"`;
const enlaceAfuera = (texto, url) => html`<a href="${url}"${afuera}>${texto}</a>`;
const span = (clase, texto) => clase ? html`<span class="${clase}">${texto}</span>` : html`<span>${texto}</span>`;
const placa = color => esColor(color) ? html` style="--color-placa:${color}55"` : '';

// ---------- Textos para compartir y para Google ----------
// "Manga de Kentarou Miura y Studio Gaga, en publicación desde 1989. Acción, aventura, drama y
// fantasía. Puntaje de la comunidad: 9,0/10. Dónde leerlo, su anime y qué leer después."
// Con maximo (la de Google, que corta cerca de los 160 caracteres), la última frase solo va si cabe.
export const MAX_DESCRIPCION = 160;
export function descripcion(o, f, { maximo = Infinity } = {}){
    const nombres = (f && Array.isArray(f.autores) ? f.autores : []).map(a => a && a.nombre).filter(Boolean);
    const de = nombres.length ? ` de ${nombres.length > 2 ? `${nombres[0]}, ${nombres[1]} y otros` : enumerar(nombres)}` : '';
    const inicio = String(o.inicio || '').slice(0, 4);
    const fin = String((f && f.fin) || '').slice(0, 4);
    const cuando = {
        'en-publicacion': inicio ? `, en publicación desde ${inicio}` : ', en publicación',
        'terminado': inicio ? (fin && fin !== inicio ? ` (${inicio}-${fin})` : ` (${inicio})`) : '',
        'cancelado': (inicio ? ` (${inicio})` : '') + (o.tipo === 'novela' ? ', cancelada' : ', cancelado'),
        'pausado': inicio ? ` (${inicio}), en pausa` : ', en pausa',
        'proximamente': ', por estrenar'
    }[o.estado] ?? (inicio ? ` (${inicio})` : '');
    const frases = [`${tipoCompleto(o)}${de}${cuando}.`];
    const generos = o.generos.map(g => GENEROS[g]).filter(Boolean).slice(0, 4);
    if (generos.length) frases.push(enumerar(generos.map((g, i) => i ? g.toLowerCase() : g)) + '.');
    const p = puntaje(o);
    if (p != null) frases.push(`Puntaje de la comunidad: ${textoPuntaje(p)}/10.`);
    const hay = [];
    if (f && Array.isArray(f.enlaces) && f.enlaces.length) hay.push(o.tipo === 'novela' ? 'dónde leerla' : 'dónde leerlo');
    if (f && f.anime && Array.isArray(f.anime.obras) && f.anime.obras.length) hay.push('su anime');
    if (f && f.lectura && Array.isArray(f.lectura.orden) && f.lectura.orden.length >= 2) hay.push('el orden de lectura');
    if (f && f.comunidad && Array.isArray(f.comunidad.recomendaciones) && f.comunidad.recomendaciones.length) hay.push('qué leer después');
    const base = frases.join(' ');
    if (!hay.length) return base;
    const texto = enumerar(hay);
    const completa = `${base} ${texto[0].toUpperCase() + texto.slice(1)}.`;
    return completa.length <= maximo ? completa : base;
}

// La página de una serie en MangaUpdates: su número en base 36
const enMangaUpdates = numero => `https://www.mangaupdates.com/series/${numero.toString(36)}`;

// Datos para Google (schema.org): qué obra es, de quién, desde cuándo y dónde más está
export function datosEstructurados(o, f, texto){
    const t = o.titulos || {};
    const otros = [...new Set([t.romaji, t.ingles, f && f.nativo].filter(x => x && x.toLowerCase() !== o.titulo.toLowerCase()))];
    const autores = (f && Array.isArray(f.autores) ? f.autores : []).filter(a => a && a.nombre);
    const ids = o.ids || {};
    const mismos = [
        Number.isInteger(ids.anilist) ? `https://anilist.co/manga/${ids.anilist}` : null,
        Number.isInteger(ids.mal) ? `https://myanimelist.net/manga/${ids.mal}` : null,
        Number.isInteger(ids.mu) ? enMangaUpdates(ids.mu) : null
    ].filter(Boolean);
    const datos = {
        '@context': 'https://schema.org',
        '@type': o.tipo === 'novela' ? 'BookSeries' : 'ComicSeries',
        name: o.titulo,
        alternateName: otros.length ? otros : null,
        url: urlObra(o.id),
        image: portadaGrande(o),
        description: texto,
        genre: o.generos.map(g => GENEROS[g]).filter(Boolean),
        author: autores.map(a => ({ '@type': 'Person', name: a.nombre })),
        startDate: o.inicio || null,
        endDate: (f && f.fin) || null,
        inLanguage: idiomaOriginal(o),
        sameAs: mismos
    };
    const limpio = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)));
    // "<" escapado: el texto nunca puede cerrar la etiqueta <script>
    return JSON.stringify(limpio).replace(/</g, '\\u003c');
}

// ---------- Partes de la ficha (como en catalogo.js) ----------
function otrosTitulos(o, f){
    const igual = (a, b) => a.toLowerCase() === b.toLowerCase();
    const romaji = o.titulos && o.titulos.romaji;
    const nativo = f && f.nativo;
    const partes = [];
    if (romaji && !igual(romaji, o.titulo)) partes.push(html`${romaji}`);
    if (nativo && !igual(nativo, o.titulo) && !(romaji && igual(nativo, romaji))) partes.push(html`<span lang="${idiomaOriginal(o)}">${nativo}</span>`);
    return partes.length ? html`<p class="otros-titulos">${partes.map((p, i) => i ? html` · ${p}` : p)}</p>` : '';
}

// "Tatsuki Fujimoto", o con lo que hizo cada uno si son varios ("Chugong (historia original) y DUBU (arte)")
function textoAutores(autores){
    const solo = autores.every(a => a.rol === 'historia y arte');       // si todos hacen todo, sobra decirlo
    return autores.map((a, i) => {
        const separador = i ? (i === autores.length - 1 ? ' y ' : ', ') : '';
        const nombre = a.nativo ? html`<span class="autor" title="${a.nativo}">${a.nombre}</span>` : html`<span class="autor">${a.nombre}</span>`;
        return html`${separador}${nombre}${!solo && a.rol ? html` <span class="autor-rol">(${a.rol})</span>` : ''}`;
    });
}

// Tiempo de lectura, aproximado (igual que en catalogo.js): en el manga, unos 45 minutos por tomo; en
// manhwa y manhua, que se leen por capítulos, unos 5 minutos por capítulo; en las novelas, unas 4 horas por tomo o, en
// las que salieron en internet, unos 10 minutos por capítulo
const MINUTOS_POR_TOMO = { manga: 45, novela: 240 };
const MINUTOS_POR_CAPITULO = 5, MINUTOS_POR_CAPITULO_NOVELA = 10;
export function textoLectura(o, tomos, capitulos){
    const deInternet = o.tipo === 'novela' && Boolean(o.idioma);
    const minutos = deInternet ? (capitulos || 0) * MINUTOS_POR_CAPITULO_NOVELA
        : MINUTOS_POR_TOMO[o.tipo] && tomos > 0 ? tomos * MINUTOS_POR_TOMO[o.tipo]
        : capitulos > 0 ? capitulos * MINUTOS_POR_CAPITULO : 0;
    if (!minutos) return '';
    if (minutos < 60) return 'menos de una hora';
    const horas = minutos / 60;
    if (horas < 1.5) return 'una hora';
    if (horas < 10) return `unas ${Math.round(horas)} horas`;
    return `unas ${formatoNumero.format(Math.round(horas / 5) * 5)} horas`;
}

function datosDeLaObra(o, f, contexto){
    const filas = [];
    const fila = (termino, valor, clase = 'dato') => { if (valor !== null && valor !== undefined && valor !== '') filas.push(html`<div class="${clase}"><dt>${termino}</dt><dd>${valor}</dd></div>`); };
    const autores = (f && Array.isArray(f.autores) ? f.autores : []).filter(a => a && a.nombre);
    if (autores.length) fila('Creado por', textoAutores(autores));
    fila('Salió', textoFechaMedia(o.inicio));
    // Si ya tiene fecha para su final (Seraph of the End: 4 de diciembre de 2026), «Termina»
    if (f && f.fin) fila(String(f.fin) > contexto.hoy ? 'Termina' : 'Terminó', textoFechaMedia(f.fin));
    // Capítulos y tomos: los de AniList si ya terminó; si sigue saliendo, los publicados hasta ahora
    const c = (f && f.comunidad) || {};
    const publicados = c.publicados || {};
    // «hasta ahora» va una sola vez, en el primero de los tres que aparezca
    let hastaAhora = o.estado === 'terminado' ? '' : ' hasta ahora';
    const conHasta = texto => { const t = texto + hastaAhora; hastaAhora = ''; return t; };
    if (f){
        if (f.capitulos) fila('Capítulos', formatoNumero.format(f.capitulos));
        else if (publicados.ultimo) fila('Capítulos', conHasta(formatoNumero.format(publicados.ultimo)));
        if (f.tomos) fila('Tomos', formatoNumero.format(f.tomos));
        else if (publicados.tomos) fila('Tomos', conHasta(formatoNumero.format(publicados.tomos)));
        const lectura = textoLectura(o, f.tomos || publicados.tomos, f.capitulos || publicados.ultimo);
        if (lectura) fila('Para leerla', conHasta(lectura));
    }
    fila('Géneros', o.generos.map(g => GENEROS[g]).filter(Boolean).join(', '), 'dato dato-generos');
    // Etiquetas votadas por los lectores: cada una lleva al catálogo filtrado por ella
    const etiquetas = (Array.isArray(c.etiquetas) ? c.etiquetas
        : (op(o).etiquetas || []).map(id => ({ id, ...(contexto.etiquetas.get(id) || { nombre: id }) })))
        .filter(e => e && e.id && e.nombre).slice(0, 8);
    if (etiquetas.length){
        filas.push(html`<div class="dato dato-etiquetas"><dt class="solo-lectores">Etiquetas</dt><dd>${html`<ul class="etiquetas-votadas">${etiquetas.map(e => html`<li><a href="/#catalogo?etiqueta=${encodeURIComponent(e.id)}">${e.en ? html`<span lang="en">${e.nombre}</span>` : html`<span>${e.nombre}</span>`}${Number.isFinite(e.voto) ? html`<span class="voto">${e.voto} %</span>` : ''}</a></li>`)}</ul>`}</dd></div>`);
    }
    return html`<section class="caja caja-datos"><h2>Datos y etiquetas</h2><dl class="datos">${filas}</dl></section>`;
}

/* Sellos (como en catalogo.js):
   - «Aclamada en las 4 comunidades»: AniList, MyAnimeList, Kitsu y MangaUpdates le ponen 8,3 o más
     (cada una con al menos 50 votos). Lo marca lista.mjs en la lista (o.op.acl, ver esAclamada), igual
     que la colección «Aclamadas en todas partes» del catálogo.
   - «Joya poco conocida»: puntaje combinado de 8,2 o más, con confianza media o alta, y entre el
     tercio menos leído del catálogo o, si es una novela, de las novelas y con menos de
     5.000 lectores (de AniList: las que no están ahí no lo llevan). */
export function sellosDe(o, c, contexto){
    const sellos = [];
    if (op(o).acl === 1){
        sellos.push({ clave: 'aclamada', icono: ICONO_ESTRELLA, texto: 'Aclamada en las 4 comunidades',
            ayuda: 'AniList, MyAnimeList, Kitsu y MangaUpdates le ponen 8,3 o más.' });
    }
    const p = puntaje(o);
    const confianza = op(o).confianza;
    if (enAniList(o) && p != null && p >= 82 && confianza && confianza !== 'baja' && contexto.pocoLeidas.has(o.id) && (o.tipo !== 'novela' || op(o).lectores < 5000)){
        sellos.push({ clave: 'joya', icono: ICONO_JOYA, texto: 'Joya poco conocida',
            ayuda: `Muy bien valorada (8,2 o más) y entre el tercio menos leído ${o.tipo === 'novela' ? 'de las novelas' : 'del catálogo'}.` });
    }
    return sellos;
}

/* Qué elogian y qué critican las reseñas: una barra por tema con las que lo elogian y las que lo
   critican; el tema más comentado llena su barra (igual que barrasTemas de catalogo.js) */
export function barrasTemas(temas){
    const maximo = Math.max(1, ...temas.map(([, aFavor, enContra]) => aFavor + enContra));
    const parte = (clase, n) => n ? html`<span class="${clase}" style="width:${Math.round(1000 * n / maximo) / 10 + '%'}"></span>` : '';
    const filas = temas.map(([tema, aFavor, enContra]) =>
        html`<li class="tema"><span class="tema-nombre">${TEMAS_CORTOS[tema]}</span><span class="tema-barra" aria-hidden="true">${parte('tema-elogio', aFavor)}${parte('tema-critica', enContra)}</span><span class="tema-cifras"><span class="solo-lectores">elogios: </span>${aFavor}<span class="solo-lectores">, críticas: </span><span aria-hidden="true"> · </span>${enContra}</span></li>`);
    return html`<div class="temas-resenas"><h3 class="temas-titulo">Qué elogian<span class="muestra-elogio"></span> y qué critican<span class="muestra-critica"></span></h3><ul class="temas-lista">${filas}</ul></div>`;
}

// El tipo, el estado, si está en español, los sellos y el enlace a su novela (o a su manga), bajo el título
function etiquetasDeLaObra(o, f, contexto){
    const estado = ESTADOS[o.estado];
    const otra = (Array.isArray(o.ver) ? o.ver : []).map(n => contexto.porNumero.get(n)).filter(Boolean)
        .sort((a, b) => contexto.puesto.get(a.id) - contexto.puesto.get(b.id))[0];
    return html`<div class="etiquetas"><span class="tipo tipo-${o.tipo}">${nombreTipo(o)}</span>${estado ? span('etiqueta-estado', estado) : ''}${o.es === 1 ? html`<span class="etiqueta-estado" title="Con edición o plataforma oficial en español">En español</span>` : ''}${sellosDe(o, (f && f.comunidad) || null, contexto).map(s =>
        html`<span class="sello sello-${s.clave}" title="${s.ayuda}">${crudo(s.icono)}<span>${s.texto}</span><span class="solo-lectores">: ${s.ayuda}</span></span>`)}${otra ? html`<a class="etiqueta-estado etiqueta-version" href="${direccionObra(otra.id)}">También en ${TIPOS[otra.tipo].toLowerCase()}${crudo(ICONO_SIGUE)}</a>` : ''}</div>`;
}

// Puntaje, el de cada comunidad y el reparto de votos (sin los números que cambian cada día)
function opinion(o, f){
    const c = (f && f.comunidad) || null;
    const p = puntaje(o);
    const deDonde = Array.isArray(op(o).fuentes) ? op(o).fuentes.map(x => NOMBRES_FUENTES[x]).filter(Boolean) : [];
    const explicacion = p == null ? 'Todavía no tiene puntaje.' : !deDonde.length ? 'Promedio de los lectores de AniList'
        : `Puntaje combinado${op(o).confianza ? ` · confianza ${op(o).confianza}` : ''}`;
    const fuentes = ['anilist', 'myanimelist', 'kitsu', 'mangaupdates'].map(x => [x, c && c.fuentes && c.fuentes[x]]).filter(([, x]) => x && Number.isFinite(x.puntaje));
    const d = c && c.distribucion;
    let reparto = '';
    if (d && Array.isArray(d.barras) && d.barras.length){
        const barras = d.barras.map(b => Number.isFinite(b) ? b : 0);
        const maximo = Math.max(...barras, 1);
        const etiqueta = 'Votos en AniList, del 1 al 10: ' + barras.map((b, i) => `${i + 1}: ${formatoPorcentaje.format(b / 100)}`).join(', ');
        reparto = html`<div class="reparto" role="img" aria-label="${etiqueta}"><div class="reparto-barras">${barras.map((b, i) =>
            html`<span class="${i >= 6 ? 'barra-voto gusta' : 'barra-voto'}" style="height:${Math.max(4, Math.round(100 * b / maximo))}%"></span>`)}</div><div class="reparto-ejes">${barras.map((b, i) => html`<span>${i + 1}</span>`)}</div></div>`;
    }
    const frase = d && Number.isFinite(d.gusta) ? html`<p class="opinion-frase">${fraseReparto(d)}</p>` : '';
    const detalle = html`<p class="opinion-detalle">${c && c.revisada ? `Actualizado el ${textoFecha(String(c.revisada).slice(0, 10))} · ` : ''}<a href="/#sobre">Cómo se calcula</a></p>`;
    return html`<section class="caja caja-opinion" aria-label="Lo que opina la comunidad"><div class="opinion"><div class="opinion-cifras"><div class="opinion-puntaje">${p != null ? html`<p class="puntaje"><strong>${textoPuntaje(p)}</strong><span>/10</span></p>` : ''}<p class="opinion-votos">${explicacion}</p></div>${fuentes.length ? html`<ul class="por-fuente" aria-label="Puntaje en cada comunidad">${fuentes.map(([fuente, x]) =>
        html`<li><span class="fuente">${NOMBRES_FUENTES[fuente]}</span> <strong>${textoPuntaje(x.puntaje)}</strong>${Number.isFinite(x.votos) ? html` <span class="votos">${formatoLectores.format(x.votos)} votos</span>` : ''}</li>`)}</ul>` : ''}${reparto}</div><div class="opinion-pie">${frase}${detalle}</div></div></section>`;
}

// Resumen de lo que dicen las reseñas, escrito por IA (Gemma 4) en la tarea de GitHub, y qué elogian y critican.
// Son las de AniList: las novelas que no están ahí no tienen
function resenas(o, f){
    if (!enAniList(o)) return '';
    const c = (f && f.comunidad) || null;
    const resumen = c && c.resumen && c.resumen.texto ? c.resumen : null;
    const r = (c && c.resenas) || { n: 0 };
    const tipos = [[r.positivas, 'positiva', 'positivas'], [r.negativas, 'negativa', 'negativas'], [r.mixtas, 'mixta', 'mixtas']]
        .filter(([x]) => x > 0).map(([x, una, varias], i) => `${x} ${i ? '' : x === 1 ? 'es ' : 'son '}${x === 1 ? una : varias}`);
    const cuantas = !r.n ? 'Todavía no tiene reseñas en AniList.'
        : r.n === 1 ? `Tiene una sola reseña en AniList, y ${tipos[0].slice(2)}.` : `De ${r.n} reseñas de AniList, ${enumerar(tipos)}.`;
    const temas = Array.isArray(r.temas) ? r.temas.filter(t => Array.isArray(t) && NOMBRES_TEMAS[t[0]]) : [];
    const modelo = resumen ? resumen.modelo || 'Gemma 4' : '';
    const texto = resumen
        ? html`<p class="resumen-ia">${resumen.texto}</p><p class="nota-ia">Lo escribió una IA (${modelo}, de Google) con las reseñas más útiles de AniList, y puede equivocarse. ${cuantas}</p>`
        : html`<p class="sin-enlaces">${r.n ? `${cuantas} Todavía no hay un resumen.` : cuantas}</p>`;
    const sinBarras = temas.length ? '' : html`${Array.isArray(r.elogian) && r.elogian.length ? html`<p class="nota-ia">Lo más elogiado: ${enumerar(r.elogian.map(t => NOMBRES_TEMAS[t] || t))}.</p>` : ''}${Array.isArray(r.critican) && r.critican.length ? html`<p class="nota-ia">Lo más criticado: ${enumerar(r.critican.map(t => NOMBRES_TEMAS[t] || t))}.</p>` : ''}`;
    return html`<section class="caja caja-resumen"><div class="caja-titulo"><h2>Resumen de reseñas</h2>${resumen ? html`<span class="caja-nota">Sin spoilers · IA ${modelo}</span>` : ''}</div><div class="${temas.length ? 'resenas' : 'resenas resenas-solo-texto'}"><div class="resenas-texto">${texto}${sinBarras}</div>${temas.length ? barrasTemas(temas) : ''}</div></section>`;
}

// Dónde leer: solo lugares oficiales, agrupados por idioma
function dondeLeer(f){
    const enlaces = (f && Array.isArray(f.enlaces) ? f.enlaces : [])
        .filter(e => e && e.sitio && esWeb(e.url)).map(e => ({ ...e, tipo: e.tipo || 'leer' }));
    // El idioma original solo se muestra si no hay dónde leerla en español o en inglés
    const hayTraduccion = enlaces.some(e => e.tipo === 'leer');
    const grupos = GRUPOS_LECTURA.map(g => ({ ...g, enlaces: enlaces.filter(g.cumple) }))
        .filter(g => g.enlaces.length && !(hayTraduccion && g.titulo === 'En su idioma original'));
    const partes = [];
    if (grupos.length && grupos.every(g => g.titulo === 'En su idioma original')){
        partes.push(html`<p class="sin-enlaces">No encontramos una edición oficial en español ni en inglés.</p>`);
    }
    if (grupos.length){
        partes.push(grupos.map(g => html`<div class="grupo-lectura"><h3>${g.titulo}</h3><ul class="donde-leer">${g.enlaces.map(e =>
            html`<li><a href="${e.url}"${afuera}><span class="sitio">${e.sitio}</span>${g.conIdioma && IDIOMAS[e.idioma] ? span('idioma', IDIOMAS[e.idioma]) : ''}${crudo(ICONO_AFUERA)}</a></li>`)}</ul></div>`));
    } else {
        partes.push(html`<p class="sin-enlaces">No encontramos dónde leerla oficialmente.</p>`);
    }
    return html`<section class="caja caja-leer"><h2>Dónde leer</h2>${partes}</section>`;
}

// Anime: sus adaptaciones (cada una lleva a su página de AniList) y dónde verlas
function anime(o, f){
    const a = (f && f.anime) || null;
    const animes = a && Array.isArray(a.obras) ? a.obras.filter(x => x && x.titulo && Number.isInteger(x.anilist)) : [];
    if (!animes.length) return '';
    const lista = animes.map(x => {
        const datos = [x.formato, x.anio, x.episodios && `${formatoNumero.format(x.episodios)} ep.`, x.estado].filter(Boolean);
        return html`<li><a class="anime" href="${`https://anilist.co/anime/${x.anilist}`}"${afuera}><strong>${x.titulo}</strong>${datos.length ? html` <span class="anime-datos">${datos.join(' · ')}</span>` : ''}</a></li>`;
    });
    if (a.mas > 0 && Number.isInteger(o.ids.anilist)) lista.push(html`<li><a class="enlace-seccion" href="${`https://anilist.co/manga/${o.ids.anilist}`}"${afuera}>y ${a.mas} más en AniList</a></li>`);
    // Dónde verlo: solo si ya se estrenó alguna (las que están por estrenar no tienen dónde)
    const ver = Array.isArray(a.ver) ? a.ver.filter(s => s && s.sitio && esHttps(s.url)) : [];
    const otros = Array.isArray(a.otros) ? a.otros.filter(Boolean) : [];
    const sitios = ver.length ? html`<ul class="donde-ver"><li class="donde-ver-titulo">Ver en:</li>${ver.map(s => html`<li><a href="${s.url}"${afuera}>${s.sitio}${crudo(ICONO_AFUERA)}</a></li>`)}</ul>` : '';
    const nota = ver.length ? 'Según AniList. Lo que tiene cada servicio cambia según el país.'
        : otros.length ? `No lo encontramos en servicios que lleguen a Latinoamérica o España. AniList lo ubica en ${enumerar(otros)}.`
            : animes.some(x => x.estado !== 'por estrenar') ? 'No encontramos dónde verlo oficialmente.' : '';
    return html`<section class="caja caja-anime"><h2>Anime y dónde verlo</h2><div class="anime-fila"><ul class="animes">${lista}</ul>${sitios}</div>${nota ? html`<p class="nota-ficha">${nota}</p>` : ''}</section>`;
}

/* Lo que escriben los lectores de Frozen Project. Aquí va solo la invitación: las reseñas las pide obra.js al
   acercarse a esta caja (así la página no cambia cada vez que alguien escribe una). Para escribir la tuya se abre
   su ficha en el catálogo, donde están las cuentas */
function lectores(o){
    return html`<section class="caja caja-lectores" id="lectores" data-obra="${o.id}"><div class="caja-titulo"><h2>Reseñas de lectores</h2><span class="caja-nota" id="notaLectores"></span></div><div class="lectores-invita"><p>¿Ya la leíste? Cuenta qué te pareció: ayuda a los demás a decidir.</p><a class="boton-secundario" href="${`${fichaEnCatalogo(o.id)}&resena=nueva`}">Escribir una reseña</a></div></section>`;
}

// Una portada más chica que su lugar va enmarcada, a su tamaño: estirada se vería borrosa (como en catalogo.js)
const claseChica = o => o && o.chica ? html` class="chica"` : '';

// Una obra en miniatura: las del catálogo llevan a su página; las demás, a AniList (y lo dicen)
function mini({ propia = null, x = null, datos = [], paso = 0, aqui = false }){
    const portada = propia ? propia.portada : x.portada;
    const imagen = esWeb(portada) ? html`<img${claseChica(propia)} src="${portada}"${propia ? html` srcset="${portada} 230w, ${portadaGrande(propia)} 460w" sizes="(max-width: 768px) 30vw, 170px"` : ''} alt="" width="230" height="345" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
    const linea = [...datos, ...(aqui ? ['Estás aquí'] : propia ? [] : ['En AniList'])].filter(Boolean).join(' · ');
    const contenido = html`<span class="mini-portada"${propia ? placa(propia.color) : ''}>${imagen}${paso ? html`<span class="paso">${paso}</span>` : ''}</span><span class="mini-titulo">${propia ? propia.titulo : x.titulo}</span>${linea ? html`<span class="mini-datos">${linea}</span>` : ''}`;
    if (aqui) return html`<li><div class="mini-obra aqui">${contenido}</div></li>`;
    return propia ? html`<li><a class="mini-obra" href="${direccionObra(propia.id)}">${contenido}</a></li>`
        : html`<li><a class="mini-obra" href="${`https://anilist.co/manga/${x.anilist}`}"${afuera}>${contenido}</a></li>`;
}

// El tipo se dice si no hay otra cosa que decir, o si una es novela y la otra no (se suelen llamar igual)
function miniRelacionada(o, n, contexto, { aqui = false, paso = 0, relacion = '' } = {}){
    const propia = contexto.porNumero.get(n.anilist) || null;
    const anio = propia ? String(propia.inicio || '').slice(0, 4) : (n.anio ? String(n.anio) : '');
    const tipo = TIPOS[propia ? propia.tipo : n.tipo] ? (propia ? propia.tipo : n.tipo) : 'manga';
    const cruza = (tipo === 'novela') !== (o.tipo === 'novela');
    return mini({ propia, x: n, paso, aqui, datos: aqui ? [] : [relacion, n.formato === 'one-shot' ? 'one-shot' : !relacion ? TIPOS[tipo] : cruza ? TIPOS[tipo].toLowerCase() : '', anio] });
}

// Una versión: «novela original», «adaptación» u «otra versión» (el título de la sección ya dice en qué formato está)
function miniVersion(n, contexto){
    const propia = contexto.porNumero.get(n.anilist) || null;
    const anio = propia ? String(propia.inicio || '').slice(0, 4) : (n.anio ? String(n.anio) : '');
    const relacion = n.relacion === 'original' ? `${(TIPOS[propia ? propia.tipo : n.tipo] || TIPOS.manga).toLowerCase()} original` : n.relacion;
    return mini({ propia, x: n, datos: [relacion, anio] });
}

// Orden de lectura (precuelas y secuelas en orden), su novela o su manga, e historias relacionadas
function lectura(o, f, contexto){
    const l = (f && f.lectura) || null;
    const valida = n => n && Number.isInteger(n.anilist) && (contexto.porNumero.has(n.anilist) || n.titulo);
    const orden = l && Array.isArray(l.orden) ? l.orden.filter(valida) : [];
    const versiones = l && Array.isArray(l.versiones) ? l.versiones.filter(valida) : [];
    const relacionadas = l && Array.isArray(l.relacionadas) ? l.relacionadas.filter(valida) : [];
    const partes = [];
    if (orden.length >= 2 && orden.some(n => n.anilist === claveDe(o))){
        partes.push(html`<h2>Orden de lectura</h2><ol class="recomendadas" role="list">${orden.map((n, i) => miniRelacionada(o, n, contexto, { aqui: n.anilist === claveDe(o), paso: i + 1 }))}</ol>`);
    }
    if (versiones.length){
        const formatos = [...new Set(versiones.map(n => (TIPOS[(contexto.porNumero.get(n.anilist) || n).tipo] || TIPOS.manga).toLowerCase()))];
        partes.push(html`<h2>También en ${enumerar(formatos)}</h2><ul class="recomendadas">${versiones.map(n => miniVersion(n, contexto))}</ul>`);
    }
    if (relacionadas.length){
        partes.push(html`<h2>Historias relacionadas</h2><ul class="recomendadas">${relacionadas.map(n => miniRelacionada(o, n, contexto, { relacion: n.relacion }))}</ul>`);
        if (l.masRelacionadas > 0 && Number.isInteger(o.ids.anilist)) partes.push(html`<p class="nota-ficha">${enlaceAfuera(`y ${l.masRelacionadas} más en AniList`, `https://anilist.co/manga/${o.ids.anilist}`)}</p>`);
    }
    return partes.length ? html`<section class="caja caja-lectura">${partes}</section>` : '';
}

// «Más de …»: otras obras del catálogo de las mismas personas
function masDelAutor(o, f, contexto){
    const grupos = f && Array.isArray(f.masDelAutor) ? f.masDelAutor : [];
    const partes = [];
    for (const g of grupos){
        const otras = (Array.isArray(g.obras) ? g.obras : []).map(id => contexto.porId.get(id)).filter(x => x && x.id !== o.id);
        const autores = (Array.isArray(g.autores) ? g.autores : []).filter(Boolean);
        if (!otras.length || !autores.length) continue;
        partes.push(html`<h2>Más de ${enumerar(autores)}</h2><ul class="recomendadas">${otras.map(x => mini({ propia: x, datos: [TIPOS[x.tipo], String(x.inicio || '').slice(0, 4)] }))}</ul>`);
    }
    return partes.length ? html`<section class="caja caja-autor">${partes}</section>` : '';
}

// Si te gustó, los lectores recomiendan (las del catálogo llevan a su página; las demás, a AniList)
function recomendadas(o, f, contexto){
    const recs = (f && f.comunidad && Array.isArray(f.comunidad.recomendaciones) ? f.comunidad.recomendaciones : [])
        .filter(r => r && Number.isInteger(r.anilist) && (contexto.porNumero.has(r.anilist) || r.titulo));
    if (!recs.length) return '';
    return html`<section class="caja caja-recomendadas"><h2>${enAniList(o) ? 'Si te gustó, los lectores recomiendan' : 'Si te gustó, prueba con estas'}</h2><ul class="recomendadas">${recs.map(r =>
        mini({ propia: contexto.porNumero.get(r.anilist) || null, x: r, datos: (contexto.porNumero.get(r.anilist) || r).tipo === 'novela' ? [TIPOS.novela] : [] }))}</ul></section>`;
}

// De dónde salen los datos y la portada (como en catalogo.js)
const SITIO_PORTADA = [[/myanimelist\.net/, 'MyAnimeList'], [/bgm\.tv/, 'Bangumi']];
function fuente(o){
    if (enAniList(o)) return html`<p class="ficha-fuente">Datos y portada de ${enlaceAfuera('esta obra en AniList', `https://anilist.co/manga/${o.ids.anilist}`)}.</p>`;
    if (!Number.isInteger(o.ids.mu)) return '';
    const [, otra] = SITIO_PORTADA.find(([re]) => re.test(o.portada)) || [];
    const datos = enlaceAfuera('esta novela en MangaUpdates', enMangaUpdates(o.ids.mu));
    if (!otra) return html`<p class="ficha-fuente">Datos y portada de ${datos}.</p>`;
    return html`<p class="ficha-fuente">Datos de ${datos}; portada de ${otra === 'MyAnimeList' && Number.isInteger(o.ids.mal) ? enlaceAfuera(otra, `https://myanimelist.net/manga/${o.ids.mal}`) : otra}.</p>`;
}

// ---------- La página entera ----------
export function armarPagina(o, f, contexto){
    const url = urlObra(o.id);
    const texto = descripcion(o, f);
    const corta = descripcion(o, f, { maximo: MAX_DESCRIPCION });
    const grande = portadaGrande(o);
    const tipo = tipoCompleto(o);
    // (al final se quitan las líneas que quedan vacías cuando una parte no aplica a esta obra)
    return `<!DOCTYPE html>
<html lang="es">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="dark">
    <!-- Página de una obra: la arma scripts/paginas.mjs (no la edites a mano, se reescribe sola) -->
    <script>
        // En una dirección vieja de la página, pasa a la oficial
        if (['sorryfriend49.github.io', 'frozen-project-vert-mu.vercel.app'].indexOf(location.hostname) !== -1) {
            location.replace('${OFICIAL}' + location.pathname);
        }
    </script>
    ${html`<title>${o.titulo} (${tipo.toLowerCase()}): opiniones y dónde leer | Frozen Project</title>`}
    ${html`<meta name="description" content="${corta}">`}
    ${html`<link rel="canonical" href="${url}">`}
    <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=a08be513">
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=754b85c7">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=e961565b">
    <meta name="theme-color" content="#030a13">

    <!-- VISTA PREVIA AL COMPARTIR (WhatsApp, Discord, Telegram, Facebook, X): su portada y su título -->
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Frozen Project">
    ${html`<meta property="og:title" content="${o.titulo}">`}
    ${html`<meta property="og:description" content="${texto}">`}
    ${html`<meta property="og:url" content="${url}">`}
    <meta property="og:locale" content="es_CO">
    ${html`<meta property="og:image" content="${grande}">`}
    ${html`<meta property="og:image:alt" content="Portada de ${o.titulo}">`}
    <meta name="twitter:card" content="summary_large_image">
    <script type="application/ld+json">${datosEstructurados(o, f, texto)}</script>

    ${html`<link rel="preconnect" href="${new URL(o.portada).origin}">`}
    <link rel="preload" href="/letras/space-grotesk.woff2?v=06408904" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="/letras/poppins-400.woff2?v=7d93459d" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="/letras/poppins-500.woff2?v=cd36de20" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="/letras/poppins-600.woff2?v=f4e80d9d" as="font" type="font/woff2" crossorigin>
    ${html`<link rel="stylesheet" href="/${contexto.estilos}">`}
    <script src="/obra.js?v=ba13221a" defer></script>
</head>

<body class="pagina-obra">
    <header class="barra">
        <div class="barra-interior">
            <p class="marca"><a href="/" class="titulo-link"><span class="marca-simbolo" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9"/></svg></span>Frozen Project</a></p>
            <nav class="menu" aria-label="Principal">
                <ul class="nav-menu">
                    <li><a class="nav-link" href="/#inicio"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5"/></svg><span>Inicio</span></a></li>
                    <li><a class="nav-link" href="/#catalogo"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg><span>Catálogo</span></a></li>
                    <li><a class="nav-link" href="/#listas"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 20V6.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V20M9.5 11H5a1 1 0 0 0-1 1v8M14.5 14.5H19a1 1 0 0 1 1 1V20M2.5 20h19"/></svg><span>Listas</span></a></li>
                    <li><a class="nav-link" href="/#biblioteca"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg><span class="solo-pc">Mi biblioteca</span><span class="solo-celular">Biblioteca</span></a></li>
                    <li><a class="nav-link" href="/#sobre"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg><span>Sobre<span class="solo-pc"> el sitio</span></span></a></li>
                </ul>
            </nav>
        </div>
    </header>

    <main>
        <article class="ficha ficha-pagina" aria-labelledby="tituloObra">
            <div class="ancho">
                <div class="ficha-barra">
                    <a class="boton-secundario ficha-volver" href="/#catalogo">${ICONO_ATRAS}<span>Ir al catálogo</span></a>
                    <!-- Compartir: en el celular abre su menú; en el PC copia el enlace (obra.js) -->
                    <button class="boton-secundario ficha-compartir" id="compartir" type="button" hidden>${ICONO_COMPARTIR}<span>Compartir</span></button>
                </div>
                <div class="ficha-cuerpo">
                    <div class="ficha-cabecera">
                        ${html`<h1 id="tituloObra">${o.titulo}</h1>`}
                        ${otrosTitulos(o, f)}
                        ${etiquetasDeLaObra(o, f, contexto)}
                    </div>
                    <div class="ficha-lado">
                        ${html`<div class="ficha-portada"${placa(o.color)}><img${claseChica(o)} src="${o.portada}" srcset="${o.portada} 230w, ${grande} 460w" sizes="(max-width: 559px) 104px, (max-width: 768px) 150px, 264px" alt="Portada de ${o.titulo}" width="230" height="345" fetchpriority="high" decoding="async" referrerpolicy="no-referrer"></div>`}
                        <!-- Guardar abre su ficha en el catálogo, donde se elige la etiqueta -->
                        <div class="ficha-acciones">${html`<a class="boton-principal" href="${fichaEnCatalogo(o.id)}">Guardar en mi biblioteca</a>`}</div>
                        ${dondeLeer(f)}
                    </div>
                    <div class="ficha-principal">
                        ${opinion(o, f)}
                        ${resenas(o, f)}
                        ${lectores(o)}
                        ${datosDeLaObra(o, f, contexto)}
                        ${recomendadas(o, f, contexto)}
                        ${lectura(o, f, contexto)}
                        ${masDelAutor(o, f, contexto)}
                        ${anime(o, f)}
                        ${fuente(o)}
                    </div>
                </div>
            </div>
        </article>
    </main>
    <div class="aviso-flotante" id="avisoCompartir" role="status" aria-live="polite"></div>
</body>

</html>
`.replace(/\n[ \t]+(?=\n)/g, '');
}

// ---------- Mapa del sitio ----------
export function leerMapa(texto){
    const fechas = new Map();
    for (const m of String(texto || '').matchAll(/<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+)<\/lastmod>)?/g)) fechas.set(m[1].trim(), (m[2] || '').trim());
    return fechas;
}

export function armarMapa(entradas){
    const lineas = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];
    for (const { loc, lastmod } of entradas){
        lineas.push('  <url>', `    <loc>${escapar(loc)}</loc>`);
        if (lastmod) lineas.push(`    <lastmod>${lastmod}</lastmod>`);
        lineas.push('  </url>');
    }
    return lineas.concat('</urlset>', '').join('\n');
}

// ---------- Leer los datos y escribir todo ----------
const leer = async (ruta, siNoExiste) => {
    try { return JSON.parse(await readFile(ruta, 'utf8')); }
    catch (error){ if (error.code === 'ENOENT') return siNoExiste; throw error; }
};
const leerTexto = async (ruta, siNoExiste = '') => {
    try { return await readFile(ruta, 'utf8'); }
    catch (error){ if (error.code === 'ENOENT') return siNoExiste; throw error; }
};

// Las obras de la lista como las usa la página: con la portada completa y solo las válidas
export function obrasDeLaLista(lista){
    const prefijo = typeof (lista && lista.portadas) === 'string' ? lista.portadas : '';
    return ((lista && lista.obras) || [])
        .map(o => (o && typeof o.portada === 'string' && !/^https?:\/\//.test(o.portada)) ? { ...o, portada: prefijo + o.portada } : o)
        .filter(o => o && o.id && o.titulo && esWeb(o.portada) && TIPOS[o.tipo] && Array.isArray(o.generos) && ID_VALIDO.test(o.id) && o.ids);
}

export function armarContexto(lista, obras, estilos = 'styles.css', hoy = new Date().toISOString().slice(0, 10)){
    const lectores = o => op(o).lectores || 0;
    const porLectores = [...obras].sort((a, b) => lectores(b) - lectores(a));
    const esNovela = o => o.tipo === 'novela';
    const deAniList = porLectores.filter(enAniList);
    return {
        porId: new Map(obras.map(o => [o.id, o])),
        porNumero: new Map(obras.filter(o => claveDe(o) !== null).map(o => [claveDe(o), o])),
        etiquetas: new Map(Object.entries((lista && lista.etiquetas) || {}).map(([id, e]) => [id, { nombre: (e && e.nombre) || id, en: Boolean(e && e.en) }])),
        puesto: new Map(porLectores.map((o, i) => [o.id, i + 1])),
        // El tercio menos leído, para las joyas: las novelas se comparan entre ellas, y solo cuentan las que están en
        // AniList (igual que catalogo.js)
        pocoLeidas: new Set([deAniList.filter(esNovela), deAniList.filter(o => !esNovela(o))]
            .flatMap(grupo => grupo.slice(Math.floor(grupo.length * 2 / 3))).map(o => o.id)),
        estilos,
        hoy
    };
}

// Ni las huellas, ni las letras y los estilos que pide, ni el color de fondo que se le avisa al navegador, ni el menú
// del sitio cambian lo que dice la página
const sinVersiones = texto => texto.replace(/\?v=[\w.-]+/g, '').replace(/<nav class="menu"[\s\S]*?<\/nav>/, '').replace(/\n\s*<(?:link rel="(?:preload|preconnect|stylesheet)"|meta name="color-scheme")[^>]*>/g, '');

export async function escribirPaginas({ raiz, hoy = new Date().toISOString().slice(0, 10), registro = console.log } = {}){
    const ruta = nombre => join(raiz, nombre);
    const lista = await leer(ruta('datos/lista.json'), null);
    if (!lista) throw new Error('Falta datos/lista.json (corre antes scripts/lista.mjs)');
    const obras = obrasDeLaLista(lista);
    // La misma versión de los estilos que usa index.html (la pone scripts/versiones.mjs, igual que la de
    // obra.js en la plantilla), para que el navegador no use una vieja
    const indice = await leerTexto(ruta('index.html'));
    const version = (indice.match(/styles\.css\?v=([\w.-]+)/) || [])[1];
    const contexto = armarContexto(lista, obras, version ? `styles.css?v=${version}` : 'styles.css', hoy);

    const antes = leerMapa(await leerTexto(ruta('sitemap.xml')));
    const fechas = new Map();
    let escritas = 0, iguales = 0, borradas = 0;
    await mkdir(ruta(CARPETA_PAGINAS), { recursive: true });
    for (const o of obras){
        const ficha = await leer(ruta(`${CARPETA_FICHAS}/${o.id}.json`), null).catch(() => null);
        const pagina = armarPagina(o, ficha, contexto);
        const archivo = ruta(`${CARPETA_PAGINAS}/${o.id}/index.html`);
        const previa = await leerTexto(archivo, null);
        // Si solo cambió la versión de los estilos o del script, la página dice lo mismo: se escribe,
        // pero en el mapa conserva su fecha (para Google no hay nada nuevo que leer)
        const diceLoMismo = previa !== null && sinVersiones(previa) === sinVersiones(pagina);
        fechas.set(o.id, (diceLoMismo && antes.get(urlObra(o.id))) || hoy);
        if (previa === pagina){
            iguales++;
            continue;
        }
        await mkdir(ruta(`${CARPETA_PAGINAS}/${o.id}`), { recursive: true });
        await writeFile(archivo, pagina);
        escritas++;
    }
    // Las páginas de obras que ya no están en el catálogo se borran (solo carpetas de obras)
    for (const entrada of await readdir(ruta(CARPETA_PAGINAS), { withFileTypes: true })){
        if (!entrada.isDirectory() || !ID_VALIDO.test(entrada.name) || contexto.porId.has(entrada.name)) continue;
        await rm(ruta(`${CARPETA_PAGINAS}/${entrada.name}`), { recursive: true, force: true });
        borradas++;
    }

    // Mapa del sitio: la principal cambia con los datos; las legales conservan su fecha
    const fijas = FIJAS.map(camino => {
        const loc = OFICIAL + camino;
        let lastmod = antes.get(loc) || hoy;
        if (camino === '/' && lista.actualizado && lista.actualizado > lastmod) lastmod = lista.actualizado;
        return { loc, lastmod };
    });
    const mapa = armarMapa([...fijas, ...obras.map(o => ({ loc: urlObra(o.id), lastmod: fechas.get(o.id) }))]);
    if (await leerTexto(ruta('sitemap.xml')) !== mapa) await writeFile(ruta('sitemap.xml'), mapa);

    registro(`Páginas de obras: ${obras.length} (${escritas} escritas, ${iguales} sin cambios${borradas ? `, ${borradas} borradas` : ''}). Mapa del sitio: ${fijas.length + obras.length} direcciones.`);
    return { obras: obras.length, escritas, iguales, borradas };
}

// node scripts/paginas.mjs
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
    const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
    escribirPaginas({ raiz }).catch(error => {
        console.error('Error:', error.message);
        process.exit(1);
    });
}
