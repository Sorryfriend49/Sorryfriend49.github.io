/* ===================================
   FROZEN PROJECT: la lista liviana del catálogo y una ficha por obra
   La página no baja obras.json, datos/comunidad.json ni datos/novelas.json (con miles de obras
   serían muchos megas). Este programa arma, a partir de ellos:
   - datos/lista.json: lo que necesitan el catálogo, los filtros, Inicio y la biblioteca
     (títulos, portada, tipo, géneros, fecha, puntaje, lectores, etiquetas…), una obra por
     línea. Es lo único que baja la página al abrir.
   - datos/nombres.json: los otros nombres de cada obra, por su número (ver claveDe): primero el
     original («» si no tiene), después los que están en español y al final los demás. Son el 40 % del
     peso y solo hacen falta para buscar: se bajan al ir a hacerlo.
   - datos/fichas/<id>.json: lo demás, que se baja recién al abrir la ficha de esa obra
     (quién la creó, dónde leer, el orden de lectura, el anime, la opinión completa de la
     comunidad, el resumen y las recomendaciones).
   Una ficha solo se vuelve a escribir cuando cambia algo de verdad (por ejemplo, cuando la
   obra se renueva por completo), no por los números de AniList que cambian cada día: esos
   van en la lista. Así el repositorio no se llena de cambios.
   Al terminar, arma la página propia de cada obra y el mapa del sitio (scripts/paginas.mjs).
   Lo corre la tarea de la comunidad (.github/workflows/comunidad.yml) después de los datos
   y después de los resúmenes. Para probarlo en tu PC: node scripts/lista.mjs
=================================== */
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { capitulosPlausibles, claveDe, combinarPuntajes, etiquetasAlDia, fuentesConPuntaje } from './analisis.mjs';
import { enEspanol } from './espanol.mjs';

export const CARPETA_FICHAS = 'datos/fichas';
const PORTADAS = 'https://s4.anilist.co/file/anilistcdn/media/manga/cover/medium/';
// Lo que cambia cada día en todas las obras (lo liviano de AniList): no basta para reescribir una ficha
const CAMBIAN_CADA_DIA = ['fuentes', 'distribucion'];

const leer = async (ruta, siNoExiste) => {
    try { return JSON.parse(await readFile(ruta, 'utf8')); }
    catch (error){ if (error.code === 'ENOENT') return siNoExiste; throw error; }
};
const sinVacios = objeto => Object.fromEntries(Object.entries(objeto).filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && !v.length)));

/* «Más de …» en la ficha: las otras obras del catálogo de las mismas personas (por su nombre),
   las más leídas primero y como mucho 8 por persona. Las que ya salen en su orden de lectura (o
   como su novela, su manga o una historia relacionada) no se repiten aquí. Si dos autores comparten
   las mismas obras (el que escribe y el que dibuja), van juntos: «Más de Carnby Kim y Yeong-Chan Hwang».
   Devuelve una función: obra -> [{ autores: [nombres], obras: [ids] }] */
