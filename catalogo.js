/* ===================================
   FROZEN PROJECT: catálogo de obras
   Lee datos/lista.json (la lista liviana del catálogo, ver scripts/lista.mjs), arma los
   filtros por tipo y género, ordena por popularidad, puntaje o fecha de salida, y abre la
   ficha de cada obra: lo que no viene en la lista (dónde leer, la opinión completa, el
   resumen y las recomendaciones) se baja al abrirla, de datos/fichas/<id>.json. Los filtros viven en la dirección de la página, por ejemplo
   #catalogo?q=frieren&tipo=manga&generos=accion,fantasia&orden=fecha-desc
   así un enlace compartido abre el catálogo tal como lo dejaste. El buscador (q)
   encuentra cada obra por cualquiera de sus nombres: en español, inglés, romaji,
   su idioma original o sus otros títulos, sin importar tildes ni mayúsculas.
   También pinta "Mi biblioteca" (#biblioteca?ver=leyendo) y los botones de la
   ficha para guardar cada obra con su etiqueta; los datos los guarda biblioteca.js.
=================================== */
(() => {
    const GENEROS = {
        'accion': 'Acción', 'aventura': 'Aventura', 'ciencia-ficcion': 'Ciencia ficción',
        'comedia': 'Comedia', 'chicas-magicas': 'Chicas mágicas', 'deportes': 'Deportes',
        'drama': 'Drama', 'fantasia': 'Fantasía', 'mecha': 'Mecha', 'misterio': 'Misterio',
        'musica': 'Música', 'psicologico': 'Psicológico', 'recuentos-de-la-vida': 'Recuentos de la vida',
        'romance': 'Romance', 'sobrenatural': 'Sobrenatural', 'suspenso': 'Suspenso', 'terror': 'Terror'
    };
    const TIPOS = { manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua' };
    const ESTADOS = {
        'terminado': 'Terminada', 'en-publicacion': 'En publicación', 'pausado': 'En pausa',
        'cancelado': 'Cancelada', 'proximamente': 'Por estrenar'
    };
    const IDIOMAS = { es: 'español', en: 'inglés', ja: 'japonés', ko: 'coreano', zh: 'chino' };
    // Filtro «estado de la obra» del catálogo (?estado=…)
    const PUBLICACION = { 'en-publicacion': 'En publicación', 'terminado': 'Terminadas' };
    // Filtro «Salió» (?anio=…): desde ese año, o antes de 2000
    const ANIOS = { '': 'Cualquier año', '2024': 'Desde 2024', '2020': 'Desde 2020', '2015': 'Desde 2015', '2010': 'Desde 2010', '2000': 'Desde 2000', 'antes-2000': 'Antes de 2000' };
    // Filtro «Extensión» (?largo=…), por capítulos: los de AniList si ya terminó; si sigue saliendo, los publicados hasta ahora
    const LARGOS = { '': 'Cualquier extensión', 'cortas': 'Cortas: menos de 60 cap.', 'medianas': 'Medianas: de 60 a 150 cap.', 'largas': 'Largas: más de 150 cap.' };
    // Colecciones temáticas (?col=…): un atajo a un grupo de obras con algo en común. Las aclamadas y
    // las que dividen opiniones las marca scripts/lista.mjs (necesitan datos de la ficha); las demás
    // se calculan aquí. Una colección con menos de MIN_COLECCION obras no se muestra.
    const COLECCIONES = {
        'aclamadas': { nombre: 'Aclamadas en todas partes', ayuda: 'AniList, MyAnimeList, Kitsu y MangaUpdates le ponen 8,3 o más.' },
        'joyas': { nombre: 'Joyas poco conocidas', ayuda: 'Muy bien valoradas (8,2 o más) y entre el tercio menos leído del catálogo.' },
        'cortas': { nombre: 'Cortas y terminadas', ayuda: 'Ya terminaron y tienen menos de 60 capítulos: para leerlas de un tirón.' },
        'divisivas': { nombre: 'Dividen opiniones', ayuda: 'Al menos 1 de cada 10 lectores le pone 4 o menos.' },
        'mejorando': { nombre: 'Van mejorando', ayuda: 'Su puntaje subió en el último mes.' }
    };
    const MIN_COLECCION = 3;
    // Dónde leer, por grupos: primero en español, luego en inglés, los tomos y al final el idioma original
    const GRUPOS_LECTURA = [
        { titulo: 'En español', cumple: e => e.tipo === 'leer' && e.idioma === 'es', conIdioma: false },
        { titulo: 'En inglés', cumple: e => e.tipo === 'leer' && e.idioma === 'en', conIdioma: false },
        { titulo: 'Tomos impresos y digitales', cumple: e => e.tipo === 'tomos', conIdioma: true },
        { titulo: 'En su idioma original', cumple: e => e.tipo === 'original', conIdioma: true }
    ];
    const IDIOMA_ORIGINAL = { manga: 'ja', manhwa: 'ko', manhua: 'zh' };
    const NOMBRES_FUENTES = { anilist: 'AniList', kitsu: 'Kitsu', mangaupdates: 'MangaUpdates', myanimelist: 'MyAnimeList' };
    const NOMBRES_TEMAS = {
        arte: 'el arte', historia: 'la historia', personajes: 'los personajes', ritmo: 'el ritmo', final: 'el final',
        accion: 'la acción', mundo: 'el mundo y su sistema', romance: 'el romance', humor: 'el humor', emocion: 'lo emotivo'
    };
    // Frase bajo el reparto de votos: cuántos la recomiendan y si las notas coinciden o chocan
    const fraseReparto = d => {
        const base = `Al ${Math.round(d.gusta * 100)} % le gusta (le pone 7/10 o más)`;
        const noGusta = Math.round((d.noGusta || 0) * 100);
        if (d.division === 'divididas' && noGusta >= 6) return `${base}, pero un ${noGusta} % le pone 4 o menos: hay opiniones muy opuestas.`;
        if (d.division === 'divididas') return `${base}. Las notas están muy repartidas.`;
        if (d.division === 'variadas') return `${base}. Las opiniones varían un poco.`;
        return `${base}. La mayoría coincide.`;
    };
    const enumerar = lista => lista.length <= 1 ? (lista[0] || '') : lista.slice(0, -1).join(', ') + ' y ' + lista[lista.length - 1];
    const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

    // Opinión de la comunidad (la arma de lunes a viernes la tarea de GitHub, scripts/comunidad.mjs).
    // En corto viene en la lista, en o.op: puntaje combinado, votos, confianza, lectores, actividad,
    // tendencia y etiquetas. Lo demás llega con la ficha de cada obra.
    let comunidad = null;          // cuándo se generó, de qué comunidades y qué tanto acierta el tono
    const op = o => o.op || {};
    // Números del día (datos/populares.json, dos veces al día): lectores, actividad de la semana,
    // cuántos la leen y cuánto cambiaron sus lectores. Mandan sobre los de la opinión de la comunidad,
    // que de cada obra se renueva por partes (de lunes a viernes).
    let diario = new Map();
    const delDia = o => diario.get(o.id) || null;
    const popularidad = o => {
        const d = delDia(o);
        if (d && d.lectores > 0) return d.lectores;
        return op(o).lectores || 0;
    };
    const puntaje = o => Number.isFinite(op(o).puntaje) ? op(o).puntaje : null;
    const claveFecha = o => o.inicio ? (o.inicio + '-00-00').slice(0, 10) : '0000-00-00';
    // Actividad de la semana en AniList (gente que la agrega o avanza capítulos) y cuántos la leen ahora
    const actividad = o => {
        const base = { semana: op(o).semana || 0, leyendo: op(o).leyendo || null };
        const d = delDia(o);
        return d ? { ...base, semana: d.semana || 0, leyendo: d.leyendo || base.leyendo || null } : base;
    };
    // Cuánto cambiaron sus lectores en una semana (0.01 = +1 %)
    const tendenciaDe = o => {
        const d = delDia(o);
        if (d && Number.isFinite(d.cambio)) return { lectores: d.cambio, dias: Number.isFinite(d.dias) ? d.dias : 7 };
        const t = op(o).tendencia;
        return Array.isArray(t) && Number.isFinite(t[0]) ? { lectores: t[0], dias: t[1] || 7 } : null;
    };
    // Si la tarea diaria lleva más de un día y medio sin correr (y la de la comunidad sí corrió), no se usa
    function leerDiario(datos, datosComunidad){
        const d = datos && datos.diario;
        if (!d || !Array.isArray(d.campos) || !d.obras) return new Map();
        const fecha = x => Date.parse(x) || 0;
        if (datosComunidad && fecha(datosComunidad.generado) - fecha(datos.actualizado) > 36 * 3600 * 1000) return new Map();
        const col = Object.fromEntries(d.campos.map((c, i) => [c, i]));
        const valor = (fila, campo) => (campo in col && Number.isFinite(fila[col[campo]])) ? fila[col[campo]] : null;
        return new Map(Object.entries(d.obras).filter(([, f]) => Array.isArray(f)).map(([id, f]) => [id, {
            lectores: valor(f, 'lectores'), semana: valor(f, 'semana'), leyendo: valor(f, 'leyendo'),
            cambio: valor(f, 'cambio'), dias: valor(f, 'dias')
        }]));
    }
    // Etiquetas de la obra (sus nombres vienen una sola vez, al principio de la lista)
    const etiquetasDe = o => (op(o).etiquetas || []).map(id => ({ id, ...(etiquetasConocidas.get(id) || { nombre: id }) }));

    /* «Va mejorando o empeorando»: su puntaje de hace un mes, más o menos (o.op.antes = [puntaje, días],
       de scripts/lista.mjs), contra el de hoy. Cuenta como cambio si se movió al menos medio punto (de 100)
       y cambia el número que se muestra (con un decimal): así un 8,85 que pasa a 8,84 no «empeora».
       Devuelve { antes, dias, sube } (sube: 1, -1 o 0) o null si no hay con qué comparar. */
    const MIN_CAMBIO_PUNTAJE = 0.5;
    function cambioPuntaje(o){
        const antes = op(o).antes;
        const ahora = puntaje(o);
        if (ahora == null || !Array.isArray(antes) || !Number.isFinite(antes[0]) || !Number.isFinite(antes[1])) return null;
        const diferencia = ahora - antes[0];
        const seVe = textoPuntaje(ahora) !== textoPuntaje(antes[0]);
        const sube = Math.abs(diferencia) >= MIN_CAMBIO_PUNTAJE && seVe ? Math.sign(diferencia) : 0;
        return { antes: antes[0], dias: antes[1], sube };
    }
    // «Joya poco conocida» (sello de la ficha y colección): muy bien valorada, con confianza, y entre el
    // tercio menos leído del catálogo
    const esJoya = o => {
        const p = puntaje(o);
        const confianza = op(o).confianza;
        return p != null && p >= 82 && Boolean(confianza) && confianza !== 'baja' && puestoPopularidad.get(o.id) > obras.length * 2 / 3;
    };
    const cumpleColeccion = (o, col) => {
        if (!col) return true;
        if (col === 'aclamadas') return op(o).acl === 1;
        if (col === 'joyas') return esJoya(o);
        if (col === 'cortas') return o.estado === 'terminado' && Number.isFinite(o.cap) && o.cap > 0 && o.cap < 60;
        if (col === 'divisivas') return op(o).div === 1;
        if (col === 'mejorando'){ const c = cambioPuntaje(o); return Boolean(c && c.sube > 0); }
        return false;
    };

    const ORDENES = {
        'populares': (a, b) => popularidad(b) - popularidad(a),
        'valorados': (a, b) => (puntaje(b) || 0) - (puntaje(a) || 0) || popularidad(b) - popularidad(a),
        'tendencia': (a, b) => (actividad(b).semana || 0) - (actividad(a).semana || 0) || popularidad(b) - popularidad(a),
        'fecha-desc': (a, b) => claveFecha(b).localeCompare(claveFecha(a)) || popularidad(b) - popularidad(a),
        'fecha-asc': (a, b) => claveFecha(a).localeCompare(claveFecha(b)) || popularidad(b) - popularidad(a)
    };
    const ORDEN_INICIAL = 'populares';

    // ---------- Mi biblioteca ----------
    const Biblioteca = window.FrozenBiblioteca;
    const ETIQUETAS_BIB = { 'leyendo': 'Leyendo', 'por-leer': 'Por leer', 'leido': 'Leído', 'en-pausa': 'En pausa', 'abandonado': 'Abandonado' };
    // Lo que se puede ver en la biblioteca: todas, cada etiqueta o las favoritas
    const VISTAS_BIB = { 'todas': 'Todas', ...ETIQUETAS_BIB, 'favoritos': 'Favoritas' };
    const fechaCambio = x => Date.parse(x.e.cambiada) || 0;
    // Tu nota del 1 al 10, con palabras como las de MyAnimeList
    const NOTAS = { 10: 'Obra maestra', 9: 'Excelente', 8: 'Muy buena', 7: 'Buena', 6: 'Pasable', 5: 'Regular', 4: 'Mala', 3: 'Muy mala', 2: 'Horrible', 1: 'Pésima' };
    // Capítulos publicados después del tuyo, si la estás leyendo o la pausaste (o.cap: los de AniList
    // si ya terminó; si sigue saliendo, los publicados hasta ahora según MangaUpdates, Kitsu o MangaDex)
    const capitulosSinLeer = (o, e) => e && e.capitulo && (e.estado === 'leyendo' || e.estado === 'en-pausa')
        && Number.isFinite(o.cap) && o.cap > e.capitulo ? o.cap - e.capitulo : 0;
    const ORDENES_BIB = {
        'recientes': (a, b) => fechaCambio(b) - fechaCambio(a),
        'titulo': (a, b) => a.o.titulo.localeCompare(b.o.titulo, 'es'),
        'valorados': (a, b) => (puntaje(b.o) || 0) - (puntaje(a.o) || 0),
        'sin-leer': (a, b) => capitulosSinLeer(b.o, b.e) - capitulosSinLeer(a.o, a.e) || fechaCambio(b) - fechaCambio(a),
        'mi-nota': (a, b) => (b.e.nota || 0) - (a.e.nota || 0) || (puntaje(b.o) || 0) - (puntaje(a.o) || 0)
    };
    const VISTA_BIB_INICIAL = { ver: 'todas', orden: 'recientes' };
    const cumpleVista = (e, ver) => ver === 'todas' || (ver === 'favoritos' ? e.favorito : e.estado === ver);

    const formatoLectores = new Intl.NumberFormat('es', { notation: 'compact' });   // 337640 -> "338 mil"
    const formatoPuntaje = new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const formatoNumero = new Intl.NumberFormat('es');   // 1198 -> "1198"; 10500 -> "10.500"

    const $ = id => document.getElementById(id);
    const rejilla = $('rejilla');
    const conteo = $('conteo');
    const filtros = $('filtros');
    const zonaGeneros = $('zonaGeneros');
    const listaOcultar = $('listaOcultar');
    const quitarGeneros = $('quitarGeneros');
    const botonFiltros = $('botonFiltros');
    const cuentaFiltros = $('cuentaFiltros');
    const selectOrden = $('orden');
    const inputBuscar = $('buscar');
    let esperaBusqueda = 0;
    const ficha = $('ficha');
    const enlaceMenuCatalogo = document.querySelector('.nav-link[data-seccion="catalogo"]');
    const enlaceMenuBiblioteca = document.querySelector('.nav-link[data-seccion="biblioteca"]');
    const botonExplorar = document.querySelector('.inicio-texto .boton-principal');
    const rejillaBib = $('rejillaBiblioteca');
    const filtroBib = $('filtroBiblioteca');
    const ordenBib = $('ordenBiblioteca');
    const botonesFicha = $('botonesBiblioteca');

    let obras = [];
    let porId = new Map();
    let porAniList = new Map();    // ID de AniList -> obra del catálogo (para las recomendaciones)
    let etiquetasConocidas = new Map();   // id -> { nombre, en }
    let puestoPopularidad = new Map();
    let datosListos = false;
    let estado = { tipo: '', generos: [], orden: ORDEN_INICIAL, etiqueta: '', q: '', publicacion: '', anime: false, espanol: false, anio: '', largo: '', sin: [], col: '' };
    let indiceBusqueda = new Map();   // id -> nombres de la obra, ya normalizados para buscar
    let coincidencias = null;         // id -> { nivel, nombre, principal } mientras hay una búsqueda
    let tarjetas = new Map();      // id -> { li, a, datos }
    let chips = new Map();         // género -> { boton, cuenta }
    let ordenPintado = '';         // ids en pantalla, para no mover tarjetas sin necesidad
    let fichaAbierta = null;
    let ignorarCierre = false;
    let origenFicha = null;        // elemento que abrió la ficha, para devolverle el foco
    let ultimaObra = null;         // obra de la última ficha abierta (por si no hay elemento de origen)
    let volviendo = false;         // la ficha se cerró con history.back() y el navegador aún no vuelve
    let cambioPendiente = null;    // filtro tocado justo en ese momento: se aplica al terminar de volver
    let cambioPendienteBib = null; // lo mismo para los filtros de la biblioteca
    let esperaVolver = 0;
    let vistaBib = { ...VISTA_BIB_INICIAL };
    let chipsBib = new Map();      // vista -> { boton, cuenta }
    let tarjetasBib = new Map();   // id -> { li, a, marca, sinLeer, mio } (se reusan para no recargar portadas)
    let ordenPintadoBib = '';

    // ---------- Textos ----------
    function textoFecha(iso){
        if (!iso) return '';
        const [a, m, d] = iso.split('-').map(Number);
        if (!m) return String(a);
        if (!d) return `${MESES[m - 1]} de ${a}`;
        return `${d} de ${MESES[m - 1]} de ${a}`;
    }

    function textoFechaCorta(iso){
        if (!iso) return '';
        const [a, m] = iso.split('-').map(Number);
        return m ? `${MESES_CORTOS[m - 1]} ${a}` : String(a);
    }

    const textoLectores = n => `${formatoLectores.format(n)} lectores`;
    const textoPuntaje = p => formatoPuntaje.format(p / 10);
    const portadaGrande = o => o.portadaGrande || o.portada.replace('/cover/medium/', '/cover/large/');

    function crear(etiqueta, clase, texto){
        const el = document.createElement(etiqueta);
        if (clase) el.className = clase;
        if (texto != null) el.textContent = texto;
        return el;
    }

    function etiquetaTipo(tipo){
        return crear('span', 'tipo tipo-' + tipo, TIPOS[tipo]);
    }

    const ICONO_ESTRELLA = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';

    const ICONO_MAS = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

    const ICONO_CORAZON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.3C.9 8.4 2.9 4.5 6.6 4.5c2.2 0 3.7 1.2 5.4 3.2 1.7-2 3.2-3.2 5.4-3.2 3.7 0 5.7 3.9 4.2 7.2C19.5 16.4 12 21 12 21z"/></svg>';

    function datoPuntaje(o){
        const p = puntaje(o);
        if (p == null) return null;
        const span = crear('span', 'dato-puntaje');
        span.innerHTML = ICONO_ESTRELLA;
        span.append(crear('span', 'solo-lectores', 'Puntaje '), textoPuntaje(p));
        return span;
    }

    function imagenPortada(o, tamanos){
        const img = document.createElement('img');
        img.className = 'descongelar';
        img.alt = '';
        img.width = 230;
        img.height = 345;
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.sizes = tamanos;
        img.srcset = `${o.portada} 230w, ${portadaGrande(o)} 460w`;
        img.src = o.portada;
        const lista = () => img.classList.add('cargada');
        img.addEventListener('load', lista, { once: true });
        // Si la portada no carga, queda el color de la obra de fondo
        img.addEventListener('error', () => img.remove(), { once: true });
        return img;
    }

    function colorDePlaca(el, o){
        // El color principal de la portada, suave, mientras carga la imagen
        if (o.color) el.style.setProperty('--color-placa', o.color + '55');
    }

    // ---------- Buscar por nombre ----------
    // Sin tildes, mayúsculas ni signos: "Pokémon", "POKEMON" y "pokemon" son lo mismo.
    // Las letras de ancho completo (japonés) se pasan a las normales.
    const MAX_BUSQUEDA = 80;
    const normalizar = t => String(t || '').normalize('NFKC').normalize('NFD').replace(/\p{M}/gu, '')
        .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

    function construirIndiceBusqueda(){
        indiceBusqueda = new Map(obras.map(o => {
            const t = o.titulos || {};
            const vistos = new Set();
            const nombres = [o.titulo, t.ingles, t.romaji, t.nativo, ...(o.sinonimos || [])]
                .filter(Boolean)
                .map(texto => ({ texto, norm: normalizar(texto) }))
                .filter(n => n.norm && !vistos.has(n.norm) && vistos.add(n.norm));
            return [o.id, nombres];
        }));
    }

    // Qué tan bien coincide una obra con lo buscado (q ya normalizado). null si no coincide;
    // nivel 0: un nombre empieza así; 1: alguna palabra empieza así; 2: aparece en otra parte.
    // También encuentra lo escrito sin espacios ("chainsawman"). "nombre" es el nombre que mejor
    // coincidió y "principal" dice si el título que se ve en la tarjeta también coincide.
    function coincidencia(o, q){
        const palabras = q.split(' ');
        const junto = q.replace(/ /g, '');
        let mejor = null;
        let enTitulo = false;
        for (const n of indiceBusqueda.get(o.id) || []){
            let nivel = null;
            if (n.norm.startsWith(q)) nivel = 0;
            else if (palabras.every(p => n.norm.includes(p))) nivel = (' ' + n.norm).includes(' ' + palabras[0]) ? 1 : 2;
            else if (junto.length >= 3 && n.norm.replace(/ /g, '').includes(junto)) nivel = 2;
            if (nivel === null) continue;
            if (n.texto === o.titulo) enTitulo = true;
            if (!mejor || nivel < mejor.nivel) mejor = { nivel, nombre: n.texto };
        }
        if (mejor) mejor.principal = enTitulo;
        return mejor;
    }

    function calcularCoincidencias(){
        const q = normalizar(estado.q);
        coincidencias = q ? new Map(obras.map(o => [o.id, coincidencia(o, q)]).filter(([, c]) => c)) : null;
    }

    // ---------- Estado <-> dirección ----------
    function estadoDesdeParams(params){
        const tipo = Object.prototype.hasOwnProperty.call(TIPOS, params.get('tipo')) ? params.get('tipo') : '';
        const generos = [...new Set((params.get('generos') || '').split(',').filter(g => Object.prototype.hasOwnProperty.call(GENEROS, g)))];
        const orden = Object.prototype.hasOwnProperty.call(ORDENES, params.get('orden')) ? params.get('orden') : ORDEN_INICIAL;
        const etiqueta = etiquetasConocidas.has(params.get('etiqueta')) ? params.get('etiqueta') : '';
        const q = (params.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, MAX_BUSQUEDA);
        const publicacion = Object.prototype.hasOwnProperty.call(PUBLICACION, params.get('estado')) ? params.get('estado') : '';
        const anime = params.get('anime') === '1';
        const espanol = params.get('es') === '1';
        const anio = params.get('anio') && Object.prototype.hasOwnProperty.call(ANIOS, params.get('anio')) ? params.get('anio') : '';
        const largo = params.get('largo') && Object.prototype.hasOwnProperty.call(LARGOS, params.get('largo')) ? params.get('largo') : '';
        // Géneros que no quieres ver (si uno también está elegido, gana el elegido)
        const sin = [...new Set((params.get('sin') || '').split(',').filter(g => Object.prototype.hasOwnProperty.call(GENEROS, g) && !generos.includes(g)))];
        const col = params.get('col') && Object.prototype.hasOwnProperty.call(COLECCIONES, params.get('col')) ? params.get('col') : '';
        return { tipo, generos, orden, etiqueta, q, publicacion, anime, espanol, anio, largo, sin, col };
    }

    function hashCatalogo(e = estado, obra = null){
        const partes = [];
        if (e.q) partes.push('q=' + encodeURIComponent(e.q));
        if (e.col) partes.push('col=' + e.col);
        if (e.tipo) partes.push('tipo=' + e.tipo);
        if (e.generos.length) partes.push('generos=' + e.generos.join(','));
        if (e.etiqueta) partes.push('etiqueta=' + e.etiqueta);
        if (e.publicacion) partes.push('estado=' + e.publicacion);
        if (e.anime) partes.push('anime=1');
        if (e.espanol) partes.push('es=1');
        if (e.anio) partes.push('anio=' + e.anio);
        if (e.largo) partes.push('largo=' + e.largo);
        if (e.sin && e.sin.length) partes.push('sin=' + e.sin.join(','));
        if (e.orden !== ORDEN_INICIAL) partes.push('orden=' + e.orden);
        if (obra) partes.push('obra=' + encodeURIComponent(obra));
        return '#catalogo' + (partes.length ? '?' + partes.join('&') : '');
    }

    // Biblioteca: #biblioteca?ver=leyendo&orden=titulo (y &obra=... con la ficha abierta)
    function vistaDesdeParams(params){
        const ver = Object.prototype.hasOwnProperty.call(VISTAS_BIB, params.get('ver')) ? params.get('ver') : VISTA_BIB_INICIAL.ver;
        const orden = Object.prototype.hasOwnProperty.call(ORDENES_BIB, params.get('orden')) ? params.get('orden') : VISTA_BIB_INICIAL.orden;
        return { ver, orden };
    }

    function hashBiblioteca(v = vistaBib, obra = null){
        const partes = [];
        if (v.ver !== VISTA_BIB_INICIAL.ver) partes.push('ver=' + v.ver);
        if (v.orden !== VISTA_BIB_INICIAL.orden) partes.push('orden=' + v.orden);
        if (obra) partes.push('obra=' + encodeURIComponent(obra));
        return '#biblioteca' + (partes.length ? '?' + partes.join('&') : '');
    }

    // La ficha se abre encima del apartado en el que estás (catálogo o biblioteca)
    const enBiblioteca = () => Frozen.ruta().seccion === 'biblioteca';
    const hashObra = id => enBiblioteca() ? hashBiblioteca(vistaBib, id) : hashCatalogo(estado, id);
    const hashSinFicha = () => enBiblioteca() ? hashBiblioteca() : hashCatalogo();

    function cambiarVistaBib(cambios){
        if (volviendo){
            cambioPendienteBib = { ...(cambioPendienteBib || {}), ...cambios };
            return;
        }
        Frozen.navegar(hashBiblioteca({ ...vistaBib, ...cambios }), { reemplazar: true });
    }

    function cambiarEstado(cambios){
        // Si la ficha se está cerrando con Atrás, el cambio espera a que el navegador termine de volver
        if (volviendo){
            cambioPendiente = { ...(cambioPendiente || {}), ...cambios };
            return;
        }
        Frozen.navegar(hashCatalogo({ ...estado, ...cambios }), { reemplazar: true });
    }

    function volverAtras(){
        volviendo = true;
        clearTimeout(esperaVolver);
        esperaVolver = setTimeout(terminarDeVolver, 1000);   // por si el navegador no avisa
        history.back();
    }

    function terminarDeVolver(){
        if (!volviendo) return;
        volviendo = false;
        clearTimeout(esperaVolver);
        if (cambioPendiente){
            const cambios = cambioPendiente;
            cambioPendiente = null;
            cambiarEstado(cambios);
        }
        if (cambioPendienteBib){
            const cambios = cambioPendienteBib;
            cambioPendienteBib = null;
            cambiarVistaBib(cambios);
        }
    }

    // ---------- Filtrar y ordenar ----------
    const cumpleTipo = (o, tipo) => !tipo || o.tipo === tipo;
    const tieneGeneros = (o, generos) => generos.every(g => o.generos.includes(g));
    const tieneEtiqueta = (o, etiqueta) => !etiqueta || etiquetasDe(o).some(e => e.id === etiqueta);
    const cumplePublicacion = (o, publicacion) => !publicacion || o.estado === publicacion;
    const cumpleAnime = (o, anime) => !anime || o.anime === 1;         // tiene un anime ya estrenado
    const cumpleEspanol = (o, espanol) => !espanol || o.es === 1;      // edición o plataforma oficial en español
    const anioDe = o => o.inicio ? Number(o.inicio.slice(0, 4)) : null;
    const cumpleAnio = (o, anio) => {
        if (!anio) return true;
        const a = anioDe(o);
        if (!a) return false;
        return anio === 'antes-2000' ? a < 2000 : a >= Number(anio);
    };
    const cumpleLargo = (o, largo) => {
        if (!largo) return true;
        const n = o.cap;
        if (!Number.isFinite(n) || n <= 0) return false;      // sin capítulos conocidos no entra en ninguna
        return largo === 'cortas' ? n < 60 : largo === 'medianas' ? n >= 60 && n <= 150 : n > 150;
    };
    const sinGeneros = (o, sin) => !sin || !sin.length || !sin.some(g => o.generos.includes(g));
    const cumpleBusqueda = o => !coincidencias || coincidencias.has(o.id);
    // Todo lo elegido (sin = el filtro que no se cuenta, para saber cuántas quedarían si lo sumas)
    const cumpleFiltros = (o, sin = '') => cumpleBusqueda(o) && cumpleTipo(o, estado.tipo)
        && (sin === 'generos' || tieneGeneros(o, estado.generos)) && tieneEtiqueta(o, estado.etiqueta)
        && cumplePublicacion(o, estado.publicacion) && (sin === 'anime' || cumpleAnime(o, estado.anime))
        && (sin === 'espanol' || cumpleEspanol(o, estado.espanol))
        && (sin === 'anio' || cumpleAnio(o, estado.anio)) && (sin === 'largo' || cumpleLargo(o, estado.largo)) && sinGeneros(o, estado.sin)
        && (sin === 'col' || cumpleColeccion(o, estado.col));
    // Cuántos filtros de los que se pliegan en el celular hay puestos (cada género elegido u oculto cuenta uno)
    const filtrosPuestos = e => e.generos.length + e.sin.length + [e.publicacion, e.anime, e.espanol, e.anio, e.largo].filter(Boolean).length;
    // Con una búsqueda, primero las obras cuyo nombre empieza con lo escrito; después, el orden elegido
    const porRelevancia = (a, b) => coincidencias ? coincidencias.get(a.id).nivel - coincidencias.get(b.id).nivel : 0;

    function resultados(){
        return obras
            .filter(o => cumpleFiltros(o))
            .sort((a, b) => porRelevancia(a, b) || ORDENES[estado.orden](a, b) || a.titulo.localeCompare(b.titulo, 'es'));
    }

    // ---------- Construir una vez ----------
    function construirTarjetas(){
        tarjetas = new Map(obras.map(o => {
            const li = document.createElement('li');
            const a = crear('a', 'obra');
            a.dataset.obra = o.id;
            const portada = crear('div', 'obra-portada');
            colorDePlaca(portada, o);
            const marca = crear('span', 'marca-biblioteca');
            pintarMarca(marca, Biblioteca.obtener(o.id));
            portada.append(imagenPortada(o, '(max-width: 768px) 46vw, 190px'), etiquetaTipo(o.tipo), marca);
            const datos = crear('span', 'obra-datos');
            const alias = crear('span', 'obra-alias');
            alias.hidden = true;
            a.append(portada, crear('span', 'obra-titulo', o.titulo), alias, datos);
            // «+»: guardarla en tu biblioteca sin abrir su ficha (solo si todavía no está)
            const guardar = crear('button', 'guardar-rapido');
            guardar.type = 'button';
            guardar.dataset.guardar = o.id;
            guardar.title = 'Guardar en «Por leer»';
            guardar.innerHTML = ICONO_MAS;
            guardar.append(crear('span', 'solo-lectores', `Guardar ${o.titulo} en tu biblioteca, en «Por leer»`));
            guardar.hidden = Boolean(Biblioteca.obtener(o.id));
            li.className = 'tarjeta';
            li.append(a, guardar);
            return [o.id, { li, a, datos, marca, alias, guardar }];
        }));
    }

    // Marca sobre la portada si la obra está en tu biblioteca: su etiqueta y un corazón si es favorita
    function pintarMarca(marca, e){
        marca.replaceChildren();
        marca.hidden = !e;
        if (!e) return;
        marca.append(crear('span', 'solo-lectores', 'En tu biblioteca: '));
        if (e.favorito){
            const corazon = crear('span', 'marca-corazon');
            corazon.innerHTML = ICONO_CORAZON;
            corazon.append(crear('span', 'solo-lectores', e.estado ? 'favorita, ' : 'favorita'));
            marca.append(corazon);
        }
        if (e.estado) marca.append(ETIQUETAS_BIB[e.estado]);
        marca.classList.toggle('solo-corazon', !e.estado);
    }

    function construirChips(){
        const presentes = [...new Set(obras.flatMap(o => o.generos))]
            .filter(g => GENEROS[g])
            .sort((a, b) => GENEROS[a].localeCompare(GENEROS[b], 'es'));
        chips = new Map(presentes.map(g => {
            const boton = crear('button', 'chip');
            boton.type = 'button';
            boton.dataset.genero = g;
            boton.setAttribute('aria-pressed', 'false');
            const cuenta = crear('span', 'cuenta');
            boton.append(crear('span', null, GENEROS[g]), cuenta);
            return [g, { boton, cuenta }];
        }));
        zonaGeneros.replaceChildren(...[...chips.values()].map(c => c.boton), quitarGeneros);
        listaOcultar.replaceChildren(...presentes.map(g => {
            const etiqueta = crear('label', 'chip chip-ocultar');
            const casilla = document.createElement('input');
            casilla.type = 'checkbox';
            casilla.value = g;
            etiqueta.append(casilla, crear('span', null, GENEROS[g]));
            return etiqueta;
        }));
    }

    // Colecciones temáticas: una fila de botones sobre los filtros (una a la vez; tocarla otra vez la quita).
    // total: cuántas obras tiene en todo el catálogo (con menos de MIN_COLECCION no se muestra, salvo elegida)
    let botonesColeccion = new Map();   // clave -> { boton, cuenta, total }
    let colEnVista = '';                // la colección elegida la última vez que se pintó la fila
    function construirColecciones(){
        botonesColeccion = new Map(Object.entries(COLECCIONES).map(([clave, c]) => {
            const boton = crear('button', 'chip chip-coleccion');
            boton.type = 'button';
            boton.dataset.col = clave;
            boton.setAttribute('aria-pressed', 'false');
            const cuenta = crear('span', 'cuenta');
            boton.append(crear('span', null, c.nombre), cuenta);
            return [clave, { boton, cuenta, total: obras.filter(o => cumpleColeccion(o, clave)).length }];
        }));
        $('botonesColecciones').replaceChildren(...[...botonesColeccion.values()].map(b => b.boton));
    }

    function pintarColecciones(){
        const base = obras.filter(o => cumpleFiltros(o, 'col'));
        botonesColeccion.forEach(({ boton, cuenta, total }, clave) => {
            const activa = estado.col === clave;
            boton.hidden = total < MIN_COLECCION && !activa;
            boton.setAttribute('aria-pressed', String(activa));
            if (activa){
                cuenta.replaceChildren();
                boton.disabled = false;
                return;
            }
            const n = base.filter(o => cumpleColeccion(o, clave)).length;
            cuenta.replaceChildren(crear('span', 'solo-lectores', ', '), String(n), crear('span', 'solo-lectores', n === 1 ? ' obra' : ' obras'));
            boton.disabled = n === 0;
        });
        $('colecciones').hidden = ![...botonesColeccion.values()].some(b => !b.boton.hidden);
        // En el celular la fila se desliza: si la elegida quedó fuera (por ejemplo, al llegar con un
        // enlace), se desliza hasta ella (solo la fila, no la página)
        const elegida = estado.col && botonesColeccion.get(estado.col);
        if (elegida && estado.col !== colEnVista){
            const fila = $('botonesColecciones');
            const b = elegida.boton;
            if (fila.scrollWidth > fila.clientWidth && (b.offsetLeft < fila.scrollLeft || b.offsetLeft + b.offsetWidth > fila.scrollLeft + fila.clientWidth)){
                fila.scrollLeft = Math.max(0, b.offsetLeft - (parseFloat(getComputedStyle(fila).paddingLeft) || 0));
            }
        }
        colEnVista = estado.col;
        // Qué tienen en común las obras de la colección elegida
        const ayuda = $('ayudaColeccion');
        ayuda.hidden = !estado.col;
        ayuda.textContent = estado.col ? COLECCIONES[estado.col].ayuda : '';
    }

    // ---------- Pintar ----------
    function pintarFiltros(){
        pintarColecciones();
        document.querySelectorAll('#filtroTipo input').forEach(i => { i.checked = i.value === estado.tipo; });
        selectOrden.value = estado.orden;

        // El buscador muestra lo buscado, salvo mientras escribes en él
        if (document.activeElement !== inputBuscar && inputBuscar.value !== estado.q) inputBuscar.value = estado.q;

        // Cada género dice cuántas obras quedarían si lo sumas a lo que ya elegiste
        const base = obras.filter(o => cumpleFiltros(o));
        chips.forEach(({ boton, cuenta }, g) => {
            const activo = estado.generos.includes(g);
            boton.setAttribute('aria-pressed', String(activo));
            if (activo){
                cuenta.replaceChildren();
                boton.disabled = false;
            } else {
                const n = base.filter(o => o.generos.includes(g)).length;
                cuenta.replaceChildren(crear('span', 'solo-lectores', ', '), String(n), crear('span', 'solo-lectores', n === 1 ? ' obra' : ' obras'));
                boton.disabled = n === 0;
            }
        });
        // Excluir géneros: un género elegido no se puede excluir a la vez (y uno oculto queda sin obras arriba)
        listaOcultar.querySelectorAll('input').forEach(i => {
            i.checked = estado.sin.includes(i.value);
            i.disabled = estado.generos.includes(i.value);
        });
        $('cuentaOcultos').textContent = estado.sin.length ? `(${estado.sin.length})` : '';

        // Salió: cada opción dice cuántas obras quedarían
        const selectAnio = $('filtroAnio');
        selectAnio.value = estado.anio;
        const sinAnio = obras.filter(o => cumpleFiltros(o, 'anio'));
        [...selectAnio.options].forEach(op => {
            if (!op.value){ op.textContent = ANIOS['']; return; }
            const n = sinAnio.filter(o => cumpleAnio(o, op.value)).length;
            op.textContent = `${ANIOS[op.value]} (${n})`;
            op.disabled = n === 0 && op.value !== estado.anio;
        });
        // Extensión: lo mismo, por capítulos
        const selectLargo = $('filtroLargo');
        selectLargo.value = estado.largo;
        const sinLargo = obras.filter(o => cumpleFiltros(o, 'largo'));
        [...selectLargo.options].forEach(op => {
            if (!op.value){ op.textContent = LARGOS['']; return; }
            const n = sinLargo.filter(o => cumpleLargo(o, op.value)).length;
            op.textContent = `${LARGOS[op.value]} (${n})`;
            op.disabled = n === 0 && op.value !== estado.largo;
        });
        quitarGeneros.hidden = estado.generos.length === 0;
        // Celular: el botón «Filtros» dice cuántos hay puestos, aunque estén plegados
        const puestos = filtrosPuestos(estado);
        cuentaFiltros.replaceChildren(...(puestos ? [crear('span', null, `(${puestos})`), crear('span', 'solo-lectores', puestos === 1 ? ' puesto' : ' puestos')] : []));

        // Estado de la obra, «Con anime» y «En español» (estos dos dicen cuántas quedarían, como los géneros)
        document.querySelectorAll('#filtroPublicacion input').forEach(i => { i.checked = i.value === estado.publicacion; });
        const interruptor = (boton, cuenta, activo, cuantas) => {
            boton.setAttribute('aria-pressed', String(activo));
            if (activo){
                cuenta.replaceChildren();
                boton.disabled = false;
                return;
            }
            const n = cuantas();
            cuenta.replaceChildren(crear('span', 'solo-lectores', ', '), String(n), crear('span', 'solo-lectores', n === 1 ? ' obra' : ' obras'));
            boton.disabled = n === 0;
        };
        interruptor($('filtroAnime'), $('cuentaAnime'), estado.anime, () => obras.filter(o => cumpleFiltros(o, 'anime') && o.anime === 1).length);
        interruptor($('filtroEspanol'), $('cuentaEspanol'), estado.espanol, () => obras.filter(o => cumpleFiltros(o, 'espanol') && o.es === 1).length);

        const etiqueta = etiquetasConocidas.get(estado.etiqueta);
        $('filtroEtiqueta').hidden = !etiqueta;
        if (etiqueta){
            const nombre = $('nombreEtiqueta');
            nombre.textContent = etiqueta.nombre;
            if (etiqueta.en) nombre.lang = 'en'; else nombre.removeAttribute('lang');
        }
    }

    function pintarRejilla(lista){
        if (!lista.length){
            ordenPintado = '';
            rejilla.replaceChildren(estadoVacio());
            return;
        }
        lista.forEach(o => {
            const t = tarjetas.get(o.id);
            t.a.href = hashCatalogo(estado, o.id);
            const datos = [];
            if (estado.orden === 'fecha-desc' || estado.orden === 'fecha-asc') datos.push(crear('span', null, textoFechaCorta(o.inicio)));
            else datos.push(crear('span', null, o.inicio ? o.inicio.slice(0, 4) : ''));
            if (estado.orden === 'populares') datos.push(crear('span', null, textoLectores(popularidad(o))));
            else if (estado.orden === 'tendencia' && actividad(o).leyendo) datos.push(crear('span', null, `${formatoLectores.format(actividad(o).leyendo)} leyendo`));
            else { const p = datoPuntaje(o); if (p) datos.push(p); }
            t.datos.replaceChildren(...datos);
            pintarAlias(t.alias, o);
        });
        // Solo se mueven las tarjetas si cambió la lista (así no se pierde el foco ni se recargan portadas)
        const ids = lista.map(o => o.id).join('|');
        if (ids !== ordenPintado){
            rejilla.replaceChildren(...lista.map(o => tarjetas.get(o.id).li));
            ordenPintado = ids;
        }
    }

    // Si la búsqueda coincidió con otro nombre (p. ej. "Shingeki no Kyojin" para Attack on Titan), se muestra bajo el título
    function pintarAlias(alias, o){
        const c = coincidencias && coincidencias.get(o.id);
        const mostrar = Boolean(c && !c.principal);
        alias.hidden = !mostrar;
        if (!mostrar){
            alias.replaceChildren();
            return;
        }
        const nombre = crear('span', null, c.nombre);
        if (o.titulos && c.nombre === o.titulos.nativo) nombre.lang = IDIOMA_ORIGINAL[o.tipo];
        alias.replaceChildren(crear('span', 'solo-lectores', 'También llamada '), nombre);
    }

    function borrarBusqueda(){
        clearTimeout(esperaBusqueda);
        inputBuscar.value = '';
        cambiarEstado({ q: '' });
        inputBuscar.focus();
    }

    function estadoVacio(){
        const li = crear('li', 'estado-lista');
        if (estado.q){
            // ¿La búsqueda encuentra algo si se quitan el tipo, los géneros y la etiqueta?
            const sinFiltros = obras.filter(cumpleBusqueda).length;
            const boton = crear('button', 'boton-secundario', sinFiltros ? 'Buscar en todo el catálogo' : 'Borrar la búsqueda');
            boton.type = 'button';
            if (sinFiltros){
                li.append(crear('strong', null, `Hay ${sinFiltros} ${sinFiltros === 1 ? 'obra' : 'obras'} con «${estado.q}», pero no con los filtros que elegiste.`),
                    crear('span', null, 'Puedes buscar en todo el catálogo sin borrar lo que escribiste.'));
                boton.addEventListener('click', () => {
                    cambiarEstado({ tipo: '', generos: [], etiqueta: '', publicacion: '', anime: false, espanol: false, anio: '', largo: '', sin: [], col: '' });
                    $('tituloCatalogo').focus();
                });
            } else {
                li.append(crear('strong', null, `Ninguna obra se llama «${estado.q}».`),
                    crear('span', null, 'Revisa cómo está escrito o prueba con otro de sus nombres: en inglés, en romaji o en su idioma original.'));
                boton.addEventListener('click', borrarBusqueda);
            }
            li.append(document.createElement('br'), boton);
            return li;
        }
        const quien = estado.tipo ? `Ningún ${TIPOS[estado.tipo].toLowerCase()}` : 'Ninguna obra';
        // Con una colección elegida: se puede ver la colección completa (sin los demás filtros)
        if (estado.col && !obras.some(o => cumpleColeccion(o, estado.col))){
            li.append(crear('strong', null, `Por ahora ninguna obra está en «${COLECCIONES[estado.col].nombre}».`),
                crear('span', null, COLECCIONES[estado.col].ayuda));
            const todo = crear('button', 'boton-secundario', 'Ver todo el catálogo');
            todo.type = 'button';
            todo.addEventListener('click', () => {
                cambiarEstado({ col: '' });
                $('tituloCatalogo').focus();
            });
            li.append(document.createElement('br'), todo);
            return li;
        }
        if (estado.col){
            li.append(crear('strong', null, `${quien} de «${COLECCIONES[estado.col].nombre}» cumple esos filtros.`),
                crear('span', null, 'Quita algún filtro o mira la colección completa.'));
            const completa = crear('button', 'boton-secundario', 'Ver la colección completa');
            completa.type = 'button';
            completa.addEventListener('click', () => {
                cambiarEstado({ tipo: '', generos: [], etiqueta: '', publicacion: '', anime: false, espanol: false, anio: '', largo: '', sin: [] });
                $('tituloCatalogo').focus();
            });
            li.append(document.createElement('br'), completa);
            return li;
        }
        // Con el estado, «Con anime», «En español», el año, la extensión u ocultos puestos, el aviso habla de todos los filtros
        if (estado.publicacion || estado.anime || estado.espanol || estado.anio || estado.largo || estado.sin.length){
            li.append(crear('strong', null, `${quien} cumple todos esos filtros.`), crear('span', null, 'Quita alguno de los filtros de arriba o cambia el tipo.'));
            const quitar = crear('button', 'boton-secundario', 'Quitar filtros');
            quitar.type = 'button';
            quitar.addEventListener('click', () => {
                cambiarEstado({ generos: [], etiqueta: '', publicacion: '', anime: false, espanol: false, anio: '', largo: '', sin: [] });
                $('tituloCatalogo').focus();
            });
            li.append(document.createElement('br'), quitar);
            return li;
        }
        const conEtiqueta = Boolean(estado.etiqueta) && estado.generos.length === 0;
        if (conEtiqueta) li.append(crear('strong', null, `${quien} tiene esa etiqueta.`), crear('span', null, 'Quita la etiqueta o cambia el tipo.'));
        else li.append(crear('strong', null, `${quien} tiene todos esos géneros.`), crear('span', null, 'Quita algún género o cambia el tipo.'));
        const boton = crear('button', 'boton-secundario', conEtiqueta ? 'Quitar etiqueta' : 'Quitar géneros');
        boton.type = 'button';
        boton.addEventListener('click', conEtiqueta ? quitarEtiqueta : quitarTodosLosGeneros);
        li.append(document.createElement('br'), boton);
        return li;
    }

    function pintarConteo(n){
        const total = obras.length;
        conteo.textContent = n === total ? `${total} obras` : `${n} de ${total} obras`;
        $('sorprendeme').disabled = n === 0;
    }

    function pintar(){
        calcularCoincidencias();
        const lista = resultados();
        pintarFiltros();
        pintarRejilla(lista);
        pintarConteo(lista.length);
        pintarVistas();
        // El menú y el botón del Inicio vuelven al catálogo con los mismos filtros
        enlaceMenuCatalogo.href = hashCatalogo();
        botonExplorar.href = hashCatalogo();
    }

    // Quita los géneros elegidos. El botón que se usó desaparece, así que el foco
    // pasa al primer género (o al título del catálogo) en vez de perderse
    function quitarTodosLosGeneros(){
        cambiarEstado({ generos: [] });
        const activo = document.activeElement;
        if (activo && activo !== document.body && activo.isConnected && activo.offsetParent !== null) return;
        const chip = zonaGeneros.querySelector('.chip:not(:disabled)');
        if (chip && chip.offsetParent !== null) chip.focus();
        else $('tituloCatalogo').focus();
    }

    // Quita la etiqueta; como su botón desaparece, el foco pasa al título del catálogo
    function quitarEtiqueta(){
        cambiarEstado({ etiqueta: '' });
        $('tituloCatalogo').focus();
    }

    // ---------- Inicio: lo más popular de hoy, de la semana y del mes, y las recién llegadas ----------
    // Sale de datos/populares.json (scripts/populares.mjs, una tarea diaria de GitHub). Cambia sola cada
    // 9,5 s con una transición suave; se queda quieta mientras tienes el mouse o el foco encima, mientras
    // la tocas en el celular, si la pestaña está oculta o con "menos movimiento" activado en tu sistema.
    // Sin ese archivo queda como antes: lo más popular de siempre de cada tipo.
    // «Nuevas»: las obras del catálogo que salieron más recientemente (por la fecha en que empezaron
    // a publicarse), sin importar cuándo llegaron a la página.
    const PERIODOS_BASE = [
        { clave: 'hoy', boton: 'Hoy', titulo: 'Lo más popular de hoy', cuando: 'hoy' },
        { clave: 'semana', boton: 'Semana', titulo: 'Lo más popular de la semana', cuando: 'esta semana' },
        { clave: 'mes', boton: 'Mes', titulo: 'Lo más popular del mes', cuando: 'este mes' }
    ];
    const NUEVAS = { clave: 'nuevas', boton: 'Nuevas', titulo: 'Las más recientes en salir', nuevas: true };
    const CUANTAS_NUEVAS = 6;
    // «Para ti»: va primero si tienes favoritas u obras leídas o que estás leyendo (ver calcularParaTi)
    const PARA_TI = { clave: 'para-ti', boton: 'Para ti', titulo: 'Para ti, según tu biblioteca', paraTi: true };
    const CUANTAS_PARA_TI = 6;
    const MIN_PARA_TI = 3;          // con menos, la pestaña no aparece
    const POR_SEMILLA = 3;          // si tienes varias obras, como mucho 3 recomendaciones por la misma
    let PERIODOS_POP = PERIODOS_BASE;
    const INTERVALO_POP = 9500;
    const POR_TIPO_POP = 2;
    const TAMANOS_MINI = '(max-width: 1279px) 96px, 54px';
    const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
    let populares = null;
    let periodoPop = 0;
    let relojPop = 0;
    let inicioCiclo = 0;
    let restanteCiclo = INTERVALO_POP;
    let pausaUsuario = menosMovimiento.matches;
    let cambiandoPop = Promise.resolve();
    const pausasPop = new Set();
    const panelPop = $('inicioPopulares');

    async function cargarPopulares(){
        try {
            const r = await fetch('datos/populares.json', { cache: 'no-cache' });
            if (!r.ok) return null;
            const datos = await r.json();
            return datos && datos.periodos ? datos : null;
        } catch (error){
            return null;
        }
    }

    // Cuándo salió: "Salió el 12 de noviembre", "Salió en marzo de 2025" o "Salió en 2024" (según lo que diga AniList)
    function textoSalida(inicio){
        const [anio, mes, dia] = String(inicio || '').split('-').map(Number);
        if (!anio) return '';
        if (!mes) return `Salió en ${anio}`;
        if (!dia) return `Salió en ${MESES[mes - 1]} de ${anio}`;
        return anio === new Date().getFullYear() ? `Salió el ${dia} de ${MESES[mes - 1]}` : `Salió el ${dia} de ${MESES[mes - 1]} de ${anio}`;
    }
    // Las más recientes en salir (las que todavía no salen no cuentan); el mismo día, las más populares
    function recientes(){
        const d = new Date();
        const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return obras.filter(o => o.inicio && claveFecha(o) <= hoy)
            .sort((a, b) => claveFecha(b).localeCompare(claveFecha(a)) || popularidad(b) - popularidad(a))
            .slice(0, CUANTAS_NUEVAS);
    }

    /* ---------- «Para ti»: recomendaciones según tu biblioteca ----------
       Se calcula en este navegador con tus favoritas y lo que leíste o estás leyendo (nada sale de
       aquí). Suman puntos las obras de la misma historia, las del mismo autor y las que recomiendan
       los lectores de AniList (esas pistas vienen en la lista, en «rel»), y las parecidas por
       etiquetas y géneros. Pesan más las bien valoradas y las del tipo que más lees. Nunca salen
       obras que ya están en tu biblioteca, con la etiqueta que sea. */
    let recomendadasParaTi = [];
    const pesoSemilla = e => e.favorito ? 3 : e.estado === 'leido' ? 2 : e.estado === 'leyendo' ? 1.5 : 0;
    // Qué tanto se parecen dos listas (de 0 a 1): las que comparten entre todas las que tienen
    function parecido(conjunto, lista){
        if (!conjunto.size || !lista.length) return 0;
        const comunes = lista.filter(x => conjunto.has(x)).length;
        return comunes / (conjunto.size + lista.length - comunes);
    }
    function motivoParaTi({ s, por }){
        const t = s.o.titulo;
        if (por === 'historia') return `De la misma historia que ${t}`;
        if (por === 'autor') return `Del mismo autor que ${t}`;
        if (por === 'parecida') return `Parecida a ${t}`;
        return s.e.favorito ? `Porque te gustó ${t}` : s.e.estado === 'leido' ? `Porque leíste ${t}` : `Porque estás leyendo ${t}`;
    }
    function calcularParaTi(){
        if (!Biblioteca || !obras.length) return [];
        const biblioteca = Biblioteca.todas();
        const enBiblioteca = new Set(biblioteca.map(([id]) => id));
        const semillas = biblioteca.map(([id, e]) => ({ o: porId.get(id), e, peso: pesoSemilla(e) })).filter(s => s.o && s.peso > 0);
        if (!semillas.length) return [];
        const total = semillas.reduce((t, s) => t + s.peso, 0);
        const tipos = {};
        semillas.forEach(s => { tipos[s.o.tipo] = (tipos[s.o.tipo] || 0) + s.peso / total; });
        const candidatas = new Map();
        const sumar = (o, s, puntos, por) => {
            if (!o || enBiblioteca.has(o.id) || !(puntos > 0)) return;
            if (!candidatas.has(o.id)) candidatas.set(o.id, { o, puntos: 0, mejor: null });
            const c = candidatas.get(o.id);
            c.puntos += puntos;
            if (!c.mejor || puntos > c.mejor.puntos) c.mejor = { s, por, puntos };
        };
        for (const s of semillas){
            const rel = s.o.rel || {};
            (rel.h || []).forEach(id => sumar(porAniList.get(id), s, s.peso * 3, 'historia'));
            (rel.a || []).forEach(id => sumar(porAniList.get(id), s, s.peso * 1.5, 'autor'));
            (rel.r || []).forEach((id, i) => sumar(porAniList.get(id), s, s.peso * Math.max(1, 2 - i * 0.2), 'lectores'));
            const etiquetas = new Set(op(s.o).etiquetas || []);
            const generos = new Set(s.o.generos);
            for (const o of obras){
                if (o === s.o) continue;
                const p = 0.6 * parecido(etiquetas, op(o).etiquetas || []) + 0.4 * parecido(generos, o.generos);
                if (p >= 0.3) sumar(o, s, s.peso * 1.2 * p, 'parecida');
            }
        }
        const calidad = o => { const p = puntaje(o); return p == null ? 0.75 : 0.6 + 0.4 * Math.min(1, Math.max(0, (p - 60) / 25)); };
        const ordenadas = [...candidatas.values()]
            .map(c => ({ ...c, final: c.puntos * calidad(c.o) * (0.9 + 0.2 * (tipos[c.o.tipo] || 0)) }))
            .sort((a, b) => b.final - a.final || popularidad(b.o) - popularidad(a.o));
        // Que no salgan todas por la misma obra; si no alcanza, se completa con las que quedaron fuera
        const elegidas = [];
        const apartadas = [];
        const porSemilla = new Map();
        for (const c of ordenadas){
            if (elegidas.length === CUANTAS_PARA_TI) break;
            const n = porSemilla.get(c.mejor.s.o.id) || 0;
            if (semillas.length > 1 && n >= POR_SEMILLA){ apartadas.push(c); continue; }
            porSemilla.set(c.mejor.s.o.id, n + 1);
            elegidas.push(c);
        }
        elegidas.push(...apartadas.slice(0, CUANTAS_PARA_TI - elegidas.length));
        return elegidas.map(c => ({ o: c.o, motivo: motivoParaTi(c.mejor) }));
    }

    // Las obras de un periodo: 2 por tipo; si faltan, se completa con las más populares de siempre
    function elegidasPop(periodo){
        if (periodo && periodo.paraTi) return recomendadasParaTi.map(({ o, motivo }) => ({ o, nuevos: null, motivo }));
        if (periodo && periodo.nuevas) return recientes().map(o => ({ o, nuevos: null }));
        return Object.keys(TIPOS).flatMap(tipo => {
            const lista = ((populares && periodo && populares.periodos[periodo.clave] && populares.periodos[periodo.clave][tipo]) || [])
                .map(x => ({ o: porId.get(x.id), nuevos: Number.isFinite(x.nuevos) ? x.nuevos : null }))
                .filter(x => x.o)
                .slice(0, POR_TIPO_POP);
            if (lista.length < POR_TIPO_POP){
                obras.filter(o => o.tipo === tipo && !lista.some(x => x.o.id === o.id)).sort(ORDENES.populares)
                    .slice(0, POR_TIPO_POP - lista.length).forEach(o => lista.push({ o, nuevos: null }));
            }
            return lista;
        });
    }

    function itemPopular({ o, nuevos, motivo }, periodo){
        const li = document.createElement('li');
        const a = crear('a', 'mini-obra');
        a.href = hashCatalogo({ tipo: '', generos: [], orden: ORDEN_INICIAL }, o.id);
        a.dataset.obra = o.id;
        const portada = crear('span', 'mini-portada');
        colorDePlaca(portada, o);
        portada.append(imagenPortada(o, TAMANOS_MINI));
        const texto = crear('span', 'mini-texto');
        const datos = crear('span', 'mini-datos');
        if (motivo){
            // Por qué se recomienda («Porque te gustó …»); si no cabe, se lee entero al pasar el mouse
            const porQue = crear('span', 'lectores motivo', motivo);
            porQue.title = motivo;
            datos.append(etiquetaTipo(o.tipo), porQue);
            texto.append(crear('span', 'mini-titulo', o.titulo), datos);
            a.append(portada, texto);
            li.append(a);
            return li;
        }
        const cifra = periodo && periodo.nuevas ? textoSalida(o.inicio)
            : periodo && nuevos > 0
                ? `+${formatoLectores.format(nuevos)} ${nuevos === 1 ? 'lector' : 'lectores'} ${periodo.cuando}`
                : textoLectores(popularidad(o));
        datos.append(etiquetaTipo(o.tipo), crear('span', 'lectores', cifra));
        texto.append(crear('span', 'mini-titulo', o.titulo), datos);
        a.append(portada, texto);
        li.append(a);
        return li;
    }

    // Deja bajando las portadas del periodo que sigue, para que el cambio no muestre huecos
    function adelantarPortadas(periodo){
        elegidasPop(periodo).forEach(({ o }) => {
            const img = new Image();
            img.referrerPolicy = 'no-referrer';
            img.sizes = TAMANOS_MINI;
            img.srcset = `${o.portada} 230w, ${portadaGrande(o)} 460w`;
            img.src = o.portada;
        });
    }

    async function cambiarLista(items, animar){
        const lista = $('listaPopulares');
        const viejos = [...lista.children];
        if (!animar || menosMovimiento.matches || !viejos.length || typeof lista.animate !== 'function'){
            lista.replaceChildren(...items);
            return;
        }
        lista.style.minHeight = lista.offsetHeight + 'px';    // que la página no salte mientras cambia
        await Promise.all(viejos.map((li, i) => li.animate(
            [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-10px)' }],
            { duration: 220, delay: i * 35, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }
        ).finished.catch(() => {})));
        lista.scrollLeft = 0;
        lista.replaceChildren(...items);
        items.forEach((li, i) => li.animate(
            [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
            { duration: 420, delay: i * 55, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'backwards' }
        ));
        lista.style.minHeight = '';
    }

    function mostrarPeriodo(indice, { animar = false } = {}){
        periodoPop = indice;
        const periodo = populares ? PERIODOS_POP[indice] : null;
        const titulo = $('tituloPopulares');
        titulo.textContent = periodo ? periodo.titulo : 'Lo más popular de cada tipo';
        if (animar && !menosMovimiento.matches && typeof titulo.animate === 'function'){
            titulo.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
        }
        $('periodosPopulares').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(Boolean(periodo) && b.dataset.periodo === periodo.clave)));
        const items = elegidasPop(periodo).map(x => itemPopular(x, periodo));
        cambiandoPop = cambiandoPop.then(() => cambiarLista(items, animar));
        if (populares) adelantarPortadas(PERIODOS_POP[(indice + 1) % PERIODOS_POP.length]);
        reiniciarCiclo();
    }

    // ----- El reloj: avanza cada 9,5 s, se pausa y retoma donde iba (la barrita de progreso va igual) -----
    const pausadoPop = () => pausaUsuario || pausasPop.size > 0;

    function actualizarRelojPop(){
        if (!populares) return;
        const parar = pausadoPop();
        panelPop.classList.toggle('pausado', parar);
        if (parar){
            if (inicioCiclo){
                restanteCiclo = Math.max(0, restanteCiclo - (Date.now() - inicioCiclo));
                inicioCiclo = 0;
                clearTimeout(relojPop);
            }
        } else if (!inicioCiclo){
            inicioCiclo = Date.now();
            relojPop = setTimeout(avanzarPop, restanteCiclo);
        }
    }

    function reiniciarCiclo(){
        clearTimeout(relojPop);
        inicioCiclo = 0;
        restanteCiclo = INTERVALO_POP;
        // La barrita del botón activo vuelve a empezar
        panelPop.querySelectorAll('.progreso-periodo').forEach(b => b.remove());
        const activo = $('periodosPopulares').querySelector('[aria-pressed="true"]');
        if (activo && populares) activo.append(crear('span', 'progreso-periodo'));
        actualizarRelojPop();
    }

    function avanzarPop(){
        inicioCiclo = 0;
        mostrarPeriodo((periodoPop + 1) % PERIODOS_POP.length, { animar: true });
    }

    function pausarPor(motivo, si){
        if (si) pausasPop.add(motivo); else pausasPop.delete(motivo);
        actualizarRelojPop();
    }

    function pintarBotonPausa(){
        const boton = $('pausaPopulares');
        boton.setAttribute('aria-pressed', String(pausaUsuario));
        boton.setAttribute('aria-label', pausaUsuario ? 'Reanudar el cambio automático' : 'Pausar el cambio automático');
        boton.dataset.estado = pausaUsuario ? 'pausado' : 'andando';
    }

    let relojToque = 0;
    function prepararRotacion(){
        $('periodosPopulares').hidden = false;
        $('pausaPopulares').hidden = false;
        pintarBotonPausa();
        $('periodosPopulares').addEventListener('click', ev => {
            const b = ev.target.closest('button[data-periodo]');
            if (!b) return;
            const i = PERIODOS_POP.findIndex(p => p.clave === b.dataset.periodo);
            if (i !== -1 && i !== periodoPop) mostrarPeriodo(i, { animar: true });
        });
        $('pausaPopulares').addEventListener('click', () => {
            pausaUsuario = !pausaUsuario;
            if (!pausaUsuario){
                // "Reanudar" es una orden clara: sigue ya, aunque el mouse o el foco estén encima
                pausasPop.delete('encima');
                pausasPop.delete('foco');
            }
            pintarBotonPausa();
            actualizarRelojPop();
        });
        panelPop.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pausarPor('encima', true); });
        panelPop.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') pausarPor('encima', false); });
        // Solo con el teclado (con el mouse ya cuenta tenerlo encima)
        panelPop.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) pausarPor('foco', true); });
        panelPop.addEventListener('focusout', e => { if (!panelPop.contains(e.relatedTarget)) pausarPor('foco', false); });
        // En el celular: mientras la tocas o la deslizas, y hasta 8 s después
        const tocar = () => {
            pausarPor('toque', true);
            clearTimeout(relojToque);
            relojToque = setTimeout(() => pausarPor('toque', false), 8000);
        };
        panelPop.addEventListener('touchstart', tocar, { passive: true });
        $('listaPopulares').addEventListener('scroll', tocar, { passive: true });
        document.addEventListener('visibilitychange', () => pausarPor('oculta', document.visibilityState === 'hidden'));
        window.addEventListener('frozen:ruta', e => pausarPor('apartado', e.detail.seccion !== 'inicio'));
        pausasPop.clear();
        if (document.visibilityState === 'hidden') pausasPop.add('oculta');
        if (Frozen.ruta().seccion !== 'inicio') pausasPop.add('apartado');
        menosMovimiento.addEventListener('change', () => {
            if (menosMovimiento.matches){ pausaUsuario = true; pintarBotonPausa(); actualizarRelojPop(); }
        });
    }

    // Qué pestañas hay: «Para ti» (si tienes con qué), hoy, la semana, el mes y «Nuevas» (si hay)
    function armarPeriodos(){
        recomendadasParaTi = calcularParaTi();
        const paraTi = recomendadasParaTi.length >= MIN_PARA_TI;
        PERIODOS_POP = [...(paraTi ? [PARA_TI] : []), ...PERIODOS_BASE, ...(recientes().length ? [NUEVAS] : [])];
        const fila = $('periodosPopulares');
        fila.querySelector('[data-periodo="nuevas"]').hidden = !PERIODOS_POP.includes(NUEVAS);
        fila.querySelector('[data-periodo="para-ti"]').hidden = !paraTi;
        fila.classList.toggle('cinco', PERIODOS_POP.length >= 5);     // más juntas, para que quepan en una fila
    }

    function pintarPopulares(datosPopulares){
        populares = datosPopulares;
        if (!obras.length) return;
        armarPeriodos();
        if (populares) prepararRotacion();
        mostrarPeriodo(0);
        panelPop.hidden = false;
    }

    // Si cambia tu biblioteca (aquí, en otra pestaña o desde tu cuenta), «Para ti» se rehace. Si la
    // estás viendo, se pinta al día; si la pestaña aparece o desaparece, las demás siguen donde iban.
    if (Biblioteca) Biblioteca.alCambiar(() => {
        if (!obras.length || panelPop.hidden) return;
        const actual = populares ? PERIODOS_POP[periodoPop] : null;
        const firma = () => recomendadasParaTi.map(x => x.o.id + '|' + x.motivo).join('\n');
        const antes = firma();
        armarPeriodos();
        if (!populares) return;
        const i = actual ? PERIODOS_POP.findIndex(p => p.clave === actual.clave) : 0;
        if (i === -1) mostrarPeriodo(0);
        else if (actual.paraTi && firma() !== antes) mostrarPeriodo(i);
        else periodoPop = i;
    });

    function pintarFechaDatos(fecha){
        let texto = fecha ? `Catálogo con datos de AniList del ${textoFecha(fecha)}.` : 'Catálogo con datos de AniList.';
        if (comunidad && comunidad.generado){
            const nombres = Object.entries(comunidad.fuentes || {}).filter(([, f]) => f).map(([n]) => NOMBRES_FUENTES[n]).filter(Boolean);
            texto += ` Opinión de la comunidad (${enumerar(nombres)}) actualizada el ${textoFecha(comunidad.generado.slice(0, 10))}; se renueva por partes de lunes a viernes.`;
        }
        const tono = comunidad && comunidad.tono;
        const acierto = tono && tono.metodo === 'modelo' && Number.isFinite(tono.acierto)
            ? ` Comparado con el puntaje que puso cada autor, el modelo acierta si una reseña es positiva o negativa en el ${Math.round(tono.acierto * 100)} % de los casos (promediando positivas y negativas).`
            : '';
        $('fechaDatos').textContent = texto + acierto;
        const enlace = crear('a', null, 'Cómo se calcula');
        enlace.href = '#sobre';
        $('notaDatos').replaceChildren(texto + ' ', enlace);
    }

    // ---------- Mi biblioteca (apartado) ----------
    function construirChipsBiblioteca(){
        chipsBib = new Map(Object.entries(VISTAS_BIB).map(([ver, nombre]) => {
            const boton = crear('button', 'chip');
            boton.type = 'button';
            boton.dataset.ver = ver;
            boton.setAttribute('aria-pressed', 'false');
            const cuenta = crear('span', 'cuenta');
            const texto = crear('span', null, nombre);
            if (ver === 'favoritos'){
                const corazon = crear('span', 'chip-icono');
                corazon.innerHTML = ICONO_CORAZON;
                boton.append(corazon);
            }
            boton.append(texto, cuenta);
            return [ver, { boton, cuenta }];
        }));
        filtroBib.replaceChildren(...[...chipsBib.values()].map(c => c.boton));
    }

    // Las obras de la biblioteca que siguen en el catálogo, con su entrada: [{ o, e }]
    const entradasBiblioteca = () => Biblioteca.todas()
        .map(([id, e]) => ({ o: porId.get(id), e }))
        .filter(x => x.o);

    function tarjetaBiblioteca({ o, e }){
        let t = tarjetasBib.get(o.id);
        if (!t){
            const li = document.createElement('li');
            const a = crear('a', 'obra');
            a.dataset.obra = o.id;
            const portada = crear('div', 'obra-portada');
            colorDePlaca(portada, o);
            const marca = crear('span', 'marca-biblioteca');
            const sinLeer = crear('span', 'marca-sin-leer');
            portada.append(imagenPortada(o, '(max-width: 768px) 46vw, 190px'), etiquetaTipo(o.tipo), marca, sinLeer);
            const datos = crear('span', 'obra-datos');
            datos.append(crear('span', null, o.inicio ? o.inicio.slice(0, 4) : ''));
            const p = datoPuntaje(o);
            if (p) datos.append(p);
            const mio = crear('span', 'obra-mio');
            a.append(portada, crear('span', 'obra-titulo', o.titulo), datos, mio);
            li.append(a);
            t = { li, a, marca, sinLeer, mio };
            tarjetasBib.set(o.id, t);
        }
        t.a.href = hashBiblioteca(vistaBib, o.id);
        pintarMarca(t.marca, e);
        pintarProgresoTarjeta(t, o, e);
        return t.li;
    }

    // Bajo la portada, por qué capítulo vas y tu nota ("Cap. 45/120", "Tu nota: 9"); sobre ella,
    // cuántos capítulos salieron después del tuyo ("+3")
    function pintarProgresoTarjeta(t, o, e){
        const partes = [];
        if (e.capitulo){
            const total = Number.isFinite(o.cap) && o.cap >= e.capitulo ? o.cap : null;
            const visible = crear('span', null, `Cap. ${formatoNumero.format(e.capitulo)}${total ? '/' + formatoNumero.format(total) : ''}`);
            visible.setAttribute('aria-hidden', 'true');
            const leido = crear('span', 'solo-lectores', `Vas en el capítulo ${formatoNumero.format(e.capitulo)}${total ? ' de ' + formatoNumero.format(total) : ''}. `);
            const parte = crear('span');
            parte.append(visible, leido);
            partes.push(parte);
        }
        if (e.nota) partes.push(crear('span', null, `Tu nota: ${e.nota}`));
        t.mio.replaceChildren(...partes);
        t.mio.hidden = !partes.length;

        const n = capitulosSinLeer(o, e);
        t.sinLeer.hidden = !n;
        if (!n){
            t.sinLeer.replaceChildren();
            return;
        }
        const texto = `${formatoNumero.format(n)} ${n === 1 ? 'capítulo' : 'capítulos'} sin leer`;
        const visible = crear('span', null, '+' + formatoNumero.format(n));
        visible.setAttribute('aria-hidden', 'true');
        t.sinLeer.replaceChildren(visible, crear('span', 'solo-lectores', `. ${texto}`));
        t.sinLeer.title = texto;
    }

    function estadoVacioBiblioteca(total){
        const li = crear('li', 'estado-lista');
        if (!total){
            li.append(crear('strong', null, 'Tu biblioteca está vacía.'),
                crear('span', null, 'Abre una obra del catálogo y elige una etiqueta: Leyendo, Por leer, Leído…'), document.createElement('br'));
            const a = crear('a', 'boton-principal', 'Explorar el catálogo');
            a.href = hashCatalogo();
            li.append(a);
        } else {
            const nombre = VISTAS_BIB[vistaBib.ver];
            li.append(crear('strong', null, vistaBib.ver === 'favoritos' ? 'Todavía no tienes obras favoritas.' : `No tienes obras con la etiqueta «${nombre}».`),
                crear('span', null, vistaBib.ver === 'favoritos' ? 'En la ficha de una obra, toca «Favorito».' : 'En la ficha de una obra puedes cambiarle la etiqueta.'),
                document.createElement('br'));
            const boton = crear('button', 'boton-secundario', 'Ver todas');
            boton.type = 'button';
            boton.addEventListener('click', () => {
                cambiarVistaBib({ ver: 'todas' });
                $('tituloBiblioteca').focus();
            });
            li.append(boton);
        }
        return li;
    }

    function pintarBiblioteca(){
        const entradas = entradasBiblioteca();
        pintarPerfil(entradas);
        chipsBib.forEach(({ boton, cuenta }, ver) => {
            const n = entradas.filter(x => cumpleVista(x.e, ver)).length;
            boton.setAttribute('aria-pressed', String(ver === vistaBib.ver));
            boton.classList.toggle('vacia', n === 0);
            cuenta.replaceChildren(crear('span', 'solo-lectores', ', '), String(n), crear('span', 'solo-lectores', n === 1 ? ' obra' : ' obras'));
        });
        rejillaBib.closest('.seccion').classList.toggle('con-obras', entradas.length > 0);
        ordenBib.value = vistaBib.orden;

        const lista = entradas
            .filter(x => cumpleVista(x.e, vistaBib.ver))
            .sort((a, b) => ORDENES_BIB[vistaBib.orden](a, b) || a.o.titulo.localeCompare(b.o.titulo, 'es'));
        const total = entradas.length;
        $('conteoBiblioteca').textContent = !total ? '' : (lista.length === total ? `${total} ${total === 1 ? 'obra' : 'obras'}` : `${lista.length} de ${total} obras`);

        if (!lista.length){
            ordenPintadoBib = '';
            rejillaBib.replaceChildren(estadoVacioBiblioteca(total));
        } else {
            const items = lista.map(tarjetaBiblioteca);
            const ids = lista.map(x => x.o.id).join('|');
            if (ids !== ordenPintadoBib){
                rejillaBib.replaceChildren(...items);
                ordenPintadoBib = ids;
            }
        }
        $('avisoAlmacenamiento').hidden = Biblioteca.disponible();
        enlaceMenuBiblioteca.href = hashBiblioteca();
    }

    // ---------- Mi biblioteca (botones de la ficha) ----------
    function construirBotonesFicha(){
        const botones = Object.entries(ETIQUETAS_BIB).map(([clave, nombre]) => {
            const b = crear('button', 'chip', nombre);
            b.type = 'button';
            b.dataset.estado = clave;
            b.setAttribute('aria-pressed', 'false');
            return b;
        });
        const favorito = crear('button', 'chip chip-favorito');
        favorito.type = 'button';
        favorito.dataset.favorito = 'si';
        favorito.setAttribute('aria-pressed', 'false');
        const corazon = crear('span', 'chip-icono');
        corazon.innerHTML = ICONO_CORAZON;
        favorito.append(corazon, crear('span', null, 'Favorito'));
        botonesFicha.replaceChildren(...botones, favorito);
        // Tu nota: de la mejor a la peor, como en MyAnimeList
        const notas = Object.keys(NOTAS).map(Number).sort((a, b) => b - a);
        campoNota.replaceChildren(new Option('Sin nota', ''), ...notas.map(n => new Option(`${n} · ${NOTAS[n]}`, String(n))));
    }

    function pintarBotonesFicha(id){
        const e = Biblioteca.obtener(id);
        botonesFicha.querySelectorAll('[data-estado]').forEach(b => b.setAttribute('aria-pressed', String(Boolean(e && e.estado === b.dataset.estado))));
        botonesFicha.querySelector('[data-favorito]').setAttribute('aria-pressed', String(Boolean(e && e.favorito)));
        $('quitarDeBiblioteca').hidden = !e;
        $('fichaBiblioteca').classList.toggle('guardada', Boolean(e));
        pintarProgresoFicha(id, e);
    }

    // ---------- Mi biblioteca (tu capítulo y tu nota, en la ficha) ----------
    // Solo aparecen cuando la obra ya está en tu biblioteca
    const progresoFicha = $('progresoBiblioteca');
    const campoCapitulo = $('capituloBiblioteca');
    const campoNota = $('notaBiblioteca');
    const anuncioCapitulo = $('anuncioCapitulo');
    const MAX_CAPITULO = Biblioteca.MAX_CAPITULO || 99999;
    const limitarCapitulo = n => Math.min(Math.max(Math.floor(n), 0), MAX_CAPITULO);

    // "de 120" si ya terminó; "de 120 publicados" si sigue saliendo (nada si no se sabe o ya vas más allá)
    function textoTotalCapitulos(o, capitulo){
        if (!o || !Number.isFinite(o.cap) || o.cap <= 0 || capitulo > o.cap) return '';
        return `de ${formatoNumero.format(o.cap)}${o.estado === 'terminado' ? '' : ' publicados'}`;
    }

    function pintarProgresoFicha(id, e){
        // Si la obra sale de tu biblioteca (aquí, en otra pestaña o desde la nube) con el foco en
        // estos campos, el foco pasa al primer botón de etiqueta en vez de perderse
        if (!e && !progresoFicha.hidden && progresoFicha.contains(document.activeElement)){
            const primero = botonesFicha.querySelector('button');
            if (primero) primero.focus();
        }
        progresoFicha.hidden = !e;
        progresoFicha.dataset.obra = id;
        if (!e) return;
        const capitulo = e.capitulo || 0;
        // Si estás escribiendo el número, no se te cambia mientras tanto
        if (document.activeElement !== campoCapitulo) campoCapitulo.value = capitulo ? String(capitulo) : '';
        $('capituloMenos').setAttribute('aria-disabled', String(!capitulo));
        $('capituloMas').setAttribute('aria-disabled', String(capitulo >= MAX_CAPITULO));
        $('totalCapitulos').textContent = textoTotalCapitulos(porId.get(id), capitulo);
        campoNota.value = e.nota ? String(e.nota) : '';
    }

    // Lo escrito en el campo (aunque todavía no se haya guardado), o null si no es un número
    function capituloEscrito(){
        if (campoCapitulo.validity.badInput) return null;
        const texto = campoCapitulo.value.trim();
        if (!texto) return 0;
        const n = Number(texto);
        return Number.isFinite(n) ? limitarCapitulo(n) : null;
    }

    function ponerCapitulo(id, n){
        const antes = Biblioteca.obtener(id);
        if (!antes) return;
        const cambios = { capitulo: n || null };
        // Si estaba en «Por leer» y ya vas en un capítulo, pasa a «Leyendo»
        const empezo = n > 0 && antes.estado === 'por-leer';
        if (empezo) cambios.estado = 'leyendo';
        const despues = Biblioteca.poner(id, cambios);
        if (!despues) return;
        campoCapitulo.value = n ? String(n) : '';
        const o = porId.get(id);
        const total = textoTotalCapitulos(o, n);
        const ultimo = Boolean(o && o.estado === 'terminado' && o.cap > 0 && n === o.cap && despues.estado !== 'leido');
        // Un solo aviso a la vez: el de la caja (que también se ve) o, si no hay, el de los lectores de
        // pantalla. Cambiar el capítulo borra el aviso anterior, que ya no diría lo que pasa ahora.
        const aviso = [
            empezo ? `Ahora está en «Leyendo»: vas en el capítulo ${formatoNumero.format(n)}.` : '',
            ultimo ? 'Llegaste al último capítulo. Si ya la terminaste, márcala como «Leído».' : ''
        ].filter(Boolean).join(' ');
        avisarFicha(aviso);
        anuncioCapitulo.textContent = aviso ? '' : (n ? `Vas en el capítulo ${formatoNumero.format(n)}${total ? ' ' + total : ''}.` : 'Sin capítulo marcado.');
        if (!Biblioteca.disponible()) avisarFicha('Este navegador no deja guardar datos: se borrará al cerrar la página.');
    }

    function sumarCapitulo(paso){
        const id = progresoFicha.dataset.obra;
        const e = id && Biblioteca.obtener(id);
        if (!e) return;
        const escrito = capituloEscrito();
        const base = escrito === null ? (e.capitulo || 0) : escrito;
        const n = limitarCapitulo(base + paso);
        if (n === base && n === (e.capitulo || 0)) return;     // ya está en 0 (o en el máximo)
        ponerCapitulo(id, n);
    }

    $('capituloMenos').addEventListener('click', () => sumarCapitulo(-1));
    $('capituloMas').addEventListener('click', () => sumarCapitulo(1));

    // Guarda el número escrito: con Enter, al salir del campo o al cerrar la ficha (en todos los
    // navegadores, aunque alguno no avise del cambio al cerrarla)
    function guardarCapituloEscrito(){
        const id = progresoFicha.dataset.obra;
        const e = id && Biblioteca.obtener(id);
        if (!e) return;
        const n = capituloEscrito();
        if (n === null){
            // No era un número: vuelve el que tenías
            campoCapitulo.value = e.capitulo ? String(e.capitulo) : '';
            anuncioCapitulo.textContent = `Eso no es un número de capítulo: sigues ${e.capitulo ? 'en el capítulo ' + formatoNumero.format(e.capitulo) : 'sin capítulo marcado'}.`;
            return;
        }
        if (n === (e.capitulo || 0)){
            campoCapitulo.value = n ? String(n) : '';        // p. ej. "12.5" se queda en 12
            return;
        }
        ponerCapitulo(id, n);
    }

    campoCapitulo.addEventListener('change', guardarCapituloEscrito);
    campoCapitulo.addEventListener('keydown', ev => {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        guardarCapituloEscrito();
        if (matchMedia('(pointer: coarse)').matches) campoCapitulo.blur();     // en el celular, cierra el teclado
    });
    ficha.addEventListener('close', guardarCapituloEscrito);

    campoNota.addEventListener('change', () => {
        const id = progresoFicha.dataset.obra;
        if (!id || !Biblioteca.obtener(id)) return;
        Biblioteca.poner(id, { nota: Number(campoNota.value) || null });
        avisarFicha('');
        if (!Biblioteca.disponible()) avisarFicha('Este navegador no deja guardar datos: se borrará al cerrar la página.');
    });

    function avisarFicha(texto){
        $('avisoBiblioteca').textContent = texto;
    }

    botonesFicha.addEventListener('click', ev => {
        const boton = ev.target.closest('button');
        if (!boton || !fichaAbierta) return;
        const id = fichaAbierta;
        const antes = Biblioteca.obtener(id);
        let despues;
        if (boton.dataset.estado){
            const clave = boton.dataset.estado;
            const quitar = Boolean(antes && antes.estado === clave);
            despues = Biblioteca.poner(id, { estado: quitar ? null : clave });
            if (!despues) avisarFicha('La quitaste de tu biblioteca.');
            else if (quitar) avisarFicha(`Le quitaste la etiqueta «${ETIQUETAS_BIB[clave]}»; sigue en tu biblioteca como favorita.`);
            else avisarFicha(antes ? `Ahora está en «${ETIQUETAS_BIB[clave]}».` : `Guardada en tu biblioteca: «${ETIQUETAS_BIB[clave]}».`);
        } else if (boton.dataset.favorito){
            const favorita = !(antes && antes.favorito);
            despues = Biblioteca.poner(id, { favorito: favorita });
            if (favorita) avisarFicha(antes ? 'La marcaste como favorita.' : 'Guardada en tu biblioteca como favorita.');
            else avisarFicha(despues ? 'Ya no es favorita.' : 'La quitaste de tu biblioteca.');
        }
        if (!Biblioteca.disponible()) avisarFicha('Este navegador no deja guardar datos: se borrará al cerrar la página.');
    });

    $('quitarDeBiblioteca').addEventListener('click', () => {
        if (!fichaAbierta) return;
        Biblioteca.quitar(fichaAbierta);
        avisarFicha('La quitaste de tu biblioteca.');
        // El botón desaparece: el foco pasa al primer botón de etiqueta
        const primero = botonesFicha.querySelector('button');
        if (primero) primero.focus();
    });

    // Cualquier cambio (aquí, en la ficha o en otra pestaña) pone al día marcas, ficha y biblioteca
    Biblioteca.alCambiar(id => {
        if (!datosListos) return;
        const ids = id ? [id] : [...tarjetas.keys()];
        ids.forEach(x => {
            const t = tarjetas.get(x);
            if (!t) return;
            const e = Biblioteca.obtener(x);
            pintarMarca(t.marca, e);
            // Si el «+» desaparece con el foco encima, el foco pasa a su portada
            if (e && !t.guardar.hidden && document.activeElement === t.guardar) t.a.focus();
            t.guardar.hidden = Boolean(e);
        });
        if (fichaAbierta) pintarBotonesFicha(fichaAbierta);
        pintarBiblioteca();
    });

    // ---------- Guardar sin abrir la ficha (el «+» de las portadas del catálogo) ----------
    // La guarda en «Por leer» (lo más común: la viste y la quieres para después) y avisa abajo, con
    // «Deshacer» por si fue sin querer. La etiqueta se cambia después desde su ficha.
    let ultimaGuardada = null;     // { id, cambiada }: lo que «Deshacer» puede quitar
    let filtrosAntes = null;       // o la dirección del catálogo con los filtros que se quitaron
    let esperaFlotante = 0;
    const avisoFlotante = $('avisoFlotante');
    const deshacerFlotante = $('deshacerFlotante');

    function avisarFlotante(texto, { deshacer = false } = {}){
        $('textoFlotante').textContent = texto;
        deshacerFlotante.hidden = !deshacer;
        avisoFlotante.classList.add('visible');
        clearTimeout(esperaFlotante);
        esperaFlotante = setTimeout(cerrarFlotante, deshacer ? 8000 : 4000);
    }

    // Se va solo, pero no mientras tienes el mouse o el foco encima (salvo con Esc: ya)
    function cerrarFlotante({ ya = false } = {}){
        if (!ya && (avisoFlotante.matches(':hover') || avisoFlotante.contains(document.activeElement))){
            esperaFlotante = setTimeout(cerrarFlotante, 2000);
            return;
        }
        avisoFlotante.classList.remove('visible');
        deshacerFlotante.hidden = true;
        $('textoFlotante').textContent = '';
        ultimaGuardada = null;
        filtrosAntes = null;
    }

    function guardarRapido(id){
        const o = porId.get(id);
        if (!o || Biblioteca.obtener(id)) return;
        const entrada = Biblioteca.poner(id, { estado: 'por-leer' });
        if (!entrada) return;
        ultimaGuardada = { id, cambiada: entrada.cambiada };
        filtrosAntes = null;
        avisarFlotante(`Guardaste «${o.titulo}» en «Por leer».` +
            (Biblioteca.disponible() ? '' : ' Este navegador no deja guardar datos: se borrará al cerrar la página.'), { deshacer: true });
    }

    rejilla.addEventListener('click', e => {
        const boton = e.target.closest('[data-guardar]');
        if (boton) guardarRapido(boton.dataset.guardar);
    });

    // El foco, al cerrar el aviso o tocar «Deshacer» (el botón desaparece): al «+» de esa portada, a la
    // portada o, si no se ven (por ejemplo, si ya pasaste a Mi biblioteca), al título del apartado
    function devolverFoco(id){
        const t = id && tarjetas.get(id);
        const visible = el => Boolean(el && el.isConnected && !el.hidden && el.offsetParent !== null);
        if (t && visible(t.guardar)) t.guardar.focus();
        else if (t && visible(t.a)) t.a.focus();
        else {
            const titulo = document.querySelector('.seccion:not([hidden]) h2[tabindex="-1"]');
            if (titulo) titulo.focus({ preventScroll: true });
        }
    }

    deshacerFlotante.addEventListener('click', () => {
        if (filtrosAntes){
            devolverFiltros();
            return;
        }
        if (!ultimaGuardada) return;
        const { id, cambiada } = ultimaGuardada;
        const actual = Biblioteca.obtener(id);
        // Solo si sigue como la dejó el «+» (si ya la cambiaste en su ficha, no se toca)
        const quitar = Boolean(actual && actual.cambiada === cambiada);
        if (quitar) Biblioteca.quitar(id);
        ultimaGuardada = null;
        avisarFlotante(quitar ? 'Listo: ya no está en tu biblioteca.'
            : actual ? 'No se quitó: ya la habías cambiado en su ficha.' : 'Ya no estaba en tu biblioteca.');
        devolverFoco(id);
    });

    // Esc cierra el aviso enseguida (y el foco no se pierde)
    avisoFlotante.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        if (avisoFlotante.contains(document.activeElement)) devolverFoco(ultimaGuardada && ultimaGuardada.id);
        clearTimeout(esperaFlotante);
        cerrarFlotante({ ya: true });
    });

    // ---------- Volver a tocar «Catálogo» en el menú ----------
    // El menú te lleva al catálogo con los filtros que tenías puestos. Si ya estás en él (sin una ficha
    // abierta), tocarlo otra vez quita la búsqueda y todos los filtros; el orden se queda. Abajo sale
    // «Deshacer» por si fue sin querer, y Atrás también los devuelve.
    enlaceMenuCatalogo.addEventListener('click', e => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const ruta = Frozen.ruta();
        if (!datosListos || volviendo || ruta.seccion !== 'catalogo' || ruta.params.has('obra')) return;
        const antes = hashCatalogo();
        const limpio = hashCatalogo({ ...estado, q: '', col: '', tipo: '', generos: [], etiqueta: '', publicacion: '', anime: false, espanol: false, anio: '', largo: '', sin: [] });
        if (antes === limpio) return;              // no hay nada que quitar
        e.preventDefault();
        const busqueda = Boolean(estado.q);
        const filtros = hashCatalogo({ ...estado, q: '' }) !== limpio;
        Frozen.navegar(limpio, { estado: { catalogoLimpio: true } });
        window.scrollTo(0, 0);
        ultimaGuardada = null;
        filtrosAntes = antes;
        avisarFlotante(`Catálogo completo: quitaste ${busqueda && filtros ? 'la búsqueda y los filtros' : busqueda ? 'la búsqueda' : 'los filtros'}.`, { deshacer: true });
    });

    // «Deshacer»: si no tocaste nada después, es como Atrás (el historial queda como estaba);
    // si ya cambiaste algo, los filtros de antes reemplazan a los de ahora
    function devolverFiltros(){
        const hash = filtrosAntes;
        filtrosAntes = null;
        const ruta = Frozen.ruta();
        if (ruta.seccion === 'catalogo' && !ruta.params.has('obra')){
            if (history.state && history.state.catalogoLimpio) volverAtras();
            else Frozen.navegar(hash, { reemplazar: true });
            avisarFlotante('Listo: el catálogo quedó como estaba.');
        } else {
            cerrarFlotante({ ya: true });
        }
        devolverFoco(null);
    }

    // ---------- Tu perfil lector (arriba de Mi biblioteca, desde 5 obras) ----------
    // Cuántas tienes, leíste y vas leyendo, unos cuantos capítulos, tus géneros, qué tipo lees más y tu
    // nota contra la de la comunidad. Se puede plegar (y se recuerda plegado en este navegador).
    const MIN_PERFIL = 5;
    const MIN_NOTAS_PERFIL = 3;
    const CLAVE_PERFIL = 'frozen-project:perfil-plegado';
    const perfil = $('perfilLector');
    try { if (localStorage.getItem(CLAVE_PERFIL) === '1') perfil.open = false; } catch (error){ /* abierto */ }
    perfil.addEventListener('toggle', () => {
        try { if (perfil.open) localStorage.removeItem(CLAVE_PERFIL); else localStorage.setItem(CLAVE_PERFIL, '1'); } catch (error){ /* no se recuerda */ }
    });

    // Porcentajes enteros que suman 100 (al que más le falta por redondear, se le suma el punto)
    function porcentajes(cuentas){
        const total = cuentas.reduce((a, b) => a + b, 0) || 1;
        const exactos = cuentas.map(n => n * 100 / total);
        const enteros = exactos.map(Math.floor);
        let falta = 100 - enteros.reduce((a, b) => a + b, 0);
        exactos.map((x, i) => [x - enteros[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (falta > 0){ enteros[i]++; falta--; } });
        return enteros;
    }

    function pintarPerfil(entradas){
        perfil.hidden = entradas.length < MIN_PERFIL;
        if (perfil.hidden) return;
        const contenido = [];
        const cuantas = estado => entradas.filter(x => x.e.estado === estado).length;

        // Cifras: obras, leídas, leyendo y capítulos (por el que vas o, si ya la leíste, todos los que tiene)
        const cifras = crear('ul', 'perfil-cifras');
        const cifra = (numero, texto) => {
            const li = document.createElement('li');
            li.append(crear('strong', null, numero), ' ' + texto);
            cifras.append(li);
        };
        cifra(formatoNumero.format(entradas.length), entradas.length === 1 ? 'obra' : 'obras');
        const leidas = cuantas('leido');
        const leyendo = cuantas('leyendo');
        if (leidas) cifra(formatoNumero.format(leidas), leidas === 1 ? 'leída' : 'leídas');
        if (leyendo) cifra(formatoNumero.format(leyendo), 'leyendo');
        const capitulos = entradas.reduce((suma, { o, e }) =>
            suma + (e.capitulo || (e.estado === 'leido' && Number.isFinite(o.cap) && o.cap > 0 ? o.cap : 0)), 0);
        if (capitulos) cifra(`unos ${formatoNumero.format(capitulos)}`, capitulos === 1 ? 'capítulo leído' : 'capítulos leídos');
        contenido.push(cifras);

        // Tus géneros: los de las que leíste, vas leyendo, pausaste o dejaste, y tus favoritas (si son
        // menos de 3, también las que tienes por leer)
        const leidasOEmpezadas = entradas.filter(x => x.e.estado !== 'por-leer' || x.e.favorito);
        const base = leidasOEmpezadas.length >= 3 ? leidasOEmpezadas : entradas;
        const veces = new Map();
        base.forEach(({ o }) => o.generos.forEach(g => { if (GENEROS[g]) veces.set(g, (veces.get(g) || 0) + 1); }));
        const generos = [...veces].sort((a, b) => b[1] - a[1] || GENEROS[a[0]].localeCompare(GENEROS[b[0]], 'es')).slice(0, 3).map(([g]) => GENEROS[g]);
        if (generos.length) contenido.push(crear('p', 'perfil-dato', `Tus géneros: ${enumerar(generos)}.`));

        // Qué tipo lees más, con una barra de colores (el texto dice lo mismo)
        const porTipo = Object.keys(TIPOS).map(t => [t, entradas.filter(x => x.o.tipo === t).length]).filter(([, n]) => n > 0)
            .sort((a, b) => b[1] - a[1]);
        const pct = porcentajes(porTipo.map(([, n]) => n));
        const nombreTipo = t => TIPOS[t].toLowerCase();
        const fraseTipos = porTipo.length === 1 ? `Solo ${nombreTipo(porTipo[0][0])}.`
            : `${pct[0] > 50 ? 'Sobre todo ' + nombreTipo(porTipo[0][0]) + ': ' : ''}${enumerar(porTipo.map(([t], i) => `${pct[i]} % ${nombreTipo(t)}`))}.`;
        const tipos = crear('div', 'perfil-tipos');
        const barra = crear('div', 'perfil-barra');
        barra.setAttribute('aria-hidden', 'true');
        porTipo.forEach(([t], i) => {
            const parte = crear('span', 'perfil-parte tipo-' + t);
            parte.style.flexGrow = String(pct[i]);
            barra.append(parte);
        });
        tipos.append(crear('p', 'perfil-dato', fraseTipos.charAt(0).toUpperCase() + fraseTipos.slice(1)), barra);
        contenido.push(tipos);

        // Tu nota media contra la de la comunidad, en las mismas obras (desde 3 notas)
        const conNota = entradas.filter(({ o, e }) => e.nota && puntaje(o) != null);
        if (conNota.length >= MIN_NOTAS_PERFIL){
            const media = conNota.reduce((a, { e }) => a + e.nota, 0) / conNota.length;
            const comunidad = conNota.reduce((a, { o }) => a + puntaje(o), 0) / conNota.length / 10;
            const diferencia = media - comunidad;
            const veredicto = diferencia <= -0.5 ? 'les pones menos nota que la comunidad'
                : diferencia >= 0.5 ? 'les pones más nota que la comunidad' : 'piensas parecido a la comunidad';
            contenido.push(crear('p', 'perfil-dato',
                `Tu nota media es ${formatoPuntaje.format(media)} y la comunidad les pone ${formatoPuntaje.format(comunidad)} a esas mismas ${conNota.length} obras: ${veredicto}.`));
        }
        $('perfilContenido').replaceChildren(...contenido);
    }

    // ---------- Mi biblioteca (copia para llevarla a otro navegador) ----------
    function avisarCopia(texto, error = false){
        const aviso = $('avisoCopia');
        aviso.textContent = texto;
        aviso.classList.toggle('error', error);
    }

    $('guardarCopia').addEventListener('click', () => {
        const total = Biblioteca.todas().length;
        if (!total){
            avisarCopia('Tu biblioteca está vacía: no hay nada que copiar todavía.');
            return;
        }
        const archivo = new Blob([Biblioteca.exportar()], { type: 'application/json' });
        const url = URL.createObjectURL(archivo);
        const a = document.createElement('a');
        a.href = url;
        a.download = `frozen-project-biblioteca-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        avisarCopia(`Copia guardada con ${total} ${total === 1 ? 'obra' : 'obras'}. Búscala en tus descargas.`);
    });

    $('cargarCopia').addEventListener('click', () => $('archivoCopia').click());

    $('archivoCopia').addEventListener('change', async ev => {
        const archivo = ev.target.files && ev.target.files[0];
        ev.target.value = '';          // así se puede volver a elegir el mismo archivo
        if (!archivo) return;
        try {
            const r = Biblioteca.importar(await archivo.text());
            const partes = [];
            if (r.nuevas) partes.push(`${r.nuevas} ${r.nuevas === 1 ? 'obra nueva' : 'obras nuevas'}`);
            if (r.actualizadas) partes.push(`${r.actualizadas} ${r.actualizadas === 1 ? 'obra actualizada' : 'obras actualizadas'}`);
            avisarCopia(partes.length ? `Listo: ${enumerar(partes)}.` : 'Listo: ya tenías todo lo que había en esa copia.');
        } catch (error){
            avisarCopia(error.message || 'No se pudo cargar esa copia.', true);
        }
    });

    filtroBib.addEventListener('click', ev => {
        const boton = ev.target.closest('.chip');
        if (boton) cambiarVistaBib({ ver: boton.dataset.ver });
    });

    ordenBib.addEventListener('change', () => cambiarVistaBib({ orden: ordenBib.value }));

    // ---------- Lo que opina la comunidad (dentro de la ficha) ----------
    const formatoPorcentaje = new Intl.NumberFormat('es', { style: 'percent', maximumFractionDigits: 1 });

    // Opinión de la comunidad en la ficha. f: la ficha de la obra (null mientras baja, { fallo: true } si no bajó)
    /* Sellos de la ficha (con datos reales, 24-11-2026: 36 aclamadas y 22 joyas de 251 obras)
       - «Aclamada en las 4 comunidades»: AniList, MyAnimeList, Kitsu y MangaUpdates le ponen 8,3 o más
         (cada una con al menos 50 votos). Lo marca scripts/lista.mjs en la lista (o.op.acl), así sale
         al instante y coincide con la colección «Aclamadas en todas partes».
       - «Joya poco conocida»: puntaje combinado de 8,2 o más, con confianza media o alta, y entre el
         tercio menos leído del catálogo (por lectores de AniList). Ver esJoya. */
    const ICONO_JOYA = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6.5 3.5h11l4 5.5L12 21 2.5 9z"/><path d="M2.5 9h19M9 3.5L12 9l3-5.5M12 9v12" fill="none" stroke="rgba(3,10,19,.55)" stroke-width="1.2"/></svg>';
    function sellosDe(o){
        const sellos = [];
        if (op(o).acl === 1){
            sellos.push({ clave: 'aclamada', icono: ICONO_ESTRELLA, texto: 'Aclamada en las 4 comunidades',
                ayuda: 'AniList, MyAnimeList, Kitsu y MangaUpdates le ponen 8,3 o más.' });
        }
        if (esJoya(o)){
            sellos.push({ clave: 'joya', icono: ICONO_JOYA, texto: 'Joya poco conocida',
                ayuda: 'Muy bien valorada (8,2 o más) y entre el tercio menos leído del catálogo.' });
        }
        return sellos;
    }

    function pintarComunidad(o, f){
        const c = f && !f.fallo ? f.comunidad : null;
        const p = puntaje(o);
        const nodos = [];

        // Puntaje: combinado de varias comunidades si ya está calculado; si no, el de AniList
        const fila = crear('div', 'comunidad');
        if (p != null){
            const grande = crear('span', 'puntaje', textoPuntaje(p));
            grande.append(crear('small', null, '/10'));
            fila.append(grande);
        }
        const explicacion = crear('p');
        const deDonde = Array.isArray(op(o).fuentes) ? op(o).fuentes.map(x => NOMBRES_FUENTES[x]).filter(Boolean) : [];
        if (deDonde.length){
            explicacion.append(`Combinado de ${enumerar(deDonde)}.`, document.createElement('br'),
                `${formatoLectores.format(op(o).votos || 0)} votos. Confianza ${op(o).confianza}.`);
        } else {
            explicacion.append(p == null ? 'Todavía no tiene puntaje.' : 'Promedio de los lectores de AniList.');
        }
        const leyendoAhora = actividad(o).leyendo;
        explicacion.append(document.createElement('br'),
            `${formatoLectores.format(popularidad(o))} la tienen en su lista de AniList (puesto ${puestoPopularidad.get(o.id)} de ${obras.length} en popularidad)` +
            (leyendoAhora ? ` y ${formatoLectores.format(leyendoAhora)} la están leyendo.` : '.'));
        fila.append(explicacion);
        nodos.push(fila);

        // Va mejorando o empeorando: su puntaje de hace un mes, más o menos, contra el de hoy
        const cambio = cambioPuntaje(o);
        if (cambio){
            const semanas = Math.max(2, Math.round(cambio.dias / 7));
            const linea = crear('p', 'dato-opinion evolucion evolucion-' + (cambio.sube > 0 ? 'sube' : cambio.sube < 0 ? 'baja' : 'igual'));
            const icono = crear('span', 'evolucion-icono', cambio.sube > 0 ? '▲' : cambio.sube < 0 ? '▼' : '●');
            icono.setAttribute('aria-hidden', 'true');
            // («también» solo si se ve el mismo número: 85,4 y 85,7 son «estable», pero se ven 8,5 y 8,6)
            const igual = textoPuntaje(cambio.antes) === textoPuntaje(p);
            linea.append(icono, cambio.sube > 0 ? `Va mejorando: hace ${semanas} semanas tenía ${textoPuntaje(cambio.antes)}.`
                : cambio.sube < 0 ? `Va empeorando: hace ${semanas} semanas tenía ${textoPuntaje(cambio.antes)}.`
                    : `Estable: hace ${semanas} semanas ${igual ? 'también ' : ''}tenía ${textoPuntaje(cambio.antes)}.`);
            nodos.push(linea);
        }

        // Sellos: «Aclamada en las 4 comunidades» y «Joya poco conocida»
        const sellos = sellosDe(o);
        if (sellos.length){
            const lista = crear('ul', 'sellos');
            lista.append(...sellos.map(s => {
                const li = crear('li', `sello sello-${s.clave}`);
                li.title = s.ayuda;
                li.innerHTML = s.icono;
                li.append(crear('span', null, s.texto), crear('span', 'solo-lectores', `: ${s.ayuda}`));
                return li;
            }));
            nodos.push(lista);
        }

        if (!f) nodos.push(crear('p', 'dato-opinion', 'Cargando la opinión de la comunidad…'));
        else if (f.fallo) nodos.push(avisoSinFicha(o));

        // Resumen de lo que dicen las reseñas, escrito por IA (Gemma 4) en la tarea de GitHub
        if (c && c.resumen && c.resumen.texto){
            nodos.push(crear('p', 'resumen-ia', c.resumen.texto),
                crear('p', 'nota-ia', `Resumen hecho con IA (${c.resumen.modelo || 'Gemma 4'}, de Google) a partir de ${c.resumen.resenas} reseñas de AniList. Puede equivocarse.`));
        }

        if (c){
            // Reparto de votos: cuántos le pusieron cada nota, del 1 al 10
            const d = c.distribucion;
            if (d && Array.isArray(d.barras)){
                const maximo = Math.max(...d.barras, 1);
                const grafico = crear('div', 'reparto');
                grafico.setAttribute('role', 'img');
                grafico.setAttribute('aria-label', 'Votos en AniList, del 1 al 10: ' +
                    d.barras.map((b, i) => `${i + 1}: ${formatoPorcentaje.format(b / 100)}`).join(', '));
                d.barras.forEach((b, i) => {
                    const barra = crear('span', i >= 6 ? 'barra gusta' : 'barra');
                    barra.style.height = Math.max(2, Math.round(100 * b / maximo)) + '%';
                    grafico.append(barra);
                });
                const ejes = crear('div', 'reparto-ejes');
                ejes.setAttribute('aria-hidden', 'true');
                ejes.append(crear('span', null, '1'), crear('span', null, '10'));
                nodos.push(grafico, ejes,
                    crear('p', 'dato-opinion', fraseReparto(d)));
            }

            // Reseñas: cuántas son positivas y qué temas se elogian o critican
            const r = c.resenas || { n: 0 };
            if (!r.n){
                nodos.push(crear('p', 'dato-opinion', 'Todavía no tiene reseñas en AniList.'));
            } else {
                const partes = [[r.positivas, 'positiva', 'positivas'], [r.negativas, 'negativa', 'negativas'], [r.mixtas, 'mixta', 'mixtas']]
                    .filter(([x]) => x > 0).map(([x, una, varias]) => `${x} ${x === 1 ? una : varias}`);
                nodos.push(crear('p', 'dato-opinion', `${r.n === 1 ? 'Una reseña' : r.n + ' reseñas'} en AniList: ${enumerar(partes)}.`));
                const temas = Array.isArray(r.temas) ? r.temas.filter(t => Array.isArray(t) && NOMBRES_TEMAS[t[0]]) : [];
                if (temas.length) nodos.push(barrasTemas(temas, r.n));
                else {
                    if (r.elogian && r.elogian.length) nodos.push(crear('p', 'dato-opinion', `Lo más elogiado: ${enumerar(r.elogian.map(t => NOMBRES_TEMAS[t] || t))}.`));
                    if (r.critican && r.critican.length) nodos.push(crear('p', 'dato-opinion', `Lo más criticado: ${enumerar(r.critican.map(t => NOMBRES_TEMAS[t] || t))}.`));
                }
            }

            // Tendencia: lectores ganados (o perdidos) en los últimos días
            const tendencia = tendenciaDe(o);
            if (tendencia && Number.isFinite(tendencia.lectores)){
                const v = tendencia.lectores;
                const dias = Number.isFinite(tendencia.dias) ? tendencia.dias : 7;
                nodos.push(crear('p', 'dato-opinion', Math.abs(v) < 0.0005
                    ? `Los mismos lectores que hace ${dias} días.`
                    : `${v > 0 ? '+' : '−'}${formatoPorcentaje.format(Math.abs(v))} de lectores en los últimos ${dias} días.`));
            }

            // Puntaje en cada comunidad (de la última vez que se renovó la obra)
            const lista = crear('ul', 'por-fuente');
            Object.entries(c.fuentes || {}).forEach(([fuente, datos]) => {
                if (!datos || !Number.isFinite(datos.puntaje)) return;
                const li = document.createElement('li');
                li.append(crear('span', null, NOMBRES_FUENTES[fuente] || fuente), crear('strong', null, textoPuntaje(datos.puntaje)),
                    crear('span', 'votos', `${formatoLectores.format(datos.votos)} votos`));
                lista.append(li);
            });
            if (lista.children.length) nodos.push(lista);

            // La fecha en que se renovó esta obra por completo (con los niveles, cada una tiene la suya)
            const fechaObra = String(c.revisada || (comunidad && comunidad.generado) || '').slice(0, 10);
            if (fechaObra){
                const nota = crear('p', 'opinion-fecha', `Actualizado el ${textoFecha(fechaObra)}. `);
                const enlace = crear('a', null, 'Cómo se calcula');
                enlace.href = '#sobre';
                nota.append(enlace);
                nodos.push(nota);
            }
        }
        $('fichaComunidad').replaceChildren(...nodos);
    }

    /* Qué elogian y qué critican las reseñas, de un vistazo: por cada tema, una barra con las reseñas que
       lo elogian (azul) y las que lo critican (durazno); el tema más comentado llena su barra y los demás,
       en proporción. Cada reseña cuenta una vez por tema (lo arma scripts/analisis.mjs).
       temas: [['historia', 9, 2], …]; total: cuántas reseñas se leyeron */
    function barrasTemas(temas, total){
        const bloque = crear('div', 'temas-resenas');
        bloque.append(crear('p', 'temas-titulo', 'Qué elogian y qué critican'));
        const lista = crear('ul', 'temas-lista');
        const maximo = Math.max(1, ...temas.map(([, aFavor, enContra]) => aFavor + enContra));
        const ancho = n => Math.round(1000 * n / maximo) / 10 + '%';
        temas.forEach(([tema, aFavor, enContra]) => {
            const li = crear('li', 'tema');
            const nombre = NOMBRES_TEMAS[tema];
            const barra = crear('span', 'tema-barra');
            barra.setAttribute('aria-hidden', 'true');
            const elogio = crear('span', 'tema-elogio');
            elogio.style.width = ancho(aFavor);
            const critica = crear('span', 'tema-critica');
            critica.style.width = ancho(enContra);
            barra.append(elogio, critica);
            const cifras = crear('span', 'tema-cifras');
            if (aFavor) cifras.append(crear('span', 'cifra-elogio', `${aFavor} ${aFavor === 1 ? 'elogio' : 'elogios'}`));
            if (aFavor && enContra) cifras.append(crear('span', 'separador', ' · '));
            if (enContra) cifras.append(crear('span', 'cifra-critica', `${enContra} ${enContra === 1 ? 'crítica' : 'críticas'}`));
            li.append(crear('span', 'tema-nombre', nombre.charAt(0).toUpperCase() + nombre.slice(1)), barra, cifras);
            lista.append(li);
        });
        bloque.append(lista, crear('p', 'nota-ia', `De ${total} reseñas de AniList: cada una cuenta una vez por tema.`));
        return bloque;
    }

    // Si la ficha no bajó (sin conexión, por ejemplo): se avisa con un botón para intentar otra vez
    function avisoSinFicha(o){
        const aviso = crear('p', 'sin-enlaces', 'No se pudo cargar el resto de la ficha. ');
        const boton = crear('button', 'boton-secundario', 'Reintentar');
        boton.type = 'button';
        boton.addEventListener('click', () => {
            pintarComunidad(o, null);
            pintarDondeLeer(o, null);
            completarFicha(o);
        });
        aviso.append(boton);
        return aviso;
    }

    // ---------- Recomendaciones de los lectores ("si te gustó…") ----------
    // «Más de …»: otras obras del catálogo de las mismas personas (lo arma scripts/lista.mjs).
    // Un bloque por grupo; si quien escribe y quien dibuja comparten las mismas obras, van juntos.
    function pintarMismoAutor(o, f){
        const bloque = $('bloqueMismoAutor');
        const grupos = (f && !f.fallo && Array.isArray(f.masDelAutor)) ? f.masDelAutor : [];
        const partes = [];
        for (const g of grupos){
            const otras = (Array.isArray(g.obras) ? g.obras : []).map(id => porId.get(id)).filter(x => x && x.id !== o.id);
            const autores = (Array.isArray(g.autores) ? g.autores : []).filter(Boolean);
            if (!otras.length || !autores.length) continue;
            const lista = crear('ul', 'recomendadas');
            lista.append(...otras.map(obra => {
                const li = document.createElement('li');
                const a = crear('a', 'mini-obra');
                a.href = hashObra(obra.id);
                a.dataset.obra = obra.id;
                const portada = crear('span', 'mini-portada');
                colorDePlaca(portada, obra);
                portada.append(imagenPortada(obra, '54px'));
                const datos = crear('span', 'mini-datos');
                datos.append(etiquetaTipo(obra.tipo));
                if (obra.inicio) datos.append(crear('span', null, obra.inicio.slice(0, 4)));
                const texto = crear('span', 'mini-texto');
                texto.append(crear('span', 'mini-titulo', obra.titulo), datos);
                a.append(portada, texto);
                li.append(a);
                return li;
            }));
            partes.push(crear('h3', null, `Más de ${enumerar(autores)}`), lista);
        }
        bloque.replaceChildren(...partes);
        bloque.hidden = partes.length === 0;
    }

    // ---------- Anime: sus adaptaciones y dónde verlas (las arma scripts/relaciones.mjs) ----------
    // Cada título lleva a su página de AniList. «Dónde verlo» muestra los servicios que llegan a
    // Latinoamérica y España; si no está en ninguno, nombra los de otros países (sin enlace).
    const enlaceAfuera = (texto, url) => {
        const a = crear('a', null, texto);
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        return a;
    };
    function pintarAnime(o, f){
        const bloque = $('bloqueAnime');
        const a = (f && !f.fallo && f.anime) || null;
        const animes = a && Array.isArray(a.obras) ? a.obras.filter(x => x && x.titulo && Number.isInteger(x.anilist)) : [];
        if (!animes.length){
            bloque.replaceChildren();
            bloque.hidden = true;
            return;
        }
        const lista = crear('ul', 'lista-anime');
        lista.append(...animes.map(x => {
            const li = document.createElement('li');
            li.append(enlaceAfuera(x.titulo, `https://anilist.co/anime/${x.anilist}`));
            const datos = [x.formato, x.anio, x.episodios && `${formatoNumero.format(x.episodios)} episodios`, x.estado].filter(Boolean);
            if (datos.length) li.append(' ', crear('span', 'anime-datos', datos.join(' · ')));
            return li;
        }));
        const partes = [crear('h3', null, 'Anime'), lista];
        if (a.mas > 0){
            const mas = crear('p', 'nota-ficha');
            mas.append(enlaceAfuera(`y ${a.mas} más en AniList`, `https://anilist.co/manga/${o.ids.anilist}`));
            partes.push(mas);
        }
        // Dónde verlo: solo si ya se estrenó alguna (las que están por estrenar no tienen dónde)
        const ver = Array.isArray(a.ver) ? a.ver.filter(s => s && s.sitio && /^https:\/\//.test(s.url || '')) : [];
        const otros = Array.isArray(a.otros) ? a.otros.filter(Boolean) : [];
        if (ver.length || otros.length || animes.some(x => x.estado !== 'por estrenar')){
            const grupo = crear('div', 'grupo-lectura');
            grupo.append(crear('h4', null, 'Dónde verlo'));
            if (ver.length){
                const sitios = crear('ul', 'donde-leer');
                sitios.append(...ver.map(s => {
                    const li = document.createElement('li');
                    li.append(enlaceAfuera(s.sitio, s.url));
                    return li;
                }));
                grupo.append(sitios, crear('p', 'nota-ficha', 'Según AniList. Lo que tiene cada servicio cambia según el país.'));
            } else if (otros.length){
                grupo.append(crear('p', 'sin-enlaces', `No lo encontramos en servicios que lleguen a Latinoamérica o España. AniList lo ubica en ${enumerar(otros)}.`));
            } else {
                grupo.append(crear('p', 'sin-enlaces', 'No encontramos dónde verlo oficialmente.'));
            }
            partes.push(grupo);
        }
        bloque.replaceChildren(...partes);
        bloque.hidden = false;
    }

    // ---------- Orden de lectura: precuelas y secuelas en orden, e historias relacionadas ----------
    // Las del catálogo abren su ficha; las demás, su página de AniList (como «Si te gustó…»).
    // La obra que estás viendo va en su lugar, marcada con «Estás aquí».
    function miniRelacionada(n, { aqui = false, paso = 0, relacion = '' } = {}){
        const propia = porAniList.get(n.anilist);
        const li = document.createElement('li');
        const el = crear(aqui ? 'div' : 'a', aqui ? 'mini-obra aqui' : 'mini-obra');
        const portada = crear('span', 'mini-portada');
        const texto = crear('span', 'mini-texto');
        const datos = crear('span', 'mini-datos');
        if (propia){
            if (!aqui){
                el.href = hashObra(propia.id);
                el.dataset.obra = propia.id;
            }
            colorDePlaca(portada, propia);
            portada.append(imagenPortada(propia, '46px'));
        } else {
            el.href = `https://anilist.co/manga/${n.anilist}`;
            el.target = '_blank';
            el.rel = 'noopener noreferrer';
            if (n.portada) portada.append(imagenPortada({ portada: n.portada }, '46px'));
        }
        if (paso) portada.append(crear('span', 'paso', String(paso)));
        const anio = propia ? (propia.inicio || '').slice(0, 4) : (n.anio ? String(n.anio) : '');
        datos.append(etiquetaTipo(propia ? propia.tipo : (TIPOS[n.tipo] ? n.tipo : 'manga')));
        if (anio) datos.append(crear('span', null, anio));
        if (n.formato === 'one-shot') datos.append(crear('span', null, 'one-shot'));
        if (relacion) datos.append(crear('span', null, relacion));
        if (aqui) datos.append(crear('span', 'aqui-texto', 'Estás aquí'));
        else if (!propia) datos.append(crear('span', 'fuera', 'en AniList'));
        texto.append(crear('span', 'mini-titulo', propia ? propia.titulo : n.titulo), datos);
        el.append(portada, texto);
        li.append(el);
        return li;
    }

    function pintarLectura(o, f){
        const bloque = $('bloqueLectura');
        const l = (f && !f.fallo && f.lectura) || null;
        const valida = n => n && Number.isInteger(n.anilist) && (porAniList.has(n.anilist) || n.titulo);
        const orden = l && Array.isArray(l.orden) ? l.orden.filter(valida) : [];
        const relacionadas = l && Array.isArray(l.relacionadas) ? l.relacionadas.filter(valida) : [];
        const partes = [];
        if (orden.length >= 2 && orden.some(n => n.anilist === o.ids.anilist)){
            const lista = crear('ol', 'recomendadas orden-lectura');
            lista.setAttribute('role', 'list');      // Safari no la anuncia como lista sin viñetas
            lista.append(...orden.map((n, i) => miniRelacionada(n, { aqui: n.anilist === o.ids.anilist, paso: i + 1 })));
            partes.push(crear('h3', null, 'Orden de lectura'), lista);
        }
        if (relacionadas.length){
            const lista = crear('ul', 'recomendadas');
            lista.append(...relacionadas.map(n => miniRelacionada(n, { relacion: n.relacion })));
            partes.push(crear('h3', null, 'Historias relacionadas'), lista);
            if (l.masRelacionadas > 0){
                const mas = crear('p', 'nota-ficha');
                mas.append(enlaceAfuera(`y ${l.masRelacionadas} más en AniList`, `https://anilist.co/manga/${o.ids.anilist}`));
                partes.push(mas);
            }
        }
        bloque.replaceChildren(...partes);
        bloque.hidden = partes.length === 0;
    }

    // ---------- Compartir una obra ----------
    // En el celular abre el menú de compartir del sistema; en el PC copia el enlace y lo avisa.
    // El enlace es el de la página propia de la obra (obra/<id>/, la arma scripts/paginas.mjs):
    // al compartirlo en WhatsApp o Discord salen su portada y su título.
    const ID_PAGINA = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    const enlaceObra = o => ID_PAGINA.test(o.id)
        ? new URL(`/obra/${o.id}/`, location.origin).href
        : new URL(`${location.pathname}#catalogo?obra=${encodeURIComponent(o.id)}`, location.origin).href;
    let temporizadorCompartir = null;
    function avisarCompartir(texto){
        const aviso = $('avisoCompartir');
        aviso.textContent = texto;
        clearTimeout(temporizadorCompartir);
        if (texto) temporizadorCompartir = setTimeout(() => { aviso.textContent = ''; }, 5000);
    }
    $('fichaCompartir').addEventListener('click', async () => {
        const o = porId.get(fichaAbierta);
        if (!o) return;
        const url = enlaceObra(o);
        if (navigator.share && window.matchMedia('(pointer: coarse)').matches){
            try {
                await navigator.share({ title: `${o.titulo} | Frozen Project`, url });
                return;
            } catch (error){
                if (error && error.name === 'AbortError') return;      // la persona cerró el menú
            }
        }
        try {
            await navigator.clipboard.writeText(url);
            avisarCompartir('Enlace copiado');
        } catch (error){
            avisarCompartir(`No se pudo copiar; el enlace es ${url}`);
        }
    });

    // ---------- Sorpréndeme: una obra al azar entre las que cumplen tus filtros ----------
    // Si entre ellas hay al menos 3 bien valoradas (7,5 o más), sale una de esas.
    // No repite ninguna de las últimas 10.
    const ultimasSorpresas = [];
    $('sorprendeme').addEventListener('click', () => {
        const lista = resultados();
        if (!lista.length) return;
        const buenas = lista.filter(o => (puntaje(o) || 0) >= 75);
        let opciones = buenas.length >= 3 ? buenas : lista;
        const nuevas = opciones.filter(o => !ultimasSorpresas.includes(o.id));
        if (nuevas.length) opciones = nuevas;
        const elegida = opciones[Math.floor(Math.random() * opciones.length)];
        ultimasSorpresas.push(elegida.id);
        if (ultimasSorpresas.length > 10) ultimasSorpresas.shift();
        // Como al tocar una obra: Atrás cierra la ficha y el foco vuelve a este botón
        origenFicha = $('sorprendeme');
        Frozen.navegar(hashCatalogo(estado, elegida.id), { estado: { ficha: true } });
    });

    // ---------- Tecla «/»: lleva al buscador del catálogo ----------
    // No se activa mientras escribes en un campo ni con una ventana abierta.
    document.addEventListener('keydown', e => {
        if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
        const t = e.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        if (document.querySelector('dialog[open]')) return;
        e.preventDefault();
        if (Frozen.ruta().seccion !== 'catalogo') Frozen.navegar(hashCatalogo());
        inputBuscar.focus();
        inputBuscar.select();
    });

    function pintarRecomendadas(o, f){
        const c = f && !f.fallo ? f.comunidad : null;
        const recs = (c && Array.isArray(c.recomendaciones)) ? c.recomendaciones : [];
        const lista = $('fichaRecomendadas');
        $('bloqueRecomendadas').hidden = recs.length === 0;
        lista.replaceChildren(...recs.map(r => {
            const propia = porAniList.get(r.anilist);      // si está en el catálogo, abre su ficha
            const li = document.createElement('li');
            const a = crear('a', 'mini-obra');
            const portada = crear('span', 'mini-portada');
            const datos = crear('span', 'mini-datos');
            const texto = crear('span', 'mini-texto');
            if (propia){
                a.href = hashObra(propia.id);
                a.dataset.obra = propia.id;
                colorDePlaca(portada, propia);
                portada.append(imagenPortada(propia, '54px'));
                texto.append(crear('span', 'mini-titulo', propia.titulo), datos);
                datos.append(etiquetaTipo(propia.tipo), crear('span', null, `${formatoLectores.format(r.votos)} votos`));
            } else {
                a.href = `https://anilist.co/manga/${r.anilist}`;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                if (r.portada) portada.append(imagenPortada({ portada: r.portada }, '54px'));
                texto.append(crear('span', 'mini-titulo', r.titulo), datos);
                datos.append(etiquetaTipo(r.tipo), crear('span', null, `${formatoLectores.format(r.votos)} votos`),
                    crear('span', 'fuera', 'en AniList'));
            }
            a.append(portada, texto);
            li.append(a);
            return li;
        }));
    }

    // ---------- Vistas hace poco: las últimas fichas que abriste (solo en este navegador) ----------
    // Una fila sobre las portadas del catálogo, para volver a una obra que estabas comparando.
    // Aparece desde 2 obras; «Borrar» la vacía. Las tarjetas se reusan (así el foco puede volver a ellas).
    const CLAVE_VISTAS = 'frozen-project:vistas';
    const MAX_VISTAS = 12;
    const MIN_VISTAS = 2;
    const leerVistas = () => {
        try {
            const v = JSON.parse(localStorage.getItem(CLAVE_VISTAS) || '[]');
            return Array.isArray(v) ? [...new Set(v.filter(id => typeof id === 'string' && id.length <= 200))].slice(0, MAX_VISTAS) : [];
        } catch (error){ return []; }
    };
    let vistas = leerVistas();
    const tarjetasVistas = new Map();   // id -> { li, a }
    let ordenVistas = '';

    function anotarVista(id){
        vistas = [id, ...vistas.filter(x => x !== id)].slice(0, MAX_VISTAS);
        try { localStorage.setItem(CLAVE_VISTAS, JSON.stringify(vistas)); } catch (error){ /* sin almacenamiento: queda mientras la página está abierta */ }
        pintarVistas();
    }

    function tarjetaVista(o){
        let t = tarjetasVistas.get(o.id);
        if (!t){
            const li = document.createElement('li');
            const a = crear('a', 'vista-obra');
            a.dataset.obra = o.id;
            const portada = crear('span', 'vista-portada');
            colorDePlaca(portada, o);
            portada.append(imagenPortada(o, '64px'));
            a.append(portada, crear('span', 'vista-titulo', o.titulo));
            li.append(a);
            t = { li, a };
            tarjetasVistas.set(o.id, t);
        }
        t.a.href = hashCatalogo(estado, o.id);
        return t.li;
    }

    function pintarVistas(){
        const lista = vistas.map(id => porId.get(id)).filter(Boolean);
        const seccion = $('vistasRecientes');
        seccion.hidden = lista.length < MIN_VISTAS;
        const items = seccion.hidden ? [] : lista.map(tarjetaVista);
        const ids = seccion.hidden ? '' : lista.map(o => o.id).join('|');
        if (ids !== ordenVistas){
            $('listaVistas').replaceChildren(...items);
            ordenVistas = ids;
        }
    }

    $('borrarVistas').addEventListener('click', () => {
        vistas = [];
        try { localStorage.removeItem(CLAVE_VISTAS); } catch (error){ /* nada que borrar */ }
        pintarVistas();
        $('tituloCatalogo').focus();     // el botón desaparece con la fila
    });
    // Si abres fichas en otra pestaña, esta se pone al día
    window.addEventListener('storage', e => {
        if (e.key !== CLAVE_VISTAS && e.key !== null) return;
        vistas = leerVistas();
        if (datosListos) pintarVistas();
    });

    // ---------- Fichas: lo que no viene en la lista se baja al abrir cada obra ----------
    // datos/fichas/<id>.json (scripts/lista.mjs): fechas, capítulos, dónde leer y la opinión completa.
    // Quedan guardadas mientras la página está abierta, y empiezan a bajar apenas pasas el mouse
    // sobre una obra, la tocas o llegas a ella con el teclado: así casi siempre abren al instante.
    const fichas = new Map();      // id -> promesa con su ficha
    function cargarFicha(id){
        if (!fichas.has(id)){
            const promesa = fetch(`datos/fichas/${encodeURIComponent(id)}.json`, { cache: 'no-cache' })
                .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
            promesa.catch(() => fichas.delete(id));      // si falla, la próxima vez se intenta de nuevo
            fichas.set(id, promesa);
        }
        return fichas.get(id);
    }
    const obraDe = e => {
        const a = e.target && e.target.closest ? e.target.closest('a[data-obra]') : null;
        return a && porId.has(a.dataset.obra) ? a.dataset.obra : null;
    };
    const adelantarFicha = id => { if (id) cargarFicha(id).catch(() => {}); };
    let esperaAdelanto = 0;
    document.addEventListener('pointerover', e => {
        clearTimeout(esperaAdelanto);
        const id = obraDe(e);
        if (id && e.pointerType === 'mouse') esperaAdelanto = setTimeout(() => adelantarFicha(id), 120);
    }, { passive: true });
    document.addEventListener('pointerdown', e => adelantarFicha(obraDe(e)), { passive: true });
    document.addEventListener('focusin', e => adelantarFicha(obraDe(e)));

    // ---------- Ficha de una obra ----------
    function fila(dl, termino, valor){
        if (valor == null || valor === '') return;
        dl.append(crear('dt', null, termino), crear('dd', null, String(valor)));
    }

    function abrirFicha(id){
        const o = porId.get(id);
        if (!o){
            // Enlace a una obra que ya no está: se queda en el catálogo (o en la biblioteca)
            Frozen.navegar(hashSinFicha(), { reemplazar: true });
            return;
        }
        if (fichaAbierta === id && ficha.open) return;
        if (fichaAbierta !== id) avisarFicha('');
        fichaAbierta = id;
        ultimaObra = id;
        anotarVista(id);
        pintarBotonesFicha(id);

        const portada = $('fichaPortada');
        portada.style.removeProperty('--color-placa');
        colorDePlaca(portada, o);
        const img = imagenPortada(o, '(max-width: 768px) 104px, 210px');
        img.loading = 'eager';
        img.alt = `Portada de ${o.titulo}`;
        portada.replaceChildren(img);

        $('fichaTitulo').textContent = o.titulo;
        // Otros títulos: el romanizado y el original (este marcado con su idioma, para los lectores de pantalla)
        const igual = (a, b) => a.toLowerCase() === b.toLowerCase();
        const romaji = o.titulos && o.titulos.romaji;
        const nativo = o.titulos && o.titulos.nativo;
        const partes = [];
        if (romaji && !igual(romaji, o.titulo)) partes.push(document.createTextNode(romaji));
        if (nativo && !igual(nativo, o.titulo) && !(romaji && igual(nativo, romaji))){
            const original = crear('span', null, nativo);
            original.lang = IDIOMA_ORIGINAL[o.tipo];
            partes.push(original);
        }
        const otrosTitulos = $('fichaOtrosTitulos');
        otrosTitulos.replaceChildren(...partes.flatMap((p, i) => i ? [' / ', p] : [p]));
        otrosTitulos.hidden = partes.length === 0;

        const etiquetas = [etiquetaTipo(o.tipo)];
        if (ESTADOS[o.estado]) etiquetas.push(crear('span', 'etiqueta-estado', ESTADOS[o.estado]));
        $('fichaEtiquetas').replaceChildren(...etiquetas);

        // Lo que trae la lista se ve al instante; lo demás llega con la ficha de la obra
        pintarDatos(o, null);
        pintarComunidad(o, null);
        pintarDondeLeer(o, null);
        pintarAnime(o, null);
        pintarLectura(o, null);
        pintarMismoAutor(o, null);
        pintarRecomendadas(o, null);
        avisarCompartir('');

        $('fichaAniList').href = `https://anilist.co/manga/${o.ids.anilist}`;

        if (!ficha.open){
            ficha.showModal();
            document.body.classList.add('ficha-abierta');
        }
        ficha.scrollTop = 0;
        Frozen.cambiarTitulo(o.titulo);
        completarFicha(o);
    }

    // Cuando llega la ficha (si sigue abierta la misma obra), se completa todo
    async function completarFicha(o){
        let f;
        try { f = await cargarFicha(o.id); }
        catch (error){ f = { fallo: true }; }
        if (fichaAbierta !== o.id || !ficha.open) return;
        pintarDatos(o, f);
        pintarComunidad(o, f);
        pintarDondeLeer(o, f);
        pintarAnime(o, f);
        pintarLectura(o, f);
        pintarMismoAutor(o, f);
        pintarRecomendadas(o, f);
    }

    // Quién la creó: "Tatsuki Fujimoto", o con lo que hizo cada uno si son varios
    // ("Chugong (historia original) y DUBU (arte)"). El nombre no se corta entre dos líneas,
    // lo que hizo va en un tono más suave y el nombre original aparece al pasar el mouse.
    function textoAutores(autores){
        const solo = autores.length === 1 && autores[0].rol === 'historia y arte';
        const partes = [];
        autores.forEach((a, i) => {
            if (i) partes.push(document.createTextNode(i === autores.length - 1 ? ' y ' : ', '));
            const nombre = crear('span', 'autor', a.nombre);
            if (a.nativo) nombre.title = a.nativo;
            partes.push(nombre);
            if (!solo && a.rol) partes.push(document.createTextNode(' '), crear('span', 'autor-rol', `(${a.rol})`));
        });
        return partes;
    }

    // Tiempo de lectura, aproximado: en el manga, unos 45 minutos por tomo (así no importa si sus
    // capítulos son largos o de una página); en manhwa y manhua, que se leen por capítulos, unos 5
    // minutos por capítulo. "unas 30 horas" (de 10 horas para arriba, de 5 en 5)
    const MINUTOS_POR_TOMO = 45;
    const MINUTOS_POR_CAPITULO = 5;
    function textoLectura(tipo, tomos, capitulos){
        const minutos = tipo === 'manga' && tomos > 0 ? tomos * MINUTOS_POR_TOMO
            : capitulos > 0 ? capitulos * MINUTOS_POR_CAPITULO : 0;
        if (!minutos) return '';
        if (minutos < 60) return 'menos de una hora';
        const horas = minutos / 60;
        if (horas < 1.5) return 'una hora';
        if (horas < 10) return `unas ${Math.round(horas)} horas`;
        return `unas ${formatoNumero.format(Math.round(horas / 5) * 5)} horas`;
    }

    // Quién la creó, fechas, capítulos, tomos, tiempo de lectura, géneros y etiquetas (los autores,
    // el fin, los capítulos y los tomos vienen en la ficha)
    // Mientras llega la ficha (f es null), «Creado por», «Capítulos», «Tomos» (en el manga casi todas
    // los tienen; en el manhwa y el manhua, pocas) y «Para leerla» guardan su lugar con una barrita:
    // así, al llegar, los géneros y las etiquetas no saltan hacia abajo. Si no se pudo cargar
    // (f.fallo), solo quedan los datos que ya había.
    function filaCargando(dl, termino){
        const dt = crear('dt', null, termino);
        const dd = document.createElement('dd');
        dd.append(crear('span', 'dato-cargando'));
        dt.setAttribute('aria-hidden', 'true');
        dd.setAttribute('aria-hidden', 'true');
        dl.append(dt, dd);
    }

    function pintarDatos(o, f){
        const dl = $('fichaDatos');
        dl.replaceChildren();
        if (!f) filaCargando(dl, 'Creado por');
        else if (Array.isArray(f.autores) && f.autores.length){
            const dd = document.createElement('dd');
            dd.append(...textoAutores(f.autores));
            dl.append(crear('dt', null, 'Creado por'), dd);
        }
        fila(dl, 'Salió', textoFecha(o.inicio));
        if (!f){
            filaCargando(dl, 'Capítulos');
            if (o.tipo === 'manga') filaCargando(dl, 'Tomos');
            filaCargando(dl, 'Para leerla');
        }
        // Si ya tiene fecha para su final (Seraph of the End: 4 de diciembre de 2026), «Termina»
        if (f && f.fin) fila(dl, String(f.fin) > new Date().toISOString().slice(0, 10) ? 'Termina' : 'Terminó', textoFecha(f.fin));
        // Capítulos y tomos: los de AniList si ya terminó; si sigue saliendo, los publicados
        // hasta ahora según MangaUpdates, Kitsu o MangaDex (los actualiza la tarea de lunes a viernes)
        const c = (f && f.comunidad) || {};
        const publicados = c.publicados || {};
        const hastaAhora = o.estado === 'terminado' ? '' : ' hasta ahora';
        const numero = n => formatoNumero.format(n);
        if (f){
            if (f.capitulos) fila(dl, 'Capítulos', numero(f.capitulos));
            else if (publicados.ultimo) fila(dl, 'Capítulos', numero(publicados.ultimo) + hastaAhora);
            if (f.tomos) fila(dl, 'Tomos', numero(f.tomos));
            else if (publicados.tomos) fila(dl, 'Tomos', numero(publicados.tomos) + hastaAhora);
            const lectura = textoLectura(o.tipo, f.tomos || publicados.tomos, f.capitulos || publicados.ultimo);
            if (lectura) fila(dl, 'Para leerla', lectura + hastaAhora);
        }
        fila(dl, 'Géneros', o.generos.map(g => GENEROS[g]).filter(Boolean).join(', '));

        // Etiquetas votadas por los lectores: cada una lleva al catálogo filtrado por ella
        // (con su porcentaje de acuerdo cuando llega la ficha; mientras tanto, solo sus nombres)
        const etiquetasObra = (Array.isArray(c.etiquetas) ? c.etiquetas : etiquetasDe(o)).slice(0, 8);
        if (etiquetasObra.length){
            const lista = crear('ul', 'etiquetas-votadas');
            etiquetasObra.forEach(e => {
                const li = document.createElement('li');
                const a = document.createElement('a');
                a.href = hashCatalogo({ tipo: '', generos: [], orden: estado.orden, etiqueta: e.id });
                const nombre = crear('span', null, e.nombre);
                if (e.en) nombre.lang = 'en';
                a.append(nombre);
                if (Number.isFinite(e.voto)) a.append(crear('span', 'voto', `${e.voto} %`));
                li.append(a);
                lista.append(li);
            });
            const dd = document.createElement('dd');
            dd.append(lista);
            dl.append(crear('dt', null, 'Etiquetas'), dd);
        }
    }

    // Dónde leer: solo lugares oficiales, agrupados por idioma
    function pintarDondeLeer(o, f){
        const dondeLeer = $('fichaDondeLeer');
        if (!f){
            dondeLeer.replaceChildren(crear('p', 'sin-enlaces', 'Cargando dónde leerla…'));
            return;
        }
        if (f.fallo){
            dondeLeer.replaceChildren(crear('p', 'sin-enlaces', 'No se pudo cargar dónde leerla.'));
            return;
        }
        const enlaces = (f.enlaces || []).map(e => ({ ...e, tipo: e.tipo || 'leer' }));
        // El idioma original solo se muestra si no hay dónde leerla en español o en inglés
        const hayTraduccion = enlaces.some(e => e.tipo === 'leer');
        const grupos = GRUPOS_LECTURA.map(g => ({ ...g, enlaces: enlaces.filter(g.cumple) }))
            .filter(g => g.enlaces.length && !(hayTraduccion && g.titulo === 'En su idioma original'));
        if (grupos.length){
            dondeLeer.replaceChildren(...grupos.map(g => {
                const bloque = crear('div', 'grupo-lectura');
                const lista = crear('ul', 'donde-leer');
                g.enlaces.forEach(e => {
                    const li = document.createElement('li');
                    const a = crear('a', null, e.sitio);
                    a.href = e.url;
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                    if (g.conIdioma && IDIOMAS[e.idioma]) a.append(crear('span', 'idioma', `(${IDIOMAS[e.idioma]})`));
                    li.append(a);
                    lista.append(li);
                });
                bloque.append(crear('h4', null, g.titulo), lista);
                return bloque;
            }));
        } else {
            dondeLeer.replaceChildren(crear('p', 'sin-enlaces', 'No encontramos dónde leerla oficialmente.'));
        }
        // Si solo hay sitios en el idioma original, se avisa antes de mostrarlos
        if (grupos.length && grupos.every(g => g.titulo === 'En su idioma original')){
            dondeLeer.prepend(crear('p', 'sin-enlaces', 'No encontramos una edición oficial en español ni en inglés.'));
        }
    }

    // Cierra la ficha porque cambió la dirección (Atrás, otro apartado...)
    function cerrarFichaPorRuta(){
        fichaAbierta = null;
        if (ficha.open){
            ignorarCierre = true;
            ficha.close();
        }
        document.body.classList.remove('ficha-abierta');
    }

    // La persona cerró la ficha (×, Esc o tocando afuera): la dirección vuelve a como estaba.
    // El aviso "close" llega un instante después; si para entonces la ficha ya se volvió
    // a abrir (Atrás y Adelante muy rápido), no se toca nada.
    ficha.addEventListener('close', () => {
        const porRuta = ignorarCierre;
        ignorarCierre = false;
        if (ficha.open) return;
        document.body.classList.remove('ficha-abierta');
        fichaAbierta = null;
        if (porRuta) return;
        if (!Frozen.ruta().params.has('obra')) return;
        if (history.state && history.state.ficha) volverAtras();
        else Frozen.navegar(hashSinFicha(), { reemplazar: true });
    });

    $('fichaCerrar').addEventListener('click', () => ficha.close());
    ficha.addEventListener('click', e => { if (e.target === ficha) ficha.close(); });

    // ---------- Seguir la dirección ----------
    function aplicarRuta(ruta){
        if (!datosListos) return;
        const obra = ruta.params.get('obra');
        if (ruta.seccion === 'catalogo'){
            estado = estadoDesdeParams(ruta.params);
            pintar();
        } else if (ruta.seccion === 'biblioteca'){
            vistaBib = vistaDesdeParams(ruta.params);
            pintarBiblioteca();
        }
        if (obra && (ruta.seccion === 'catalogo' || ruta.seccion === 'biblioteca')) abrirFicha(obra);
        else cerrarFichaPorRuta();
        // Al cerrar una ficha, el foco regresa a la portada que la abrió (o, si llegaste
        // directo a la ficha con un enlace, a esa misma obra en el catálogo o la biblioteca).
        // Si se cerró porque fuiste a otro apartado (p. ej. «Cómo se calcula» lleva a «Sobre el
        // sitio»), o esa portada ya no se ve, el foco va al título del apartado que quedó a la vista.
        if (!obra && ultimaObra){
            const visible = el => el && el.isConnected && el.offsetParent !== null;
            const tarjeta = ruta.seccion === 'biblioteca' ? tarjetasBib.get(ultimaObra) : tarjetas.get(ultimaObra);
            if (visible(origenFicha)) origenFicha.focus({ preventScroll: true });
            else if (tarjeta && visible(tarjeta.a)) tarjeta.a.focus();
            else {
                const titulo = document.querySelector(`.seccion[data-seccion="${ruta.seccion}"] h2[tabindex="-1"]`);
                if (titulo) titulo.focus({ preventScroll: true });
            }
            origenFicha = null;
            ultimaObra = null;
        }
        terminarDeVolver();
    }

    window.addEventListener('frozen:ruta', e => aplicarRuta(e.detail));

    // Abrir una ficha deja una entrada en el historial: Atrás la cierra
    function alTocarObra(e){
        const a = e.target.closest('a[data-obra]');
        if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (volviendo) return;          // la ficha anterior todavía se está cerrando
        // Si la tocaste dentro de otra ficha (recomendadas, del mismo autor, orden de lectura), ese
        // enlace desaparece al cambiar la ficha: el foco, al cerrar, vuelve a lo que abrió la primera
        if (!ficha.open) origenFicha = a;
        Frozen.navegar(a.getAttribute('href'), { estado: { ficha: true } });
    }
    rejilla.addEventListener('click', alTocarObra);
    rejillaBib.addEventListener('click', alTocarObra);
    $('listaPopulares').addEventListener('click', alTocarObra);
    $('fichaRecomendadas').addEventListener('click', alTocarObra);
    $('bloqueMismoAutor').addEventListener('click', alTocarObra);
    $('bloqueLectura').addEventListener('click', alTocarObra);
    $('listaVistas').addEventListener('click', alTocarObra);
    $('quitarEtiqueta').addEventListener('click', quitarEtiqueta);

    // ---------- Controles ----------
    $('filtroPublicacion').addEventListener('change', e => {
        if (e.target.name === 'publicacion') cambiarEstado({ publicacion: e.target.value });
    });
    $('filtroAnime').addEventListener('click', () => cambiarEstado({ anime: !estado.anime }));
    $('filtroEspanol').addEventListener('click', () => cambiarEstado({ espanol: !estado.espanol }));
    $('filtroAnio').addEventListener('change', e => cambiarEstado({ anio: e.target.value }));
    $('filtroLargo').addEventListener('change', e => cambiarEstado({ largo: e.target.value }));
    listaOcultar.addEventListener('change', () => {
        cambiarEstado({ sin: [...listaOcultar.querySelectorAll('input:checked')].map(i => i.value) });
    });

    $('filtroTipo').addEventListener('change', e => {
        if (e.target.name === 'tipo') cambiarEstado({ tipo: e.target.value });
    });

    selectOrden.addEventListener('change', () => cambiarEstado({ orden: selectOrden.value }));

    // Buscador: filtra mientras escribes (con una pausa corta para no repintar en cada letra)
    const textoBuscado = () => inputBuscar.value.replace(/\s+/g, ' ').trim().slice(0, MAX_BUSQUEDA);
    inputBuscar.addEventListener('input', () => {
        clearTimeout(esperaBusqueda);
        esperaBusqueda = setTimeout(() => {
            if (textoBuscado() !== estado.q) cambiarEstado({ q: textoBuscado() });
        }, 150);
    });
    inputBuscar.addEventListener('keydown', e => {
        if (e.key === 'Enter'){
            clearTimeout(esperaBusqueda);
            if (textoBuscado() !== estado.q) cambiarEstado({ q: textoBuscado() });
            // En el celular se cierra el teclado para ver los resultados
            if (window.matchMedia('(pointer: coarse)').matches) inputBuscar.blur();
        } else if (e.key === 'Escape' && inputBuscar.value){
            e.preventDefault();
            borrarBusqueda();
        }
    });
    // Atajo: "/" lleva al buscador cuando estás en el catálogo
    document.addEventListener('keydown', e => {
        if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || ficha.open) return;
        if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
        if (Frozen.ruta().seccion !== 'catalogo') return;
        e.preventDefault();
        inputBuscar.focus();
        inputBuscar.select();
    });

    $('botonesColecciones').addEventListener('click', e => {
        const boton = e.target.closest('[data-col]');
        if (!boton || boton.disabled) return;
        cambiarEstado({ col: estado.col === boton.dataset.col ? '' : boton.dataset.col });
    });

    zonaGeneros.addEventListener('click', e => {
        const boton = e.target.closest('.chip');
        if (!boton || boton.disabled) return;
        const g = boton.dataset.genero;
        const generos = estado.generos.includes(g)
            ? estado.generos.filter(x => x !== g)
            : [...estado.generos, g];
        cambiarEstado({ generos });
    });

    quitarGeneros.addEventListener('click', quitarTodosLosGeneros);

    // Celular: «Filtros» despliega el estado, el anime, el español, el año, la extensión y los géneros
    function abrirFiltros(abrir){
        filtros.classList.toggle('filtros-abiertos', abrir);
        botonFiltros.setAttribute('aria-expanded', String(abrir));
    }
    botonFiltros.addEventListener('click', () => abrirFiltros(!filtros.classList.contains('filtros-abiertos')));

    // ---------- Cargar los datos ----------
    function mostrarError(){
        const li = crear('li', 'estado-lista');
        li.append(crear('strong', null, 'No se pudo cargar el catálogo.'), crear('span', null, 'Revisa tu conexión y vuelve a intentarlo.'), document.createElement('br'));
        const boton = crear('button', 'boton-secundario', 'Reintentar');
        boton.type = 'button';
        boton.addEventListener('click', reintentar);
        li.append(boton);
        rejilla.replaceChildren(li);
        conteo.textContent = '';
        const enBib = li.cloneNode(true);
        enBib.querySelector('button').addEventListener('click', reintentar);
        rejillaBib.replaceChildren(enBib);
        if (!datosListos) listaOcultar.replaceChildren(crear('p', 'ayuda-filtro', 'No se pudieron cargar los géneros.'));
    }

    // «Reintentar» desaparece al empezar a cargar: el foco pasa al título del apartado
    function reintentar(){
        cargar();
        const titulo = document.querySelector('.seccion:not([hidden]) h2[tabindex="-1"]');
        if (titulo) titulo.focus({ preventScroll: true });
    }

    async function cargar(){
        rejilla.replaceChildren(crear('li', 'estado-lista', 'Cargando el catálogo…'));
        rejillaBib.replaceChildren(crear('li', 'estado-lista', 'Cargando tu biblioteca…'));
        if (!datosListos) listaOcultar.replaceChildren(crear('p', 'ayuda-filtro', 'Cargando los géneros…'));
        try {
            const [respuesta, datosPopulares] = await Promise.all([fetch('datos/lista.json', { cache: 'no-cache' }), cargarPopulares()]);
            if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
            const datos = await respuesta.json();
            comunidad = datos.comunidad || null;
            diario = leerDiario(datosPopulares, comunidad);
            // Las portadas vienen sin el principio de la dirección (es igual en todas): se completa aquí
            const prefijo = typeof datos.portadas === 'string' ? datos.portadas : '';
            obras = (datos.obras || [])
                .map(o => (o && typeof o.portada === 'string' && !/^https?:\/\//.test(o.portada)) ? { ...o, portada: prefijo + o.portada } : o)
                .filter(o => o && o.id && o.titulo && o.portada && TIPOS[o.tipo] && Array.isArray(o.generos));
            porId = new Map(obras.map(o => [o.id, o]));
            porAniList = new Map(obras.filter(o => o.ids && o.ids.anilist).map(o => [o.ids.anilist, o]));
            etiquetasConocidas = new Map(Object.entries(datos.etiquetas || {}).map(([id, e]) => [id, { nombre: (e && e.nombre) || id, en: Boolean(e && e.en) }]));
            puestoPopularidad = new Map([...obras].sort(ORDENES.populares).map((o, i) => [o.id, i + 1]));
            construirTarjetas();
            construirIndiceBusqueda();
            construirChips();
            construirColecciones();
            construirChipsBiblioteca();
            pintarPopulares(datosPopulares);
            pintarFechaDatos(datos.actualizado);
            datosListos = true;

            const ruta = Frozen.ruta();
            // Si llegas con filtros puestos (por ejemplo desde un enlace), en celular se ven desplegados
            if (ruta.seccion === 'catalogo' && filtrosPuestos(estadoDesdeParams(ruta.params))) abrirFiltros(true);
            aplicarRuta(ruta);
        } catch (error){
            mostrarError();
        }
    }

    construirBotonesFicha();
    cargar();
})();
