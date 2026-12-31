/* ===================================
   FROZEN PROJECT: lo más popular de hoy, de la semana y del mes
   Lo corre GitHub todos los días (.github/workflows/populares.yml), gratis. Es liviano:
   no usa modelos ni otras comunidades, solo la actividad diaria que AniList guarda de
   cada obra (gente que la agrega a su lista o avanza capítulos) y cuántos la tienen.
   1. Lee el catálogo (obras.json).
   2. Pide a AniList, de a varias obras por consulta, sus últimos 50 días de actividad
      (AniList da 25 días por página: se piden las dos primeras páginas).
   3. Por tipo (manga, manhwa, manhua y novela) ordena las obras por su actividad de hoy, de los
      últimos 7 días y de los últimos 30, y guarda las primeras en datos/populares.json
      junto con cuántos lectores nuevos sumaron en ese tiempo.
   4. Guarda también, de cada obra, los números del día (en "diario"): cuántos la tienen en
      su lista, su actividad de los últimos 7 días, cuántos la están leyendo y cuánto cambiaron
      sus lectores en una semana. La página los usa para ordenar por popularidad y tendencia
      con datos de hoy, aunque la opinión completa de cada obra se renueve por partes.
   5. Elige las cinco portadas del abanico de Inicio (en "vitrina"): obras aclamadas en las 4
      comunidades, otras cada lunes.
   Para probarlo en tu PC: node scripts/populares.mjs   (Node 18 o más nuevo; no necesita npm)
=================================== */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { analizarActividad } from './analisis.mjs';

const ANILIST = 'https://graphql.anilist.co';
const AGENTE = 'FrozenProject/1.0 (+https://frozen-project.vercel.app)';
const PAUSA = 2200;              // AniList hoy permite unas 30 consultas por minuto
const OBRAS_POR_CONSULTA = 8;    // 8 obras × 50 días por consulta: liviana para AniList
const PRIMERAS = 5;              // se guardan las 5 primeras de cada tipo (Inicio muestra 1 o 2)
const DIA = 86400;
export const EN_VITRINA = 5;     // portadas del abanico de Inicio
export const TIPOS = ['manga', 'manhwa', 'manhua', 'novela'];
export const PERIODOS = { hoy: 1, semana: 7, mes: 30 };

const CONSULTA = `query ($ids: [Int], $p: Int) {
    Page(page: $p, perPage: ${OBRAS_POR_CONSULTA}) { pageInfo { hasNextPage }
        media(id_in: $ids, type: MANGA) { id popularity
            dias1: trends(sort: DATE_DESC, page: 1, perPage: 25) { nodes { date trending popularity inProgress } }
            dias2: trends(sort: DATE_DESC, page: 2, perPage: 25) { nodes { date trending popularity inProgress } } } } }`;

const dormir = ms => new Promise(r => setTimeout(r, ms));

// Pide a AniList respetando la pausa; reintenta si está ocupado (429) o falla (5xx o la red)
export function crearPedido({ fetch = globalThis.fetch, esperar = dormir, registro = console.log } = {}){
    let ultima = 0;
    return async function pedir(variables, intentos = 5){
        for (let intento = 1; intento <= intentos; intento++){
            const falta = ultima + PAUSA - Date.now();
            if (falta > 0) await esperar(falta);
            ultima = Date.now();
            let r;
            try {
                r = await fetch(ANILIST, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': AGENTE },
                    body: JSON.stringify({ query: CONSULTA, variables }),
                    signal: AbortSignal.timeout(30000)
                });
            } catch (error){
                if (intento === intentos) throw error;
                await esperar(3000 * intento);
                continue;
            }
            if (r.status === 429 || r.status >= 500){
                if (intento === intentos) throw new Error(`AniList respondió ${r.status}`);
                const segundos = Number(r.headers.get('retry-after')) || 15 * intento;
                registro(`  AniList respondió ${r.status}; espero ${segundos} s`);
                await esperar(segundos * 1000);
                continue;
            }
            const datos = await r.json();
            if (!r.ok || (datos.errors && datos.errors.length)){
                throw new Error('AniList: ' + ((datos.errors || []).map(e => e.message).join('; ') || r.status));
            }
            return datos.data;
        }
    };
}

/* Actividad y lectores nuevos de una obra en cada periodo.
   nodos: [{ date (segundos, un día UTC), trending, popularity }]; ref: el último día con datos de todo el catálogo.
   Los días sin actividad no aparecen en AniList: cuentan como 0. "sinContar": el último día ya existe pero
   AniList todavía no le cuenta lectores (ver faltaContar); los nuevos salen entonces del día anterior. */