export const MAX_DEL_AUTOR = 8;
// «Tian Can Tudou» y «Tian Can Tu Dou» son la misma persona: no cuentan espacios, guiones ni tildes
const nombreClave = nombre => String(nombre || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export function indiceDeAutores(catalogo, porNumero = {}){
    const tambien = new Map();      // otro nombre de la misma persona -> el que se usa aquí (lo anota novelas.mjs)
    for (const o of (catalogo && catalogo.obras) || []) for (const a of (o && Array.isArray(o.autores)) ? o.autores : []) if (a && a.otro) tambien.set(nombreClave(a.otro), nombreClave(a.nombre));
    const quienEs = a => { const clave = nombreClave(a && a.nombre); return tambien.get(clave) || clave; };
    const obrasDe = new Map();      // esa clave -> [{ id, numero, lectores }]
    for (const o of (catalogo && catalogo.obras) || []){
        if (!o || !o.id || !Array.isArray(o.autores)) continue;
        const c = porNumero[String(claveDe(o))] || null;
        const lectores = (c && c.popularidad) || (o.comunidad && o.comunidad.anilist && o.comunidad.anilist.popularidad) || 0;
        for (const a of o.autores){
            const clave = quienEs(a);
            if (!clave) continue;
            if (!obrasDe.has(clave)) obrasDe.set(clave, []);
            if (!obrasDe.get(clave).some(x => x.id === o.id)) obrasDe.get(clave).push({ id: o.id, numero: claveDe(o), lectores });
        }
    }
    return o => {
        const grupos = new Map();   // las mismas obras -> los autores que las comparten
        const lectura = (o && o.lectura) || {};
        const yaSalen = new Set([lectura.orden, lectura.versiones, lectura.relacionadas].flatMap(l => l || []).map(n => n && n.anilist));
        for (const a of (o && Array.isArray(o.autores)) ? o.autores : []){
            const otras = (obrasDe.get(quienEs(a)) || [])
                .filter(x => x.id !== o.id && !yaSalen.has(x.numero))
                .sort((x, y) => y.lectores - x.lectores || x.id.localeCompare(y.id))
                .slice(0, MAX_DEL_AUTOR)
                .map(x => x.id);
            if (!otras.length) continue;
            const clave = otras.join(',');
            if (!grupos.has(clave)) grupos.set(clave, { autores: [], obras: otras });
            grupos.get(clave).autores.push(a.nombre);
        }
        return [...grupos.values()];
    };
}

/* «Para ti» (Inicio): las otras obras del catálogo relacionadas con una, por su número (ver claveDe).
   h: de la misma historia (orden de lectura, su novela o su manga, e historias relacionadas), a: de los mismos autores,
   r: las que recomiendan los lectores de AniList (o MangaUpdates, en sus novelas), en su orden. La página junta estas pistas con tu
   biblioteca, en tu navegador, para recomendarte obras. Devuelve null si no hay ninguna. */
export function relacionadasDe(o, { enCatalogo, numeroDe, grupos = [], recomendaciones = [] }){
    const propio = claveDe(o);
    const solo = ids => [...new Set(ids)].filter(id => Number.isInteger(id) && id !== propio && enCatalogo.has(id));
    const lectura = (o && o.lectura) || {};
    const rel = {
        h: solo([...(lectura.orden || []), ...(lectura.versiones || []), ...(lectura.relacionadas || [])].map(n => n && n.anilist)),
        a: solo(grupos.flatMap(g => (g && g.obras) || []).map(id => numeroDe.get(id))),
        r: solo((recomendaciones || []).map(x => x && x.anilist))
    };
    const conAlgo = sinVacios(rel);
    return Object.keys(conAlgo).length ? conAlgo : null;
}

/* La lista y las fichas, sin tocar archivos.
   catalogo: obras.json; comunidad: datos/comunidad.json (puede faltar o no tener alguna obra). */
/* Colecciones del catálogo que necesitan datos de la ficha (la página no los tiene sin abrirla):
   - «Aclamadas en todas partes»: AniList, MyAnimeList, Kitsu y MangaUpdates le ponen 8,3 o más, cada
     una con al menos 50 votos (es también el sello «Aclamada en las 4 comunidades» de la ficha).
   - «Dividen opiniones»: votos muy repartidos y al menos 1 de cada 10 le pone 4 o menos (con 500
     votos o más; con datos del 12-dic-2026, 20 obras como Fairy Tail o Rent-A-Girlfriend). */
const COMUNIDADES = ['anilist', 'myanimelist', 'kitsu', 'mangaupdates'];
export const esAclamada = fuentes => COMUNIDADES.every(k => fuentes && fuentes[k] && fuentes[k].puntaje >= 83 && fuentes[k].votos >= 50);
export const divideOpiniones = d => Boolean(d && d.division === 'divididas' && d.noGusta >= 0.1 && d.votos >= 500);

/* «Va mejorando o empeorando»: el puntaje de hace un mes, más o menos (la medición del historial
   semanal más cercana a 28 días atrás, y de al menos 14), para compararlo con el de hoy.
   Devuelve [puntaje, días] o null. */
export const DIAS_EVOLUCION = 28;
export const DIAS_MINIMOS_EVOLUCION = 14;
export function puntajeDeAntes(historial, idAniList, hoy){
    const semanas = (historial && Array.isArray(historial.semanas)) ? historial.semanas : [];
    const dias = fecha => Math.round((Date.parse(hoy) - Date.parse(fecha)) / 86400000);
    const candidatas = semanas
        .filter(s => s && typeof s.fecha === 'string' && s.obras && dias(s.fecha) >= DIAS_MINIMOS_EVOLUCION)
        .map(s => ({ dias: dias(s.fecha), valor: Array.isArray(s.obras[idAniList]) ? s.obras[idAniList][1] : null }))
        .filter(s => Number.isFinite(s.valor))
        .sort((a, b) => Math.abs(a.dias - DIAS_EVOLUCION) - Math.abs(b.dias - DIAS_EVOLUCION) || a.dias - b.dias);
    return candidatas.length ? [candidatas[0].valor, candidatas[0].dias] : null;
}

/* Las novelas coreanas y chinas (datos/novelas.json, ver novelas.mjs) se juntan con las demás obras, como si
   hubieran salido de obras.json y de datos/comunidad.json, y cada una queda enlazada con sus adaptaciones y con
   las otras novelas de su historia. ids: datos/ids.json (qué novela es la original de cada manhwa o manhua, y el
   número de cada obra en MangaUpdates, para sus recomendaciones). Devuelve { catalogo, comunidad } nuevos. */
const MAX_RECOMENDADAS_NOVELA = 6;
const TEMAS_SUFICIENTES = 5, MAX_TEMAS_NOVELA = 8;
// Novelas que se parecen: comparten temas (etiquetas; pesa más el que tienen pocas) y casi los mismos géneros. No se
// mezclan las de amor con las de pura acción, ni las de romance entre chicos o entre chicas con las demás.
// novelas: [{ mu, etiquetas: [ids], generos, lectores }]. Devuelve una función: número -> los de las que más se le parecen
const PARECIDO_MINIMO = 0.3, GENEROS_EN_COMUN = 0.4;
const DE_PAREJAS = ['boys-love', 'yuri'];
export function parecidas(novelas){
    const cuantas = {};
    novelas.forEach(n => n.etiquetas.forEach(e => { cuantas[e] = (cuantas[e] || 0) + 1; }));
    const peso = e => Math.log(novelas.length / cuantas[e]) ** 2;
    const largo = new Map(novelas.map(n => [n, Math.sqrt(n.etiquetas.reduce((suma, e) => suma + peso(e), 0)) || 1]));
    const deAmor = n => n.generos.includes('romance') && !n.generos.includes('accion');
    const deAccion = n => n.generos.includes('accion') && !n.generos.includes('romance');
    const combinan = (a, b) => !(deAmor(a) && deAccion(b)) && !(deAccion(a) && deAmor(b)) && DE_PAREJAS.every(e => a.etiquetas.includes(e) === b.etiquetas.includes(e));
    const porMU = new Map(novelas.map(n => [n.mu, n]));
    return mu => {
        const n = porMU.get(mu);
        return novelas.filter(otra => otra !== n && combinan(n, otra)).map(otra => {
            const temas = n.etiquetas.filter(e => otra.etiquetas.includes(e)).reduce((suma, e) => suma + peso(e), 0) / (largo.get(n) * largo.get(otra));
            const iguales = n.generos.filter(g => otra.generos.includes(g)).length;
            const generos = iguales / (n.generos.length + otra.generos.length - iguales || 1);
            const parecido = temas && generos >= GENEROS_EN_COMUN ? temas * 0.65 + generos * 0.35 : 0;
            return { mu: otra.mu, parecido, orden: parecido + Math.log10((otra.lectores || 0) + 10) * 0.03 };
        }).filter(x => x.parecido >= PARECIDO_MINIMO).sort((x, y) => y.orden - x.orden || x.mu - y.mu).map(x => x.mu);
    };
}

export function juntarNovelas(catalogo, comunidad, novelas, ids){
    const suyas = ((novelas && novelas.obras) || []).filter(n => n && n.id && n.ids && Number.isInteger(n.ids.mu) && n.portada);
    if (!suyas.length) return { catalogo, comunidad };
    const guardados = (ids && ids.obras) || {};
    const media = Number(comunidad && comunidad.mediaCatalogo) || 75;
    const comics = ((catalogo && catalogo.obras) || []).filter(o => o && o.ids && Number.isInteger(o.ids.anilist));
    const lectoresDe = o => (o.comunidad && o.comunidad.anilist && o.comunidad.anilist.popularidad) || 0;
    const novelaDe = o => (guardados[String(o.ids.anilist)] || {}).novela;
    const estan = new Set(suyas.map(n => n.ids.mu));
    // Número de MangaUpdates -> el de aquí: las novelas de esta lista y las obras de AniList que también están ahí
    const deMU = new Map(suyas.map(n => [n.ids.mu, -n.ids.mu]));
    for (const o of comics){ const n = Number((guardados[String(o.ids.anilist)] || {}).mangaupdates); if (n && !deMU.has(n)) deMU.set(n, o.ids.anilist); }
    const adaptaciones = new Map();
    for (const o of [...comics].sort((a, b) => lectoresDe(b) - lectoresDe(a))){
        const n = novelaDe(o);
        if (estan.has(n)) adaptaciones.set(n, [...(adaptaciones.get(n) || []), o.ids.anilist]);
    }
    const conSuNovela = ((catalogo && catalogo.obras) || []).map(o => {
        const n = o && o.ids && Number.isInteger(o.ids.anilist) ? novelaDe(o) : null;
        return !estan.has(n) ? o : { ...o, lectura: { ...(o.lectura || {}), versiones: [{ anilist: -n, relacion: 'original' }, ...((o.lectura && o.lectura.versiones) || [])] } };
    });
    // Qué leer después: las que MangaUpdates relaciona con ella, las que recomiendan los lectores de su cómic (en
    // novela, si está aquí) y, para completar, las que más se le parecen
    const opinion = (comunidad && comunidad.obras) || {};
    const comicDe = new Map(comics.map(o => [o.ids.anilist, o]));
    const enNovela = anilist => { const n = comicDe.has(anilist) ? novelaDe(comicDe.get(anilist)) : null; return estan.has(n) ? -n : anilist; };
    const delComic = anilist => ((opinion[String(anilist)] || {}).recomendaciones || []).filter(r => r && comicDe.has(r.anilist)).map(r => enNovela(r.anilist));
    // Sus temas: los que votan en MangaUpdates y, si son pocos, también los de su cómic en AniList (es la misma historia)
    const temasDe = n => {
        const suyos = n.etiquetas || [];
        const delCuento = (adaptaciones.get(n.ids.mu) || []).slice(0, 1).flatMap(anilist => etiquetasAlDia((opinion[String(anilist)] || {}).etiquetas)).filter(e => !e.en && !suyos.some(x => x.id === e.id));
        return { propios: suyos.length >= TEMAS_SUFICIENTES ? suyos : [...suyos, ...delCuento.map(({ id, nombre }) => ({ id, nombre }))].slice(0, MAX_TEMAS_NOVELA), todos: [...suyos, ...delCuento].map(e => e.id) };
    };
    const temas = new Map(suyas.map(n => [n.ids.mu, temasDe(n)]));
    const seParecen = parecidas(suyas.map(n => ({ mu: n.ids.mu, etiquetas: temas.get(n.ids.mu).todos, generos: n.generos || [], lectores: n.lectores })));
    const obras = [], opiniones = {};
    for (const n of suyas){
        const versiones = (adaptaciones.get(n.ids.mu) || []).map(anilist => ({ anilist, relacion: 'adaptación' }));
        const relacionadas = (n.relacionadas || []).filter(([mu]) => estan.has(mu) && mu !== n.ids.mu).map(([mu, relacion]) => ({ anilist: -mu, relacion }));
        const yaSalen = new Set([...versiones, ...relacionadas].map(x => x.anilist));
        const terminada = n.estado === 'terminado';
        obras.push({ ...n, capitulos: terminada ? n.capitulos : null, tomos: terminada ? n.tomos : null, porCapitulos: Boolean(n.capitulos),
            lectura: versiones.length || relacionadas.length ? sinVacios({ versiones, relacionadas }) : null });
        opiniones[String(-n.ids.mu)] = {
            puntaje: combinarPuntajes(n.fuentes, media), fuentes: n.fuentes || {}, popularidad: n.lectores || null, listas: n.listas || null, etiquetas: temas.get(n.ids.mu).propios,
            capitulos: n.capitulos || n.tomos ? { ultimo: n.capitulos || null, tomos: n.tomos || null } : null,
            recomendaciones: [...new Set([...(n.recomendadas || []).map(mu => deMU.get(mu)), ...versiones.flatMap(v => delComic(v.anilist)).slice(0, 4), ...seParecen(n.ids.mu).map(mu => -mu)]
                .filter(x => x && x !== -n.ids.mu && !yaSalen.has(x)))].slice(0, MAX_RECOMENDADAS_NOVELA).map(anilist => ({ anilist })),
            revisada: n.revisada || null
        };
    }
    return { catalogo: { ...catalogo, obras: [...conSuNovela, ...obras] }, comunidad: comunidad ? { ...comunidad, obras: { ...comunidad.obras, ...opiniones } } : { obras: opiniones } };
}

/* Los nombres en español de cada obra, para encontrarla por el que uno oyó: los de AniList, los de MangaUpdates
   (comunidad.mjs los anota en datos/ids.json) y los de su otra versión, si el título original es el mismo (la novela
   se encuentra por el nombre de su manhwa, y al revés). Van antes que los demás */
const MAX_EN_ESPANOL = 6, MAX_OTROS = 10;
// Como compara el buscador de la página (normalizar, en catalogo.js): dos que quedan iguales son el mismo
const paraBuscar = t => String(t || '').normalize('NFKC').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function conNombresEnEspanol(catalogo, ids){
    const guardados = (ids && ids.obras) || {};
    const obras = (catalogo && catalogo.obras) || [];
    const porNumero = new Map(obras.filter(o => o && claveDe(o) !== null).map(o => [claveDe(o), o]));
    const suyos = o => [...(o.sinonimos || []).filter(enEspanol), ...((guardados[String(claveDe(o))] || {}).espanol || [])];
    const original = o => paraBuscar(o.titulos && o.titulos.nativo);
    return { ...catalogo, obras: obras.map(o => {
        if (!o || claveDe(o) === null) return o;
        const versiones = ((o.lectura && o.lectura.versiones) || []).map(v => porNumero.get(v.anilist)).filter(x => x && original(x) && original(x) === original(o));
        const t = o.titulos || {};
        const vistos = new Set([o.titulo, t.romaji, t.ingles, t.nativo].filter(Boolean).map(paraBuscar));
        const nuevo = nombre => { const n = paraBuscar(nombre); return Boolean(n) && !vistos.has(n) && Boolean(vistos.add(n)); };
        const enEspanolSon = [o, ...versiones].flatMap(suyos).filter(nuevo).slice(0, MAX_EN_ESPANOL);
        const sinonimos = [...enEspanolSon, ...(o.sinonimos || []).filter(nuevo).slice(0, MAX_OTROS)];
        return { ...o, sinonimos };
    }) };
}

export function armarLista(catalogo, comunidad, historial = null){
    const porNumero = (comunidad && comunidad.obras) || {};
    // «Hoy» para la evolución del puntaje: cuándo se generó la opinión de la comunidad
    const hoy = comunidad && typeof comunidad.generado === 'string' ? comunidad.generado.slice(0, 10) : null;
    const etiquetas = {};
    const obras = [];
    const nombres = new Map();      // número de la obra -> [nombre original, los otros…]
    const fichas = new Map();
    const masDelAutor = indiceDeAutores(catalogo, porNumero);
    const delCatalogo = ((catalogo && catalogo.obras) || []).filter(o => o && o.id && claveDe(o) !== null);
    const enCatalogo = new Set(delCatalogo.map(claveDe));
    const numeroDe = new Map(delCatalogo.map(o => [o.id, claveDe(o)]));
    for (const o of (catalogo && catalogo.obras) || []){
        if (!o || !o.id || !o.titulo) continue;
        const numero = claveDe(o);
        const c = porNumero[String(numero)] || null;
        const grupos = masDelAutor(o);
        const anilist = (o.comunidad && o.comunidad.anilist) || {};
        const deLaObra = etiquetasAlDia(c && c.etiquetas);
        deLaObra.forEach(e => { if (e && e.id && !etiquetas[e.id]) etiquetas[e.id] = sinVacios({ nombre: e.nombre, en: e.en ? true : null }); });
        const actividad = (c && c.actividad) || {};
        // Capítulos publicados hasta ahora (MangaUpdates, Kitsu o MangaDex), sin los imposibles
        const publicados = capitulosPlausibles(c && c.capitulos);
        const fuentes = fuentesConPuntaje(c && c.fuentes);
        // Las novelas se cuentan por tomos, salvo las que salieron en internet (las coreanas y casi todas las chinas)
        const novela = o.tipo === 'novela' && !o.porCapitulos;
        // Tomos de una novela que sigue saliendo: los publicados. AniList a veces ya cuenta los anunciados
        const tomosNovela = novela ? (o.estado !== 'terminado' && publicados && publicados.tomos) || o.tomos || (publicados && publicados.tomos) || null : null;
        const t = o.titulos || {};
        const otros = Array.isArray(o.sinonimos) ? o.sinonimos : [];
        if ((t.nativo || otros.length) && numero !== null) nombres.set(numero, [t.nativo || '', ...otros]);
        // Lo que la página necesita sin abrir la ficha (los géneros van siempre, aunque estén vacíos)
        obras.push({ ...sinVacios({
            id: o.id,
            titulo: o.titulo,
            // (el inglés, solo si no es el mismo título; el original va en la ficha y en nombres.json)
            titulos: sinVacios({ romaji: t.romaji, ingles: t.ingles === o.titulo ? null : t.ingles }),
            tipo: o.tipo,
            // De dónde es, solo en las novelas que no son japonesas: 'ko', 'zh' o 'en'
            idioma: o.idioma,
            estado: o.estado,
            inicio: o.inicio,
            // Tiene dónde leerla o comprar los tomos en español (oficial): filtro «En español» del catálogo
            es: (o.enlaces || []).some(e => e && e.idioma === 'es' && (e.tipo === 'leer' || e.tipo === 'tomos')) ? 1 : null,
            // Tiene al menos un anime ya estrenado (ver relaciones.mjs): filtro «Con anime»
            anime: o.anime && o.anime.estrenado ? 1 : null,
            // Capítulos (filtro «Extensión»): los de AniList si ya terminó; si sigue saliendo, los
            // publicados hasta ahora según MangaUpdates, Kitsu o MangaDex (lo mismo que dice la ficha).
            // Las novelas se cuentan por tomos: ahí van sus tomos (y «caps» marca las que van por capítulos)
            cap: tomosNovela || (!novela && (o.capitulos || (publicados && publicados.ultimo))) || null,
            caps: o.porCapitulos ? 1 : null,
            generos: o.generos,
            portada: typeof o.portada === 'string' && o.portada.startsWith(PORTADAS) ? o.portada.slice(PORTADAS.length) : o.portada,
            portadaGrande: o.portadaGrande,
            chica: o.chica ? 1 : null,          // su portada mide menos de lo que ocupa: se muestra enmarcada
            color: o.color,
            ids: o.ids,
            // Opinión en corto: puntaje combinado (y de qué comunidades), votos, confianza, lectores, actividad, tendencia y etiquetas
            op: sinVacios({
                puntaje: c && c.puntaje && Number.isFinite(c.puntaje.valor) ? c.puntaje.valor : (Number.isFinite(anilist.puntaje) ? anilist.puntaje : null),
                votos: c && c.puntaje ? c.puntaje.votos : null,
                confianza: c && c.puntaje ? c.puntaje.confianza : null,
                fuentes: c && c.puntaje ? Object.keys(fuentes) : null,      // de qué comunidades sale el puntaje
                lectores: (c && c.popularidad) || anilist.popularidad || null,
                // En las que no están en AniList ese número es una cuenta para ordenarlas: aquí, el de verdad y de qué sitio es
                listas: c && c.listas,
                semana: Number.isFinite(actividad.semana) ? actividad.semana : null,
                leyendo: actividad.leyendo || null,
                tendencia: c && c.tendencia && Number.isFinite(c.tendencia.lectores) ? [c.tendencia.lectores, c.tendencia.dias || 7] : null,
                etiquetas: deLaObra.map(e => e.id).filter(Boolean),
                // Colecciones del catálogo (ver esAclamada y divideOpiniones) y el puntaje de hace un mes
                acl: c && esAclamada(fuentes) ? 1 : null,
                div: c && divideOpiniones(c.distribucion) ? 1 : null,
                antes: c && c.puntaje && hoy ? puntajeDeAntes(historial, String(numero), hoy) : null
            }),
            // Su novela, o sus versiones con dibujos, si están en el catálogo (la ficha lleva de una a la otra)
            ver: ((o.lectura && o.lectura.versiones) || []).map(n => n.anilist).filter(n => enCatalogo.has(n)),
            // Pistas para «Para ti» en Inicio (ver relacionadasDe)
            rel: relacionadasDe(o, { enCatalogo, numeroDe, grupos, recomendaciones: c && c.recomendaciones })
        }), generos: Array.isArray(o.generos) ? o.generos : [] });
        // Lo que se baja al abrir la ficha
        fichas.set(o.id, sinVacios({
            id: o.id,
            nativo: t.nativo,
            autores: o.autores,
            masDelAutor: grupos,
            fin: o.fin,
            capitulos: novela ? null : o.capitulos,
            tomos: novela && o.estado !== 'terminado' && publicados && publicados.tomos ? null : o.tomos,
            enlaces: o.enlaces || [],
            // Orden de lectura (precuelas, secuelas, versiones y relacionadas) y anime, de relaciones.mjs
            lectura: o.lectura,
            anime: o.anime ? sinVacios({ obras: o.anime.obras, mas: o.anime.mas, ver: o.anime.ver, otros: o.anime.otros }) : null,
            comunidad: c ? sinVacios({
                fuentes,
                distribucion: c.distribucion,
                resenas: c.resenas,
                resumen: c.resumen,
                etiquetas: deLaObra,
                recomendaciones: c.recomendaciones,
                publicados,
                revisada: c.revisada
            }) : null
        }));
    }
    const lista = {
        esquema: 1,
        actualizado: (catalogo && catalogo.actualizado) || null,
        comunidad: comunidad ? sinVacios({ generado: comunidad.generado, fuentes: comunidad.fuentes, tono: comunidad.tono }) : null,
        portadas: PORTADAS,
        etiquetas,
        obras
    };
    return { lista, nombres, fichas };
}

// lista.json con una obra por línea: liviano y fácil de comparar entre un día y otro
export function textoLista(lista){
    const { obras, ...resto } = lista;
    const cabeza = Object.entries(resto).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)},`);
    return ['{', ...cabeza, '"obras":[', obras.map(o => JSON.stringify(o)).join(',\n'), ']}', ''].join('\n');
}

// nombres.json, también con una obra por línea: {"30002":["ベルセルク","Berserk: The Prototype"],…}
export const textoNombres = nombres => ['{', [...nombres].map(([id, lista]) => `"${id}":${JSON.stringify(lista)}`).join(',\n'), '}', ''].join('\n');

// Una ficha cambió "de verdad" si cambia algo más que lo que AniList mueve cada día
// (también si entra o sale una comunidad, aunque sus números sean de los que cambian a diario)
export function cambioDeVerdad(nueva, vieja){
    if (!vieja) return true;
    const quitar = f => JSON.stringify({ ...f, comunidad: f.comunidad ? {
        ...Object.fromEntries(Object.entries(f.comunidad).filter(([k]) => !CAMBIAN_CADA_DIA.includes(k))),
        comunidades: Object.keys(f.comunidad.fuentes || {}).sort()
    } : null });
    return quitar(nueva) !== quitar(vieja);
}

export async function escribirLista({ raiz, registro = console.log } = {}){
    const ruta = nombre => join(raiz, nombre);
    const catalogo = await leer(ruta('obras.json'), { obras: [] });
    const comunidad = await leer(ruta('datos/comunidad.json'), null);
    const historial = await leer(ruta('datos/historial.json'), null);
    const novelas = await leer(ruta('datos/novelas.json'), null);
    const ids = await leer(ruta('datos/ids.json'), null);
    const juntas = juntarNovelas(catalogo, comunidad, novelas, ids);
    const { lista, nombres, fichas } = armarLista(conNombresEnEspanol(juntas.catalogo, ids), juntas.comunidad, historial);

    await mkdir(ruta(CARPETA_FICHAS), { recursive: true });
    await writeFile(ruta('datos/lista.json'), textoLista(lista));
    await writeFile(ruta('datos/nombres.json'), textoNombres(nombres));

    let escritas = 0, iguales = 0, borradas = 0;
    for (const [id, ficha] of fichas){
        const archivo = ruta(`${CARPETA_FICHAS}/${id}.json`);
        const vieja = await leer(archivo, null).catch(() => null);
        if (!cambioDeVerdad(ficha, vieja)){ iguales++; continue; }
        await writeFile(archivo, JSON.stringify(ficha) + '\n');
        escritas++;
    }
    // Las fichas de obras que ya no están en el catálogo se borran
    for (const nombre of await readdir(ruta(CARPETA_FICHAS))){
        if (!nombre.endsWith('.json') || fichas.has(nombre.slice(0, -5))) continue;
        await rm(ruta(`${CARPETA_FICHAS}/${nombre}`), { force: true });
        borradas++;
    }
    registro(`Lista: ${lista.obras.length} obras. Fichas: ${escritas} escritas, ${iguales} sin cambios${borradas ? `, ${borradas} borradas` : ''}.`);
    return { lista, escritas, iguales, borradas };
}

// node scripts/lista.mjs (y después, la página de cada obra y el mapa del sitio: scripts/paginas.mjs)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
    const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
    const { escribirPaginas } = await import('./paginas.mjs');
    escribirLista({ raiz }).then(() => escribirPaginas({ raiz })).catch(error => {
        console.error('Error:', error.message);
        process.exit(1);
    });
}
