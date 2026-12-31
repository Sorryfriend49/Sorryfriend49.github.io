/* ===================================
   FROZEN PROJECT: la lista liviana del catálogo y una ficha por obra
   La página no baja obras.json ni datos/comunidad.json (con miles de obras serían muchos
   megas). Este programa arma, a partir de ellos:
   - datos/lista.json: lo que necesitan el catálogo, los filtros, Inicio y la biblioteca
     (títulos, portada, tipo, géneros, fecha, puntaje, lectores, etiquetas…), una obra por
     línea. Es lo único que baja la página al abrir.
   - datos/nombres.json: los otros nombres de cada obra, por su número de AniList: primero el
     original («» si no tiene) y después los demás. Son el 40 % del peso y solo hacen falta para
     buscar: se bajan al ir a hacerlo.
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
import { capitulosPlausibles, etiquetasAlDia, fuentesConPuntaje } from './analisis.mjs';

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
const nombreClave = nombre => String(nombre || '').normalize('NFKC').trim().toLowerCase();
export function indiceDeAutores(catalogo, porAniList = {}){
    const obrasDe = new Map();      // nombre en minúsculas -> [{ id, anilist, lectores }]
    for (const o of (catalogo && catalogo.obras) || []){
        if (!o || !o.id || !Array.isArray(o.autores)) continue;
        const c = porAniList[String(o.ids && o.ids.anilist)] || null;
        const lectores = (c && c.popularidad) || (o.comunidad && o.comunidad.anilist && o.comunidad.anilist.popularidad) || 0;
        for (const a of o.autores){
            const clave = nombreClave(a && a.nombre);
            if (!clave) continue;
            if (!obrasDe.has(clave)) obrasDe.set(clave, []);
            if (!obrasDe.get(clave).some(x => x.id === o.id)) obrasDe.get(clave).push({ id: o.id, anilist: o.ids && o.ids.anilist, lectores });
        }
    }
    return o => {
        const grupos = new Map();   // las mismas obras -> los autores que las comparten
        const lectura = (o && o.lectura) || {};
        const yaSalen = new Set([lectura.orden, lectura.versiones, lectura.relacionadas].flatMap(l => l || []).map(n => n && n.anilist));
        for (const a of (o && Array.isArray(o.autores)) ? o.autores : []){
            const otras = (obrasDe.get(nombreClave(a && a.nombre)) || [])
                .filter(x => x.id !== o.id && !yaSalen.has(x.anilist))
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

/* «Para ti» (Inicio): las otras obras del catálogo relacionadas con una, por su número de AniList.
   h: de la misma historia (orden de lectura, su novela o su manga, e historias relacionadas), a: de los mismos autores,
   r: las que recomiendan los lectores de AniList, en su orden. La página junta estas pistas con tu
   biblioteca, en tu navegador, para recomendarte obras. Devuelve null si no hay ninguna. */
