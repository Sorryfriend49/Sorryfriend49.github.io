/* Lo que comparten el enlace corto de una lista (lista.mjs) y su imagen (imagen-lista.mjs) */
import { readFile } from 'node:fs/promises';
import { pedir } from './_base.mjs';

export { SITIO } from './_base.mjs';

// El código va en la dirección: /l/<código>, y así llega también si Vercel lo pasa como ?codigo=
export const codigoDe = url => (/(?:\/l\/|[?&]codigo=)([A-Za-z0-9]{12})(?![A-Za-z0-9])/.exec(url) || [])[1] || null;

// Cambia cada vez que se guarda la lista. Va en la dirección de sus imágenes (?v=): así nunca se ve una vieja
export const versionDe = lista => Date.parse(lista.cambiada).toString(36);

// La lista, como la vería cualquiera con el enlace; null si no existe
export const pedirLista = codigo => pedir('ver_lista', { codigo });

// Títulos, colores y portadas de las obras: del mismo archivo que usa la página
let catalogo = null;
export async function obrasDe(lista, maximo){
    if (!catalogo){
        const datos = JSON.parse(await readFile(new URL('../datos/lista.json', import.meta.url), 'utf8'));
        const completa = p => /^https?:/.test(p) ? p : (datos.portadas || '') + p;
        catalogo = new Map(datos.obras.map(o => [o.id, { titulo: o.titulo, color: o.color, portada: completa(o.portadaGrande || o.portada).replace('/cover/medium/', '/cover/large/') }]));
    }
    return lista.obras.map(x => catalogo.get(x.obra)).filter(Boolean).slice(0, maximo);
}
