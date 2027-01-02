/* ===================================
   FROZEN PROJECT: tu cuenta (opcional), tu perfil, la biblioteca en la nube y lo que listas.js y resenas.js le piden a la base
   Sin cuenta, la biblioteca vive solo en este navegador (biblioteca.js). Si entras con
   Google o Discord, también se guarda en Supabase (una base de datos gratuita) y se
   sincroniza entre tus dispositivos: al entrar, al volver a la pestaña y después de cada
   cambio. Si una obra cambió en dos lados, gana el cambio más reciente.
   Para no hacer más pesada la página, la librería de Supabase (vendor/supabase.js) y el
   botón de Google solo se descargan cuando hacen falta: al abrir "Entrar" o si ya hay una
   sesión iniciada en este navegador.
   Tu perfil es tu nombre público, con el que firmas las reseñas y las listas (se escoge al crear la cuenta), y tu
   foto, que puede salir junto a tu firma o ser solo para ti. Su ventana la trae perfil.js cuando hace falta.
   Las claves de aquí son públicas a propósito (están hechas para ir en la página): los datos
   los protegen las reglas de la base, donde cada usuario solo ve y cambia lo suyo
   (ver supabase/esquema.sql).
=================================== */
(() => {
    const SUPABASE_URL = 'https://jbujqndemyxxnxznhvqe.supabase.co';
    const SUPABASE_CLAVE = 'sb_publishable_e7wYrt7DYwAc8c7dN6A_iA_xwmqNJ-4';
    const GOOGLE_CLIENTE = '956265002134-hfmprssc6keev7o3dlp9ujmmqctpvdb9.apps.googleusercontent.com';
    const LIBRERIA = 'vendor/supabase.js?v=8816af04';   // supabase-js 2.119.2
    const GOOGLE_GSI = 'https://accounts.google.com/gsi/client';

    const CLAVE_SESION = 'frozen-project:sesion';              // ahí la guarda supabase-js
    const CLAVE_VINCULO = 'frozen-project:biblioteca:cuenta';  // cuenta con la que está sincronizada esta biblioteca
    const CLAVE_VOLVER = 'frozen-project:cuenta:volver';       // apartado al que se vuelve tras entrar con Discord
    const CLAVES_BORRADORES = ['frozen-project:listas', 'frozen-project:resenas'];      // lo que dejaste a medias (listas.js y resenas.js)
    const CLAVES_SEGUIR = ['frozen-project:listas:seguir', 'frozen-project:resenas:seguir'];   // ibas a publicar y faltaba entrar: «qué cuándo»
    const DURA_SEGUIR = 10 * 60 * 1000;
    const CLAVE_PERFIL = 'frozen-project:perfil';              // { de, apodo, foto, sale }: lo último que se supo, para pintarlo apenas abre la página
    const CLAVE_FOTO = 'frozen-project:foto:';                 // + tu id: la foto que pusiste en este navegador (ver fotoLocal)
    const TABLA = 'biblioteca';
    const COLUMNAS = 'obra,estado,favorito,capitulo,nota,borrada,agregada,cambiada';
    const POR_PAGINA = 1000;          // Supabase devuelve como mucho 1000 filas por consulta
    const LOTE = 500;                 // filas por envío
    const ESPERA_SUBIDA = 1200;       // ms: varios cambios seguidos van en un solo envío
    const CADA_CUANTO = 60 * 1000;    // al volver a la pestaña, sincroniza si pasó al menos un minuto
    const PROVEEDORES = { google: 'Google', discord: 'Discord' };

    const Biblioteca = window.FrozenBiblioteca;
    const $ = id => document.getElementById(id);
    const boton = $('botonCuenta');
    const dialogo = $('dialogoCuenta');
    if (!Biblioteca || !boton || !dialogo) return;

    let cliente = null;           // cliente de Supabase, cuando ya se cargó
    let cargando = null;          // promesa de la carga de la librería
    let usuario = null;           // usuario con sesión iniciada, o null
    let conectando = false;       // mientras se averigua si hay sesión
    let estado = 'nada';          // 'nada' | 'sincronizando' | 'listo' | 'sin-conexion' | 'error'
    let resumen = '';             // lo que pasó en la última sincronización
    let ultimaSync = 0;
    let cola = Promise.resolve(); // las idas a la nube van una detrás de otra
    let temporizador = 0;
    let googleListo = null;
    const pendientes = new Set(); // obras cambiadas aquí que faltan por subir
    const oyentes = new Set();    // a quién avisarle cuando entras o sales
    let vista = 'cuenta';         // qué enseña la ventana: 'cuenta' | 'entrando' (se mira si ya tienes perfil) | 'perfil'
    let avisarSabida = null;
    const sabida = new Promise(listo => { avisarSabida = listo; });     // ya se sabe si hay sesión

    // ---------- Pequeñas ayudas ----------
    function leerLocal(clave){ try { return localStorage.getItem(clave); } catch (e){ return null; } }
    function guardarLocal(clave, valor){
        try { if (valor === null) localStorage.removeItem(clave); else localStorage.setItem(clave, valor); } catch (e){}
    }
    function leerSesionNav(clave){ try { return sessionStorage.getItem(clave); } catch (e){ return null; } }
    function guardarSesionNav(clave, valor){
        try { if (valor === null) sessionStorage.removeItem(clave); else sessionStorage.setItem(clave, valor); } catch (e){}
    }
    function leerObjeto(clave){
        try { const o = JSON.parse(leerLocal(clave)); return o && typeof o === 'object' ? o : {}; } catch (e){ return {}; }
    }
    const enCola = tarea => (cola = cola.catch(() => {}).then(tarea));
    const sinConexion = () => navigator.onLine === false;
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

    function cargarScript(src, tiempo = 15000){
        return new Promise((resolver, rechazar) => {
            const s = document.createElement('script');
            const fallo = () => { clearTimeout(reloj); s.remove(); rechazar(new Error('No se pudo cargar ' + src)); };
            const reloj = setTimeout(fallo, tiempo);
            s.src = src;
            s.async = true;
            s.onload = () => { clearTimeout(reloj); resolver(); };
            s.onerror = fallo;
            document.head.append(s);
        });
    }

    function cargarCliente(){
        if (!cargando){
            cargando = (window.supabase ? Promise.resolve() : cargarScript(LIBRERIA)).then(() => {
                cliente = window.supabase.createClient(SUPABASE_URL, SUPABASE_CLAVE, {
                    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storageKey: CLAVE_SESION }
                });
                // supabase-js pide no llamar a sus funciones dentro de este aviso: se atiende justo después
                cliente.auth.onAuthStateChange((evento, sesion) => setTimeout(() => alCambiarSesion(evento, sesion), 0));
                return cliente;
            }).catch(error => { cargando = null; throw error; });
        }
        return cargando;
    }

    // ---------- Quién eres ----------
    // Tu nombre público y la foto que pusiste; si falta alguno, los de Google o Discord (esos solo los ves tú)
    function datosUsuario(u, tuya = u ? fotoDe(u.id) : ''){
        const m = (u && u.user_metadata) || {};
        const correo = (u && u.email) || m.email || '';
        const nombre = m.full_name || m.name || (m.custom_claims && m.custom_claims.global_name) || m.user_name || correo.split('@')[0] || 'Tu cuenta';
        const proveedor = (u && u.app_metadata && u.app_metadata.provider) || '';
        const foto = typeof m.avatar_url === 'string' ? m.avatar_url : (typeof m.picture === 'string' ? m.picture : '');
        const apodo = (u && perfilDe(u.id).apodo) || '';
        return { nombre: apodo || String(nombre).slice(0, 60), apodo, correo, proveedor: PROVEEDORES[proveedor] || proveedor, foto: tuya || (/^https:\/\//.test(foto) ? foto : '') };
    }
    // Mientras se confirma tu sesión, quien la tenía abierta: así la página ya sale con tu foto y tu nombre
    function quienVuelve(){
        const { user } = conectando ? leerObjeto(CLAVE_SESION) : {};
        return user && typeof user.id === 'string' ? user : null;
    }

    // Cada nombre público tiene siempre el mismo color, entre seis de la paleta (.tono-0 a .tono-5, en styles.css)
    const tonoDe = nombre => `tono-${[...String(nombre).toLowerCase()].reduce((h, letra) => (h * 31 + letra.codePointAt(0)) >>> 0, 7) % 6}`;
    const letraDe = nombre => ([...String(nombre).trim()][0] || '?').toUpperCase();
    const pintados = new WeakMap();        // lo que ya tiene cada uno: si no cambió nada, no parpadea
    function pintarAvatar(contenedor, { nombre, apodo, foto }){
        const antes = pintados.get(contenedor);
        if (antes && antes.nombre === nombre && antes.apodo === apodo && antes.foto === foto) return;
        pintados.set(contenedor, { nombre, apodo, foto });
        const inicial = document.createElement('span');
        inicial.className = `avatar-inicial ${apodo ? tonoDe(apodo) : ''}`.trim();
        inicial.dataset.inicial = letraDe(nombre);
        contenedor.replaceChildren(inicial);
        if (foto) contenedor.append(imagenDe(foto));
    }
    // Una foto va encima de la inicial: si no llega, queda la inicial
    function imagenDe(direccion, cuando = 'eager'){
        const img = document.createElement('img');
        img.alt = '';
        img.loading = cuando;
        img.referrerPolicy = 'no-referrer';
        img.decoding = direccion.startsWith('data:') ? 'sync' : 'async';
        img.addEventListener('error', () => img.remove());
        img.src = direccion;
        return img;
    }
    // El redondel de quien publicó algo: la foto que escogió mostrar (por su código, ver api/foto.mjs) o su inicial
    const direccionFoto = foto => /^[A-Za-z0-9]{12}$/.test(foto) ? `/foto/${foto}` : foto;
    const reportadas = new Set();          // las que reportaste: aquí ya no las ves más
    function cara(nombre, foto, clase = ''){
        const c = document.createElement('span');
        c.className = `cara ${nombre ? tonoDe(nombre) : ''} ${clase}`.replace(/ +/g, ' ').trim();
        c.setAttribute('aria-hidden', 'true');
        c.textContent = letraDe(nombre);
        if (foto && !reportadas.has(foto)){
            const direccion = direccionFoto(foto);
            const img = imagenDe(direccion, 'lazy');
            if (direccion !== foto) img.dataset.foto = foto;
            c.append(img);
        }
        return c;
    }
    async function reportarFoto(codigo){
        await pedir('reportar_foto', { cual: codigo });
        reportadas.add(codigo);
        document.querySelectorAll(`[data-foto="${codigo}"]`).forEach(img => img.remove());
    }

    // ---------- Tu perfil ----------
    // Tu nombre público y, si escogiste mostrarla, el código de tu foto (sale: los demás la ven; si la reportaron, no).
    // Viven en la base
    const SIN_PERFIL = { apodo: null, foto: null, sale: false };
    const perfil = { de: null, datos: SIN_PERFIL, pedido: null, vez: 0 };        // de: la cuenta de la que ya se sabe; vez: cuántas veces se anotó
    const oyentesPerfil = new Set();
    let fotoSuelta = null;        // { de, foto }: si el navegador no deja guardarla, mientras la página está abierta

    function perfilDe(id){
        if (perfil.de === id) return perfil.datos;
        const { de, apodo, foto, sale } = leerObjeto(CLAVE_PERFIL);
        return de === id && typeof apodo === 'string' ? { apodo, foto: foto || null, sale: Boolean(sale) } : SIN_PERFIL;
    }
    function anotarPerfil(cambios){
        const antes = perfilDe(usuario.id);
        const ahora = { ...antes, ...cambios };
        Object.assign(perfil, { de: usuario.id, datos: ahora, vez: perfil.vez + 1 });
        guardarLocal(CLAVE_PERFIL, ahora.apodo ? JSON.stringify({ de: usuario.id, ...ahora }) : null);
        if (Object.keys(ahora).every(k => ahora[k] === antes[k])) return;
        pintar();
        oyentesPerfil.forEach(fn => { try { fn(ahora); } catch (error){ console.error(error); } });
    }
    // Tu perfil, como está en la base. fresco: vuelve a preguntarlo (pudo cambiar en otro dispositivo)
    function saberPerfil({ fresco = false } = {}){
        const yo = usuario;
        if (!yo) return Promise.resolve(SIN_PERFIL);
        if (perfil.de === yo.id && !fresco) return Promise.resolve(perfil.datos);
        if (!perfil.pedido){
            const { vez } = perfil;
            const pedido = perfil.pedido = (async () => {
                const sb = await cargarCliente();
                const { data, error } = await sb.rpc('mi_perfil');
                if (error) throw error;
                if (!usuario || usuario.id !== yo.id) throw new Error('Cambió la cuenta');
                if (perfil.vez !== vez) return perfil.datos;            // lo cambiaste mientras llegaba: eso es más nuevo
                const { apodo, foto, sale } = data || SIN_PERFIL;
                const { codigo } = fotoLocal(yo.id);
                if (codigo && codigo !== foto) guardarLocal(CLAVE_FOTO + yo.id, null);      // la cambiaste o la quitaste en otro dispositivo
                anotarPerfil({ apodo, foto, sale });
                return perfil.datos;
            })().finally(() => { if (perfil.pedido === pedido) perfil.pedido = null; });
        }
        return perfil.pedido;
    }
    // Tu nombre público, o null si todavía no tienes
    const saberApodo = async como => (await saberPerfil(como)).apodo;
    // Lo deja en la base. Si no se puede, falla con el error que dio (que ya existe, que está reservado…)
    async function guardarApodo(apodo){
        const yo = usuario.id;
        const antes = await saberApodo();
        if (apodo === antes) return;
        const sb = await cargarCliente();
        let { error } = antes ? { error: null } : await sb.from('perfiles').insert({ apodo });
        // Ya tenías (también si lo acabas de poner en otro dispositivo): se cambia
        if (antes || (error && error.code === '23505' && /perfiles_pkey/.test(error.message))) ({ error } = await sb.from('perfiles').update({ apodo }).eq('usuario', yo));
        if (error) throw error;
        if (usuario && usuario.id === yo) anotarPerfil({ apodo });
    }

    // Tu foto en este navegador. Si la muestras a los demás lleva delante el código de la copia chiquita que ellos ven:
    // así se sabe si sigue siendo la misma (pudiste cambiarla en otro dispositivo). Sin código, es solo para ti
    function fotoLocal(id){
        const guardada = fotoSuelta && fotoSuelta.de === id ? fotoSuelta.foto : leerLocal(CLAVE_FOTO + id);
        const [, codigo = null, datos = ''] = /^(?:([A-Za-z0-9]{12}) )?(data:image\/(?:webp|jpeg|png);base64,.+)$/.exec(guardada || '') || [];
        return { codigo, datos };
    }
    // La que se ve en tu cuenta: la que muestras (la de aquí, que se ve mejor, o la copia) o la que es solo para ti
    function fotoDe(id){
        const { codigo, datos } = fotoLocal(id);
        const { foto } = perfilDe(id);
        return codigo === foto ? datos : foto ? direccionFoto(foto) : '';
    }
    // La deja en este navegador (o la quita, con null). codigo: el de la copia que ven los demás, si la mostraste.
    // Devuelve si quedó guardada para la próxima vez
    function dejarFoto(datos, codigo = null){
        const foto = datos && (codigo ? `${codigo} ${datos}` : datos);
        const clave = CLAVE_FOTO + usuario.id;
        guardarLocal(clave, foto);
        const quedo = (leerLocal(clave) || null) === foto;
        fotoSuelta = quedo ? null : { de: usuario.id, foto };
        anotarPerfil({ foto: codigo, sale: Boolean(codigo) });
        pintar();
        return quedo;
    }

    // La ventana del perfil (perfil.js). Devuelve true si quedó guardado tu nombre, y false si lo dejaste para después.
    // Si ya estaba abierta, es la misma. Quien la pide decide qué sigue: cerrar o volver a «Tu cuenta»
    const PERFIL_NUEVO = { texto: 'Tu cuenta ya está lista. Escoge tu nombre público y, si quieres, una foto.', guardar: 'Guardar perfil' };
    let armando = null;
    function abrirPerfil(textos){
        armando = armando || (async () => {
            let Perfil;
            try { [Perfil] = await Promise.all([window.Frozen.cargarPerfil(), saberPerfil()]); }
            catch (error){
                console.warn('Frozen Project: no se pudo abrir el perfil', error);
                (dialogo.open && vista === 'cuenta' ? avisarDialogo : avisarPagina)('No se pudo abrir tu perfil. Revisa tu conexión e inténtalo otra vez.', true);
                return false;
            }
            if (!usuario) return false;
            return Perfil.abrir({
                dialogo, lugar: $('cuentaPerfil'), titulo: $('tituloCuenta'), textos,
                alMostrar(){
                    vista = 'perfil';
                    avisarDialogo('');
                    pintar();
                    if (!dialogo.open) dialogo.showModal();
                }
            });
        })().finally(() => { armando = null; });
        return armando;
    }
    // Desde «Tu cuenta», al terminar se vuelve a ella; desde «Cambiar», junto a tu firma, se cierra
    async function editarPerfil(){
        if (!usuario || armando) return;
        const desdeCuenta = dialogo.open;
        const quedo = await abrirPerfil({ salir: desdeCuenta ? 'Volver' : 'Cancelar' });
        if (!dialogo.open || vista !== 'perfil') return;
        if (!desdeCuenta){ dialogo.close(); return; }
        window.FrozenPerfil.mudar(dialogo, () => { vista = 'cuenta'; pintar(); });
        if (quedo) avisarDialogo('Tu perfil quedó guardado.');
        $('editarPerfil').focus({ preventScroll: true });
    }
    // Para publicar hace falta el nombre: si todavía no tienes, se abre tu perfil y se espera. textos: qué pasa al
    // guardarlo. Devuelve si ya se puede publicar
    async function asegurarNombre(textos){
        if (await saberApodo()) return true;
        const quedo = await abrirPerfil(textos);
        dialogo.close();
        return quedo;
    }

    // ---------- Pintar ----------
    // Para qué entrar: la biblioteca o, si lo pide listas.js, guardar una lista
    const POR_LA_BIBLIOTECA = { titulo: 'Guarda tu biblioteca en tu cuenta', texto: $('introCuenta').textContent };
    let motivo = POR_LA_BIBLIOTECA;
    const ICONO_PERSONA = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

    function textoEstado(){
        if (!usuario && !conectando) return '';
        switch (estado){
            case 'sincronizando': return 'Sincronizando tu biblioteca…';
            case 'sin-conexion': return 'Sin conexión: tus cambios se guardan aquí y se subirán cuando vuelva el internet.';
            case 'error': return 'No se pudo sincronizar tu biblioteca. Se volverá a intentar; también puedes darle a «Sincronizar ahora».';
            case 'listo': return resumen || 'Tu biblioteca está al día en tu cuenta.';
            default: return 'Conectando con tu cuenta…';
        }
    }

    function pintar(){
        const quien = usuario || quienVuelve();
        const datos = quien && datosUsuario(quien);
        const avatar = $('avatarCuenta');
        if (datos) pintarAvatar(avatar, datos);
        else {
            avatar.innerHTML = ICONO_PERSONA;
            pintados.delete(avatar);
        }
        $('textoCuenta').textContent = datos ? datos.apodo || datos.nombre.split(/\s+/)[0] : conectando ? 'Entrando…' : 'Entrar';
        boton.setAttribute('aria-label', datos ? `Tu cuenta: ${datos.nombre}` : conectando ? 'Entrando a tu cuenta' : 'Entrar a tu cuenta (opcional)');
        boton.classList.toggle('con-sesion', Boolean(datos));

        if (datos){
            pintarAvatar($('fotoPerfil'), datos);
            $('nombrePerfil').textContent = datos.nombre;
            $('detallePerfil').textContent = [datos.proveedor && `Entraste con ${datos.proveedor}`, datos.correo].filter(Boolean).join(' · ');
            $('editarPerfil').textContent = datos.apodo ? 'Editar perfil' : 'Crear mi perfil';
            $('quedaFoto').hidden = !fotoDe(quien.id) || Boolean(perfilDe(quien.id).foto);      // la que muestras está en tu cuenta
        } else $('introCuenta').textContent = motivo.texto;
        // El título del perfil lo pone perfil.js; mientras se mira si ya tienes, todo sigue como estaba
        if (vista === 'cuenta') $('tituloCuenta').textContent = datos ? 'Tu cuenta' : motivo.titulo;
        $('cuentaFuera').hidden = vista === 'perfil' || (vista === 'cuenta' && Boolean(datos));
        $('cuentaFuera').inert = vista === 'entrando';
        $('cuentaDentro').hidden = vista !== 'cuenta' || !datos;
        $('cuentaDentro').inert = !usuario;
        $('cuentaPerfil').hidden = vista !== 'perfil';
        pintarEstado();
    }

    function pintarEstado(){
        const t = textoEstado();
        $('estadoSync').textContent = t;
        $('estadoSync').classList.toggle('error', estado === 'error');
        $('sincronizarAhora').disabled = estado === 'sincronizando';

        // La frase bajo el título de Mi biblioteca (en el celular solo se ve con sesión: ver styles.css)
        const nube = $('textoNube');
        const entrar = $('entrarDesdeBiblioteca');
        if (!nube || !entrar) return;
        const quien = usuario || quienVuelve();
        nube.classList.toggle('con-cuenta', Boolean(quien));
        if (quien){
            const { proveedor } = datosUsuario(quien);
            nube.textContent = `Se sincroniza sola con tu cuenta${proveedor ? ` de ${proveedor}` : ''}. ${t}`;
            entrar.hidden = true;
        } else {
            nube.textContent = 'Se guarda solo en este navegador. Con tu cuenta la tienes en todos tus dispositivos.';
            entrar.hidden = false;
        }
    }

    function ponerEstado(nuevo, texto = ''){
        estado = nuevo;
        if (nuevo === 'listo') resumen = texto;
        pintarEstado();
    }

    function avisarDialogo(texto, error = false){
        const aviso = $('avisoCuenta');
        aviso.textContent = texto;
        aviso.classList.toggle('error', error);
    }

    let relojAviso = 0;
    function avisarPagina(texto){
        const aviso = $('avisoGlobal');
        if (!aviso) return;
        aviso.textContent = texto;
        aviso.hidden = false;
        clearTimeout(relojAviso);
        relojAviso = setTimeout(() => { aviso.hidden = true; }, 6000);
    }

    // ---------- La nube ----------
    async function bajarTodo(){
        const filas = new Map();
        for (let desde = 0; ; desde += POR_PAGINA){
            const { data, error } = await cliente.from(TABLA).select(COLUMNAS).order('obra').range(desde, desde + POR_PAGINA - 1);
            if (error) throw error;
            (data || []).forEach(f => filas.set(f.obra, f));
            if (!data || data.length < POR_PAGINA) break;
        }
        return filas;
    }

    async function subirFilas(lista, id){
        for (let i = 0; i < lista.length; i += LOTE){
            const filas = lista.slice(i, i + LOTE).map(([obra, e]) => ({
                usuario: id,
                obra,
                estado: e.borrada ? null : e.estado,
                favorito: e.borrada ? false : e.favorito,
                capitulo: e.borrada ? null : e.capitulo || null,
                nota: e.borrada ? null : e.nota || null,
                borrada: e.borrada,
                agregada: e.agregada,
                cambiada: e.cambiada
            }));
            const { error } = await cliente.from(TABLA).upsert(filas, { onConflict: 'usuario,obra' });
            if (error) throw error;
        }
    }

    // Trae la biblioteca de la nube, la junta con la de aquí y sube lo que aquí es más nuevo
    function sincronizar(){
        return enCola(async () => {
            if (!usuario || !cliente) return;
            const id = usuario.id;
            ponerEstado('sincronizando');
            try {
                const remotas = await bajarTodo();
                if (!usuario || usuario.id !== id) return;          // cerró sesión mientras tanto
                const vinculo = leerLocal(CLAVE_VINCULO);
                let texto = '';
                if (vinculo && vinculo !== id){
                    // Esta biblioteca era de otra cuenta: se cambia por la de la cuenta que entró
                    Biblioteca.reemplazar(remotas.values());
                    pendientes.clear();
                    texto = 'Cargamos la biblioteca de tu cuenta en este navegador.';
                } else {
                    const bajadas = Biblioteca.juntarNube(remotas.values());
                    const subir = Biblioteca.registro().filter(([obra, e]) => {
                        const f = remotas.get(obra);
                        return f ? Date.parse(e.cambiada) > Date.parse(f.cambiada) : !e.borrada;
                    });
                    // Salen de pendientes antes de subirlas: si cambian mientras se suben (por ejemplo,
                    // tocas + otra vez), vuelven a entrar y se suben después, en vez de perderse
                    subir.forEach(([obra]) => pendientes.delete(obra));
                    try {
                        await subirFilas(subir, id);
                    } catch (error){
                        subir.forEach(([obra]) => pendientes.add(obra));
                        throw error;
                    }
                    const subidas = subir.filter(([, e]) => !e.borrada).length;
                    if (!vinculo && subidas) texto = `Listo: subimos ${plural(subidas, 'obra', 'obras')} de este navegador a tu cuenta.`;
                    else if (bajadas) texto = `Listo: ${bajadas === 1 ? 'llegó 1 cambio' : `llegaron ${bajadas} cambios`} de tus otros dispositivos.`;
                }
                guardarLocal(CLAVE_VINCULO, id);
                ultimaSync = Date.now();
                ponerEstado('listo', texto);
                if (texto) avisarPagina(texto);
            } catch (error){
                console.warn('Frozen Project: no se pudo sincronizar', error);
                ponerEstado(sinConexion() ? 'sin-conexion' : 'error');
            }
        }).then(() => { if (pendientes.size) programarSubida(); });
    }

    // Sube las obras que cambiaron aquí desde la última vez
    function subirPendientes(){
        return enCola(async () => {
            if (!usuario || !cliente || !pendientes.size) return;
            const id = usuario.id;
            const ids = [...pendientes];
            pendientes.clear();
            const registro = new Map(Biblioteca.registro());
            const lista = ids.filter(obra => registro.has(obra)).map(obra => [obra, registro.get(obra)]);
            try {
                ponerEstado('sincronizando');
                await subirFilas(lista, id);
                ponerEstado('listo');
            } catch (error){
                ids.forEach(obra => pendientes.add(obra));
                ponerEstado(sinConexion() ? 'sin-conexion' : 'error');
            }
        });
    }

    function programarSubida(){
        clearTimeout(temporizador);
        temporizador = setTimeout(subirPendientes, ESPERA_SUBIDA);
    }

    // ---------- Sesión ----------
    function cambiarUsuario(u){
        const antes = usuario ? usuario.id : null;
        const volvias = Boolean(quienVuelve());         // ya tenías la sesión abierta: solo se confirmó
        usuario = u || null;
        conectando = false;
        const entraste = Boolean(usuario) && usuario.id !== antes;
        if (!usuario){
            estado = 'nada';
            resumen = '';
            pendientes.clear();
            Object.assign(perfil, { de: null, datos: SIN_PERFIL, pedido: null });
            guardarLocal(CLAVE_PERFIL, null);
            if (vista !== 'cuenta') dialogo.close();        // la cerraste en otra pestaña a mitad del perfil
        } else if (entraste && dialogo.open && !volvias) vista = 'entrando';
        pintar();
        if (!usuario && dialogo.open) prepararGoogle();         // acabas de salir: ahí mismo puedes volver a entrar
        avisarSabida();
        if ((usuario ? usuario.id : null) !== antes) oyentes.forEach(fn => { try { fn(usuario); } catch (error){ console.error(error); } });
        if (!entraste) return;
        sincronizar();
        if (vista === 'entrando') trasEntrar();
        else saberApodo({ fresco: true }).catch(() => {});      // la barra ya salió con el último que se supo
    }

    // Entraste desde la ventana. Si tu cuenta es nueva, ahí mismo armas tu perfil; y después sigue lo que ibas a hacer
    async function trasEntrar(){
        const { alEntrar, alFirmar } = motivo;
        const porLaBiblioteca = motivo === POR_LA_BIBLIOTECA;
        motivo = POR_LA_BIBLIOTECA;
        let nueva = false;
        try { nueva = !(await saberApodo({ fresco: true })); } catch (error){ /* se vuelve a preguntar cuando haga falta */ }
        if (!usuario || !dialogo.open) return;
        const quedo = nueva && await abrirPerfil(alFirmar || PERFIL_NUEVO);
        if (!nueva && porLaBiblioteca){
            vista = 'cuenta';
            avisarDialogo('');
            pintar();
            return;
        }
        dialogo.close();
        if (alEntrar) alEntrar();
        else if (quedo && porLaBiblioteca) avisarPagina('Tu perfil quedó guardado.');
    }
    // Lo mismo al volver de Discord, salvo si ibas a publicar algo: ahí lo piden resenas.js o listas.js
    async function perfilAlVolver(){
        const ibasAPublicar = CLAVES_SEGUIR.some(clave => Date.now() - Number((leerSesionNav(clave) || '').split(' ')[1]) < DURA_SEGUIR);
        if (ibasAPublicar || await saberApodo()) return;
        const falta = window.Frozen.faltaParaAbrir();           // primero termina de abrirse la página
        if (falta != null) await new Promise(listo => setTimeout(listo, Math.max(0, falta) + 500));
        if (!usuario || document.querySelector('dialog[open]')) return;
        const quedo = await abrirPerfil(PERFIL_NUEVO);
        dialogo.close();
        if (quedo) avisarPagina('Tu perfil quedó guardado.');
    }

    let saliendo = false;
    function alCambiarSesion(evento, sesion){
        if (evento === 'SIGNED_OUT'){
            // Si no la cerraste tú (venció o la cerraron en otro lado), la biblioteca se queda aquí
            if (!saliendo) cambiarUsuario(null);
            return;
        }
        if (sesion && sesion.user) cambiarUsuario(sesion.user);
        else if (evento === 'INITIAL_SESSION') cambiarUsuario(null);
    }

    // Quita de la dirección lo que dejó la vuelta de Discord/Google (?code=…, ?error=…)
    function limpiarDireccion(){
        const params = new URLSearchParams(location.search);
        let error = params.get('error_description') || params.get('error');
        ['code', 'error', 'error_code', 'error_description', 'state'].forEach(p => params.delete(p));
        const busqueda = params.toString();
        history.replaceState(history.state, '', location.pathname + (busqueda ? '?' + busqueda : '') + location.hash);
        guardarSesionNav(CLAVE_VOLVER, null);
        return error;
    }

    async function arrancar({ volvioDeEntrar = false } = {}){
        conectando = true;
        pintar();
        try {
            const sb = await cargarCliente();
            const { data } = await sb.auth.getSession();     // también termina la entrada con ?code=…
            if (volvioDeEntrar){
                const error = limpiarDireccion();
                if (error && !(data && data.session)){
                    avisarPagina('No se completó la entrada a tu cuenta. Puedes intentarlo otra vez desde «Entrar».');
                } else if (data && data.session){
                    const { proveedor } = datosUsuario(data.session.user);
                    avisarPagina(`¡Entraste${proveedor ? ` con ${proveedor}` : ''}! Tu biblioteca se está sincronizando.`);
                }
            }
            cambiarUsuario(data && data.session ? data.session.user : null);
            if (volvioDeEntrar && usuario) perfilAlVolver().catch(() => {});
        } catch (error){
            console.warn('Frozen Project: no se pudo conectar con la cuenta', error);
            conectando = false;
            if (volvioDeEntrar) limpiarDireccion();
            pintar();
            avisarSabida();
        }
    }

    async function entrarConRedireccion(proveedor){
        avisarDialogo('Abriendo ' + PROVEEDORES[proveedor] + '…');
        guardarSesionNav(CLAVE_VOLVER, location.hash || '#inicio');
        try {
            const sb = await cargarCliente();
            const { error } = await sb.auth.signInWithOAuth({ provider: proveedor, options: { redirectTo: location.origin + location.pathname } });
            if (error) throw error;
        } catch (error){
            guardarSesionNav(CLAVE_VOLVER, null);
            avisarDialogo(`No se pudo abrir ${PROVEEDORES[proveedor]}. Revisa tu conexión e inténtalo otra vez.`, true);
        }
    }

    // Google: su botón oficial (abre una ventanita de Google) y Supabase recibe la credencial.
    // El "nonce" evita que alguien reuse una credencial robada: Google recibe su huella y Supabase el original.
    async function crearNonce(){
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        const crudo = btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, '');
        const huella = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(crudo));
        const hash = [...new Uint8Array(huella)].map(b => b.toString(16).padStart(2, '0')).join('');
        return { crudo, hash };
    }

    function prepararGoogle(){
        if (googleListo) return googleListo;
        // Mientras carga, su lugar queda reservado (para que no salte nada); si no carga, se quita
        $('botonGoogle').hidden = false;
        $('googleAlterno').hidden = true;
        googleListo = (async () => {
            const [, nonce] = await Promise.all([window.google && window.google.accounts ? null : cargarScript(GOOGLE_GSI, 10000), crearNonce()]);
            const gid = window.google && window.google.accounts && window.google.accounts.id;
            if (!gid) throw new Error('El botón de Google no cargó');
            gid.initialize({
                client_id: GOOGLE_CLIENTE,
                nonce: nonce.hash,
                callback: respuesta => entrarConGoogle(respuesta && respuesta.credential, nonce.crudo),
                context: 'signin',
                ux_mode: 'popup',
                auto_select: false,
                itp_support: true
            });
            const contenedor = $('botonGoogle');
            gid.renderButton(contenedor, {
                type: 'standard', theme: 'filled_black', size: 'large', text: 'continue_with',
                shape: 'pill', logo_alignment: 'left', locale: 'es',
                width: Math.max(220, Math.min(320, contenedor.clientWidth || 300))
            });
        })().catch(error => {
            console.warn('Frozen Project: Google', error);
            googleListo = null;
            $('botonGoogle').hidden = true;         // sin hueco vacío arriba de Discord (bloqueadores)
            $('googleAlterno').hidden = false;      // queda la entrada con Google por redirección
        });
        return googleListo;
    }

    async function entrarConGoogle(token, nonce){
        if (!token) return;
        avisarDialogo('Entrando…');
        try {
            const sb = await cargarCliente();
            const { data, error } = await sb.auth.signInWithIdToken({ provider: 'google', token, nonce });
            if (error) throw error;
            if (data && data.user) cambiarUsuario(data.user);
        } catch (error){
            console.warn('Frozen Project: Google', error);
            avisarDialogo('No se pudo entrar con Google. Inténtalo otra vez.', true);
        }
    }

    function terminarSesionLocal(){
        clearTimeout(temporizador);
        pendientes.clear();
        guardarLocal(CLAVE_VINCULO, null);
        CLAVES_BORRADORES.forEach(clave => guardarLocal(clave, null));
        Biblioteca.vaciar();
        cambiarUsuario(null);
    }

    async function cerrarSesion({ aunqueFalte = false } = {}){
        if (!usuario || !cliente) return;
        $('cerrarSesion').disabled = true;
        avisarDialogo('Guardando tus últimos cambios…');
        clearTimeout(temporizador);
        await subirPendientes();
        // Y una sincronización completa: sube también lo de aquí que la nube aún no tiene aunque no
        // esté en pendientes (por ejemplo, un cambio de otra pestaña que se cerró antes de subirlo)
        if (!pendientes.size) await sincronizar();
        const sinSubir = pendientes.size || estado !== 'listo';
        if (sinSubir && !aunqueFalte){
            $('cerrarSesion').disabled = false;
            $('cerrarIgual').hidden = false;
            avisarDialogo(pendientes.size
                ? `Hay ${plural(pendientes.size, 'cambio', 'cambios')} que no se pudieron subir (¿sin internet?). Si cierras sesión ahora, se pierden.`
                : 'No pudimos confirmar que tus últimos cambios estén en tu cuenta (¿sin internet?). Si cierras sesión ahora, podrías perderlos.', true);
            return;
        }
        saliendo = true;
        try { await cliente.auth.signOut({ scope: 'local' }); } catch (error){}
        guardarLocal(CLAVE_SESION, null);
        saliendo = false;
        $('cerrarSesion').disabled = false;
        $('cerrarIgual').hidden = true;
        terminarSesionLocal();
        avisarDialogo('Cerraste sesión. Tu biblioteca sigue guardada en tu cuenta.');
    }

    async function borrarCuenta(){
        if (!usuario || !cliente) return;
        const fotoTuya = CLAVE_FOTO + usuario.id;
        const botonBorrar = $('borrarCuenta');
        botonBorrar.disabled = true;
        avisarDialogo('Borrando tu cuenta…');
        try {
            const { error } = await cliente.rpc('borrar_mi_cuenta');
            if (error) throw error;
        } catch (error){
            botonBorrar.disabled = false;
            avisarDialogo('No se pudo borrar tu cuenta. Revisa tu conexión e inténtalo otra vez.', true);
            return;
        }
        saliendo = true;
        try { await cliente.auth.signOut({ scope: 'local' }); } catch (error){}
        guardarLocal(CLAVE_SESION, null);
        saliendo = false;
        botonBorrar.disabled = false;
        $('zonaBorrar').open = false;
        guardarLocal(fotoTuya, null);
        fotoSuelta = null;
        terminarSesionLocal();
        avisarDialogo('Tu cuenta, con tu biblioteca, tus listas y tus reseñas, se borró para siempre.');
    }

    // ---------- Diálogo ----------
    // porque: { titulo, texto, alEntrar, alFirmar }: para qué hace falta la cuenta, con qué seguir al entrar y, si es
    // nueva y vas a publicar, los textos del perfil (ver asegurarNombre)
    function abrirDialogo(porque = POR_LA_BIBLIOTECA){
        motivo = porque;
        vista = 'cuenta';
        pintar();
        avisarDialogo('');
        $('cerrarIgual').hidden = true;
        if (!dialogo.open) dialogo.showModal();
        dialogo.scrollTop = 0;
        if (usuario || quienVuelve()) window.Frozen.cargarPerfil().catch(() => {});      // así «Editar perfil» abre de una
        else {
            prepararGoogle();
            cargarCliente().catch(() => {});      // así entrar con Discord es más rápido
        }
    }

    boton.addEventListener('click', () => abrirDialogo());
    $('cerrarCuenta').addEventListener('click', () => dialogo.close());
    // Se cierra al tocar afuera; si empezaste adentro (escogiendo el texto de un campo, moviendo la foto), no
    const esAfuera = ev => {
        const r = dialogo.getBoundingClientRect();
        return ev.target === dialogo && (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom);
    };
    let desdeAfuera = false;
    dialogo.addEventListener('pointerdown', ev => { desdeAfuera = esAfuera(ev); });
    dialogo.addEventListener('click', ev => { if (desdeAfuera && esAfuera(ev)) dialogo.close(); });
    $('entrarDiscord').addEventListener('click', () => entrarConRedireccion('discord'));
    $('entrarGoogleRedireccion').addEventListener('click', () => entrarConRedireccion('google'));
    $('editarPerfil').addEventListener('click', editarPerfil);
    $('fotoPerfil').addEventListener('click', editarPerfil);
    $('sincronizarAhora').addEventListener('click', () => sincronizar());
    $('cerrarSesion').addEventListener('click', () => cerrarSesion());
    $('cerrarIgual').addEventListener('click', () => cerrarSesion({ aunqueFalte: true }));
    $('borrarCuenta').addEventListener('click', borrarCuenta);
    $('irBiblioteca').addEventListener('click', () => dialogo.close());
    const entrarBiblioteca = $('entrarDesdeBiblioteca');
    if (entrarBiblioteca) entrarBiblioteca.addEventListener('click', () => abrirDialogo());

    // Cambios en la biblioteca: los de aquí (o de una copia cargada) se suben
    Biblioteca.alCambiar((id, origen, ids) => {
        if (!usuario) return;
        if (origen === 'local' || origen === 'copia'){
            if (id) pendientes.add(id);
            if (Array.isArray(ids)) ids.forEach(x => pendientes.add(x));
            programarSubida();
        }
    });

    // Al volver a la pestaña o al recuperar internet, se pone al día
    // Al salir de la pestaña (o cerrarla), lo que falta por subir se sube ya, sin esperar
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && usuario && Date.now() - ultimaSync > CADA_CUANTO) sincronizar();
        else if (document.visibilityState === 'hidden' && usuario && pendientes.size){
            clearTimeout(temporizador);
            subirPendientes();
        }
    });
    window.addEventListener('online', () => {
        if (usuario) sincronizar();
        else if (!cliente && leerLocal(CLAVE_SESION)) arrancar();   // la página cargó sin internet
    });

    // Si entras, sales o cambias tu perfil en otra pestaña, esta se entera
    window.addEventListener('storage', e => {
        if (usuario && e.key === CLAVE_FOTO + usuario.id) pintar();
        if (usuario && e.key === CLAVE_PERFIL){
            const { de, apodo, foto, sale } = leerObjeto(CLAVE_PERFIL);
            if (de === usuario.id && typeof apodo === 'string') anotarPerfil({ apodo, foto, sale });
        }
        if (e.key !== CLAVE_SESION && e.key !== null) return;
        const hay = Boolean(leerLocal(CLAVE_SESION));
        if (hay && !usuario && !cargando) arrancar();
        else if (!hay && usuario) cambiarUsuario(null);
    });

    // ---------- Lo que usan listas.js y resenas.js ----------
    // Llama a una función de la base: con tu sesión si la hay; si no (o si da igual quién eres), como cualquier
    // visitante, sin bajar la librería
    async function pedir(funcion, datos = {}, { anonimo = false } = {}){
        if (!anonimo) await sabida;
        if (!anonimo && usuario){
            const sb = await cargarCliente();
            const { data, error } = await sb.rpc(funcion, datos);
            if (error) throw error;
            return data;
        }
        const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${funcion}`, {
            method: 'POST',
            headers: { apikey: SUPABASE_CLAVE, 'Content-Type': 'application/json' },
            body: JSON.stringify(datos)
        });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
    }
    window.FrozenCuenta = {
        usuario: () => usuario,
        esperando: () => conectando,      // todavía se está averiguando si hay sesión
        sabida,
        cliente: cargarCliente,
        pedir,
        entrar: abrirDialogo,
        alCambiar: fn => { oyentes.add(fn); },       // fn(usuario o null), cuando entras o sales
        // Tu perfil
        perfil: () => usuario ? perfilDe(usuario.id) : SIN_PERFIL,       // { apodo, foto, sale }
        apodo: () => usuario && perfilDe(usuario.id).apodo,
        saberApodo,
        asegurarNombre,
        editarPerfil,
        alCambiarPerfil: fn => { oyentesPerfil.add(fn); },    // fn({ apodo, foto, sale }), cuando se sabe o lo cambias
        guardarApodo,
        miFoto: () => fotoDe(usuario.id),
        dejarFoto,
        pintarFoto(contenedor, tuya){                         // la tuya o, sin una, la de Google o Discord. Devuelve lo que pintó
            const datos = datosUsuario(usuario, tuya);
            pintarAvatar(contenedor, datos);
            return datos;
        },
        cara,                                                 // la de cualquiera: cara(nombre, código de su foto, clase)
        reportarFoto
    };

    // ---------- Al cargar la página ----------
    const params = new URLSearchParams(location.search);
    const volvioDeEntrar = params.has('code') || params.has('error') || params.has('error_description');
    if (volvioDeEntrar || leerLocal(CLAVE_SESION)) arrancar({ volvioDeEntrar });
    else {
        pintar();
        avisarSabida();
    }
})();
