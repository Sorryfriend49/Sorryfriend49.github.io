/* ===================================
   FROZEN PROJECT: tu perfil
   Donde escoges tu nombre público y tu foto: al crear la cuenta, desde «Tu cuenta» y, si todavía no tienes nombre,
   al publicar por primera vez. Va dentro de la ventana de la cuenta, y la abre cuenta.js (abrirPerfil).
   Eso es lo único tuyo que ven los demás. La foto se recorta y se achica aquí mismo: si escoges mostrarla, a la base
   va una copia chiquita; si no, no sale de este navegador. Nada se guarda hasta que le das a Guardar.
=================================== */
(() => {
    const { FrozenCatalogo: Catalogo, FrozenCuenta: Cuenta, FrozenEscribir: Escribir } = window;
    const { trazo, avisar } = Catalogo;
    const { plantilla, boton, explicar, revisarTexto } = Escribir;

    const LADO = 320;               // px de la foto que queda en este navegador
    const LADO_DEMAS = 192;         // px de la que ven los demás
    const MAX_DEMAS = 20000;        // bytes: el tope también lo revisa la base
    const LADO_REVISOR = 224;       // px que mira el revisor de fotos
    const MAX_ADULTOS = .85;        // desde aquí no se muestra (en 2.255 recortes de portadas se equivocó con 9)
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
    async function abrirImagen(direccion){
        const img = new Image();
        img.src = direccion;
        await img.decode();
        if (!img.naturalWidth || !img.naturalHeight) throw new Error('La imagen no tiene tamaño');
        return img;
    }
    async function leerFoto(archivo){
        const url = URL.createObjectURL(archivo);
        try {
            const img = await abrirImagen(url);
            const { naturalWidth: ancho, naturalHeight: alto } = img;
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
    // El cuadro escogido, en lado × lado. Se achica de a mitades: de una sola vez, algunos navegadores dejan los bordes dentados
    function recortar(foto, x, y, cuadro, lado){
        let de = foto;
        while (cuadro / 2 > lado){
            const mitad = lienzoDe(cuadro / 2, cuadro / 2);
            mitad.getContext('2d').drawImage(de, x, y, cuadro, cuadro, 0, 0, mitad.width, mitad.height);
            [de, x, y, cuadro] = [mitad, 0, 0, mitad.width];
        }
        const c = lienzoDe(lado, lado);
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(de, x, y, cuadro, cuadro, 0, 0, lado, lado);
        return c;
    }
    // Como texto, para guardarla
    function enTexto(lienzo, calidad = .86){
        const webp = lienzo.toDataURL('image/webp', calidad);
        return webp.startsWith('data:image/webp') ? webp : lienzo.toDataURL('image/jpeg', calidad + .04);       // Safari no guarda en WebP
    }
    // La copia que ven los demás, en base64. Casi siempre pesa menos de 10 KB; si no cabe, con menos calidad
    function copiaChica(img){
        const c = recortar(img, 0, 0, img.naturalWidth, LADO_DEMAS);
        const calidades = [.82, .7, .55, .4, .25];
        let datos;
        do datos = enTexto(c, calidades.shift()).split(',')[1];
        while (datos.length * 3 / 4 > MAX_DEMAS && calidades.length);
        return datos;
    }

    // Antes de mostrársela a los demás se mira, aquí mismo, si tiene contenido para adultos (vendor/revisor-fotos.js).
    // Si el revisor no llega o el navegador no puede con él, la foto pasa: para eso también están los reportes
    let revisada = { foto: '', respuesta: null, dejar(){} };
    function paraAdultos(foto){
        if (revisada.foto === foto) return revisada.respuesta;
        revisada.dejar();               // si todavía miraba la de antes, ya no hace falta
        const esta = revisada = { foto };
        let revisor = null, reloj = 0;
        esta.respuesta = new Promise((resolver, rechazar) => {
            esta.dejar = () => resolver(false);
            reloj = setTimeout(() => rechazar(new Error('Tardó mucho')), 20000);
            abrirImagen(foto).then(img => {
                if (revisada !== esta) return;
                const c = recortar(img, 0, 0, img.naturalWidth, LADO_REVISOR);
                const { data: pixeles } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
                revisor = new Worker('vendor/revisor-fotos.js?v=0534d081');
                revisor.onmessage = ({ data }) => data.error ? rechazar(new Error(data.error)) : resolver(data.adultos > MAX_ADULTOS);
                revisor.onerror = () => rechazar(new Error('No cargó'));
                revisor.postMessage({ pesos: new URL('vendor/revisor-fotos.bin?v=6b6e6806', document.baseURI).href, pixeles }, [pixeles.buffer]);
            }).catch(rechazar);
        }).catch(error => {
            console.warn('Frozen Project: no se pudo revisar la foto', error);
            return false;
        }).finally(() => {
            clearTimeout(reloj);
            if (revisor) revisor.terminate();
        });
        return esta.respuesta;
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
            boton('boton-principal', 'Usar esta foto', () => {
                const cuadro = corto / cerca;
                alUsar(enTexto(recortar(foto, cx - cuadro / 2, cy - cuadro / 2, cuadro, LADO)));
            }),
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
    const OTRA_CUENTA = new Error('Cambió la cuenta');
    // textos: { texto, guardar, salir }. alMostrar(): cuenta.js deja a la vista este apartado de su ventana.
    // Devuelve una promesa: true si quedó guardado tu nombre, false si lo dejaste para después
    function abrir({ dialogo, lugar, titulo, alMostrar, textos: { texto = '', guardar = 'Guardar', salir = 'Ahora no' } }){
        const { apodo, foto: publicada, sale } = Cuenta.perfil();
        const suTitulo = apodo ? 'Tu perfil' : 'Crea tu perfil';
        const f = plantilla(`
            <form class="perfil" novalidate>
                <p class="perfil-intro"></p>
                <div class="perfil-foto">
                    <span class="cuenta-foto" aria-hidden="true"></span>
                    <div>
                        <div class="perfil-foto-botones"></div>
                        <p class="campo-falta" role="alert"></p>
                        <p class="campo-ayuda" role="status"></p>
                    </div>
                    <input type="file" accept="image/*" hidden>
                </div>
                <label class="interruptor"><input type="checkbox" role="switch"><span class="interruptor-riel"></span><span><strong>Mostrarla a los demás</strong><small></small></span></label>
                <div class="campo">
                    <label for="apodoPerfil">Tu nombre público</label>
                    <input type="text" id="apodoPerfil" maxlength="24" placeholder="Puede ser un apodo" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" aria-describedby="faltaApodo ayudaApodo">
                    <p class="campo-falta" id="faltaApodo" role="alert"></p>
                    <p class="campo-ayuda" id="ayudaApodo">Con él firmas tus reseñas y tus listas${apodo ? ': si lo cambias, cambia en todas' : ''}. Nunca mostramos tu correo ni tu nombre de Google o Discord.</p>
                </div>
                <div class="perfil-muestra"><span class="cara"></span><p><small>Así te ven los demás</small><strong></strong></p></div>
                <div class="ventana-botones"><button class="boton-principal" type="submit"></button></div>
            </form>`);
        const $ = s => f.querySelector(s);
        const circulo = $('.cuenta-foto');
        const archivo = $('[type="file"]');
        const [faltaFoto, diceFoto] = f.querySelectorAll('.perfil-foto p');
        const mostrarla = $('.interruptor input');
        const entrada = $('#apodoPerfil');
        const falta = $('#faltaApodo');
        const muestra = $('.perfil-muestra');
        const enviar = $('[type="submit"]');
        $('.perfil-intro').textContent = texto;
        $('.perfil-intro').hidden = !texto;
        enviar.textContent = guardar;

        return new Promise(resolver => {
            let paso = null;                     // mientras acomodas la foto
            let foto = Cuenta.miFoto();          // la que se ve aquí: como texto o, si solo está en tu cuenta, su dirección
            let otra = false;                    // la cambiaste o la quitaste, y falta guardarla
            let cerrada = false;                 // cerraste la ventana: si estabas guardando, termina y avisa afuera
            // Si la que tenías era solo para ti, sigue así, también si pones otra, hasta que tú digas que la muestre
            mostrarla.checked = !foto || Boolean(publicada);

            const alCerrar = () => {
                terminar(false);
                setTimeout(() => { if (!dialogo.open) lugar.replaceChildren(); }, 400);
            };
            // Atrás o Esc, mientras acomodas la foto, vuelve a tu perfil en vez de cerrar todo
            const atras = e => { if (paso){ e.preventDefault(); volver(); } };
            function terminar(quedo){
                cerrada = true;
                if (paso) paso.soltar();
                dialogo.removeEventListener('close', alCerrar);
                dialogo.removeEventListener('cancel', atras);
                resolver(quedo);
            }
            dialogo.addEventListener('close', alCerrar);
            dialogo.addEventListener('cancel', atras);

            // ----- La foto -----
            const escoger = boton('boton-secundario', 'Escoger foto', () => archivo.click());
            const quitar = boton('enlace-seccion', 'Quitar', () => {
                [foto, otra] = ['', true];
                pintarFoto();
                escoger.focus({ preventScroll: true });
            });
            $('.perfil-foto-botones').append(escoger, quitar);
            circulo.addEventListener('click', () => { if (!escoger.disabled) archivo.click(); });
            mostrarla.addEventListener('change', () => pintarFoto());
            const hayQueRevisar = () => Boolean(foto) && mostrarla.checked && (otra || !publicada);

            function pintarFoto(){
                const { proveedor } = Cuenta.pintarFoto(circulo, foto);
                const reportada = Boolean(publicada) && !sale && !otra && mostrarla.checked;
                faltaFoto.textContent = '';
                diceFoto.textContent = reportada ? 'Varios lectores la reportaron, así que por ahora solo la ves tú. Si la revisamos y está bien, vuelve a salir.'
                    : foto ? ''
                    : circulo.querySelector('img') ? `Esa es la de ${proveedor}, y solo la ves tú. Escoge una si quieres que salga junto a tu nombre.`
                    : 'Sale junto a tu nombre. Puede ser un dibujo: no hace falta que sea tu cara.';
                escoger.firstElementChild.textContent = foto ? 'Cambiar foto' : 'Escoger foto';
                quitar.hidden = mostrarla.parentElement.hidden = !foto;
                mostrarla.parentElement.querySelector('small').textContent = mostrarla.checked ? 'Sale junto a tu nombre en tus reseñas y tus listas.' : 'Solo la ves tú, en este navegador.';
                muestra.querySelector('.cara').replaceWith(Cuenta.cara(suNombre(), mostrarla.checked && !reportada ? foto : ''));
            }
            function avisarFoto(porque){
                if (cerrada) return avisar(porque);
                faltaFoto.textContent = porque;
                faltaFoto.scrollIntoView({ block: 'center' });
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
                [foto, otra] = [datos, true];
                pintarFoto();
                volver();
                if (hayQueRevisar()) paraAdultos(foto);          // mientras terminas: así, al guardar, ya está
            }
            // Deja la foto como la escogiste: la copia que ven los demás, en la base; la tuya, en este navegador
            async function guardarFoto(confirmar){
                const mostrar = Boolean(foto) && mostrarla.checked;
                if (!otra && mostrar === Boolean(publicada)) return;
                let codigo = null;
                if (mostrar){
                    const imagen = copiaChica(await abrirImagen(foto));
                    confirmar();
                    codigo = await Cuenta.pedir('poner_foto', { imagen });
                } else if (publicada){
                    // Si aquí solo estaba la copia, queda esa (y si la reportaron y ya no llega, ninguna)
                    if (foto && !foto.startsWith('data:')) foto = await abrirImagen(foto).then(img => enTexto(recortar(img, 0, 0, img.naturalWidth, img.naturalWidth)), () => '');
                    confirmar();
                    await Cuenta.pedir('quitar_foto');
                }
                confirmar();
                const quedo = Cuenta.dejarFoto(foto || null, codigo);
                if (!quedo && !codigo) avisar('Tu navegador no deja guardar la foto: se va a ver hasta que cierres la página.');
            }

            // ----- El nombre -----
            const suNombre = () => revisarTexto(entrada.value, { max: 24 }).texto;
            function pintarNombre(){
                const nombre = suNombre();
                const [cara, conEse] = [muestra.querySelector('.cara'), Cuenta.cara(nombre)];
                cara.className = conEse.className;
                cara.firstChild.data = conEse.textContent;          // la foto, si hay, sigue encima
                muestra.querySelector('strong').textContent = nombre || 'Tu nombre';
                muestra.classList.toggle('vacia', !nombre);
            }
            const negar = porque => {
                if (cerrada) return avisar(porque);
                falta.textContent = porque;
                entrada.setAttribute('aria-invalid', 'true');
                entrada.focus();
            };
            entrada.value = apodo || '';
            entrada.addEventListener('input', () => {
                falta.textContent = '';
                entrada.setAttribute('aria-invalid', 'false');
                pintarNombre();
            });
            const despues = boton('boton-secundario', salir, () => terminar(Boolean(despues.dataset.sinFoto)));
            $('.ventana-botones').append(despues);
            f.addEventListener('submit', async e => {
                e.preventDefault();
                if (enviar.disabled) return;
                const limpio = revisarTexto(entrada.value, { min: 2, max: 24, que: 'Tu nombre público' });
                if (!limpio.texto) return negar('Escoge el nombre con el que vas a firmar.');
                if (limpio.falta) return negar(limpio.falta);
                if (/[@#/\\<>"]/.test(limpio.texto)) return negar('Usa solo letras, números y espacios.');
                const botones = [enviar, despues, escoger, quitar, mostrarla];
                botones.forEach(b => { b.disabled = true; });
                enviar.textContent = hayQueRevisar() ? 'Revisando la foto…' : 'Guardando…';
                const { id } = Cuenta.usuario();
                const confirmar = () => { if ((Cuenta.usuario() || {}).id !== id) throw OTRA_CUENTA; };        // saliste o entró otra mientras tanto
                let conNombre = false;
                try {
                    if (hayQueRevisar() && await paraAdultos(foto)) return avisarFoto('Parece tener contenido para adultos, así que no la podemos mostrar. Prueba con otra, con otro recorte, o déjala solo para ti.');
                    confirmar();
                    enviar.textContent = 'Guardando…';
                    await Cuenta.guardarApodo(limpio.texto);
                    conNombre = true;
                    await guardarFoto(confirmar);
                    if (cerrada) avisar('Tu perfil quedó guardado.');
                    else terminar(true);
                } catch (error){
                    if (error === OTRA_CUENTA) return;
                    const razon = error && /^23|^P0001/.test(error.code) ? explicar(error) : '';        // la base dijo por qué: ya lo usa alguien, está reservado…
                    if (!razon) console.warn('Frozen Project: no se pudo guardar tu perfil', error);
                    if (!conNombre) negar(razon || 'No se pudo guardar. Revisa tu conexión e inténtalo otra vez.');
                    else {
                        // El nombre ya quedó: se puede seguir sin la foto
                        avisarFoto(razon || 'Tu nombre quedó guardado, pero la foto no. Revisa tu conexión e inténtalo otra vez.');
                        despues.firstElementChild.textContent = publicada ? 'Dejar la de antes' : 'Seguir sin la foto';
                        despues.dataset.sinFoto = '1';
                    }
                } finally {
                    botones.forEach(b => { b.disabled = false; });
                    enviar.textContent = guardar;
                }
            });

            mudar(dialogo, () => {
                titulo.textContent = suTitulo;
                lugar.replaceChildren(f);
                pintarFoto();
                pintarNombre();
                alMostrar();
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