export function medir(nodos, ref, popularidadActual, { sinContar = false } = {}){
    const vistos = new Set();   // un nodo por día, por si las dos páginas de AniList se pisan
    const dias = (nodos || [])
        .filter(n => n && Number.isFinite(n.date) && n.date <= ref && !vistos.has(n.date) && vistos.add(n.date))
        .sort((a, b) => b.date - a.date);
    const conLectores = dias.filter(n => Number.isFinite(n.popularity) && n.popularity > 0 && !(sinContar && n.date === ref));
    const resultado = {};
    for (const [periodo, largo] of Object.entries(PERIODOS)){
        const actividad = dias.filter(n => n.date > ref - largo * DIA)
            .reduce((suma, n) => suma + (Number.isFinite(n.trending) && n.trending > 0 ? n.trending : 0), 0);
        // Lectores nuevos: los de hoy contra los del día más cercano al inicio del periodo
        let nuevos = null;
        const ultimo = conLectores[0];
        if (ultimo){
            const objetivo = ultimo.date - largo * DIA;
            const margen = Math.max(1, Math.round(largo * 0.15)) * DIA;
            const antes = conLectores
                .filter(n => n.date < ultimo.date && Math.abs(n.date - objetivo) <= margen)
                .sort((a, b) => Math.abs(a.date - objetivo) - Math.abs(b.date - objetivo))[0];
            if (antes) nuevos = Math.max(0, ultimo.popularity - antes.popularity);
        }
        resultado[periodo] = { actividad, nuevos };
    }
    resultado.popularidad = Number.isFinite(popularidadActual) ? popularidadActual : (conLectores[0] ? conLectores[0].popularity : 0);
    return resultado;
}

// ¿El último día repite los lectores del anterior en casi todas las obras? A ciertas horas AniList ya abrió
// el día nuevo pero no lo ha contado: sin esto, Inicio diría que nadie agregó nada hoy
export function faltaContar(listas, ref){
    let comparadas = 0, iguales = 0;
    for (const nodos of listas){
        const de = fecha => { const n = (nodos || []).find(x => x && x.date === fecha); return n && n.popularity > 0 ? n.popularity : null; };
        const hoy = de(ref), ayer = de(ref - DIA);
        if (hoy === null || ayer === null) continue;
        comparadas++;
        if (hoy === ayer) iguales++;
    }
    return comparadas >= 20 && iguales / comparadas > 0.9;
}

// Las primeras de cada tipo en cada periodo: más actividad primero; empate, más lectores nuevos y más popular
export function ordenar(obras, medidas){
    const periodos = {};
    for (const periodo of Object.keys(PERIODOS)){
        periodos[periodo] = {};
        for (const tipo of TIPOS){
            periodos[periodo][tipo] = obras
                .filter(o => o.tipo === tipo && medidas.has(o.id) && medidas.get(o.id)[periodo].actividad > 0)
                .map(o => ({ o, m: medidas.get(o.id) }))
                .sort((a, b) => (b.m[periodo].actividad - a.m[periodo].actividad)
                    || ((b.m[periodo].nuevos || 0) - (a.m[periodo].nuevos || 0))
                    || (b.m.popularidad - a.m.popularidad))
                .slice(0, PRIMERAS)
                .map(({ o, m }) => ({ id: o.id, actividad: m[periodo].actividad, nuevos: m[periodo].nuevos }));
        }
    }
    return periodos;
}

/* Los números del día de cada obra, en filas cortas para que el archivo pese poco:
   lectores (la tienen en su lista), semana (actividad de los últimos 7 días), leyendo (la están
   leyendo), cambio (cuánto cambiaron sus lectores en una semana: 0.01 = +1 %) y dias (de esa semana). */
export const CAMPOS_DIARIO = ['lectores', 'semana', 'leyendo', 'cambio', 'dias'];
export function numerosDelDia(nodosDe, medidas){
    const obras = {};
    for (const [id, { nodos, popularidad }] of nodosDe){
        const m = medidas.get(id);
        const a = analizarActividad(nodos) || {};
        // Si AniList no trae la popularidad de hoy, la del último día que la tenga
        const ultimo = (nodos || []).filter(n => n && Number.isFinite(n.popularity) && n.popularity > 0).sort((x, y) => y.date - x.date)[0];
        const lectores = Number.isFinite(popularidad) && popularidad > 0 ? popularidad : (ultimo ? ultimo.popularity : 0);
        if (!lectores) continue;
        obras[id] = [lectores, m ? m.semana.actividad : 0, a.leyendo || null,
            Number.isFinite(a.lectores) ? a.lectores : null, Number.isFinite(a.dias) ? a.dias : null];
    }
    return { campos: CAMPOS_DIARIO, obras };
}

/* Las portadas del abanico de Inicio: cinco obras aclamadas en las 4 comunidades, las mismas para todos y
   toda la semana; cambian el lunes (hora de Colombia). Se guarda cuáles ya salieron ("antes", de la más
   reciente a la más vieja): van primero las que nunca han salido y, cuando ya pasaron todas, las que
   salieron hace más tiempo. Con unas 38 aclamadas tardan más de siete semanas en repetirse. */
