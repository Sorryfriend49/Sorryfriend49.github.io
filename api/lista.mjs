/* ===================================
   FROZEN PROJECT: el enlace corto de una lista (/l/<código>, ver «rewrites» en vercel.json)
   La página es una sola y todo lo pinta el navegador, así que WhatsApp, Discord y los demás no sabrían qué
   lista es. Esta función responde una página mínima con su título, su descripción y su imagen
   (imagen-lista.mjs), y a las personas las pasa enseguida a #listas?lista=<código>.
   Una lista privada también muestra su vista previa: quien la manda ya compartió el enlace.
=================================== */
import { SITIO, codigoDe, pedirLista, obrasDe } from './_listas.mjs';

// Lo que escribe la gente sale siempre como texto
const seguro = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const enumerar = lista => lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`;

function pagina({ titulo, descripcion, imagen, destino, url }){
    return `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="dark">
    <meta name="theme-color" content="#030a13">
    <title>${seguro(titulo)} | Frozen Project</title>
    <meta name="description" content="${seguro(descripcion)}">
    <meta name="robots" content="noindex">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Frozen Project">
    <meta property="og:title" content="${seguro(titulo)}">
    <meta property="og:description" content="${seguro(descripcion)}">
    <meta property="og:url" content="${seguro(url)}">
    <meta property="og:locale" content="es_CO">
    <meta property="og:image" content="${seguro(imagen)}">
    <meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <script>location.replace(${JSON.stringify(destino)})</script>
    <noscript><meta http-equiv="refresh" content="0; url=${seguro(destino)}"></noscript>
    <style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#030a13;font-family:system-ui,sans-serif}a{color:#a8c6ec}</style>
</head>
<body><a href="${seguro(destino)}">Abrir la lista en Frozen Project</a></body>
</html>
`;
}
const responder = (datos, estado, guardar) => new Response(pagina(datos), {
    status: estado,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': guardar, 'X-Robots-Tag': 'noindex' }
});

export async function GET(pedido){
    const codigo = codigoDe(pedido.url);
    const generica = { titulo: 'Una lista en Frozen Project', descripcion: 'Tops y recomendaciones de manga, manhwa y manhua hechas por lectores.', imagen: `${SITIO}/vista-previa.jpg`, destino: codigo ? `/#listas?lista=${codigo}` : '/#listas', url: `${SITIO}/#listas` };
    if (!codigo) return responder(generica, 404, 'public, s-maxage=3600');
    let lista;
    try { lista = await pedirLista(codigo); }
    // La base no respondió: se abre igual, y la página dirá qué pasó
    catch (error){ return responder(generica, 200, 'no-store'); }
    if (!lista) return responder(generica, 404, 'public, s-maxage=60');

    const obras = await obrasDe(lista, 3).catch(() => []);
    const cuantas = lista.obras.length === 1 ? '1 obra' : `${lista.obras.length} obras`;
    const resto = obras.length ? `: ${enumerar(obras.map(o => o.titulo))}${lista.obras.length > obras.length ? '…' : '.'}` : '.';
    return responder({
        titulo: lista.titulo,
        descripcion: `Por ${lista.autor}, con ${cuantas}${resto}${lista.descripcion ? ` ${lista.descripcion.replace(/\s+/g, ' ').slice(0, 160)}` : ''}`,
        // La fecha del último cambio va en la dirección: si la lista cambia, su imagen también
        imagen: `${SITIO}/l/${codigo}/imagen.jpg?v=${Date.parse(lista.cambiada).toString(36)}`,
        destino: `/#listas?lista=${codigo}`,
        url: `${SITIO}/l/${codigo}`
    }, 200, 'public, max-age=0, s-maxage=60');
}
