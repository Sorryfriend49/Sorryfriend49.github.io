// Prueba de humo de Frozen Project con k6 (https://grafana.com/docs/k6/).
//
// Revisa con pocos usuarios simulados que la página en vivo responda bien: los archivos de la página,
// los datos (y que estén al día), las fichas, la página propia de cada obra y que Supabase esté
// despierto, con Google y Discord activos y sin dejar leer ninguna biblioteca sin entrar. Además mide
// cuánto baja una visita (la primera y una repetida) para calcular cuántas visitas al mes caben en el
// plan gratis de Vercel, y revisa que el navegador pueda guardar un año los archivos que se piden con su
// huella (vercel.json y scripts/versiones.mjs).
//
// OJO: Vercel solo permite pruebas de CARGA en su plan Enterprise y con permiso previo
// (https://vercel.com/kb/guide/what-s-vercel-s-policy-regarding-load-testing-deployments). Por eso,
// contra *.vercel.app esta prueba nunca usa más de 5 usuarios a la vez: es tráfico normal, como unos
// pocos lectores, no una prueba de carga.
//
// Uso:
//   k6 run pruebas-k6/humo.js                                    (la página en vivo, perfil PC)
//   k6 run -e PERFIL=celular pruebas-k6/humo.js                  (la visita como desde un celular)
//   k6 run -e BASE_URL=http://127.0.0.1:8765 pruebas-k6/humo.js  (una copia local)
// Al terminar deja resumen-k6.md y resumen-k6.json en la carpeta desde donde se corrió.

import http from 'k6/http';
import { check, group, sleep, fail } from 'k6';