export function elegirVitrina({ aclamadas = [], anterior = null, ahora = new Date(), azar = Math.random } = {}){
    const enColombia = new Date(ahora.getTime() - 5 * 3600e3);
    const lunes = new Date(enColombia.getTime() - ((enColombia.getUTCDay() + 6) % 7) * DIA * 1000).toISOString().slice(0, 10);
    const lista = x => Array.isArray(x) ? x : [];
    const previas = lista(anterior && anterior.obras);
    if (previas.length === EN_VITRINA && anterior.semana === lunes) return anterior;
    const antes = [...new Set([...previas, ...lista(anterior && anterior.antes)])].filter(id => aclamadas.includes(id));
    const sinSalir = aclamadas.filter(id => !antes.includes(id)).map(id => ({ id, turno: azar() })).sort((a, b) => a.turno - b.turno).map(x => x.id);
    const obras = [...sinSalir, ...[...antes].reverse()].slice(0, EN_VITRINA);
    if (obras.length < EN_VITRINA) return anterior;      // sin aclamadas suficientes, se queda lo que había
    return { semana: lunes, obras, antes: antes.filter(id => !obras.includes(id)) };
}

// JSON legible, pero con cada fila de números en una sola línea
export const aTexto = datos => JSON.stringify(datos, null, 2)
    .replace(/\[\n\s*([^\[\]{}]*?)\n\s*\]/g, (_, dentro) => '[' + dentro.split(/,\n\s*/).join(', ') + ']') + '\n';

export async function ejecutar({ raiz, pedir = crearPedido(), registro = console.log, ahora = new Date() } = {}){
    const ruta = p => join(raiz, p);
    const catalogo = JSON.parse(await readFile(ruta('obras.json'), 'utf8'));
    const obras = (catalogo.obras || []).filter(o => o && o.id && TIPOS.includes(o.tipo) && o.ids && o.ids.anilist);
    const porAniList = new Map(obras.map(o => [Number(o.ids.anilist), o]));
    const ids = [...porAniList.keys()];
    registro(`Actividad de ${ids.length} obras en AniList…`);

    const nodosDe = new Map();   // id del catálogo → { nodos, popularidad }
    for (let i = 0; i < ids.length; i += OBRAS_POR_CONSULTA){
        const lote = ids.slice(i, i + OBRAS_POR_CONSULTA);
        const data = await pedir({ ids: lote, p: 1 });
        for (const m of (data.Page && data.Page.media) || []){
            const o = porAniList.get(m.id);
            const nodos = [...((m.dias1 && m.dias1.nodes) || []), ...((m.dias2 && m.dias2.nodes) || [])];
            if (o) nodosDe.set(o.id, { nodos, popularidad: m.popularity });
        }
    }

    // El último día con datos (el "hoy" de AniList, en hora UTC)
    let ref = 0;
    nodosDe.forEach(({ nodos }) => nodos.forEach(n => { if (Number.isFinite(n.date) && n.date > ref) ref = n.date; }));
    if (!ref) throw new Error('AniList no devolvió actividad para ninguna obra.');

    const medidas = new Map();
    const sinContar = faltaContar([...nodosDe.values()].map(v => v.nodos), ref);
    if (sinContar) registro('  AniList todavía no cuenta los lectores del último día: los nuevos son los del anterior.');
    nodosDe.forEach((v, id) => medidas.set(id, medir(v.nodos, ref, v.popularidad, { sinContar })));
    const periodos = ordenar(obras, medidas);

    // Las aclamadas las marca lista.mjs. Si uno de los dos archivos falta o está dañado, lo demás sigue igual
    const leer = async nombre => { try { return JSON.parse(await readFile(ruta(nombre), 'utf8')); } catch (error){ return null; } };
    const [lista, previo] = await Promise.all([leer('datos/lista.json'), leer('datos/populares.json')]);
    const aclamadas = ((lista && lista.obras) || []).filter(o => o && o.op && o.op.acl === 1).map(o => o.id);
    const vitrina = elegirVitrina({ aclamadas, anterior: (previo && previo.vitrina) || null, ahora });

    const salida = {
        actualizado: ahora.toISOString(),
        dia: new Date(ref * 1000).toISOString().slice(0, 10),
        metodo: 'Actividad diaria de AniList (gente que agrega la obra o avanza capítulos) en el último día, los últimos 7 días y los últimos 30 días.',
        periodos,
        ...(vitrina ? { vitrina } : {}),
        diario: numerosDelDia(nodosDe, medidas)
    };
    await mkdir(ruta('datos'), { recursive: true });
    await writeFile(ruta('datos/populares.json'), aTexto(salida));
    const resumen = Object.entries(periodos).map(([p, t]) => `${p}: ${TIPOS.map(x => t[x][0] ? t[x][0].id : '—').join(', ')}`).join(' | ');
    registro(`Listo (${salida.dia}). ${resumen}${vitrina ? ` | vitrina del ${vitrina.semana}: ${vitrina.obras.join(', ')}` : ''}`);
    return salida;
}

// Si se ejecuta directamente (node scripts/populares.mjs), corre sobre el repositorio
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
    const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
    ejecutar({ raiz }).catch(error => {
        console.error('Error:', error.message);
        process.exit(1);
    });
}
