/* ===================================
   FROZEN PROJECT: mira si una foto de perfil tiene contenido para adultos, sin mandarla a ninguna parte
   La usa perfil.js antes de mostrarles tu foto a los demás. Corre aparte (es un Worker), para no trabar la página, y
   solo se baja cuando alguien escoge una foto para mostrarla.
   El modelo es el de NSFW JS (MobileNetV2 de 224 × 224, licencia MIT: ver LICENSE-revisor-fotos.txt). En lugar de la
   librería que suele correrlo, que es mucho más grande, aquí abajo está lo único que le hace falta. Da lo mismo.
   Sus números van en revisor-fotos.bin, comprimidos con gzip y en este orden:
     1. por capa, en float32: [mínimo, paso] de sus pesos y, por canal que sale, cuánto multiplica y cuánto suma
     2. por capa, sus pesos en un byte cada uno (peso = mínimo + byte × paso), agrupados por canal que sale
   Recibe { pesos: dónde está ese archivo, pixeles: los 224 × 224 de la foto, en RGBA } y responde
   { adultos: qué tanto parece serlo, de 0 a 1 }, o { error } si no pudo.
=================================== */
const LADO = 224;
// Los bloques de la red: canales que salen y si achica a la mitad
const BLOQUES = [[24, 1], [24], [32, 1], [32], [32], [64, 1], [64], [64], [64], [96], [96], [96], [160, 1], [160], [160], [320]];
// Cada capa: [cuántos pesos, cuántos canales salen]
const CAPAS = [[9 * 3 * 32, 32], [9 * 32, 32], [32 * 16, 16]];
BLOQUES.reduce((entran, [salen]) => { CAPAS.push([entran * entran * 6, entran * 6], [9 * entran * 6, entran * 6], [entran * 6 * salen, salen]); return salen; }, 16);
CAPAS.push([320 * 1280, 1280], [1280 * 256, 256], [256 * 128, 128], [128 * 5, 5]);

async function traer(direccion){
    const r = await fetch(direccion);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const datos = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const sueltos = CAPAS.reduce((n, [, salen]) => n + 2 + 2 * salen, 0);
    const numeros = new Float32Array(datos, 0, sueltos);
    const bytes = new Uint8Array(datos, sueltos * 4);
    let i = 0, j = 0;
    return CAPAS.map(([cuantos, salen]) => {
        const [minimo, paso] = [numeros[i], numeros[i + 1]];
        const capa = { salen, pesos: Float32Array.from(bytes.subarray(j, j += cuantos), b => minimo + b * paso), por: numeros.subarray(i + 2, i + 2 + salen), mas: numeros.subarray(i + 2 + salen, i + 2 + 2 * salen) };
        i += 2 + 2 * salen;
        return capa;
    });
}

