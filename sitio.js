/* ===================================
   FROZEN PROJECT: los apartados
   Cada apartado tiene su dirección (#inicio, #catalogo, #listas, #biblioteca, #sobre), así se
   pueden compartir enlaces directos y el botón Atrás del celular funciona. La ficha de una obra
   se abre encima del apartado en el que estás (#catalogo?obra=berserk).
   catalogo.js escucha el evento "frozen:ruta" para pintar el catálogo, la biblioteca y la ficha.
   También anima la entrada (ver «LA ENTRADA») y el paso de una cosa a otra (ver «EL PASO DE UNA COSA A OTRA»).
=================================== */
(() => {
    const NOMBRE_SITIO = 'Frozen Project';
    const SECCIONES = { inicio: 'Inicio', catalogo: 'Catálogo', listas: 'Listas', biblioteca: 'Mi biblioteca', sobre: 'Sobre el sitio' };

    const secciones = document.querySelectorAll('main > .seccion');
    const enlacesMenu = document.querySelectorAll('.nav-link');
    const raiz = document.documentElement;
    const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');

    let actual = null;      // apartado en el que estás
    let obraActual = null;  // la obra de la ficha que está encima, si hay una
    let enListas = '';      // en Listas: lo que se está viendo ('' es explorar)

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
            ? `${NOMBRE_SITIO} | Reseñas de manga, manhwa, manhua y novelas`
            : `${SECCIONES[seccion]} | ${NOMBRE_SITIO}`;
    }

    // Deja a la vista un apartado y dice si es otro
    function mostrar(seccion){
        const cambia = seccion !== actual;
        actual = seccion;

        const enlaceAntes = document.querySelector('.nav-link[aria-current="page"]');
        const enlaceAhora = [...enlacesMenu].find(a => a.dataset.seccion === seccion);
        deslizarMarca(enlaceAntes, enlaceAhora, '::after', 14);     // la raya, en el PC
        deslizarMarca(enlaceAntes, enlaceAhora, '::before');        // la píldora, en el celular

        secciones.forEach(s => {
            s.hidden = s.dataset.seccion !== seccion;
        });
        enlacesMenu.forEach(a => {
            if (a === enlaceAhora) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
        });
        document.title = tituloDePagina(seccion);
        return cambia;
    }

    // directo: sin animar el paso (por ejemplo, con la tecla «/», que lleva el cursor al buscador)
    function alCambiarRuta({ inicial = false, directo = false } = {}){
        let ruta = leerRuta();
        if (!ruta.seccion){
            if (!inicial) return;            // p. ej. un enlace interno que no es apartado
            ruta.seccion = 'inicio';         // enlaces viejos como #contenido abren Inicio
        }
        const cambiar = alMostrar => {
            // Si la dirección cambió otra vez mientras se preparaba el paso, vale la última
            const ultima = leerRuta();
            if (ultima.seccion) ruta = ultima;
            // El copo del logo gira solo al abrir la página, y el de Inicio crece solo la primera vez que lo ves
            if (!inicial) raiz.classList.add('ya-abrio');
            if (actual === 'inicio' && !obraActual) raiz.classList.add('ya-vio-inicio');
            obraActual = ruta.params.get('obra');
            if (ruta.seccion === 'listas'){
                enListas = dentroDeListas(ruta.params);
                cargarListas().catch(() => {});      // si no llegan, lo dice en el apartado
            }
            // Haciendo una lista en el celular, el menú le deja su lugar a la barra para guardarla
            document.body.classList.toggle('haciendo-lista', ruta.seccion === 'listas' && enListas === 'editar');
            const cambia = mostrar(ruta.seccion);
            if (alMostrar) alMostrar();
            if (cambia && obraActual) window.scrollTo(0, 0);     // antes: la ficha recuerda por dónde ibas
            window.dispatchEvent(new CustomEvent('frozen:ruta', { detail: ruta }));
            // Al final, con todo pintado: subir y mover el foco obligan al navegador a acomodar la página, y
            // a medio cambiar la acomodaría dos veces
            if (cambia && !obraActual){
                window.scrollTo(0, 0);
                // Para lectores de pantalla y teclado: el foco va al título del apartado nuevo, salvo que
                // catalogo.js ya lo haya dejado en la obra que estabas viendo
                const seccion = document.querySelector(`.seccion[data-seccion="${ruta.seccion}"]`);
                const titulo = seccion.querySelector('h2');
                if (!inicial && titulo && !seccion.contains(document.activeElement)) titulo.focus({ preventScroll: true });
            }
            revisarSubir();
        };
        if (!inicial) terminarEntrada();                 // si la página todavía se estaba abriendo
        const cambio = tipoDeCambio(ruta);
        const animar = cambio && !inicial && !directo && !yaAnimado;
        yaAnimado = false;
        if (cambio && paso) paso.skipTransition();       // si algo seguía moviéndose, termina aquí
        if (animar) pasar(cambio, cambiar);
        else cambiar();
    }

    // ===== LISTAS, RESEÑAS DE LOS LECTORES Y TU PERFIL =====
    // Sus estilos y su código solo se bajan cuando hacen falta. Las listas, si vas a ese apartado: empiezan apenas
    // pasas el mouse por su enlace o lo tocas, así casi siempre ya están cuando llegas. Las reseñas, al acercarte a
    // ellas en la ficha de una obra (catalogo.js). Tu perfil, al crear la cuenta o al abrirla (cuenta.js). Los tres
    // usan escribir.js, que va primero
    let listas = null;
    let resenas = null;
    let perfil = null;
    const partes = {};           // archivo -> promesa
    function pedirParte(archivo){
        partes[archivo] = partes[archivo] || new Promise((listo, fallo) => {
            const estilos = /\.css\b/.test(archivo);
            const el = Object.assign(document.createElement(estilos ? 'link' : 'script'), estilos ? { rel: 'stylesheet', href: archivo } : { src: archivo });
            el.onload = listo;
            el.onerror = () => { el.remove(); delete partes[archivo]; fallo(new Error('No se pudo bajar ' + archivo)); };
            document.head.append(el);
        });
        return partes[archivo];
    }
    function pedirApartado(estilos, codigo){
        // El suyo se va bajando mientras llega el que comparten
        if (!partes[codigo]) document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as: 'script', href: codigo }));
        return Promise.all([
            pedirParte('escribir.css?v=110915d1'), pedirParte(estilos),
            pedirParte('escribir.js?v=318e17ee').then(() => pedirParte(codigo))
        ]);
    }
    function cargarResenas(){
        if (!resenas) resenas = pedirApartado('resenas.css?v=bf5a42a8', 'resenas.js?v=23f2d66c').then(() => window.FrozenResenas).catch(error => {
            resenas = null;
            throw error;
        });
        return resenas;
    }
    function cargarPerfil(){
        if (!perfil) perfil = pedirApartado('perfil.css?v=e554ed13', 'perfil.js?v=64cfd7df').then(() => window.FrozenPerfil).catch(error => {
            perfil = null;
            throw error;
        });
        return perfil;
    }
    function cargarListas(){
        if (!listas) listas = pedirApartado('listas.css?v=893f5c08', 'listas.js?v=49adb546').then(() => window.FrozenListas.empezar()).catch(error => {
            listas = null;
            const aviso = document.querySelector('#cargandoListas li');
            if (aviso){
                const boton = Object.assign(document.createElement('button'), { type: 'button', className: 'boton-secundario', textContent: 'Reintentar' });
                boton.addEventListener('click', () => { aviso.textContent = 'Cargando las listas…'; cargarListas().catch(() => {}); });
                aviso.replaceChildren(Object.assign(document.createElement('strong'), { textContent: 'No se pudieron cargar las listas.' }), 'Revisa tu conexión y vuelve a intentarlo.', document.createElement('br'), boton);
            }
            throw error;
        });
        return listas;
    }
    ['pointerover', 'pointerdown', 'focusin'].forEach(gesto => document.addEventListener(gesto, e => {
        if (!listas && e.target.closest && e.target.closest('a[href^="#listas"], [data-listas]')) cargarListas().catch(() => {});
    }, { passive: true }));

    // Qué se está viendo en Listas: '' (explorar o las tuyas), una lista o la que estás haciendo
    const dentroDeListas = params => params.get('editar') ? 'editar' : params.get('lista') ? 'lista ' + params.get('lista') : '';

    // ===== LA ENTRADA =====
    /* Al abrir la página en Inicio, el <head> deja <html data-abre="hielo"> y styles.css («ENTRADA») hace lo demás
       con un solo reloj, que arranca con la primera pintura: crece el copo, salen las grietas, en ABRE se separa el
       hielo y detrás va entrando todo. Aquí se adelanta si tocas la pantalla, se le dice a catalogo.js por dónde
       va, para que lo que él pinta entre a tiempo, y al final se quita el hielo. En los demás apartados no hay
       hielo («directo»): lo que vas a ver entra apenas está. */
    const DESPUES_DEL_HIELO = 80;    // lo último en entrar termina un poco después que el hielo
    const DURA_DIRECTO = 900;        // sin hielo: lo que tarda en entrar todo
    const DE_LA_ENTRADA = /^(retirar-telon|soltar-orilla|apagar|abrir-hielo|grieta|nacer-copo|bajar-barra|mostrar-menu|subir|abrir-abanico|encender)$/;
    const telon = document.querySelector('.telon');
    // El reloj es el de los pedazos: empieza cuando la tarjeta gráfica ya los tiene en la pantalla
    const reloj = raiz.dataset.abre === 'hielo' && telon.getAnimations ? telon.firstElementChild.getAnimations()[0] : null;
    const ABRE = reloj ? reloj.effect.getTiming().delay : 0;         // --abre, que en el celular es otro

    // La primera vez que entras, el navegador apenas está preparando cómo dibujar cada cosa y, mientras lo hace, la
    // pantalla no avanza. Para que en un celular el hielo no se trabe, esa vez las portadas y las listas esperan a
    // que casi no se vea. Se sabe porque los estilos llegaron de internet y no de lo que guarda el navegador
    const HIELO_A_LA_VISTA = 500;
    const primeraVez = matchMedia('(max-width: 768px)').matches
        && performance.getEntriesByType('resource').some(e => e.name.includes('/styles.css') && e.transferSize > 0);

    // Cuántos milisegundos lleva la entrada, o null si no hay hielo
    function llevaEntrada(){
        if (raiz.dataset.abre !== 'hielo' || !reloj) return null;
        return reloj.startTime == null ? 0 : performance.now() - reloj.startTime;
    }
    function adelantarEntrada(){
        const falta = raiz.dataset.abre === 'hielo' && reloj ? ABRE - Number(reloj.currentTime) : 0;
        if (falta > 0) document.getAnimations().forEach(a => {
            if (DE_LA_ENTRADA.test(a.animationName)) a.currentTime += falta;
        });
    }
    function terminarEntrada(){
        if (!raiz.dataset.abre) return;
        if (raiz.dataset.abre === 'hielo') raiz.classList.add('ya-vio-inicio');      // el copo ya está entero
        delete raiz.dataset.abre;
        delete raiz.dataset.quieto;
        telon.remove();
    }
    if (raiz.dataset.abre === 'hielo'){
        if (reloj && reloj.playState === 'finished') terminarEntrada();       // este archivo llegó tarde
        telon.addEventListener('animationend', e => {
            if (e.animationName === 'abrir-hielo') setTimeout(terminarEntrada, DESPUES_DEL_HIELO);
        });
        ['pointerdown', 'keydown', 'wheel'].forEach(gesto => window.addEventListener(gesto, adelantarEntrada, { once: true, passive: true }));
    }
    setTimeout(terminarEntrada, 6000);       // pase lo que pase, a los 6 s ya no hay nada encima

    // ===== EL PASO DE UNA COSA A OTRA =====
    /* El navegador (View Transitions) toma una foto de lo que se ve, la página cambia de una vez y la foto se
       apaga encima mientras lo nuevo entra. styles.css («MOVIMIENTO») dice cómo: <html data-cambio="…"> dura
       todo el paso y data-entra="…" se pone cuando la página ya cambió.
       La portada de la obra lleva nombre propio, y por eso viaja desde donde la tocaste hasta su ficha
       (data-viaja) y, al cerrarla, de vuelta. De lo nuevo no se toma foto: es la página misma, y por eso
       responde desde el primer instante. Si vuelves con Atrás o vas a otra parte a mitad de camino, la
       animación se salta. Con «menos movimiento», o si el navegador no sabe hacerlo, el cambio es directo.
       En Listas pasa igual entre la tarjeta de una lista y su página: viaja su mazo de portadas. */
    const ORDEN = Object.keys(SECCIONES);       // de izquierda a derecha, como en el menú
    const LO_QUE_SIGUE = 620;                   // lo que tarda en terminar de entrar la ficha (styles.css)
    const YA_CASI = 190;                        // al volver, cuando la portada ya casi llegó a su lugar
    // Lo más que se espera por la foto. Si a este equipo le cuesta (dos seguidas por encima), se deja de
    // tomarla: primero responder. El menú aguanta menos, porque ahí la foto solo suaviza el cambio
    const TOPE_FOTO = { apartado: 80, ficha: 160, lista: 160 };
    const fotosLentas = { apartado: 0, ficha: 0, lista: 0 };

    // Al volver deslizando desde el borde de la pantalla, algunos celulares ya hacen su propia animación
    let yaAnimado = false;
    window.addEventListener('popstate', e => { yaAnimado = Boolean(e.hasUAVisualTransition); });

    // '' si solo cambian los filtros o el orden: eso va sin animar
    function tipoDeCambio({ seccion, params }){
        const obra = params.get('obra');
        if (obra) return obra === obraActual ? '' : obraActual ? 'ficha-otra' : 'ficha-abre';
        if (seccion !== actual) return ORDEN.indexOf(seccion) > ORDEN.indexOf(actual) ? 'apartado-derecha' : 'apartado-izquierda';
        if (obraActual) return 'ficha-cierra';
        const ahora = seccion === 'listas' ? dentroDeListas(params) : enListas;
        return ahora === enListas ? '' : ahora ? 'lista-abre' : 'lista-cierra';
    }

    // La portada que viaja: al abrir, desde la que tocaste hasta la de la ficha
    let viajera = null;
    let hueco = null;
    let espera = null;
    function aLaVista(el){
        const r = el && el.isConnected ? el.getBoundingClientRect() : null;
        return Boolean(r && r.width && r.height && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth);
    }
    function nombrar(el){
        soltar();
        if (!aLaVista(el)) return false;
        viajera = el;
        el.style.viewTransitionName = 'portada';
        return true;
    }
    // Al volver, el nombre no lo lleva la portada sino un hueco puesto encima: la de verdad se queda en la
    // página, detrás de lo que la tape (las otras del abanico, sus etiquetas), y se deja ver cuando la que
    // viaja ya casi llegó y empieza a apagarse
    function aterrizar(el){
        if (!aLaVista(el)) return;
        hueco = document.createElement('span');
        hueco.className = 'hueco-portada';
        hueco.style.viewTransitionName = 'portada';
        el.append(hueco);
        espera = el.animate([{ opacity: 0 }, { opacity: 0 }], YA_CASI);
    }
    function soltar(){
        if (viajera) viajera.style.viewTransitionName = '';
        if (hueco) hueco.remove();
        if (espera) espera.cancel();
        viajera = hueco = espera = null;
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
        const clase = cambio.split('-')[0];      // 'apartado', 'ficha' o 'lista'
        const portada = momento => window.Frozen.viajeras[clase] ? window.Frozen.viajeras[clase](momento, cambio) : null;
        const entrar = () => cambiar(() => { if (vez === vezPaso) raiz.dataset.entra = cambio; });
        const terminar = () => setTimeout(() => {
            if (vez !== vezPaso) return;         // ya empezó otro
            soltar();
            raiz.style.viewTransitionName = '';
            ['cambio', 'entra', 'viaja'].forEach(dato => delete raiz.dataset[dato]);
        }, Math.max(0, LO_QUE_SIGUE - (performance.now() - empezo)));

        // Sin foto, lo nuevo igual entra animado; solo falta la portada que viaja
        if (!document.startViewTransition || fotosLentas[clase] > 1){
            soltar();
            delete raiz.dataset.cambio;
            delete raiz.dataset.viaja;
            entrar();
            terminar();
            return;
        }
        raiz.dataset.cambio = cambio;
        raiz.style.viewTransitionName = '';      // la foto es de la página como está…
        const sale = nombrar(portada('antes'));
        if (sale) raiz.dataset.viaja = '';
        else delete raiz.dataset.viaja;
        preparando = true;
        const este = paso = document.startViewTransition(() => {
            preparando = false;
            fotosLentas[clase] = performance.now() - empezo > TOPE_FOTO[clase] ? fotosLentas[clase] + 1 : 0;
            if (vez === vezPaso){
                soltar();
                raiz.style.viewTransitionName = 'none';      // …y lo nuevo es la página misma, sin foto
            }
            entrar();
            if (vez !== vezPaso || !sale) return;
            if (cambio.endsWith('-cierra')) aterrizar(portada('despues'));
            else if (!nombrar(portada('despues'))) delete raiz.dataset.viaja;
        });
        setTimeout(() => { if (preparando && paso === este) este.skipTransition(); }, TOPE_FOTO[clase]);
        // Se saltó: empezó otro, tardó la foto o la pestaña se escondió. La portada ya no viaja: entra sola
        este.ready.catch(() => { if (vez === vezPaso) delete raiz.dataset.viaja; });
        este.finished.catch(() => {}).then(() => {
            if (paso === este) paso = null;
            if (vez === vezPaso && espera) espera.cancel();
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
    // desliza desde donde estaba. "marca" es el ::before o el ::after que la dibuja; "margen", lo que deja a los
    // lados. Se llama antes de cambiar el elegido: mide con la página quieta y la mueve apenas termina el cambio
    function deslizarMarca(antes, ahora, marca, margen = 0){
        if (!antes || !ahora || antes === ahora || menosMovimiento.matches || !ahora.animate) return;
        const a = antes.getBoundingClientRect(), b = ahora.getBoundingClientRect();
        if (!a.width || !b.width) return;
        queueMicrotask(() => ahora.animate([
            { transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scaleX(${(a.width - margen * 2) / (b.width - margen * 2)})` },
            { transformOrigin: '0 0', transform: 'none' }
        ], { duration: 240, easing: 'cubic-bezier(.2, .8, .2, 1)', pseudoElement: marca }));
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
        // La portada que viaja en cada paso la dicen catalogo.js ('ficha') y listas.js ('lista'):
        // (momento: 'antes' o 'despues', cambio) => elemento
        viajeras: {},
        cargarListas,
        cargarResenas,
        cargarPerfil,
        preparando: () => preparando,
        deslizarMarca,
        // Lo que falta para que se separe el hielo (negativo si ya se abrió), o null si no hay
        faltaParaAbrir(){
            const lleva = llevaEntrada();
            return lleva == null ? null : ABRE - lleva;
        },
        // La primera vez en un celular, una promesa que avisa cuando ya se quitó el hielo; si no hay que esperar, null
        trasElHielo(){
            const tapa = () => primeraVez && llevaEntrada() != null && llevaEntrada() < ABRE + HIELO_A_LA_VISTA;
            if (!tapa()) return null;
            return new Promise(listo => (function mirar(){ if (tapa()) setTimeout(mirar, 50); else listo(); })());
        },
        // Lo que se pinta a mitad de la entrada entra a tiempo con el resto (--ya, en styles.css)
        alCompas(...elementos){
            const lleva = llevaEntrada();
            if (lleva) elementos.forEach(el => el.style.setProperty('--ya', `${Math.round(lleva)}ms`));
        },
        // Ya se pintó lo primero que vas a ver. Si llegaste a una ficha con un enlace, su portada y sus cajas entran
        pintado({ ficha = false } = {}){
            if (raiz.dataset.abre !== 'directo') return;
            if (ficha) raiz.dataset.entra = 'ficha-otra';
            setTimeout(() => {
                if (ficha && !paso) delete raiz.dataset.entra;
                terminarEntrada();
            }, DURA_DIRECTO);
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
