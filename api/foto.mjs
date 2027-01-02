/* ===================================
   FROZEN PROJECT: la foto de perfil de un lector (/foto/<código>, ver «rewrites» en vercel.json)
   La base guarda, chiquita, la foto que cada quien escogió mostrar (poner_foto y ver_foto, en supabase/esquema.sql).
   Aquí se vuelve a dibujar con sharp: así lo que llega al navegador de los demás es siempre una imagen limpia de
   192 × 192, aunque alguien haya guardado otra cosa sin usar la página. Vercel y el navegador la guardan una hora, así
   que casi nunca se hace dos veces. Si su dueño la quita o la cambia, deja de salir en la página en ese momento.
=================================== */
import sharp from 'sharp';
import { pedir } from './_base.mjs';

const LADO = 192;
const sinFoto = (segundos, estado = 404) => new Response(null, { status: estado, headers: { 'Cache-Control': segundos ? `public, max-age=0, s-maxage=${segundos}` : 'no-store' } });

export async function GET(pedido){
    // El código va en la dirección (/foto/<código>) y Vercel lo pasa como ?codigo=. Con algo más en la dirección no se
    // atiende: cada una contaría como otra foto, y habría que dibujarla de nuevo
    const { pathname, searchParams } = new URL(pedido.url);
    const codigo = searchParams.get('codigo') || pathname.replace('/foto/', '');
    if (!/^[A-Za-z0-9]{12}$/.test(codigo) || [...searchParams.keys()].some(k => k !== 'codigo')) return sinFoto(3600);
    let foto;
    try { foto = await pedir('ver_foto', { cual: codigo }); }
    catch (error){ return sinFoto(0, 503); }          // la base no respondió: la próxima vez se vuelve a intentar
    if (!foto) return sinFoto(60);
    try {
        const imagen = await sharp(Buffer.from(foto.datos, 'base64'), { limitInputPixels: 256 * 256 }).resize(LADO, LADO).webp({ quality: 84 }).toBuffer();
        return new Response(imagen, { headers: {
            'Content-Type': 'image/webp',
            'Cache-Control': 'public, max-age=3600, s-maxage=3600',
            'X-Content-Type-Options': 'nosniff',
            'X-Robots-Tag': 'noindex',          // las fotos de la gente no van a los buscadores
            'Access-Control-Allow-Origin': '*'
        } });
    } catch (error){ return sinFoto(3600); }          // no era una imagen de verdad
}
