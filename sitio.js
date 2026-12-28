/* ===================================
   FROZEN PROJECT: los apartados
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
    const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let actual = null;      // apartado en el que estás
    let conFicha = false;   // con la ficha de una obra encima

    // La posición de la página la llevan sitio.js y catalogo.js (al cerrar una ficha vuelves a donde
    // ibas); si además la moviera el navegador, daría un salto
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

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

    alCambiarRuta(true);
})();
