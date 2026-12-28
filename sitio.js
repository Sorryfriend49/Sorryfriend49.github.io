/* ===================================
   FROZEN PROJECT: apartados y video del ángel
   Cada apartado tiene su dirección (#inicio, #catalogo, #biblioteca, #sobre), así se
   pueden compartir enlaces directos y el botón Atrás del celular funciona. La ficha de una obra
   se abre encima del apartado en el que estás (#catalogo?obra=berserk).
   catalogo.js escucha el evento "frozen:ruta" para pintar el catálogo, la biblioteca y la ficha.
=================================== */
(() => {
    const NOMBRE_SITIO = 'Frozen Project';
    const SECCIONES = { inicio: 'Inicio', catalogo: 'Catálogo', biblioteca: 'Mi biblioteca', sobre: 'Sobre el sitio' };

    const secciones = document.querySelectorAll('main > .seccion');
    const enlacesMenu = document.querySelectorAll('.nav-link');
    const videoFondo = document.getElementById('fondoVideo');
    const esCelular = window.matchMedia('(max-width: 768px)');
    const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let actual = null;      // apartado en el que estás
    let conFicha = false;   // con la ficha de una obra encima

    // La posición de la página la llevan sitio.js y catalogo.js (al cerrar una ficha vuelves a donde
    // ibas); si además la moviera el navegador, daría un salto
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

    // ---------- El video del ángel ----------
    // Está solo en Inicio, y no baja solo (preload="none" en index.html): empieza cuando Inicio está a la
    // vista y la página ya cargó, para no competir con las portadas. Con «menos movimiento» o «ahorro de
    // datos» nunca baja y queda su primer cuadro (lo pone styles.css). Se pausa en los otros apartados,
    // con una ficha abierta y con la pestaña oculta.
    const ahorroDeDatos = Boolean(navigator.connection && navigator.connection.saveData);
    const videoQuieto = reducirMovimiento || ahorroDeDatos;
    let paginaCargada = document.readyState === 'complete';
    let videoPedido = false;

    // Algunos navegadores viejos no hacen caso a media="" en <source> y eligen el primero: si quedó
    // el del otro tamaño, se pone a mano el primero de los suyos que reproduzca
    function elegirVideoSiHaceFalta(){
        const movil = esCelular.matches;
        const elegido = videoFondo.currentSrc || '';
        if (elegido && elegido.includes('fondo-movil') === movil) return;
        const suyo = [...videoFondo.querySelectorAll('source')]
            .find(f => f.src.includes('fondo-movil') === movil && videoFondo.canPlayType(f.type));
        if (suyo) videoFondo.src = suyo.src;
    }

    const seVeElVideo = () => actual === 'inicio' && !conFicha && !document.hidden;

    function actualizarVideo(){
        if (videoQuieto || !paginaCargada || !videoFondo) return;
        const aLaVista = seVeElVideo();
        if (!videoPedido){
            if (!aLaVista) return;
            videoPedido = true;
            elegirVideoSiHaceFalta();
        }
        if (aLaVista) videoFondo.play().catch(() => {});
        else videoFondo.pause();
    }

    // "#catalogo?tipo=manhwa" -> { seccion: 'catalogo', params: tipo=manhwa }
    // Sin dirección es Inicio; una dirección desconocida no es un apartado (seccion: null).
    function leerRuta(){
        const [nombre, consulta = ''] = location.hash.slice(1).split('?');
        let seccion = null;
        if (!nombre) seccion = 'inicio';
        else if (Object.prototype.hasOwnProperty.call(SECCIONES, nombre)) seccion = nombre;
        return { seccion, params: new URLSearchParams(consulta) };
    }

    function tituloDePagina(seccion){
        return seccion === 'inicio'
            ? `${NOMBRE_SITIO} | Reseñas de manga, manhwa y manhua`
            : `${SECCIONES[seccion]} | ${NOMBRE_SITIO}`;
    }

    function mostrar(seccion, { enfocar = false } = {}){
        const cambia = seccion !== actual;
        actual = seccion;

        secciones.forEach(s => {
            s.hidden = s.dataset.seccion !== seccion;
        });

        enlacesMenu.forEach(a => {
            if (a.dataset.seccion === seccion) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
        });

        actualizarVideo();

        document.title = tituloDePagina(seccion);

        if (cambia){
            window.scrollTo(0, 0);
            // Para lectores de pantalla y teclado: el foco va al título del apartado nuevo
            if (enfocar){
                const titulo = document.querySelector(`.seccion[data-seccion="${seccion}"] h2`);
                if (titulo) titulo.focus({ preventScroll: true });
            }
        }
        revisarSubir();
    }

    function alCambiarRuta(inicial = false){
        const ruta = leerRuta();
        if (!ruta.seccion){
            if (!inicial) return;            // p. ej. un enlace interno que no es apartado
            ruta.seccion = 'inicio';         // enlaces viejos como #contenido abren Inicio
        }
        conFicha = ruta.params.has('obra');
        mostrar(ruta.seccion, { enfocar: !inicial && !conFicha });
        window.dispatchEvent(new CustomEvent('frozen:ruta', { detail: ruta }));
    }

    // Lo que usa catalogo.js
    window.Frozen = {
        // Apartado y parámetros actuales
        ruta(){
            const r = leerRuta();
            if (!r.seccion) r.seccion = actual || 'inicio';
            return r;
        },
        // Cambia la dirección sin recargar. "reemplazar" no deja una entrada nueva en el historial
        // (para los filtros); sin él, el botón Atrás vuelve al estado anterior (para abrir una ficha).
        navegar(hash, { reemplazar = false, estado = null } = {}){
            if (reemplazar) history.replaceState(estado, '', hash);
            else history.pushState(estado, '', hash);
            alCambiarRuta();
        },
        cambiarTitulo(texto){
            document.title = texto ? `${texto} | ${NOMBRE_SITIO}` : tituloDePagina(actual);
        }
    };

    window.addEventListener('hashchange', () => alCambiarRuta());

    // ===== SUBIR =====
    // Aparece cuando bajaste más de una pantalla y media (en la ficha no: ahí está «Volver»).
    // Al usarlo, el foco vuelve al título del apartado (para quien navega con teclado).
    const botonSubir = document.getElementById('botonSubir');
    let revisionPendiente = false;
    function revisarSubir(){
        revisionPendiente = false;
        if (botonSubir) botonSubir.hidden = conFicha || window.scrollY < window.innerHeight * 1.5;
    }
    window.addEventListener('scroll', () => {
        if (revisionPendiente) return;
        revisionPendiente = true;
        requestAnimationFrame(revisarSubir);
    }, { passive: true });
    if (botonSubir) botonSubir.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: reducirMovimiento ? 'auto' : 'smooth' });
        const titulo = document.querySelector(`.seccion[data-seccion="${actual}"] h2`);
        if (titulo) titulo.focus({ preventScroll: true });
    });

    // Tocar en el menú (o en el nombre del sitio) el apartado en el que ya estás sube al principio
    document.querySelectorAll('.nav-link, .titulo-link').forEach(a => a.addEventListener('click', () => {
        if (a.hash === (location.hash || '#inicio')) window.scrollTo(0, 0);
    }));

    // Si el video arranca cuando no toca (p. ej. lo reanuda el navegador), se detiene
    videoFondo.addEventListener('play', () => {
        if (videoQuieto || !seVeElVideo()) videoFondo.pause();
    });

    // Ya cargó todo lo demás (estilos, scripts, el catálogo): ahora sí el video, en un rato libre
    window.addEventListener('load', () => {
        paginaCargada = true;
        if (window.requestIdleCallback) window.requestIdleCallback(actualizarVideo, { timeout: 1500 });
        else setTimeout(actualizarVideo, 300);
    }, { once: true });

    // Pestaña en segundo plano: pausa (ahorra batería); al volver, sigue donde iba
    document.addEventListener('visibilitychange', actualizarVideo);

    alCambiarRuta(true);
})();