export function relacionadasDe(o, { enCatalogo, anilistDe, grupos = [], recomendaciones = [] }){
    const propio = o && o.ids && o.ids.anilist;
    const solo = ids => [...new Set(ids)].filter(id => Number.isInteger(id) && id !== propio && enCatalogo.has(id));
    const lectura = (o && o.lectura) || {};
    const rel = {
        h: solo([...(lectura.orden || []), ...(lectura.versiones || []), ...(lectura.relacionadas || [])].map(n => n && n.anilist)),
        a: solo(grupos.flatMap(g => (g && g.obras) || []).map(id => anilistDe.get(id))),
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

export function armarLista(catalogo, comunidad, historial = null){
    const porAniList = (comunidad && comunidad.obras) || {};
    // «Hoy» para la evolución del puntaje: cuándo se generó la opinión de la comunidad
    const hoy = comunidad && typeof comunidad.generado === 'string' ? comunidad.generado.slice(0, 10) : null;
    const etiquetas = {};
    const obras = [];
    const nombres = new Map();      // número de AniList -> [nombre original, los otros…]
    const fichas = new Map();
    const masDelAutor = indiceDeAutores(catalogo, porAniList);
    const delCatalogo = ((catalogo && catalogo.obras) || []).filter(o => o && o.id && o.ids && Number.isInteger(o.ids.anilist));
    const enCatalogo = new Set(delCatalogo.map(o => o.ids.anilist));
    const anilistDe = new Map(delCatalogo.map(o => [o.id, o.ids.anilist]));
    for (const o of (catalogo && catalogo.obras) || []){
        if (!o || !o.id || !o.titulo) continue;
        const c = porAniList[String(o.ids && o.ids.anilist)] || null;
        const grupos = masDelAutor(o);
        const anilist = (o.comunidad && o.comunidad.anilist) || {};
        const deLaObra = etiquetasAlDia(c && c.etiquetas);
        deLaObra.forEach(e => { if (e && e.id && !etiquetas[e.id]) etiquetas[e.id] = sinVacios({ nombre: e.nombre, en: e.en ? true : null }); });
        const actividad = (c && c.actividad) || {};
        // Capítulos publicados hasta ahora (MangaUpdates, Kitsu o MangaDex), sin los imposibles
        const publicados = capitulosPlausibles(c && c.capitulos);
        const fuentes = fuentesConPuntaje(c && c.fuentes);
        const novela = o.tipo === 'novela';
        // Tomos de una novela que sigue saliendo: los publicados. AniList a veces ya cuenta los anunciados
        const tomosNovela = novela ? (o.estado !== 'terminado' && publicados && publicados.tomos) || o.tomos || (publicados && publicados.tomos) || null : null;
        const t = o.titulos || {};
        const otros = Array.isArray(o.sinonimos) ? o.sinonimos : [];
        if ((t.nativo || otros.length) && o.ids && Number.isInteger(o.ids.anilist)) nombres.set(o.ids.anilist, [t.nativo || '', ...otros]);
        // Lo que la página necesita sin abrir la ficha (los géneros van siempre, aunque estén vacíos)
        obras.push({ ...sinVacios({
            id: o.id,
            titulo: o.titulo,
            // (el inglés, solo si no es el mismo título; el original va en la ficha y en nombres.json)
            titulos: sinVacios({ romaji: t.romaji, ingles: t.ingles === o.titulo ? null : t.ingles }),
            tipo: o.tipo,
            estado: o.estado,
            inicio: o.inicio,
            // Tiene dónde leerla o comprar los tomos en español (oficial): filtro «En español» del catálogo
            es: (o.enlaces || []).some(e => e && e.idioma === 'es' && (e.tipo === 'leer' || e.tipo === 'tomos')) ? 1 : null,
            // Tiene al menos un anime ya estrenado (ver relaciones.mjs): filtro «Con anime»
            anime: o.anime && o.anime.estrenado ? 1 : null,
            // Capítulos (filtro «Extensión»): los de AniList si ya terminó; si sigue saliendo, los
            // publicados hasta ahora según MangaUpdates, Kitsu o MangaDex (lo mismo que dice la ficha).
            // Las novelas se cuentan por tomos: ahí van sus tomos
            cap: tomosNovela || (!novela && (o.capitulos || (publicados && publicados.ultimo))) || null,
            generos: o.generos,
            portada: typeof o.portada === 'string' && o.portada.startsWith(PORTADAS) ? o.portada.slice(PORTADAS.length) : o.portada,
            portadaGrande: o.portadaGrande,
            color: o.color,
            ids: o.ids,
            // Opinión en corto: puntaje combinado (y de qué comunidades), votos, confianza, lectores, actividad, tendencia y etiquetas
            op: sinVacios({
                puntaje: c && c.puntaje && Number.isFinite(c.puntaje.valor) ? c.puntaje.valor : (Number.isFinite(anilist.puntaje) ? anilist.puntaje : null),
                votos: c && c.puntaje ? c.puntaje.votos : null,
                confianza: c && c.puntaje ? c.puntaje.confianza : null,
                fuentes: c && c.puntaje ? Object.keys(fuentes) : null,      // de qué comunidades sale el puntaje
                lectores: (c && c.popularidad) || anilist.popularidad || null,
                semana: Number.isFinite(actividad.semana) ? actividad.semana : null,
                leyendo: actividad.leyendo || null,
                tendencia: c && c.tendencia && Number.isFinite(c.tendencia.lectores) ? [c.tendencia.lectores, c.tendencia.dias || 7] : null,
                etiquetas: deLaObra.map(e => e.id).filter(Boolean),
                // Colecciones del catálogo (ver esAclamada y divideOpiniones) y el puntaje de hace un mes
                acl: c && esAclamada(fuentes) ? 1 : null,
                div: c && divideOpiniones(c.distribucion) ? 1 : null,
                antes: c && c.puntaje && hoy ? puntajeDeAntes(historial, String(o.ids.anilist), hoy) : null
            }),
            // Su novela, o sus versiones con dibujos, si están en el catálogo (la ficha lleva de una a la otra)
            ver: ((o.lectura && o.lectura.versiones) || []).map(n => n.anilist).filter(n => enCatalogo.has(n)),
            // Pistas para «Para ti» en Inicio (ver relacionadasDe)
            rel: relacionadasDe(o, { enCatalogo, anilistDe, grupos, recomendaciones: c && c.recomendaciones })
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
    const { lista, nombres, fichas } = armarLista(catalogo, comunidad, historial);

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
