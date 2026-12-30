/* ===================================
   FROZEN PROJECT: la imagen de una lista (/l/<código>/imagen.jpg, ver «rewrites» en vercel.json)
   Es lo que se ve al mandar el enlace por WhatsApp o Discord: el mazo con sus cinco primeras portadas, el título y
   quién la hizo. satori pasa el diseño a SVG y sharp lo guarda en JPG, que pesa poco (WhatsApp no muestra las
   muy pesadas). Vercel la guarda: solo se vuelve a hacer si la lista cambia (?v=, en lista.mjs).
=================================== */
import { readFile } from 'node:fs/promises';
import satori from 'satori';
import sharp from 'sharp';
import { SITIO, codigoDe, pedirLista, obrasDe } from './_listas.mjs';

const ANCHO = 1200, ALTO = 630;
const ALTO_CARTA = 372, ANCHO_CARTA = 248;
const CENTRO = { x: 344, y: 300 };         // el de la portada número 1
const LUGARES = [[], [0], [-.5, .5], [0, -1, 1], [-.5, .5, -1.5, 1.5], [0, -1, 1, -2, 2]];      // como en listas.js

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
        const tipo = r.headers.get('content-type') || '';
        if (!r.ok || !/^image\/(jpeg|png)/.test(tipo)) return null;
        return `data:${tipo};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
    } catch (error){ return null; }
}

function carta(o, imagen, i, lugar, numerada){
    const giro = lugar * 10.5 * Math.PI / 180;
    const talla = 1 - Math.abs(lugar) * .06;
    const radio = 1.4 * ALTO_CARTA;
    return caja({
        position: 'absolute',
        left: CENTRO.x - ANCHO_CARTA / 2 + talla * radio * Math.sin(giro),
        top: CENTRO.y - ALTO_CARTA / 2 + radio * (1 - talla * Math.cos(giro)),
        width: ANCHO_CARTA, height: ALTO_CARTA,
        borderRadius: 18, border: '2px solid rgba(230, 242, 248, .42)', overflow: 'hidden',
        backgroundColor: o.color || '#24507d',
        boxShadow: '0 22px 48px rgba(2, 6, 13, .75)',
        transform: `rotate(${lugar * 10.5}deg) scale(${talla})`
    },
        ...(imagen ? [{ type: 'img', props: { src: imagen, width: ANCHO_CARTA, height: ALTO_CARTA, style: { objectFit: 'cover' } } }] : []),
        ...(lugar ? [caja({ position: 'absolute', inset: 0, backgroundColor: `rgba(3, 10, 19, ${Math.abs(lugar) * .15})` })] : []),
        ...(numerada ? [caja({
            position: 'absolute', top: 12, [lugar > 0 ? 'right' : 'left']: 12, minWidth: 42, height: 42, alignItems: 'center', justifyContent: 'center',
            borderRadius: 10, border: '1.5px solid rgba(168, 198, 236, .4)', backgroundColor: '#030a13', color: '#e6f2f8', fontFamily: 'Titulos', fontSize: 25
        }, String(i + 1))] : [])
    );
}

function disenar(lista, obras, imagenes){
    const lugares = LUGARES[obras.length];
    const titulo = conEstasLetras(lista.titulo);
    const largo = titulo.length;
    const color = (o, alfa) => ((o && o.color) || '#2d5d8f') + alfa;
    return caja({ position: 'relative', width: ANCHO, height: ALTO, backgroundColor: '#030a13', fontFamily: 'Texto', color: '#a9bfd8' },
        caja({ position: 'absolute', inset: 0, backgroundImage: `linear-gradient(135deg, ${color(obras[0], '70')}, rgba(3, 10, 19, 0) 62%)` }),
        caja({ position: 'absolute', inset: 0, backgroundImage: `linear-gradient(225deg, ${color(obras[1] || obras[0], '3d')}, rgba(3, 10, 19, 0) 55%)` }),
        { type: 'img', props: { src: FONDO_COPO, width: 720, height: 720, style: { position: 'absolute', left: CENTRO.x - 360, top: CENTRO.y - 360, opacity: .3 } } },
        // De atrás hacia adelante: la número 1 queda encima
        ...obras.map((o, i) => carta(o, imagenes[i], i, lugares[i], lista.numerada)).reverse(),
        caja({ position: 'absolute', left: 726, top: 0, width: 420, height: ALTO, flexDirection: 'column', justifyContent: 'center', paddingBottom: 46 },
            ...(titulo.length > 2 ? [caja({ fontFamily: 'Titulos', fontSize: largo < 16 ? 72 : largo < 34 ? 60 : largo < 56 ? 50 : 42, lineHeight: 1.08, letterSpacing: '-.02em', color: '#eef6fb', overflowWrap: 'break-word' }, titulo)] : []),
            caja({ marginTop: 20, fontSize: 28, flexWrap: 'wrap', columnGap: 26 },
                caja({ color: '#dbe8f5' }, `por ${conEstasLetras(lista.autor) || 'un lector'}`),
                caja({}, lista.obras.length === 1 ? '1 obra' : `${lista.obras.length} obras`))
        ),
        caja({ position: 'absolute', left: 726, bottom: 48, alignItems: 'center' },
            caja({ width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundImage: 'linear-gradient(135deg, #e6f2f8, #7cb3ea)' },
                { type: 'svg', props: { width: 24, height: 24, viewBox: '0 0 24 24', children: { type: 'path', props: { d: COPO, stroke: '#030a13', strokeWidth: 2.6, strokeLinecap: 'round', fill: 'none' } } } }),
            caja({ marginLeft: 14, fontFamily: 'Titulos', fontSize: 27, color: '#e6f2f8' }, 'Frozen Project')
        )
    );
}

export async function GET(pedido){
    // Si algo falla, la imagen general del sitio
    const general = estado => new Response(null, { status: estado, headers: { Location: `${SITIO}/vista-previa.jpg`, 'Cache-Control': 'no-store' } });
    const codigo = codigoDe(pedido.url);
    if (!codigo) return general(302);
    try {
        const lista = await pedirLista(codigo);
        const obras = lista ? await obrasDe(lista, 5) : [];
        if (!obras.length) return general(302);
        const [imagenes, fonts] = await Promise.all([Promise.all(obras.map(o => bajar(o.portada))), cargarLetras()]);
        const svg = await satori(disenar(lista, obras, imagenes), { width: ANCHO, height: ALTO, fonts });
        const jpg = await sharp(Buffer.from(svg)).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
        // Si faltó alguna portada, se guarda poco: la próxima vez puede que sí llegue
        const guardar = imagenes.every(Boolean) ? 'public, max-age=86400, s-maxage=31536000' : 'public, max-age=60, s-maxage=300';
        return new Response(jpg, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': guardar } });
    } catch (error){
        console.error('La imagen de la lista', codigo, error);
        return general(302);
    }
}