// Los datos van por canal: primero todos los puntos del canal 0, después los del 1…
const tope6 = (x, limitar) => limitar ? (x < 0 ? 0 : x > 6 ? 6 : x) : x;
// Mezcla los canales de cada punto (convolución de 1 × 1)
function mezclar(datos, capa, limitar){
    const { salen, pesos, por, mas } = capa;
    const entran = pesos.length / salen, puntos = datos.length / entran;
    const sale = new Float32Array(salen * puntos);
    for (let s = 0; s < salen; s++){
        const canal = sale.subarray(s * puntos, (s + 1) * puntos);
        let e = 0;
        for (; e + 3 < entran; e += 4){          // de a cuatro: la mitad del tiempo
            const w = s * entran + e, a = e * puntos, b = a + puntos, c = b + puntos, d = c + puntos;
            const wa = pesos[w], wb = pesos[w + 1], wc = pesos[w + 2], wd = pesos[w + 3];
            for (let p = 0; p < puntos; p++) canal[p] += wa * datos[a + p] + wb * datos[b + p] + wc * datos[c + p] + wd * datos[d + p];
        }
        for (; e < entran; e++) for (let p = 0, w = pesos[s * entran + e], a = e * puntos; p < puntos; p++) canal[p] += w * datos[a + p];
        for (let p = 0; p < puntos; p++) canal[p] = tope6(canal[p] * por[s] + mas[s], limitar);
    }
    return sale;
}
// Mira cada punto con sus vecinos (convolución de 3 × 3). porCanal: cada canal por su lado. achica: salta de a dos
function vecinos(datos, lado, capa, porCanal, achica){
    const { salen, pesos, por, mas } = capa;
    const entran = datos.length / (lado * lado), paso = achica ? 2 : 1, borde = achica ? 0 : 1, queda = lado / paso, ancho = lado + 2;
    const marco = new Float32Array(ancho * ancho), sale = new Float32Array(salen * queda * queda);      // marco: el canal con ceros alrededor
    for (let e = 0; e < entran; e++){
        for (let y = 0; y < lado; y++) marco.set(datos.subarray((e * lado + y) * lado, (e * lado + y + 1) * lado), (y + borde) * ancho + borde);
        for (let s = porCanal ? e : 0; s < (porCanal ? e + 1 : salen); s++){
            const w = (porCanal ? s : s * entran + e) * 9, [a, b, c, d, f, g, h, i, k] = pesos.subarray(w, w + 9);
            let hasta = s * queda * queda;
            for (let y = 0; y < queda; y++) for (let x = 0, p = y * paso * ancho; x < queda; x++, p += paso, hasta++)
                sale[hasta] += a * marco[p] + b * marco[p + 1] + c * marco[p + 2] + d * marco[p + ancho] + f * marco[p + ancho + 1] + g * marco[p + ancho + 2] + h * marco[p + 2 * ancho] + i * marco[p + 2 * ancho + 1] + k * marco[p + 2 * ancho + 2];
        }
    }
    for (let s = 0, p = 0; s < salen; s++) for (const fin = p + queda * queda; p < fin; p++) sale[p] = tope6(sale[p] * por[s] + mas[s], true);
    return sale;
}

function mirar(capas, pixeles){
    let n = 0, lado = LADO;
    const sigue = () => capas[n++];
    let datos = new Float32Array(3 * LADO * LADO);
    for (let p = 0; p < LADO * LADO; p++) for (let c = 0; c < 3; c++) datos[c * LADO * LADO + p] = pixeles[p * 4 + c] / 255;
    datos = vecinos(datos, lado, sigue(), false, true);
    lado /= 2;
    datos = mezclar(vecinos(datos, lado, sigue(), true, false), sigue(), false);
    BLOQUES.forEach(([, achica]) => {
        const antes = datos;
        datos = mezclar(vecinos(mezclar(datos, sigue(), true), lado, sigue(), true, achica), sigue(), false);
        if (achica) lado /= 2;
        else if (antes.length === datos.length) for (let p = 0; p < datos.length; p++) datos[p] += antes[p];
    });
    datos = mezclar(datos, sigue(), true);
    const puntos = lado * lado;
    datos = Float32Array.from({ length: datos.length / puntos }, (_, c) => datos.subarray(c * puntos, (c + 1) * puntos).reduce((a, b) => a + b) / puntos);
    datos = mezclar(datos, sigue(), false).map(x => Math.max(0, x));
    datos = mezclar(datos, sigue(), false).map(x => Math.max(0, x));
    const notas = mezclar(datos, sigue(), false);
    const mayor = Math.max(...notas), total = notas.reduce((s, x) => s + Math.exp(x - mayor), 0);
    return notas.map(x => Math.exp(x - mayor) / total);          // dibujo, dibujo para adultos, nada raro, foto para adultos, provocativa
}

self.onmessage = async ({ data: { pesos, pixeles } }) => {
    try {
        const [, dibujo, , foto] = mirar(await traer(pesos), pixeles);
        self.postMessage({ adultos: dibujo + foto });
    } catch (error){ self.postMessage({ error: String(error) }); }
};
