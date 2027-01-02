/* Lo que comparten las funciones de api/: dónde está la página y cómo se le pide algo a la base */

// La dirección y la clave pública de la base: las mismas de cuenta.js, hechas para estar a la vista
const SUPABASE_URL = 'https://jbujqndemyxxnxznhvqe.supabase.co';
const SUPABASE_CLAVE = 'sb_publishable_e7wYrt7DYwAc8c7dN6A_iA_xwmqNJ-4';
export const SITIO = 'https://frozen-project.vercel.app';

// Una función de la base (supabase/esquema.sql), como la vería cualquiera sin cuenta
export async function pedir(funcion, datos){
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${funcion}`, {
        method: 'POST',
        headers: { apikey: SUPABASE_CLAVE, 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
        signal: AbortSignal.timeout(6000)
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
}