const BASE = (__ENV.BASE_URL || 'https://frozen-project.vercel.app').replace(/\/+$/, '');
const HOST = BASE.replace(/^https?:\/\//, '').split('/')[0];
const EN_VERCEL = /\.vercel\.app$/i.test(HOST);
const MAX_EN_VERCEL = 5;
const USUARIOS = Math.max(1, Math.min(Number(__ENV.USUARIOS) || 3, EN_VERCEL ? MAX_EN_VERCEL : 50));
const PERFIL = __ENV.PERFIL === 'celular' ? 'celular' : 'pc';

// Lo que da el plan Hobby (gratis) de Vercel cada mes: https://vercel.com/docs/plans/hobby
const CUOTA_BYTES = 100e9;          // 100 GB de Fast Data Transfer
const CUOTA_PETICIONES = 1e6;       // 1.000.000 de peticiones

// Días que pueden pasar sin que se actualicen los datos (la tarea corre de lunes a viernes)
const DIAS_LISTA = 4;
const DIAS_POPULARES = 2;

// Lo que dura guardado en el navegador un archivo que se pide con su huella (?v=)
const UN_ANIO = 31536000;           // segundos
const UN_DIA = 86400;

// Como un navegador: pide los archivos comprimidos (brotli o gzip) y k6 los descomprime. Sin este
// encabezado k6 los baja sin comprimir y los tamaños salen inflados. Ojo: con él, una petición HEAD
// (sin cuerpo) falla al descomprimir («unexpected EOF»), por eso aquí no se usa HEAD.
const CABECERAS = {
    'User-Agent': 'FrozenProject-k6-humo/1.0 (+https://github.com/Sorryfriend49/Sorryfriend49.github.io)',
    'Accept-Encoding': 'br, gzip'
};
const conCabeceras = (extra = {}) => Object.assign({}, CABECERAS, extra);

export const options = {
    scenarios: {
        // Todo lo que tiene que funcionar, una vez
        revision: { executor: 'per-vu-iterations', vus: 1, iterations: 1, exec: 'revision', maxDuration: '3m' },
        // Una primera visita (sin caché) y luego una repetida (con caché, otro día)
        visita: { executor: 'per-vu-iterations', vus: 1, iterations: 1, exec: 'primeraVisita', maxDuration: '2m' },
        repetida: { executor: 'per-vu-iterations', vus: 1, iterations: 1, exec: 'visitaRepetida', startTime: '20s', maxDuration: '2m' },
        // Unos pocos lectores a la vez: abren el catálogo, unas fichas y la página de una obra
        usuarios: { executor: 'per-vu-iterations', vus: USUARIOS, iterations: 2, exec: 'navegar', startTime: '5s', maxDuration: '3m' }
    },
    thresholds: Object.assign({
        'checks{critico:si}': ['rate==1'],                   // lo esencial: sin excepciones
        checks: ['rate>0.98'],
        http_req_failed: ['rate<0.02'],
        'http_req_duration{tipo:pagina}': ['p(95)<1500'],
        'http_req_duration{tipo:datos}': ['p(95)<2500'],
        'http_req_duration{tipo:supabase}': ['p(95)<1500'],
        // Estas solo existen para que k6 calcule los números de cada visita (siempre se cumplen)
        'data_received{scenario:visita}': ['count>=0'],
        'data_received{scenario:repetida}': ['count>=0'],
        'http_reqs{scenario:visita}': ['count>=0'],
        'http_reqs{scenario:repetida}': ['count>=0']
    }, EN_VERCEL ? { 'checks{cache:si}': ['rate==1'] } : {}),   // un servidor local no lee vercel.json
    summaryTrendStats: ['avg', 'med', 'p(95)', 'max']
};

// ---------- Preparación: la portada, sus archivos y la conexión con Supabase ----------

// Archivos propios que pide el navegador al abrir la página (los de otros sitios, como las portadas
// de AniList o las fuentes de Google, no cuentan para Vercel)
// Todas las coincidencias de una expresión (con la bandera g)
function todas(re, texto){
    const salida = [];
    let m;
    while ((m = re.exec(texto)) !== null) salida.push(m);
    return salida;
}

function archivosDeLaPortada(html, estilos){
    const propios = [];
    const agregar = ruta => {
        if (!ruta || /^(https?:)?\/\//i.test(ruta) || ruta.startsWith('data:')) return;
        const limpia = ruta.replace(/^\.?\//, '');
        if (!propios.includes(limpia)) propios.push(limpia);
    };
    // Hojas de estilo y el primer ícono (el navegador pide uno solo)
    for (const m of todas(/<link\b[^>]*\brel="stylesheet"[^>]*>/gi, html)) agregar((m[0].match(/\bhref="([^"]+)"/i) || [])[1]);
    const icono = todas(/<link\b[^>]*\brel="icon"[^>]*>/gi, html)[0];
    if (icono) agregar((icono[0].match(/\bhref="([^"]+)"/i) || [])[1]);
    for (const m of todas(/<script\b[^>]*\bsrc="([^"]+)"/gi, html)) agregar(m[1]);
    // El video de fondo, como al entrar a Inicio (si se entra directo a otro apartado no se baja):
    // en el celular el liviano, en el PC el grande; el AV1, que es el que eligen Chrome, Edge,
    // Firefox y Android. Y su primer cuadro, que lo pone styles.css (el WebP)
    const video = (html.match(/<video\b[\s\S]*?<\/video>/i) || [''])[0];
    const fuentes = todas(/<source\b[^>]*>/gi, video).map(m => ({
        src: (m[0].match(/\bsrc="([^"]+)"/i) || [])[1],
        movil: /max-width/i.test(m[0]),
        av1: /av01/i.test(m[0])
    }));
    const delPerfil = fuentes.filter(f => f.movil === (PERFIL === 'celular'));
    const fuente = delPerfil.find(f => f.av1) || delPerfil[0] || fuentes[0];
    const cuadros = todas(/url\("([^"]+\.webp[^"]*)"\)/gi, estilos).map(m => m[1]);
    agregar(cuadros.find(c => /fondo-movil/i.test(c) === (PERFIL === 'celular')));
    if (fuente) agregar(fuente.src);
    // Lo que el catálogo baja apenas carga
    agregar('datos/lista.json');
    agregar('datos/populares.json');
    return propios;
}

export function setup(){
    const portada = http.get(`${BASE}/`, { headers: conCabeceras(), tags: { tipo: 'pagina' } });
    if (portada.status !== 200) fail(`La portada respondió ${portada.status}: la página no está en línea`);
    const html = portada.body;
    const hoja = (html.match(/\bhref="(styles\.css[^"]*)"/i) || [])[1] || 'styles.css';
    const estilos = http.get(`${BASE}/${hoja}`, { headers: conCabeceras(), tags: { tipo: 'preparacion' } }).body || '';
    const archivos = archivosDeLaPortada(html, estilos);

    // Supabase: la dirección y la clave pública salen de cuenta.js (la misma que usa la página)
    const rutaCuenta = archivos.find(a => /^cuenta\.js/.test(a)) || 'cuenta.js';
    const cuenta = http.get(`${BASE}/${rutaCuenta}`, { headers: conCabeceras(), tags: { tipo: 'pagina' } }).body || '';
    const url = (cuenta.match(/SUPABASE_URL\s*=\s*'([^']+)'/) || [])[1];
    const clave = (cuenta.match(/SUPABASE_CLAVE\s*=\s*'([^']+)'/) || [])[1];
    if (clave && !/^sb_publishable_/.test(clave)) fail('La clave de Supabase de cuenta.js no es la pública (sb_publishable_…): nunca debe ir otra en la página');

    // Las obras, para elegir fichas y páginas al azar
    const lista = http.get(`${BASE}/datos/lista.json`, { headers: conCabeceras(), tags: { tipo: 'datos' } });
    let ids = [];
    try { ids = lista.json('obras').map(o => o.id); } catch (e) { ids = []; }

    // Para la visita repetida: lo que el navegador guarda de cada archivo tras su primera visita, o sea
    // su marca (ETag) y cuánto lo puede usar sin volver a preguntar (se baja todo una vez aquí; no
    // cuenta en los números de las visitas)
    const guardados = { '': { marca: portada.headers.Etag || portada.headers.ETag || '', segundos: 0 } };
    const previas = http.batch(archivos.map(a => ['GET', `${BASE}/${a}`, null, { headers: conCabeceras(), tags: { tipo: 'preparacion' } }]));
    previas.forEach((r, i) => {
        guardados[archivos[i]] = { marca: r.headers.Etag || r.headers.ETag || '', segundos: segundosGuardado(r) };
    });
    return { archivos, guardados, ids, supabase: url && clave ? { url, clave } : null };
}

// Cuántos segundos puede usarse una respuesta guardada sin volver a preguntar (Cache-Control: max-age)
function segundosGuardado(r){
    return Number((String(r.headers['Cache-Control'] || '').match(/max-age=(\d+)/) || [])[1] || 0);
}

const alAzar = (lista, n) => {
    const copia = lista.slice();
    for (let i = copia.length - 1; i > 0; i--){
        const j = Math.floor(Math.random() * (i + 1));
        [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia.slice(0, n);
};
const diasDesde = fecha => (Date.now() - Date.parse(fecha)) / 864e5;
const critico = { critico: 'si' };

// ---------- 1. Revisión completa (1 usuario, una vez) ----------
export function revision(datos){
    group('Archivos de la página', () => {
        const portada = http.get(`${BASE}/`, { headers: conCabeceras(), tags: { tipo: 'pagina' } });
        check(portada, {
            'portada: responde 200': r => r.status === 200,
            'portada: trae el catálogo (catalogo.js)': r => /catalogo\.js\?v=[\w.-]+/.test(r.body || '')
        }, critico);
        const pedidos = datos.archivos.filter(a => /\.(css|js)(\?|$)/.test(a))
            .map(a => ['GET', `${BASE}/${a}`, null, { headers: conCabeceras(), tags: { tipo: 'pagina' } }]);
        http.batch(pedidos).forEach((r, i) => {
            check(r, { [`${pedidos[i][1].replace(BASE + '/', '')}: responde 200 y no está vacío`]: x => x.status === 200 && (x.body || '').length > 100 }, critico);
        });
        for (const ruta of ['terminos.html', 'privacidad.html', 'robots.txt', 'sitemap.xml']){
            const r = http.get(`${BASE}/${ruta}`, { headers: conCabeceras(), tags: { tipo: 'pagina' } });
            check(r, { [`${ruta}: responde 200`]: x => x.status === 200 });
            if (ruta === 'sitemap.xml') check(r, { 'sitemap.xml: tiene las páginas de las obras': x => ((x.body || '').match(/\/obra\//g) || []).length >= 100 });
        }
        const noExiste = http.get(`${BASE}/obra/esta-obra-no-existe-k6/`, {
            headers: conCabeceras(), tags: { tipo: 'pagina' }, responseCallback: http.expectedStatuses(404)
        });
        check(noExiste, { 'una dirección que no existe da 404 con la página de «no encontrada»': r => r.status === 404 && /no encontrada/i.test(r.body || '') });
    });

    // Lo que se pide con su huella se guarda un año; la portada y los datos se revisan en cada visita. Y
    // una versión que no es la publicada no se guarda (así nadie se queda con un archivo viejo)
    if (EN_VERCEL) group('Caché del navegador', () => {
        const cache = { cache: 'si' };
        for (const a of datos.archivos.filter(x => /[?&]v=/.test(x))){
            check(datos.guardados[a], { [`${a.split('?')[0]}: el navegador lo guarda un año`]: g => g.segundos >= UN_ANIO }, cache);
        }
        for (const ruta of ['', 'datos/lista.json', 'datos/populares.json', 'styles.css?v=otra', 'catalogo.js']){
            const r = http.get(`${BASE}/${ruta}`, { headers: conCabeceras(), tags: { tipo: 'pagina' } });
            check(r, { [`/${ruta}: se revisa en cada visita`]: x => x.status === 200 && segundosGuardado(x) === 0 }, cache);
        }
    });

    group('Datos', () => {
        const lista = http.get(`${BASE}/datos/lista.json`, { headers: conCabeceras(), tags: { tipo: 'datos' } });
        let obras = [];
        let actualizado = null;
        try { obras = lista.json('obras') || []; actualizado = lista.json('actualizado'); } catch (e) { obras = []; }
        check(lista, {
            'lista.json: responde 200 y es JSON válido': r => r.status === 200 && obras.length > 0,
            'lista.json: tiene más de 100 obras, todas con id, título y portada': () => obras.length > 100 && obras.every(o => o.id && o.titulo && o.portada)
        }, critico);
        check(lista, { [`lista.json: actualizada hace menos de ${DIAS_LISTA} días`]: () => actualizado && diasDesde(actualizado) < DIAS_LISTA });

        const populares = http.get(`${BASE}/datos/populares.json`, { headers: conCabeceras(), tags: { tipo: 'datos' } });
        let generado = null;
        try { generado = populares.json('generado') || populares.json('actualizado'); } catch (e) { generado = null; }
        check(populares, {
            'populares.json: responde 200 y es JSON válido': r => r.status === 200 && Boolean(generado),
            [`populares.json: actualizado hace menos de ${DIAS_POPULARES} días`]: () => generado && diasDesde(generado) < DIAS_POPULARES
        });
    });

    group('Fichas y páginas de obra', () => {
        const elegidas = ['berserk', ...alAzar(datos.ids.filter(id => id !== 'berserk'), 5)];
        const fichas = http.batch(elegidas.map(id => ['GET', `${BASE}/datos/fichas/${id}.json`, null, { headers: conCabeceras(), tags: { tipo: 'datos' } }]));
        fichas.forEach((r, i) => {
            let id = null;
            try { id = r.json('id'); } catch (e) { id = null; }
            check(r, { 'ficha: responde 200 y es la obra pedida': x => x.status === 200 && id === elegidas[i] }, critico);
        });
        for (const id of elegidas.slice(0, 4)){
            const r = http.get(`${BASE}/obra/${id}/`, { headers: conCabeceras(), tags: { tipo: 'pagina' } });
            check(r, { 'página de la obra: responde 200 y es la suya': x => x.status === 200 && (x.body || '').includes(`/obra/${id}/`) });
        }
    });

    group('Supabase', () => {
        const s = datos.supabase;
        check(s, { 'cuenta.js: tiene la dirección y la clave pública de Supabase': x => Boolean(x) }, critico);
        if (!s) return;
        const cab = conCabeceras({ apikey: s.clave });
        const salud = http.get(`${s.url}/auth/v1/health`, { headers: cab, tags: { tipo: 'supabase' } });
        check(salud, { 'Supabase: despierto (no pausado)': r => r.status === 200 }, critico);
        const ajustes = http.get(`${s.url}/auth/v1/settings`, { headers: cab, tags: { tipo: 'supabase' } });
        let externos = {};
        try { externos = ajustes.json('external') || {}; } catch (e) { externos = {}; }
        check(ajustes, {
            'Supabase: entrar con Google está activo': () => externos.google === true,
            'Supabase: entrar con Discord está activo': () => externos.discord === true
        }, critico);
        // Sin entrar no se puede leer la biblioteca de nadie (debe negarlo o no traer nada)
        const ajena = http.get(`${s.url}/rest/v1/biblioteca?select=obra&limit=5`, {
            headers: cab, tags: { tipo: 'supabase' }, responseCallback: http.expectedStatuses(200, 401, 403)
        });
        check(ajena, { 'Supabase: sin entrar no se lee ninguna biblioteca': r => r.status === 401 || r.status === 403 || (r.status === 200 && (r.body || '').trim() === '[]') }, critico);
    });
}

// ---------- 2. Una visita como la de un lector ----------
function pedirArchivos(archivos, extra){
    const pedidos = [['GET', `${BASE}/`, null, { headers: conCabeceras(extra('')), tags: { tipo: 'pagina' } }]]
        .concat(archivos.map(a => ['GET', `${BASE}/${a}`, null, {
            headers: conCabeceras(extra(a)),
            tags: { tipo: /^datos\//.test(a) ? 'datos' : 'pagina' },
            responseCallback: http.expectedStatuses({ min: 200, max: 299 }, 304)
        }]));
    return http.batch(pedidos);
}

export function primeraVisita(datos){
    const respuestas = pedirArchivos(datos.archivos, () => ({}));
    respuestas.forEach(r => check(r, { 'primera visita: todo responde 200': x => x.status === 200 }));
}

// Al volver otro día, el navegador ni pregunta por lo que todavía puede usar guardado. Por lo demás
// pregunta si cambió (si no, la respuesta no trae nada: 304). Los datos (lista.json y populares.json)
// sí cambian a diario, así que se bajan de nuevo.
export function visitaRepetida(datos){
    const porPedir = datos.archivos.filter(a => datos.guardados[a].segundos <= UN_DIA);
    const respuestas = pedirArchivos(porPedir, a => (datos.guardados[a].marca && !/^datos\//.test(a) ? { 'If-None-Match': datos.guardados[a].marca } : {}));
    respuestas.forEach(r => check(r, { 'visita repetida: responde 200 o 304 (sin cambios)': x => x.status === 200 || x.status === 304 }));
}

// ---------- 3. Pocos lectores a la vez ----------
export function navegar(datos){
    group('Lector', () => {
        const portada = http.get(`${BASE}/`, { headers: conCabeceras(), tags: { tipo: 'pagina' } });
        check(portada, { 'lector: abre la portada': r => r.status === 200 });
        const lista = http.get(`${BASE}/datos/lista.json`, { headers: conCabeceras(), tags: { tipo: 'datos' } });
        check(lista, { 'lector: carga el catálogo': r => r.status === 200 });
        sleep(1 + Math.random() * 2);
        for (const id of alAzar(datos.ids, 3)){
            const ficha = http.get(`${BASE}/datos/fichas/${id}.json`, { headers: conCabeceras(), tags: { tipo: 'datos' } });
            check(ficha, { 'lector: abre una ficha': r => r.status === 200 });
            sleep(1 + Math.random() * 2);
        }
        const id = alAzar(datos.ids, 1)[0];
        const pagina = http.get(`${BASE}/obra/${id}/`, { headers: conCabeceras(), tags: { tipo: 'pagina' } });
        check(pagina, { 'lector: abre la página de una obra': r => r.status === 200 });
    });
}

// ---------- Resumen en español ----------
const valores = (data, nombre) => ((data.metrics[nombre] || {}).values) || {};
const ms = v => (typeof v === 'number' ? `${Math.round(v)} ms` : '—');
const kb = b => (b >= 1e6 ? `${(b / 1e6).toFixed(2)} MB` : `${Math.round(b / 1e3)} KB`);
const miles = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function chequeos(grupo, salida = []){
    if (!grupo) return salida;
    for (const c of grupo.checks || []) salida.push(c);
    for (const g of grupo.groups || []) chequeos(g, salida);
    return salida;
}

export function handleSummary(data){
    const umbrales = Object.keys(data.metrics).reduce((lista, nombre) => lista.concat(
        Object.keys(data.metrics[nombre].thresholds || {}).map(regla => ({ nombre, regla, ok: data.metrics[nombre].thresholds[regla].ok }))), []);
    const fallidos = umbrales.filter(u => !u.ok);
    const malos = chequeos(data.root_group).filter(c => c.fails > 0);
    const bien = fallidos.length === 0;

    const primera = { bytes: valores(data, 'data_received{scenario:visita}').count || 0, peticiones: valores(data, 'http_reqs{scenario:visita}').count || 0 };
    const repetida = { bytes: valores(data, 'data_received{scenario:repetida}').count || 0, peticiones: valores(data, 'http_reqs{scenario:repetida}').count || 0 };
    const caben = v => (v.bytes && v.peticiones ? Math.min(CUOTA_BYTES / v.bytes, CUOTA_PETICIONES / v.peticiones) : 0);
    const limite = v => (v.bytes && v.peticiones ? (CUOTA_BYTES / v.bytes < CUOTA_PETICIONES / v.peticiones ? 'los 100 GB' : 'el millón de peticiones') : '');
    const tiempos = ['pagina', 'datos', 'supabase'].map(t => ({ tipo: t, v: valores(data, `http_req_duration{tipo:${t}}`) }));
    const nombresTipo = { pagina: 'Páginas y archivos', datos: 'Datos y fichas', supabase: 'Supabase' };
    const chk = valores(data, 'checks');

    const lineas = [
        `## Prueba de humo de Frozen Project ${bien ? '✅' : '❌'}`,
        '',
        `${BASE} · perfil ${PERFIL} · hasta ${USUARIOS} lectores a la vez · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
        '',
        `**Revisiones:** ${chk.passes || 0} bien, ${chk.fails || 0} mal.`,
        ...(malos.length ? ['', '**Lo que falló:**', ...malos.map(c => `- ${c.name} (${c.fails} de ${c.passes + c.fails})`)] : []),
        ...(fallidos.length ? ['', '**Límites que no se cumplieron:**', ...fallidos.map(u => `- \`${u.nombre}\`: ${u.regla}`)] : []),
        '',
        '| Qué | Mediana | p95 | Máximo |',
        '|---|---|---|---|',
        ...tiempos.map(({ tipo, v }) => `| ${nombresTipo[tipo]} | ${ms(v.med)} | ${ms(v['p(95)'])} | ${ms(v.max)} |`),
        '',
        '**Cuánto cuesta una visita en el plan gratis de Vercel** (100 GB y 1 millón de peticiones al mes):',
        '',
        `- Primera visita a Inicio (${PERFIL}, sin caché, con el video): ${kb(primera.bytes)} en ${primera.peticiones} peticiones → caben unas **${miles(caben(primera))} al mes** (lo que se acaba antes: ${limite(primera)}).`,
        `- Visita repetida (otro día, con caché): ${kb(repetida.bytes)} en ${repetida.peticiones} peticiones → caben unas **${miles(caben(repetida))} al mes** (lo que se acaba antes: ${limite(repetida)}).`,
        '- Quien entra directo a otro apartado (o pide menos movimiento o ahorro de datos) no baja el video. Cada ficha que se abre suma 1 petición de unos pocos KB. Las portadas (AniList) y las fuentes (Google) no cuentan para Vercel.'
    ];
    const md = lineas.join('\n') + '\n';
    const json = {
        ok: bien, base: BASE, perfil: PERFIL, usuarios: USUARIOS,
        revisiones: { bien: chk.passes || 0, mal: chk.fails || 0, fallaron: malos.map(c => c.name) },
        umbralesFallidos: fallidos,
        tiempos: tiempos.reduce((t, { tipo, v }) => { t[tipo] = { mediana: v.med, p95: v['p(95)'], max: v.max }; return t; }, {}),
        visitas: {
            primera: Object.assign({}, primera, { alMes: Math.round(caben(primera)) }),
            repetida: Object.assign({}, repetida, { alMes: Math.round(caben(repetida)) })
        }
    };
    return {
        stdout: '\n' + md.replace(/\*\*/g, '').replace(/`/g, '') + '\n',
        'resumen-k6.md': md,
        'resumen-k6.json': JSON.stringify(json, null, 2)
    };
}
