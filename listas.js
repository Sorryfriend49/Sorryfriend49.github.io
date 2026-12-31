/* ===================================
   FROZEN PROJECT: listas para compartir
   Tops y recomendaciones que arma la gente («Mi top 10 de manhwa»). Una lista es pública (sale en Explorar)
   o privada: no sale en ninguna parte y solo la abre quien tenga su enlace.
   Este archivo y listas.css se bajan al entrar al apartado (cargarListas, en sitio.js). Sus direcciones:
     #listas                 explorar (?q= buscar · ?orden=recientes · ?de= las de un autor · ?con= las que traen una obra)
     #listas?ver=mias        las tuyas, la que dejaste a medias y las que te gustaron
     #listas?lista=<código>  una lista
     #listas?editar=nueva    hacer una; con su código, cambiarla
   Encima de cualquiera, &obra=<id> abre la ficha de una obra (catalogo.js).
   Se guardan en Supabase, y es la base la que decide qué ve cada quien (supabase/esquema.sql). Mientras armas
   una, lo que llevas queda en este navegador. Lo que escribe la gente se pone siempre como texto, nunca como HTML.
=================================== */
(() => {
    const { Frozen, FrozenCatalogo: Catalogo, FrozenCuenta: Cuenta, FrozenBiblioteca: Biblioteca } = window;
    const zona = document.getElementById('zonaListas');
    const { crear, trazo, imagenPortada, colorDePlaca, avisar, puntaje, textoPuntaje } = Catalogo;

    const MAX_OBRAS = 100;            // por lista. Estos topes también los revisa la base
    const MIN_PUBLICA = 3;            // obras que necesita para ser pública
    const POR_TANDA = 24;
    const AL_DIA = 60 * 1000;         // lo que se pidió hace menos de un minuto no se vuelve a pedir
    const CODIGO = /^[A-Za-z0-9]{12}$/;
    const CLAVE_BORRADORES = 'frozen-project:listas';
    const CLAVE_SEGUIR = 'frozen-project:listas:seguir';      // iba a guardar y faltaba entrar a la cuenta
    const DURA_SEGUIR = 10 * 60 * 1000;
    const COLUMNAS = 'id,autor,titulo,descripcion,publica,numerada,obras,cuantas,gustos,oculta,creada,cambiada';
    const esCelular = window.matchMedia('(max-width: 768px)');
    const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
    const formatoNumero = new Intl.NumberFormat('es');
    const formatoFecha = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' });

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
        asa: '<path stroke-width="3" d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>'
    };
    const icono = (nombre, tamano = 18) => trazo(ICONOS[nombre], tamano);
    // Solo para lo que está escrito aquí: lo de la gente entra después, como texto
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
    const cuantasObras = n => n === 1 ? '1 obra' : `${formatoNumero.format(n)} obras`;
    const enumerar = lista => lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`;
    const obrasDe = ids => (ids || []).map(id => Catalogo.obra(id)).filter(Boolean);
    const leerNav = clave => { try { return sessionStorage.getItem(clave); } catch (e){ return null; } };
    const guardarNav = (clave, valor) => { try { if (valor) sessionStorage.setItem(clave, valor); else sessionStorage.removeItem(clave); } catch (e){} };

    // ---------- Las direcciones ----------
    const hashLista = id => '#listas?lista=' + encodeURIComponent(id);
    const hashEditar = id => '#listas?editar=' + encodeURIComponent(id);
    function hashExplorar({ q = '', orden = 'gustadas', de = '', con = '' } = {}){
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (de) params.set('de', de);
        if (con) params.set('con', con);
        if (orden === 'recientes') params.set('orden', orden);
        const consulta = params.toString();
        return '#listas' + (consulta ? '?' + consulta : '');
    }
    function leerVista(params){
        const editar = params.get('editar');
        if (editar) return { tipo: 'editar', id: CODIGO.test(editar) ? editar : 'nueva' };
        if (params.get('lista')) return { tipo: 'lista', id: params.get('lista') };
        if (params.get('ver') === 'mias') return { tipo: 'mias' };
        return {
            tipo: 'explorar',
            q: (params.get('q') || '').slice(0, 60),
            orden: params.get('orden') === 'recientes' ? 'recientes' : 'gustadas',
            de: (params.get('de') || '').slice(0, 24),
            con: Catalogo.obra(params.get('con')) ? params.get('con') : ''
        };
    }
    // Desde aquí se entra con una marca en el historial: así «Volver» regresa a donde estabas
    const entrar = (hash, opciones = {}) => Frozen.navegar(hash, { estado: { dentro: true }, ...opciones });
    function volver(){
        if (history.state && history.state.dentro) history.back();
        else entrar('#listas', { reemplazar: true, estado: null });
    }

    // ---------- El mazo: las primeras obras de una lista, en abanico ----------
    // La número 1 va en el centro y al frente, la 2 a su izquierda, la 3 a su derecha…, como un podio (con cuatro
    // obras se ven tres: así también queda al centro). Si cambia el orden, cada carta se desliza a su lugar nuevo
    // (listas.css la acomoda con --lugar)
    const LUGARES = [[], [0], [-.5, .5], [0, -1, 1], [0, -1, 1], [0, -1, 1, -2, 2]];
    const TAMANOS_MAZO = '(max-width: 768px) 110px, 126px';
    const TAMANOS_MAZO_GRANDE = '(max-width: 768px) 128px, 150px';
    function ponerMazo(mazo, obras, { numerada = false, huecos = 0, tamanos = TAMANOS_MAZO } = {}){
        const antes = new Map([...mazo.children].map(carta => [carta.dataset.clave, carta]));
        LUGARES[Math.max(Math.min(obras.length, 5), huecos)].forEach((lugar, i) => {
            const o = obras[i];
            const clave = o ? o.id : `hueco ${i}`;
            let carta = antes.get(clave);
            antes.delete(clave);
            if (!carta){
                carta = crear('span', o ? 'mazo-carta' : 'mazo-carta mazo-hueco');
                carta.dataset.clave = clave;
                if (o){
                    colorDePlaca(carta, o);
                    carta.append(imagenPortada(o, tamanos));
                }
                carta.append(crear('span', 'mazo-puesto'));
                mazo.append(carta);
            }
            carta.style.setProperty('--lugar', lugar);
            carta.style.setProperty('--lejos', Math.abs(lugar));
            carta.style.zIndex = 5 - i;
            carta.classList.toggle('a-la-derecha', lugar > 0);
            carta.classList.toggle('la-primera', !i && Boolean(o));
            carta.lastElementChild.textContent = numerada || !o ? i + 1 : '';
        });
        antes.forEach(carta => carta.remove());
    }
    function crearMazo(obras, opciones){
        const mazo = crear('span', 'mazo');
        mazo.setAttribute('aria-hidden', 'true');
        ponerMazo(mazo, obras, opciones);
        return mazo;
    }
    // El fondo toma los colores de las dos primeras portadas
    function tenir(el, obras){
        const color = o => (o && o.color) || '#2d5d8f';
        el.style.setProperty('--tinte', color(obras[0]) + '59');
        el.style.setProperty('--tinte-b', color(obras[1] || obras[0]) + '40');
    }

    // ---------- Lo que se sabe de cada lista ----------
    // De una tarjeta se sabe el título, la firma y sus primeras obras; entera, además trae «obras». Así, al tocar
    // una, su página ya sale con lo que hay mientras llega el resto
    const conocidas = new Map();       // código -> { …lista, cuando }
    const pidiendo = new Map();        // código -> promesa
    function anotar(l){
        const antes = conocidas.get(l.id);
        const lista = { ...antes, ...l };
        if (l.obras) Object.assign(lista, { cuando: Date.now(), cuantas: l.obras.length, primeras: l.obras.slice(0, 5).map(x => x.obra) });
        conocidas.set(l.id, lista);
        return lista;
    }
    function cargarLista(id, { fresca = false } = {}){
        const l = conocidas.get(id);
        if (l && l.obras && !fresca && (l.frozen || Date.now() - l.cuando < AL_DIA)) return Promise.resolve(l);
        if (!CODIGO.test(id)) return Promise.resolve(null);
        if (!pidiendo.has(id)){
            const promesa = Cuenta.pedir('ver_lista', { codigo: id })
                .then(dato => {
                    if (dato) return anotar(dato);
                    conocidas.delete(id);
                    return null;
                })
                .finally(() => pidiendo.delete(id));
            pidiendo.set(id, promesa);
        }
        return pidiendo.get(id);
    }
    // Empieza a bajar apenas pasas el mouse por su tarjeta o la tocas
    let esperaAdelanto = 0;
    const adelantar = e => {
        const a = e.target.closest && e.target.closest('a[data-lista]');
        clearTimeout(esperaAdelanto);
        if (a) esperaAdelanto = setTimeout(() => cargarLista(a.dataset.lista).catch(() => {}), e.type === 'pointerover' ? 120 : 0);
    };
    zona.addEventListener('pointerover', adelantar, { passive: true });
    zona.addEventListener('pointerdown', adelantar, { passive: true });

    // Las de Frozen Project se arman solas con los datos del catálogo, y cambian con ellos
    const deMejorAPeor = lista => lista.sort(Catalogo.ORDENES.valorados);
    const paraEmpezar = tipo => obras => obras.filter(o => o.tipo === tipo && puntaje(o) >= 80).sort(Catalogo.ORDENES.populares);
    const DE_FROZEN = [
        { id: 'frozen-mejores', titulo: 'Las 10 mejor valoradas', ver: '#catalogo?orden=valorados',
            descripcion: 'Las de mejor puntaje juntando lo que opinan AniList, MyAnimeList, Kitsu y MangaUpdates.',
            elegir: obras => deMejorAPeor(obras) },
        { id: 'frozen-semana', titulo: 'Lo más leído de la semana', ver: '#catalogo?orden=tendencia',
            descripcion: 'Las obras con más movimiento en AniList en los últimos 7 días. Cambia cada día.',
            elegir: obras => obras.sort(Catalogo.ORDENES.tendencia) },
        { id: 'frozen-joyas', titulo: 'Joyas que casi nadie ha leído', ver: '#catalogo?col=joyas',
            descripcion: 'Muy bien valoradas y, aun así, entre el tercio menos leído del catálogo (las novelas, entre novelas).',
            elegir: obras => deMejorAPeor(obras.filter(o => Catalogo.cumpleColeccion(o, 'joyas'))) },
        { id: 'frozen-manga', titulo: 'Mangas para empezar', ver: '#catalogo?tipo=manga',
            descripcion: 'Los más leídos entre los que tienen 8 o más de puntaje.',
            elegir: paraEmpezar('manga') },
        { id: 'frozen-manhwa', titulo: 'Manhwas para empezar', ver: '#catalogo?tipo=manhwa',
            descripcion: 'Los más leídos entre los que tienen 8 o más de puntaje.',
            elegir: paraEmpezar('manhwa') },
        { id: 'frozen-novela', titulo: 'Novelas para empezar', ver: '#catalogo?tipo=novela',
            descripcion: 'Las novelas ligeras más leídas entre las que tienen 8 o más de puntaje.',
            elegir: paraEmpezar('novela') },
        { id: 'frozen-cortas', titulo: 'Para leer en un fin de semana', ver: '#catalogo?col=cortas&orden=valorados',
            descripcion: 'Ya terminaron y son cortas: empiezas el viernes y sabes el final el domingo.',
            elegir: obras => deMejorAPeor(obras.filter(o => Catalogo.cumpleColeccion(o, 'cortas'))) },
        { id: 'frozen-un-tomo', titulo: 'Novelas de un solo tomo', ver: '#catalogo?tipo=novela&estado=terminado&largo=cortas&orden=valorados',
            descripcion: 'Historias completas en un solo libro, de la mejor valorada para abajo.',
            elegir: obras => deMejorAPeor(obras.filter(o => o.tipo === 'novela' && Catalogo.cumpleColeccion(o, 'cortas'))) },
        { id: 'frozen-largas', titulo: 'Largas que valen cada capítulo', ver: '#catalogo?largo=largas&orden=valorados',
            descripcion: 'Más de 150 capítulos y de lo mejor valorado, para quien no quiere que se acabe.',
            elegir: obras => deMejorAPeor(obras.filter(o => o.tipo !== 'novela' && o.cap > 150)) }
    ];
    let lasDeFrozen = [];
    function armarLasDeFrozen(){
        lasDeFrozen = DE_FROZEN.map(({ elegir, ...l }) => anotar({ ...l, autor: 'Frozen Project', frozen: true, publica: true, numerada: true, gustos: 0,
            obras: elegir([...Catalogo.obras()]).slice(0, 10).map(o => ({ obra: o.id })) })).filter(l => l.cuantas >= MIN_PUBLICA);
    }

    // ---------- La tarjeta de una lista: sus portadas salen de un bolsillo, como un mazo ----------
    function firma(l){
        const el = crear('span', 'lista-firma');
        const autor = crear('span', 'lista-autor');
        if (l.frozen) autor.innerHTML = `<span class="sello-frozen">${icono('copo', 12)}</span>`;
        autor.append(crear('span', null, l.frozen ? 'Frozen Project' : `por ${l.autor}`));
        el.append(autor, crear('span', 'lista-cuantas', cuantasObras(l.cuantas)));
        if (l.gustos){
            const gustos = crear('span', 'lista-gustos');
            gustos.innerHTML = icono('corazon', 14);
            gustos.append(crear('span', 'solo-lectores', l.gustos === 1 ? 'Le gusta a ' : 'Les gusta a '), formatoNumero.format(l.gustos));
            el.append(gustos);
        }
        return el;
    }
    function selloDePrivacidad(publica, texto = publica ? 'Pública' : 'Privada'){
        const el = crear('span', 'lista-sello' + (publica ? '' : ' es-privada'));
        el.innerHTML = icono(publica ? 'mundo' : 'candado', 14);
        el.append(texto);
        return el;
    }
    function vitrina(obras, opciones){
        const el = crear('span', 'lista-vitrina');
        tenir(el, obras);
        el.append(crearMazo(obras, opciones));
        return el;
    }
    function tarjetaLista(l, i, { mia = false, borrador = false } = {}){
        const obras = obrasDe(l.primeras);
        const li = crear('li', 'lista-tarjeta');
        li.style.setProperty('--i', Math.min(i, 8));
        const a = crear('a', 'lista-enlace');
        a.href = borrador ? hashEditar(l.id) : hashLista(l.id);
        if (!borrador) a.dataset.lista = l.id;
        const cuadro = vitrina(obras, { numerada: l.numerada, huecos: borrador ? 3 : 0 });
        if (borrador) cuadro.append(crear('span', 'lista-sello es-borrador', 'Sin terminar'));
        else if (mia) cuadro.append(l.oculta ? crear('span', 'lista-sello es-privada', 'Oculta por revisión') : selloDePrivacidad(l.publica));
        const texto = crear('span', 'lista-texto');
        texto.append(crear('strong', 'lista-titulo', l.titulo || 'Sin título todavía'));
        if (obras.length) texto.append(crear('span', 'solo-lectores', `Empieza con ${enumerar(obras.slice(0, 3).map(o => o.titulo))}.`));
        if (borrador || mia){
            const f = crear('span', 'lista-firma');
            f.append(crear('span', null, cuantasObras(l.cuantas)));
            if (l.gustos) f.append(firma(l).querySelector('.lista-gustos'));
            texto.append(f);
        } else texto.append(firma(l));
        a.append(cuadro, texto);
        li.append(a);
        if (mia){
            const mandos = crear('div', 'lista-mandos');
            mandos.append(boton('boton-secundario', 'Compartir', () => compartir(l), 'compartir'), enlace('boton-secundario', 'Editar', hashEditar(l.id), 'lapiz'));
            li.append(mandos);
        }
        return li;
    }
    const fantasmas = n => Array.from({ length: n }, () => {
        const li = crear('li', 'lista-tarjeta lista-fantasma');
        li.setAttribute('aria-hidden', 'true');
        li.append(crear('span', 'lista-vitrina'), crear('span', 'lista-texto'));
        return li;
    });
    // Algo que falta o que salió mal, con qué hacer al lado. Lleva el mazo vacío: las cartas por poner
    function panelVacio({ titulo, texto, acciones = [], mazo = true }){
        const el = crear('div', 'lista-vacia');
        if (mazo) el.append(crearMazo([], { huecos: 5 }));
        const datos = crear('div', 'lista-vacia-texto');
        datos.append(crear('h3', null, titulo), crear('p', null, texto));
        if (acciones.length){
            const fila = crear('div', 'lista-vacia-botones');
            fila.append(...acciones);
            datos.append(fila);
        }
        el.append(datos);
        return el;
    }

    // ---------- Compartir ----------
    // El enlace corto (/l/<código>, ver api/lista.mjs) muestra el título y las portadas al mandarlo por WhatsApp o Discord
    const enlaceLista = l => l.frozen ? new URL(location.pathname + hashLista(l.id), location.origin).href : new URL(`/l/${l.id}`, location.origin).href;
    async function copiar(texto, listo){
        try {
            await navigator.clipboard.writeText(texto);
            avisar(listo);
            return true;
        } catch (error){
            avisar(`No se pudo copiar; el enlace es ${texto}`);
            return false;
        }
    }
    async function compartir(l){
        const url = enlaceLista(l);
        if (navigator.share && window.matchMedia('(pointer: coarse)').matches){
            try {
                await navigator.share({ title: `${l.titulo} | Frozen Project`, url });
                return;
            } catch (error){
                if (error && error.name === 'AbortError') return;      // la persona cerró el menú
            }
        }
        copiar(url, l.publica === false ? 'Enlace copiado: solo quien lo tenga puede abrir la lista.' : 'Enlace copiado.');
    }

    // Una imagen alta con el mazo y el nombre de las obras, para estados e historias. La dibuja api/imagen-lista.mjs, y
    // se ve antes de mandarla: en el celular va directo a WhatsApp o Instagram; en el PC se descarga
    async function verHistoria(l){
        const cuadro = crear('div', 'historia');
        const dice = crear('p', null, 'Dibujando la imagen…');
        dice.setAttribute('role', 'status');
        cuadro.append(dice);
        const botones = crear('div', 'ventana-botones');
        const d = abrirVentana('Imagen para historias', cuadro, botones);
        try {
            const r = await fetch(`/l/${l.id}/historia.jpg?v=${l.cambiada ? Date.parse(l.cambiada).toString(36) : ''}`);
            // Si algo falla, la función manda la imagen general del sitio
            if (!r.ok || /vista-previa/.test(r.url) || !/^image\//.test(r.headers.get('content-type'))) throw new Error('HTTP ' + r.status);
            const datos = await r.blob();
            if (!d.open) return;
            const url = URL.createObjectURL(datos);
            d.addEventListener('close', () => setTimeout(() => URL.revokeObjectURL(url), 60000));      // que alcance a descargarse
            const imagen = crear('img');
            Object.assign(imagen, { src: url, width: 1080, height: 1920, alt: `La lista «${l.titulo}»: su mazo de portadas y el nombre de las obras` });
            cuadro.replaceChildren(imagen);
            const archivo = new File([datos], `${Catalogo.normalizar(l.titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lista'}.jpg`, { type: 'image/jpeg' });
            const descargar = () => {
                const a = crear('a');
                Object.assign(a, { href: url, download: archivo.name });
                a.click();
                avisar('Imagen descargada.');
            };
            const manda = navigator.canShare && navigator.canShare({ files: [archivo] }) && window.matchMedia('(pointer: coarse)').matches;
            if (manda) botones.append(boton('boton-principal', 'Mandarla', () => navigator.share({ files: [archivo] }).catch(error => { if (error.name !== 'AbortError') descargar(); }), 'compartir'));
            botones.append(boton(manda ? 'boton-secundario' : 'boton-principal', 'Descargar', descargar, 'bajar'));
            botones.querySelector('button').focus({ preventScroll: true });
        } catch (error){
            console.warn('Frozen Project: no se pudo dibujar la lista', error);
            dice.textContent = 'No se pudo dibujar la imagen. Revisa tu conexión e inténtalo otra vez.';
        }
    }

    // ---------- Diálogos ----------
    let numeroDialogo = 0;
    function abrirVentana(titulo, ...contenido){
        const d = crear('dialog', 'dialogo');
        const cabecera = crear('div', 'dialogo-cabecera');
        const h = crear('h2', null, titulo);
        h.id = `ventanaListas${++numeroDialogo}`;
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
    // Lo que dice la base cuando no deja hacer algo, en palabras de la página
    function explicar(error){
        const codigo = error && error.code;
        const mensaje = (error && error.message) || '';
        if (codigo === '23505') return 'Ese nombre ya lo usa otra persona. Prueba con otro.';
        if (codigo === 'P0001') return mensaje.replace(/\.?$/, '.');
        if (codigo === '23514' && /apodo_libre/.test(mensaje)) return 'Ese nombre está reservado. Prueba con otro.';
        if (codigo === '23514' && /apodo/.test(mensaje)) return 'Ese nombre no se puede usar: de 2 a 24 letras o números, sin enlaces.';
        if (codigo === '23514' && /publica_con_algo/.test(mensaje)) return `Para ser pública necesita al menos ${MIN_PUBLICA} obras.`;
        if (codigo === '23514') return 'Hay un texto que no se puede guardar: revisa que no tenga enlaces ni símbolos raros.';
        if (navigator.onLine === false) return 'No hay conexión. Lo que llevas quedó en este navegador: inténtalo cuando vuelva.';
        return 'No se pudo guardar. Lo que llevas quedó en este navegador: inténtalo otra vez en un momento.';
    }

    // ---------- Explorar y Mis listas: comparten el título y las pestañas ----------
    const portal = { altura: 0 };
    const publicas = { clave: null, cuando: 0, vez: 0, listas: [], hayMas: false };
    function armarPortal(){
        portal.el = plantilla(`
            <div class="listas-portal">
                <div class="listas-cabecera">
                    <div>
                        <h2 class="titulo-apartado" tabindex="-1">Listas</h2>
                        <p>Tops y recomendaciones de otros lectores. Arma la tuya y compártela con un enlace.</p>
                    </div>
                    <a class="boton-principal" href="#listas?editar=nueva">${icono('mas')}<span>Crear lista</span></a>
                </div>
                <div class="listas-barra">
                    <nav class="pestanas" aria-label="Qué listas ver">
                        <a href="#listas" data-ver="explorar">Explorar</a>
                        <a href="#listas?ver=mias" data-ver="mias">Mis listas<span class="cuenta"></span></a>
                    </nav>
                    <div class="listas-filtros">
                        <div class="buscador">
                            <span class="buscador-icono">${icono('buscar')}</span>
                            <label class="solo-lectores" for="buscarListas">Buscar listas</label>
                            <input type="search" id="buscarListas" maxlength="60" placeholder="Buscar listas" autocomplete="off" enterkeyhint="search">
                        </div>
                        <div class="orden">
                            <label class="solo-lectores" for="ordenListas">Ordenar por</label>
                            <select id="ordenListas"><option value="gustadas">Más gustadas</option><option value="recientes">Más nuevas</option></select>
                        </div>
                    </div>
                </div>
                <div class="listas-explorar">
                    <div class="filtros-activos" hidden></div>
                    <p class="solo-lectores" role="status" aria-live="polite"></p>
                    <ul class="listas-rejilla" aria-label="Listas de los lectores"></ul>
                    <div class="listas-aviso"></div>
                    <div class="ver-mas" hidden><button class="boton-secundario" type="button">Ver más listas</button></div>
                    <section class="listas-frozen" aria-labelledby="tituloFrozen">
                        <div class="fila-titulo"><h3 id="tituloFrozen">Hechas por Frozen Project</h3><p>Se arman solas con los datos del catálogo.</p></div>
                        <ul class="listas-rejilla"></ul>
                    </section>
                </div>
                <div class="listas-mias" hidden></div>
            </div>`);
        const $ = s => portal.el.querySelector(s);
        Object.assign(portal, {
            pestanas: [...portal.el.querySelectorAll('.pestanas a')], cuenta: $('.pestanas .cuenta'), filtros: $('.listas-filtros'),
            buscar: $('#buscarListas'), orden: $('#ordenListas'), activos: $('.filtros-activos'), dice: $('[role="status"]'),
            explorar: $('.listas-explorar'), rejilla: $('.listas-rejilla'), aviso: $('.listas-aviso'), verMas: $('.ver-mas'),
            frozen: $('.listas-frozen'), mias: $('.listas-mias')
        });
        portal.frozen.querySelector('ul').append(...lasDeFrozen.map((l, i) => tarjetaLista(l, i)));
        const cambiar = cambios => Frozen.navegar(hashExplorar({ ...vista, ...cambios }), { reemplazar: true, estado: history.state });
        let espera = 0;
        const buscar = () => {
            clearTimeout(espera);
            const q = portal.buscar.value.replace(/\s+/g, ' ').trim();
            if (q !== vista.q) cambiar({ q });
        };
        portal.buscar.addEventListener('focus', Catalogo.pedirNombres);
        portal.buscar.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(buscar, 350); });
        portal.buscar.addEventListener('keydown', e => { if (e.key === 'Enter') buscar(); });
        portal.orden.addEventListener('change', () => cambiar({ orden: portal.orden.value }));
        portal.verMas.querySelector('button').addEventListener('click', () => pintarPublicas({ mas: true }));
        portal.activos.addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            cambiar(b.dataset.poner ? { con: b.dataset.poner, q: '' } : { [b.dataset.quitar]: '' });
            portal.buscar.focus({ preventScroll: true });
        });
    }

    function mostrarPortal(){
        const mias = vista.tipo === 'mias';
        const elegida = portal.pestanas.find(a => a.dataset.ver === vista.tipo);
        const antes = portal.pestanas.find(a => a.getAttribute('aria-current'));
        if (antes && antes !== elegida) Frozen.deslizarMarca(antes, elegida, '::before');
        portal.pestanas.forEach(a => { if (a === elegida) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
        portal.filtros.hidden = portal.explorar.hidden = mias;
        portal.mias.hidden = !mias;
        if (mias) pintarMias();
        else {
            if (document.activeElement !== portal.buscar) portal.buscar.value = vista.q;
            portal.orden.value = vista.orden;
            pintarActivos();
            pintarPublicas();
            if (Cuenta.usuario()) cargarMias().catch(() => {});       // para la cuenta de la pestaña
        }
        pintarCuentaMias();
    }

    // Los filtros puestos. Si lo que escribiste es una obra, ofrece buscar las listas que la traen
    function pintarActivos(){
        const quitar = (clave, texto) => {
            const b = boton('filtro-activo', texto, null, null);
            b.insertAdjacentHTML('beforeend', trazo(ICONOS.cerrar, 13, 2.6));
            b.dataset.quitar = clave;
            b.setAttribute('aria-label', `Quitar: ${texto}`);
            return b;
        };
        const nodos = [];
        if (vista.de) nodos.push(quitar('de', `De ${vista.de}`));
        if (vista.con) nodos.push(quitar('con', `Con ${Catalogo.obra(vista.con).titulo}`));
        if (vista.q.length > 2 && !vista.con){
            const [mejor] = Catalogo.buscarObras(vista.q, 1);
            if (mejor && mejor.nivel === 0){
                const b = boton('chip', `Listas con ${mejor.o.titulo}`, null, 'buscar');
                b.dataset.poner = mejor.o.id;
                nodos.push(b);
            }
        }
        portal.activos.replaceChildren(...nodos);
        portal.activos.hidden = !nodos.length;
    }

    async function pintarPublicas({ mas = false } = {}){
        const { q, orden, de, con } = vista;
        const clave = hashExplorar(vista);
        if (!mas && clave === publicas.clave && Date.now() - publicas.cuando < AL_DIA) return;
        const vez = ++publicas.vez;
        const pedir = portal.verMas.querySelector('button');
        if (mas) pedir.disabled = true;
        else if (publicas.listas.length) portal.rejilla.classList.add('esperando');
        else {
            portal.aviso.replaceChildren();
            portal.rejilla.replaceChildren(...fantasmas(3));
        }
        try {
            const filas = await Cuenta.pedir('listas_publicas', {
                orden, buscar: q, de: de || null, con: con || null, desde: mas ? publicas.listas.length : 0, limite: POR_TANDA + 1
            }, { anonimo: true });
            if (vez !== publicas.vez) return;
            const nuevas = filas.slice(0, POR_TANDA).map(anotar);
            const desde = mas ? publicas.listas.length : 0;
            const firmaDe = JSON.stringify(filas);
            const iguales = !mas && publicas.listas.length && publicas.firma === firmaDe;
            Object.assign(publicas, { clave, cuando: Date.now(), hayMas: filas.length > POR_TANDA, firma: mas ? null : firmaDe, listas: mas ? [...publicas.listas, ...nuevas] : nuevas });
            const tarjetas = iguales ? [] : nuevas.map((l, i) => tarjetaLista(l, i));
            if (tarjetas.length) portal.rejilla.classList.remove('quietas');
            if (mas) portal.rejilla.append(...tarjetas);
            else if (!iguales) cambiarTarjetas(portal.rejilla, () => portal.rejilla.replaceChildren(...tarjetas));
            portal.aviso.replaceChildren(...(publicas.listas.length ? [] : [sinPublicas()]));
            portal.verMas.hidden = !publicas.hayMas;
            portal.dice.textContent = q || de || con ? (publicas.listas.length === 1 ? '1 lista' : `${publicas.listas.length} listas`) : '';
            // El foco sigue donde ibas: en la primera de las que llegaron
            if (mas && tarjetas[0]) tarjetas[0].querySelector('a').focus({ preventScroll: desde > 0 });
        } catch (error){
            if (vez !== publicas.vez) return;
            if (mas){
                avisar('No se pudieron cargar más listas. Revisa tu conexión.');
            } else {
                Object.assign(publicas, { clave: null, listas: [], hayMas: false });
                portal.rejilla.replaceChildren();
                portal.verMas.hidden = true;
                portal.aviso.replaceChildren(panelVacio({
                    titulo: 'No se pudieron cargar las listas', texto: 'Revisa tu conexión y vuelve a intentarlo.', mazo: false,
                    acciones: [boton('boton-secundario', 'Reintentar', () => pintarPublicas())]
                }));
            }
        } finally {
            if (vez === publicas.vez){
                portal.rejilla.classList.remove('esperando');
                pedir.disabled = false;
                // Las del sitio, si no estás buscando algo o si es una de ellas
                const buscado = Catalogo.normalizar(q);
                let alguna = false;
                portal.frozen.querySelectorAll('.lista-tarjeta').forEach(li => {
                    li.hidden = Boolean(buscado) && !Catalogo.normalizar(li.querySelector('.lista-titulo').textContent).includes(buscado);
                    if (!li.hidden) alguna = true;
                });
                portal.frozen.hidden = Boolean(de || con) || !alguna;
            }
        }
    }
    // Si el foco estaba en una tarjeta, sigue en la misma lista
    function cambiarTarjetas(donde, cambiar){
        const a = donde.contains(document.activeElement) && document.activeElement.closest('a[data-lista]');
        cambiar();
        const otra = a && [...donde.querySelectorAll('a[data-lista]')].find(x => x.dataset.lista === a.dataset.lista);
        if (otra) otra.focus({ preventScroll: true });
    }
    function sinPublicas(){
        const { q, de, con } = vista;
        if (con){
            const o = Catalogo.obra(con);
            return panelVacio({ titulo: `Nadie ha puesto «${o.titulo}» en una lista pública`, texto: 'Puedes ser quien la recomiende.',
                acciones: [boton('boton-principal', 'Hacer una lista con ella', () => empezarCon({ obras: [{ obra: con }] }), 'mas')] });
        }
        if (de) return panelVacio({ titulo: `${de} no tiene listas públicas`, texto: 'Puede que las haya vuelto privadas o que haya cambiado de nombre.', acciones: [enlace('boton-secundario', 'Ver todas', '#listas')] });
        if (q) return panelVacio({ titulo: `Ninguna lista coincide con «${q}»`, texto: 'Prueba con otra palabra o arma tú esa lista.',
            acciones: [boton('boton-principal', 'Hacer esa lista', () => empezarCon({ titulo: q }), 'mas')] });
        return panelVacio({ titulo: 'Aquí van las listas de los lectores', texto: 'Todavía no hay ninguna pública: la primera puede ser la tuya. Elige tus obras, ponlas en orden y cuenta por qué.',
            acciones: [enlace('boton-principal', 'Crear la primera', '#listas?editar=nueva', 'mas')] });
    }

    // ---------- Mis listas ----------
    const mias = { listas: null, gustadas: [], apodo: null, cuando: 0, pedido: null };
    function cargarMias(){
        if (mias.listas && Date.now() - mias.cuando < AL_DIA) return Promise.resolve(mias);
        if (!mias.pedido){
            const de = Cuenta.usuario();
            const pedido = mias.pedido = (async () => {
                const sb = await Cuenta.cliente();
                const revisar = ({ data, error }) => { if (error) throw error; return data; };
                const [listas, perfil, gustadas] = await Promise.all([
                    sb.from('listas').select(COLUMNAS).order('cambiada', { ascending: false }).then(revisar),
                    sb.from('perfiles').select('apodo').maybeSingle().then(revisar),
                    sb.rpc('listas_que_me_gustan').then(revisar)
                ]);
                if (Cuenta.usuario() !== de && (Cuenta.usuario() || {}).id !== de.id) throw new Error('Cambió la cuenta');
                Object.assign(mias, { listas: listas.map(l => anotar({ ...l, mia: true })), gustadas: (gustadas || []).map(anotar), apodo: perfil ? perfil.apodo : null, cuando: Date.now() });
                pintarCuentaMias();
                return mias;
            })().finally(() => { if (mias.pedido === pedido) mias.pedido = null; });
        }
        return mias.pedido;
    }
    function olvidarMias(){
        Object.assign(mias, { listas: null, gustadas: [], apodo: null, cuando: 0, pedido: null, pinta: null });
        conocidas.forEach((l, id) => { if (!l.frozen) conocidas.delete(id); });
    }
    function pintarCuentaMias(){
        if (portal.cuenta) portal.cuenta.textContent = mias.listas && mias.listas.length ? mias.listas.length : '';
    }
    function rejilla(tarjetas, nombre){
        const ul = crear('ul', 'listas-rejilla');
        ul.setAttribute('aria-label', nombre);
        ul.append(...tarjetas);
        return ul;
    }
    function borradorNuevo(){
        const d = leerBorradores().nueva;
        return d && !estaVacia(d) ? { id: 'nueva', ...d, cuantas: d.obras.length, primeras: d.obras.slice(0, 5).map(x => x.obra) } : null;
    }
    async function pintarMias(){
        const aMedias = borradorNuevo();
        const primero = aMedias ? [tarjetaLista(aMedias, 0, { borrador: true })] : [];
        const pintar = (...nodos) => { if (vista.tipo === 'mias') cambiarTarjetas(portal.mias, () => portal.mias.replaceChildren(...nodos)); };
        const pinta = mias.pinta;
        mias.pinta = null;
        if (!Cuenta.usuario() && Cuenta.esperando()){
            pintar(rejilla([...primero, ...fantasmas(primero.length ? 2 : 3)], 'Cargando tus listas'));
            Cuenta.sabida.then(() => { if (dentro && vista.tipo === 'mias' && !Cuenta.usuario()) pintarMias(); });      // si la hay, avisa alCambiar
            return;
        }
        if (!Cuenta.usuario()){
            pintar(...(primero.length ? [rejilla(primero, 'Tu lista sin terminar')] : []), panelVacio({
                titulo: 'Tus listas viven en tu cuenta', mazo: !primero.length,
                texto: 'Entra para guardarlas, compartirlas y encontrarlas en cualquier dispositivo. Puedes armar una antes de entrar: queda en este navegador.',
                acciones: [boton('boton-principal', 'Entrar', () => Cuenta.entrar(PARA_GUARDAR)), enlace('boton-secundario', aMedias ? 'Seguir con la que tienes' : 'Armar una primero', '#listas?editar=nueva')]
            }));
            return;
        }
        if (!mias.listas) pintar(rejilla([...primero, ...fantasmas(primero.length ? 2 : 3)], 'Cargando tus listas'));
        try { await cargarMias(); }
        catch (error){
            if (!mias.listas) pintar(panelVacio({ titulo: 'No se pudieron cargar tus listas', texto: 'Siguen guardadas en tu cuenta. Revisa tu conexión y vuelve a intentarlo.', mazo: false,
                acciones: [boton('boton-secundario', 'Reintentar', () => pintarMias())] }));
            return;
        }
        if (vista.tipo !== 'mias') return;
        mias.pinta = JSON.stringify([aMedias, mias.listas, mias.gustadas], (k, v) => k === 'cuando' ? undefined : v);
        if (mias.pinta === pinta && portal.mias.children.length) return;       // está como la dejaste
        const nodos = [];
        const propias = [...primero, ...mias.listas.map((l, i) => tarjetaLista(l, i + primero.length, { mia: true }))];
        if (propias.length) nodos.push(rejilla(propias, 'Tus listas'));
        else nodos.push(panelVacio({ titulo: 'Tu primera lista empieza con una obra', texto: 'Tu top 10, las que recomiendas siempre, las que te hicieron llorar… Tú pones el tema.',
            acciones: [enlace('boton-principal', 'Crear lista', '#listas?editar=nueva', 'mas')] }));
        if (mias.gustadas.length){
            const titulo = crear('div', 'fila-titulo');
            titulo.append(crear('h3', null, 'Te gustaron'));
            nodos.push(titulo, rejilla(mias.gustadas.map((l, i) => tarjetaLista(l, i)), 'Listas que te gustaron'));
        }
        pintar(...nodos);
    }

    // ---------- Una lista ----------
    let pagina = null;
    function abrirLista(id, { recien = false } = {}){
        const p = pagina = { id };
        p.el = plantilla(`
            <div class="lista-pagina">
                <div class="ficha-barra">
                    <button class="boton-secundario ficha-volver" type="button">${icono('atras')}<span>Volver</span></button>
                    <div class="lista-dueno"></div>
                </div>
                <div class="lista-recien" hidden></div>
                <div class="lista-cuerpo">
                    <div class="lista-caja">
                        <div class="lista-vitrina"></div>
                        <div class="lista-presenta">
                            <h2 tabindex="-1"></h2>
                            <p class="lista-de"></p>
                            <div>
                                <p class="lista-descripcion"></p>
                                <button class="enlace-seccion lista-ver-mas" type="button" hidden>Ver más</button>
                            </div>
                            <div class="lista-botones"></div>
                        </div>
                    </div>
                    <ol class="lista-obras"></ol>
                    <div class="lista-mas" hidden>
                        <div class="lista-leidas"></div>
                        <div class="lista-otras"></div>
                        <div class="lista-fecha"></div>
                    </div>
                </div>
            </div>`);
        const $ = s => p.el.querySelector(s);
        Object.assign(p, { titulo: $('h2'), vitrina: $('.lista-vitrina'), descripcion: $('.lista-descripcion'), obras: $('.lista-obras'), leidas: $('.lista-leidas'), botones: $('.lista-botones') });
        const mas = $('.lista-mas');
        const verMas = $('.lista-ver-mas');
        // Lo que se hace después de verla: en el PC va en su tarjeta; en el celular, debajo de las obras
        p.acomodar = () => {
            if (esCelular.matches) p.obras.after(mas);
            else p.botones.after(mas);
            p.medirDescripcion();
        };
        // Una descripción larga se recorta (listas.css) para que las obras no queden lejos
        p.medirDescripcion = () => requestAnimationFrame(() => {
            const d = p.descripcion;
            verMas.hidden = d.classList.contains('entera') || !d.isConnected || d.scrollHeight <= d.clientHeight + 2;
        });
        verMas.addEventListener('click', () => {
            p.descripcion.classList.add('entera');
            verMas.hidden = true;
            p.botones.querySelector('button').focus({ preventScroll: true });
        });
        p.vitrina.append(p.mazo = crearMazo([]));
        $('.ficha-volver').addEventListener('click', volver);

        p.poner = l => {
            p.lista = l;
            const primeras = obrasDe(l.primeras);
            p.titulo.textContent = l.titulo;
            tenir(p.vitrina, primeras);
            ponerMazo(p.mazo, primeras, { numerada: l.numerada, tamanos: TAMANOS_MAZO_GRANDE });
            // Quién la hizo: lleva a sus otras listas públicas
            const de = $('.lista-de');
            const autor = crear(l.frozen ? 'span' : 'a', 'lista-autor');
            if (!l.frozen) autor.href = hashExplorar({ de: l.autor });
            const sello = crear('span', l.frozen ? 'sello-frozen' : 'avatar-inicial');
            if (l.frozen) sello.innerHTML = icono('copo', 13);
            else sello.dataset.inicial = ([...l.autor][0] || '?').toUpperCase();
            autor.append(sello, crear('span', null, l.autor));
            de.replaceChildren(autor, crear('span', null, cuantasObras(l.cuantas)));
            if (l.oculta) de.append(selloDePrivacidad(false, 'Oculta por revisión: solo la ves tú'));
            else if (l.publica === false) de.append(selloDePrivacidad(false));
            p.descripcion.textContent = l.descripcion;
            p.descripcion.parentNode.hidden = !l.descripcion;
            p.medirDescripcion();
            $('.lista-dueno').replaceChildren(...(l.mia ? [enlace('boton-secundario', 'Editar', hashEditar(l.id), 'lapiz')] : []));
            p.ponerBotones();
            const entera = Boolean(l.obras);
            if (entera){
                const visibles = l.obras.filter(x => Catalogo.obra(x.obra));      // alguna pudo salir del catálogo
                p.ids = visibles.map(x => x.obra);
                p.obras.classList.toggle('sin-numerar', !l.numerada);
                p.obras.replaceChildren(...visibles.map((x, i) => filaObra(x, i, l)));
                ponerOtras(l);
            } else p.obras.replaceChildren(...Array.from({ length: Math.min(l.cuantas || 5, 6) }, () => crear('li', 'fila fila-fantasma')));
            mas.hidden = !entera;
            p.ponerLeidas();
            ponerTitulo();
        };
        p.ponerBotones = () => {
            const l = p.lista;
            // Con el aviso de recién guardada, el botón que resalta es el suyo
            const nodos = [boton(p.recien ? 'boton-secundario' : 'boton-principal', 'Compartir', () => compartir(l), 'compartir')];
            if (!l.frozen && !l.mia) nodos.push(botonGusto(p));
            else if (l.gustos){
                const s = crear('span', 'lista-gustos');
                s.innerHTML = icono('corazon', 16);
                s.append(crear('span', 'solo-lectores', 'Me gusta: '), formatoNumero.format(l.gustos));
                nodos.push(s);
            }
            p.botones.replaceChildren(...nodos);
        };
        // Cuántas leíste y, de una vez, guardar las que te faltan
        p.ponerLeidas = () => {
            const l = p.lista;
            if (!l || !l.obras || !p.ids.length){ p.leidas.replaceChildren(); return; }
            const conFoco = p.leidas.contains(document.activeElement);
            const tengo = p.ids.map(x => Biblioteca.obtener(x));
            const total = p.ids.length;
            const leidas = tengo.filter(e => e && e.estado === 'leido').length;
            const faltan = p.ids.filter((x, i) => !tengo[i]);
            const otras = total - leidas - faltan.length;        // en tu biblioteca, pero sin leer
            const nodos = [];
            if (faltan.length < total){
                const dice = leidas === total ? '¡Las leíste todas!'
                    : !leidas ? (faltan.length ? `Tienes ${otras} de ${total} en tu biblioteca` : 'Ya las tienes todas en tu biblioteca')
                    : `Leíste ${leidas} de ${total}` + (!otras ? '' : !faltan.length ? ' y las demás ya están en tu biblioteca' : ` y tienes ${otras === 1 ? 'otra' : `otras ${otras}`} en tu biblioteca`);
                const barra = crear('span', 'avance');
                [leidas, otras].forEach(n => {
                    const parte = crear('span');
                    parte.style.width = `${n / total * 100}%`;
                    barra.append(parte);
                });
                nodos.push(crear('p', null, dice), barra);
            }
            if (faltan.length) nodos.push(boton('enlace-lista', faltan.length === total ? 'Guardar todas en «Por leer»' : faltan.length === 1 ? 'Guardar la que falta en «Por leer»' : `Guardar las otras ${faltan.length} en «Por leer»`, () => {
                Biblioteca.importarLista(faltan.map(x => ({ id: x, estado: 'por-leer' })));
                avisar(`Guardaste ${cuantasObras(faltan.length)} en «Por leer».`, { alTocar: () => { Biblioteca.quitarVarias(faltan); return 'Listo: ya no están en tu biblioteca.'; } });
            }, 'guardar'));
            p.leidas.replaceChildren(...nodos);
            if (conFoco) p.botones.querySelector('button').focus({ preventScroll: true });      // el botón que tocaste ya no está
        };
        const ponerOtras = l => {
            const nodos = [boton('boton-secundario', l.mia ? 'Duplicar' : 'Hacer mi versión', () => empezarCon({ numerada: l.numerada, obras: l.obras.map(x => ({ obra: x.obra })) }), 'mas')];
            if (l.ver) nodos.push(enlace('boton-secundario', 'Ver más así', l.ver, 'buscar'));
            else nodos.unshift(boton('boton-secundario', 'Imagen para historias', () => verHistoria(l), 'historia'));
            $('.lista-otras').replaceChildren(...nodos);
            // Lo que casi nunca hace falta va aparte, junto a la fecha
            const fecha = $('.lista-fecha');
            fecha.replaceChildren(crear('span', null, l.cambiada ? `Actualizada el ${formatoFecha.format(new Date(l.cambiada))}` : 'Cambia sola con los datos del catálogo.'));
            if (l.mia) fecha.append(boton('enlace-lista', 'Cambiar enlace', () => cambiarEnlace(l)));
            else if (!l.frozen) fecha.append(boton('enlace-lista', 'Reportar', () => reportar(l)));
        };
        p.noEsta = () => {
            const conFoco = document.activeElement === p.titulo;
            const panel = panelVacio({ titulo: '', texto: 'Puede que su autor la haya borrado o le haya cambiado el enlace. Pídele el nuevo o mira otras.',
                acciones: [enlace('boton-principal', 'Ver las listas', '#listas')] });
            p.titulo.textContent = 'Esta lista ya no está';
            panel.querySelector('h3').replaceWith(p.titulo);
            p.el.querySelector('.lista-cuerpo').replaceWith(panel);
            if (conFoco) p.titulo.focus({ preventScroll: true });
            ponerTitulo();
        };
        p.fallo = () => {
            if (p.lista && p.lista.obras) return;
            p.obras.replaceChildren();
            const li = crear('li', 'estado-lista');
            li.append(crear('strong', null, 'No se pudo cargar la lista.'), 'Revisa tu conexión y vuelve a intentarlo.', crear('br'), boton('boton-secundario', 'Reintentar', () => p.cargar()));
            p.obras.append(li);
        };
        p.cargar = () => cargarLista(id).then(l => {
            if (pagina !== p) return;
            if (l) p.poner(l);
            else p.noEsta();
        }, () => { if (pagina === p) p.fallo(); });

        p.recien = recien;
        p.acomodar();
        const sabida = conocidas.get(id);
        // Si no viene viajando desde su tarjeta, el mazo se abre aquí
        if (document.documentElement.dataset.viaja == null) p.el.classList.add('se-abre');
        if (sabida) p.poner(sabida);
        else {
            p.titulo.textContent = 'Cargando…';
            p.el.classList.add('llegando-lista');
            p.obras.replaceChildren(...Array.from({ length: 5 }, () => crear('li', 'fila fila-fantasma')));
        }
        if (!sabida || !sabida.obras || !(sabida.frozen || Date.now() - sabida.cuando < AL_DIA)) p.cargar().then(() => p.el.classList.remove('llegando-lista'));
        if (recien) ponerRecien(p, $('.lista-recien'));
        return p.el;
    }

    // Una obra de la lista: las tres primeras de un top van más grandes
    function filaObra({ obra, nota }, i, l){
        const o = Catalogo.obra(obra);
        const puesto = l.numerada ? i + 1 : 0;
        const li = crear('li', 'fila' + (puesto && puesto < 4 ? ` podio podio-${puesto}` : '') + (nota ? ' con-nota' : ''));
        li.style.setProperty('--i', Math.min(i, 9));
        li.style.setProperty('--tinte', (o.color || '#2d5d8f') + '4d');
        if (puesto) li.append(crear('span', 'fila-puesto', puesto));
        const portada = crear('span', 'fila-portada');
        colorDePlaca(portada, o);
        portada.append(imagenPortada(o, puesto === 1 ? '(max-width: 768px) 92px, 118px' : '(max-width: 768px) 64px, 84px'));
        const texto = crear('div', 'fila-texto');
        const a = crear('a', 'fila-enlace', o.titulo);
        a.href = `${hashLista(l.id)}&obra=${encodeURIComponent(o.id)}`;
        a.dataset.obra = o.id;
        texto.append(a, crear('span', 'fila-datos', [Catalogo.TIPOS[o.tipo], (o.inicio || '').slice(0, 4), Catalogo.dosGeneros(o).replace(/ /g, '\u00a0')].filter(Boolean).join(' · ')));
        const lado = crear('div', 'fila-lado');
        if (puntaje(o) != null){
            const p = crear('span', 'para-ti-puntaje');
            p.append(crear('span', 'solo-lectores', 'Puntaje '), textoPuntaje(puntaje(o)));
            lado.append(p);
        }
        lado.append(Catalogo.botonGuardar(o));
        li.append(portada, texto, ...(nota ? [crear('p', 'fila-nota', nota)] : []), lado);
        return li;
    }

    function botonGusto(p){
        const b = crear('button', 'boton-secundario boton-gusto');
        b.type = 'button';
        const pintar = () => {
            const l = p.lista;
            b.setAttribute('aria-pressed', String(Boolean(l.megusta)));
            b.innerHTML = icono('corazon');
            if (l.gustos) b.append(crear('span', 'solo-lectores', 'Me gusta: '));
            b.append(crear('span', null, l.gustos ? formatoNumero.format(l.gustos) : 'Me gusta'));
        };
        pintar();
        b.addEventListener('click', async () => {
            const l = p.lista;
            if (!Cuenta.usuario()){
                Cuenta.entrar({ titulo: 'Entra para darle me gusta', texto: 'Con tu cuenta, las listas que te gustan quedan guardadas en «Mis listas». Es gratis.' });
                return;
            }
            const antes = { megusta: Boolean(l.megusta), gustos: l.gustos || 0 };
            const poner = cambios => { Object.assign(l, cambios); anotar({ id: l.id, ...cambios }); if (p.lista === l) pintar(); };
            poner({ megusta: !antes.megusta, gustos: Math.max(0, antes.gustos + (antes.megusta ? -1 : 1)) });
            if (l.megusta && !menosMovimiento.matches) b.querySelector('svg').animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.25)', offset: .55 }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2, .8, .2, 1)' });
            try {
                const gustos = await Cuenta.pedir('gustar_lista', { codigo: l.id, gusta: l.megusta });
                if (Number.isInteger(gustos)) poner({ gustos });
                mias.cuando = 0;
            } catch (error){
                poner(antes);
                avisar('No se guardó tu «Me gusta». Revisa tu conexión.');
            }
        });
        return b;
    }

    // Recién guardada: el enlace, listo para mandar
    function ponerRecien(p, el){
        const l = conocidas.get(p.id);
        if (!l) return;
        const url = enlaceLista(l);
        const campo = crear('input', 'campo-enlace');
        Object.assign(campo, { type: 'text', readOnly: true, value: url });
        campo.setAttribute('aria-label', 'Enlace de tu lista');
        campo.addEventListener('focus', () => campo.select());
        const fila = crear('div', 'recien-fila');
        const copia = boton('boton-principal', 'Copiar', async () => {
            if (await copiar(url, 'Enlace copiado.')) copia.lastElementChild.textContent = 'Copiado';
        }, 'enlace');
        copia.lastElementChild.append(crear('span', 'solo-celular', ' enlace'));       // ahí no se ve el campo: no cabe
        fila.append(campo, copia, boton('boton-secundario', 'Imagen', () => verHistoria(l), 'historia'));
        const texto = crear('div', 'recien-texto');
        texto.append(crear('strong', null, l.publica ? '¡Tu lista ya está publicada!' : 'Tu lista privada está guardada'),
            crear('p', null, l.publica ? 'Ya sale en Listas. También la puedes mandar con su enlace.' : 'No sale en ninguna parte: solo la abre quien tenga el enlace.'));
        const cerrar = boton('boton-icono recien-cerrar', '', () => {
            el.hidden = true;
            p.recien = false;
            p.ponerBotones();
            p.botones.querySelector('button').focus({ preventScroll: true });
        }, 'cerrar');
        cerrar.setAttribute('aria-label', 'Cerrar este aviso');
        el.replaceChildren(texto, fila, cerrar);
        el.hidden = false;
    }

    async function cambiarEnlace(l){
        const si = await preguntar('¿Cambiar el enlace?', 'La lista queda igual, con un enlace nuevo. El de ahora deja de servir para quienes lo tengan.', [
            { texto: 'Cambiarlo', valor: true, clase: 'boton-principal' }, { texto: 'Dejarlo así', valor: null }
        ]);
        if (!si) return;
        try {
            const id = await Cuenta.pedir('cambiar_enlace_lista', { codigo: l.id });
            conocidas.delete(l.id);
            anotar({ ...l, id });
            mias.cuando = publicas.cuando = 0;
            Frozen.navegar(hashLista(id), { reemplazar: true, estado: history.state, directo: true });
            copiar(enlaceLista({ ...l, id }), 'Enlace nuevo copiado. El de antes ya no abre la lista.');
        } catch (error){
            avisar('No se pudo cambiar el enlace. Inténtalo otra vez.');
        }
    }

    function reportar(l){
        if (!Cuenta.usuario()){
            Cuenta.entrar({ titulo: 'Entra para reportar', texto: 'Pedimos la cuenta para que nadie reporte dos veces la misma lista. Quien la hizo no sabrá que fuiste tú.' });
            return;
        }
        const formulario = plantilla(`
            <form class="reportar">
                <p>Quien la hizo no sabrá que fuiste tú.</p>
                <fieldset>
                    <legend class="solo-lectores">¿Qué tiene de malo?</legend>
                    <label class="elegir"><input type="radio" name="motivo" value="ofensiva" required><span>Es ofensiva o acosa a alguien</span></label>
                    <label class="elegir"><input type="radio" name="motivo" value="spam"><span>Es spam o publicidad</span></label>
                    <label class="elegir"><input type="radio" name="motivo" value="mas18"><span>Tiene contenido sexual</span></label>
                    <label class="elegir"><input type="radio" name="motivo" value="otra"><span>Otra cosa</span></label>
                </fieldset>
                <div class="ventana-botones"><button class="boton-principal" type="submit">Reportar</button></div>
            </form>`);
        const d = abrirVentana('Reportar esta lista', formulario);
        formulario.addEventListener('submit', async e => {
            e.preventDefault();
            const motivo = new FormData(formulario).get('motivo');
            formulario.querySelector('button').disabled = true;
            try {
                await Cuenta.pedir('reportar_lista', { codigo: l.id, motivo });
                d.close();
                avisar('Gracias: la vamos a revisar.');
            } catch (error){
                d.close();
                avisar('No se pudo enviar el reporte. Inténtalo otra vez.');
            }
        });
    }

    // ---------- Lo que escribe la gente ----------
    // Lo mismo que revisa la base (texto_sano): sin caracteres invisibles ni enlaces. Aquí se limpia lo que se
    // puede y se explica lo demás. Devuelve { texto } o { falta: 'por qué no' }
    const INVISIBLES = /[\u0001-\u0008\u000B-\u001F\u007F-\u009F\u200B\u200C\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/g;
    const UN_ENLACE = /(https?:\S*|www\.\S*|[\p{L}\p{N}_.+-]+@[\p{L}\p{N}-]+\.\p{L}{2,})|(?:^|[^\p{L}\p{N}_])([\p{L}\p{N}-]{2,}\.(?:com|net|org|info|io|gg|me|tv|xyz|link|shop|store|ru|cc|co|ly|app|site|online|top|club))(?![\p{L}\p{N}_])/iu;
    function revisarTexto(valor, { min = 0, max, que, renglones = false }){
        let texto = String(valor || '').normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(INVISIBLES, '').replace(/(\p{M})\p{M}{2,}/gu, '$1');
        texto = renglones ? texto.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n') : texto.replace(/\s+/g, ' ');
        texto = texto.trim();
        if ([...texto].length < min) return { texto, falta: texto ? `${que} es muy corto: al menos ${min} letras.` : `Falta ${que.toLowerCase()}.` };
        if ([...texto].length > max) return { texto, falta: `${que} es muy largo: hasta ${max} letras.` };
        const [, suelto, sitio] = texto.match(UN_ENLACE) || [];
        if (suelto || sitio) return { texto, falta: `«${(suelto || sitio).slice(0, 40)}» parece un enlace, y en las listas no se pueden poner. Quítalo o sepáralo con un espacio.` };
        return { texto };
    }

    // ---------- Lo que llevas sin guardar (queda en este navegador) ----------
    const VACIA = { titulo: '', descripcion: '', publica: true, numerada: true, obras: [] };
    const estaVacia = d => !d.titulo && !d.descripcion && !d.obras.length;
    function ordenarDatos(d){
        const vistas = new Set();
        return {
            titulo: String((d && d.titulo) || '').slice(0, 200),
            descripcion: String((d && d.descripcion) || '').slice(0, 1000),
            publica: !d || d.publica !== false,
            numerada: !d || d.numerada !== false,
            obras: (d && Array.isArray(d.obras) ? d.obras : [])
                .filter(x => x && typeof x.obra === 'string' && !vistas.has(x.obra) && vistas.add(x.obra)).slice(0, MAX_OBRAS)
                .map(x => ({ obra: x.obra, ...(x.nota ? { nota: String(x.nota).slice(0, 400) } : {}) }))
        };
    }
    function leerBorradores(){
        try {
            const todos = JSON.parse(localStorage.getItem(CLAVE_BORRADORES)) || {};
            return Object.fromEntries(Object.entries(todos).filter(([, d]) => d && typeof d === 'object').map(([id, d]) => [id, ordenarDatos(d)]));
        } catch (error){ return {}; }
    }
    function guardarBorrador(id, datos){
        try {
            const todos = leerBorradores();
            if (datos) todos[id] = datos;
            else delete todos[id];
            if (Object.keys(todos).length) localStorage.setItem(CLAVE_BORRADORES, JSON.stringify(todos));
            else localStorage.removeItem(CLAVE_BORRADORES);
            return true;
        } catch (error){ return false; }
    }

    // Empezar una con algo puesto (una obra, un título o las obras de otra lista). Si tenías una a medias, pregunta
    async function empezarCon(datos){
        const aMedias = borradorNuevo();
        if (aMedias){
            const respuesta = await preguntar('Tienes una lista sin terminar', aMedias.titulo ? `«${aMedias.titulo}», con ${cuantasObras(aMedias.cuantas)}. Si empiezas otra, esa se borra.` : `Lleva ${cuantasObras(aMedias.cuantas)}. Si empiezas otra, esa se borra.`, [
                { texto: 'Seguir con la que tengo', valor: 'seguir', clase: 'boton-principal' }, { texto: 'Empezar otra', valor: 'otra' }
            ]);
            if (!respuesta) return;
            if (respuesta === 'seguir'){ entrar(hashEditar('nueva')); return; }
        }
        guardarBorrador('nueva', ordenarDatos({ ...VACIA, ...datos }));
        entrar(hashEditar('nueva'));
    }

    // ---------- Hacer o cambiar una lista ----------
    const PARA_GUARDAR = { titulo: 'Entra para guardar tu lista', texto: 'Tu lista queda en tu cuenta para compartirla y cambiarla cuando quieras. Es gratis, y nadie ve tu correo ni tu nombre de Google o Discord.' };
    let editor = null;
    function abrirEditor(id){
        const e = editor = { id, datos: null, filas: new Map(), guardando: false };
        const nueva = id === 'nueva';
        e.el = plantilla(`
            <div class="editor">
                <div class="ficha-barra">
                    <button class="boton-secundario ficha-volver" type="button">${icono('atras')}<span>Volver</span></button>
                    <p class="editor-estado solo-celular" role="status"></p>
                </div>
                <h2 class="solo-lectores" tabindex="-1">${nueva ? 'Nueva lista' : 'Editar lista'}</h2>
                <form class="editor-cuerpo" novalidate>
                    <div class="editor-principal">
                        <div class="lista-caja editor-caja">
                            <div class="editor-muestra">
                                <div class="lista-vitrina"></div>
                                <p class="editor-bolsillo" aria-hidden="true"><strong></strong><span></span></p>
                            </div>
                            <div class="editor-campos">
                                <div class="campo">
                                    <label for="tituloLista">Título</label>
                                    <input type="text" id="tituloLista" maxlength="80" placeholder="Mi top 10 de manhwa" autocomplete="off" aria-describedby="faltaTitulo">
                                    <p class="campo-falta" id="faltaTitulo" hidden></p>
                                </div>
                                <div class="campo">
                                    <label for="descripcionLista">De qué va <span>(opcional)</span></label>
                                    <textarea id="descripcionLista" rows="2" maxlength="400" placeholder="Por qué estas obras y para quién son" aria-describedby="faltaDescripcion"></textarea>
                                    <p class="campo-falta" id="faltaDescripcion" hidden></p>
                                </div>
                                <fieldset class="quienes">
                                    <legend>Quién puede verla</legend>
                                    <label class="quien"><input type="radio" name="publica" value="si"><span class="quien-caja">${icono('mundo', 20)}<span><strong>Pública</strong><small>Sale en Listas y la ve cualquiera.</small></span></span></label>
                                    <label class="quien"><input type="radio" name="publica" value="no"><span class="quien-caja">${icono('candado', 20)}<span><strong>Privada</strong><small>Solo la abre quien tenga el enlace.</small></span></span></label>
                                </fieldset>
                                <label class="interruptor"><input type="checkbox" role="switch" id="numeradaLista"><span class="interruptor-riel"></span><span><strong>Es un top</strong><small>Con números: la primera es tu favorita.</small></span></label>
                            </div>
                        </div>
                        <div class="fila-titulo editor-obras"><h3>Obras <span class="cuenta"></span></h3></div>
                        <p class="campo-falta" id="faltaObras" hidden></p>
                        <ol class="editor-filas"></ol>
                        <p class="solo-lectores" id="anuncioLista" aria-live="polite"></p>
                        <div class="caja firma" hidden></div>
                        <button class="enlace-lista editor-borrar" type="button" hidden>Borrar esta lista</button>
                    </div>
                    <div class="agregar-lugar"></div>
                    <div class="editor-barra">
                        <div>
                            <p class="editor-estado solo-pc" role="status"></p>
                            <button class="boton-secundario solo-celular" type="button" data-agregar>${icono('mas')}<span>Agregar</span></button>
                            <button class="boton-principal" type="submit"></button>
                        </div>
                    </div>
                </form>
            </div>`);
        const $ = s => e.el.querySelector(s);
        Object.assign(e, {
            formulario: $('form'), titulo: $('#tituloLista'), descripcion: $('#descripcionLista'), numerada: $('#numeradaLista'), vitrina: $('.lista-vitrina'),
            bolsillo: $('.editor-bolsillo'), cuenta: $('.editor-obras .cuenta'), lista: $('.editor-filas'), firma: $('.firma'), estados: e.el.querySelectorAll('.editor-estado'), anuncio: $('#anuncioLista'),
            guardar: $('.editor-barra .boton-principal'), borrar: $('.editor-borrar'), lugarAgregar: $('.agregar-lugar')
        });
        e.vitrina.append(e.mazo = crearMazo([], { huecos: 5, tamanos: TAMANOS_MAZO_GRANDE }));
        $('.ficha-volver').addEventListener('click', volver);
        e.el.classList.add('llegando-lista');
        prepararEditor(e, $);
        (async () => {
            let guardada = null;
            if (!nueva){
                await Cuenta.sabida;
                try { guardada = await cargarLista(id, { fresca: true }); }
                catch (error){
                    if (editor === e) e.el.replaceChildren(panelVacio({ titulo: 'No se pudo abrir tu lista', texto: 'Revisa tu conexión y vuelve a intentarlo.', mazo: false, acciones: [boton('boton-secundario', 'Reintentar', () => zona.replaceChildren(abrirEditor(id)))] }));
                    return;
                }
                if (editor !== e) return;
                if (!guardada || !guardada.mia){ Frozen.navegar(hashLista(id), { reemplazar: true, estado: history.state }); return; }
            }
            e.guardada = guardada ? ordenarDatos(guardada) : null;
            e.datos = leerBorradores()[id] || ordenarDatos(guardada || VACIA);
            e.el.classList.remove('llegando-lista');
            e.pintar();
            pintarFirma(e);
            if (ibaAGuardar(id)) seguirGuardando(e);
        })();
        return e.el;
    }

    function prepararEditor(e, $){
        const nueva = e.id === 'nueva';
        const falta = (cual, texto) => {
            const p = $(`#falta${cual}`);
            p.textContent = texto || '';
            p.hidden = !texto;
            const campo = cual === 'Titulo' ? e.titulo : cual === 'Descripcion' ? e.descripcion : null;
            if (campo) campo.setAttribute('aria-invalid', String(Boolean(texto)));
        };
        const sinCambios = () => e.guardada && JSON.stringify(e.guardada) === JSON.stringify(ordenarDatos(e.datos));
        let espera = 0;
        const guardarAqui = () => {
            clearTimeout(espera);
            if (e.terminada) return;             // ya se guardó en tu cuenta (o se borró): aquí no queda nada
            const limpia = sinCambios() || (nueva && estaVacia(e.datos));
            const quedo = guardarBorrador(e.id, limpia ? null : e.datos);
            const dice = limpia ? (nueva ? '' : 'Todo guardado') : quedo ? (nueva ? 'Sin publicar: queda en este navegador' : 'Tienes cambios sin guardar') : 'Este navegador no deja guardar lo que llevas';
            e.estados.forEach(p => {
                if (p.dataset.dice === dice) return;
                p.dataset.dice = dice;
                p.replaceChildren(dice);
                if (!limpia) p.append(boton('enlace-seccion', nueva ? 'Empezar de cero' : 'Descartar', descartar));
            });
        };
        const descartar = async () => {
            const si = await preguntar(nueva ? '¿Empezar de cero?' : '¿Descartar los cambios?', nueva ? 'Se borra lo que llevas de esta lista.' : 'La lista vuelve a quedar como la guardaste.', [
                { texto: nueva ? 'Borrar y empezar' : 'Descartar', valor: true, clase: 'boton-peligro' }, { texto: 'Seguir editando', valor: null }
            ]);
            if (!si) return;
            e.datos = ordenarDatos(e.guardada || VACIA);
            e.pintar();
            e.titulo.focus({ preventScroll: true });
        };
        // Debajo del mazo, la lista como se va a ver en Explorar
        e.pintarBolsillo = () => {
            const [titulo, abajo] = e.bolsillo.children;
            titulo.textContent = e.datos.titulo.trim() || 'Sin título todavía';
            titulo.classList.toggle('falta', !e.datos.titulo.trim());
            abajo.replaceChildren(...(mias.apodo ? [crear('span', null, `por ${mias.apodo}`)] : []), crear('span', null, cuantasObras(e.datos.obras.length)));
        };
        // Algo cambió: se ve en el mazo y en los botones, y queda en este navegador
        e.cambio = () => {
            const { datos } = e;
            const obras = obrasDe(datos.obras.map(x => x.obra));
            tenir(e.vitrina, obras);
            ponerMazo(e.mazo, obras, { numerada: datos.numerada, huecos: 5, tamanos: TAMANOS_MAZO_GRANDE });
            e.pintarBolsillo();
            e.cuenta.textContent = datos.obras.length || '';
            e.el.classList.toggle('sin-numerar', !datos.numerada);
            e.guardar.textContent = nueva ? (datos.publica ? 'Publicar lista' : 'Guardar lista') : 'Guardar cambios';
            e.guardar.disabled = e.guardando || Boolean(sinCambios());
            if (datos.obras.length >= (datos.publica ? MIN_PUBLICA : 1)) falta('Obras', '');
            clearTimeout(espera);
            espera = setTimeout(guardarAqui, 300);
            if (e.agregar) e.agregar.alDia();
        };
        e.pintar = () => {
            const { datos } = e;
            e.titulo.value = datos.titulo;
            e.descripcion.value = datos.descripcion;
            e.formulario.elements.publica.value = datos.publica ? 'si' : 'no';
            e.numerada.checked = datos.numerada;
            e.borrar.hidden = nueva;
            ['Titulo', 'Descripcion', 'Obras'].forEach(cual => falta(cual, ''));
            estirar(e.descripcion);
            pintarFilas(e);
            if (!esCelular.matches) e.agregar.pintar();
            e.cambio();
            guardarAqui();
        };
        e.titulo.addEventListener('input', () => { e.datos.titulo = e.titulo.value; falta('Titulo', ''); e.cambio(); });
        e.descripcion.addEventListener('input', () => { e.datos.descripcion = e.descripcion.value; falta('Descripcion', ''); estirar(e.descripcion); e.cambio(); });
        e.titulo.addEventListener('keydown', ev => { if (ev.key === 'Enter') ev.preventDefault(); });      // Enter en el título no publica
        e.numerada.addEventListener('change', () => { e.datos.numerada = e.numerada.checked; e.cambio(); });
        e.formulario.addEventListener('change', ev => { if (ev.target.name === 'publica'){ e.datos.publica = ev.target.value === 'si'; e.cambio(); } });
        e.formulario.addEventListener('submit', ev => { ev.preventDefault(); guardarLista(e); });
        e.borrar.addEventListener('click', () => borrarLista(e));
        e.el.querySelectorAll('[data-agregar]').forEach(b => b.addEventListener('click', () => e.agregar.abrir()));
        e.vitrina.addEventListener('click', () => e.agregar.abrir());
        // Devuelve los datos limpios, o null si algo falta: lo dice al lado y lleva allá
        e.revisar = () => {
            const { datos } = e;
            const titulo = revisarTexto(datos.titulo, { min: 3, max: 80, que: 'El título' });
            const descripcion = revisarTexto(datos.descripcion, { max: 400, que: 'La descripción', renglones: true });
            falta('Titulo', titulo.falta);
            falta('Descripcion', descripcion.falta);
            let primero = titulo.falta ? e.titulo : descripcion.falta ? e.descripcion : null;
            const obras = datos.obras.map(x => {
                if (!x.nota) return { obra: x.obra };
                const nota = revisarTexto(x.nota, { max: 240, que: 'La nota' });
                const fila = e.filas.get(x.obra);
                if (fila) fila.faltaNota(nota.falta);
                if (nota.falta && !primero && fila) primero = fila.nota;
                return nota.texto ? { obra: x.obra, nota: nota.texto } : { obra: x.obra };
            });
            const pocas = !obras.length ? 'Agrega al menos una obra.' : datos.publica && obras.length < MIN_PUBLICA ? `Para publicarla necesita al menos ${MIN_PUBLICA} obras. También puedes dejarla privada.` : '';
            falta('Obras', pocas);
            const faltanObras = pocas && !primero;
            if (faltanObras) primero = esCelular.matches ? $('.editor-barra [data-agregar]') : e.agregar.buscar;
            if (primero){
                primero.focus({ preventScroll: true });
                (faltanObras ? $('#faltaObras') : primero).scrollIntoView({ block: 'center', behavior: menosMovimiento.matches ? 'auto' : 'smooth' });
                return null;
            }
            return { titulo: titulo.texto, descripcion: descripcion.texto, publica: datos.publica, numerada: datos.numerada, obras };
        };
        prepararAgregar(e);
        prepararArrastre(e);
    }
    // El campo crece con el texto (donde listas.css no puede solo)
    const CRECEN_SOLOS = window.CSS && CSS.supports('field-sizing', 'content');
    function estirar(campo){
        if (CRECEN_SOLOS || !campo.isConnected) return;
        campo.style.height = 'auto';
        campo.style.height = `${campo.scrollHeight + 2}px`;
    }

    // ---------- Las obras de la lista que estás armando ----------
    // Se mueven arrastrando, con las flechas del teclado o escogiendo el puesto. Cada fila se reusa: así no se
    // pierde el cursor ni parpadean las portadas
    function filaEditar(e, id){
        const o = Catalogo.obra(id);
        const nombre = o ? o.titulo : id;
        const li = plantilla(`
            <li class="fila-editar">
                <button class="fila-asa" type="button">${icono('asa', 20)}</button>
                <div class="fila-numero"><span aria-hidden="true"></span><select></select></div>
                <span class="fila-portada"></span>
                <div class="fila-texto">
                    <strong></strong>
                    <span class="fila-datos"></span>
                    <button class="enlace-lista fila-poner-nota" type="button">${icono('mas')}<span>Agregar una nota</span></button>
                </div>
                <div class="fila-campo-nota" hidden>
                    <textarea rows="1" maxlength="240" placeholder="Por qué está aquí"></textarea>
                    <p class="campo-falta" hidden></p>
                </div>
                <button class="fila-quitar" type="button">${icono('cerrar')}</button>
            </li>`);
        const $ = s => li.querySelector(s);
        const fila = { id, li, numero: $('.fila-numero span'), puesto: $('select'), nota: $('textarea'), ponerNota: $('.fila-poner-nota'), asa: $('.fila-asa') };
        li.dataset.obra = id;
        $('strong').textContent = nombre;
        if (o){
            const portada = $('.fila-portada');
            colorDePlaca(portada, o);
            portada.append(imagenPortada(o, '56px'));
            $('.fila-datos').textContent = [Catalogo.TIPOS[o.tipo], (o.inicio || '').slice(0, 4), puntaje(o) != null ? textoPuntaje(puntaje(o)) : ''].filter(Boolean).join(' · ');
        } else $('.fila-datos').textContent = 'Ya no está en el catálogo: no se verá en la lista.';
        $('.fila-quitar').setAttribute('aria-label', `Quitar ${nombre}`);
        fila.asa.setAttribute('aria-label', `Mover ${nombre}: arrástrala o usa las flechas`);
        fila.puesto.setAttribute('aria-label', `Puesto de ${nombre}`);
        fila.nota.setAttribute('aria-label', `Nota de ${nombre}`);
        fila.faltaNota = texto => { const p = $('.campo-falta'); p.textContent = texto || ''; p.hidden = !texto; fila.nota.setAttribute('aria-invalid', String(Boolean(texto))); };
        const mostrarNota = si => {
            $('.fila-campo-nota').hidden = !si;
            fila.ponerNota.hidden = si;
            li.classList.toggle('con-nota', si);
        };
        fila.poner = (x, i, cuantas) => {
            fila.numero.textContent = i + 1;
            fila.i = i;
            fila.cuantas = cuantas;
            fila.puesto.replaceChildren(new Option(i + 1, i, true, true));       // las demás, al abrirla
            if (document.activeElement !== fila.nota) fila.nota.value = x.nota || '';
            mostrarNota(Boolean(x.nota || fila.abierta));
        };
        const llenar = () => { if (fila.puesto.options.length < fila.cuantas) fila.puesto.replaceChildren(...Array.from({ length: fila.cuantas }, (_, i) => new Option(i + 1, i, i === fila.i, i === fila.i))); };
        ['pointerdown', 'focus'].forEach(gesto => fila.puesto.addEventListener(gesto, llenar));
        fila.puesto.addEventListener('change', () => { moverObra(e, fila.i, Number(fila.puesto.value)); fila.puesto.focus({ preventScroll: true }); });
        fila.ponerNota.addEventListener('click', () => {
            fila.abierta = true;
            mostrarNota(true);
            fila.nota.focus();
        });
        const suya = () => e.datos.obras.find(x => x.obra === id);
        fila.nota.addEventListener('input', () => {
            const x = suya();
            if (!x) return;
            if (fila.nota.value) x.nota = fila.nota.value;
            else delete x.nota;
            fila.faltaNota('');
            estirar(fila.nota);
            e.cambio();
        });
        fila.nota.addEventListener('blur', () => {
            const x = suya();
            if (fila.nota.value.trim() || !x) return;
            fila.abierta = false;
            delete x.nota;
            fila.nota.value = '';
            mostrarNota(false);
        });
        $('.fila-quitar').addEventListener('click', () => quitarObra(e, id));
        fila.asa.addEventListener('keydown', ev => {
            const paso = { ArrowUp: -1, ArrowDown: 1 }[ev.key];
            if (!paso) return;
            ev.preventDefault();
            moverObra(e, fila.i, fila.i + paso);
            fila.asa.focus({ preventScroll: true });
            fila.li.scrollIntoView({ block: 'nearest' });
        });
        return fila;
    }
    function pintarFilas(e){
        const { obras } = e.datos;
        const siguen = new Set(obras.map(x => x.obra));
        e.filas.forEach((fila, id) => { if (!siguen.has(id)){ fila.li.remove(); e.filas.delete(id); } });
        obras.forEach((x, i) => {
            if (!e.filas.has(x.obra)) e.filas.set(x.obra, filaEditar(e, x.obra));
            const fila = e.filas.get(x.obra);
            fila.poner(x, i, obras.length);
            if (e.lista.children[i] !== fila.li) e.lista.insertBefore(fila.li, e.lista.children[i] || null);
            if (x.nota) estirar(fila.nota);
        });
        if (!obras.length && !e.lista.children.length){
            const li = crear('li', 'editor-vacia');
            li.append(crear('p', null, 'Todavía no hay obras. Búscalas por nombre o tómalas de tu biblioteca.'));
            e.lista.append(li);
        } else if (obras.length) e.lista.querySelectorAll('.editor-vacia').forEach(li => li.remove());
    }
    // Las filas que cambian de lugar se deslizan desde donde estaban
    function conDeslice(e, hacer){
        const antes = new Map([...e.lista.children].map(li => [li, li.getBoundingClientRect().top]));
        hacer();
        if (menosMovimiento.matches) return;
        antes.forEach((top, li) => {
            if (!li.isConnected) return;
            const corrida = top - li.getBoundingClientRect().top;
            if (corrida) li.animate([{ transform: `translateY(${corrida}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
        });
    }
    function moverObra(e, desde, hasta, { deslizar = true } = {}){
        const { obras } = e.datos;
        const a = Math.max(0, Math.min(obras.length - 1, hasta));
        if (a === desde) return;
        const hacer = () => { obras.splice(a, 0, ...obras.splice(desde, 1)); pintarFilas(e); };
        if (deslizar) conDeslice(e, hacer);
        else hacer();
        e.cambio();
        const o = Catalogo.obra(obras[a].obra);
        e.anuncio.textContent = `${o ? o.titulo : 'La obra'}: puesto ${a + 1} de ${obras.length}.`;
    }
    function quitarObra(e, id){
        const i = e.datos.obras.findIndex(x => x.obra === id);
        if (i < 0) return;
        const [quitada] = e.datos.obras.splice(i, 1);
        conDeslice(e, () => pintarFilas(e));
        e.cambio();
        const o = Catalogo.obra(id);
        const siguiente = e.datos.obras[Math.min(i, e.datos.obras.length - 1)];
        if (siguiente && document.activeElement === document.body) e.filas.get(siguiente.obra).li.querySelector('.fila-quitar').focus({ preventScroll: true });
        // Si llevaba una nota escrita, que no se pierda por un toque sin querer
        if (quitada.nota && !(e.agregar.hoja && e.agregar.hoja.open)) avisar(`Quitaste «${o ? o.titulo : id}» y su nota.`, { alTocar: () => {
            if (editor !== e || e.datos.obras.some(x => x.obra === id)) return 'Ya estaba otra vez en la lista.';
            e.datos.obras.splice(Math.min(i, e.datos.obras.length), 0, quitada);
            pintarFilas(e);
            e.cambio();
            return 'Listo: volvió con su nota.';
        } });
        e.anuncio.textContent = `Quitaste ${o ? o.titulo : id}. Quedan ${cuantasObras(e.datos.obras.length)}.`;
    }
    function ponerObra(e, id){
        if (e.datos.obras.some(x => x.obra === id)) return;
        if (e.datos.obras.length >= MAX_OBRAS){
            avisar(`Una lista lleva hasta ${MAX_OBRAS} obras.`);
            return;
        }
        e.datos.obras.push({ obra: id });
        pintarFilas(e);
        const { classList } = e.filas.get(id).li;
        classList.add('recien-puesta');
        setTimeout(() => classList.remove('recien-puesta'), 500);       // si después cambia de puesto, no vuelve a entrar
        e.cambio();
        e.anuncio.textContent = `Agregaste ${Catalogo.obra(id).titulo}: van ${cuantasObras(e.datos.obras.length)}.`;
    }

    // Arrastrar desde el asa: la fila sigue el dedo, las demás le abren espacio y, cerca de los bordes, la página baja
    // o sube sola. Con Esc vuelve a su lugar
    function prepararArrastre(e){
        e.lista.addEventListener('pointerdown', ev => {
            const asa = ev.target.closest('.fila-asa');
            if (!asa || ev.button !== 0 || e.arrastra) return;
            ev.preventDefault();
            asa.focus({ preventScroll: true });
            const li = asa.closest('li');
            const filas = [...e.lista.children];
            const desde = filas.indexOf(li);
            const cajas = filas.map(f => { const r = f.getBoundingClientRect(); return { arriba: r.top + scrollY, alto: r.height }; });
            const hueco = filas.length > 1 ? Math.max(0, cajas[1].arriba - cajas[0].arriba - cajas[0].alto) : 0;
            const paso = cajas[desde].alto + hueco;
            const inicio = ev.clientY + scrollY;
            let y = ev.clientY, hasta = desde, cuadro = 0;
            e.arrastra = true;
            asa.setPointerCapture(ev.pointerId);
            li.classList.add('arrastrando');
            e.lista.classList.add('acomodando');
            const mover = () => {
                const corrida = y + scrollY - inicio;
                li.style.transform = `translateY(${corrida}px)`;
                const centro = cajas[desde].arriba + corrida + cajas[desde].alto / 2;
                hasta = desde;
                cajas.forEach((c, i) => {
                    if (i < desde && centro < c.arriba + c.alto / 2) hasta = Math.min(hasta, i);
                    if (i > desde && centro > c.arriba + c.alto / 2) hasta = Math.max(hasta, i);
                });
                filas.forEach((f, i) => {
                    if (f === li) return;
                    const corre = i > desde && i <= hasta ? -paso : i < desde && i >= hasta ? paso : 0;
                    f.style.transform = corre ? `translateY(${corre}px)` : '';
                });
                li.querySelector('.fila-numero span').textContent = hasta + 1;
            };
            const rodar = () => {
                const arriba = 90 - y, abajo = y - (innerHeight - 150);
                const cuanto = arriba > 0 ? -Math.min(18, arriba / 5) : abajo > 0 ? Math.min(18, abajo / 5) : 0;
                if (cuanto){
                    window.scrollBy(0, cuanto);
                    mover();
                }
                cuadro = requestAnimationFrame(rodar);
            };
            cuadro = requestAnimationFrame(rodar);
            const alMover = m => { if (m.pointerId === ev.pointerId){ y = m.clientY; mover(); } };
            const terminar = vale => {
                cancelAnimationFrame(cuadro);
                asa.removeEventListener('pointermove', alMover);
                asa.removeEventListener('pointerup', soltar);
                asa.removeEventListener('pointercancel', cancelar);
                document.removeEventListener('keydown', alEscapar, true);
                e.arrastra = false;
                const estaba = li.getBoundingClientRect().top;
                e.lista.classList.remove('acomodando');
                filas.forEach(f => { f.style.transform = ''; });
                li.classList.remove('arrastrando');
                li.querySelector('.fila-numero span').textContent = desde + 1;
                if (vale) moverObra(e, desde, hasta, { deslizar: false });
                asa.focus({ preventScroll: true });
                const falta = estaba - li.getBoundingClientRect().top;
                if (falta && !menosMovimiento.matches) li.animate([{ transform: `translateY(${falta}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' });
            };
            const soltar = m => { if (m.pointerId === ev.pointerId) terminar(true); };
            const cancelar = m => { if (m.pointerId === ev.pointerId) terminar(false); };
            const alEscapar = k => { if (k.key === 'Escape'){ k.preventDefault(); k.stopPropagation(); terminar(false); } };
            asa.addEventListener('pointermove', alMover);
            asa.addEventListener('pointerup', soltar);
            asa.addEventListener('pointercancel', cancelar);
            document.addEventListener('keydown', alEscapar, true);
        });
    }

    // ---------- Agregar obras: buscándolas o desde tu biblioteca ----------
    // En el PC es una columna a la derecha; en el celular, una hoja que sube desde abajo
    const CUANTAS_A_ESCOGER = 40;
    const deBiblioteca = (cumple, orden) => Biblioteca.todas().filter(([id, b]) => Catalogo.obra(id) && cumple(b)).sort((a, b) => orden(b[1]) - orden(a[1])).map(([id]) => Catalogo.obra(id));
    const cuandoCambio = b => Date.parse(b.cambiada) || 0;
    const FUENTES = [
        { clave: 'favoritas', nombre: 'Favoritas', elegir: () => deBiblioteca(b => b.favorito, b => (b.nota || 0) * 1e14 + cuandoCambio(b)) },
        { clave: 'notas', nombre: 'Mejores notas', elegir: () => deBiblioteca(b => b.nota >= 7, b => b.nota * 1e14 + cuandoCambio(b)) },
        { clave: 'leidas', nombre: 'Leídas', elegir: () => deBiblioteca(b => b.estado === 'leido', cuandoCambio) },
        { clave: 'leyendo', nombre: 'Leyendo', elegir: () => deBiblioteca(b => b.estado === 'leyendo', cuandoCambio) },
        { clave: 'populares', nombre: 'Populares', elegir: () => ordenadas('populares') },
        { clave: 'valoradas', nombre: 'Mejor valoradas', elegir: () => ordenadas('valorados') }
    ];
    const yaOrdenadas = {};
    const ordenadas = orden => yaOrdenadas[orden] = yaOrdenadas[orden] || [...Catalogo.obras()].sort(Catalogo.ORDENES[orden]);
    function prepararAgregar(e){
        const el = plantilla(`
            <div class="agregar">
                <div class="panel-cabecera"><h3>Agregar obras</h3><button class="boton-icono solo-celular" type="button" aria-label="Cerrar">${icono('cerrar', 20)}</button></div>
                <div class="agregar-mandos">
                    <div class="buscador">
                        <span class="buscador-icono">${icono('buscar')}</span>
                        <label class="solo-lectores" for="buscarParaLista">Buscar una obra</label>
                        <input type="search" id="buscarParaLista" maxlength="80" placeholder="Busca por nombre" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">
                    </div>
                    <div class="agregar-fuentes" role="group" aria-label="De dónde escoger"></div>
                </div>
                <ul class="agregar-obras"></ul>
                <div class="panel-pie solo-celular"><button class="boton-principal" type="button">Listo</button></div>
            </div>`);
        const $ = s => el.querySelector(s);
        const agregar = e.agregar = { el, buscar: $('input'), hoja: null };
        const lista = $('.agregar-obras');
        const fuentes = $('.agregar-fuentes');
        const cerrarHoja = () => agregar.hoja && agregar.hoja.close();
        let fuente = null;
        const opcion = ({ o, alias }) => {
            const li = crear('li');
            const b = crear('button', 'agregar-obra');
            b.type = 'button';
            b.dataset.obra = o.id;
            const portada = crear('span', 'fila-portada');
            colorDePlaca(portada, o);
            portada.append(imagenPortada(o, '44px'));
            const texto = crear('span', 'fila-texto');
            texto.append(crear('strong', null, o.titulo), crear('span', 'fila-datos', alias || [Catalogo.TIPOS[o.tipo], (o.inicio || '').slice(0, 4), puntaje(o) != null ? textoPuntaje(puntaje(o)) : ''].filter(Boolean).join(' · ')));
            b.append(portada, texto, crear('span', 'guardar-circulo'));
            li.append(b);
            return li;
        };
        agregar.alDia = () => {
            const puestas = new Set(e.datos.obras.map(x => x.obra));
            lista.querySelectorAll('.agregar-obra').forEach(b => {
                const puesta = puestas.has(b.dataset.obra);
                if (b.getAttribute('aria-pressed') === String(puesta)) return;
                b.setAttribute('aria-pressed', String(puesta));
                b.lastElementChild.innerHTML = trazo(puesta ? ICONOS.listo : ICONOS.mas, 16, 2.4);
            });
            $('.panel-pie button').textContent = puestas.size ? `Listo: ${cuantasObras(puestas.size)}` : 'Listo';
        };
        agregar.pintar = () => {
            const q = agregar.buscar.value;
            const buscando = Boolean(Catalogo.normalizar(q));
            const conAlgo = FUENTES.map(f => ({ ...f, obras: f.elegir().slice(0, CUANTAS_A_ESCOGER) })).filter(f => f.obras.length);
            if (!conAlgo.some(f => f.clave === fuente)) fuente = conAlgo.length ? conAlgo[0].clave : null;
            fuentes.replaceChildren(...conAlgo.map(f => {
                const b = boton('chip', f.nombre, () => { fuente = f.clave; agregar.buscar.value = ''; agregar.pintar(); fuentes.querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); });
                b.setAttribute('aria-pressed', String(!buscando && f.clave === fuente));
                return b;
            }));
            const obras = buscando ? Catalogo.buscarObras(q, CUANTAS_A_ESCOGER) : (conAlgo.find(f => f.clave === fuente) || { obras: [] }).obras.map(o => ({ o }));
            const muestra = obras.map(x => x.o.id + (x.alias || '')).join(' ') || q;
            if (lista.dataset.muestra === muestra){ agregar.alDia(); return; }
            lista.dataset.muestra = muestra;
            lista.replaceChildren(...(obras.length ? obras.map(opcion) : [crear('li', 'estado-lista', `Ninguna obra del catálogo coincide con «${q.trim()}».`)]));
            lista.scrollTop = 0;
            agregar.alDia();
        };
        agregar.buscar.addEventListener('focus', Catalogo.pedirNombres);
        agregar.buscar.addEventListener('input', () => agregar.pintar());
        // Enter agrega la primera y deja listo para la siguiente
        agregar.buscar.addEventListener('keydown', ev => {
            if (ev.key !== 'Enter') return;
            ev.preventDefault();
            const primera = lista.querySelector('.agregar-obra[aria-pressed="false"]');
            if (!primera || !agregar.buscar.value.trim()) return;
            ponerObra(e, primera.dataset.obra);
            agregar.buscar.value = '';
            agregar.pintar();
        });
        lista.addEventListener('click', ev => {
            const b = ev.target.closest('.agregar-obra');
            if (!b) return;
            if (b.getAttribute('aria-pressed') === 'true') quitarObra(e, b.dataset.obra);
            else ponerObra(e, b.dataset.obra);
        });
        $('.panel-cabecera button').addEventListener('click', cerrarHoja);
        $('.panel-pie button').addEventListener('click', cerrarHoja);
        const acomodar = () => {
            if (!esCelular.matches){
                cerrarHoja();
                e.lugarAgregar.append(el);
                return;
            }
            if (!agregar.hoja){
                agregar.hoja = crear('dialog', 'hoja-filtros hoja-agregar');
                agregar.hoja.setAttribute('aria-label', 'Agregar obras');
                agregar.hoja.addEventListener('click', ev => { if (ev.target === agregar.hoja) cerrarHoja(); });
                e.el.append(agregar.hoja);
            }
            agregar.hoja.append(el);
        };
        acomodar();
        agregar.acomodar = acomodar;
        agregar.abrir = () => {
            agregar.pintar();
            if (esCelular.matches) agregar.hoja.showModal();
            else agregar.buscar.focus({ preventScroll: true });
        };
    }
    esCelular.addEventListener('change', () => {
        if (pagina) pagina.acomodar();
        if (!editor || !editor.datos) return;
        editor.agregar.acomodar();
        editor.agregar.pintar();
    });

    // ---------- Tu nombre público ----------
    // Se escoge al guardar la primera lista. Nunca se propone el de Google o Discord: puede ser el de verdad
    async function pintarFirma(e, { abierta = false, falta = '' } = {}){
        const pintar = (...nodos) => { if (editor === e){ e.firma.replaceChildren(...nodos); e.firma.hidden = !nodos.length; } };
        if (!Cuenta.usuario()){ pintar(); return; }
        try { await cargarMias(); }
        catch (error){ pintar(); return; }
        if (e.datos) e.pintarBolsillo();
        if (mias.apodo && !abierta){
            const p = crear('p', 'firma-dice', 'Firmas como ');
            p.append(crear('strong', null, mias.apodo));
            pintar(p, boton('enlace-seccion', 'Cambiar', () => pintarFirma(e, { abierta: true })));
            return;
        }
        const campo = plantilla(`
            <div class="campo">
                <label for="apodoLista">Tu nombre público</label>
                <div class="fila-campo"><input type="text" id="apodoLista" maxlength="24" placeholder="Puede ser un apodo" autocomplete="off" autocapitalize="words" spellcheck="false" aria-describedby="ayudaApodo faltaApodo"></div>
                <p class="campo-falta" id="faltaApodo"></p>
                <p class="campo-ayuda" id="ayudaApodo">Con él firmas tus listas. Es lo único tuyo que ven los demás: ni tu correo ni tu nombre de Google o Discord.</p>
            </div>`);
        const entrada = campo.querySelector('input');
        entrada.value = mias.apodo || '';
        entrada.setAttribute('aria-invalid', String(Boolean(falta)));
        campo.querySelector('.campo-falta').textContent = falta;
        entrada.addEventListener('input', () => { campo.querySelector('.campo-falta').textContent = ''; entrada.setAttribute('aria-invalid', 'false'); });
        if (mias.apodo){
            const poner = async () => { if (await guardarApodo(e)) pintarFirma(e); };
            campo.querySelector('.fila-campo').append(boton('boton-secundario', 'Cambiar', poner));
            entrada.addEventListener('keydown', ev => { if (ev.key === 'Enter'){ ev.preventDefault(); poner(); } });
        }
        pintar(campo);
        if (abierta || falta) entrada.focus();
    }
    async function guardarApodo(e){
        const entrada = e.firma.querySelector('input');
        const { texto, falta } = revisarTexto(entrada ? entrada.value : '', { min: 2, max: 24, que: 'Tu nombre público' });
        const negar = async porque => {
            await pintarFirma(e, { abierta: true, falta: porque });
            const otra = e.firma.querySelector('input');
            if (otra){ otra.value = entrada ? entrada.value : ''; otra.focus({ preventScroll: true }); otra.scrollIntoView({ block: 'center', behavior: menosMovimiento.matches ? 'auto' : 'smooth' }); }
            return false;
        };
        if (falta) return negar(texto ? falta : 'Escoge el nombre con el que vas a firmar.');
        if (/[@#/\\<>"]/.test(texto)) return negar('Usa solo letras, números y espacios.');
        if (texto === mias.apodo) return true;
        const sb = await Cuenta.cliente();
        const { error } = mias.apodo
            ? await sb.from('perfiles').update({ apodo: texto }).eq('usuario', Cuenta.usuario().id)
            : await sb.from('perfiles').insert({ apodo: texto });
        if (error) return negar(explicar(error));
        mias.apodo = texto;
        mias.cuando = publicas.cuando = 0;
        return true;
    }

    // ---------- Guardar y borrar ----------
    async function guardarLista(e){
        if (e.guardando || !e.datos) return;
        const limpia = e.revisar();
        if (!limpia) return;
        guardarBorrador(e.id, e.datos);
        if (!Cuenta.usuario()){
            guardarNav(CLAVE_SEGUIR, `${e.id} ${Date.now()}`);       // al entrar, sigue solo (con Discord, la página se vuelve a cargar)
            Cuenta.entrar(PARA_GUARDAR);
            return;
        }
        guardarNav(CLAVE_SEGUIR, null);
        e.guardando = true;
        e.guardar.disabled = true;
        e.guardar.textContent = 'Guardando…';
        try {
            await cargarMias();
            const firma = e.firma.querySelector('input');
            if ((!mias.apodo || (firma && firma.value.trim() !== mias.apodo)) && !(await guardarApodo(e))) return;
            const sb = await Cuenta.cliente();
            const consulta = e.id === 'nueva' ? sb.from('listas').insert(limpia) : sb.from('listas').update(limpia).eq('id', e.id);
            const { data, error } = await consulta.select(COLUMNAS).single();
            if (error) throw error;
            e.terminada = true;
            guardarBorrador(e.id, null);
            const l = anotar({ ...data, mia: true });
            mias.cuando = publicas.cuando = 0;
            if (editor !== e){ avisar(`«${l.titulo}» quedó guardada.`); return; }       // te fuiste a otra parte mientras tanto
            recienGuardada = e.id === 'nueva' ? l.id : null;
            if (e.id !== 'nueva') avisar('Cambios guardados.');
            // La lista queda en el lugar del editor: «Volver» regresa a donde estabas antes
            if (e.id !== 'nueva' && history.state && history.state.dentro && deDonde === 'lista ' + e.id) history.back();
            else Frozen.navegar(hashLista(l.id), { reemplazar: true, estado: history.state });
        } catch (error){
            console.warn('Frozen Project: no se pudo guardar la lista', error);
            avisar(explicar(error));
        } finally {
            e.guardando = false;
            if (editor === e) e.cambio();
        }
    }
    let recienGuardada = null;
    function ibaAGuardar(id){
        const [cual, cuando] = (leerNav(CLAVE_SEGUIR) || '').split(' ');
        return cual === id && Date.now() - cuando < DURA_SEGUIR;
    }
    // Entró a su cuenta a mitad de guardar: sigue donde iba, o pide lo que falta
    async function seguirGuardando(e){
        await Cuenta.sabida;
        if (!Cuenta.usuario() || editor !== e || !ibaAGuardar(e.id)) return;
        guardarNav(CLAVE_SEGUIR, null);
        Cuenta.cerrar();
        try { await cargarMias(); }
        catch (error){ avisar(explicar(error)); return; }
        if (editor !== e) return;
        if (mias.apodo){ guardarLista(e); return; }
        await pintarFirma(e, { abierta: true });
        e.firma.scrollIntoView({ block: 'center', behavior: menosMovimiento.matches ? 'auto' : 'smooth' });
        avisar('Falta un paso: escoge tu nombre público y guarda.');
    }
    async function borrarLista(e){
        const si = await preguntar('¿Borrar esta lista?', `«${(e.guardada || e.datos).titulo}» se borra para siempre y su enlace deja de servir.`, [
            { texto: 'Borrarla', valor: true, clase: 'boton-peligro' }, { texto: 'Dejarla', valor: null }
        ]);
        if (!si) return;
        try {
            const sb = await Cuenta.cliente();
            const { error } = await sb.from('listas').delete().eq('id', e.id);
            if (error) throw error;
            e.terminada = true;
            guardarBorrador(e.id, null);
            conocidas.delete(e.id);
            if (mias.listas) mias.listas = mias.listas.filter(l => l.id !== e.id);
            mias.cuando = publicas.cuando = 0;
            entrar('#listas?ver=mias', { reemplazar: true, estado: null });
            avisar('La lista se borró.');
        } catch (error){
            avisar('No se pudo borrar. Revisa tu conexión e inténtalo otra vez.');
        }
    }

    // ---------- «Agregar a una lista», en la ficha de una obra ----------
    async function agregarObra(id){
        await empezo;
        const o = Catalogo.obra(id);
        const lugar = crear('div', 'escoger');
        const d = abrirVentana('Agregar a una lista', crear('p', 'escoger-obra', o.titulo), lugar);
        const hacerNueva = () => { d.close(); empezarCon({ obras: [{ obra: id }] }); };
        const pie = crear('div', 'ventana-botones');
        pie.append(boton('boton-principal', 'Nueva lista con esta obra', hacerNueva, 'mas'), boton('boton-secundario', 'Ver listas que la tienen', () => { d.close(); entrar(hashExplorar({ con: id })); }));
        d.append(pie);
        const renglon = (l, alCambiar) => {
            const li = crear('li');
            const etiqueta = crear('label', 'elegir elegir-lista');
            const casilla = crear('input');
            casilla.type = 'checkbox';
            casilla.checked = l.obras.some(x => x.obra === id);
            const texto = crear('span');
            const datos = crear('small');
            const contar = () => { datos.textContent = `${cuantasObras(l.obras.length)} · ${l.sinGuardar ? 'Sin terminar' : l.publica ? 'Pública' : 'Privada'}`; };
            contar();
            texto.append(crear('strong', null, l.titulo || 'Sin título todavía'), datos);
            etiqueta.append(casilla, texto);
            casilla.addEventListener('change', async () => {
                casilla.disabled = true;
                try { l.obras = await alCambiar(casilla.checked ? [...l.obras, { obra: id }] : l.obras.filter(x => x.obra !== id)); }
                catch (error){
                    casilla.checked = !casilla.checked;
                    estado.textContent = error.lleno ? error.message : explicar(error);
                }
                casilla.disabled = false;
                contar();
            });
            li.append(etiqueta);
            return li;
        };
        const conTope = obras => { if (obras.length > MAX_OBRAS) throw Object.assign(new Error(`Esa lista ya tiene ${MAX_OBRAS} obras.`), { lleno: true }); return obras; };
        const estado = crear('p', 'campo-falta');
        estado.setAttribute('role', 'status');
        const filas = [];
        const aMedias = borradorNuevo();
        if (aMedias) filas.push(renglon({ ...aMedias, sinGuardar: true }, async obras => { guardarBorrador('nueva', { ...leerBorradores().nueva, obras: conTope(obras) }); return obras; }));
        const pintar = nota => {
            const ul = crear('ul', 'escoger-listas');
            ul.append(...filas);
            lugar.replaceChildren(...(filas.length ? [ul] : []), ...(nota ? [nota] : []), estado);
        };
        if (!Cuenta.usuario()){
            const nota = crear('p', 'campo-ayuda', '¿Ya tienes listas? ');
            nota.append(boton('enlace', 'Entra a tu cuenta', () => { d.close(); Cuenta.entrar({ titulo: 'Entra para ver tus listas', texto: PARA_GUARDAR.texto }); }), ' para agregarla a una.');
            pintar(nota);
            return;
        }
        pintar(crear('p', 'campo-ayuda', 'Cargando tus listas…'));
        try {
            await cargarMias();
            filas.push(...mias.listas.map(l => renglon({ ...l }, async obras => {
                const sb = await Cuenta.cliente();
                const { data, error } = await sb.from('listas').update({ obras: conTope(obras) }).eq('id', l.id).select(COLUMNAS).single();
                if (error) throw error;
                anotar({ ...data, mia: true });
                mias.cuando = publicas.cuando = 0;
                const borradores = leerBorradores();
                if (borradores[l.id]) guardarBorrador(l.id, { ...borradores[l.id], obras });
                return data.obras;
            })));
            pintar(filas.length ? null : crear('p', 'campo-ayuda', 'Todavía no tienes listas. Haz la primera con esta obra.'));
        } catch (error){
            pintar(crear('p', 'campo-ayuda', 'No se pudieron cargar tus listas. Revisa tu conexión.'));
        }
    }

    // ---------- Seguir la dirección ----------
    let vista = null;            // lo que se está viendo (sin contar la ficha de encima)
    let clave = '';
    let dentro = false;
    let deDonde = '';            // desde qué lista se abrió el editor
    function ponerTitulo(){
        if (!dentro || Frozen.ruta().params.get('obra')) return;
        const titulo = vista.tipo === 'lista' ? pagina.titulo.textContent : vista.tipo === 'editar' ? (vista.id === 'nueva' ? 'Nueva lista' : 'Editar lista') : vista.tipo === 'mias' ? 'Mis listas' : '';
        Frozen.cambiarTitulo(titulo === 'Cargando…' ? 'Listas' : titulo);
    }
    // Lo que ya entró no vuelve a entrar al regresar de una ficha, de una lista o de otro apartado
    const aquietar = () => [...(portal.el ? portal.el.querySelectorAll('.listas-rejilla') : []), ...(pagina ? [pagina.el] : [])].forEach(el => el.classList.add('quietas'));
    function alCambiarRuta({ seccion, params }){
        const venia = dentro;
        const conFoco = zona.contains(document.activeElement);
        dentro = seccion === 'listas';
        aquietar();
        if (!dentro) return;
        const nueva = leerVista(params);
        const antes = vista;
        const cambio = JSON.stringify(nueva) !== clave;
        if (cambio){
            const delPortal = v => Boolean(v) && (v.tipo === 'explorar' || v.tipo === 'mias');
            if (venia && delPortal(antes) && !delPortal(nueva)) portal.altura = window.scrollY;
            clave = JSON.stringify(nueva);
            vista = nueva;
            if (!delPortal(nueva)){
                deDonde = nueva.tipo === 'editar' && antes && antes.tipo === 'lista' ? 'lista ' + antes.id : '';
                pagina = editor = null;
                zona.replaceChildren(nueva.tipo === 'lista' ? abrirLista(nueva.id, { recien: recienGuardada === nueva.id }) : abrirEditor(nueva.id));
                recienGuardada = null;
                if (venia){
                    window.scrollTo(0, 0);
                    zona.querySelector('h2').focus({ preventScroll: true });
                }
            } else {
                pagina = editor = null;
                if (!portal.el) armarPortal();
                if (portal.el.parentNode !== zona) zona.replaceChildren(portal.el);
                mostrarPortal();
                // De vuelta de una lista: por donde ibas, y el foco en su tarjeta
                if (venia && !delPortal(antes)){
                    window.scrollTo(0, portal.altura);
                    const tarjeta = antes.tipo === 'lista' && tarjetaDe(antes.id);
                    (tarjeta || portal.el.querySelector('h2')).focus({ preventScroll: true });
                }
            }
        } else if (!venia && (vista.tipo === 'explorar' || vista.tipo === 'mias')) mostrarPortal();
        // El foco estaba en el título de mientras cargaba
        if (!venia && conFoco && !zona.contains(document.activeElement)) zona.querySelector('h2').focus({ preventScroll: true });
        ponerTitulo();
    }
    const tarjetaDe = id => portal.el && [...portal.el.querySelectorAll('a[data-lista]')].find(a => a.dataset.lista === id && a.offsetParent);

    // Los enlaces de aquí entran con su marca en el historial (ver entrar)
    zona.addEventListener('click', e => {
        const a = e.target.closest('a[href^="#listas"]');
        if (!a || a.dataset.obra || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (Frozen.preparando()) return;
        tocada = a.querySelector('.lista-vitrina');
        entrar(a.getAttribute('href'));
    });
    // El mazo viaja de la tarjeta a la página de la lista, y de vuelta
    let tocada = null;
    let regreso = null;
    Frozen.viajeras.lista = (momento, cambio) => {
        const deLaPagina = pagina ? pagina.vitrina : editor ? editor.vitrina : null;
        if (cambio === 'lista-cierra'){
            if (momento === 'antes'){
                regreso = pagina ? pagina.id : null;
                return deLaPagina;
            }
            const tarjeta = regreso && tarjetaDe(regreso);
            return tarjeta ? tarjeta.querySelector('.lista-vitrina') : null;
        }
        if (momento === 'despues') return deLaPagina;
        const sale = tocada || deLaPagina;
        tocada = null;
        return sale;
    };

    Biblioteca.alCambiar(() => {
        if (pagina && pagina.lista) pagina.ponerLeidas();
        if (editor && editor.datos && !esCelular.matches) editor.agregar.pintar();
    });
    // Llegaron los otros nombres de las obras: lo que se esté buscando se completa
    Catalogo.alLlegarNombres(() => {
        if (editor && editor.datos && editor.agregar.buscar.value.trim()) editor.agregar.pintar();
        else if (vista && vista.tipo === 'explorar' && portal.el && vista.q) pintarActivos();
    });
    // Entraste o saliste: lo tuyo es otro
    Cuenta.alCambiar(usuario => {
        olvidarMias();
        pintarCuentaMias();
        if (!dentro || !vista) return;
        if (vista.tipo === 'mias') pintarMias();
        else if (pagina && !(pagina.lista && pagina.lista.frozen)) pagina.cargar();
        else if (editor){
            pintarFirma(editor);
            if (usuario) seguirGuardando(editor);
        }
    });

    // La llama sitio.js cuando ya están este archivo y listas.css. Todo espera al catálogo: sin él no hay portadas
    let avisarEmpezo = null;
    const empezo = new Promise(listo => { avisarEmpezo = listo; });
    window.FrozenListas = {
        agregarObra,
        async empezar(){
            await Catalogo.listo;
            armarLasDeFrozen();
            window.addEventListener('frozen:ruta', e => alCambiarRuta(e.detail));
            if (Frozen.ruta().seccion === 'listas') alCambiarRuta(Frozen.ruta());
            avisarEmpezo();
        }
    };
})();
