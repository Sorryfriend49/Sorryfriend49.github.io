/* ===================================
   FROZEN PROJECT: las versiones de los archivos (?v=) y la caché del navegador
   Los estilos, los scripts, las letras, el copo de Inicio y los iconos se piden con la huella de su
   contenido, por ejemplo styles.css?v=3f9a1c2b. Mientras un archivo no cambia, su dirección es la misma
   y el navegador lo guarda un año sin volver a preguntar; cuando cambia, cambia su huella y el navegador
   baja el nuevo.
   Este programa:
   - escribe la huella de cada archivo en quienes lo piden: las páginas, los estilos y los scripts de
     la raíz, y la plantilla de las páginas de las obras (scripts/paginas.mjs);
   - deja en vercel.json una regla por archivo: solo la versión publicada se guarda un año. Si se pide
     otra (una página abierta desde antes, o el instante en que Vercel cambia de una versión a la
     siguiente), se responde lo que hay pero sin guardarlo. Así nadie se queda con un archivo viejo
     bajo el nombre del nuevo.
   No hay números que subir a mano. Después de editar un archivo de la página:
       node scripts/versiones.mjs
   Si se olvida, GitHub lo corre al subir el cambio y guarda la corrección (.github/workflows/k6.yml).
   Con --revisar solo avisa qué falta, sin escribir nada.
=================================== */
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const VERCEL = 'vercel.json';
const UN_ANIO = 'public, max-age=31536000, immutable';
// Además de lo que hay en la raíz, la plantilla de las páginas de las obras (pide obra.js)
const TAMBIEN_PIDEN = ['scripts/paginas.mjs'];
// "archivo.ext?v=versión", propio (no de otro sitio) y con o sin «/» al principio
const PEDIDO = /(?<=["'(`\s])(\/?)((?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:css|js|mp4|webm|webp|avif|jpg|png|svg|woff2))\?v=([0-9A-Za-z][\w.-]*)/g;

const sinRetornos = texto => texto.replace(/\r\n/g, '\n');

// Los textos cuentan igual con saltos de línea de Windows o de Linux: si no, la huella cambiaría según el PC
export function huella(archivo, contenido){
    const texto = /\.(css|js|svg)$/.test(archivo) ? sinRetornos(contenido.toString('utf8')) : contenido;
    return createHash('sha256').update(texto).digest('hex').slice(0, 8);
}

const esDeVersion = regla => (regla.has || []).some(h => h.type === 'query' && h.key === 'v');

// vercel.json con una regla por línea; las demás reglas y opciones se dejan como están
function armarConfig(config, versiones){
    const { headers = [], ...resto } = config;
    const reglas = [
        ...headers.filter(r => !esDeVersion(r)),
        ...[...versiones.keys()].sort().map(archivo => ({
            source: `/${archivo}`,
            has: [{ type: 'query', key: 'v', value: { eq: versiones.get(archivo) } }],
            headers: [{ key: 'Cache-Control', value: UN_ANIO }]
        }))
    ];
    const partes = Object.entries(resto).map(([clave, valor]) => `  ${JSON.stringify(clave)}: ${JSON.stringify(valor, null, 2).replace(/\n/g, '\n  ')}`);
    partes.push(`  "headers": [\n${reglas.map(r => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]`);
    return `{\n${partes.join(',\n')}\n}\n`;
}

export async function ponerVersiones({ raiz, escribir = true } = {}){
    const ruta = nombre => join(raiz, nombre);
    const piden = [...(await readdir(raiz)).filter(n => /\.(html|css|js)$/.test(n)).sort(), ...TAMBIEN_PIDEN];
    const antes = new Map();
    for (const nombre of piden) antes.set(nombre, await readFile(ruta(nombre), 'utf8'));
    const textos = new Map(antes);

    const versiones = new Map();    // archivo -> su huella
    const cambiadas = new Map();    // archivo -> la versión que tenía escrita
    const enCurso = new Set();

    async function version(archivo, quien){
        if (versiones.has(archivo)) return;
        if (enCurso.has(archivo)) throw new Error(`${quien} y ${archivo} se piden entre sí con ?v=`);
        enCurso.add(archivo);
        // Si este también pide otros (styles.css pide copo.svg), primero van las de esos:
        // cambian su contenido y, con él, su huella
        if (textos.has(archivo)) await ponerEn(archivo);
        const contenido = textos.has(archivo) ? textos.get(archivo) : await readFile(ruta(archivo)).catch(() => {
            throw new Error(`${quien} pide ${archivo}, que no existe`);
        });
        versiones.set(archivo, huella(archivo, contenido));
    }

    async function ponerEn(nombre){
        for (const [, , archivo] of textos.get(nombre).matchAll(PEDIDO)) await version(archivo, nombre);
        textos.set(nombre, textos.get(nombre).replace(PEDIDO, (_, barra, archivo, vieja) => {
            const nueva = versiones.get(archivo);
            if (vieja !== nueva) cambiadas.set(archivo, vieja);
            return `${barra}${archivo}?v=${nueva}`;
        }));
    }

    for (const nombre of piden) await ponerEn(nombre);

    const configAntes = await readFile(ruta(VERCEL), 'utf8').catch(error => { if (error.code === 'ENOENT') return ''; throw error; });
    antes.set(VERCEL, sinRetornos(configAntes));
    textos.set(VERCEL, armarConfig(configAntes ? JSON.parse(configAntes) : { $schema: 'https://openapi.vercel.sh/vercel.json' }, versiones));

    const archivos = [...textos.keys()].filter(nombre => textos.get(nombre) !== antes.get(nombre));
    if (escribir) for (const nombre of archivos) await writeFile(ruta(nombre), textos.get(nombre));
    return { versiones, cambiadas, archivos };
}

// node scripts/versiones.mjs [--revisar]
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
    const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
    const soloRevisar = process.argv.includes('--revisar');
    ponerVersiones({ raiz, escribir: !soloRevisar }).then(({ versiones, cambiadas, archivos }) => {
        if (!archivos.length){
            console.log(`Las versiones están al día (${versiones.size} archivos).`);
            return;
        }
        for (const [archivo, vieja] of cambiadas) console.log(`  ${archivo}: ${vieja} → ${versiones.get(archivo)}`);
        if (soloRevisar){
            console.log(`Falta poner al día: ${archivos.join(', ')}. Corre: node scripts/versiones.mjs`);
            process.exitCode = 1;
        } else console.log(`Al día en: ${archivos.join(', ')}.`);
    }).catch(error => {
        console.error('Error:', error.message);
        process.exit(1);
    });
}
