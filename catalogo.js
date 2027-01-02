/* ===================================
   FROZEN PROJECT: catálogo de obras
   Lee datos/lista.json (la lista liviana del catálogo, ver scripts/lista.mjs), arma los
   filtros por tipo y género, ordena por popularidad, puntaje o fecha de salida, y abre la
   ficha de cada obra: lo que no viene en la lista (dónde leer, la opinión completa, el
   resumen y las recomendaciones) se baja al abrirla, de datos/fichas/<id>.json. La ficha ocupa la
   página, encima del apartado de donde vienes, y al volver sigues por donde ibas.
   Los filtros viven en la dirección de la página, por ejemplo
   #catalogo?q=frieren&tipo=manga&generos=accion,fantasia&orden=fecha-desc
   así un enlace compartido abre el catálogo tal como lo dejaste. El buscador (q)
   encuentra cada obra por cualquiera de sus nombres: en español, inglés, romaji,
   su idioma original o sus otros títulos (de datos/nombres.json, que se baja al ir a
   buscar), sin importar tildes ni mayúsculas.
   Las novelas japonesas se cuentan por tomos y lo demás por capítulos: en ellas, o.cap son sus
   tomos y «el capítulo por el que vas» es el tomo. Las coreanas y casi todas las chinas salieron
   en internet y van por capítulos (o.caps). Estas no están en AniList: vienen de MangaUpdates
   (scripts/novelas.mjs), con su idioma en o.idioma y su número en o.ids.mu.
   También pinta el Inicio, "Mi biblioteca" (#biblioteca?ver=leyendo) y los botones de la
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
    const TIPOS = { manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', novela: 'Novela' };
    const esNovela = o => Boolean(o) && o.tipo === 'novela';
    // Las novelas que no son japonesas dicen de dónde son
    const DE_DONDE = { ko: 'Novela coreana', zh: 'Novela china', en: 'Novela en inglés' };
    const nombreTipo = o => (esNovela(o) && DE_DONDE[o.idioma]) || TIPOS[o.tipo];
    // El número de una obra: el de AniList o, si no está ahí, el de MangaUpdates en negativo (como en scripts/analisis.mjs)
    const numeroDe = o => { const ids = (o && o.ids) || {}; return ids.anilist || (ids.mu ? -ids.mu : null); };
    const enAniList = o => Boolean(o && o.ids && o.ids.anilist);
    // Cómo se cuenta cada obra: «el tomo 3» de una novela japonesa, «el capítulo 3» de lo demás
    const porTomos = o => esNovela(o) && o.caps !== 1;
    const parte = (o, n = 1) => porTomos(o) ? (n === 1 ? 'tomo' : 'tomos') : (n === 1 ? 'capítulo' : 'capítulos');
    const ESTADOS = {
        'terminado': 'Terminada', 'en-publicacion': 'En publicación', 'pausado': 'En pausa',
        'cancelado': 'Cancelada', 'proximamente': 'Por estrenar'
    };
    const IDIOMAS = { es: 'español', en: 'inglés', ja: 'japonés', ko: 'coreano', zh: 'chino' };
    // Filtro «estado de la obra» del catálogo (?estado=…)
    const PUBLICACION = { 'en-publicacion': 'En publicación', 'terminado': 'Terminadas' };
    // Filtro «Salió» (?anio=…): desde ese año, o antes de 2000
    const ANIOS = { '': 'Año', '2024': 'Desde 2024', '2020': 'Desde 2020', '2015': 'Desde 2015', '2010': 'Desde 2010', '2000': 'Desde 2000', 'antes-2000': 'Antes de 2000' };
    // Filtro «Extensión» (?largo=…): por capítulos (los de AniList si ya terminó; si sigue saliendo, los publicados
    // hasta ahora) y, en las novelas, por tomos (en las que van por capítulos, 25 cuentan como un tomo: es lo que
    // trae uno, más o menos, en las que también salieron impresas)
    const CAPITULOS_POR_TOMO = 25;
    const LARGOS = { '': 'Extensión', 'cortas': 'Cortas: menos de 60 cap.', 'medianas': 'Medianas: de 60 a 150 cap.', 'largas': 'Largas: más de 150 cap.' };
    const anioCorto = a => !a ? ANIOS[''] : a === 'antes-2000' ? 'Antes 2000' : ANIOS[a];
    const largoCorto = l => !l ? LARGOS[''] : LARGOS[l].split(':')[0];
    const LARGOS_CORTOS = { 'cortas': 'Menos de 60 cap.', 'medianas': 'De 60 a 150 cap.', 'largas': 'Más de 150 cap.' };
    const LARGOS_NOVELA = { '': 'Extensión', 'cortas': 'Cortas: un tomo o 25 cap.', 'medianas': 'Medianas: de 2 a 9 tomos', 'largas': 'Largas: 10 tomos o más' };
    const LARGOS_CORTOS_NOVELA = { 'cortas': 'Un solo tomo', 'medianas': 'De 2 a 9 tomos', 'largas': '10 tomos o más' };
    const largoDe = o => {
        const n = o.cap;
        if (!Number.isFinite(n) || n <= 0) return '';         // sin un número confiable no entra en ninguna
        if (!esNovela(o)) return n < 60 ? 'cortas' : n <= 150 ? 'medianas' : 'largas';
        const tomos = porTomos(o) ? n : Math.ceil(n / CAPITULOS_POR_TOMO);
        return tomos === 1 ? 'cortas' : tomos < 10 ? 'medianas' : 'largas';
    };
    // Colecciones temáticas (?col=…): un atajo a un grupo de obras con algo en común. Las aclamadas y
    // las que dividen opiniones las marca scripts/lista.mjs (necesitan datos de la ficha); las demás
    // se calculan aquí. Una colección con menos de MIN_COLECCION obras no se muestra.
    const COLECCIONES = {
        'aclamadas': { nombre: 'Aclamadas en todas partes', ayuda: 'AniList, MyAnimeList, Kitsu y MangaUpdates le ponen 8,3 o más.' },
        'joyas': { nombre: 'Joyas poco conocidas', ayuda: 'Muy bien valoradas (8,2 o más) y entre el tercio menos leído del catálogo (las novelas, entre las japonesas y con menos de 5.000 lectores).' },
        'cortas': { nombre: 'Cortas y terminadas', ayuda: 'Ya terminaron y tienen menos de 60 capítulos (o un solo tomo, si es una novela): para leerlas de un tirón.' },
        'divisivas': { nombre: 'Dividen opiniones', ayuda: 'Al menos 1 de cada 10 lectores le pone 4 o menos.' },
        'mejorando': { nombre: 'Van mejorando', ayuda: 'Su puntaje subió en el último mes.' },
        'novelas-coreanas': { nombre: 'Novelas coreanas', ayuda: 'De aquí salen muchos manhwas: casi todas se publicaron primero en internet, por capítulos.' },
        'novelas-chinas': { nombre: 'Novelas chinas', ayuda: 'De cultivo, de época, danmei… Casi todas se publicaron primero en internet, por capítulos.' }
    };
    const MIN_COLECCION = 3;
    // Dónde leer, por grupos: primero en español, luego en inglés, los tomos y al final el idioma original
    const GRUPOS_LECTURA = [
        { titulo: 'En español', cumple: e => e.tipo === 'leer' && e.idioma === 'es', conIdioma: false },
        { titulo: 'En inglés', cumple: e => e.tipo === 'leer' && e.idioma === 'en', conIdioma: false },
        { titulo: 'Tomos impresos y digitales', cumple: e => e.tipo === 'tomos', conIdioma: true },
        { titulo: 'En su idioma original', cumple: e => e.tipo === 'original', conIdioma: true }
    ];
    const IDIOMA_ORIGINAL = { manga: 'ja', manhwa: 'ko', manhua: 'zh', novela: 'ja' };
    const idiomaOriginal = o => o.idioma || IDIOMA_ORIGINAL[o.tipo];
    const NOMBRES_FUENTES = { anilist: 'AniList', kitsu: 'Kitsu', mangaupdates: 'MangaUpdates', myanimelist: 'MyAnimeList' };
    const NOMBRES_TEMAS = {
        arte: 'el arte', historia: 'la historia', personajes: 'los personajes', ritmo: 'el ritmo', final: 'el final',
        accion: 'la acción', mundo: 'el mundo y su sistema', romance: 'el romance', humor: 'el humor', emocion: 'lo emotivo'
    };
    const TEMAS_CORTOS = {
        arte: 'Arte', historia: 'Historia', personajes: 'Personajes', ritmo: 'Ritmo', final: 'Final',
        accion: 'Acción', mundo: 'Mundo', romance: 'Romance', humor: 'Humor', emocion: 'Emoción'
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
    // tercio menos leído del catálogo. Las novelas se comparan entre ellas, porque en AniList siempre
    // tienen menos lectores que los mangas, y además deben tener menos de 5.000: las primeras que
    // entraron son las más leídas, y «Fate/Zero» no es poco conocida. Las que no están en AniList no
    // cuentan: de esas no se sabe cuántos lectores tienen en el mismo sitio que las demás
    const MAX_LECTORES_NOVELA_JOYA = 5000;
    const esJoya = o => {
        const p = puntaje(o);
        const confianza = op(o).confianza;
        return enAniList(o) && p != null && p >= 82 && Boolean(confianza) && confianza !== 'baja' && pocoLeidas.has(o.id)
            && (!esNovela(o) || popularidad(o) < MAX_LECTORES_NOVELA_JOYA);
    };
    const cumpleColeccion = (o, col) => {
        if (!col) return true;
        if (col === 'aclamadas') return op(o).acl === 1;
        if (col === 'joyas') return esJoya(o);
        if (col === 'cortas') return o.estado === 'terminado' && largoDe(o) === 'cortas';
        if (col === 'divisivas') return op(o).div === 1;
        if (col === 'mejorando'){ const c = cambioPuntaje(o); return Boolean(c && c.sube > 0); }
        if (col === 'novelas-coreanas') return esNovela(o) && o.idioma === 'ko';
        if (col === 'novelas-chinas') return esNovela(o) && o.idioma === 'zh';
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
    // si ya terminó; si sigue saliendo, los publicados hasta ahora según MangaUpdates, Kitsu o MangaDex).
    // En una novela japonesa, los tomos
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
    const hojaFiltros = $('hojaFiltros');       // los filtros, en el celular
    const zonaGeneros = $('zonaGeneros');
    const filtrosActivos = $('filtrosActivos');
    const botonFiltros = $('botonFiltros');
    const cuentaFiltros = $('cuentaFiltros');
    const selectOrden = $('orden');
    const inputBuscar = $('buscar');
    let esperaBusqueda = 0;
    const ficha = $('ficha');
    const enlaceMenuCatalogo = document.querySelector('.nav-link[data-seccion="catalogo"]');
    const enlaceMenuBiblioteca = document.querySelector('.nav-link[data-seccion="biblioteca"]');
    const enlacesExplorar = [$('explorarCatalogo'), $('explorarDesdeBiblioteca')];
    const rejillaBib = $('rejillaBiblioteca');
    const filtroBib = $('filtroBiblioteca');
    const ordenBib = $('ordenBiblioteca');
    const botonesFicha = $('botonesBiblioteca');
    const esCelular = window.matchMedia('(max-width: 768px)');

    let obras = [];
    let porId = new Map();
    let porNumero = new Map();     // su número (ver numeroDe) -> obra del catálogo (para las recomendaciones)
    let etiquetasConocidas = new Map();   // id -> { nombre, en }
    let puestoPopularidad = new Map();
    let pocoLeidas = new Set();         // el tercio menos leído (para las joyas)
    let datosListos = false;
    let avisarListo = null;        // ya llegó el catálogo: lo espera listas.js
    let estado = { tipo: '', generos: [], orden: ORDEN_INICIAL, etiqueta: '', q: '', publicacion: '', anime: false, espanol: false, anio: '', largo: '', sin: [], col: '' };
    let indiceBusqueda = null;        // id -> nombres de la obra, ya normalizados para buscar
    let coincidencias = null;         // id -> { nivel, nombre, principal } mientras hay una búsqueda
    let tarjetas = new Map();      // id -> { li, a, datos, alias, guardar } (se arman la primera vez que se ven)
    const POR_TANDA = 30;          // las portadas del catálogo salen de 30 en 30 («Ver más»)
    let limite = POR_TANDA;
    let chips = new Map();         // género -> { boton, cuenta, lectura }
    let ordenPintado = '';         // ids en pantalla, para no mover tarjetas sin necesidad
    let fichaAbierta = null;       // id de la obra que se está viendo
    let seccionFicha = null;       // apartado que quedó debajo de la ficha
    let alturaAntes = 0;           // y por dónde ibas en él
    let seccionPintada = null;     // último apartado que se pintó
    let origenFicha = null;        // elemento que abrió la ficha, para devolverle el foco
    let ultimaObra = null;         // obra de la última ficha abierta (por si no hay elemento de origen)
    let volviendo = false;         // la ficha se cerró con history.back() y el navegador aún no vuelve
    let cambioPendiente = null;    // filtro tocado justo en ese momento: se aplica al terminar de volver
    let cambioPendienteBib = null; // lo mismo para los filtros de la biblioteca
    let esperaVolver = 0;
    let vistaBib = { ...VISTA_BIB_INICIAL };
    let chipsBib = new Map();      // vista -> { boton, cuenta }
    let tarjetasBib = new Map();   // id -> sus partes (se reusan para no recargar portadas)
    let idsPintadosBib = [];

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

    // En un rato libre del navegador, para no trabar lo que se esté moviendo
    const enUnRato = tarea => window.requestIdleCallback ? requestIdleCallback(tarea, { timeout: 5000 }) : tarea();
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

    const trazo = (dibujo, tamano = 16, grosor = 2) => `<svg viewBox="0 0 24 24" width="${tamano}" height="${tamano}" fill="none" stroke="currentColor" stroke-width="${grosor}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dibujo}</svg>`;
    const ICONO_MAS = trazo('<path d="M12 5v14M5 12h14"/>', 16, 2.3);
    const ICONO_MENOS = trazo('<path d="M5 12h14"/>', 16, 2.3);
    const ICONO_LISTO = trazo('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16, 2.5);
    const ICONO_SIGUE = trazo('<path d="M9 5l7 7-7 7"/>', 12, 2.6);
    const ICONO_CERRAR = trazo('<path d="M7 7l10 10M17 7L7 17"/>', 13, 2.6);
    const ICONO_AFUERA = trazo('<path d="M14 5h5v5M19 5l-8.5 8.5M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4"/>', 14);

    const ICONO_CORAZON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.3C.9 8.4 2.9 4.5 6.6 4.5c2.2 0 3.7 1.2 5.4 3.2 1.7-2 3.2-3.2 5.4-3.2 3.7 0 5.7 3.9 4.2 7.2C19.5 16.4 12 21 12 21z"/></svg>';

    // Puntaje sobre la portada, en su propia placa
    function placaPuntaje(o){
        const p = puntaje(o);
        if (p == null) return null;
        const span = crear('span', 'placa-puntaje');
        span.innerHTML = ICONO_ESTRELLA;
        span.append(crear('span', 'solo-lectores', 'Puntaje '), textoPuntaje(p));
        return span;
    }

    // Solo la baja: cuando haga falta mostrarla ya estará en el navegador
    function bajarPortada(o, tamanos){
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.sizes = tamanos;
        img.srcset = `${o.portada} 230w, ${portadaGrande(o)} 460w`;
        img.src = o.portada;
    }
    function imagenPortada(o, tamanos){
        const img = document.createElement('img');
        // Una portada más chica que su lugar va enmarcada, a su tamaño: estirada se vería borrosa
        img.className = o.chica ? 'descongelar chica' : 'descongelar';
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

    /* Los otros nombres de cada obra (su número -> [el original, los demás…]) vienen aparte, porque
       son el 40 % del peso del catálogo y solo sirven para buscar. Se bajan al ir a hacerlo: al tocar un
       buscador, o al llegar con una búsqueda en la dirección. Mientras llegan se busca en los títulos, y al
       llegar se completa lo que se esté viendo. */
    let otrosNombres = {};
    const otrosDe = o => otrosNombres[numeroDe(o)] || [];
    let nombresEnCamino = null, esperandoNombres = false;
    const alLlegarNombres = [];             // lo que se repinta entonces (el catálogo y el buscador de Listas)
    function pedirNombres(){
        if (nombresEnCamino) return nombresEnCamino;
        esperandoNombres = true;
        nombresEnCamino = fetch('datos/nombres.json', { cache: 'no-cache' })
            .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .then(datos => {
                esperandoNombres = false;
                otrosNombres = datos || {};
                indiceBusqueda = null;
                alLlegarNombres.forEach(hacer => hacer());
                enUnRato(() => { if (obras.length && !indiceBusqueda) construirIndiceBusqueda(); });
            })
            .catch(() => { nombresEnCamino = null; esperandoNombres = false; });          // se vuelve a intentar la próxima vez
        return nombresEnCamino;
    }

    // Se arma en un rato libre después de abrir la página, o al buscar si es antes
    function construirIndiceBusqueda(){
        vocabulario = null;
        indiceBusqueda = new Map(obras.map(o => {
            const t = o.titulos || {};
            const vistos = new Set();
            const nombres = [o.titulo, t.ingles, t.romaji, ...otrosDe(o)]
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
        if (q) pedirNombres();
        if (q && !indiceBusqueda) construirIndiceBusqueda();
        coincidencias = q ? new Map(obras.map(o => [o.id, coincidencia(o, q)]).filter(([, c]) => c)) : null;
    }

    /* Cuando ninguna se llama como lo buscado: las que más se parecen. Mucha gente llega con un nombre a medias,
       mal escrito o traducido de otra forma («omnicient reader», «la villana revierte el reloj de arena»). Tienen que
       compartir al menos dos palabras (o la única que se escribió), y cada palabra vale más mientras menos obras la
       tengan. */
    const MAX_PARECIDAS = 6, PARECIDO_MINIMO = .45;
    const PALABRAS_COMUNES = new Set(('a al an and are as at be con de del el en es for from has have how i in is it la las le les lo los me mi my no not of on or para por que se su '
        + 'that the there this to tu un una was what when who with y yo you your').split(' '));
    const palabrasClave = texto => texto.split(' ').filter(p => p.length > 2 && !PALABRAS_COMUNES.has(p));
    let vocabulario = null;           // palabra -> las obras que la tienen en alguno de sus nombres
    let cercanas = null;              // id -> el nombre que se parece a lo buscado, mientras se muestran

    // La misma palabra con otro final («villana» y «villanas») o con una letra de más, de menos, cambiada o corrida
    // (dos, en las palabras largas)
    function casiIgual(a, b){
        if (a === b) return true;
        const larga = Math.max(a.length, b.length), corta = Math.min(a.length, b.length);
        if (larga < 5) return false;
        if (corta >= 4 && larga - corta <= 3 && (a.startsWith(b) || b.startsWith(a))) return true;
        const tope = larga >= 9 ? 2 : 1;
        if (larga - corta > tope) return false;
        let anterior = null;
        let fila = Array.from({ length: b.length + 1 }, (_, j) => j);
        for (let i = 1; i <= a.length; i++){
            const nueva = [i];
            for (let j = 1; j <= b.length; j++){
                nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) nueva[j] = Math.min(nueva[j], anterior[j - 2] + 1);
            }
            if (Math.min(...nueva) > tope) return false;
            anterior = fila;
            fila = nueva;
        }
        return fila[b.length] <= tope;
    }

    function masParecidas(texto){
        if (!indiceBusqueda) construirIndiceBusqueda();
        if (!vocabulario){
            vocabulario = new Map();
            indiceBusqueda.forEach((nombres, id) => nombres.forEach(n => palabrasClave(n.norm).forEach(p => {
                if (!vocabulario.has(p)) vocabulario.set(p, new Set());
                vocabulario.get(p).add(id);
            })));
        }
        const buscadas = [...new Set(palabrasClave(normalizar(texto)))].slice(0, 10).map(p => {
            const iguales = new Set([...vocabulario.keys()].filter(v => casiIgual(p, v)));
            const ids = new Set([...iguales].flatMap(v => [...vocabulario.get(v)]));
            return { iguales, ids, peso: Math.log(1 + obras.length / (1 + ids.size)) };
        });
        if (!buscadas.length) return [];
        const sumar = lista => lista.reduce((suma, x) => suma + x.peso, 0);
        const todo = sumar(buscadas), minimas = Math.min(2, buscadas.length);
        const lista = [];
        for (const id of new Set(buscadas.flatMap(x => [...x.ids]))){
            let mejor = null;
            for (const n of indiceBusqueda.get(id)){
                const suyas = palabrasClave(n.norm);
                const comunes = buscadas.filter(x => suyas.some(p => x.iguales.has(p)));
                if (comunes.length < minimas) continue;
                // Con las mismas palabras en común, gana el nombre que tiene menos de sobra
                const parecido = sumar(comunes) / todo * (.8 + .2 * comunes.length / suyas.length);
                if (parecido >= PARECIDO_MINIMO && (!mejor || parecido > mejor.parecido)) mejor = { parecido, nombre: n.texto };
            }
            if (mejor) lista.push({ o: porId.get(id), ...mejor });
        }
        // Las que se parecen bastante menos que la primera sobran
        const minimo = lista.reduce((maximo, x) => Math.max(maximo, x.parecido), 0) * .7;
        return lista.filter(x => x.parecido >= minimo).sort((a, b) => b.parecido - a.parecido || popularidad(b.o) - popularidad(a.o)).slice(0, MAX_PARECIDAS);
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

    // La ficha se abre encima del apartado en el que estás: Inicio, el catálogo, una lista o la biblioteca
    const seccionActual = () => Frozen.ruta().seccion;
    const hashInicio = (obra = null) => '#inicio' + (obra ? '?obra=' + encodeURIComponent(obra) : '');
    // Listas (ver listas.js): lo que diga la dirección, con otra ficha o sin ella
    function hashListas(obra = null){
        const { params } = Frozen.ruta();
        params.delete('obra');
        if (obra) params.set('obra', obra);
        const consulta = params.toString();
        return '#listas' + (consulta ? '?' + consulta : '');
    }
    const hashDe = (seccion, obra = null) => seccion === 'biblioteca' ? hashBiblioteca(vistaBib, obra)
        : seccion === 'inicio' ? hashInicio(obra) : seccion === 'listas' ? hashListas(obra) : hashCatalogo(estado, obra);
    const hashObra = id => hashDe(seccionActual(), id);
    const hashSinFicha = () => hashDe(seccionActual());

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

    function volverAtras(pasos = 1){
        volviendo = true;
        clearTimeout(esperaVolver);
        esperaVolver = setTimeout(terminarDeVolver, 1000);   // por si el navegador no avisa
        history.go(-pasos);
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
    const cumpleLargo = (o, largo) => !largo || largoDe(o) === largo;
    const sinGeneros = (o, sin) => !sin || !sin.length || !sin.some(g => o.generos.includes(g));
    const cumpleBusqueda = o => !coincidencias || coincidencias.has(o.id);
    // Todo lo elegido (sin = el filtro que no se cuenta, para saber cuántas quedarían si lo sumas)
    const cumpleFiltros = (o, sin = '') => cumpleBusqueda(o) && cumpleTipo(o, estado.tipo)
        && (sin === 'generos' || tieneGeneros(o, estado.generos)) && tieneEtiqueta(o, estado.etiqueta)
        && cumplePublicacion(o, estado.publicacion) && (sin === 'anime' || cumpleAnime(o, estado.anime))
        && (sin === 'espanol' || cumpleEspanol(o, estado.espanol))
        && (sin === 'anio' || cumpleAnio(o, estado.anio)) && (sin === 'largo' || cumpleLargo(o, estado.largo)) && sinGeneros(o, estado.sin)
        && (sin === 'col' || cumpleColeccion(o, estado.col));
    // Cuántos filtros hay puestos dentro de la hoja del celular (cada género incluido o excluido cuenta uno)
    const filtrosPuestos = e => e.generos.length + e.sin.length + [e.publicacion, e.anime, e.espanol, e.anio, e.largo].filter(Boolean).length;
    const SIN_FILTROS = { q: '', col: '', tipo: '', generos: [], etiqueta: '', publicacion: '', anime: false, espanol: false, anio: '', largo: '', sin: [] };
    // Con una búsqueda, primero las obras cuyo nombre empieza con lo escrito; después, el orden elegido
    const porRelevancia = (a, b) => coincidencias ? coincidencias.get(a.id).nivel - coincidencias.get(b.id).nivel : 0;

    function resultados(){
        return obras
            .filter(o => cumpleFiltros(o))
            .sort((a, b) => porRelevancia(a, b) || ORDENES[estado.orden](a, b) || a.titulo.localeCompare(b.titulo, 'es'));
    }

    // ---------- Portadas: las del catálogo, las de Inicio y las de la biblioteca vacía ----------
    const TAMANOS_REJILLA = '(max-width: 559px) 46vw, (max-width: 768px) 23vw, 210px';
    const TAMANOS_TIRA = '(max-width: 559px) 132px, (max-width: 768px) 158px, 210px';

    function armarTarjeta(o, tamanos){
        const li = crear('li', 'tarjeta');
        const a = crear('a', 'obra');
        a.dataset.obra = o.id;
        const portada = crear('span', 'obra-portada');
        colorDePlaca(portada, o);
        portada.append(imagenPortada(o, tamanos), etiquetaTipo(o.tipo));
        const placa = placaPuntaje(o);
        if (placa) portada.append(placa);
        const texto = crear('span', 'obra-texto');
        const alias = crear('span', 'obra-alias');
        alias.hidden = true;
        const datos = crear('span', 'obra-datos');
        texto.append(crear('span', 'obra-titulo', o.titulo), alias, datos);
        a.append(portada, texto);
        // «+»: guardarla en tu biblioteca sin abrir su ficha; si ya está, «✓», y tocarlo la quita
        const guardar = crear('button', 'guardar-rapido');
        guardar.type = 'button';
        guardar.dataset.guardar = o.id;
        pintarGuardar(guardar, o);
        li.append(a, guardar);
        return { li, a, datos, alias, guardar };
    }

    // Las del catálogo se arman la primera vez que se ven y se reusan (así no se recargan)
    function tarjetaDe(o){
        if (!tarjetas.has(o.id)) tarjetas.set(o.id, armarTarjeta(o, TAMANOS_REJILLA));
        return tarjetas.get(o.id);
    }

    function pintarGuardar(boton, o){
        const e = Biblioteca.obtener(o.id);
        const donde = !e ? '' : e.estado ? `«${ETIQUETAS_BIB[e.estado]}»` : 'tus favoritas';
        if (boton.dataset.donde === donde) return;
        boton.dataset.donde = donde;
        boton.classList.toggle('guardada', Boolean(e));
        boton.title = e ? `En tu biblioteca, en ${donde}. Tócalo para quitarla` : 'Guardar en «Por leer»';
        const circulo = crear('span', 'guardar-circulo');
        circulo.innerHTML = e ? ICONO_LISTO : ICONO_MAS;
        boton.replaceChildren(circulo, crear('span', 'solo-lectores',
            e ? `Quitar ${o.titulo} de tu biblioteca (está en ${donde})` : `Guardar ${o.titulo} en tu biblioteca, en «Por leer»`));
    }

    // Todos los «+» y «✓» que hay en la página, al día con tu biblioteca
    function pintarTodosLosGuardar(){
        document.querySelectorAll('.guardar-rapido').forEach(b => {
            const o = porId.get(b.dataset.guardar);
            if (o) pintarGuardar(b, o);
        });
    }

    // Bajo el título: el año (o la fecha, si ordenas por ella), dos géneros (o cuántos la leen, si
    // ordenas por tendencia) y si tiene edición oficial en español
    const dosGeneros = o => o.generos.map(g => GENEROS[g]).filter(Boolean).slice(0, 2).join(', ');
    function pintarDatosTarjeta(t, o){
        const porFecha = estado.orden === 'fecha-desc' || estado.orden === 'fecha-asc';
        const leyendo = estado.orden === 'tendencia' ? actividad(o).leyendo : null;
        const partes = [porFecha ? textoFechaCorta(o.inicio) : (o.inicio || '').slice(0, 4),
            leyendo ? `${formatoLectores.format(leyendo)} leyendo` : dosGeneros(o)].filter(Boolean);
        const nodos = [partes.join(' · ')];
        if (o.es === 1){
            const es = crear('abbr', null, 'ES');
            es.title = 'Con edición o plataforma oficial en español';
            nodos.push(partes.length ? ' · ' : '', es);
        }
        t.datos.replaceChildren(...nodos);
    }

    // Géneros: un toque incluye, otro excluye y el tercero quita
    function construirChips(){
        const presentes = [...new Set(obras.flatMap(o => o.generos))]
            .filter(g => GENEROS[g])
            .sort((a, b) => GENEROS[a].localeCompare(GENEROS[b], 'es'));
        chips = new Map(presentes.map(g => {
            const boton = crear('button', 'chip');
            boton.type = 'button';
            boton.dataset.genero = g;
            const cuenta = crear('span', 'cuenta');
            const lectura = crear('span', 'solo-lectores');
            boton.append(crear('span', null, GENEROS[g]), cuenta, lectura);
            return [g, { boton, cuenta, lectura }];
        }));
        zonaGeneros.replaceChildren(...[...chips.values()].map(c => c.boton));
        $('ayudaGeneros').hidden = false;
    }

    // Colecciones temáticas: una fila de botones sobre los filtros (una a la vez; tocarla otra vez la quita).
    // total: cuántas obras tiene en todo el catálogo (con menos de MIN_COLECCION no se muestra, salvo elegida)
    let botonesColeccion = new Map();   // clave -> { boton, cuenta, total }
    let colEnVista = '';                // la colección y el tipo elegidos la última vez que se pintó la fila
    let tipoEnVista = '';
    function construirColecciones(){
        botonesColeccion = new Map(Object.entries(COLECCIONES).map(([clave, c]) => {
            const boton = crear('button', 'chip');
            boton.type = 'button';
            boton.dataset.col = clave;
            boton.setAttribute('aria-pressed', 'false');
            const cuenta = crear('span', 'cuenta');
            boton.append(crear('span', null, c.nombre), cuenta);
            return [clave, { boton, cuenta, total: obras.filter(o => cumpleColeccion(o, clave)).length }];
        }));
        $('botonesColecciones').replaceChildren(...[...botonesColeccion.values()].map(b => b.boton));
    }

    // Al lado de un filtro: cuántas obras quedarían al tocarlo (o, si está puesto, cuántas hay)
    function pintarCuenta(cuenta, n){
        cuenta.replaceChildren(crear('span', 'solo-lectores', ', '), formatoNumero.format(n), crear('span', 'solo-lectores', n === 1 ? ' obra' : ' obras'));
    }

    function pintarColecciones(){
        const base = obras.filter(o => cumpleFiltros(o, 'col'));
        botonesColeccion.forEach(({ boton, cuenta, total }, clave) => {
            const activa = estado.col === clave;
            const n = base.filter(o => cumpleColeccion(o, clave)).length;
            boton.hidden = total < MIN_COLECCION && !activa;
            boton.setAttribute('aria-pressed', String(activa));
            boton.disabled = n === 0 && !activa;
            pintarCuenta(cuenta, n);
        });
        document.querySelector('.colecciones-grupo').hidden = ![...botonesColeccion.values()].some(b => !b.boton.hidden);
        // En el celular la fila (el tipo y las colecciones) se desliza: si lo que se acaba de elegir no cabe
        // entero, se desliza hasta verlo (solo la fila, no la página)
        const alaVista = boton => {
            const fila = $('colecciones');
            if (!boton || fila.scrollWidth <= fila.clientWidth) return;
            const marco = fila.getBoundingClientRect();
            const caja = boton.getBoundingClientRect();
            if (caja.left < marco.left) fila.scrollLeft += caja.left - marco.left - 12;
            else if (caja.right > marco.right) fila.scrollLeft += Math.min(caja.left - marco.left - 12, caja.right - marco.right + 40);
        };
        if (estado.tipo && estado.tipo !== tipoEnVista) alaVista(document.querySelector(`.filtro-tipo.solo-celular input[value="${estado.tipo}"] + span`));
        if (estado.col && estado.col !== colEnVista) alaVista(botonesColeccion.get(estado.col).boton);
        tipoEnVista = estado.tipo;
        colEnVista = estado.col;
        // Qué tienen en común las obras de la colección elegida
        const ayuda = $('ayudaColeccion');
        ayuda.hidden = !estado.col;
        ayuda.textContent = estado.col ? COLECCIONES[estado.col].ayuda : '';
    }

    // ---------- Pintar ----------
    const ponerAnio = conTextoCorto($('filtroAnio'));
    const ponerLargo = conTextoCorto($('filtroLargo'));
    function pintarFiltros(){
        pintarColecciones();
        document.querySelectorAll('.filtro-tipo input').forEach(i => { i.checked = i.value === estado.tipo; });
        document.querySelectorAll('#filtroPublicacion input').forEach(i => { i.checked = i.value === estado.publicacion; });
        selectOrden.value = estado.orden;

        // El buscador muestra lo buscado, salvo mientras escribes en él
        if (document.activeElement !== inputBuscar && inputBuscar.value !== estado.q) inputBuscar.value = estado.q;

        // Cada género dice cuántas obras quedarían si lo sumas a lo que ya elegiste
        const base = obras.filter(o => cumpleFiltros(o));
        chips.forEach(({ boton, cuenta, lectura }, g) => {
            const incluido = estado.generos.includes(g);
            const excluido = estado.sin.includes(g);
            boton.classList.toggle('incluido', incluido);
            boton.classList.toggle('excluido', excluido);
            lectura.textContent = incluido ? ', incluido' : excluido ? ', excluido' : '';
            if (incluido || excluido){
                cuenta.replaceChildren();
                boton.disabled = false;
                return;
            }
            const n = base.filter(o => o.generos.includes(g)).length;
            pintarCuenta(cuenta, n);
            boton.disabled = n === 0;
        });

        // Año y extensión: cada opción dice cuántas obras quedarían
        const opciones = (select, poner, elegida, corto, textos, sin, cumple) => {
            poner(elegida, corto);
            const restantes = obras.filter(o => cumpleFiltros(o, sin));
            [...select.options].forEach(op => {
                if (!op.value){ op.textContent = textos['']; return; }
                const n = restantes.filter(o => cumple(o, op.value)).length;
                op.textContent = `${textos[op.value]} (${n})`;
                op.disabled = n === 0 && op.value !== elegida;
            });
        };
        opciones($('filtroAnio'), ponerAnio, estado.anio, anioCorto(estado.anio), ANIOS, 'anio', cumpleAnio);
        opciones($('filtroLargo'), ponerLargo, estado.largo, largoCorto(estado.largo), estado.tipo === 'novela' ? LARGOS_NOVELA : LARGOS, 'largo', cumpleLargo);

        // «Con anime» y «En español»
        const interruptor = (boton, cuenta, activo, cuantas) => {
            boton.setAttribute('aria-pressed', String(activo));
            if (activo){
                cuenta.replaceChildren();
                boton.disabled = false;
                return;
            }
            const n = cuantas();
            pintarCuenta(cuenta, n);
            boton.disabled = n === 0;
        };
        interruptor($('filtroAnime'), $('cuentaAnime'), estado.anime, () => obras.filter(o => cumpleFiltros(o, 'anime') && o.anime === 1).length);
        interruptor($('filtroEspanol'), $('cuentaEspanol'), estado.espanol, () => obras.filter(o => cumpleFiltros(o, 'espanol') && o.es === 1).length);

        // Celular: el botón «Filtros» dice cuántos hay puestos dentro de la hoja
        const puestos = filtrosPuestos(estado);
        cuentaFiltros.replaceChildren(...(puestos ? [String(puestos), crear('span', 'solo-lectores', puestos === 1 ? ' puesto' : ' puestos')] : []));
        $('limpiarFiltros').hidden = hashCatalogo() === hashCatalogo({ ...estado, ...SIN_FILTROS });
        pintarActivos();
    }

    // Los filtros que tienes puestos, sobre las portadas: cada uno se quita al tocarlo (la colección no
    // va aquí: ya se ve elegida justo arriba)
    function pintarActivos(){
        const items = [];
        const poner = (texto, cambios, { excluye = false, idioma = '', lectura = '' } = {}) => {
            const li = document.createElement('li');
            const boton = crear('button', 'filtro-activo' + (excluye ? ' excluye' : ''));
            boton.type = 'button';
            const nombre = crear('span', null, texto);
            if (idioma) nombre.lang = idioma;
            boton.append(crear('span', 'solo-lectores', 'Quitar el filtro '), nombre, crear('span', 'solo-lectores', lectura));
            boton.insertAdjacentHTML('beforeend', ICONO_CERRAR);
            boton.addEventListener('click', () => {
                const i = [...filtrosActivos.children].indexOf(li);
                cambiarEstado(cambios);
                // El botón desaparece: el foco pasa al que queda en su lugar o, si era el último, al título
                const resto = filtrosActivos.querySelectorAll('button');
                (resto[Math.min(i, resto.length - 1)] || $('tituloCatalogo')).focus({ preventScroll: true });
            });
            li.append(boton);
            items.push(li);
        };
        if (estado.tipo) poner(TIPOS[estado.tipo], { tipo: '' });
        if (estado.publicacion) poner(PUBLICACION[estado.publicacion], { publicacion: '' });
        if (estado.anime) poner('Con anime', { anime: false });
        if (estado.espanol) poner('En español', { espanol: false });
        if (estado.anio) poner(ANIOS[estado.anio], { anio: '' });
        if (estado.largo) poner((estado.tipo === 'novela' ? LARGOS_CORTOS_NOVELA : LARGOS_CORTOS)[estado.largo], { largo: '' });
        if (estado.q) poner(`«${estado.q}»`, { q: '' });
        const etiqueta = etiquetasConocidas.get(estado.etiqueta);
        if (etiqueta) poner(etiqueta.nombre, { etiqueta: '' }, { idioma: etiqueta.en ? 'en' : '' });
        estado.generos.forEach(g => poner(`+ ${GENEROS[g]}`, { generos: estado.generos.filter(x => x !== g) }));
        estado.sin.forEach(g => poner(`− ${GENEROS[g]}`, { sin: estado.sin.filter(x => x !== g) }, { excluye: true, lectura: ' (excluido)' }));
        filtrosActivos.replaceChildren(...items);
        filtrosActivos.hidden = items.length === 0;
    }

    function pintarRejilla(lista){
        const visibles = lista.slice(0, limite);
        pintarVerMas(visibles.length, lista.length);
        // Si ninguna se llama así (tampoco sin los filtros), las que se parecen
        const parecidas = coincidencias && !coincidencias.size && !esperandoNombres ? masParecidas(estado.q) : [];
        cercanas = parecidas.length ? new Map(parecidas.map(x => [x.o.id, x.nombre])) : null;
        const ponerAlDia = o => {
            const t = tarjetaDe(o);
            t.a.href = hashCatalogo(estado, o.id);
            pintarDatosTarjeta(t, o);
            pintarAlias(t.alias, o);
            pintarGuardar(t.guardar, o);
            return t.li;
        };
        if (!lista.length){
            ordenPintado = '';
            rejilla.replaceChildren(estadoVacio(), ...parecidas.map(x => ponerAlDia(x.o)));
            return;
        }
        visibles.forEach(ponerAlDia);
        // Solo se mueven las portadas si cambió la lista (así no se pierde el foco ni se recargan);
        // con «Ver más» las que ya estaban se quedan y las nuevas se agregan al final
        const ids = visibles.map(o => o.id).join('|');
        if (ids === ordenPintado) return;
        const ya = ordenPintado && ids.startsWith(ordenPintado + '|') ? ordenPintado.split('|').length : 0;
        const nuevas = visibles.slice(ya).map(o => tarjetaDe(o).li);
        if (ya) rejilla.append(...nuevas);
        else rejilla.replaceChildren(...nuevas);
        moverRejilla(nuevas, { alFinal: ya > 0, primeraVez: !ordenPintado });
        ordenPintado = ids;
        qPintada = estado.q;
    }

    // Las que trae «Ver más» entran una tras otra, igual que las primeras si abriste la página en el catálogo;
    // al tocar un filtro, la lista nueva se asienta de una vez. Mientras escribes en el buscador, nada: cambiaría
    // con cada letra
    let qPintada = '';
    const abriendoAqui = () => document.documentElement.dataset.abre === 'directo';
    function moverRejilla(nuevas, { alFinal, primeraVez }){
        if (alFinal || (primeraVez && abriendoAqui())) entrarEnFila(nuevas);
        else if (!primeraVez && estado.q === qPintada && !document.documentElement.dataset.entra && !menosMovimiento.matches && rejilla.animate){
            rejilla.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2, .8, .2, 1)' });
        }
    }
    function entrarEnFila(items){
        if (menosMovimiento.matches || !rejilla.animate) return;
        items.slice(0, 12).forEach((li, i) => li.animate(
            [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
            { duration: 360, delay: i * 30, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' }
        ));
    }

    function pintarVerMas(visibles, total){
        const faltan = total - visibles;
        $('verMas').hidden = total <= POR_TANDA;
        $('textoVerMas').textContent = faltan > 0 ? `Mostrando ${visibles} de ${total} obras` : `Mostrando las ${total} obras`;
        const boton = $('botonVerMas');
        boton.hidden = faltan <= 0;
        boton.textContent = `Ver más (${Math.min(POR_TANDA, faltan)})`;
    }

    $('botonVerMas').addEventListener('click', () => {
        const desde = limite;
        limite += POR_TANDA;
        pintarRejilla(resultados());
        catalogoPintado = claveCatalogo();
        // El foco pasa a la primera portada nueva, para seguir desde ahí con el teclado
        const primera = rejilla.children[desde] && rejilla.children[desde].querySelector('a');
        if (primera) primera.focus({ preventScroll: true });
    });

    // Si la búsqueda coincidió con otro nombre (p. ej. "Shingeki no Kyojin" para Attack on Titan), se muestra bajo el título
    function pintarAlias(alias, o){
        const parecido = cercanas && cercanas.get(o.id);
        const c = parecido ? { nombre: parecido, principal: parecido === o.titulo } : coincidencias && coincidencias.get(o.id);
        const mostrar = Boolean(c && !c.principal);
        alias.hidden = !mostrar;
        if (!mostrar){
            alias.replaceChildren();
            return;
        }
        const nombre = crear('span', null, c.nombre);
        if (c.nombre === otrosDe(o)[0]) nombre.lang = IDIOMA_ORIGINAL[o.tipo];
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
                li.append(crear('strong', null, `Ninguna obra se llama «${estado.q}».`), crear('span', null, cercanas
                    ? '¿Buscabas alguna de estas?'
                    : 'Revisa cómo está escrito o prueba con otro de sus nombres: en inglés, en romaji o en su idioma original.'));
                if (cercanas) return li;            // justo debajo van las que se parecen
                boton.addEventListener('click', borrarBusqueda);
            }
            li.append(document.createElement('br'), boton);
            return li;
        }
        const quien = estado.tipo === 'novela' ? 'Ninguna novela' : estado.tipo ? `Ningún ${TIPOS[estado.tipo].toLowerCase()}` : 'Ninguna obra';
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
        const texto = `${formatoNumero.format(n)} ${n === 1 ? 'obra' : 'obras'}`;
        conteo.textContent = cercanas ? (cercanas.size === 1 ? '1 obra parecida' : `${cercanas.size} obras parecidas`) : texto;
        $('verResultados').textContent = n ? `Ver ${texto}` : 'Ninguna obra con esos filtros';
        $('sorprendeme').disabled = $('sorprendemeFiltros').disabled = n === 0;
    }

    // Lo que hay pintado: si vuelves con los mismos filtros no se rehace nada (las marcas de lo que guardas
    // se ponen al día aparte, en todas las portadas)
    let catalogoPintado = '';
    const claveCatalogo = () => `${hashCatalogo()}|${limite}`;

    function pintar(){
        if (catalogoPintado === claveCatalogo() && inputBuscar.value === estado.q) return;
        calcularCoincidencias();
        const lista = resultados();
        pintarFiltros();
        pintarRejilla(lista);
        pintarConteo(lista.length);
        // El menú y «Explorar catálogo» vuelven al catálogo con los mismos filtros
        [enlaceMenuCatalogo, ...enlacesExplorar].forEach(a => { a.href = hashCatalogo(); });
        catalogoPintado = claveCatalogo();
    }

    // Quita los géneros elegidos (el botón que se usó desaparece: el foco pasa al título del catálogo)
    function quitarTodosLosGeneros(){
        cambiarEstado({ generos: [] });
        $('tituloCatalogo').focus();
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
        { clave: 'hoy', titulo: 'Lo más popular hoy' },
        { clave: 'semana', titulo: 'Lo más popular esta semana' },
        { clave: 'mes', titulo: 'Lo más popular este mes' }
    ];
    const NUEVAS = { clave: 'nuevas', titulo: 'Las más recientes en salir', nuevas: true };
    const CUANTAS_NUEVAS = 6;
    const CUANTAS_PARA_TI = 6;
    const MIN_PARA_TI = 3;          // con menos, en su lugar salen las aclamadas en todas partes
    const POR_SEMILLA = 3;          // si tienes varias obras, como mucho 3 recomendaciones por la misma
    let PERIODOS_POP = PERIODOS_BASE;
    const INTERVALO_POP = 9500;
    const CUANTAS_POP = 6;
    const POR_TIPO_POP = 2;         // como mucho; con las novelas, el manhua y las novelas ponen una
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

    // Los datos ya vienen en camino desde el <head> (index.html); si no, o al reintentar, se piden aquí
    function pedirDatos(archivo){
        const adelantados = window.adelantados || (window.adelantados = {});
        const enCamino = adelantados[archivo];
        delete adelantados[archivo];
        return enCamino || fetch(archivo, { cache: 'no-cache' });
    }

    async function cargarPopulares(){
        try {
            const r = await pedirDatos('datos/populares.json');
            if (!r.ok) return null;
            const datos = await r.json();
            return datos && datos.periodos ? datos : null;
        } catch (error){
            return null;
        }
    }

    // Fecha corta: "12 nov 2026", "mar 2025" o "2024" (según lo que diga AniList)
    function textoFechaMedia(inicio){
        const [anio, mes, dia] = String(inicio || '').split('-').map(Number);
        if (!anio) return '';
        return dia ? `${dia} ${MESES_CORTOS[mes - 1]} ${anio}` : textoFechaCorta(inicio);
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
            (rel.h || []).forEach(id => sumar(porNumero.get(id), s, s.peso * 3, 'historia'));
            (rel.a || []).forEach(id => sumar(porNumero.get(id), s, s.peso * 1.5, 'autor'));
            (rel.r || []).forEach((id, i) => sumar(porNumero.get(id), s, s.peso * Math.max(1, 2 - i * 0.2), 'lectores'));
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

    // Las obras de un periodo, por vueltas: una de cada tipo y otra vez, hasta llenar las seis. Si a un tipo le
    // faltan, se completa con las más populares de siempre
    function elegidasPop(periodo){
        if (periodo && periodo.nuevas) return recientes().map(o => ({ o, nuevos: null }));
        const porTipo = Object.keys(TIPOS).map(tipo => {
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
        // Así, en el celular, se ven todos los tipos sin deslizar tanto
        return Array.from({ length: POR_TIPO_POP }, (_, i) => porTipo.map(l => l[i])).flat().filter(Boolean).slice(0, CUANTAS_POP);
    }

    function itemPopular({ o, nuevos }, periodo){
        const { li, a, datos } = armarTarjeta(o, TAMANOS_TIRA);
        a.href = hashInicio(o.id);
        datos.textContent = periodo && periodo.nuevas ? textoFechaMedia(o.inicio)
            : periodo && nuevos > 0 ? `+${formatoLectores.format(nuevos)} ${nuevos === 1 ? 'lector' : 'lectores'}`
                : textoLectores(popularidad(o));
        return li;
    }

    // Deja bajando las portadas del periodo que sigue, para que el cambio no muestre huecos. Un poco después, para
    // que no compitan con las que se están viendo
    const ESPERA_SIGUIENTES = 3000;
    let relojSiguientes = 0;
    const adelantarPortadas = periodo => elegidasPop(periodo).forEach(({ o }) => bajarPortada(o, TAMANOS_TIRA));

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
        const botones = [...$('periodosPopulares').querySelectorAll('button')];
        const elegido = periodo && botones.find(b => b.dataset.periodo === periodo.clave);
        if (animar) Frozen.deslizarMarca(botones.find(b => b.getAttribute('aria-pressed') === 'true'), elegido, '::before');
        botones.forEach(b => b.setAttribute('aria-pressed', String(b === elegido)));
        const titulo = $('tituloPopulares');
        titulo.textContent = periodo ? periodo.titulo : 'Lo más popular de cada tipo';
        if (animar && !menosMovimiento.matches && typeof titulo.animate === 'function'){
            titulo.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
        }
        const items = elegidasPop(periodo).map(x => itemPopular(x, periodo));
        cambiandoPop = cambiandoPop.then(() => cambiarLista(items, animar));
        clearTimeout(relojSiguientes);
        if (populares) relojSiguientes = setTimeout(adelantarPortadas, ESPERA_SIGUIENTES, PERIODOS_POP[(indice + 1) % PERIODOS_POP.length]);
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
        const fueraDeInicio = ruta => ruta.seccion !== 'inicio' || ruta.params.has('obra');
        window.addEventListener('frozen:ruta', e => pausarPor('apartado', fueraDeInicio(e.detail)));
        pausasPop.clear();
        if (document.visibilityState === 'hidden') pausasPop.add('oculta');
        if (fueraDeInicio(Frozen.ruta())) pausasPop.add('apartado');
        menosMovimiento.addEventListener('change', () => {
            if (menosMovimiento.matches){ pausaUsuario = true; pintarBotonPausa(); actualizarRelojPop(); }
        });
    }

    let rotacionLista = false;
    function pintarPopulares(datosPopulares){
        populares = datosPopulares;
        if (!obras.length) return;
        pintarAbanico();
        PERIODOS_POP = [...PERIODOS_BASE, ...(recientes().length ? [NUEVAS] : [])];
        $('periodosPopulares').querySelector('[data-periodo="nuevas"]').hidden = !PERIODOS_POP.includes(NUEVAS);
        $('periodosPopulares').hidden = $('pausaPopulares').hidden = !populares;
        if (populares && !rotacionLista){
            rotacionLista = true;
            prepararRotacion();
        }
        mostrarPeriodo(0);
    }

    // ---------- Inicio: el abanico de portadas sobre el copo ----------
    // Cinco obras aclamadas en las 4 comunidades, otras cada lunes: las elige scripts/populares.mjs (en
    // «vitrina» de datos/populares.json). Si ese archivo no llega, las cinco mejor valoradas.
    const CUANTAS_ABANICO = 5;
    const CENTRO_ABANICO = 2;
    const TAMANOS_ABANICO = '(max-width: 768px) 138px, 227px';
    const TAMANOS_ORILLA = '(max-width: 768px) 76px, 200px';     // las de las puntas casi no se ven: más livianas
    const tamanosEnAbanico = i => i === 0 || i === CUANTAS_ABANICO - 1 ? TAMANOS_ORILLA : TAMANOS_ABANICO;
    const ESPERA_ABANICO = 2000;
    const COPO_ANTES = 240;
    const HIELO_ANTES = esCelular.matches ? 110 : 180;
    let vezAbanico = 0;

    function obrasDelAbanico(){
        const elegidas = ((populares && populares.vitrina && populares.vitrina.obras) || []).map(id => porId.get(id)).filter(Boolean);
        const cinco = [...elegidas, ...aclamadas().filter(o => !elegidas.includes(o))].slice(0, CUANTAS_ABANICO).sort(ORDENES.valorados);
        // La mejor valorada queda al centro y delante
        return cinco.length < CUANTAS_ABANICO ? [] : [3, 4, 0, 1, 2].map(i => cinco[i]);
    }

    async function pintarAbanico(){
        const vez = ++vezAbanico;
        const lista = $('abanico');
        const cartas = obrasDelAbanico().map((o, i) => {
            const li = crear('li', 'carta');
            const a = crear('a', 'carta-enlace');
            a.href = hashInicio(o.id);
            a.dataset.obra = o.id;
            a.title = o.titulo;
            const p = puntaje(o);
            a.setAttribute('aria-label', p == null ? o.titulo : `${o.titulo}, puntaje ${textoPuntaje(p)}`);
            colorDePlaca(a, o);
            const img = imagenPortada(o, tamanosEnAbanico(i));
            img.loading = 'eager';
            img.fetchPriority = 'high';          // son lo primero que se busca con la mirada
            a.append(img);
            const placa = i === CENTRO_ABANICO ? placaPuntaje(o) : null;
            if (placa) a.append(placa);
            li.append(a);
            return li;
        });
        // Se abre cuando ya llegaron sus portadas (mientras tanto se ve el copo); si tardan mucho, sale con el
        // color de cada una
        await Promise.race([
            Promise.all(cartas.map(li => li.querySelector('img').decode().catch(() => {}))),
            new Promise(listo => setTimeout(listo, ESPERA_ABANICO))
        ]);
        if (vez !== vezAbanico) return;          // se volvió a cargar mientras tanto
        // Al abrir la página salen de entre el hielo. Si no, primero se ve crecer el copo y de él salen las
        // portadas (si Inicio está escondido, crecerá al llegar)
        const falta = Frozen.faltaParaAbrir();
        const copo = lista.parentElement.getAnimations({ subtree: true }).find(a => a.animationName === 'cristalizar');
        const lleva = copo ? Number(copo.currentTime) || 0 : seVe(lista.parentElement) ? COPO_ANTES : 0;
        lista.style.setProperty('--espera', `${Math.max(0, Math.round(falta == null ? COPO_ANTES - lleva : falta + HIELO_ANTES))}ms`);
        lista.classList.remove('abierto');
        lista.replaceChildren(...cartas);
        const ultima = cartas[cartas.length - 1];
        // Ya abierto se queda así: al volver a Inicio no se abre otra vez
        if (ultima) ultima.addEventListener('animationend', e => { if (e.animationName === 'abrir-abanico') lista.classList.add('abierto'); });
    }

    // ---------- Inicio: «Para ti», o las aclamadas mientras tu biblioteca no da para recomendar ----------
    let paraTiViejo = true;        // tu biblioteca cambió y todavía no se rehace
    let ordenParaTi = '';
    function filaParaTi({ o, motivo }){
        const li = document.createElement('li');
        const a = crear('a', 'para-ti');
        a.href = hashInicio(o.id);
        a.dataset.obra = o.id;
        const portada = crear('span', 'para-ti-portada');
        colorDePlaca(portada, o);
        portada.append(imagenPortada(o, '58px'));
        const texto = crear('span', 'para-ti-texto');
        const porQue = crear('span', 'para-ti-motivo', motivo);
        porQue.title = motivo;             // si no cabe, se lee entero al pasar el mouse
        texto.append(crear('span', 'para-ti-titulo', o.titulo), porQue, crear('span', 'para-ti-datos', [TIPOS[o.tipo], dosGeneros(o)].filter(Boolean).join(' · ')));
        a.append(portada, texto);
        const p = puntaje(o);
        if (p != null){
            const nota = crear('span', 'para-ti-puntaje');
            nota.append(crear('span', 'solo-lectores', 'Puntaje '), textoPuntaje(p));
            a.append(nota);
        }
        li.append(a);
        return li;
    }

    const aclamadas = () => obras.filter(o => op(o).acl === 1).sort(ORDENES.valorados);

    function pintarParaTi(){
        paraTiViejo = false;
        const recomendadas = calcularParaTi();
        const paraTi = recomendadas.length >= MIN_PARA_TI;
        const lista = paraTi ? recomendadas : aclamadas().filter(o => !Biblioteca.obtener(o.id)).slice(0, CUANTAS_PARA_TI)
            .map(o => ({ o, motivo: 'Aclamada en las 4 comunidades' }));
        $('inicioParaTi').hidden = lista.length < MIN_PARA_TI;
        const titulo = $('tituloParaTi');
        const enlace = $('enlaceParaTi');
        if (paraTi) titulo.replaceChildren('Para ti', crear('span', 'solo-pc', ', según tu biblioteca'));
        else titulo.textContent = COLECCIONES.aclamadas.nombre;
        enlace.textContent = paraTi ? 'Ver mi biblioteca' : 'Ver colección';
        enlace.href = paraTi ? '#biblioteca' : hashCatalogo({ ...estado, ...SIN_FILTROS, orden: ORDEN_INICIAL, col: 'aclamadas' });
        const firma = lista.map(x => x.o.id + '|' + x.motivo).join('\n');
        if (firma === ordenParaTi) return;
        ordenParaTi = firma;
        $('listaParaTi').replaceChildren(...lista.map(filaParaTi));
    }

    // ---------- Inicio: lo último que opinan los lectores ----------
    // Las reseñas más nuevas de Frozen Project, una por persona y sin spoilers. Se piden una vez, al acercarte al
    // final de Inicio, y la fila sale desde tres (de a tres: así no quedan huecos). Lo que escribió la gente va como texto
    const DE_A_TRES = 3, MAX_OPINIONES = 6;
    const haceDias = iso => {
        const dias = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
        return dias < 1 ? 'hoy' : dias < 7 ? new Intl.RelativeTimeFormat('es', { numeric: 'auto' }).format(-dias, 'day') : textoFecha(iso.slice(0, 10));
    };
    function filaOpinion({ o, r }){
        const li = document.createElement('li');
        const a = crear('a', 'opinion-lector');
        a.href = `${hashInicio(o.id)}&resena=todas`;
        a.dataset.obra = o.id;
        const portada = crear('span', 'para-ti-portada');
        colorDePlaca(portada, o);
        portada.append(imagenPortada(o, '58px'));
        const texto = crear('span', 'opinion-lector-texto');
        const quien = crear('span', 'para-ti-datos opinion-lector-quien');
        const dice = crear('span');
        dice.append(crear('strong', null, r.autor), ` · ${haceDias(r.creada)}`);
        quien.append(window.FrozenCuenta.cara(r.autor, r.foto, 'chica'), dice);
        texto.append(crear('span', 'para-ti-titulo', o.titulo), quien, crear('span', 'opinion-lector-cita', r.texto));
        a.append(portada, texto);
        if (NOTAS[r.nota]){
            const nota = crear('span', 'opinion-lector-nota');
            nota.append(crear('span', 'solo-lectores', 'Su nota: '), crear('strong', null, String(r.nota)), '/10');
            a.append(nota);
        }
        li.append(a);
        return li;
    }
    const cercaDeOpiniones = new IntersectionObserver(async entradas => {
        if (!entradas.some(e => e.isIntersecting) || !window.FrozenCuenta) return;
        cercaDeOpiniones.disconnect();
        try {
            const nuevas = await window.FrozenCuenta.pedir('resenas_recientes', { limite: MAX_OPINIONES }, { anonimo: true });
            const conObra = (Array.isArray(nuevas) ? nuevas : []).map(r => ({ r, o: porId.get(r.obra) })).filter(x => x.o);
            const caben = conObra.slice(0, Math.floor(conObra.length / DE_A_TRES) * DE_A_TRES);
            $('listaOpiniones').replaceChildren(...caben.map(filaOpinion));
            $('inicioOpiniones').hidden = !caben.length;
        } catch (error){ /* sin conexión: Inicio se queda sin esa fila */ }
    }, { rootMargin: '300px 0px' });

    function pintarInicio(){
        if (paraTiViejo) pintarParaTi();
        pintarVistas();
    }

    function pintarFechaDatos(fecha){
        let texto = `Catálogo con datos de AniList${fecha ? ` del ${textoFecha(fecha)}` : ''}${obras.some(o => !enAniList(o)) ? '; las novelas coreanas y chinas, con los de MangaUpdates' : ''}.`;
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
            boton.append(crear('span', null, nombre), cuenta);
            return [ver, { boton, cuenta }];
        }));
        filtroBib.replaceChildren(...[...chipsBib.values()].map(c => c.boton));
    }

    // Las obras de la biblioteca que siguen en el catálogo, con su entrada: [{ o, e }]
    const entradasBiblioteca = () => Biblioteca.todas()
        .map(([id, e]) => ({ o: porId.get(id), e }))
        .filter(x => x.o);

    // Una obra guardada: su etiqueta, cuánto llevas, y el capítulo y la nota para cambiarlos ahí mismo
    // Una lista desplegable angosta: abierta muestra cada opción completa; cerrada, un texto corto que sí
    // cabe (la nota: «9 · Excelente» en la lista y «9/10» cerrada)
    function conTextoCorto(select){
        const caja = crear('span', 'con-corto');
        const corto = crear('span', 'texto-corto');
        corto.setAttribute('aria-hidden', 'true');
        select.replaceWith(caja);
        caja.append(select, corto);
        return (valor, texto) => { select.value = valor; corto.textContent = texto; };
    }
    function armarNota(select, vacia){
        const notas = Object.keys(NOTAS).map(Number).sort((a, b) => b - a);     // de la mejor a la peor, como en MyAnimeList
        select.replaceChildren(new Option('Sin nota', ''), ...notas.map(n => new Option(`${n} · ${NOTAS[n]}`, String(n))));
        const poner = conTextoCorto(select);
        poner('', vacia);
        return n => poner(n ? String(n) : '', n ? `${n}/10` : vacia);
    }

    function tarjetaBiblioteca({ o, e }){
        let t = tarjetasBib.get(o.id);
        if (!t){
            const li = crear('li', 'guardada-obra');
            li.dataset.id = o.id;
            // La portada también abre la ficha, pero para el teclado y los lectores de pantalla basta el título
            const portada = crear('a', 'guardada-portada');
            portada.dataset.obra = o.id;
            portada.tabIndex = -1;
            portada.setAttribute('aria-hidden', 'true');
            colorDePlaca(portada, o);
            const sinLeer = crear('span', 'marca-sin-leer');
            portada.append(imagenPortada(o, '76px'), sinLeer);
            if (esNovela(o)) portada.append(etiquetaTipo(o.tipo));       // casi siempre hay un manga que se llama igual
            const texto = crear('div', 'guardada-texto');
            const a = crear('a', 'guardada-titulo', o.titulo);
            a.dataset.obra = o.id;
            a.title = o.titulo;
            if (esNovela(o)) a.append(crear('span', 'solo-lectores', ' (novela)'));     // la de la portada no la leen los lectores de pantalla
            const datos = crear('p', 'guardada-datos');
            const avance = crear('div', 'avance');
            avance.setAttribute('aria-hidden', 'true');
            const relleno = crear('span');
            avance.append(relleno);
            const mandos = crear('div', 'guardada-mandos');
            const contador = crear('div', 'contador');
            const boton = (paso, icono, nombre) => {
                const b = crear('button', 'contador-boton');
                b.type = 'button';
                b.dataset.sumar = paso;
                b.setAttribute('aria-label', `${nombre}: ${o.titulo}`);
                b.innerHTML = icono;
                return b;
            };
            const menos = boton('-1', ICONO_MENOS, `Un ${parte(o)} menos`);
            const capitulo = crear('span', 'contador-texto');
            contador.append(menos, capitulo, boton('1', ICONO_MAS, `Un ${parte(o)} más`));
            const nota = crear('select', 'nota-select');
            nota.setAttribute('aria-label', `Tu nota: ${o.titulo}`);
            mandos.append(contador, nota);
            const ponerNota = armarNota(nota, '—');
            texto.append(a, datos, avance, mandos);
            li.append(portada, texto);
            t = { li, a, portada, sinLeer, datos, relleno, menos, capitulo, ponerNota };
            tarjetasBib.set(o.id, t);
        }
        t.a.href = t.portada.href = hashBiblioteca(vistaBib, o.id);
        pintarProgresoTarjeta(t, o, e);
        return t.li;
    }

    // Por qué capítulo vas; si ya la leíste y no lo anotaste, todos los que tiene
    const totalDe = o => Number.isFinite(o.cap) && o.cap > 0 ? o.cap : 0;
    const capituloDe = (o, e) => e.capitulo || (e.estado === 'leido' ? totalDe(o) : 0);

    // Su etiqueta, el puntaje de la comunidad, tu capítulo, tu nota y cuántos salieron después del tuyo («+3»)
    function pintarProgresoTarjeta(t, o, e){
        const datos = [];
        if (e.estado) datos.push(crear('span', 'etiqueta-estado', ETIQUETAS_BIB[e.estado]));
        if (e.favorito){
            const corazon = crear('span', 'marca-corazon');
            corazon.innerHTML = ICONO_CORAZON;
            corazon.title = 'Favorita';
            corazon.append(crear('span', 'solo-lectores', 'Favorita'));
            datos.push(corazon);
        }
        const p = puntaje(o);
        if (p != null) datos.push(crear('span', null, `Comunidad ${textoPuntaje(p)}`));

        const n = capitulosSinLeer(o, e);
        t.sinLeer.hidden = !n;
        t.sinLeer.textContent = n ? '+' + formatoNumero.format(n) : '';
        if (n){
            const texto = `${formatoNumero.format(n)} ${parte(o, n)} sin leer`;
            t.sinLeer.title = texto;
            datos.push(crear('span', 'solo-lectores', texto));
        }
        t.datos.replaceChildren(...datos);

        const capitulo = capituloDe(o, e);
        const total = totalDe(o);
        const visible = crear('span', null, `${formatoNumero.format(capitulo)}${total && total >= capitulo ? '/' + formatoNumero.format(total) : ''}`);
        visible.setAttribute('aria-hidden', 'true');
        t.capitulo.replaceChildren(visible, crear('span', 'solo-lectores', textoCapitulo(o, capitulo)));
        t.menos.setAttribute('aria-disabled', String(!capitulo));
        t.relleno.style.width = total ? Math.min(100, Math.round(100 * capitulo / total)) + '%' : '0';
        t.ponerNota(e.nota);
    }

    const textoCapitulo = (o, n) => n ? `Vas en el ${parte(o)} ${formatoNumero.format(n)}${textoTotalCapitulos(o, n) ? ' ' + textoTotalCapitulos(o, n) : ''}.` : `Sin ${parte(o)} marcado.`;

    // Ninguna con la etiqueta elegida (la biblioteca vacía tiene su propio recuadro en index.html)
    function estadoVacioBiblioteca(){
        const li = crear('li', 'estado-lista');
        const favoritas = vistaBib.ver === 'favoritos';
        li.append(crear('strong', null, favoritas ? 'Todavía no tienes obras favoritas.' : `No tienes obras con la etiqueta «${VISTAS_BIB[vistaBib.ver]}».`),
            crear('span', null, favoritas ? 'En la ficha de una obra, toca «Favorita».' : 'En la ficha de una obra puedes cambiarle la etiqueta.'),
            document.createElement('br'));
        const boton = crear('button', 'boton-secundario', 'Ver todas');
        boton.type = 'button';
        boton.addEventListener('click', () => {
            cambiarVistaBib({ ver: 'todas' });
            $('tituloBiblioteca').focus();
        });
        li.append(boton);
        return li;
    }

    /* Pinta la biblioteca. Si solo cambió una obra mientras la mirabas (su capítulo, su nota o algo en su
       ficha), la lista no se reordena: las demás se quedan en su lugar y no se te mueven bajo el dedo.
       reordenar: false deja el orden que hay; quedarse: true deja también las que ya no son de la
       etiqueta elegida (p. ej., al sumar un capítulo en «Por leer», pasa a «Leyendo» sin desaparecer) */
    let empezando = false;         // se están viendo las obras «Para empezar»
    function pintarBiblioteca({ reordenar = true, quedarse = false } = {}){
        const entradas = entradasBiblioteca();
        const total = entradas.length;
        pintarPerfil(entradas);
        pintarTotales(entradas);
        chipsBib.forEach(({ boton, cuenta }, ver) => {
            const n = entradas.filter(x => cumpleVista(x.e, ver)).length;
            boton.setAttribute('aria-pressed', String(ver === vistaBib.ver));
            boton.classList.toggle('vacia', n === 0);
            pintarCuenta(cuenta, n);
        });
        ordenBib.value = vistaBib.orden;

        let lista = entradas
            .filter(x => cumpleVista(x.e, vistaBib.ver))
            .sort((a, b) => ORDENES_BIB[vistaBib.orden](a, b) || a.o.titulo.localeCompare(b.o.titulo, 'es'));
        if (!reordenar && idsPintadosBib.length){
            const todas = new Map(entradas.map(x => [x.o.id, x]));
            const quedan = idsPintadosBib.map(id => todas.get(id)).filter(x => x && (quedarse || cumpleVista(x.e, vistaBib.ver)));
            const estaban = new Set(idsPintadosBib);
            lista = [...lista.filter(x => !estaban.has(x.o.id)), ...quedan];
        }
        const cuantas = `${lista.length} ${lista.length === 1 ? 'obra' : 'obras'}`;
        const texto = !total ? '' : lista.length === total ? cuantas : `${lista.length} de ${total} obras`;
        if ($('conteoBiblioteca').textContent !== texto) $('conteoBiblioteca').textContent = texto;

        // Vacía: cómo empezar y seis obras aclamadas (que siguen ahí aunque guardes la primera)
        if (!total && !empezando) pintarEmpezar();
        $('bibliotecaVacia').hidden = total > 0;
        $('paraEmpezar').hidden = !empezando;
        $('mandosBiblioteca').hidden = rejillaBib.hidden = total === 0;

        const ids = lista.map(x => x.o.id);
        if (!total){
            rejillaBib.replaceChildren();
        } else if (!lista.length){
            rejillaBib.replaceChildren(estadoVacioBiblioteca());
        } else {
            const items = lista.map(tarjetaBiblioteca);
            if (ids.join('|') !== idsPintadosBib.join('|') || rejillaBib.children.length !== items.length) rejillaBib.replaceChildren(...items);
        }
        idsPintadosBib = ids;
        $('avisoAlmacenamiento').hidden = Biblioteca.disponible();
        enlaceMenuBiblioteca.href = hashBiblioteca();
    }

    // Arriba, en el PC: cuántas tienes, vas leyendo, leíste y son favoritas
    function pintarTotales(entradas){
        const cuantas = ver => entradas.filter(x => cumpleVista(x.e, ver)).length;
        const total = entradas.length;
        const datos = [[total, total === 1 ? 'obra' : 'obras'], [cuantas('leyendo'), 'leyendo'],
            [cuantas('leido'), cuantas('leido') === 1 ? 'leída' : 'leídas'], [cuantas('favoritos'), cuantas('favoritos') === 1 ? 'favorita' : 'favoritas']]
            .filter(([n]) => n > 0);
        $('totalesBiblioteca').hidden = !datos.length;
        $('totalesBiblioteca').replaceChildren(...datos.map(([n, texto]) => {
            const li = document.createElement('li');
            li.append(crear('strong', null, formatoNumero.format(n)), texto);
            return li;
        }));
    }

    function pintarEmpezar(){
        empezando = true;
        $('listaEmpezar').replaceChildren(...aclamadas().slice(0, 6).map(o => {
            const t = armarTarjeta(o, TAMANOS_TIRA);
            t.a.href = hashBiblioteca(vistaBib, o.id);
            pintarDatosTarjeta(t, o);
            return t.li;
        }));
    }

    // Cambiar el capítulo y la nota sin salir de la lista
    let cambioEnLista = false;
    function cambiarEnLista(hacer){
        cambioEnLista = true;
        try { return hacer(); } finally { cambioEnLista = false; }
    }
    rejillaBib.addEventListener('click', ev => {
        const boton = ev.target.closest('[data-sumar]');
        if (!boton) return;
        const id = boton.closest('[data-id]').dataset.id;
        const o = porId.get(id);
        const e = Biblioteca.obtener(id);
        if (!o || !e) return;
        const antes = capituloDe(o, e);
        const n = limitarCapitulo(antes + Number(boton.dataset.sumar));
        if (n === antes) return;                 // ya está en 0 (o en el máximo)
        cambiarEnLista(() => cambiarCapitulo(id, n));
        $('anuncioBiblioteca').textContent = `${o.titulo}: ${textoCapitulo(o, n)}`;
    });
    rejillaBib.addEventListener('change', ev => {
        const nota = ev.target.closest('.nota-select');
        if (!nota) return;
        const id = nota.closest('[data-id]').dataset.id;
        cambiarEnLista(() => Biblioteca.poner(id, { nota: Number(nota.value) || null }));
        avisarFlotante(nota.value ? `Tu nota para «${porId.get(id).titulo}»: ${nota.value}/10.` : `Quitaste tu nota de «${porId.get(id).titulo}».`);
    });

    // ---------- Mi biblioteca (botones de la ficha) ----------
    function construirBotonesFicha(){
        const boton = (nombre, dato, valor) => {
            const b = crear('button', 'boton-etiqueta');
            b.type = 'button';
            b.dataset[dato] = valor;
            b.setAttribute('aria-pressed', 'false');
            b.append(crear('span', null, nombre));
            return b;
        };
        const favorita = boton('Favorita', 'favorito', 'si');
        favorita.insertAdjacentHTML('afterbegin', ICONO_CORAZON);
        botonesFicha.replaceChildren(...Object.entries(ETIQUETAS_BIB).map(([clave, nombre]) => boton(nombre, 'estado', clave)), favorita);
    }

    function pintarBotonesFicha(id){
        const e = Biblioteca.obtener(id);
        botonesFicha.querySelectorAll('[data-estado]').forEach(b => b.setAttribute('aria-pressed', String(Boolean(e && e.estado === b.dataset.estado))));
        botonesFicha.querySelector('[data-favorito]').setAttribute('aria-pressed', String(Boolean(e && e.favorito)));
        $('quitarDeBiblioteca').hidden = !e;
        $('etiquetaMiBiblioteca').textContent = !e ? '' : e.estado ? ETIQUETAS_BIB[e.estado] : 'Favorita';
        pintarProgresoFicha(id, e);
    }

    // ---------- Mi biblioteca (tu capítulo y tu nota, en la ficha) ----------
    // Solo aparecen cuando la obra ya está en tu biblioteca
    const progresoFicha = $('progresoBiblioteca');
    const campoCapitulo = $('capituloBiblioteca');
    const campoNota = $('notaBiblioteca');
    const ponerNotaFicha = armarNota(campoNota, 'Nota');
    const anuncioCapitulo = $('anuncioCapitulo');
    const MAX_CAPITULO = Biblioteca.MAX_CAPITULO || 99999;
    const limitarCapitulo = n => Math.min(Math.max(Math.floor(n), 0), MAX_CAPITULO);
    const SIN_GUARDAR = 'Este navegador no deja guardar datos: se borrará al cerrar la página.';

    // "de 120" si ya terminó; "de 120 publicados" si sigue saliendo (nada si no se sabe o ya vas más allá)
    function textoTotalCapitulos(o, capitulo){
        if (!o || !Number.isFinite(o.cap) || o.cap <= 0 || capitulo > o.cap) return '';
        return `de ${formatoNumero.format(o.cap)}${o.estado === 'terminado' ? '' : o.cap === 1 ? ' publicado' : ' publicados'}`;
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
        const o = porId.get(id);
        $('etiquetaCapitulo').textContent = `Vas en el ${parte(o)}`;
        $('capituloMenos').setAttribute('aria-label', `Un ${parte(o)} menos`);
        $('capituloMas').setAttribute('aria-label', `Un ${parte(o)} más`);
        // En una novela por tomos se dice que son tomos: «de 14 tomos publicados»
        const total = textoTotalCapitulos(o, capitulo);
        $('totalCapitulos').textContent = !porTomos(o) ? total : total ? total.replace(/^de [\d.]+/, `$& ${parte(o, o.cap)}`) : 'tomos';
        ponerNotaFicha(e.nota);
    }

    // Lo escrito en el campo (aunque todavía no se haya guardado), o null si no es un número
    function capituloEscrito(){
        if (campoCapitulo.validity.badInput) return null;
        const texto = campoCapitulo.value.trim();
        if (!texto) return 0;
        const n = Number(texto);
        return Number.isFinite(n) ? limitarCapitulo(n) : null;
    }

    // Cambia tu capítulo (en la ficha o en Mi biblioteca) y avisa lo que haga falta. Devuelve si salió un aviso
    function cambiarCapitulo(id, n){
        const antes = Biblioteca.obtener(id);
        const o = porId.get(id);
        if (!antes || !o) return false;
        const cambios = { capitulo: n || null };
        // Si estaba en «Por leer» y ya vas en un capítulo, pasa a «Leyendo»
        const empezo = n > 0 && antes.estado === 'por-leer';
        if (empezo) cambios.estado = 'leyendo';
        const despues = Biblioteca.poner(id, cambios);
        if (!despues) return false;
        const ultimo = o.estado === 'terminado' && o.cap > 0 && n === o.cap && despues.estado !== 'leido';
        if (ultimo){
            avisarFlotante(`Llegaste al último ${parte(o)} de «${o.titulo}».`, { boton: 'Marcar como leído', foco: id, alTocar: () => {
                Biblioteca.poner(id, { estado: 'leido' });
                return `«${o.titulo}» está en «Leído».`;
            } });
        } else if (empezo) avisarFlotante(`«${o.titulo}» pasó a «Leyendo»: vas en el ${parte(o)} ${formatoNumero.format(n)}.`);
        else if (!Biblioteca.disponible()) avisarFlotante(SIN_GUARDAR);
        else return false;
        return true;
    }

    function ponerCapitulo(id, n){
        const conAviso = cambiarCapitulo(id, n);
        campoCapitulo.value = n ? String(n) : '';
        // Un solo aviso a la vez: el de abajo (que también se ve) o, si no hay, el de los lectores de pantalla
        anuncioCapitulo.textContent = conAviso ? '' : textoCapitulo(porId.get(id), n);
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

    // Guarda el número escrito: con Enter, al salir del campo, al cerrar la ficha o al pasar a otra
    // (en todos los navegadores, aunque alguno no avise del cambio)
    function guardarCapituloEscrito(){
        const id = progresoFicha.dataset.obra;
        const e = id && Biblioteca.obtener(id);
        if (!e) return;
        const n = capituloEscrito();
        if (n === null){
            // No era un número: vuelve el que tenías
            campoCapitulo.value = e.capitulo ? String(e.capitulo) : '';
            const p = parte(porId.get(id));
            anuncioCapitulo.textContent = `Eso no es un número de ${p}: sigues ${e.capitulo ? `en el ${p} ${formatoNumero.format(e.capitulo)}` : `sin ${p} marcado`}.`;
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

    campoNota.addEventListener('change', () => {
        const id = progresoFicha.dataset.obra;
        if (!id || !Biblioteca.obtener(id)) return;
        Biblioteca.poner(id, { nota: Number(campoNota.value) || null });
        avisarFlotante(!Biblioteca.disponible() ? SIN_GUARDAR : campoNota.value ? `Guardaste tu nota: ${campoNota.value}/10.` : 'Quitaste tu nota.');
    });

    botonesFicha.addEventListener('click', ev => {
        const boton = ev.target.closest('button');
        if (!boton || !fichaAbierta) return;
        const id = fichaAbierta;
        const antes = Biblioteca.obtener(id);
        let texto;
        if (boton.dataset.estado){
            const clave = boton.dataset.estado;
            if (antes && antes.estado === clave){
                // Tocar la que ya tiene la quita; si no es favorita, sale de tu biblioteca
                if (!antes.favorito){ quitarConDeshacer(id); return; }
                Biblioteca.poner(id, { estado: null });
                texto = `Le quitaste la etiqueta «${ETIQUETAS_BIB[clave]}»; sigue en tu biblioteca como favorita.`;
            } else {
                Biblioteca.poner(id, { estado: clave });
                texto = antes ? `Ahora está en «${ETIQUETAS_BIB[clave]}».` : `Guardada en tu biblioteca: «${ETIQUETAS_BIB[clave]}».`;
            }
        } else {
            if (antes && antes.favorito && !antes.estado){ quitarConDeshacer(id); return; }
            const favorita = !(antes && antes.favorito);
            Biblioteca.poner(id, { favorito: favorita });
            texto = !favorita ? 'Ya no es favorita.' : antes ? 'La marcaste como favorita.' : 'Guardada en tu biblioteca como favorita.';
        }
        avisarFlotante(Biblioteca.disponible() ? texto : SIN_GUARDAR);
    });

    $('quitarDeBiblioteca').addEventListener('click', () => {
        if (!fichaAbierta) return;
        quitarConDeshacer(fichaAbierta);
        // El botón desaparece: el foco pasa al primer botón de etiqueta
        const primero = botonesFicha.querySelector('button');
        if (primero) primero.focus({ preventScroll: true });
    });

    // Cualquier cambio (aquí, en la ficha, en otra pestaña o desde tu cuenta) pone al día lo que se ve
    Biblioteca.alCambiar((id, origen) => {
        paraTiViejo = true;
        if (!datosListos) return;
        pintarTodosLosGuardar();
        const seccion = seccionActual();
        if (fichaAbierta) pintarBotonesFicha(fichaAbierta);       // lo de abajo se pinta al volver
        else if (seccion === 'biblioteca') pintarBiblioteca({ reordenar: !(id && origen === 'local'), quedarse: cambioEnLista });
        else if (seccion === 'inicio') pintarInicio();
    });

    // ---------- Avisos abajo de la pantalla ----------
    // Dicen lo que acabas de hacer y, cuando se puede, traen un botón («Deshacer» o «Marcar como leído»).
    // alTocar: lo que hace ese botón; si devuelve un texto, se muestra. foco: la obra a la que vuelve el foco.
    let alTocarAviso = null;
    let focoAviso = null;
    let esperaFlotante = 0;
    const avisoFlotante = $('avisoFlotante');
    const botonFlotante = $('deshacerFlotante');

    function avisarFlotante(texto, { boton = 'Deshacer', alTocar = null, foco = null } = {}){
        $('textoFlotante').textContent = texto;
        botonFlotante.textContent = boton;
        botonFlotante.hidden = !alTocar;
        alTocarAviso = alTocar;
        focoAviso = foco;
        avisoFlotante.classList.add('visible');
        clearTimeout(esperaFlotante);
        esperaFlotante = setTimeout(cerrarFlotante, alTocar ? 8000 : 4000);
    }

    // Se va solo, pero no mientras tienes el mouse o el foco encima (salvo con Esc: ya)
    function cerrarFlotante({ ya = false } = {}){
        if (!ya && (avisoFlotante.matches(':hover') || avisoFlotante.contains(document.activeElement))){
            esperaFlotante = setTimeout(cerrarFlotante, 2000);
            return;
        }
        clearTimeout(esperaFlotante);
        avisoFlotante.classList.remove('visible');
        alTocarAviso = null;
        focoAviso = null;
    }

    // ---------- Guardar sin abrir la ficha (el «+» de las portadas) ----------
    // La guarda en «Por leer» (lo más común: la viste y la quieres para después). Si ya está en tu
    // biblioteca, el «✓» la quita. Las dos cosas se pueden deshacer desde el aviso.
    function guardarRapido(id){
        const o = porId.get(id);
        if (!o) return;
        if (Biblioteca.obtener(id)){
            quitarConDeshacer(id);
            return;
        }
        const entrada = Biblioteca.poner(id, { estado: 'por-leer' });
        if (!entrada) return;
        avisarFlotante(`Guardaste «${o.titulo}» en «Por leer».` + (Biblioteca.disponible() ? '' : ' ' + SIN_GUARDAR), { foco: id, alTocar: () => {
            const actual = Biblioteca.obtener(id);
            // Solo si sigue como la dejó el «+» (si ya la cambiaste en su ficha, no se toca)
            if (!actual || actual.cambiada !== entrada.cambiada) return actual ? 'No se quitó: ya la habías cambiado en su ficha.' : 'Ya no estaba en tu biblioteca.';
            Biblioteca.quitar(id);
            return 'Listo: ya no está en tu biblioteca.';
        } });
    }

    function quitarConDeshacer(id){
        const o = porId.get(id);
        const antes = Biblioteca.obtener(id);
        if (!o || !antes) return;
        Biblioteca.quitar(id);
        avisarFlotante(`Quitaste «${o.titulo}» de tu biblioteca.`, { foco: id, alTocar: () => {
            if (Biblioteca.obtener(id)) return 'Ya estaba otra vez en tu biblioteca.';
            Biblioteca.poner(id, { estado: antes.estado, favorito: antes.favorito, capitulo: antes.capitulo || null, nota: antes.nota || null });
            return 'Listo: volvió a tu biblioteca como estaba.';
        } });
    }

    document.querySelector('main').addEventListener('click', e => {
        const boton = e.target.closest('.guardar-rapido');
        if (!boton) return;
        const estaba = boton.classList.contains('guardada');
        guardarRapido(boton.dataset.guardar);
        if (boton.classList.contains('guardada') !== estaba) celebrarGuardado(boton);
    });

    // Al guardar, el «✓» se dibuja y «Mi biblioteca», en el menú, da un saltico: ahí quedó. Al quitar,
    // solo vuelve el «+»
    function celebrarGuardado(boton){
        if (menosMovimiento.matches || !boton.animate) return;
        const curva = 'cubic-bezier(.2, .8, .2, 1)';
        boton.firstElementChild.animate([{ transform: 'scale(.72)' }, { transform: 'none' }], { duration: 260, easing: curva });
        if (!boton.classList.contains('guardada')) return;
        const trazo = boton.querySelector('path');
        const largo = trazo.getTotalLength();
        trazo.animate([{ strokeDasharray: largo, strokeDashoffset: largo }, { strokeDasharray: largo, strokeDashoffset: 0 }], { duration: 280, delay: 60, easing: curva, fill: 'backwards' });
        const enlace = document.querySelector('.nav-link[data-seccion="biblioteca"]');
        const icono = esCelular.matches ? enlace.querySelector('svg') : enlace.querySelector('span');
        icono.animate([
            { transform: 'none', color: 'var(--hielo)' },
            { transform: 'translateY(-4px)', color: 'var(--hielo)', offset: .35, easing: 'cubic-bezier(.4, 0, .6, 1)' },
            { transform: 'none' }
        ], { duration: 420, delay: 120, easing: 'cubic-bezier(.2, .7, .4, 1)' });
    }

    // El foco, al cerrar el aviso o tocar su botón (que desaparece): al «+» de esa obra, a su lugar en la
    // biblioteca o, si no se ven, al título de lo que tienes a la vista
    const seVe = el => Boolean(el && el.isConnected && el.offsetParent !== null);
    function devolverFoco(id){
        const enBib = id && tarjetasBib.get(id);
        const destino = fichaAbierta ? botonesFicha.querySelector('[aria-pressed="true"]') || botonesFicha.querySelector('button')
            : [...document.querySelectorAll('.guardar-rapido')].find(b => b.dataset.guardar === id && seVe(b))
                || (enBib && seVe(enBib.a) ? enBib.a : document.querySelector('.seccion:not([hidden]) h2[tabindex="-1"]'));
        if (destino) destino.focus({ preventScroll: true });
    }

    botonFlotante.addEventListener('click', () => {
        const hacer = alTocarAviso;
        const foco = focoAviso;
        if (!hacer) return;
        alTocarAviso = null;
        const resultado = hacer();
        if (resultado) avisarFlotante(resultado);
        else cerrarFlotante({ ya: true });
        devolverFoco(foco);
    });

    // Esc cierra el aviso enseguida (y el foco no se pierde)
    avisoFlotante.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        if (avisoFlotante.contains(document.activeElement)) devolverFoco(focoAviso);
        cerrarFlotante({ ya: true });
    });

    // ---------- Quitar la búsqueda y todos los filtros ----------
    // Con «Limpiar», o volviendo a tocar «Catálogo» en el menú cuando ya estás en él (el menú te lleva al
    // catálogo con los filtros que tenías puestos). El orden se queda. Abajo sale «Deshacer» por si fue
    // sin querer, y Atrás también los devuelve. Devuelve false si no había nada que quitar.
    function limpiarFiltros(){
        const antes = hashCatalogo();
        const limpio = hashCatalogo({ ...estado, ...SIN_FILTROS });
        if (antes === limpio || volviendo) return false;
        const busqueda = Boolean(estado.q);
        const filtros = hashCatalogo({ ...estado, q: '' }) !== limpio;
        clearTimeout(esperaBusqueda);
        Frozen.navegar(limpio, { estado: { catalogoLimpio: true } });
        inputBuscar.value = '';
        window.scrollTo(0, 0);
        avisarFlotante(`Catálogo completo: quitaste ${busqueda && filtros ? 'la búsqueda y los filtros' : busqueda ? 'la búsqueda' : 'los filtros'}.`, { alTocar: () => {
            // Si no tocaste nada después, es como Atrás (el historial queda como estaba); si ya cambiaste
            // algo, los filtros de antes reemplazan a los de ahora
            const ruta = Frozen.ruta();
            if (ruta.seccion !== 'catalogo' || ruta.params.has('obra')) return '';
            if (history.state && history.state.catalogoLimpio) volverAtras();
            else Frozen.navegar(antes, { reemplazar: true });
            return 'Listo: el catálogo quedó como estaba.';
        } });
        return true;
    }

    enlaceMenuCatalogo.addEventListener('click', e => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const ruta = Frozen.ruta();
        if (!datosListos || ruta.seccion !== 'catalogo' || ruta.params.has('obra')) return;
        if (limpiarFiltros()) e.preventDefault();
        else if (hashCatalogo() === location.hash){
            e.preventDefault();                    // ya estás ahí y no hay nada que quitar: sube al principio
            window.scrollTo(0, 0);
        }
    });

    $('limpiarFiltros').addEventListener('click', () => {
        limpiarFiltros();
        // El botón desaparece: el foco queda en los filtros
        const primero = $('contenidoFiltros').querySelector('.opcion input:checked') || $('tituloCatalogo');
        primero.focus({ preventScroll: true });
    });

    // ---------- Tu perfil lector (en Mi biblioteca, desde 5 obras) ----------
    // Cuántas tienes, leíste y vas leyendo, unos cuantos capítulos, tus géneros, qué tipo lees más y tu
    // nota contra la de la comunidad. Es una línea que se abre (y si la dejas abierta, se recuerda).
    const MIN_PERFIL = 5;
    const MIN_NOTAS_PERFIL = 3;
    const CLAVE_PERFIL = 'frozen-project:perfil-abierto';
    const perfil = $('perfilLector');
    try { perfil.open = localStorage.getItem(CLAVE_PERFIL) === '1'; } catch (error){ /* cerrado */ }
    perfil.addEventListener('toggle', () => {
        try { if (perfil.open) localStorage.setItem(CLAVE_PERFIL, '1'); else localStorage.removeItem(CLAVE_PERFIL); } catch (error){ /* no se recuerda */ }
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
        const leidosDe = lista => lista.reduce((suma, { o, e }) => suma + capituloDe(o, e), 0);
        const capitulos = leidosDe(entradas.filter(x => !porTomos(x.o)));
        const tomos = leidosDe(entradas.filter(x => porTomos(x.o)));
        if (capitulos) cifra(`unos ${formatoNumero.format(capitulos)}`, capitulos === 1 ? 'capítulo leído' : 'capítulos leídos');
        if (tomos) cifra(formatoNumero.format(tomos), tomos === 1 ? 'tomo de novela' : 'tomos de novela');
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
        const enMinuscula = t => TIPOS[t].toLowerCase();
        const fraseTipos = porTipo.length === 1 ? `Solo ${enMinuscula(porTipo[0][0])}.`
            : `${pct[0] > 50 ? 'Sobre todo ' + enMinuscula(porTipo[0][0]) + ': ' : ''}${enumerar(porTipo.map(([t], i) => `${pct[i]} % ${enMinuscula(t)}`))}.`;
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

    /* Sellos de la ficha (con datos reales, 24-11-2026: 36 aclamadas y 22 joyas de 251 obras)
       - «Aclamada en las 4 comunidades»: AniList, MyAnimeList, Kitsu y MangaUpdates le ponen 8,3 o más
         (cada una con al menos 50 votos). Lo marca scripts/lista.mjs en la lista (o.op.acl), así sale
         al instante y coincide con la colección «Aclamadas en todas partes».
       - «Joya poco conocida»: puntaje combinado de 8,2 o más, con confianza media o alta, y entre el
         tercio menos leído del catálogo o, si es una novela, de las novelas (por lectores de AniList: las
         que no están ahí no lo llevan).
         Ver esJoya. */
    const ICONO_JOYA = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6.5 3.5h11l4 5.5L12 21 2.5 9z"/><path d="M2.5 9h19M9 3.5L12 9l3-5.5M12 9v12" fill="none" stroke="rgba(3,10,19,.55)" stroke-width="1.2"/></svg>';
    function sellosDe(o){
        const sellos = [];
        if (op(o).acl === 1){
            sellos.push({ clave: 'aclamada', icono: ICONO_ESTRELLA, texto: 'Aclamada en las 4 comunidades',
                ayuda: 'AniList, MyAnimeList, Kitsu y MangaUpdates le ponen 8,3 o más.' });
        }
        if (esJoya(o)){
            sellos.push({ clave: 'joya', icono: ICONO_JOYA, texto: 'Joya poco conocida',
                ayuda: `Muy bien valorada (8,2 o más) y entre el tercio menos leído ${esNovela(o) ? 'de las novelas' : 'del catálogo'}.` });
        }
        return sellos;
    }

    // La novela de un manga, o el manga de una novela, si está en el catálogo (o.ver); si hay varias, la más leída
    const enOtroFormato = o => (o.ver || []).map(n => porNumero.get(n)).filter(Boolean).sort(ORDENES.populares)[0] || null;

    // Junto al título: el tipo, el estado, si está en español, los sellos y el enlace a su novela o a su manga
    function pintarEtiquetas(o){
        const nodos = [crear('span', 'tipo tipo-' + o.tipo, nombreTipo(o))];
        if (ESTADOS[o.estado]) nodos.push(crear('span', 'etiqueta-estado', ESTADOS[o.estado]));
        if (o.es === 1){
            const es = crear('span', 'etiqueta-estado', 'En español');
            es.title = 'Con edición o plataforma oficial en español';
            nodos.push(es);
        }
        sellosDe(o).forEach(s => {
            const sello = crear('span', `sello sello-${s.clave}`);
            sello.title = s.ayuda;
            sello.innerHTML = s.icono;
            sello.append(crear('span', null, s.texto), crear('span', 'solo-lectores', `: ${s.ayuda}`));
            nodos.push(sello);
        });
        const otra = enOtroFormato(o);
        if (otra){
            const a = crear('a', 'etiqueta-estado etiqueta-version', `También en ${TIPOS[otra.tipo].toLowerCase()}`);
            a.href = hashObra(otra.id);
            a.dataset.obra = otra.id;
            a.insertAdjacentHTML('beforeend', ICONO_SIGUE);
            nodos.push(a);
        }
        $('fichaEtiquetas').replaceChildren(...nodos);
    }

    // Lo que opina la comunidad: el puntaje, el de cada comunidad, el reparto de votos y cómo va.
    // f: la ficha de la obra (null mientras baja, { fallo: true } si no bajó)
    function pintarComunidad(o, f){
        const c = f && !f.fallo ? f.comunidad : null;
        const p = puntaje(o);
        const cifras = crear('div', 'opinion-cifras');

        // Puntaje: combinado de varias comunidades si ya está calculado; si no, el de AniList
        const grande = crear('div', 'opinion-puntaje');
        const deDonde = Array.isArray(op(o).fuentes) ? op(o).fuentes.map(x => NOMBRES_FUENTES[x]).filter(Boolean) : [];
        if (p != null){
            const numero = crear('p', 'puntaje');
            numero.append(crear('strong', null, textoPuntaje(p)), crear('span', null, '/10'));
            numero.title = deDonde.length ? `Combinado de ${enumerar(deDonde)}` : 'Promedio de los lectores de AniList';
            grande.append(numero);
        }
        // Cuánta gente la tiene en su lista: en AniList, su puesto en el catálogo; las novelas que no están ahí se
        // ordenan entre ellas, y se dice en cuántas listas están y de qué sitio
        const [puesto, deCuantas] = puestoPopularidad.get(o.id) || [0, 0];
        const [enListas, sitio] = enAniList(o) || !Array.isArray(op(o).listas) ? [popularidad(o), 'AniList'] : [op(o).listas[0], NOMBRES_FUENTES[op(o).listas[1]]];
        const popular = enAniList(o) ? `n.º ${puesto} en popularidad` : `${textoLectores(enListas)} en ${sitio}`;
        const votos = crear('p', 'opinion-votos', p == null ? `Todavía no tiene puntaje · ${popular}`
            : op(o).votos ? `${formatoLectores.format(op(o).votos)} votos · ${popular}` : popular);
        votos.title = `${formatoNumero.format(enListas)} personas la tienen en su lista de ${sitio}: es la ${puesto} de ${deCuantas}${enAniList(o) ? '' : ' novelas coreanas y chinas'}`;
        grande.append(votos);
        cifras.append(grande);

        // Puntaje en cada comunidad (de la última vez que se renovó la obra)
        const fuentes = ['anilist', 'myanimelist', 'kitsu', 'mangaupdates'].map(x => [x, c && c.fuentes && c.fuentes[x]]).filter(([, d]) => d && Number.isFinite(d.puntaje));
        const lista = crear('ul', 'por-fuente');
        lista.setAttribute('aria-label', 'Puntaje en cada comunidad');
        if (fuentes.length) lista.append(...fuentes.map(([fuente, d]) => {
            const li = document.createElement('li');
            li.append(crear('span', 'fuente', NOMBRES_FUENTES[fuente] || fuente), ' ', crear('strong', null, textoPuntaje(d.puntaje)), ' ',
                crear('span', 'votos', `${formatoLectores.format(d.votos)} votos`));
            return li;
        }));
        else if (f) lista.append(crear('li', 'sin-enlaces', deDonde.length > 1 ? `Combinado de ${enumerar(deDonde)}.`
            : enAniList(o) ? 'Solo con el promedio de AniList, por ahora.' : 'Muy poca gente le ha puesto nota todavía. ¿La leíste? Cuenta qué te pareció aquí abajo.'));
        cifras.append(lista);

        // Reparto de votos: cuántos le pusieron cada nota, del 1 al 10
        // (mientras llega la ficha, sin barras, para que nada salte; solo lo tienen las de AniList)
        const d = f ? c && c.distribucion : enAniList(o) ? { barras: Array(10).fill(0) } : null;
        if (d && Array.isArray(d.barras)){
            const maximo = Math.max(...d.barras, 1);
            const grafico = crear('div', 'reparto');
            if (f){
                grafico.setAttribute('role', 'img');
                grafico.setAttribute('aria-label', 'Votos en AniList, del 1 al 10: ' + d.barras.map((b, i) => `${i + 1}: ${formatoPorcentaje.format(b / 100)}`).join(', '));
            } else grafico.setAttribute('aria-hidden', 'true');
            const barras = crear('div', 'reparto-barras');
            const ejes = crear('div', 'reparto-ejes');
            d.barras.forEach((b, i) => {
                const barra = crear('span', f && i >= 6 ? 'barra-voto gusta' : 'barra-voto');
                barra.style.height = Math.max(4, Math.round(100 * b / maximo)) + '%';
                barra.title = `${i + 1}: ${formatoPorcentaje.format(b / 100)}`;
                barras.append(barra);
                ejes.append(crear('span', null, String(i + 1)));
            });
            grafico.append(barras, ejes);
            cifras.append(grafico);
        }

        // Al pie: a cuántos les gusta, si va mejorando y los detalles
        const pie = crear('div', 'opinion-pie');
        if (!f) pie.append(crear('p', 'opinion-frase', 'Cargando la opinión de la comunidad…'));
        else if (d && Array.isArray(d.barras)) pie.append(crear('p', 'opinion-frase', fraseReparto(d)));
        const cambio = cambioPuntaje(o);
        if (cambio){
            const semanas = Math.max(2, Math.round(cambio.dias / 7));
            const linea = crear('p', 'evolucion evolucion-' + (cambio.sube > 0 ? 'sube' : cambio.sube < 0 ? 'baja' : 'igual'));
            const icono = crear('span', 'evolucion-icono', cambio.sube > 0 ? '▲' : '▼');
            icono.setAttribute('aria-hidden', 'true');
            // («también» solo si se ve el mismo número: 85,4 y 85,7 son «estable», pero se ven 8,5 y 8,6)
            const igual = textoPuntaje(cambio.antes) === textoPuntaje(p);
            linea.append(icono, cambio.sube > 0 ? `Va mejorando: hace ${semanas} semanas tenía ${textoPuntaje(cambio.antes)}.`
                : cambio.sube < 0 ? `Va empeorando: hace ${semanas} semanas tenía ${textoPuntaje(cambio.antes)}.`
                    : `Estable: hace ${semanas} semanas ${igual ? 'también ' : ''}tenía ${textoPuntaje(cambio.antes)}.`);
            pie.append(linea);
        }
        const detalle = crear('p', 'opinion-detalle');
        const partes = [];
        if (op(o).confianza) partes.push(`Confianza ${op(o).confianza}`);
        const leyendo = actividad(o).leyendo;
        if (leyendo) partes.push(`${formatoLectores.format(leyendo)} la están leyendo`);
        // Tendencia: lectores ganados (o perdidos) en los últimos días
        const t = tendenciaDe(o);
        if (t && Number.isFinite(t.lectores)){
            const dias = Number.isFinite(t.dias) ? t.dias : 7;
            partes.push(Math.abs(t.lectores) < 0.0005 ? `los mismos lectores que hace ${dias} días`
                : `${t.lectores > 0 ? '+' : '−'}${formatoPorcentaje.format(Math.abs(t.lectores))} de lectores en ${dias} días`);
        }
        // La fecha en que se renovó esta obra por completo (con los niveles, cada una tiene la suya)
        const fecha = c ? String(c.revisada || (comunidad && comunidad.generado) || '').slice(0, 10) : '';
        if (fecha) partes.push(`actualizado el ${textoFecha(fecha)}`);
        const comoSeCalcula = crear('a', null, 'Cómo se calcula');
        comoSeCalcula.href = '#sobre';
        detalle.append(partes.length ? partes.join(' · ') + ' · ' : '', comoSeCalcula);
        pie.append(detalle);

        $('fichaComunidad').replaceChildren(cifras, pie);
    }

    // Resumen de lo que dicen las reseñas, escrito por IA (Gemma 4) en la tarea de GitHub, y a su lado
    // qué temas elogian y critican
    function pintarResenas(o, f){
        const caja = $('fichaResenas');
        caja.closest('.caja').hidden = !enAniList(o);        // las reseñas son de AniList: las novelas que no están ahí no tienen
        if (!enAniList(o)) return;
        const c = f && !f.fallo ? f.comunidad : null;
        const resumen = c && c.resumen && c.resumen.texto ? c.resumen : null;
        const r = (c && c.resenas) || { n: 0 };
        $('notaResumen').textContent = resumen ? `Sin spoilers · IA ${resumen.modelo || 'Gemma 4'}` : '';
        caja.classList.remove('resenas-solo-texto');
        if (!f || f.fallo){
            caja.classList.add('resenas-solo-texto');
            caja.replaceChildren(!f ? crear('p', 'sin-enlaces', 'Cargando lo que dicen las reseñas…') : avisoSinFicha(o));
            return;
        }
        const texto = crear('div', 'resenas-texto');
        if (resumen) texto.append(crear('p', 'resumen-ia', resumen.texto));
        // Cuántas reseñas hay y qué tal son: «De 19 reseñas de AniList, 16 son positivas, 2 negativas y 1 mixta»
        const partes = [[r.positivas, 'positiva', 'positivas'], [r.negativas, 'negativa', 'negativas'], [r.mixtas, 'mixta', 'mixtas']]
            .filter(([x]) => x > 0).map(([x, una, varias], i) => `${x} ${i ? '' : x === 1 ? 'es ' : 'son '}${x === 1 ? una : varias}`);
        const cuantas = !r.n ? 'Todavía no tiene reseñas en AniList.'
            : r.n === 1 ? `Tiene una sola reseña en AniList, y ${partes[0].slice(2)}.` : `De ${r.n} reseñas de AniList, ${enumerar(partes)}.`;
        texto.append(crear('p', resumen ? 'nota-ia' : 'sin-enlaces', resumen
            ? `Lo escribió una IA (${resumen.modelo || 'Gemma 4'}, de Google) con las reseñas más útiles de AniList, y puede equivocarse. ${cuantas}`
            : r.n ? `${cuantas} Todavía no hay un resumen.` : cuantas));
        const temas = Array.isArray(r.temas) ? r.temas.filter(t => Array.isArray(t) && NOMBRES_TEMAS[t[0]]) : [];
        if (!temas.length){
            if (r.elogian && r.elogian.length) texto.append(crear('p', 'nota-ia', `Lo más elogiado: ${enumerar(r.elogian.map(t => NOMBRES_TEMAS[t] || t))}.`));
            if (r.critican && r.critican.length) texto.append(crear('p', 'nota-ia', `Lo más criticado: ${enumerar(r.critican.map(t => NOMBRES_TEMAS[t] || t))}.`));
            caja.classList.add('resenas-solo-texto');
        }
        caja.replaceChildren(texto, ...(temas.length ? [barrasTemas(temas)] : []));
    }

    /* Qué elogian y qué critican las reseñas, de un vistazo: por cada tema, una barra con las reseñas que
       lo elogian (claro) y las que lo critican (oscuro); el tema más comentado llena su barra y los demás,
       en proporción. Cada reseña cuenta una vez por tema (lo arma scripts/analisis.mjs).
       temas: [['historia', 9, 2], …] */
    function barrasTemas(temas){
        const bloque = crear('div', 'temas-resenas');
        const titulo = crear('h3', 'temas-titulo');
        titulo.append('Qué elogian', crear('span', 'muestra-elogio'), ' y qué critican', crear('span', 'muestra-critica'));
        const lista = crear('ul', 'temas-lista');
        const maximo = Math.max(1, ...temas.map(([, aFavor, enContra]) => aFavor + enContra));
        const parte = (clase, n) => {
            const s = crear('span', clase);
            s.style.width = Math.round(1000 * n / maximo) / 10 + '%';
            return s;
        };
        lista.append(...temas.map(([tema, aFavor, enContra]) => {
            const li = crear('li', 'tema');
            li.title = `${aFavor} ${aFavor === 1 ? 'reseña lo elogia' : 'reseñas lo elogian'} y ${enContra} ${enContra === 1 ? 'lo critica' : 'lo critican'}`;
            const barra = crear('span', 'tema-barra');
            barra.setAttribute('aria-hidden', 'true');
            if (aFavor) barra.append(parte('tema-elogio', aFavor));
            if (enContra) barra.append(parte('tema-critica', enContra));
            const cifras = crear('span', 'tema-cifras');
            const punto = crear('span', null, ' · ');
            punto.setAttribute('aria-hidden', 'true');
            cifras.append(crear('span', 'solo-lectores', 'elogios: '), String(aFavor), crear('span', 'solo-lectores', ', críticas: '), punto, String(enContra));
            li.append(crear('span', 'tema-nombre', TEMAS_CORTOS[tema]), barra, cifras);
            return li;
        }));
        bloque.append(titulo, lista);
        return bloque;
    }

    // Si la ficha no bajó (sin conexión, por ejemplo): se avisa con un botón para intentar otra vez
    function avisoSinFicha(o){
        const aviso = crear('p', 'sin-enlaces', 'No se pudo cargar el resto de la ficha. ');
        const boton = crear('button', 'boton-secundario', 'Reintentar');
        boton.type = 'button';
        boton.addEventListener('click', () => {
            pintarFicha(o, null);
            completarFicha(o);
            $('fichaTitulo').focus({ preventScroll: true });      // el botón desaparece
        });
        aviso.append(boton);
        return aviso;
    }

    // ---------- Portadas chicas de la ficha: recomendadas, del mismo autor y orden de lectura ----------
    // Las del catálogo abren su ficha; las demás, su página de AniList (y lo dicen).
    // x: { anilist (su número: ver numeroDe), titulo, portada } de una obra que puede no estar en el catálogo; datos: lo que va bajo el título
    function miniObra({ propia = null, x = null, datos = [], paso = 0, aqui = false }){
        const li = document.createElement('li');
        const el = crear(aqui ? 'div' : 'a', aqui ? 'mini-obra aqui' : 'mini-obra');
        const portada = crear('span', 'mini-portada');
        const tamanos = '(max-width: 768px) 30vw, 170px';
        if (propia){
            if (!aqui){
                el.href = hashObra(propia.id);
                el.dataset.obra = propia.id;
            }
            colorDePlaca(portada, propia);
            portada.append(imagenPortada(propia, tamanos));
        } else {
            el.href = `https://anilist.co/manga/${x.anilist}`;
            el.target = '_blank';
            el.rel = 'noopener noreferrer';
            if (x.portada) portada.append(imagenPortada({ portada: x.portada }, tamanos));
        }
        if (paso) portada.append(crear('span', 'paso', String(paso)));
        const linea = [...datos, ...(aqui ? ['Estás aquí'] : propia ? [] : ['En AniList'])].filter(Boolean).join(' · ');
        el.append(portada, crear('span', 'mini-titulo', propia ? propia.titulo : x.titulo));
        if (linea) el.append(crear('span', 'mini-datos', linea));
        li.append(el);
        return li;
    }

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
            lista.append(...otras.map(obra => miniObra({ propia: obra, datos: [TIPOS[obra.tipo], (obra.inicio || '').slice(0, 4)] })));
            partes.push(crear('h2', null, `Más de ${enumerar(autores)}`), lista);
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
    const ANIMES_A_LA_VISTA = 2;       // los demás salen con «+3 más»
    function pintarAnime(o, f){
        const bloque = $('bloqueAnime');
        const a = (f && !f.fallo && f.anime) || null;
        const animes = a && Array.isArray(a.obras) ? a.obras.filter(x => x && x.titulo && Number.isInteger(x.anilist)) : [];
        bloque.hidden = animes.length === 0;
        if (!animes.length){
            bloque.replaceChildren();
            return;
        }
        const fila = crear('div', 'anime-fila');
        const lista = crear('ul', 'animes');
        const chips = animes.map(x => {
            const li = document.createElement('li');
            const enlace = enlaceAfuera('', `https://anilist.co/anime/${x.anilist}`);
            enlace.className = 'anime';
            enlace.append(crear('strong', null, x.titulo));
            const datos = [x.formato, x.anio, x.episodios && `${formatoNumero.format(x.episodios)} ep.`, x.estado].filter(Boolean);
            if (datos.length) enlace.append(' ', crear('span', 'anime-datos', datos.join(' · ')));
            li.append(enlace);
            return li;
        });
        lista.append(...chips);
        // Las primeras dos a la vista; las demás, al tocar «+3 más» (y las que no caben en la lista, en AniList)
        const escondidas = animes.length > ANIMES_A_LA_VISTA + 1 ? chips.slice(ANIMES_A_LA_VISTA) : [];
        const enAniList = () => {
            const li = document.createElement('li');
            const mas = enlaceAfuera(`y ${a.mas} más en AniList`, `https://anilist.co/manga/${o.ids.anilist}`);
            mas.className = 'enlace-seccion';
            li.append(mas);
            return li;
        };
        if (escondidas.length){
            escondidas.forEach(li => { li.hidden = true; });
            const li = document.createElement('li');
            const boton = crear('button', 'enlace-seccion', `+${escondidas.length + (a.mas > 0 ? a.mas : 0)} más`);
            boton.type = 'button';
            boton.addEventListener('click', () => {
                escondidas.forEach(x => { x.hidden = false; });
                if (a.mas > 0) li.replaceWith(enAniList()); else li.remove();
                escondidas[0].querySelector('a').focus({ preventScroll: true });
            });
            li.append(boton);
            lista.append(li);
        } else if (a.mas > 0) lista.append(enAniList());
        fila.append(lista);

        // Dónde verlo: solo si ya se estrenó alguna (las que están por estrenar no tienen dónde)
        const ver = Array.isArray(a.ver) ? a.ver.filter(s => s && s.sitio && /^https:\/\//.test(s.url || '')) : [];
        const otros = Array.isArray(a.otros) ? a.otros.filter(Boolean) : [];
        const partes = [crear('h2', null, 'Anime y dónde verlo'), fila];
        if (ver.length){
            const sitios = crear('ul', 'donde-ver');
            const rotulo = crear('li', 'donde-ver-titulo', 'Ver en:');
            sitios.append(rotulo, ...ver.map(s => {
                const li = document.createElement('li');
                const enlace = enlaceAfuera(s.sitio, s.url);
                enlace.insertAdjacentHTML('beforeend', ICONO_AFUERA);
                li.append(enlace);
                return li;
            }));
            fila.append(sitios);
            partes.push(crear('p', 'nota-ficha', 'Según AniList. Lo que tiene cada servicio cambia según el país.'));
        } else if (otros.length){
            partes.push(crear('p', 'nota-ficha', `No lo encontramos en servicios que lleguen a Latinoamérica o España. AniList lo ubica en ${enumerar(otros)}.`));
        } else if (animes.some(x => x.estado !== 'por estrenar')){
            partes.push(crear('p', 'nota-ficha', 'No encontramos dónde verlo oficialmente.'));
        }
        bloque.replaceChildren(...partes);
    }

    // ---------- Orden de lectura: precuelas y secuelas en orden, su novela o su manga, e historias relacionadas ----------
    // La obra que estás viendo va en su lugar, marcada con «Estás aquí».
    // El tipo se dice si no hay otra cosa que decir, o si una es novela y la otra no (se suelen llamar igual).
    const tipoDe = n => { const propia = porNumero.get(n.anilist); const t = propia ? propia.tipo : n.tipo; return TIPOS[t] ? t : 'manga'; };
    const anioDeNodo = n => { const propia = porNumero.get(n.anilist); return propia ? (propia.inicio || '').slice(0, 4) : (n.anio ? String(n.anio) : ''); };
    function miniRelacionada(o, n, { aqui = false, paso = 0, relacion = '' } = {}){
        const tipo = TIPOS[tipoDe(n)];
        const cruza = (tipoDe(n) === 'novela') !== esNovela(o);
        return miniObra({ propia: porNumero.get(n.anilist) || null, x: n, paso, aqui,
            datos: aqui ? [] : [relacion, n.formato === 'one-shot' ? 'one-shot' : !relacion ? tipo : cruza ? tipo.toLowerCase() : '', anioDeNodo(n)] });
    }
    // Una versión: «novela original», «adaptación» u «otra versión» (el título de la sección ya dice en qué formato está)
    const miniVersion = n => miniObra({ propia: porNumero.get(n.anilist) || null, x: n,
        datos: [n.relacion === 'original' ? `${TIPOS[tipoDe(n)].toLowerCase()} original` : n.relacion, anioDeNodo(n)] });

    function pintarLectura(o, f){
        const bloque = $('bloqueLectura');
        const l = (f && !f.fallo && f.lectura) || null;
        const valida = n => n && Number.isInteger(n.anilist) && (porNumero.has(n.anilist) || n.titulo);
        const orden = l && Array.isArray(l.orden) ? l.orden.filter(valida) : [];
        const versiones = l && Array.isArray(l.versiones) ? l.versiones.filter(valida) : [];
        const relacionadas = l && Array.isArray(l.relacionadas) ? l.relacionadas.filter(valida) : [];
        const partes = [];
        if (orden.length >= 2 && orden.some(n => n.anilist === numeroDe(o))){
            const lista = crear('ol', 'recomendadas orden-lectura');
            lista.setAttribute('role', 'list');      // Safari no la anuncia como lista sin viñetas
            lista.append(...orden.map((n, i) => miniRelacionada(o, n, { aqui: n.anilist === numeroDe(o), paso: i + 1 })));
            partes.push(crear('h2', null, 'Orden de lectura'), lista);
        }
        if (versiones.length){
            const lista = crear('ul', 'recomendadas');
            lista.append(...versiones.map(miniVersion));
            partes.push(crear('h2', null, `También en ${enumerar([...new Set(versiones.map(n => TIPOS[tipoDe(n)].toLowerCase()))])}`), lista);
        }
        if (relacionadas.length){
            const lista = crear('ul', 'recomendadas');
            lista.append(...relacionadas.map(n => miniRelacionada(o, n, { relacion: n.relacion })));
            partes.push(crear('h2', null, 'Historias relacionadas'), lista);
            if (l.masRelacionadas > 0){
                const mas = crear('p', 'nota-ficha');
                mas.append(enlaceAfuera(`y ${l.masRelacionadas} más en AniList`, `https://anilist.co/manga/${o.ids.anilist}`));
                partes.push(mas);
            }
        }
        bloque.replaceChildren(...partes);
        bloque.hidden = partes.length === 0;
    }

    // ---------- Ponerla en una lista ----------
    $('agregarALista').addEventListener('click', () => {
        const id = fichaAbierta;
        if (id) Frozen.cargarListas().then(() => window.FrozenListas.agregarObra(id)).catch(() => avisarFlotante('No se pudo abrir. Revisa tu conexión y vuelve a intentarlo.'));
    });

    // ---------- Compartir una obra ----------
    // En el celular abre el menú de compartir del sistema; en el PC copia el enlace y lo avisa.
    // El enlace es el de la página propia de la obra (obra/<id>/, la arma scripts/paginas.mjs):
    // al compartirlo en WhatsApp o Discord salen su portada y su título.
    const ID_PAGINA = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    const enlaceObra = o => ID_PAGINA.test(o.id)
        ? new URL(`/obra/${o.id}/`, location.origin).href
        : new URL(`${location.pathname}#catalogo?obra=${encodeURIComponent(o.id)}`, location.origin).href;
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
            avisarFlotante('Enlace copiado: al mandarlo se ven su portada y su título.');
        } catch (error){
            avisarFlotante(`No se pudo copiar; el enlace es ${url}`);
        }
    });

    // ---------- Sorpréndeme: una obra al azar ----------
    // En el catálogo, entre las que cumplen tus filtros; en Inicio, entre todas. Si hay al menos 3 bien
    // valoradas (7,5 o más), sale una de esas. No repite ninguna de las últimas 10.
    const ultimasSorpresas = [];
    function sorprender(lista, boton){
        if (!lista.length || volviendo || Frozen.preparando()) return;
        const buenas = lista.filter(o => (puntaje(o) || 0) >= 75);
        let opciones = buenas.length >= 3 ? buenas : lista;
        const nuevas = opciones.filter(o => !ultimasSorpresas.includes(o.id));
        if (nuevas.length) opciones = nuevas;
        const elegida = opciones[Math.floor(Math.random() * opciones.length)];
        ultimasSorpresas.push(elegida.id);
        if (ultimasSorpresas.length > 10) ultimasSorpresas.shift();
        // Como al tocar una obra: Atrás cierra la ficha y el foco vuelve a este botón
        origenFicha = boton;
        portadaTocada = null;          // no sale de ninguna portada
        Frozen.navegar(hashObra(elegida.id), { estado: { ficha: true, hondo: 1 } });
    }
    $('sorprendeme').addEventListener('click', () => sorprender(resultados(), $('sorprendeme')));
    $('sorprendemeInicio').addEventListener('click', () => sorprender(obras, $('sorprendemeInicio')));
    $('sorprendemeFiltros').addEventListener('click', () => {
        hojaFiltros.close();
        sorprender(resultados(), botonFiltros);
    });

    // ---------- Tecla «/»: lleva al buscador del catálogo ----------
    // No se activa mientras escribes en un campo ni con una ventana abierta.
    document.addEventListener('keydown', e => {
        if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
        const t = e.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        if (document.querySelector('dialog[open]')) return;
        e.preventDefault();
        if (fichaAbierta || Frozen.ruta().seccion !== 'catalogo') Frozen.navegar(hashCatalogo(), { directo: true });
        window.scrollTo(0, 0);
        inputBuscar.focus();
        inputBuscar.select();
    });

    // «Si te gustó…»: las que recomiendan los lectores de AniList (de las novelas que no están ahí, las que
    // MangaUpdates relaciona con ellas y están en el catálogo)
    function pintarRecomendadas(o, f){
        const c = f && !f.fallo ? f.comunidad : null;
        const recs = (c && Array.isArray(c.recomendaciones)) ? c.recomendaciones.filter(r => r && r.anilist && (porNumero.has(r.anilist) || r.titulo)) : [];
        $('bloqueRecomendadas').hidden = recs.length === 0;
        $('tituloRecomendadas').textContent = enAniList(o) ? 'Si te gustó, los lectores recomiendan' : 'Si te gustó, prueba con estas';
        $('fichaRecomendadas').replaceChildren(...recs.map(r => {
            const item = miniObra({ propia: porNumero.get(r.anilist) || null, x: r, datos: tipoDe(r) === 'novela' ? [TIPOS.novela] : [] });
            if (r.votos) item.firstElementChild.title = `${formatoNumero.format(r.votos)} ${r.votos === 1 ? 'voto' : 'votos'} de lectores de AniList`;
            return item;
        }));
    }

    // ---------- Vistas hace poco: las últimas fichas que abriste (solo en este navegador) ----------
    // En Inicio, para volver a una obra que estabas comparando.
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
    }

    function tarjetaVista(o){
        let t = tarjetasVistas.get(o.id);
        if (!t){
            const li = document.createElement('li');
            const a = crear('a', 'vista-obra');
            a.dataset.obra = o.id;
            a.href = hashInicio(o.id);
            const portada = crear('span', 'vista-portada');
            colorDePlaca(portada, o);
            portada.append(imagenPortada(o, '44px'));
            const texto = crear('span', 'vista-texto');
            const p = puntaje(o);
            texto.append(crear('span', 'vista-titulo', o.titulo), crear('span', 'vista-datos', [TIPOS[o.tipo], p == null ? '' : textoPuntaje(p)].filter(Boolean).join(' · ')));
            a.append(portada, texto);
            li.append(a);
            t = { li, a };
            tarjetasVistas.set(o.id, t);
        }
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
        avisarFlotante('Se borraron las vistas hace poco.');
        $('tituloInicio').focus({ preventScroll: true });     // el botón desaparece con la fila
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
    const fichasListas = new Map();      // id -> su ficha, si ya llegó
    function cargarFicha(id){
        if (!fichas.has(id)){
            const promesa = fetch(`datos/fichas/${encodeURIComponent(id)}.json`, { cache: 'no-cache' })
                .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
                .then(f => { fichasListas.set(id, f); return f; });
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
    // Ocupa la página, debajo de la barra, y el apartado de donde vienes espera escondido: al volver
    // sigues por donde ibas, con tus filtros. «Volver» sale del todo aunque hayas pasado de una ficha a
    // otra; Atrás va una por una. (history.state.hondo: cuántas fichas hay apiladas; sin él, llegaste
    // directo con un enlace y no hay a dónde regresar en el historial.)
    let esperaFicha = 0;
    const TEXTO_VOLVER = { inicio: 'Volver a Inicio', catalogo: 'Volver al catálogo', listas: 'Volver a la lista', biblioteca: 'Volver a Mi biblioteca' };

    // En el celular cada caja va en el orden en que se decide si leerla (también para los lectores de
    // pantalla, por eso se mueven de verdad y no solo a la vista); en el PC, en dos columnas
    function acomodarFicha(){
        const [biblioteca, leer, datos, lectores, anime] = ['fichaBiblioteca', 'cajaLeer', 'cajaDatos', 'cajaLectores', 'bloqueAnime'].map($);
        if (esCelular.matches){
            datos.before(biblioteca);
            datos.after(leer, lectores, anime);
        } else {
            $('fichaLado').append(biblioteca, leer);
            datos.before(lectores);
            document.querySelector('#fichaPrincipal > .ficha-fuente').before(anime);
        }
    }
    acomodarFicha();
    esCelular.addEventListener('change', acomodarFicha);

    // ---------- La portada que viaja al abrir y cerrar una ficha (la mueve sitio.js) ----------
    // Sale de la portada que tocaste y, al cerrar, vuelve a su lugar si todavía está a la vista
    const PORTADAS = '.obra-portada, .para-ti-portada, .vista-portada, .guardada-portada, .mini-portada, .fila-portada';
    let portadaTocada = null;
    let portadaRegreso = null;
    function portadaDe(el){
        if (!el || el.matches('.carta-enlace, .guardada-portada')) return el;
        const fila = el.closest('li');           // en Mi biblioteca se toca el título y la portada va al lado
        return el.querySelector(PORTADAS) || (fila && fila.querySelector(PORTADAS));
    }
    Frozen.viajeras.ficha = (momento, cambio) => {
        const llega = momento === 'despues';
        if (cambio === 'ficha-cierra') return llega ? portadaRegreso : $('fichaPortada');
        return llega ? $('fichaPortada') : portadaTocada;
    };

    // ---------- Reseñas de los lectores ----------
    // Su código se baja, y se le piden a la base, cuando te acercas a su caja: quien no llega hasta ahí no gasta
    // nada. Desde la página propia de la obra se llega con &resena=nueva (el campo abierto) o &resena=todas (a leerlas)
    const cajaLectores = $('cajaLectores');
    const cercaDeLectores = new IntersectionObserver(entradas => {
        if (entradas.some(e => e.isIntersecting)) cargarLectores();
    }, { rootMargin: '700px 0px' });
    function esperarLectores(){
        if (window.FrozenResenas) window.FrozenResenas.desmontar();
        $('notaLectores').textContent = '';
        $('fichaLectores').replaceChildren(crear('p', 'lectores-espera', 'Cargando las reseñas…'));
        cercaDeLectores.unobserve(cajaLectores);
        cercaDeLectores.observe(cajaLectores);
        if (Frozen.ruta().params.has('resena') || ibaAPublicarResena()) cargarLectores();
    }
    // Entró a su cuenta para publicar (con Discord la página se vuelve a cargar): resenas.js sigue donde iba
    const ibaAPublicarResena = () => {
        try { return (sessionStorage.getItem('frozen-project:resenas:seguir') || '').split(' ')[0] === fichaAbierta; } catch (error){ return false; }
    };
    async function cargarLectores(){
        cercaDeLectores.unobserve(cajaLectores);
        const id = fichaAbierta;
        try {
            const Resenas = await Frozen.cargarResenas();
            if (fichaAbierta !== id) return;
            const pide = Frozen.ruta().params.get('resena');
            Resenas.montar({ lugar: $('fichaLectores'), nota: $('notaLectores'), obra: porId.get(id), escribir: pide === 'nueva', leer: pide === 'todas' });
        } catch (error){
            if (fichaAbierta !== id) return;
            const aviso = crear('p', 'lectores-espera', 'No se pudieron cargar las reseñas. ');
            const boton = crear('button', 'enlace-seccion', 'Reintentar');
            boton.type = 'button';
            boton.addEventListener('click', cargarLectores);
            aviso.append(boton);
            $('fichaLectores').replaceChildren(aviso);
        }
    }

    // altura: por dónde ibas en el apartado
    function abrirFicha(id, seccion, { enfocar = true, altura = 0 } = {}){
        const o = porId.get(id);
        if (!o){
            // Enlace a una obra que ya no está: se queda en el apartado
            Frozen.navegar(hashSinFicha(), { reemplazar: true, directo: true });
            return;
        }
        if (fichaAbierta === id && seccionFicha === seccion) return;
        guardarCapituloEscrito();               // lo que quedó escrito en la ficha anterior
        if (!fichaAbierta) alturaAntes = altura;
        else if (seccionFicha !== seccion) alturaAntes = 0;
        fichaAbierta = id;
        seccionFicha = seccion;
        ultimaObra = id;
        anotarVista(id);

        const portada = $('fichaPortada');
        portada.style.removeProperty('--color-placa');
        colorDePlaca(portada, o);
        const img = imagenPortada(o, '(max-width: 559px) 104px, (max-width: 768px) 150px, 264px');
        img.loading = 'eager';
        img.alt = `Portada de ${o.titulo}`;
        // Mientras llega la grande se ve la que tocaste, que ya está cargada: así no parpadea en el camino
        const tocada = portadaTocada && portadaTocada.querySelector('img');
        portadaTocada = null;
        const previa = tocada && tocada.complete && tocada.naturalWidth ? tocada.cloneNode() : null;
        if (previa){
            previa.loading = 'eager';
            previa.decoding = 'sync';
            previa.className = o.chica ? 'portada-previa chica' : 'portada-previa';
        }
        portada.replaceChildren(...[previa, img].filter(Boolean));

        $('textoVolver').textContent = TEXTO_VOLVER[seccion] || TEXTO_VOLVER.catalogo;
        $('fichaTitulo').textContent = o.titulo;
        pintarEtiquetas(o);
        pintarBotonesFicha(id);
        pintarFuente(o);
        // Lo que trae la lista se ve al instante; lo demás llega con la ficha de la obra (casi siempre ya
        // bajó: ver «Fichas», y entonces se pinta todo de una vez). Mientras tanto las cajas de abajo guardan
        // silencio, para que aparezcan una sola vez y completas en vez de saltar; si tarda más de medio
        // segundo, se ve lo que hay.
        const yaLlego = fichasListas.get(id) || null;
        pintarOtrosTitulos(o, yaLlego);
        pintarFicha(o, yaLlego);
        ficha.classList.remove('sin-obra');
        ficha.classList.toggle('llegando', !yaLlego);
        clearTimeout(esperaFicha);
        if (!yaLlego) esperaFicha = setTimeout(() => ficha.classList.remove('llegando'), 500);

        ficha.hidden = false;
        document.body.classList.add('ficha-abierta');
        window.scrollTo(0, 0);
        if (enfocar) $('fichaTitulo').focus({ preventScroll: true });
        Frozen.cambiarTitulo(o.titulo);
        esperarLectores();
        if (!yaLlego) completarFicha(o);
    }

    // De dónde salen los datos y la portada, con el enlace a su página en ese sitio
    const SITIO_PORTADA = [[/myanimelist\.net/, 'MyAnimeList'], [/bgm\.tv/, 'Bangumi']];
    function pintarFuente(o){
        const linea = $('fichaFuente');
        if (enAniList(o)){
            linea.replaceChildren('Datos y portada de ', enlaceAfuera('esta obra en AniList', `https://anilist.co/manga/${o.ids.anilist}`), '.');
            return;
        }
        const otra = SITIO_PORTADA.find(([re]) => re.test(o.portada));
        const datos = enlaceAfuera('esta novela en MangaUpdates', `https://www.mangaupdates.com/series/${o.ids.mu.toString(36)}`);
        if (!otra) linea.replaceChildren('Datos y portada de ', datos, '.');
        else linea.replaceChildren('Datos de ', datos, '; portada de ', otra[1] === 'MyAnimeList' && o.ids.mal ? enlaceAfuera('MyAnimeList', `https://myanimelist.net/manga/${o.ids.mal}`) : otra[1], '.');
    }

    // Otros títulos: el romanizado y el original (este llega con la ficha, marcado con su idioma para los
    // lectores de pantalla). Mientras llega, la línea guarda su lugar: casi todas lo tienen
    function pintarOtrosTitulos(o, f){
        const igual = (a, b) => a.toLowerCase() === b.toLowerCase();
        const romaji = o.titulos && o.titulos.romaji;
        const nativo = f && f.nativo;
        const partes = [];
        if (romaji && !igual(romaji, o.titulo)) partes.push(document.createTextNode(romaji));
        if (nativo && !igual(nativo, o.titulo) && !(romaji && igual(nativo, romaji))){
            const original = crear('span', null, nativo);
            original.lang = idiomaOriginal(o);
            partes.push(original);
        }
        const linea = $('fichaOtrosTitulos');
        linea.replaceChildren(...(partes.length || f ? partes.flatMap((p, i) => i ? [' · ', p] : [p]) : ['\u00a0']));
        linea.hidden = Boolean(f) && partes.length === 0;
    }

    function pintarFicha(o, f){
        pintarDatos(o, f);
        pintarComunidad(o, f);
        pintarResenas(o, f);
        pintarDondeLeer(o, f);
        pintarAnime(o, f);
        pintarLectura(o, f);
        pintarMismoAutor(o, f);
        pintarRecomendadas(o, f);
    }

    // Cuando llega la ficha (si sigue abierta la misma obra), se completa todo
    async function completarFicha(o){
        let f;
        try { f = await cargarFicha(o.id); }
        catch (error){ f = { fallo: true }; }
        if (fichaAbierta !== o.id) return;
        pintarOtrosTitulos(o, f);
        pintarFicha(o, f);
        clearTimeout(esperaFicha);
        ficha.classList.remove('llegando');
    }

    // Si llegas directo a una ficha con un enlace, su lugar se ve desde el principio (y no el apartado de abajo)
    function reservarFicha(){
        const ruta = Frozen.ruta();
        if (!ruta.params.has('obra') || !TEXTO_VOLVER[ruta.seccion]) return;
        $('textoVolver').textContent = TEXTO_VOLVER[ruta.seccion];
        $('fichaTitulo').textContent = 'Cargando…';
        ficha.classList.add('llegando', 'sin-obra');
        ficha.hidden = false;
        document.body.classList.add('ficha-abierta');
    }

    // Quién la creó: "Tatsuki Fujimoto", o con lo que hizo cada uno si son varios
    // ("Chugong (historia original) y DUBU (arte)"); si todos hacen historia y arte, sobra decirlo. El nombre no se corta entre dos líneas,
    // lo que hizo va en un tono más suave y el nombre original aparece al pasar el mouse.
    function textoAutores(autores){
        const solo = autores.every(a => a.rol === 'historia y arte');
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
    // minutos por capítulo; en las novelas, unas 4 horas por tomo (cerca de 55.000 palabras) o, en las que van
    // por capítulos, unos 10 minutos por capítulo. En las chinas que solo se cuentan por tomos no se calcula: cada
    // «tomo» es una parte de la historia, con cientos de capítulos.
    // "unas 30 horas" (de 10 horas para arriba, de 5 en 5)
    const MINUTOS_POR_TOMO = { manga: 45, novela: 240 };
    const MINUTOS_POR_CAPITULO = 5, MINUTOS_POR_CAPITULO_NOVELA = 10;
    function textoLectura(o, tomos, capitulos){
        const deInternet = esNovela(o) && Boolean(o.idioma);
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

    // Un dato con su nombre. valor: un texto o los nodos que lo forman
    function ponerDato(dl, termino, ...valor){
        const caja = crear('div', 'dato');
        const dd = document.createElement('dd');
        dd.append(...valor);
        caja.append(crear('dt', null, termino), dd);
        dl.append(caja);
        return caja;
    }
    function fila(dl, termino, valor){
        if (valor != null && valor !== '') ponerDato(dl, termino, String(valor));
    }

    // Quién la creó, fechas, capítulos, tomos, tiempo de lectura, géneros y etiquetas (los autores,
    // el fin, los capítulos y los tomos vienen en la ficha)
    // Mientras llega la ficha (f es null), «Creado por», «Capítulos», «Tomos» (en el manga casi todas
    // los tienen; en el manhwa y el manhua, pocas; las novelas solo tienen tomos) y «Para leerla» guardan su lugar con una barrita:
    // así, al llegar, los géneros y las etiquetas no saltan hacia abajo. Si no se pudo cargar
    // (f.fallo), solo quedan los datos que ya había.
    function filaCargando(dl, termino){
        const caja = ponerDato(dl, termino, crear('span', 'dato-cargando'));
        caja.setAttribute('aria-hidden', 'true');
    }

    function pintarDatos(o, f){
        const dl = $('fichaDatos');
        dl.replaceChildren();
        if (!f) filaCargando(dl, 'Creado por');
        else if (Array.isArray(f.autores) && f.autores.length) ponerDato(dl, 'Creado por', ...textoAutores(f.autores));
        fila(dl, 'Salió', textoFechaMedia(o.inicio));
        if (!f){
            if (!porTomos(o)) filaCargando(dl, 'Capítulos');
            if (o.tipo === 'manga' || porTomos(o)) filaCargando(dl, 'Tomos');
            if (!porTomos(o) || !o.idioma) filaCargando(dl, 'Para leerla');
        }
        // Si ya tiene fecha para su final (Seraph of the End: 4 de diciembre de 2026), «Termina»
        if (f && f.fin) fila(dl, String(f.fin) > new Date().toISOString().slice(0, 10) ? 'Termina' : 'Terminó', textoFechaMedia(f.fin));
        // Capítulos y tomos: los de AniList si ya terminó; si sigue saliendo, los publicados
        // hasta ahora según MangaUpdates, Kitsu o MangaDex (los actualiza la tarea de lunes a viernes)
        const c = (f && f.comunidad) || {};
        const publicados = c.publicados || {};
        // «hasta ahora» va una sola vez, en el primero de los tres que aparezca
        let hastaAhora = o.estado === 'terminado' ? '' : ' hasta ahora';
        const conHasta = texto => { const t = texto + hastaAhora; hastaAhora = ''; return t; };
        if (f){
            if (f.capitulos) fila(dl, 'Capítulos', formatoNumero.format(f.capitulos));
            else if (publicados.ultimo) fila(dl, 'Capítulos', conHasta(formatoNumero.format(publicados.ultimo)));
            if (f.tomos) fila(dl, 'Tomos', formatoNumero.format(f.tomos));
            else if (publicados.tomos) fila(dl, 'Tomos', conHasta(formatoNumero.format(publicados.tomos)));
            const lectura = textoLectura(o, f.tomos || publicados.tomos, f.capitulos || publicados.ultimo);
            if (lectura) fila(dl, 'Para leerla', conHasta(lectura));
        }
        const generos = o.generos.map(g => GENEROS[g]).filter(Boolean).join(', ');
        if (generos) ponerDato(dl, 'Géneros', generos).classList.add('dato-generos');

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
                a.title = 'Ver más obras con esta etiqueta';
                if (Number.isFinite(e.voto)) a.append(crear('span', 'voto', `${e.voto} %`));
                li.append(a);
                lista.append(li);
            });
            const caja = ponerDato(dl, 'Etiquetas', lista);
            caja.classList.add('dato-etiquetas');
            caja.firstElementChild.className = 'solo-lectores';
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
                    const a = enlaceAfuera('', e.url);
                    a.append(crear('span', 'sitio', e.sitio));
                    if (g.conIdioma && IDIOMAS[e.idioma]) a.append(crear('span', 'idioma', IDIOMAS[e.idioma]));
                    a.insertAdjacentHTML('beforeend', ICONO_AFUERA);
                    li.append(a);
                    lista.append(li);
                });
                bloque.append(crear('h3', null, g.titulo), lista);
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

    // Cierra la ficha porque cambió la dirección (Volver, Atrás, otro apartado…). Si quedó a la vista el
    // apartado del que venías, sigue por donde ibas
    function cerrarFicha(seccion){
        if (!fichaAbierta) return;
        guardarCapituloEscrito();
        fichaAbierta = null;
        ficha.hidden = true;
        document.body.classList.remove('ficha-abierta');
        if (window.FrozenResenas) window.FrozenResenas.desmontar();
        if (seccion === seccionFicha) window.scrollTo(0, alturaAntes);
    }

    function volverDeFicha(){
        if (volviendo) return;
        const hondo = history.state && history.state.hondo;
        if (hondo) volverAtras(hondo);
        else Frozen.navegar(hashSinFicha(), { reemplazar: true });
    }
    $('fichaCerrar').addEventListener('click', volverDeFicha);
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !e.defaultPrevented && fichaAbierta && !document.querySelector('dialog[open]')) volverDeFicha();
    });

    // ---------- Seguir la dirección ----------
    function aplicarRuta(ruta, { inicial = false } = {}){
        if (!datosListos) return;
        const obra = ruta.params.get('obra');
        const altura = obra ? window.scrollY : 0;      // antes de pintar: después, el navegador tendría que acomodar todo para decirla
        const veniaDeFicha = Boolean(fichaAbierta);
        if (ruta.seccion === 'catalogo'){
            const antes = hashCatalogo();
            estado = estadoDesdeParams(ruta.params);
            if (hashCatalogo() !== antes){       // otros filtros: desde el principio
                limite = POR_TANDA;
                alturaAntes = 0;
            }
            pintar();
        } else if (ruta.seccion === 'biblioteca'){
            const antes = hashBiblioteca();
            vistaBib = vistaDesdeParams(ruta.params);
            if (seccionPintada !== 'biblioteca') empezando = false;
            // Al abrir una ficha o volver de ella, la lista sigue en el orden en que la dejaste
            pintarBiblioteca({ reordenar: seccionPintada !== 'biblioteca' || hashBiblioteca() !== antes || !(obra || veniaDeFicha) });
        } else if (ruta.seccion === 'inicio' && !obra) pintarInicio();
        seccionPintada = ruta.seccion;

        if (obra && TEXTO_VOLVER[ruta.seccion]) abrirFicha(obra, ruta.seccion, { enfocar: !inicial, altura });
        else cerrarFicha(ruta.seccion);
        // Al cerrar una ficha, el foco regresa a la portada que la abrió (o, si llegaste directo a la ficha
        // con un enlace, a esa misma obra en el catálogo o la biblioteca). Si se cerró porque fuiste a otro
        // apartado (p. ej. «Cómo se calcula» lleva a «Sobre el sitio»), o esa portada ya no se ve, el foco
        // va al título del apartado que quedó a la vista.
        if (!obra && ultimaObra){
            const tarjeta = ruta.seccion === 'biblioteca' ? tarjetasBib.get(ultimaObra) : tarjetas.get(ultimaObra);
            const suya = seVe(origenFicha) ? origenFicha : tarjeta && seVe(tarjeta.a) ? tarjeta.a : null;
            // La portada vuelve a su lugar solo si es la misma obra
            portadaRegreso = suya && suya.dataset.obra === ultimaObra ? portadaDe(suya) : null;
            const destino = suya || document.querySelector(`.seccion[data-seccion="${ruta.seccion}"] h2[tabindex="-1"]`);
            if (destino) destino.focus({ preventScroll: true });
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
        if (volviendo || Frozen.preparando()) return;      // la ficha anterior se está cerrando, o ya se está abriendo una
        // Si la tocaste dentro de otra ficha (recomendadas, del mismo autor, orden de lectura), ese
        // enlace desaparece al cambiar la ficha: el foco, al cerrar, vuelve a lo que abrió la primera
        if (!fichaAbierta) origenFicha = a;
        portadaTocada = portadaDe(a);
        const debajo = fichaAbierta ? history.state && history.state.hondo : 0;
        Frozen.navegar(a.getAttribute('href'), { estado: { ficha: true, hondo: debajo == null ? null : debajo + 1 } });
    }
    document.querySelector('main').addEventListener('click', alTocarObra);

    // ---------- Controles ----------
    $('filtroPublicacion').addEventListener('change', e => {
        if (e.target.name === 'publicacion') cambiarEstado({ publicacion: e.target.value });
    });
    $('filtroAnime').addEventListener('click', () => cambiarEstado({ anime: !estado.anime }));
    $('filtroEspanol').addEventListener('click', () => cambiarEstado({ espanol: !estado.espanol }));
    $('filtroAnio').addEventListener('change', e => cambiarEstado({ anio: e.target.value }));
    $('filtroLargo').addEventListener('change', e => cambiarEstado({ largo: e.target.value }));
    document.querySelectorAll('.filtro-tipo').forEach(grupo => grupo.addEventListener('change', e => cambiarEstado({ tipo: e.target.value })));

    selectOrden.addEventListener('change', () => cambiarEstado({ orden: selectOrden.value }));

    // Buscador: filtra mientras escribes (con una pausa corta para no repintar en cada letra)
    const textoBuscado = () => inputBuscar.value.replace(/\s+/g, ' ').trim().slice(0, MAX_BUSQUEDA);
    inputBuscar.addEventListener('focus', pedirNombres);
    alLlegarNombres.push(() => {
        if (!datosListos || !estado.q) return;
        catalogoPintado = '';
        pintar();
    });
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
    $('botonesColecciones').addEventListener('click', e => {
        const boton = e.target.closest('[data-col]');
        if (!boton || boton.disabled) return;
        cambiarEstado({ col: estado.col === boton.dataset.col ? '' : boton.dataset.col });
    });

    zonaGeneros.addEventListener('click', e => {
        const boton = e.target.closest('.chip');
        if (!boton || boton.disabled) return;
        const g = boton.dataset.genero;
        if (estado.generos.includes(g)) cambiarEstado({ generos: estado.generos.filter(x => x !== g), sin: [...estado.sin, g] });
        else if (estado.sin.includes(g)) cambiarEstado({ sin: estado.sin.filter(x => x !== g) });
        else cambiarEstado({ generos: [...estado.generos, g] });
    });

    // En el PC los filtros están siempre a la vista, a un lado; en el celular, el mismo contenido va en una
    // hoja que sube desde abajo
    function acomodarFiltros(){
        if (hojaFiltros.open) hojaFiltros.close();
        (esCelular.matches ? hojaFiltros : $('panelFiltros')).append($('contenidoFiltros'));
    }
    acomodarFiltros();
    esCelular.addEventListener('change', acomodarFiltros);
    botonFiltros.addEventListener('click', () => { if (!hojaFiltros.open) hojaFiltros.showModal(); });
    // Al ver las obras, desde la primera
    $('verResultados').addEventListener('click', () => {
        hojaFiltros.close();
        window.scrollTo(0, 0);
    });
    $('cerrarFiltros').addEventListener('click', () => hojaFiltros.close());

    // Traer tu lista de AniList o MyAnimeList, y guardar o cargar una copia
    const dialogoListas = $('dialogoListas');
    [$('abrirListas'), $('traerMiLista')].forEach(b => b.addEventListener('click', () => {
        if (!dialogoListas.open) dialogoListas.showModal();
    }));
    $('cerrarListas').addEventListener('click', () => dialogoListas.close());
    // Tocar afuera de un diálogo o de la hoja de filtros los cierra (si el toque empezó afuera)
    [dialogoListas, hojaFiltros].forEach(d => {
        let empezoAfuera = false;
        const afuera = e => {
            const r = d.getBoundingClientRect();
            return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
        };
        d.addEventListener('pointerdown', e => { empezoAfuera = d.open && afuera(e); });
        d.addEventListener('click', e => { if (empezoAfuera && d.open && afuera(e)) d.close(); });
    });

    // ---------- Cargar los datos ----------
    function mostrarError(){
        const aviso = () => {
            const li = crear('li', 'estado-lista');
            li.append(crear('strong', null, 'No se pudo cargar el catálogo.'), crear('span', null, 'Revisa tu conexión y vuelve a intentarlo.'), document.createElement('br'));
            const boton = crear('button', 'boton-secundario', 'Reintentar');
            boton.type = 'button';
            boton.addEventListener('click', reintentar);
            li.append(boton);
            return li;
        };
        [rejilla, rejillaBib, $('listaPopulares'), $('cargandoListas')].forEach(lista => { if (lista) lista.replaceChildren(aviso()); });
        rejillaBib.hidden = false;
        ordenPintado = catalogoPintado = '';
        conteo.textContent = '';
        // Si venías directo a una ficha, se ve el apartado de abajo, que dice qué pasó
        ficha.hidden = true;
        document.body.classList.remove('ficha-abierta');
        if (!datosListos) zonaGeneros.replaceChildren(crear('p', 'ayuda-filtro', 'No se pudieron cargar los géneros.'));
    }

    // «Reintentar» desaparece al empezar a cargar: el foco pasa al título del apartado
    function reintentar(){
        cargar();
        const titulo = document.querySelector('.seccion:not([hidden]) h2[tabindex="-1"]');
        if (titulo) titulo.focus({ preventScroll: true });
    }

    async function cargar(){
        const fantasmas = cuantos => Array.from({ length: cuantos }, () => {
            const li = crear('li', 'tarjeta fantasma');
            li.setAttribute('aria-hidden', 'true');
            li.append(crear('span', 'obra-portada'));
            return li;
        });
        rejilla.replaceChildren(...fantasmas(10));
        $('listaPopulares').replaceChildren(...fantasmas(6));
        conteo.textContent = 'Cargando…';
        // Lo que tienes guardado se sabe desde ya: la biblioteca vacía no espera al catálogo
        const guardadas = Biblioteca.todas().length;
        rejillaBib.replaceChildren(crear('li', 'estado-lista', 'Cargando tu biblioteca…'));
        if ($('cargandoListas')) $('cargandoListas').replaceChildren(crear('li', 'estado-lista', 'Cargando las listas…'));
        $('bibliotecaVacia').hidden = guardadas > 0;
        $('mandosBiblioteca').hidden = rejillaBib.hidden = guardadas === 0;
        perfil.hidden = guardadas < MIN_PERFIL;
        construirChipsBiblioteca();
        if (!datosListos) zonaGeneros.replaceChildren(crear('p', 'ayuda-filtro', 'Cargando los géneros…'));
        try {
            const [respuesta, datosPopulares] = await Promise.all([pedirDatos('datos/lista.json'), cargarPopulares()]);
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
            porNumero = new Map(obras.filter(numeroDe).map(o => [numeroDe(o), o]));
            etiquetasConocidas = new Map(Object.entries(datos.etiquetas || {}).map(([id, e]) => [id, { nombre: (e && e.nombre) || id, en: Boolean(e && e.en) }]));
            // Cada una, entre las que tienen los lectores contados en el mismo sitio: [su puesto, de cuántas]
            const porLectores = [...obras].sort(ORDENES.populares);
            const deAniList = porLectores.filter(enAniList);
            puestoPopularidad = new Map([deAniList, porLectores.filter(o => !enAniList(o))].flatMap(grupo => grupo.map((o, i) => [o.id, [i + 1, grupo.length]])));
            pocoLeidas = new Set([deAniList.filter(esNovela), deAniList.filter(o => !esNovela(o))]
                .flatMap(grupo => grupo.slice(Math.floor(grupo.length * 2 / 3))).map(o => o.id));
            tarjetas = new Map();
            ordenPintado = catalogoPintado = '';
            indiceBusqueda = null;
            // La primera vez en un celular se pinta cuando ya no se ve el hielo (sitio.js); mientras tanto se van
            // bajando las portadas que se ven primero
            const espera = Frozen.trasElHielo();
            if (espera){
                populares = datosPopulares;
                obrasDelAbanico().forEach((o, i) => bajarPortada(o, tamanosEnAbanico(i)));
                if (populares) adelantarPortadas(PERIODOS_BASE[0]);
                await espera;
            }
            construirChips();
            construirColecciones();
            pintarPopulares(datosPopulares);
            pintarFechaDatos(datos.actualizado);
            datosListos = true;
            avisarListo();
            $('sorprendemeInicio').disabled = false;
            // Los enlaces de Inicio y del menú quedan listos aunque llegues a otro apartado
            pintarInicio();
            cercaDeOpiniones.observe($('cercaDeOpiniones'));
            Frozen.alCompas($('listaPopulares'), $('inicioParaTi'), $('vistasRecientes'));
            aplicarRuta(Frozen.ruta(), { inicial: true });
            if (abriendoAqui() && seccionPintada === 'biblioteca') entrarEnFila([...rejillaBib.children]);
            Frozen.pintado({ ficha: Boolean(fichaAbierta) });
            // El catálogo y el índice del buscador se arman aparte, en un rato libre después de la entrada: así ya
            // están listos cuando los usas (sus portadas no se bajan hasta que se ven)
            setTimeout(() => {
                enUnRato(pintar);
                enUnRato(() => { if (!indiceBusqueda) construirIndiceBusqueda(); });
            }, 2500);
        } catch (error){
            mostrarError();
        }
    }

    // ---------- Lo que usan listas.js y resenas.js ----------
    // Las obras que mejor coinciden con un texto: primero por el nombre, después por lo populares que son
    function buscarObras(texto, maximo){
        const q = normalizar(texto);
        if (!q) return [];
        pedirNombres();
        if (!indiceBusqueda) construirIndiceBusqueda();
        return obras.map(o => ({ o, c: coincidencia(o, q) })).filter(x => x.c)
            .sort((a, b) => a.c.nivel - b.c.nivel || popularidad(b.o) - popularidad(a.o)).slice(0, maximo)
            .map(({ o, c }) => ({ o, nivel: c.nivel, alias: c.principal ? '' : c.nombre }));
    }
    // Si ninguna se llama así, las que se parecen (cuando ya llegaron los otros nombres)
    const obrasParecidas = texto => esperandoNombres ? [] : masParecidas(texto).map(({ o, nombre }) => ({ o, alias: nombre === o.titulo ? '' : nombre }));
    function botonGuardar(o){
        const boton = crear('button', 'guardar-rapido');
        boton.type = 'button';
        boton.dataset.guardar = o.id;
        pintarGuardar(boton, o);
        return boton;
    }
    window.FrozenCatalogo = {
        listo: new Promise(listo => { avisarListo = listo; }),
        obras: () => obras,
        obra: id => porId.get(id),
        crear, trazo, imagenPortada, colorDePlaca, botonGuardar, buscarObras, obrasParecidas, normalizar,
        pedirNombres, alLlegarNombres: hacer => { alLlegarNombres.push(hacer); },
        TIPOS, ETIQUETAS_BIB, NOTAS, ORDENES, cumpleColeccion, dosGeneros, puntaje, textoPuntaje,
        popularidad, actividad, avisar: avisarFlotante
    };

    construirBotonesFicha();
    reservarFicha();
    cargar();
})();
