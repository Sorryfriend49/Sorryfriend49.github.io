/* ===================================
   FROZEN PROJECT: los apartados
   Cada apartado tiene su dirección (#inicio, #catalogo, #biblioteca, #sobre), así se
   pueden compartir enlaces directos y el botón Atrás del celular funciona. La ficha de una obra
   se abre encima del apartado en el que estás (#catalogo?obra=berserk).
   catalogo.js escucha el evento "frozen:ruta" para pintar el catálogo, la biblioteca y la ficha.
   También anima el paso de una cosa a otra (ver «EL PASO DE UNA COSA A OTRA»).
=================================== */
(() => {
    const NOMBRE_SITIO = 'Frozen Project';
    const SECCIONES = { inicio: 'Inicio', catalogo: 'Catálogo', biblioteca: 'Mi biblioteca', sobre: 'Sobre el sitio' };

    const secciones = document.querySelectorAll('main > .seccion');
    const enlacesMenu = document.querySelectorAll('.nav-link');
    const raiz = document.documentElement;
    const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');

    let actual = null;      // apartado en el que estás
    let obraActual = null;  // la obra de la ficha que está encima, si hay una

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

        const enlaceAntes = document.querySelector('.nav-link[aria-current="page"]');
        let enlaceAhora = null;
        enlacesMenu.forEach(a => {
            if (a.dataset.seccion === seccion){
                a.setAttribute('aria-current', 'page');
                enlaceAhora = a;
            } else a.removeAttribute('aria-current');
        });
        deslizarMarca(enlaceAntes, enlaceAhora, '::after', 14);     // la raya, en el PC
        deslizarMarca(enlaceAntes, enlaceAhora, '::before');        // la píldora, en el celular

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

    // directo: sin animar el paso (por ejemplo, con la tecla «/», que lleva el cursor al buscador)
    function alCambiarRuta({ inicial = false, directo = false } = {}){
        let ruta = leerRuta();
        if (!ruta.seccion){
            if (!inicial) return;            // p. ej. un enlace interno que no es apartado
            ruta.seccion = 'inicio';         // enlaces viejos como #contenido abren Inicio
        }
        const cambiar = () => {
            // Si la dirección cambió otra vez mientras se preparaba el paso, vale la última
            const ultima = leerRuta();
            if (ultima.seccion) ruta = ultima;
            // El copo del logo gira solo al abrir la página, y el de Inicio crece solo la primera vez que lo ves
            if (!inicial) raiz.classList.add('ya-abrio');
            if (actual === 'inicio' && !obraActual) raiz.classList.add('ya-vio-inicio');
            obraActual = ruta.params.get('obra');
            mostrar(ruta.seccion, { enfocar: !inicial && !obraActual });
            window.dispatchEvent(new CustomEvent('frozen:ruta', { detail: ruta }));
        };
        const cambio = tipoDeCambio(ruta);
        const animar = cambio && !inicial && !directo && !yaAnimado;
        yaAnimado = false;
        if (cambio && paso) paso.skipTransition();       // si algo seguía moviéndose, termina aquí
        if (animar) pasar(cambio, cambiar);
        else cambiar();
    }

    // ===== EL PASO DE UNA COSA A OTRA =====
    /* El navegador (View Transitions) toma una foto de lo que se ve, la página cambia de una vez y la foto se
       apaga encima mientras lo nuevo entra. styles.css («MOVIMIENTO») dice cómo: <html data-cambio="…"> dura
       todo el paso y data-entra="…" se pone cuando la página ya cambió.
       La portada de la obra lleva nombre propio, y por eso viaja desde donde la tocaste hasta su ficha y, al
       cerrarla, de vuelta. De lo nuevo no se toma foto: es la página misma, y por eso responde desde el primer
       instante. Si vuelves con Atrás o vas a otra parte a mitad de camino, la animación se salta. Con «menos
       movimiento», o si el navegador no sabe hacerlo, el cambio es directo. */
    const ORDEN = Object.keys(SECCIONES);       // de izquierda a derecha, como en el menú
    const LO_QUE_SIGUE = 760;                   // lo que tarda en terminar de entrar la ficha (styles.css)
    // Lo más que se espera por la foto. Si a este equipo le cuesta (dos seguidas por encima), se deja de
    // tomarla: primero responder. El menú aguanta menos, porque ahí la foto solo suaviza el cambio
    const TOPE_FOTO = { apartado: 80, ficha: 160 };
    const fotosLentas = { apartado: 0, ficha: 0 };

    // Al volver deslizando desde el borde de la pantalla, algunos celulares ya hacen su propia animación
    let yaAnimado = false;
    window.addEventListener('popstate', e => { yaAnimado = Boolean(e.hasUAVisualTransition); });

    // '' si solo cambian los filtros o el orden: eso va sin animar
    function tipoDeCambio({ seccion, params }){
        const obra = params.get('obra');
        if (obra) return obra === obraActual ? '' : obraActual ? 'ficha-otra' : 'ficha-abre';
        if (seccion !== actual) return ORDEN.indexOf(seccion) > ORDEN.indexOf(actual) ? 'apartado-derecha' : 'apartado-izquierda';
        return obraActual ? 'ficha-cierra' : '';
    }

    // La portada que viaja. Si es una del abanico, las otras cuatro también llevan nombre: así sale de
    // entre ellas y vuelve a meterse en su lugar (data-abanico: cuál es)
    let viajera = null;
    function nombrar(el){
        if (viajera) viajera.style.viewTransitionName = '';
        const r = el && el.isConnected ? el.getBoundingClientRect() : null;
        const aLaVista = r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
        viajera = aLaVista ? el : null;
        if (!viajera) return;
        viajera.style.viewTransitionName = 'portada';
        if (viajera.matches('svg')) raiz.dataset.dado = '';      // salió de «Sorpréndeme»
        const carta = viajera.closest('.carta');
        if (carta) raiz.dataset.abanico = String([...carta.parentElement.children].indexOf(carta) + 1);
    }

    let vezPaso = 0;
    let paso = null;             // el que se está viendo
    let preparando = false;      // ya se pidió el cambio, pero falta la foto
    function pasar(cambio, cambiar){
        if (menosMovimiento.matches || document.visibilityState !== 'visible'){
            cambiar();
            return;
        }
        const vez = ++vezPaso;
        const empezo = performance.now();
        const clase = cambio.split('-')[0];      // 'apartado' o 'ficha'
        const portada = momento => window.Frozen.portada ? window.Frozen.portada(momento, cambio) : null;
        const entrar = () => {
            if (vez === vezPaso) raiz.dataset.entra = cambio;
            cambiar();
        };
        const terminar = () => setTimeout(() => {
            if (vez !== vezPaso) return;         // ya empezó otro
            nombrar(null);
            raiz.style.viewTransitionName = '';
            ['cambio', 'entra', 'abanico', 'dado'].forEach(dato => delete raiz.dataset[dato]);
        }, Math.max(0, LO_QUE_SIGUE - (performance.now() - empezo)));

        // Sin foto, lo nuevo igual entra animado; solo falta la portada que viaja
        if (!document.startViewTransition || fotosLentas[clase] > 1){
            entrar();
            terminar();
            return;
        }
        delete raiz.dataset.abanico;
        delete raiz.dataset.dado;
        raiz.dataset.cambio = cambio;
        raiz.style.viewTransitionName = '';      // la foto es de la página como está…
        nombrar(portada('antes'));
        preparando = true;
        const este = paso = document.startViewTransition(() => {
            preparando = false;
            fotosLentas[clase] = performance.now() - empezo > TOPE_FOTO[clase] ? fotosLentas[clase] + 1 : 0;
            if (vez === vezPaso){
                nombrar(null);
                raiz.style.viewTransitionName = 'none';      // …y lo nuevo es la página misma, sin foto
            }
            entrar();
            if (vez === vezPaso) nombrar(portada('despues'));
        });
        setTimeout(() => { if (preparando && paso === este) este.skipTransition(); }, TOPE_FOTO[clase]);
        este.ready.catch(() => {});              // se saltó: empezó otro, tardó la foto o la pestaña se escondió
        este.finished.catch(() => {}).then(() => {
            if (paso === este) paso = null;
            terminar();
        });
    }

    // Lo que va en el aire (la portada y, con ella, las barras) no recibe toques hasta que llega. Si tocas
    // ahí, el toque cae en <html>: se termina de una y se le pasa a lo que había en ese punto
    document.addEventListener('click', e => {
        if (e.target !== raiz || !paso) return;
        paso.skipTransition();
        requestAnimationFrame(() => {
            const debajo = document.elementFromPoint(e.clientX, e.clientY);
            if (debajo && debajo !== raiz) debajo.click();
        });
    });

    // La marca de lo que está elegido (la raya o la píldora del menú, la de «Hoy · Semana · Mes») se
    // desliza desde donde estaba. "marca" es el ::before o el ::after que la dibuja; "margen", lo que deja a los lados
    function deslizarMarca(antes, ahora, marca, margen = 0){
        if (!antes || !ahora || antes === ahora || menosMovimiento.matches || !ahora.animate) return;
        const a = antes.getBoundingClientRect(), b = ahora.getBoundingClientRect();
        if (!a.width || !b.width) return;
        ahora.animate([
            { transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scaleX(${(a.width - margen * 2) / (b.width - margen * 2)})` },
            { transformOrigin: '0 0', transform: 'none' }
        ], { duration: 300, easing: 'cubic-bezier(.2, .8, .2, 1)', pseudoElement: marca });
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
        // Al pasar de un apartado a otro o abrir una ficha, la página cambia un instante después (se anima);
        // con "directo" cambia ya mismo.
        navegar(hash, { reemplazar = false, estado = null, directo = false } = {}){
            if (reemplazar) history.replaceState(estado, '', hash);
            else history.pushState(estado, '', hash);
            alCambiarRuta({ directo });
        },
        // La portada que viaja en cada paso la dice catalogo.js: (momento: 'antes' o 'despues', cambio) => elemento
        portada: null,
        preparando: () => preparando,
        deslizarMarca,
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
        if (botonSubir) botonSubir.hidden = Boolean(obraActual) || window.scrollY < window.innerHeight * 1.5;
    }
    window.addEventListener('scroll', () => {
        if (revisionPendiente) return;
        revisionPendiente = true;
        requestAnimationFrame(revisarSubir);
    }, { passive: true });
    if (botonSubir) botonSubir.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: menosMovimiento.matches ? 'auto' : 'smooth' });
        const titulo = document.querySelector(`.seccion[data-seccion="${actual}"] h2`);
        if (titulo) titulo.focus({ preventScroll: true });
    });

    // Tocar en el menú (o en el nombre del sitio) el apartado en el que ya estás sube al principio
    document.querySelectorAll('.nav-link, .titulo-link').forEach(a => a.addEventListener('click', () => {
        if (a.hash === (location.hash || '#inicio')) window.scrollTo(0, 0);
    }));

    alCambiarRuta({ inicial: true });
})();
