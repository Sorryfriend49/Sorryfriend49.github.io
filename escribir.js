/* ===================================
   FROZEN PROJECT: lo que comparten los apartados donde escribe la gente
   Lo usan las listas (listas.js) y las reseñas de los lectores (resenas.js): los botones, las ventanas, la
   revisión de lo que se escribe, tu nombre público, los reportes y lo que dice la página cuando la base no deja
   hacer algo. Se baja con el primero de los dos que haga falta (cargarListas y cargarResenas, en sitio.js).
   Lo que escribe la gente se pone siempre como texto, nunca como HTML.
=================================== */
(() => {
    const { FrozenCatalogo: Catalogo, FrozenCuenta: Cuenta } = window;
    const { crear, trazo, avisar } = Catalogo;
    const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');

    // ---------- Pequeñas ayudas ----------
    const ICONOS = {
        mas: '<path d="M12 5v14M5 12h14"/>',
        listo: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
        cerrar: '<path d="M6 6l12 12M18 6L6 18"/>',
        atras: '<path d="M15 18l-6-6 6-6"/>',
        buscar: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
        compartir: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.3 10.8l7.4-4.1M8.3 13.2l7.4 4.1"/>',
        candado: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
        mundo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-4.7 5.4-4.7 12.6 0 18M12 3c4.7 5.4 4.7 12.6 0 18"/>',
        lapiz: '<path d="M4.5 19.5l1-4.2L16.3 4.5a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.7 18.5z"/><path d="M14.3 6.5l3.2 3.2"/>',
        corazon: '<path d="M12 20.5s-7.3-4.5-9.3-9c-1.5-3.3.5-7 4-7 2.2 0 3.7 1.2 5.3 3.2 1.6-2 3.1-3.2 5.3-3.2 3.5 0 5.5 3.7 4 7-2 4.5-9.3 9-9.3 9z"/>',
        enlace: '<path d="M10 14a4.2 4.2 0 0 0 6 0l3.2-3.2a4.2 4.2 0 0 0-6-6L12 6"/><path d="M14 10a4.2 4.2 0 0 0-6 0l-3.2 3.2a4.2 4.2 0 0 0 6 6L12 18"/>',
        copo: '<path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9"/>',
        bajar: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>',
        historia: '<rect x="6" y="3" width="12" height="18" rx="2.5"/><path d="M6 16.5l3.6-3.6 3 3 2.2-2.2 3.2 3.2"/><path d="M10 7.8h.01" stroke-width="3"/>',
        guardar: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/>',
        asa: '<path stroke-width="3" d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
        util: '<path d="M7.5 10.5L11 3.5c1.6 0 2.6 1 2.6 2.6v3.4h4.6a2 2 0 0 1 2 2.4l-1.3 6.5a2 2 0 0 1-2 1.6H7.5z"/><path d="M7.5 10.5H4.6a1 1 0 0 0-1 1V19a1 1 0 0 0 1 1h2.9"/>',
        responder: '<path d="M12 5c4.4 0 8 2.9 8 6.5S16.4 18 12 18c-.9 0-1.8-.1-2.6-.3L5 19.5l1.2-3.3A6 6 0 0 1 4 11.5C4 7.9 7.6 5 12 5z"/>',
        bandera: '<path d="M6 21V4M6 5c4-2 7 2 12 0v9c-5 2-8-2-12 0"/>'
    };
    const icono = (nombre, tamano = 18, grosor) => trazo(ICONOS[nombre], tamano, grosor);
    // Solo para lo que está escrito en el código: lo de la gente entra después, como texto
    function plantilla(html){
        const t = document.createElement('template');
        t.innerHTML = html.trim();
        return t.content.firstElementChild;
    }
    function boton(clase, texto, alTocar, dibujo){
        const b = crear('button', clase);
        b.type = 'button';
        if (dibujo) b.innerHTML = icono(dibujo);
        if (texto) b.append(crear('span', null, texto));
        if (alTocar) b.addEventListener('click', alTocar);
        return b;
    }
    function enlace(clase, texto, href, dibujo){
        const a = crear('a', clase);
        a.href = href;
        if (dibujo) a.innerHTML = icono(dibujo);
        a.append(crear('span', null, texto));
        return a;
    }
    const leerNav = clave => { try { return sessionStorage.getItem(clave); } catch (e){ return null; } };
    const guardarNav = (clave, valor) => { try { if (valor) sessionStorage.setItem(clave, valor); else sessionStorage.removeItem(clave); } catch (e){} };
    // El campo crece con el texto (donde los estilos no pueden solos)
    const CRECEN_SOLOS = window.CSS && CSS.supports('field-sizing', 'content');
    function estirar(campo){
        if (CRECEN_SOLOS || !campo.isConnected) return;
        campo.style.height = 'auto';
        campo.style.height = `${campo.scrollHeight + 2}px`;
    }
    const llevarA = el => el.scrollIntoView({ block: 'center', behavior: menosMovimiento.matches ? 'auto' : 'smooth' });

    // ---------- Ventanas ----------
    let numero = 0;
    function abrirVentana(titulo, ...contenido){
        const d = crear('dialog', 'dialogo');
        const cabecera = crear('div', 'dialogo-cabecera');
        const h = crear('h2', null, titulo);
        h.id = `ventana${++numero}`;
        d.setAttribute('aria-labelledby', h.id);
        const cerrar = boton('boton-icono dialogo-cerrar', '', () => d.close(), 'cerrar');
        cerrar.setAttribute('aria-label', 'Cerrar');
        cabecera.append(h, cerrar);
        d.append(cabecera, ...contenido);
        d.addEventListener('click', e => {
            const r = d.getBoundingClientRect();
            if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
        });
        d.addEventListener('close', () => setTimeout(() => d.remove(), 400));      // cuando ya se fue
        document.body.append(d);
        d.showModal();
        return d;
    }
    // Una pregunta con sus respuestas: [{ texto, valor, clase }]. Devuelve la elegida, o null si se cerró
    function preguntar(titulo, texto, respuestas){
        return new Promise(resolver => {
            let elegida = null;
            const botones = crear('div', 'ventana-botones');
            const d = abrirVentana(titulo, crear('p', null, texto), botones);
            botones.append(...respuestas.map(r => boton(r.clase || 'boton-secundario', r.texto, () => { elegida = r.valor; d.close(); })));
            d.addEventListener('close', () => resolver(elegida));
        });
    }
    // Reportar algo que escribió otra persona. motivos: [[clave, texto]…]; enviar(motivo) devuelve una promesa
    function reportar({ titulo, porque, motivos, enviar }){
        if (!Cuenta.usuario()){
            Cuenta.entrar({ titulo: 'Entra para reportar', texto: porque, alEntrar: () => reportar({ titulo, porque, motivos, enviar }) });
            return;
        }
        const formulario = plantilla(`
            <form class="reportar">
                <p>Quien la hizo no sabrá que fuiste tú.</p>
                <fieldset><legend class="solo-lectores">¿Qué tiene de malo?</legend></fieldset>
                <div class="ventana-botones"><button class="boton-principal" type="submit">Reportar</button></div>
            </form>`);
        formulario.querySelector('fieldset').append(...motivos.map(([clave, texto]) => {
            const fila = plantilla('<label class="elegir"><input type="radio" name="motivo" required><span></span></label>');
            fila.firstElementChild.value = clave;
            fila.lastElementChild.textContent = texto;
            return fila;
        }));
        const d = abrirVentana(titulo, formulario);
        formulario.addEventListener('submit', async e => {
            e.preventDefault();
            formulario.querySelector('button').disabled = true;
            try {
                await enviar(new FormData(formulario).get('motivo'));
                d.close();
                avisar('Gracias: la vamos a revisar.');
            } catch (error){
                d.close();
                avisar('No se pudo enviar el reporte. Inténtalo otra vez.');
            }
        });
    }

    // Lo que dice la base cuando no deja guardar algo, en palabras de la página
    function explicar(error){
        const codigo = error && error.code;
        const mensaje = (error && error.message) || '';
        if (codigo === '23505' && /resenas_una_por_obra/.test(mensaje)) return 'Ya habías reseñado esta obra: vuelve a abrirla para cambiar tu reseña.';
        if (codigo === '23505') return 'Ese nombre ya lo usa otra persona. Prueba con otro.';
        if (codigo === 'P0001') return mensaje.replace(/\.?$/, '.');
        if (codigo === '23514' && /apodo_libre/.test(mensaje)) return 'Ese nombre está reservado. Prueba con otro.';
        if (codigo === '23514' && /apodo/.test(mensaje)) return 'Ese nombre no se puede usar: de 2 a 24 letras o números, sin enlaces.';
        if (codigo === '23514' && /publica_con_algo/.test(mensaje)) return 'Para ser pública necesita al menos 3 obras.';
        if (codigo === '23514' && /amable/.test(mensaje)) return 'Tiene una palabra que aquí no se publica (un insulto de odio o una invitación a hacerse daño). Cámbiala y vuelve a intentarlo.';
        if (codigo === '23514') return 'Hay un texto que no se puede guardar: revisa que no tenga enlaces ni símbolos raros.';
        if (navigator.onLine === false) return 'No hay conexión. Lo que llevas quedó en este navegador: inténtalo cuando vuelva.';
        return 'No se pudo guardar. Lo que llevas quedó en este navegador: inténtalo otra vez en un momento.';
    }

    // ---------- Lo que escribe la gente ----------
    // Lo mismo que revisa la base (texto_sano y texto_de_resena): sin caracteres invisibles ni enlaces. Aquí se
    // limpia lo que se puede y se explica lo demás. Devuelve { texto } o { falta: 'por qué no' }.
    // En las reseñas, que son largas y escritas de corrido, un punto pegado no cuenta como enlace («me gustó.me
    // encantó»), así que ahí se piden terminaciones que no sean palabras
    const INVISIBLES = /[\u0001-\u0008\u000B-\u001F\u007F-\u009F\u200B\u200C\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/g;
    const DE_TODO_ENLACE = String.raw`(https?:\S*|www\.\S*|[\p{L}\p{N}_.+-]+@[\p{L}\p{N}-]+\.\p{L}{2,})`;
    const UN_ENLACE = new RegExp(DE_TODO_ENLACE + String.raw`|(?:^|[^\p{L}\p{N}_])([\p{L}\p{N}-]{2,}\.(?:com|net|org|info|io|gg|me|tv|xyz|link|shop|store|ru|cc|co|ly|app|site|online|top|club))(?![\p{L}\p{N}_])`, 'iu');
    const UN_ENLACE_EN_RESENA = new RegExp(DE_TODO_ENLACE + String.raw`|(?:^|[^\p{L}\p{N}_])([\p{L}\p{N}-]{2,}\.(?:com|net|org|info|io|gg|tv|xyz|link|shop|store|ru|cc|ly|app|site|online|club)(?![\p{L}\p{N}_])|(?:t|wa|discord|telegram|linktr|paypal)\.(?:me|ee)(?![\p{L}\p{N}_])|[\p{L}\p{N}-]{2,}\.(?:me|co|top)\/\S*)`, 'iu');
    function revisarTexto(valor, { min = 0, max, que, renglones = false, resena = false }){
        let texto = String(valor || '').normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(INVISIBLES, '').replace(/(\p{M})\p{M}{2,}/gu, '$1');
        texto = renglones ? texto.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n') : texto.replace(/\s+/g, ' ');
        texto = texto.trim();
        const largo = [...texto].length;
        if (largo < min) return { texto, falta: texto ? `${que} es muy corto: al menos ${min} letras.` : `Falta ${que.toLowerCase()}.` };
        if (largo > max) return { texto, falta: `${que} es muy largo: hasta ${new Intl.NumberFormat('es').format(max)} letras.` };
        const [, suelto, sitio] = texto.match(resena ? UN_ENLACE_EN_RESENA : UN_ENLACE) || [];
        if (suelto || sitio) return { texto, falta: `«${(suelto || sitio).slice(0, 40)}» parece un enlace, y aquí no se pueden poner. Quítalo o sepáralo con un espacio.` };
        return { texto };
    }

    // ---------- Tu nombre público ----------
    // Con él se firman las listas y las reseñas. Se escoge al publicar por primera vez, y nunca se propone el de
    // Google o Discord: puede ser el de verdad
    const mio = { apodo: null, de: null, pedido: null };          // de: la cuenta de la que se sabe
    const oyentes = new Set();
    function saberApodo({ fresco = false } = {}){
        const yo = Cuenta.usuario();
        if (!yo) return Promise.resolve(null);
        if (mio.de === yo.id && !fresco) return Promise.resolve(mio.apodo);
        if (!mio.pedido){
            const pedido = mio.pedido = (async () => {
                const sb = await Cuenta.cliente();
                const { data, error } = await sb.from('perfiles').select('apodo').maybeSingle();
                if (error) throw error;
                if ((Cuenta.usuario() || {}).id !== yo.id) throw new Error('Cambió la cuenta');
                Object.assign(mio, { apodo: data ? data.apodo : null, de: yo.id });
                return mio.apodo;
            })().finally(() => { if (mio.pedido === pedido) mio.pedido = null; });
        }
        return mio.pedido;
    }
    Cuenta.alCambiar(usuario => { if (!usuario || usuario.id !== mio.de) Object.assign(mio, { apodo: null, de: null, pedido: null }); });

    /* El renglón «Firmas como …» o el campo para escoger el nombre, dentro de lugar.
       vive(): si todavía hace falta (mientras se pregunta el nombre, te pudiste ir a otra parte).
       Devuelve { pintar({ abierta, falta }), guardar() }: guardar deja el nombre en la base y dice si quedó */
    function ponerFirma(lugar, { vive = () => true, alSaber = () => {} } = {}){
        const poner = (...nodos) => { if (vive()){ lugar.replaceChildren(...nodos); lugar.hidden = !nodos.length; } };
        async function pintar({ abierta = false, falta = '', escrito = null } = {}){
            if (!Cuenta.usuario()){ poner(); return; }
            try { await saberApodo(); }
            catch (error){ poner(); return; }
            if (!vive()) return;
            alSaber();
            if (mio.apodo && !abierta){
                const p = crear('p', 'firma-dice', 'Firmas como ');
                p.append(crear('strong', null, mio.apodo));
                poner(p, boton('enlace-seccion', 'Cambiar', () => pintar({ abierta: true })));
                return;
            }
            const id = `apodo${++numero}`;
            const campo = plantilla(`
                <div class="campo">
                    <label for="${id}">Tu nombre público</label>
                    <div class="fila-campo"><input type="text" id="${id}" data-apodo maxlength="24" placeholder="Puede ser un apodo" autocomplete="off" autocapitalize="words" spellcheck="false" aria-describedby="ayuda-${id} falta-${id}"></div>
                    <p class="campo-falta" id="falta-${id}"></p>
                    <p class="campo-ayuda" id="ayuda-${id}">Con él firmas tus listas y tus reseñas. Es lo único tuyo que ven los demás: ni tu correo ni tu nombre de Google o Discord.</p>
                </div>`);
            const entrada = campo.querySelector('input');
            entrada.value = escrito != null ? escrito : mio.apodo || '';
            entrada.setAttribute('aria-invalid', String(Boolean(falta)));
            campo.querySelector('.campo-falta').textContent = falta;
            entrada.addEventListener('input', () => { campo.querySelector('.campo-falta').textContent = ''; entrada.setAttribute('aria-invalid', 'false'); });
            if (mio.apodo){
                const cambiar = async () => { if (await guardar()) pintar(); };
                campo.querySelector('.fila-campo').append(boton('boton-secundario', 'Cambiar', cambiar));
                entrada.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); cambiar(); } });
            }
            poner(campo);
            if (abierta || falta) entrada.focus();
        }
        async function guardar(){
            await saberApodo();
            const entrada = lugar.querySelector('[data-apodo]');
            const { texto, falta } = revisarTexto(entrada ? entrada.value : '', { min: 2, max: 24, que: 'Tu nombre público' });
            const negar = async porque => {
                await pintar({ abierta: true, falta: porque, escrito: entrada ? entrada.value : '' });
                const otra = lugar.querySelector('[data-apodo]');
                if (otra){ otra.focus({ preventScroll: true }); llevarA(otra); }
                return false;
            };
            if (!entrada && mio.apodo) return true;                 // no se tocó
            if (falta) return negar(texto ? falta : 'Escoge el nombre con el que vas a firmar.');
            if (/[@#/\\<>"]/.test(texto)) return negar('Usa solo letras, números y espacios.');
            if (texto === mio.apodo) return true;
            const sb = await Cuenta.cliente();
            const { error } = mio.apodo
                ? await sb.from('perfiles').update({ apodo: texto }).eq('usuario', Cuenta.usuario().id)
                : await sb.from('perfiles').insert({ apodo: texto });
            if (error) return negar(explicar(error));
            Object.assign(mio, { apodo: texto, de: Cuenta.usuario().id });
            oyentes.forEach(avisarle => avisarle(texto));
            return true;
        }
        return { pintar, guardar };
    }

    window.FrozenEscribir = {
        icono, plantilla, boton, enlace, leerNav, guardarNav, estirar, llevarA,
        abrirVentana, preguntar, reportar, explicar, revisarTexto,
        apodo: () => mio.apodo,
        saberApodo,
        ponerFirma,
        alCambiarApodo: fn => { oyentes.add(fn); }       // fn(nombre), cuando lo cambias
    };
})();
