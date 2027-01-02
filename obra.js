/* ===================================
   FROZEN PROJECT: página de una obra (obra/<id>/, la arma scripts/paginas.mjs)
   El botón Compartir: en el celular abre el menú de compartir del sistema; en el PC copia
   el enlace y lo avisa. Sin JavaScript el botón no aparece (la página se ve igual).
   Si una portada no carga, se quita (queda el color de la obra de fondo, como en la ficha).
   Y las reseñas de los lectores: las tres más útiles, con un enlace a las demás. Se piden al acercarse a su
   caja. Completas, con sus respuestas y para escribir la tuya, van en el catálogo (resenas.js).
=================================== */
(() => {
    document.querySelectorAll('.ficha-pagina img').forEach(img => {
        if (img.complete && !img.naturalWidth) img.remove();
        else img.addEventListener('error', () => img.remove(), { once: true });
    });

    // ---------- Reseñas de los lectores ----------
    // La dirección y la clave pública de la base: las mismas de cuenta.js, hechas para estar a la vista
    const BASE = 'https://jbujqndemyxxnxznhvqe.supabase.co/rest/v1/rpc/';
    const CLAVE = 'sb_publishable_e7wYrt7DYwAc8c7dN6A_iA_xwmqNJ-4';
    const CUANTAS = 3;
    const formatoFecha = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' });
    const formatoNota = new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const crear = (etiqueta, clase, texto) => {
        const el = document.createElement(etiqueta);
        if (clase) el.className = clase;
        if (texto != null) el.textContent = texto;      // lo que escribe la gente va siempre como texto, nunca como HTML
        return el;
    };
    function resena(r, enCatalogo){
        const li = crear('li', 'resena');
        const cabeza = crear('div', 'resena-cabeza');
        const cara = crear('span', `cara tono-${[...r.autor.toLowerCase()].reduce((h, letra) => (h * 31 + letra.codePointAt(0)) >>> 0, 7) % 6}`, [...r.autor][0].toUpperCase());
        cara.setAttribute('aria-hidden', 'true');
        if (r.foto){
            const foto = new Image();                    // la que escogió mostrar (api/foto.mjs); si no llega, queda su inicial
            foto.addEventListener('error', () => foto.remove());
            foto.alt = '';
            foto.src = `/foto/${r.foto}`;
            cara.append(foto);
        }
        const quien = crear('p', 'resena-quien');
        quien.append(crear('strong', null, r.autor), crear('span', 'resena-fecha', formatoFecha.format(new Date(r.creada))));
        cabeza.append(cara, quien);
        if (r.nota){
            const nota = crear('span', 'resena-nota');
            nota.append(crear('span', 'solo-lectores', 'Nota: '), crear('strong', null, String(r.nota)), crear('span', null, '/10'));
            cabeza.append(nota);
        }
        const cuerpo = crear('div', 'resena-cuerpo');
        if (r.spoiler){
            const aviso = crear('div', 'resena-spoiler');
            const leer = crear('a', 'boton-secundario', 'Leerla en el catálogo');
            leer.href = enCatalogo;
            aviso.append(crear('p', null, 'Esta reseña cuenta partes de la historia.'), leer);
            cuerpo.append(aviso);
        } else cuerpo.append(crear('p', 'resena-texto recortada', r.texto));
        li.append(cabeza, cuerpo);
        return li;
    }
    async function traerResenas(caja){
        const r = await fetch(BASE + 'resenas_de', {
            method: 'POST',
            headers: { apikey: CLAVE, 'Content-Type': 'application/json' },
            body: JSON.stringify({ de_obra: caja.dataset.obra, orden: 'utiles', desde: 0, limite: CUANTAS })
        });
        if (!r.ok) return;
        const { total, promedio, notas, resenas } = await r.json();
        if (!total || !Array.isArray(resenas) || !resenas.length) return;
        await new Promise((listo, fallo) => document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/resenas.css?v=bf5a42a8', onload: listo, onerror: fallo })));
        const enCatalogo = `/#catalogo?obra=${encodeURIComponent(caja.dataset.obra)}&resena=todas`;
        document.getElementById('notaLectores').textContent = `${total} ${total === 1 ? 'reseña' : 'reseñas'}${notas >= 3 ? ` · ${formatoNota.format(promedio)} de promedio` : ''}`;
        const lista = crear('ul', 'resenas-lista');
        lista.append(...resenas.map(x => resena(x, enCatalogo)));
        const pie = crear('div', 'lectores-pie');
        const todas = crear('a', 'boton-secundario', total > resenas.length ? `Leer las ${total} reseñas` : total === 1 ? 'Leerla completa y responder' : 'Leerlas completas y responder');
        todas.href = enCatalogo;
        pie.append(todas);
        caja.append(lista, pie);
    }
    const lectores = document.getElementById('lectores');
    if (lectores && window.IntersectionObserver) new IntersectionObserver((entradas, mirador) => {
        if (!entradas.some(e => e.isIntersecting)) return;
        mirador.disconnect();
        traerResenas(lectores).catch(() => { /* queda la invitación */ });
    }, { rootMargin: '600px 0px' }).observe(lectores);

    // ---------- Compartir ----------
    const boton = document.getElementById('compartir');
    const aviso = document.getElementById('avisoCompartir');
    if (!boton || !aviso) return;
    // Siempre la dirección oficial, aunque la página se abra desde otra
    const canonica = document.querySelector('link[rel="canonical"]');
    const url = canonica ? canonica.href : location.href;
    const titulo = (document.querySelector('h1') || {}).textContent || document.title;

    let temporizador = 0;
    function avisar(texto){
        aviso.textContent = texto;
        aviso.classList.add('visible');
        clearTimeout(temporizador);
        temporizador = setTimeout(() => aviso.classList.remove('visible'), 5000);
    }

    boton.hidden = false;
    boton.addEventListener('click', async () => {
        if (navigator.share && window.matchMedia('(pointer: coarse)').matches){
            try {
                await navigator.share({ title: `${titulo} | Frozen Project`, url });
                return;
            } catch (error){
                if (error && error.name === 'AbortError') return;      // la persona cerró el menú
            }
        }
        try {
            await navigator.clipboard.writeText(url);
            avisar('Enlace copiado: al mandarlo se ven su portada y su título.');
        } catch (error){
            avisar(`No se pudo copiar; el enlace es ${url}`);
        }
    });
})();
