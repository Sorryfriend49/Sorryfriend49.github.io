/* ===================================
   FROZEN PROJECT: reseñas de los lectores
   Lo que opina la gente de Frozen Project de cada obra: una reseña por persona, con su nota si quiere, y las
   respuestas de los demás. Van en la ficha de la obra: este archivo y resenas.css se bajan al acercarse a su caja
   (Frozen.cargarResenas, en sitio.js), junto con escribir.js, que trae las ventanas y tu firma.
   Se guardan en Supabase, y es la base la que decide qué ve cada quien (supabase/esquema.sql). Mientras escribes
   una, lo que llevas queda en este navegador. Lo que escribe la gente se pone siempre como texto, nunca como HTML.
=================================== */
(() => {
    const { FrozenCatalogo: Catalogo, FrozenCuenta: Cuenta, FrozenBiblioteca: Biblioteca, FrozenEscribir: Escribir } = window;
    const { crear, avisar, NOTAS } = Catalogo;
    const { icono, plantilla, boton, leerNav, guardarNav, estirar, llevarA, preguntar, explicar, revisarTexto, pintarFirma, miFirma, miCara } = Escribir;

    const POR_TANDA = 5;
    const AL_DIA = 60 * 1000;          // lo que se pidió hace menos de un minuto no se vuelve a pedir
    const MAX_RESENA = 3000;           // estos topes también los revisa la base
    const MAX_RESPUESTA = 600;
    const MIN_PARA_ORDENAR = 3;
    const MIN_PARA_PROMEDIO = 3;       // con una o dos notas, un promedio no dice nada
    const CLAVE_BORRADORES = 'frozen-project:resenas';             // las que dejaste a medias (cuenta.js las borra con tu cuenta)
    const CLAVE_SEGUIR = 'frozen-project:resenas:seguir';          // iba a publicar y faltaba entrar a la cuenta
    const DURA_SEGUIR = 10 * 60 * 1000;
    const COLUMNAS = 'id,autor,nota,texto,spoiler,utiles,oculta,creada,editada';
    const MOTIVOS = [
        ['ofensiva', 'Es ofensiva o acosa a alguien'], ['spoiler', 'Cuenta la historia y no lo avisa'],
        ['spam', 'Es spam o publicidad'], ['mas18', 'Tiene contenido sexual'], ['otra', 'Otra cosa']
    ];
    const conMouse = window.matchMedia('(hover: hover) and (pointer: fine)');
    const formatoNumero = new Intl.NumberFormat('es');
    const formatoNota = new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const formatoFecha = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' });
    const formatoHace = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

    // ---------- Pequeñas ayudas ----------
    const cuantas = (n, una, varias) => `${formatoNumero.format(n)} ${n === 1 ? una : varias}`;
    function haceCuanto(iso){
        const minutos = Math.floor((Date.now() - Date.parse(iso)) / 60000);
        if (minutos < 2) return 'hace un momento';
        if (minutos < 60) return formatoHace.format(-minutos, 'minute');
        if (minutos < 24 * 60) return formatoHace.format(-Math.floor(minutos / 60), 'hour');
        const dias = Math.floor(minutos / (24 * 60));
        return dias < 7 ? formatoHace.format(-dias, 'day') : formatoFecha.format(new Date(iso));
    }
    function fecha(r){
        const t = crear('time', null, haceCuanto(r.creada));
        t.dateTime = r.creada;
        t.title = formatoFecha.format(new Date(r.creada));
        const linea = crear('span', 'resena-fecha');
        linea.append(t);
        if (r.editada) linea.append(' · editada');
        return linea;
    }
    function placaNota(nota){
        const p = crear('span', 'resena-nota');
        p.title = NOTAS[nota] || '';
        p.append(crear('span', 'solo-lectores', 'Nota: '), crear('strong', null, String(nota)), crear('span', null, '/10'));
        return p;
    }
    // hacer(c): lo que ibas a hacer con la reseña r. Si entras con Google sigue solo, cuando ya cerraste la ventana y
    // llegaron las reseñas con tu cuenta (con Discord la página se vuelve a cargar)
    let alLlegar = null;
    const pedirCuenta = (titulo, texto, r, hacer) => Cuenta.entrar({ titulo, texto, alEntrar: () => { alLlegar = { id: r.id, hacer }; hacerLoQueIbas(); } });
    function hacerLoQueIbas(){
        if (!alLlegar || !v || v.llegando) return;
        const { id, hacer } = alLlegar;
        const c = v.hilos.get(id);
        alLlegar = null;
        if (c && Cuenta.usuario()) hacer(c);
    }

    // ---------- Las que dejaste a medias ----------
    function leerBorradores(){
        try { return JSON.parse(localStorage.getItem(CLAVE_BORRADORES)) || {}; } catch (error){ return {}; }
    }
    function borradorDe(id){
        const b = leerBorradores()[id];
        if (!b || typeof b !== 'object' || typeof b.texto !== 'string') return null;
        return { texto: b.texto.slice(0, MAX_RESENA * 2), nota: NOTAS[b.nota] ? Number(b.nota) : null, spoiler: b.spoiler === true };
    }
    function guardarBorrador(id, datos){
        try {
            const todos = leerBorradores();
            if (datos && datos.texto.trim()) todos[id] = datos;
            else delete todos[id];
            if (Object.keys(todos).length) localStorage.setItem(CLAVE_BORRADORES, JSON.stringify(todos));
            else localStorage.removeItem(CLAVE_BORRADORES);
        } catch (error){ /* sin almacenamiento, queda mientras la ficha está abierta */ }
    }

    // ---------- La caja de la obra que se está viendo ----------
    const sabidas = new Map();       // obra -> lo último que respondió la base, para no volver a pedirlo enseguida
    let v = null;                    // { o, lugar, nota, orden, datos, redactor, hilos, arriba, mandos, lista, pie }

    // lugar: dónde van; nota: el renglón al lado del título; escribir: para abrir de una vez el campo; leer: para bajar a ellas
    function montar({ lugar, nota, obra, escribir = false, leer = false }){
        if (v && v.o.id === obra.id){
            if (escribir) abrirRedactor(v);
            return;
        }
        const guardada = sabidas.get(obra.id);
        v = { o: obra, lugar, nota, orden: 'utiles', datos: guardada && Date.now() - guardada.cuando < AL_DIA ? guardada : null, redactor: null, hilos: new Map(), vez: 0 };
        v.arriba = crear('div', 'lectores-arriba');
        v.mandos = crear('div', 'lectores-orden');
        v.lista = crear('ul', 'resenas-lista');
        v.lista.setAttribute('aria-label', 'Reseñas de otros lectores');
        v.pie = crear('div', 'lectores-pie');
        lugar.replaceChildren(v.arriba, v.mandos, v.lista, v.pie);
        const sigue = v;
        const listo = v.datos ? Promise.resolve(pintar(v)) : traer(v);
        listo.then(() => {
            if (v !== sigue) return;
            if (ibaAPublicar(obra.id)) seguirPublicando(v);
            else if (escribir) abrirRedactor(v);
            else if (leer) (lugar.closest('.caja') || lugar).scrollIntoView({ block: 'start', behavior: 'instant' });
        });
    }
    function desmontar(){
        if (v) v.lugar.replaceChildren();
        v = null;
    }

    async function traer(e, { mas = false } = {}){
        const vez = ++e.vez;
        if (!mas && !e.datos){
            e.arriba.replaceChildren(crear('p', 'lectores-espera', 'Cargando las reseñas…'));
            e.mandos.replaceChildren();
            e.lista.replaceChildren();
            e.pie.replaceChildren();
        }
        const desde = mas ? e.datos.resenas.length : 0;
        let datos;
        try { datos = await Cuenta.pedir('resenas_de', { de_obra: e.o.id, orden: e.orden, desde, limite: POR_TANDA }); }
        catch (error){
            if (v !== e || vez !== e.vez) return;
            if (mas || e.datos){ avisar('No se pudieron cargar las reseñas. Revisa tu conexión.'); pintarPie(e); return; }
            const aviso = crear('p', 'lectores-espera', 'No se pudieron cargar las reseñas. ');
            aviso.append(boton('enlace-seccion', 'Reintentar', () => traer(e)));
            e.arriba.replaceChildren(aviso);
            return;
        }
        if (v !== e || vez !== e.vez) return;
        const antes = mas ? e.datos.resenas : [];
        const ya = new Set(antes.map(r => r.id));
        e.datos = { ...datos, resenas: [...antes, ...datos.resenas.filter(r => !ya.has(r.id))], fin: datos.resenas.length < POR_TANDA, cuando: Date.now() };
        if (e.orden === 'utiles') sabidas.set(e.o.id, e.datos);
        if (mas){
            const nuevas = e.datos.resenas.slice(antes.length).map(r => articulo(e, r));
            e.lista.append(...nuevas);
            nuevas.forEach(medir);
            pintarPie(e);
            if (nuevas[0]) nuevas[0].focus({ preventScroll: true });
        } else pintar(e);
    }

    function pintar(e){
        const { datos } = e;
        const { total, promedio, notas } = datos;
        e.nota.textContent = !total ? '' : [cuantas(total, 'reseña', 'reseñas'), notas >= MIN_PARA_PROMEDIO ? `${formatoNota.format(promedio)} de promedio` : ''].filter(Boolean).join(' · ');
        if (!e.redactor) pintarArriba(e);
        pintarOrden(e);
        e.lista.replaceChildren(...datos.resenas.map(r => articulo(e, r)));
        [...e.lista.children].forEach(medir);
        pintarPie(e);
    }
    const lasDeOtros = datos => datos.total - (datos.mia && datos.mia.sale ? 1 : 0);

    // Arriba: tu reseña si ya la escribiste; si no, la invitación a escribirla
    function pintarArriba(e){
        const { mia, total } = e.datos;
        if (mia){
            const propia = articulo(e, mia, { mia: true, etiqueta: 'div' });
            const enfocada = e.arriba.contains(document.activeElement);
            e.arriba.replaceChildren(propia);
            medir(propia);
            if (enfocada) propia.focus({ preventScroll: true });        // se vuelve a pintar al llegar los totales
            return;
        }
        const aMedias = borradorDe(e.o.id);
        const invita = crear('div', total ? 'lectores-invita' : 'lectores-invita sola');
        const texto = crear('p');
        if (aMedias) texto.append(crear('strong', null, 'Tienes una reseña sin publicar.'), ' Quedó guardada en este navegador.');
        else if (total) texto.append('¿Ya la leíste? Cuenta qué te pareció.');
        else texto.append(crear('strong', null, 'Todavía nadie la ha reseñado.'), ' Si ya la leíste, cuéntales a los demás qué te pareció: les ayuda a decidir.');
        invita.append(texto, boton(total && !aMedias ? 'boton-secundario' : 'boton-principal', aMedias ? 'Seguir escribiendo' : total ? 'Escribir la mía' : 'Escribir la primera', () => abrirRedactor(e), 'lapiz'));
        e.arriba.replaceChildren(invita);
    }

    function pintarOrden(e){
        if (lasDeOtros(e.datos) < MIN_PARA_ORDENAR){ e.mandos.replaceChildren(); return; }
        const chip = (orden, texto) => {
            const b = boton('chip', texto, () => {
                if (e.orden === orden) return;
                e.orden = orden;
                pintarOrden(e);
                e.mandos.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
                traer(e);
            });
            b.setAttribute('aria-pressed', String(e.orden === orden));
            return b;
        };
        e.mandos.setAttribute('role', 'group');
        e.mandos.setAttribute('aria-label', 'Orden de las reseñas');
        e.mandos.replaceChildren(chip('utiles', 'Más útiles'), chip('recientes', 'Recientes'));
    }

    function pintarPie(e){
        const faltan = e.datos.fin ? 0 : lasDeOtros(e.datos) - e.datos.resenas.length;
        e.pie.replaceChildren();
        if (faltan <= 0) return;
        const b = boton('boton-secundario', faltan <= POR_TANDA ? `Ver ${cuantas(faltan, 'reseña más', 'reseñas más')}` : 'Ver más reseñas', () => { b.disabled = true; traer(e, { mas: true }); });
        e.pie.append(b);
    }

    // ---------- Una reseña ----------
    const conSpoilerVisto = new Set();     // las que pediste ver aunque cuenten la historia
    function articulo(e, r, { mia = false, etiqueta = 'li' } = {}){
        const el = crear(etiqueta, mia ? 'resena mia' : 'resena');
        el.tabIndex = -1;
        const cabeza = crear('div', 'resena-cabeza');
        const quien = crear('p', 'resena-quien');
        quien.append(crear('strong', null, r.autor), mia ? crear('span', 'resena-tuya', 'Tu reseña') : '', fecha(r));
        cabeza.append(Cuenta.cara(r.autor, r.foto), quien, r.nota ? placaNota(r.nota) : '');
        el.append(cabeza);
        if (mia && r.sale === false) el.append(crear('p', 'resena-aviso', 'Varios lectores la reportaron, así que por ahora solo la ves tú. Si la revisamos y está bien, vuelve a salir.'));

        const cuerpo = crear('div', 'resena-cuerpo');
        const poner = () => {
            const texto = crear('p', 'resena-texto', r.texto);
            cuerpo.replaceChildren(texto);
            if (mia && r.spoiler) cuerpo.prepend(crear('p', 'resena-marca', 'Con spoilers: los demás la abren si quieren.'));
            medir(el);
        };
        if (r.spoiler && !mia && !conSpoilerVisto.has(r.id)){
            const aviso = crear('div', 'resena-spoiler');
            aviso.append(crear('p', null, 'Esta reseña cuenta partes de la historia.'), boton('boton-secundario', 'Leerla de todos modos', () => {
                conSpoilerVisto.add(r.id);
                poner();
                el.focus({ preventScroll: true });       // el botón desaparece
            }));
            cuerpo.append(aviso);
        } else poner();
        el.append(cuerpo);

        const hilo = crear('div', 'resena-hilo');
        const verHilo = crear('button', 'enlace-resena');
        verHilo.type = 'button';
        const pintarHilo = () => {
            verHilo.hidden = !r.respuestas;
            verHilo.textContent = !r.respuestas ? '' : hilo.dataset.abierto ? 'Ocultar respuestas' : `Ver ${cuantas(r.respuestas, 'respuesta', 'respuestas')}`;
            verHilo.setAttribute('aria-expanded', String(Boolean(hilo.dataset.abierto)));
        };
        const conversacion = { e, r, el, hilo, pintarHilo };
        if (!mia) e.hilos.set(r.id, conversacion);
        verHilo.addEventListener('click', () => {
            if (hilo.dataset.abierto){ delete hilo.dataset.abierto; hilo.querySelectorAll('.respuestas').forEach(x => x.remove()); pintarHilo(); }
            else abrirHilo(conversacion);
        });
        const acciones = crear('div', 'resena-acciones');
        if (mia){
            if (r.utiles) acciones.append(crear('span', 'resena-utiles', `${cuantas(r.utiles, 'lector la encontró útil', 'lectores la encontraron útil')}`));
            acciones.append(verHilo,
                boton('enlace-resena', 'Editar', () => abrirRedactor(e)),
                boton('enlace-resena', 'Borrar', () => borrar(e)));
        } else {
            acciones.append(conversacion.util = botonUtil(r), boton('enlace-resena', 'Responder', () => abrirRespuesta(conversacion)), verHilo, botonReportar(r));
        }
        pintarHilo();
        el.append(acciones, hilo);
        return el;
    }
    // Las largas se recortan a unos renglones, con «Leer completa»
    function medir(el){
        const texto = el.querySelector(':scope > .resena-cuerpo > .resena-texto');
        if (!texto || texto.dataset.medida || !el.isConnected) return;
        texto.dataset.medida = '1';
        texto.classList.add('recortada');
        if (texto.scrollHeight <= texto.clientHeight + 4){ texto.classList.remove('recortada'); return; }
        const completa = boton('enlace-resena leer-completa', 'Leer completa', () => {
            texto.classList.remove('recortada');
            completa.remove();
            el.focus({ preventScroll: true });
        });
        texto.after(completa);
    }

    function botonReportar(r){
        return boton('enlace-resena reportar-resena', 'Reportar', () => Escribir.reportar({
            titulo: r.texto && r.nota === undefined ? 'Reportar esta respuesta' : 'Reportar esta reseña',
            porque: 'Pedimos la cuenta para que nadie reporte dos veces lo mismo. Quien la escribió no sabrá que fuiste tú.',
            motivos: MOTIVOS,
            foto: r.foto,
            enviar: motivo => Cuenta.pedir('reportar_resena', { cual: r.id, motivo })
        }), 'bandera');
    }

    function botonUtil(r){
        const b = crear('button', 'boton-util');
        b.type = 'button';
        const pintar = () => {
            b.setAttribute('aria-pressed', String(Boolean(r.util)));
            b.innerHTML = icono('util', 17);
            b.append(crear('span', null, 'Útil'));
            if (r.utiles) b.append(crear('span', 'cuantos', formatoNumero.format(r.utiles)));
        };
        pintar();
        b.addEventListener('click', async () => {
            if (!Cuenta.usuario()){
                pedirCuenta('Entra para marcarla como útil', 'Las más útiles salen primero. Pedimos la cuenta para que cada persona cuente una sola vez. Es gratis.',
                    r, c => { if (!c.r.util) c.util.click(); });
                return;
            }
            const antes = { util: Boolean(r.util), utiles: r.utiles || 0 };
            Object.assign(r, { util: !antes.util, utiles: Math.max(0, antes.utiles + (antes.util ? -1 : 1)) });
            pintar();
            try {
                const total = await Cuenta.pedir('marcar_util', { cual: r.id, util: r.util });
                if (Number.isInteger(total)){ r.utiles = total; pintar(); }
            } catch (error){
                Object.assign(r, antes);
                pintar();
                avisar('No se guardó. Revisa tu conexión.');
            }
        });
        return b;
    }

    // ---------- Respuestas ----------
    async function abrirHilo(c){
        const { r, hilo } = c;
        hilo.dataset.abierto = '1';
        c.pintarHilo();
        let respuestas;
        try { respuestas = await Cuenta.pedir('respuestas_de', { de_resena: r.id }); }
        catch (error){
            delete hilo.dataset.abierto;
            c.pintarHilo();
            avisar('No se pudieron cargar las respuestas. Revisa tu conexión.');
            return;
        }
        if (!hilo.dataset.abierto) return;
        r.respuestas = respuestas.length;
        c.pintarHilo();
        const lista = crear('ul', 'respuestas');
        lista.setAttribute('aria-label', `Respuestas a ${r.autor}`);
        lista.append(...respuestas.map(x => respuesta(c, x)));
        hilo.querySelectorAll('.respuestas').forEach(x => x.remove());
        hilo.prepend(lista);
    }
    function respuesta(c, x){
        const li = crear('li', x.mia ? 'respuesta mia' : 'respuesta');
        const quien = crear('p', 'resena-quien');
        quien.append(crear('strong', null, x.autor), x.mia ? crear('span', 'resena-tuya', 'Tú') : '', fecha(x));
        const texto = crear('p', 'resena-texto', x.texto);
        const caja = crear('div');
        if (x.spoiler && !x.mia && !conSpoilerVisto.has(x.id)){
            const ver = boton('enlace-resena', 'Tiene spoilers: leerla', () => { conSpoilerVisto.add(x.id); ver.replaceWith(texto); });
            caja.append(quien, ver);
        } else caja.append(quien, texto);
        const acciones = crear('div', 'resena-acciones');
        if (x.mia) acciones.append(boton('enlace-resena', 'Borrar', async () => {
            const si = await preguntar('¿Borrar tu respuesta?', 'Se borra para siempre.', [{ texto: 'Borrarla', valor: true, clase: 'boton-peligro' }, { texto: 'Dejarla', valor: null }]);
            if (!si) return;
            try {
                const sb = await Cuenta.cliente();
                const { error } = await sb.from('resenas').delete().eq('id', x.id);
                if (error) throw error;
                li.remove();
                c.r.respuestas = Math.max(0, c.r.respuestas - 1);
                c.pintarHilo();
                c.el.focus({ preventScroll: true });
            } catch (error){ avisar('No se pudo borrar. Revisa tu conexión e inténtalo otra vez.'); }
        }));
        else acciones.append(botonReportar(x));
        if (x.mia && x.sale === false) caja.append(crear('p', 'resena-marca', 'Varios lectores la reportaron: por ahora solo la ves tú.'));
        caja.append(acciones);
        li.append(Cuenta.cara(x.autor, x.foto), caja);
        return li;
    }
    function abrirRespuesta(c){
        const { r, hilo } = c;
        if (!Cuenta.usuario()){
            pedirCuenta('Entra para responder', 'Tu respuesta sale con el nombre público que escojas, nunca con tu correo ni tu nombre de Google o Discord. Es gratis.', r, abrirRespuesta);
            return;
        }
        const abierto = hilo.querySelector('form');
        if (abierto){ abierto.querySelector('textarea').focus(); return; }
        const id = `respuesta${r.id}`;
        const f = plantilla(`
            <form class="responder" novalidate>
                <div class="campo">
                    <label for="${id}">Tu respuesta</label>
                    <textarea id="${id}" rows="2" maxlength="${MAX_RESPUESTA}" aria-describedby="falta-${id}"></textarea>
                    <p class="campo-falta" id="falta-${id}" role="alert"></p>
                </div>
                <label class="elegir"><input type="checkbox" name="spoiler"><span>Tiene spoilers</span></label>
                <div class="firma" hidden></div>
                <div class="ventana-botones"><button class="boton-principal" type="submit">Responder</button></div>
            </form>`);
        const texto = f.querySelector('textarea');
        const falta = f.querySelector('.campo-falta');
        const enviar = f.querySelector('[type="submit"]');
        f.querySelector('.ventana-botones').append(boton('boton-secundario', 'Cancelar', () => { f.remove(); c.el.focus({ preventScroll: true }); }));
        texto.addEventListener('input', () => { falta.textContent = ''; texto.setAttribute('aria-invalid', 'false'); estirar(texto); });
        f.addEventListener('submit', async ev => {
            ev.preventDefault();
            const limpio = revisarTexto(texto.value, { min: 2, max: MAX_RESPUESTA, que: 'Tu respuesta', renglones: true, resena: true });
            falta.textContent = limpio.falta || '';
            texto.setAttribute('aria-invalid', String(Boolean(limpio.falta)));
            if (limpio.falta){ texto.focus(); return; }
            enviar.disabled = true;
            try {
                if (!(await Cuenta.asegurarNombre({ texto: 'Falta un paso: escoge el nombre con el que firmas y tu respuesta queda publicada.', guardar: 'Guardar y responder' }))) return;
                const sb = await Cuenta.cliente();
                const { error } = await sb.from('resenas').insert({ obra: c.e.o.id, responde_a: r.id, texto: limpio.texto, spoiler: f.elements.spoiler.checked });
                if (error) throw error;
                f.remove();
                r.respuestas = (r.respuestas || 0) + 1;
                await abrirHilo(c);
                c.el.focus({ preventScroll: true });
            } catch (error){
                falta.textContent = explicar(error);
            } finally { enviar.disabled = false; }
        });
        hilo.append(f);
        pintarFirma(f.querySelector('.firma'));
        texto.focus();
    }

    // ---------- Escribir la tuya ----------
    function abrirRedactor(e){
        if (e.redactor){ e.redactor.enfocar(); return; }
        const mia = e.datos && e.datos.mia;
        const guardada = Biblioteca.obtener(e.o.id);        // la nota que ya le pusiste en tu biblioteca
        const datos = borradorDe(e.o.id) || (mia ? { texto: mia.texto, nota: mia.nota || null, spoiler: mia.spoiler } : { texto: '', nota: (guardada && guardada.nota) || null, spoiler: false });
        const f = plantilla(`
            <form class="redactor" novalidate>
                <h3 tabindex="-1">${mia ? 'Cambiar tu reseña' : 'Tu reseña'}</h3>
                <fieldset class="notas">
                    <legend>Tu nota <span>(opcional)</span></legend>
                    <div class="notas-fila"></div>
                    <p class="notas-dice" aria-live="polite"></p>
                </fieldset>
                <div class="campo">
                    <label for="textoResena">Qué te pareció</label>
                    <textarea id="textoResena" rows="4" maxlength="${MAX_RESENA}" placeholder="Qué te gustó, qué no y a quién se la recomendarías" aria-describedby="faltaResena"></textarea>
                    <p class="campo-falta" id="faltaResena" role="alert"></p>
                </div>
                <label class="elegir"><input type="checkbox" name="spoiler"><span>Tiene spoilers: cuenta partes de la historia</span></label>
                <div class="firma" hidden></div>
                <div class="ventana-botones"><button class="boton-principal" type="submit">${mia ? 'Guardar cambios' : 'Publicar reseña'}</button></div>
                <p class="campo-ayuda">La ve cualquiera, firmada con tu nombre público. Sin enlaces ni insultos. <a class="enlace" href="terminos.html#publicar" target="_blank" rel="noopener">Las reglas</a></p>
            </form>`);
        const texto = f.querySelector('textarea');
        const falta = f.querySelector('.campo-falta');
        const enviar = f.querySelector('[type="submit"]');
        const dice = f.querySelector('.notas-dice');
        const quitarNota = boton('enlace-resena', 'Quitar la nota', () => { datos.nota = null; pintarNota(); cambio(); f.querySelector('.notas input').focus({ preventScroll: true }); });
        f.querySelector('.notas-fila').append(...Array.from({ length: 10 }, (_, i) => {
            const etiqueta = plantilla('<label class="nota"><input type="radio" name="nota"><span></span></label>');
            etiqueta.firstElementChild.value = String(i + 1);
            etiqueta.firstElementChild.setAttribute('aria-label', `${i + 1}, ${NOTAS[i + 1]}`);
            etiqueta.lastElementChild.textContent = String(i + 1);
            return etiqueta;
        }));
        const pintarNota = () => {
            f.querySelectorAll('.notas input').forEach(r => {
                r.checked = Number(r.value) === datos.nota;
                r.parentElement.classList.toggle('hasta-aqui', Boolean(datos.nota) && Number(r.value) <= datos.nota);
            });
            dice.replaceChildren(...(datos.nota ? [`${datos.nota}: ${NOTAS[datos.nota]}`, quitarNota] : []));
        };
        let espera = 0;
        const guardarAqui = () => {
            clearTimeout(espera);
            const igual = mia && mia.texto === datos.texto && (mia.nota || null) === datos.nota && mia.spoiler === datos.spoiler;
            guardarBorrador(e.o.id, igual || f.dataset.terminada ? null : datos);
        };
        const cambio = () => { clearTimeout(espera); espera = setTimeout(guardarAqui, 400); };
        texto.value = datos.texto;
        f.elements.spoiler.checked = datos.spoiler;
        pintarNota();
        texto.addEventListener('input', () => { datos.texto = texto.value; falta.textContent = ''; texto.setAttribute('aria-invalid', 'false'); estirar(texto); cambio(); });
        f.addEventListener('change', ev => {
            if (ev.target.name === 'nota'){ datos.nota = Number(ev.target.value); pintarNota(); cambio(); }
            if (ev.target.name === 'spoiler'){ datos.spoiler = ev.target.checked; cambio(); }
        });
        const cerrar = () => {
            guardarAqui();
            e.redactor = null;
            pintarArriba(e);
        };
        f.querySelector('.ventana-botones').append(boton('boton-secundario', 'Cancelar', () => {
            cerrar();
            const b = e.arriba.querySelector('button');
            if (b) b.focus({ preventScroll: true });
        }));
        f.addEventListener('submit', ev => { ev.preventDefault(); publicar(e); });
        e.redactor = {
            f, datos, enviar, cerrar,
            revisar(){
                const limpio = revisarTexto(datos.texto, { min: 2, max: MAX_RESENA, que: 'Tu reseña', renglones: true, resena: true });
                falta.textContent = limpio.falta || '';
                texto.setAttribute('aria-invalid', String(Boolean(limpio.falta)));
                if (limpio.falta){ texto.focus({ preventScroll: true }); llevarA(texto); return null; }
                return { nota: datos.nota, texto: limpio.texto, spoiler: datos.spoiler };
            },
            decir(porque){ falta.textContent = porque; llevarA(texto); },
            enfocar(){
                (conMouse.matches ? texto : f.querySelector('h3')).focus({ preventScroll: true });
                llevarA(f);
            }
        };
        e.arriba.replaceChildren(f);
        estirar(texto);
        pintarFirma(f.querySelector('.firma'));
        e.redactor.enfocar();
    }

    const PARA_FIRMAR = { texto: 'Falta un paso: escoge el nombre con el que firmas y tu reseña queda publicada.', guardar: 'Guardar y publicar' };
    function ibaAPublicar(id){
        const [cual, desde] = (leerNav(CLAVE_SEGUIR) || '').split(' ');
        return cual === id && Date.now() - desde < DURA_SEGUIR;
    }
    async function publicar(e){
        const { redactor } = e;
        if (!redactor || redactor.enviar.disabled) return;
        const limpia = redactor.revisar();
        if (!limpia) return;
        guardarBorrador(e.o.id, redactor.datos);
        if (!Cuenta.usuario()){
            guardarNav(CLAVE_SEGUIR, `${e.o.id} ${Date.now()}`);          // al entrar, sigue solo (con Discord, la página se vuelve a cargar)
            Cuenta.entrar({ titulo: 'Entra para publicar tu reseña', alFirmar: PARA_FIRMAR,
                texto: 'Lo que escribiste no se pierde. Sale con el nombre público que escojas, nunca con tu correo ni tu nombre de Google o Discord. Es gratis.' });
            return;
        }
        guardarNav(CLAVE_SEGUIR, null);
        const antes = redactor.enviar.textContent;
        redactor.enviar.disabled = true;
        try {
            if (!(await Cuenta.asegurarNombre(PARA_FIRMAR))) return;
            redactor.enviar.textContent = 'Publicando…';
            const sb = await Cuenta.cliente();
            const { mia } = e.datos;
            const consulta = mia ? sb.from('resenas').update(limpia).eq('id', mia.id) : sb.from('resenas').insert({ obra: e.o.id, ...limpia });
            const { data, error } = await consulta.select(COLUMNAS).single();
            if (error) throw error;
            redactor.f.dataset.terminada = '1';
            guardarBorrador(e.o.id, null);
            sabidas.delete(e.o.id);
            avisar(mia ? 'Tu reseña quedó cambiada.' : '¡Gracias! Tu reseña ya está publicada.');
            if (v !== e) return;                       // cerraste la ficha mientras tanto
            // Primero la tuya, que ya se sabe cómo quedó; los totales llegan enseguida
            e.datos = { ...e.datos, mia: { ...mia, ...data, ...miFirma(), sale: mia ? mia.sale : true, respuestas: mia ? mia.respuestas : 0 }, total: e.datos.total + (mia ? 0 : 1) };
            e.redactor = null;
            pintarArriba(e);
            const propia = e.arriba.querySelector('.resena');
            propia.focus({ preventScroll: true });
            llevarA(propia);
            traer(e);
        } catch (error){
            console.warn('Frozen Project: no se pudo publicar la reseña', error);
            redactor.decir(explicar(error));
        } finally {
            redactor.enviar.disabled = false;
            redactor.enviar.textContent = antes;
        }
    }
    // Entró a su cuenta a mitad de publicar: sigue donde iba
    async function seguirPublicando(e){
        await Cuenta.sabida;
        if (!Cuenta.usuario() || v !== e || !ibaAPublicar(e.o.id)) return;
        guardarNav(CLAVE_SEGUIR, null);
        if (!borradorDe(e.o.id) && !e.redactor) return;
        abrirRedactor(e);
        if (e.datos.mia) avisar('Ya habías reseñado esta obra: revisa los cambios y guárdalos.');
        else publicar(e);
    }

    async function borrar(e){
        const { mia } = e.datos;
        const si = await preguntar('¿Borrar tu reseña?', mia.respuestas ? 'Se borra para siempre, con sus respuestas.' : 'Se borra para siempre.', [
            { texto: 'Borrarla', valor: true, clase: 'boton-peligro' }, { texto: 'Dejarla', valor: null }
        ]);
        if (!si) return;
        try {
            const sb = await Cuenta.cliente();
            const { error } = await sb.from('resenas').delete().eq('id', mia.id);
            if (error) throw error;
            sabidas.delete(e.o.id);
            guardarBorrador(e.o.id, null);
            avisar('Tu reseña se borró.');
            if (v !== e) return;
            e.datos = { ...e.datos, mia: null, total: Math.max(0, e.datos.total - (mia.sale ? 1 : 0)) };
            pintarArriba(e);
            const b = e.arriba.querySelector('button');
            if (b) b.focus({ preventScroll: true });
            traer(e);
        } catch (error){ avisar('No se pudo borrar. Revisa tu conexión e inténtalo otra vez.'); }
    }

    // Entraste o saliste: cuál es la tuya y qué marcaste es otra cosa
    Cuenta.alCambiar(async () => {
        sabidas.clear();
        const e = v;
        if (!e) return;
        e.llegando = true;
        await traer(e);
        e.llegando = false;
        if (v !== e || !e.datos) return;
        hacerLoQueIbas();
        if (ibaAPublicar(e.o.id)) seguirPublicando(e);
    });
    // Cambiaste tu nombre o tu foto: cambia la firma de lo tuyo
    Cuenta.alCambiarPerfil(({ apodo }) => {
        sabidas.clear();
        if (!apodo || !v) return;
        if (v.datos && v.datos.mia){
            Object.assign(v.datos.mia, miFirma());
            if (!v.redactor) pintarArriba(v);
        }
        v.lugar.querySelectorAll('.respuesta.mia').forEach(li => {
            li.querySelector('.cara').replaceWith(miCara());
            li.querySelector('strong').textContent = apodo;
        });
    });

    window.FrozenResenas = { montar, desmontar };
})();
