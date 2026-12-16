/* ===================================
   FROZEN PROJECT: apartados y video de fondo
   Cada apartado tiene su dirección (#inicio, #catalogo, #biblioteca, #sobre), así se
   pueden compartir enlaces directos y el botón Atrás del celular funciona.
   catalogo.js escucha el evento "frozen:ruta" para pintar el catálogo y la biblioteca.
=================================== */
(() => {
    const NOMBRE_SITIO = 'Frozen Project';
    const SECCIONES = { inicio: 'Inicio', catalogo: 'Catálogo', biblioteca: 'Mi biblioteca', sobre: 'Sobre el sitio' };

    const secciones = document.querySelectorAll('main > .seccion');
    const enlacesMenu = document.querySelectorAll('.nav-link');
    const videoFondo = document.getElementById('fondoVideo');
    const esCelular = window.matchMedia('(max-width: 768px)');
    const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let actual = null;   // apartado visible ahora

    // ---------- El video de fondo ----------
    // No baja solo (preload="none" en index.html): empieza cuando Inicio está a la vista y la página
    // ya cargó, para no competir con el catálogo. Con «menos movimiento» o «ahorro de datos» nunca
    // baja y queda su primer cuadro (lo pone styles.css). Ya cargado, en el PC sigue corriendo
    // difuminado en los otros apartados; en el celular se pausa (casi no se nota el movimiento y así
    // no se recalcula el desenfoque en cada cuadro); en ambos, se pausa con la pestaña oculta.
    const ahorroDeDatos = Boolean(navigator.connection && navigator.connection.saveData);
    const videoQuieto = reducirMovimiento || ahorroDeDatos;
    let paginaCargada = document.readyState === 'complete';
    let videoPedido = false;

    // Algunos navegadores viejos no hacen caso a media="" en <source> y eligen el primero: si quedó
    // el del otro tamaño, se pone a mano el que va (AV1 si lo reproduce, si no el MP4 de siempre)
    function elegirVideoSiHaceFalta(){
        const movil = esCelular.matches;
        const elegido = videoFondo.currentSrc || '';
        if (elegido && elegido.includes('fondo-movil') === movil) return;
        const base = movil ? 'Video/fondo-movil' : 'Video/fondo';
        const av1 = videoFondo.canPlayType(`video/mp4; codecs="${movil ? 'av01.0.05M.10' : 'av01.0.08M.10'}"`);
        videoFondo.src = av1 ? `${base}-av1.mp4` : `${base}.mp4`;
    }

    function actualizarVideo(){
        if (videoQuieto || !paginaCargada || !videoFondo) return;
        const enInicio = actual === 'inicio';
        if (!videoPedido){
            if (!enInicio || document.hidden) return;
            videoPedido = true;
            elegirVideoSiHaceFalta();
        }
        if (document.hidden || (esCelular.matches && !enInicio)) videoFondo.pause();
        else videoFondo.play().catch(() => {});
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
            const visible = s.dataset.seccion === seccion;
            s.hidden = !visible;
            if (visible && cambia){
                s.classList.remove('entra');
                void s.offsetWidth;          // reinicia la animación de entrada
                s.classList.add('entra');
            }
        });

        enlacesMenu.forEach(a => {
            if (a.dataset.seccion === seccion) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
        });

        // Video nítido solo en Inicio; difuminado en los demás apartados
        document.body.classList.toggle('difuminado', seccion !== 'inicio');
        actualizarVideo();

        document.title = tituloDePagina(seccion);

        if (cambia){
            window.scrollTo(0, 0);
            revisarSubir();
            // Para lectores de pantalla y teclado: el foco va al título del apartado nuevo
            if (enfocar){
                const titulo = document.querySelector(`.seccion[data-seccion="${seccion}"] h2`);
                if (titulo) titulo.focus({ preventScroll: true });
            }
        }
    }

    function alCambiarRuta(inicial = false){
        const ruta = leerRuta();
        if (!ruta.seccion){
            if (!inicial) return;            // p. ej. un enlace interno que no es apartado
            ruta.seccion = 'inicio';         // enlaces viejos como #contenido abren Inicio
        }
        mostrar(ruta.seccion, { enfocar: !inicial });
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
    // Aparece cuando bajaste más de una pantalla y media (no en Inicio, que cabe en una).
    // Al usarlo, el foco vuelve al título del apartado (para quien navega con teclado).
    const botonSubir = document.getElementById('botonSubir');
    let revisionPendiente = false;
    function revisarSubir(){
        revisionPendiente = false;
        if (botonSubir) botonSubir.hidden = actual === 'inicio' || window.scrollY < window.innerHeight * 1.5;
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

    // ===== VIDEO DE FONDO =====
    // El video empieza justo debajo del menú para que el halo no quede tapado
    const cabecera = document.querySelector('header');
    const menu = document.querySelector('nav');
    function ajustarAltoCabecera(){
        const alto = cabecera.offsetHeight + menu.offsetHeight;
        document.documentElement.style.setProperty('--alto-cabecera', alto + 'px');
    }
    ajustarAltoCabecera();
    window.addEventListener('resize', ajustarAltoCabecera);
    window.addEventListener('load', ajustarAltoCabecera);
    if (document.fonts) document.fonts.ready.then(ajustarAltoCabecera);

    // Si el video arranca cuando no toca (p. ej. lo reanuda el navegador), se detiene
    videoFondo.addEventListener('play', () => {
        if (videoQuieto || document.hidden || (esCelular.matches && actual !== 'inicio')) videoFondo.pause();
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
