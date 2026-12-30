/* Lo que comparten el enlace corto de una lista (lista.mjs) y su imagen (imagen-lista.mjs) */
import { readFile } from 'node:fs/promises';

// La dirección y la clave pública de la base: las mismas de cuenta.js, hechas para estar a la vista
const SUPABASE_URL = 'https://jbujqndemyxxnxznhvqe.supabase.co';
const SUPABASE_CLAVE = 'sb_publishable_e7wYrt7DYwAc8c7dN6A_iA_xwmqNJ-4';
export const SITIO = 'https://frozen-project.vercel.app';

// El código va en la dirección: /l/<código>, y así llega también si Vercel lo pasa como ?codigo=
export const codigoDe = url => (/(?:\/l\/|[?&]codigo=)([A-Za-z0-9]{12})(?![A-Za-z0-9])/.exec(url) || [])[1] || null;

// Cambia cada vez que se guarda la lista. Va en la dirección de sus imágenes (?v=): así nunca se ve una vieja
export const versionDe = lista => Date.parse(lista.cambiada).toString(36);

// La lista, como la vería cualquiera con el enlace; null si no existe
export async function pedirLista(codigo){
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/ver_lista`, {
        method: 'POST',
        headers: { apikey: SUPABASE_CLAVE, 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo }),
        signal: AbortSignal.timeout(6000)
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
}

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
