/* ===================================
   FROZEN PROJECT: tu perfil
   Donde escoges tu nombre público y tu foto: al crear la cuenta, desde «Tu cuenta» y, si todavía no tienes nombre,
   al publicar por primera vez. Va dentro de la ventana de la cuenta, y la abre cuenta.js (abrirPerfil).
   El nombre se guarda en la base y es lo único que ven los demás. La foto no se sube a ninguna parte: se recorta y
   se achica aquí mismo y queda en este navegador, así que solo la ves tú.
=================================== */
(() => {
    const { FrozenCatalogo: Catalogo, FrozenCuenta: Cuenta, FrozenEscribir: Escribir } = window;
    const { trazo } = Catalogo;
    const { plantilla, boton, explicar, revisarTexto } = Escribir;

    const LADO = 320;               // px de la foto que se guarda
    const LADO_TRABAJO = 1600;      // las fotos grandes se achican a esto antes de acomodarlas
    const MAX_CERCA = 4;            // hasta cuántas veces se acerca
    const FOTO = '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l4.6-4.2 3.2 2.8 3.4-3.6 5 5"/>';
    const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
    const conMouse = window.matchMedia('(hover: hover) and (pointer: fine)');

    // La ventana cambia de contenido sin saltar de tamaño
    function mudar(dialogo, cambiar){
        const antes = dialogo.open ? dialogo.offsetHeight : 0;
        cambiar();
        dialogo.scrollTop = 0;
        const ahora = dialogo.offsetHeight;
        if (!antes || antes === ahora || menosMovimiento.matches) return;
        dialogo.animate([{ height: `${antes}px`, overflow: 'hidden' }, { height: `${ahora}px`, overflow: 'hidden' }], { duration: 240, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    }

    // ---------- La foto ----------
    function lienzoDe(ancho, alto){
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(ancho));
        c.height = Math.max(1, Math.round(alto));
        return c;
    }
    async function leerFoto(archivo){
        const url = URL.createObjectURL(archivo);
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            const { naturalWidth: ancho, naturalHeight: alto } = img;
            if (!ancho || !alto) throw new Error('La imagen no tiene tamaño');
            const k = Math.min(1, LADO_TRABAJO / Math.max(ancho, alto));
            const c = lienzoDe(ancho * k, alto * k);
            const ctx = c.getContext('2d');
            ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--elevado').trim() || '#0e1f36';     // si es transparente
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, c.width, c.height);
            return c;
        } finally { URL.revokeObjectURL(url); }
    }
    // El cuadro escogido, en LADO × LADO y como texto para guardarlo. Se achica de a mitades: de una sola vez, algunos
    // navegadores dejan los bordes dentados
    function recortar(foto, x, y, lado){
        let de = foto;
        while (lado / 2 > LADO){
            const mitad = lienzoDe(lado / 2, lado / 2);
            mitad.getContext('2d').drawImage(de, x, y, lado, lado, 0, 0, mitad.width, mitad.height);
            [de, x, y, lado] = [mitad, 0, 0, mitad.width];
        }
        const c = lienzoDe(LADO, LADO);
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(de, x, y, lado, lado, 0, 0, LADO, LADO);
        const webp = c.toDataURL('image/webp', .86);
        return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', .9);       // Safari no guarda en WebP
    }

    // La foto se mueve y se acerca debajo de un círculo fijo, y siempre lo llena.
    // cx, cy: qué punto de la foto está en el centro del círculo; cerca: cuánto se acercó (1 es lo menos que lo llena)
    function acomodar(foto, { alUsar, alVolver }){
        const el = plantilla(`
            <div class="foto-paso">
                <div class="foto-marco" tabindex="0" role="group" aria-label="Tu foto: se mueve con las flechas" aria-describedby="comoFoto"><canvas></canvas><span></span></div>
                <p class="campo-ayuda" id="comoFoto">${conMouse.matches ? 'Arrástrala para moverla y acércala con la barra.' : 'Muévela con un dedo y acércala con dos.'}</p>
                <label class="foto-cerca"><span class="solo-lectores">Acercar la foto</span>${trazo(FOTO, 16)}<input type="range" min="0" max="100" value="0">${trazo(FOTO, 24)}</label>
                <div class="ventana-botones"></div>
            </div>`);
        const marco = el.querySelector('.foto-marco');
        const lienzo = marco.querySelector('canvas');
        const barra = el.querySelector('input');
        const ctx = lienzo.getContext('2d');
        const corto = Math.min(foto.width, foto.height);
        let cx = foto.width / 2, cy = foto.height / 2, cerca = 1, circulo = 0, pedido = 0;

        const escala = () => circulo / corto * cerca;          // px de la pantalla por cada uno de la foto
        const pintar = () => {
            pedido = 0;
            const e = escala() * lienzo.width / marco.clientWidth;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, lienzo.width, lienzo.height);
            ctx.setTransform(e, 0, 0, e, lienzo.width / 2 - cx * e, lienzo.height / 2 - cy * e);
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(foto, 0, 0);
        };
        const poner = () => {
            const r = corto / cerca / 2;                       // del centro del círculo a su borde, en la foto
            cx = Math.min(foto.width - r, Math.max(r, cx));
            cy = Math.min(foto.height - r, Math.max(r, cy));
            pedido = pedido || requestAnimationFrame(pintar);
        };
        const mover = (dx, dy) => {
            cx -= dx / escala();
            cy -= dy / escala();
            poner();
        };
        // x, y: desde el centro del marco. Lo que está ahí se queda ahí
        const acercar = (cuanto, x = 0, y = 0) => {
            const antes = escala();
            cerca = Math.min(MAX_CERCA, Math.max(1, cuanto));
            cx += x / antes - x / escala();
            cy += y / antes - y / escala();
            barra.value = String(Math.round(Math.log(cerca) / Math.log(MAX_CERCA) * 100));
            barra.setAttribute('aria-valuetext', `${Math.round(cerca * 100)} %`);
            poner();
        };

        const dedos = new Map();
        const donde = e => {
            const r = marco.getBoundingClientRect();
            return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
        };
        const mano = () => {                                   // el centro de los dedos, y qué tan abiertos están
            const [a, b = a] = dedos.values();
            return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, abierta: Math.hypot(a.x - b.x, a.y - b.y) };
        };
        marco.addEventListener('pointerdown', e => {
            if (e.button || dedos.size > 1) return;
            dedos.set(e.pointerId, donde(e));
            marco.setPointerCapture(e.pointerId);
        });
        marco.addEventListener('pointermove', e => {
            if (!dedos.has(e.pointerId)) return;
            const antes = mano();
            dedos.set(e.pointerId, donde(e));
            const ahora = mano();
            mover(ahora.x - antes.x, ahora.y - antes.y);
            if (antes.abierta && ahora.abierta) acercar(cerca * ahora.abierta / antes.abierta, ahora.x, ahora.y);
        });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(que => marco.addEventListener(que, e => dedos.delete(e.pointerId)));
        marco.addEventListener('wheel', e => {
            e.preventDefault();
            const { x, y } = donde(e);
            acercar(cerca * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), x, y);        // ctrlKey: dos dedos en el panel táctil
        }, { passive: false });
        marco.addEventListener('keydown', e => {
            const hacia = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
            const zoom = { '+': 1.15, '=': 1.15, '-': 1 / 1.15 }[e.key];
            if (!hacia && !zoom) return;
            e.preventDefault();
            if (hacia) mover(...hacia);
            else acercar(cerca * zoom);
        });
        barra.addEventListener('input', () => acercar(MAX_CERCA ** (barra.value / 100)));

        el.querySelector('.ventana-botones').append(
            boton('boton-principal', 'Usar esta foto', () => { const lado = corto / cerca; alUsar(recortar(foto, cx - lado / 2, cy - lado / 2, lado)); }),
            boton('boton-secundario', 'Cancelar', alVolver)
        );
        // Se mide al ponerlo, y otra vez si cambia de tamaño (al girar el celular)
        const medir = () => {
            const ancho = marco.clientWidth;
            if (!ancho) return;
            circulo = marco.querySelector('span').offsetWidth;
            lienzo.width = lienzo.height = Math.round(ancho * Math.min(window.devicePixelRatio || 1, 3));
            pintar();
        };
        const mirar = new ResizeObserver(medir);
        return {
            el,
            empezar(){ medir(); mirar.observe(marco); marco.focus({ preventScroll: true }); },
            soltar(){ mirar.disconnect(); cancelAnimationFrame(pedido); }
        };
    }

    // ---------- La ventana ----------
    // textos: { texto, guardar, salir }. mostrar(): cuenta.js deja a la vista este apartado de su ventana.
    // Devuelve una promesa: true si quedó guardado tu nombre, false si lo dejaste para después
    const SOLO_TU = 'Solo la ves tú: se guarda en este navegador, sin subirse a internet.';
    function abrir({ dialogo, lugar, titulo, mostrar, textos: { texto = '', guardar = 'Guardar', salir = 'Ahora no' } }){
        const apodo = Cuenta.apodo();
        const suTitulo = apodo ? 'Tu perfil' : 'Crea tu perfil';
        const f = plantilla(`
            <form class="perfil" novalidate>
                <p class="perfil-intro"></p>
                <div class="perfil-foto">
                    <span class="cuenta-foto" aria-hidden="true"></span>
                    <div>
                        <div class="perfil-foto-botones"></div>
                        <p class="campo-falta" role="alert"></p>
                        <p class="campo-ayuda" role="status">${SOLO_TU}</p>
                    </div>
                    <input type="file" accept="image/*" hidden>
                </div>
                <div class="campo">
                    <label for="apodoPerfil">Tu nombre público</label>
                    <input type="text" id="apodoPerfil" maxlength="24" placeholder="Puede ser un apodo" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" aria-describedby="faltaApodo ayudaApodo">
                    <p class="campo-falta" id="faltaApodo" role="alert"></p>
                    <p class="campo-ayuda" id="ayudaApodo">Con él firmas tus reseñas y tus listas${apodo ? ': si lo cambias, cambia en todas' : ''}. Nunca mostramos tu correo ni tu nombre de Google o Discord.</p>
                </div>
                <div class="perfil-muestra"><span class="cara" aria-hidden="true"></span><p><small>Así te ven los demás</small><strong></strong></p></div>
                <div class="ventana-botones"><button class="boton-principal" type="submit"></button></div>
            </form>`);
        const $ = s => f.querySelector(s);
        const foto = $('.cuenta-foto');
        const archivo = $('[type="file"]');
        const [faltaFoto, diceFoto] = f.querySelectorAll('.perfil-foto p');
        const entrada = $('#apodoPerfil');
        const falta = $('#faltaApodo');
        const muestra = $('.perfil-muestra');
        const enviar = $('[type="submit"]');
        $('.perfil-intro').textContent = texto;
        $('.perfil-intro').hidden = !texto;
        enviar.textContent = guardar;

        return new Promise(resolver => {
            let paso = null;                // mientras acomodas la foto
            const cerrada = () => {
                terminar(false);
                setTimeout(() => { if (!dialogo.open) lugar.replaceChildren(); }, 400);
            };
            // Atrás o Esc, mientras acomodas la foto, vuelve a tu perfil en vez de cerrar todo
            const atras = e => { if (paso){ e.preventDefault(); volver(); } };
            function terminar(quedo){
                if (paso) paso.soltar();
                dialogo.removeEventListener('close', cerrada);
                dialogo.removeEventListener('cancel', atras);
                resolver(quedo);
            }
            dialogo.addEventListener('close', cerrada);
            dialogo.addEventListener('cancel', atras);

            // ----- La foto -----
            const escoger = boton('boton-secundario', 'Escoger foto', () => archivo.click());
            const quitar = boton('enlace-seccion', 'Quitar', () => {
                Cuenta.guardarFoto(null);
                pintarFoto();
                diceFoto.textContent = SOLO_TU;
                escoger.focus({ preventScroll: true });
            });
            $('.perfil-foto-botones').append(escoger, quitar);
            foto.addEventListener('click', () => { if (!escoger.disabled) archivo.click(); });
            function pintarFoto(){
                Cuenta.pintarFoto(foto);
                escoger.firstElementChild.textContent = foto.querySelector('img') ? 'Cambiar foto' : 'Escoger foto';
                quitar.hidden = !Cuenta.tieneFoto();
            }
            archivo.addEventListener('change', async () => {
                const [elegida] = archivo.files;
                archivo.value = '';                 // así se puede volver a escoger la misma
                if (!elegida) return;
                faltaFoto.textContent = '';
                escoger.disabled = true;
                try {
                    const lista = await leerFoto(elegida);
                    if (!dialogo.open || !f.isConnected) return;
                    paso = acomodar(lista, { alUsar: usar, alVolver: () => volver() });
                    mudar(dialogo, () => {
                        titulo.textContent = 'Acomoda tu foto';
                        lugar.replaceChildren(paso.el);
                    });
                    paso.empezar();
                } catch (error){
                    faltaFoto.textContent = 'No pudimos abrir ese archivo. Prueba con una foto JPG, PNG o WebP.';
                } finally { escoger.disabled = false; }
            });
            function volver(){
                paso.soltar();
                paso = null;
                mudar(dialogo, () => {
                    titulo.textContent = suTitulo;
                    lugar.replaceChildren(f);
                });
                escoger.focus({ preventScroll: true });
            }
            function usar(datos){
                const quedo = Cuenta.guardarFoto(datos);
                pintarFoto();
                diceFoto.textContent = quedo ? 'Quedó guardada en este navegador. Solo la ves tú.' : 'Tu navegador no deja guardarla: se va a ver hasta que cierres la página.';
                volver();
            }

            // ----- El nombre -----
            const pintarMuestra = () => {
                const nombre = revisarTexto(entrada.value, { max: 24 }).texto;
                const [cara, dice] = [muestra.firstElementChild, muestra.querySelector('strong')];
                cara.className = `cara ${nombre ? Cuenta.tonoDe(nombre) : ''}`.trim();
                cara.textContent = Cuenta.letraDe(nombre);
                dice.textContent = nombre || 'Tu nombre';
                muestra.classList.toggle('vacia', !nombre);
            };
            const negar = porque => {
                falta.textContent = porque;
                entrada.setAttribute('aria-invalid', 'true');
                entrada.focus();
            };
            entrada.value = apodo || '';
            entrada.addEventListener('input', () => {
                falta.textContent = '';
                entrada.setAttribute('aria-invalid', 'false');
                pintarMuestra();
            });
            $('.ventana-botones').append(boton('boton-secundario', salir, () => terminar(false)));
            f.addEventListener('submit', async e => {
                e.preventDefault();
                if (enviar.disabled) return;
                const limpio = revisarTexto(entrada.value, { min: 2, max: 24, que: 'Tu nombre público' });
                if (!limpio.texto) return negar('Escoge el nombre con el que vas a firmar.');
                if (limpio.falta) return negar(limpio.falta);
                if (/[@#/\\<>"]/.test(limpio.texto)) return negar('Usa solo letras, números y espacios.');
                enviar.disabled = true;
                enviar.textContent = 'Guardando…';
                try {
                    await Cuenta.guardarApodo(limpio.texto);
                    terminar(true);
                } catch (error){
                    if (error && /^23|^P0001/.test(error.code)) negar(explicar(error));        // la base dijo por qué: ya lo usa alguien, está reservado…
                    else {
                        console.warn('Frozen Project: no se pudo guardar el nombre', error);
                        negar('No se pudo guardar. Revisa tu conexión e inténtalo otra vez.');
                    }
                } finally {
                    enviar.disabled = false;
                    enviar.textContent = guardar;
                }
            });

            mudar(dialogo, () => {
                titulo.textContent = suTitulo;
                lugar.replaceChildren(f);
                pintarFoto();
                pintarMuestra();
                mostrar();
            });
            // En el celular el teclado taparía la mitad: ahí sale al tocar el campo
            if (conMouse.matches) entrada.focus({ preventScroll: true });
            else {
                titulo.tabIndex = -1;
                titulo.focus({ preventScroll: true });
            }
        });
    }

    window.FrozenPerfil = { abrir, mudar };
})();
