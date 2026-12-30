/* ===================================
   FROZEN PROJECT: las imágenes de una lista (ver «rewrites» en vercel.json)
     /l/<código>/imagen.jpg     1200 × 630: lo que se ve al mandar el enlace por WhatsApp o Discord
     /l/<código>/historia.jpg   1080 × 1920: para estados e historias, con el nombre de las obras
   Las dos llevan el mazo con las primeras portadas, el título y quién la hizo. satori pasa el diseño a SVG y sharp
   lo guarda en JPG, que pesa poco (WhatsApp no muestra las muy pesadas). Vercel las guarda unos días, así que casi
   nunca se hacen dos veces; si la lista cambia, su dirección también (?v=, en lista.mjs y listas.js).
=================================== */
import { readFile } from 'node:fs/promises';
import satori from 'satori';
import sharp from 'sharp';
import { SITIO, codigoDe, versionDe, pedirLista, obrasDe } from './_listas.mjs';

// Medidas de cada una. x, y: el centro de la portada número 1; carta: lo que mide de alto
const ENLACE = { ancho: 1200, alto: 630, x: 344, y: 300, carta: 372 };
const HISTORIA = { ancho: 1080, alto: 1920, x: 540, y: 432, carta: 492 };
const FILAS = 10;                          // cuántas obras nombra la historia
const LUGARES = [[], [0], [-.5, .5], [0, -1, 1], [0, -1, 1], [0, -1, 1, -2, 2]];      // como en listas.js

