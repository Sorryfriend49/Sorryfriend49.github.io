/* ===================================
   FROZEN PROJECT: mi biblioteca (datos)
   Guarda en este navegador (localStorage) las obras del catálogo que agregas, cada una
   con una etiqueta (Leyendo, Por leer, Leído, En pausa, Abandonado) y, si quieres,
   marcada como favorita, con el capítulo por el que vas (en las novelas, el tomo) y tu nota del 1 al 10.
   Sin cuenta funciona igual: es gratis y privado, y para pasarla a otro navegador se guarda
   una copia (un archivo .json) y se carga allá.
   Con cuenta, cuenta.js la sincroniza con la nube (Supabase). Para eso también se recuerda
   qué obras quitaste y cuándo ("borradas"): así tus otros dispositivos las quitan también
   en vez de volver a subirlas. Si la misma obra cambió en dos lados, gana el cambio más reciente.
   Si alguien llega desde la dirección vieja de la página, su biblioteca viene con él y se
   junta aquí (ver index.html). catalogo.js pinta la biblioteca y los botones de la ficha.
=================================== */
(() => {
    const CLAVE = 'frozen-project:biblioteca';
    const VERSION = 1;
    const ESTADOS = ['leyendo', 'por-leer', 'leido', 'en-pausa', 'abandonado'];
    const ID_VALIDO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;      // los id del catálogo: "chainsaw-man"
    const MAX_COPIA = 2 * 1024 * 1024;                    // una copia de más de 2 MB no es de aquí
    const MAX_BORRADAS = 2000;                            // se olvidan las más viejas
    const MAX_CAPITULO = 99999;

    let disponible = true;          // false si el navegador no deja guardar (p. ej. en modo privado)
    const oyentes = new Set();

    const fechaValida = f => typeof f === 'string' && f.length <= 40 && !Number.isNaN(Date.parse(f));
    const idValido = id => typeof id === 'string' && id.length <= 200 && ID_VALIDO.test(id);
    const ms = f => Date.parse(f);
    // El capítulo por el que vas (del 1 al 99.999) y tu nota (del 1 al 10); si no, null (0 = ninguno)
    const capituloValido = c => Number.isInteger(c) && c >= 1 && c <= MAX_CAPITULO ? c : null;
    const notaValida = n => Number.isInteger(n) && n >= 1 && n <= 10 ? n : null;

    // { estado, favorito, agregada, cambiada } y, solo si los tiene, capitulo y nota
    function armarEntrada({ estado, favorito, capitulo, nota, agregada, cambiada }){
        const e = { estado, favorito, agregada, cambiada };
        if (capitulo) e.capitulo = capitulo;
        if (nota) e.nota = nota;
        return e;
    }

    const mismaEntrada = (a, b) => a.estado === b.estado && a.favorito === b.favorito
        && (a.capitulo || null) === (b.capitulo || null) && (a.nota || null) === (b.nota || null);

    // Una entrada válida o null
    function limpiarEntrada(e){
        if (!e || typeof e !== 'object') return null;
        const estado = ESTADOS.includes(e.estado) ? e.estado : null;
        const favorito = e.favorito === true;
        if (!estado && !favorito) return null;
        const ahora = new Date().toISOString();
        const agregada = fechaValida(e.agregada) ? e.agregada : (fechaValida(e.cambiada) ? e.cambiada : ahora);
        const cambiada = fechaValida(e.cambiada) ? e.cambiada : agregada;
        return armarEntrada({ estado, favorito, capitulo: capituloValido(e.capitulo), nota: notaValida(e.nota), agregada, cambiada });
    }

    // { id: entrada } solo con id y entradas válidas (así un archivo raro no rompe nada)
    function limpiarObras(obras){
        const limpias = new Map();
        if (!obras || typeof obras !== 'object' || Array.isArray(obras)) return limpias;
        for (const [id, e] of Object.entries(obras)){
            if (!idValido(id)) continue;
            const entrada = limpiarEntrada(e);
            if (entrada) limpias.set(id, entrada);
        }
        return limpias;
    }

    // { id: fecha en que se quitó }
    function limpiarBorradas(borradas, obras){
        const limpias = new Map();
        if (!borradas || typeof borradas !== 'object' || Array.isArray(borradas)) return limpias;
        for (const [id, f] of Object.entries(borradas)){
            if (idValido(id) && fechaValida(f) && !obras.has(id)) limpias.set(id, f);
        }
        return limpias;
    }

    function leer(){
        try {
            const texto = localStorage.getItem(CLAVE);
            if (!texto) return { obras: new Map(), borradas: new Map() };
            const datos = JSON.parse(texto) || {};
            const obras = limpiarObras(datos.obras);
            return { obras, borradas: limpiarBorradas(datos.borradas, obras) };
        } catch (error){
            if (!(error instanceof SyntaxError)) disponible = false;   // datos dañados: se empieza de cero
            return { obras: new Map(), borradas: new Map() };
        }
    }

    let { obras, borradas } = leer();

    function podar(){
        if (borradas.size <= MAX_BORRADAS) return;
        const viejas = [...borradas].sort((a, b) => ms(a[1]) - ms(b[1])).slice(0, borradas.size - MAX_BORRADAS);
        viejas.forEach(([id]) => borradas.delete(id));
    }

    function guardar(){
        podar();
        try {
            const datos = { version: VERSION, obras: Object.fromEntries(obras) };
            if (borradas.size) datos.borradas = Object.fromEntries(borradas);
            localStorage.setItem(CLAVE, JSON.stringify(datos));
            disponible = true;
            return true;
        } catch (error){
            disponible = false;     // sin espacio o sin permiso: queda solo mientras la página siga abierta
            return false;
        }
    }

    // origen: 'local' (cambio hecho aquí), 'copia' (se cargó un archivo o una lista de AniList/MAL),
    // 'nube' (llegó de la cuenta), 'pestana' (cambió en otra pestaña). catalogo.js no lo necesita; cuenta.js sí.
    // ids: cuando cambian varias obras de una vez (id = null), cuáles fueron.
    function avisar(id, origen, ids){
        oyentes.forEach(fn => { try { fn(id, origen, ids); } catch (error){ console.error(error); } });
    }

    const copiar = e => e ? { ...e } : null;

    function marcarBorrada(id, fecha){
        obras.delete(id);
        borradas.set(id, fecha);
    }

    // Fecha para un cambio nuevo en esta obra: ahora, pero siempre después del último cambio que ya tenía.
    // Así, si llegó un cambio de un dispositivo con el reloj un poco adelantado, lo que hagas después aquí igual gana.
    function marcaNueva(id){
        const antes = obras.get(id);
        const previa = antes ? ms(antes.cambiada) : (borradas.has(id) ? ms(borradas.get(id)) : 0);
        return new Date(Math.max(Date.now(), (previa || 0) + 1)).toISOString();
    }

    // Cambia la etiqueta, el favorito, el capítulo y/o la nota de una obra (solo lo que venga en cambios).
    // Si queda sin etiqueta y sin favorito, sale de la biblioteca (y con ella su capítulo y su nota).
    function poner(id, cambios){
        if (!idValido(id)) return null;
        const antes = obras.get(id);
        const estado = 'estado' in cambios ? (ESTADOS.includes(cambios.estado) ? cambios.estado : null) : (antes ? antes.estado : null);
        const favorito = 'favorito' in cambios ? cambios.favorito === true : Boolean(antes && antes.favorito);
        const capitulo = 'capitulo' in cambios ? capituloValido(cambios.capitulo) : (antes ? antes.capitulo || null : null);
        const nota = 'nota' in cambios ? notaValida(cambios.nota) : (antes ? antes.nota || null : null);
        if (antes && mismaEntrada(antes, { estado, favorito, capitulo, nota })) return copiar(antes);   // nada cambió
        const ahora = marcaNueva(id);
        if (!estado && !favorito){
            if (!antes) return null;
            marcarBorrada(id, ahora);
        } else {
            obras.set(id, armarEntrada({ estado, favorito, capitulo, nota, agregada: antes ? antes.agregada : ahora, cambiada: ahora }));
            borradas.delete(id);
        }
        guardar();
        avisar(id, 'local');
        return copiar(obras.get(id));
    }

    function quitar(id){
        if (!obras.has(id)) return;
        marcarBorrada(id, marcaNueva(id));
        guardar();
        avisar(id, 'local');
    }

    // Varias de una vez (deshacer «Guardar todas», en una lista)
    function quitarVarias(ids){
        const cambiadas = ids.filter(id => obras.has(id));
        if (!cambiadas.length) return;
        cambiadas.forEach(id => marcarBorrada(id, marcaNueva(id)));
        guardar();
        avisar(null, 'copia', cambiadas);
    }

    // Copia para descargar (archivo .json). No lleva las borradas: es para guardar o pasar lo que tienes.
    function exportar(){
        return JSON.stringify({
            app: 'Frozen Project',
            tipo: 'biblioteca',
            version: VERSION,
            exportada: new Date().toISOString(),
            obras: Object.fromEntries(obras)
        }, null, 2);
    }

    // Junta obras que llegan de una copia (o de la dirección vieja) con las que ya hay:
    // si una obra está en las dos, gana el cambio más reciente. Una obra que habías quitado
    // vuelve, y cuenta como cambio de ahora (si no, la nube la volvería a quitar).
    function juntar(entrantes){
        let nuevas = 0, actualizadas = 0, iguales = 0;
        const cambiadas = [];
        entrantes.forEach((e, id) => {
            const actual = obras.get(id);
            if (!actual){
                const quitada = borradas.get(id);
                obras.set(id, quitada && ms(quitada) >= ms(e.cambiada) ? { ...e, cambiada: marcaNueva(id) } : e);
                borradas.delete(id);
                nuevas++;
                cambiadas.push(id);
            } else if (ms(e.cambiada) > ms(actual.cambiada)){
                obras.set(id, e);
                actualizadas++;
                cambiadas.push(id);
            } else iguales++;
        });
        if (nuevas || actualizadas) guardar();
        return { nuevas, actualizadas, iguales, cambiadas };
    }

    // Carga una copia y la junta con lo que ya hay.
    // Devuelve { nuevas, actualizadas, iguales } o lanza un Error con un mensaje para mostrar.
    function importar(texto){
        if (typeof texto !== 'string' || !texto.trim()) throw new Error('El archivo está vacío.');
        if (texto.length > MAX_COPIA) throw new Error('Ese archivo es demasiado grande para ser una copia de tu biblioteca.');
        let datos;
        try { datos = JSON.parse(texto); }
        catch (error){ throw new Error('Ese archivo no es una copia de la biblioteca de Frozen Project.'); }
        if (!datos || datos.tipo !== 'biblioteca' || !datos.obras || typeof datos.obras !== 'object'){
            throw new Error('Ese archivo no es una copia de la biblioteca de Frozen Project.');
        }
        const r = juntar(limpiarObras(datos.obras));
        if (r.cambiadas.length) avisar(null, 'copia', r.cambiadas);
        return { nuevas: r.nuevas, actualizadas: r.actualizadas, iguales: r.iguales };
    }

    // Trae obras de una lista de AniList o MyAnimeList (importar.js ya las pasó a id del catálogo).
    // entradas: [{ id, estado, favorito, agregada, capitulo, nota }]. Las que no tienes se agregan.
    // De las que ya tienes se respeta lo que pusiste aquí: solo se llenan el capítulo y la nota si
    // no los tenían. Con cambiarExistentes, toman la etiqueta y la nota de la lista, el favorito se
    // suma y queda el capítulo más alto de los dos.
    function importarLista(entradas, { cambiarExistentes = false } = {}){
        let nuevas = 0, actualizadas = 0, iguales = 0;
        const cambiadas = [];
        const ahora = new Date().toISOString();
        for (const e of entradas){
            if (!e || !idValido(e.id)) continue;
            const estado = ESTADOS.includes(e.estado) ? e.estado : null;
            const favorito = e.favorito === true;
            const capitulo = capituloValido(e.capitulo);
            const nota = notaValida(e.nota);
            const actual = obras.get(e.id);
            if (!actual){
                if (!estado && !favorito) continue;
                obras.set(e.id, armarEntrada({ estado, favorito, capitulo, nota, agregada: fechaValida(e.agregada) ? e.agregada : ahora, cambiada: marcaNueva(e.id) }));
                borradas.delete(e.id);
                nuevas++;
                cambiadas.push(e.id);
                continue;
            }
            const nueva = { ...actual };
            if (cambiarExistentes){
                if (estado) nueva.estado = estado;
                if (favorito) nueva.favorito = true;
            }
            if (capitulo && (!actual.capitulo || (cambiarExistentes && capitulo > actual.capitulo))) nueva.capitulo = capitulo;
            if (nota && (!actual.nota || cambiarExistentes)) nueva.nota = nota;
            if (mismaEntrada(nueva, actual)){
                iguales++;
                continue;
            }
            obras.set(e.id, armarEntrada({ ...nueva, cambiada: marcaNueva(e.id) }));
            actualizadas++;
            cambiadas.push(e.id);
        }
        if (cambiadas.length){
            guardar();
            avisar(null, 'copia', cambiadas);
        }
        return { nuevas, actualizadas, iguales };
    }

    // ===== Para la sincronización con la cuenta (cuenta.js) =====

    // Todo lo que hay que conocer para comparar con la nube, borradas incluidas:
    // [[id, { estado, favorito, capitulo, nota, borrada, agregada, cambiada }], ...]
    function registro(){
        const lista = [...obras].map(([id, e]) => [id, { ...e, capitulo: e.capitulo || null, nota: e.nota || null, borrada: false }]);
        borradas.forEach((f, id) => lista.push([id, { estado: null, favorito: false, capitulo: null, nota: null, borrada: true, agregada: f, cambiada: f }]));
        return lista;
    }

    // Una fila de la nube convertida en { id, borrada, entrada } o null si no es válida
    function leerFila(f){
        if (!f || !idValido(f.obra) || !fechaValida(f.cambiada)) return null;
        if (f.borrada === true) return { id: f.obra, borrada: true, cambiada: f.cambiada };
        const entrada = limpiarEntrada(f);
        return entrada ? { id: f.obra, borrada: false, cambiada: entrada.cambiada, entrada } : null;
    }

    function aplicarFila(fila){
        if (fila.borrada) marcarBorrada(fila.id, fila.cambiada);
        else { obras.set(fila.id, fila.entrada); borradas.delete(fila.id); }
    }

    // Junta lo que llegó de la nube: solo cambia lo que allá es más reciente. Devuelve cuántas obras cambió.
    function juntarNube(filas){
        let cambios = 0;
        for (const f of filas){
            const fila = leerFila(f);
            if (!fila) continue;
            const actual = obras.get(fila.id);
            const local = actual ? actual.cambiada : borradas.get(fila.id);
            if (local && ms(local) >= ms(fila.cambiada)) continue;
            if (!local && fila.borrada) continue;          // ya no está aquí: no hace falta recordarla
            aplicarFila(fila);
            cambios++;
        }
        if (cambios){
            guardar();
            avisar(null, 'nube');
        }
        return cambios;
    }

    // Cambia toda la biblioteca de este navegador por la de la nube (cuando entra otra cuenta)
    function reemplazar(filas){
        obras = new Map();
        borradas = new Map();
        for (const f of filas){
            const fila = leerFila(f);
            if (fila && !fila.borrada) aplicarFila(fila);
        }
        guardar();
        avisar(null, 'nube');
    }

    // Deja este navegador sin biblioteca (al cerrar sesión: sigue guardada en la cuenta)
    function vaciar(){
        obras = new Map();
        borradas = new Map();
        guardar();
        avisar(null, 'nube');
    }

    // La biblioteca que llegó desde la dirección vieja (la deja el script del inicio de index.html)
    try {
        const traida = sessionStorage.getItem(CLAVE + ':traspaso');
        if (traida){
            sessionStorage.removeItem(CLAVE + ':traspaso');
            const datos = JSON.parse(traida);
            juntar(limpiarObras(datos && datos.obras));
        }
    } catch (error){
        // Si algo falla, la copia sigue guardada en la dirección vieja (frozen-project:biblioteca:trasladada)
    }

    // Si la biblioteca cambia en otra pestaña, esta se pone al día
    window.addEventListener('storage', e => {
        if (e.key !== CLAVE && e.key !== null) return;
        ({ obras, borradas } = leer());
        avisar(null, 'pestana');
    });

    window.FrozenBiblioteca = {
        ESTADOS,
        MAX_CAPITULO,
        obtener: id => copiar(obras.get(id)),
        todas: () => [...obras].map(([id, e]) => [id, { ...e }]),
        poner,
        quitar,
        quitarVarias,
        exportar,
        importar,
        importarLista,
        registro,
        juntarNube,
        reemplazar,
        vaciar,
        disponible: () => disponible,
        // fn(id, origen, ids) se llama después de cada cambio (id = null si cambiaron varias obras; ids dice cuáles, si se sabe)
        alCambiar: fn => { oyentes.add(fn); return () => oyentes.delete(fn); }
    };
})();