const COPO = 'M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9';
// Un copo grande y sencillo detrás del mazo: seis brazos con tres pares de ramas
const brazo = 'M0 0V-330M0-120l-52-34M0-120l52-34M0-190l-74-48M0-190l74-48M0-262l-46-30M0-262l46-30';
const FONDO_COPO = `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="-360 -360 720 720" fill="none" stroke="#a8c6ec" stroke-width="2.4" stroke-linecap="round">${[0, 60, 120, 180, 240, 300].map(g => `<path d="${brazo}" transform="rotate(${g})"/>`).join('')}</svg>`).toString('base64')}`;

const letra = archivo => readFile(new URL(`./_letras/${archivo}`, import.meta.url));
let letras = null;
const cargarLetras = () => letras ||= Promise.all([
    ['Titulos', 'titulos.ttf', 700], ['Titulos', 'titulos-ext.ttf', 700], ['Texto', 'texto.ttf', 500], ['Texto', 'texto-ext.ttf', 500]
].map(async ([name, archivo, weight]) => ({ name, weight, style: 'normal', data: await letra(archivo) })));

// Las letras de aquí solo traen el alfabeto latino: lo demás (emojis, japonés…) se queda en el título del enlace
const conEstasLetras = t => t.replace(/[^\u0020-\u024F\u1E00-\u1EFF\u2010-\u2027\u2030-\u203A\u20AC\u2122]/g, '').replace(/\s+/g, ' ').trim();
const caja = (style, ...children) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });

// Las portadas vienen de AniList. Si una no llega, su carta queda con el color de la obra
async function bajar(url){
    try {
        const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (!r.ok) return null;
        const datos = Buffer.from(await r.arrayBuffer());
        // Qué es lo dicen sus primeros bytes, no el nombre: si satori espera otra cosa, se cae la imagen entera
        const tipo = datos[0] === 0xFF && datos[1] === 0xD8 ? 'jpeg' : datos.toString('latin1', 1, 4) === 'PNG' ? 'png' : null;
        return tipo && `data:image/${tipo};base64,${datos.toString('base64')}`;
    } catch (error){ return null; }
}

function carta(o, imagen, i, lugar, numerada, m){
    const giro = lugar * 10.5 * Math.PI / 180;
    const talla = 1 - Math.abs(lugar) * .06;
    const radio = 1.4 * m.carta;
    const alto = m.carta, ancho = m.carta * 2 / 3;
    const k = m.carta / 372;                // lo demás crece con la carta
    return caja({
        position: 'absolute',
        left: m.x - ancho / 2 + talla * radio * Math.sin(giro),
        top: m.y - alto / 2 + radio * (1 - talla * Math.cos(giro)),
        width: ancho, height: alto,
        borderRadius: 18 * k, border: '2px solid rgba(230, 242, 248, .42)', overflow: 'hidden',
        backgroundColor: o.color || '#24507d',
        boxShadow: '0 22px 48px rgba(2, 6, 13, .75)',
        transform: `rotate(${lugar * 10.5}deg) scale(${talla})`
    },
        ...(imagen ? [{ type: 'img', props: { src: imagen, width: ancho, height: alto, style: { objectFit: 'cover' } } }] : []),
        ...(lugar ? [caja({ position: 'absolute', inset: 0, backgroundColor: `rgba(3, 10, 19, ${Math.abs(lugar) * .15})` })] : []),
        ...(numerada ? [caja({
            position: 'absolute', top: 12 * k, [lugar > 0 ? 'right' : 'left']: 12 * k, minWidth: 42 * k, height: 42 * k, alignItems: 'center', justifyContent: 'center',
            borderRadius: 10 * k, border: '1.5px solid rgba(168, 198, 236, .4)', ...(i ? { backgroundColor: '#030a13', color: '#e6f2f8' } : { backgroundColor: '#a8c6ec', color: '#030a13' }), fontFamily: 'Titulos', fontSize: 25 * k
        }, String(i + 1))] : [])
    );
}
// El color de las dos primeras portadas, el copo y el mazo. De atrás hacia adelante: la número 1 queda encima
function fondo(lista, obras, imagenes, m){
    const color = (o, alfa) => ((o && o.color) || '#2d5d8f') + alfa;
    const copo = m.carta * 1.94;
    return [
        caja({ position: 'absolute', inset: 0, backgroundImage: `linear-gradient(135deg, ${color(obras[0], '70')}, rgba(3, 10, 19, 0) 62%)` }),
        caja({ position: 'absolute', inset: 0, backgroundImage: `linear-gradient(225deg, ${color(obras[1] || obras[0], '3d')}, rgba(3, 10, 19, 0) 55%)` }),
        { type: 'img', props: { src: FONDO_COPO, width: copo, height: copo, style: { position: 'absolute', left: m.x - copo / 2, top: m.y - copo / 2, opacity: .3 } } },
        ...lugaresDe(obras).map((lugar, i) => carta(obras[i], imagenes[i], i, lugar, lista.numerada, m)).reverse()
    ];
}
const lugaresDe = obras => LUGARES[Math.min(obras.length, 5)];
const marca = k => [
    caja({ width: 38 * k, height: 38 * k, borderRadius: 11 * k, alignItems: 'center', justifyContent: 'center', backgroundImage: 'linear-gradient(135deg, #e6f2f8, #7cb3ea)' },
        { type: 'svg', props: { width: 24 * k, height: 24 * k, viewBox: '0 0 24 24', children: { type: 'path', props: { d: COPO, stroke: '#030a13', strokeWidth: 2.6, strokeLinecap: 'round', fill: 'none' } } } }),
    caja({ marginLeft: 14 * k, fontFamily: 'Titulos', fontSize: 27 * k, color: '#e6f2f8' }, 'Frozen Project')
];
const firma = (lista, estilo) => caja({ flexWrap: 'wrap', columnGap: 26, ...estilo },
    caja({ color: '#dbe8f5' }, `por ${conEstasLetras(lista.autor) || 'un lector'}`),
    caja({}, lista.obras.length === 1 ? '1 obra' : `${lista.obras.length} obras`));
const grande = (texto, tamanos) => caja({ fontFamily: 'Titulos', fontSize: tamanos[texto.length < 16 ? 0 : texto.length < 34 ? 1 : texto.length < 56 ? 2 : 3], lineHeight: 1.08, letterSpacing: '-.02em', color: '#eef6fb', overflowWrap: 'break-word' }, texto);
const hoja = (m, ...hijos) => caja({ position: 'relative', width: m.ancho, height: m.alto, backgroundColor: '#030a13', fontFamily: 'Texto', color: '#a9bfd8' }, ...hijos);

function disenarEnlace(lista, obras, imagenes){
    const titulo = conEstasLetras(lista.titulo);
    return hoja(ENLACE, ...fondo(lista, obras, imagenes, ENLACE),
        caja({ position: 'absolute', left: 726, top: 0, width: 420, height: ENLACE.alto, flexDirection: 'column', justifyContent: 'center', paddingBottom: 46 },
            ...(titulo.length > 2 ? [grande(titulo, [72, 60, 50, 42])] : []),
            firma(lista, { marginTop: 20, fontSize: 28 })
        ),
        caja({ position: 'absolute', left: 726, bottom: 48, alignItems: 'center' }, ...marca(1))
    );
}

// Debajo del mazo, el título y las obras una por una. Si son muchas, las primeras y cuántas faltan. Arriba y abajo
// queda aire: ahí ponen lo suyo Instagram y WhatsApp
function disenarHistoria(lista, obras, imagenes){
    const titulo = conEstasLetras(lista.titulo);
    const total = lista.obras.length;
    const nombradas = obras.slice(0, total > FILAS ? FILAS - 1 : FILAS);
    // Con muchas obras y un título de tres renglones, todo va más junto
    const lleno = nombradas.length > 6 && titulo.length > 40;
    const letra = nombradas.length > 8 ? (lleno ? 33 : 36) : nombradas.length > 6 ? (lleno ? 38 : 42) : 48;
    const alto = letra * (lleno ? 1.5 : 1.62);
    const fila = (o, i) => caja({ alignItems: 'center', height: alto },
        lista.numerada
            ? caja({ width: letra * 1.7, fontFamily: 'Titulos', fontSize: letra * 1.06, color: i ? '#7f9cc0' : '#a8c6ec' }, String(i + 1))
            : caja({ width: letra * 1.2 }, { type: 'svg', props: { width: letra * .6, height: letra * .6, viewBox: '0 0 24 24', children: { type: 'path', props: { d: COPO, stroke: '#7cb3ea', strokeWidth: 2.4, strokeLinecap: 'round', fill: 'none' } } } }),
        caja({ flex: 1, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: letra, color: i || !lista.numerada ? '#dbe8f5' : '#ffffff' }, conEstasLetras(o.titulo) || o.titulo)
    );
    return hoja(HISTORIA, ...fondo(lista, obras, imagenes, HISTORIA),
        caja({ position: 'absolute', left: 88, right: 88, top: 838, bottom: 170, flexDirection: 'column', justifyContent: 'space-between' },
            caja({ flexDirection: 'column' },
                ...(titulo.length > 2 ? [grande(titulo, [96, 80, 66, 56])] : []),
                firma(lista, { marginTop: 20, fontSize: 36 }),
                caja({ flexDirection: 'column', marginTop: 34, paddingTop: 24, borderTop: '2px solid rgba(168, 198, 236, .24)' },
                    ...nombradas.map(fila),
                    ...(total > nombradas.length ? [caja({ alignItems: 'center', height: alto, paddingLeft: letra * (lista.numerada ? 1.7 : 1.2), fontSize: letra * .92 }, `y ${total - nombradas.length} más`)] : [])
                )
            ),
            caja({ alignItems: 'center' }, ...marca(1.3), caja({ marginLeft: 'auto', fontSize: 28 }, SITIO.replace('https://', '')))
        )
    );
}

export async function GET(pedido){
    // Si algo falla, la imagen general del sitio
    const general = estado => new Response(null, { status: estado, headers: { Location: `${SITIO}/vista-previa.jpg`, 'Cache-Control': 'no-store' } });
    const codigo = codigoDe(pedido.url);
    const historia = /historia/.test(pedido.url);
    if (!codigo) return general(302);
    try {
        const lista = await pedirLista(codigo);
        // Con la versión de antes (o una inventada) se pasa a la de ahora, en lugar de dibujarla otra vez
        const v = new URL(pedido.url).searchParams.get('v');
        if (lista && v && v !== versionDe(lista)) return new Response(null, { status: 302, headers: { Location: `/l/${codigo}/${historia ? 'historia' : 'imagen'}.jpg?v=${versionDe(lista)}`, 'Cache-Control': 'public, max-age=0, s-maxage=60' } });
        const obras = lista ? await obrasDe(lista, FILAS) : [];
        if (!obras.length) return general(302);
        const [imagenes, fonts] = await Promise.all([Promise.all(lugaresDe(obras).map((l, i) => bajar(obras[i].portada))), cargarLetras()]);
        const { ancho, alto } = historia ? HISTORIA : ENLACE;
        const svg = await satori((historia ? disenarHistoria : disenarEnlace)(lista, obras, imagenes), { width: ancho, height: alto, fonts });
        const jpg = await sharp(Buffer.from(svg)).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
        // La de una privada se guarda solo un día. Si faltó alguna portada, cinco minutos: puede que después sí llegue
        const guardar = !imagenes.every(Boolean) ? 300 : lista.publica ? 604800 : 86400;
        return new Response(jpg, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': `public, max-age=${Math.min(guardar, 86400)}, s-maxage=${guardar}` } });
    } catch (error){
        console.error('La imagen de la lista', codigo, error);
        return general(302);
    }
}
