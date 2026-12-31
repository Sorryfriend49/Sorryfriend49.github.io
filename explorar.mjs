// Temporal: busca en qué sitios hay buena portada (y puntaje) de cada novela coreana o china. Solo consulta.
import { readFileSync, writeFileSync } from 'node:fs';
const AGENTE = 'FrozenProject/1.0 (+https://frozen-project.vercel.app)';
const dormir = ms => new Promise(r => setTimeout(r, ms));
const PAUSA = { 'api.mangaupdates.com': 1100, 'api.myanimelist.net': 700, 'kitsu.io': 400, 'openlibrary.org': 1000, 'covers.openlibrary.org': 400, 'api.bgm.tv': 900 };
const ultima = new Map();
async function pedir(url, op = {}){
    const sitio = new URL(url).host;
    for (let i = 1; i <= 3; i++){
        const falta = (ultima.get(sitio) || 0) + (PAUSA[sitio] || 200) - Date.now();
        if (falta > 0) await dormir(falta);
        ultima.set(sitio, Date.now());
        try {
            const r = await fetch(url, { ...op, headers: { 'User-Agent': AGENTE, Accept: 'application/json', ...(op.headers || {}) }, signal: AbortSignal.timeout(30000) });
            if (r.ok) return op.crudo ? Buffer.from(await r.arrayBuffer()) : r.json();
            if (r.status === 404) return null;
            if (i === 3){ console.log('  ', r.status, url.slice(0, 140)); return null; }
        } catch (e){ if (i === 3){ console.log('  ', e.message, url.slice(0, 140)); return null; } }
        await dormir(3000 * i);
    }
}
export function medidas(b){
    if (!b || b.length < 30) return [0, 0];
    if (b[0] === 0x89 && b[1] === 0x50) return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP'){
        const t = b.toString('ascii', 12, 16);
        if (t === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
        if (t === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
        const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1];
    }
    for (let i = 2; i < b.length - 9;){
        if (b[i] !== 0xff){ i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
        i += 2 + b.readUInt16BE(i + 2);
    }
    return [0, 0];
}
const medir = async url => url ? medidas(await pedir(url, { crudo: true })) : [0, 0];
const ACLARACION = /\s*[(（][^()（）]*[)）]\s*/g;
const limpio = t => String(t || '').replace(ACLARACION, ' ').trim();
const norma = t => { const x = limpio(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/[’'`]/g, ''); return x.replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); };

// 1. Los títulos que faltan, en MangaUpdates
const candidatas = JSON.parse(readFileSync('candidatas.json'));
const tengo = new Set(candidatas.map(c => c.mu));
const busquedas = [];
for (const q of readFileSync('buscar.txt', 'utf8').split('\n').map(x => x.trim()).filter(Boolean)){
    const r = await pedir('https://api.mangaupdates.com/v1/series/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ search: q, type: ['Novel'], perpage: 5 }) });
    const res = ((r && r.results) || []).map(x => ({ id: x.record.series_id, titulo: x.record.title, hit: x.hit_title, anio: x.record.year, votos: x.record.rating_votes }));
    const n = norma(q);
    const igual = res.find(x => norma(x.titulo) === n || norma(x.hit) === n) || null;
    busquedas.push({ q, igual, res: res.slice(0, 3) });
}
writeFileSync('busquedas.json', JSON.stringify(busquedas));
console.log('buscadas', busquedas.length, 'con el mismo nombre', busquedas.filter(b => b.igual).length);
const detalles = {};
for (const id of new Set(busquedas.filter(b => b.igual).map(b => b.igual.id))){
    if (tengo.has(id)) continue;
    const s = await pedir(`https://api.mangaupdates.com/v1/series/${id}`);
    if (!s) continue;
    detalles[id] = s;
    candidatas.push({ mu: id, titulo: s.title, otros: (s.associated || []).map(a => a.title), anio: s.year, autores: (s.authors || []).map(a => a.name), generos: (s.genres || []).map(g => g.genre), imagen: s.image && s.image.url && s.image.url.original, ancho: s.image && s.image.width, alto: s.image && s.image.height, ingles: (s.publishers || []).filter(p => p.type === 'English').map(p => p.publisher_name) });
}
writeFileSync('detalles-extra.json', JSON.stringify(detalles));
console.log('candidatas', candidatas.length);

// 2. Cada sitio va por su lado (cada uno con su pausa)
const salida = Object.fromEntries(candidatas.map(c => [c.mu, { titulo: c.titulo, anio: c.anio, muAncho: c.ancho, muAlto: c.alto }]));
const nativos = c => c.otros.filter(t => /[\p{Script=Hangul}\p{Script=Han}]/u.test(t) && !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t)).map(limpio).filter(t => t.length >= 2);
const latinos = c => [...new Set([c.titulo, ...c.otros].filter(t => /[a-z]/i.test(t) && !/[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(t)).map(limpio))];
const CAMPOS = 'id,title,main_picture,alternative_titles,start_date,end_date,mean,num_list_users,num_scoring_users,media_type,status,genres,num_volumes,num_chapters,authors{first_name,last_name},nsfw';
async function mal(){
    let n = 0;
    for (const c of candidatas){
        const nombres = new Set([c.titulo, ...c.otros].map(norma).filter(Boolean));
        for (const q of [...latinos(c).slice(0, 2), ...nativos(c).slice(0, 1)]){
            if (q.length < 3) continue;
            const d = await pedir(`https://api.myanimelist.net/v2/manga?q=${encodeURIComponent(q.slice(0, 64))}&limit=15&nsfw=true&fields=${CAMPOS}`, { headers: { 'X-MAL-CLIENT-ID': process.env.MAL_CLIENT_ID } });
            const x = ((d && d.data) || []).map(y => y.node).filter(y => /novel/.test(y.media_type))
                .find(y => [y.title, (y.alternative_titles || {}).en, (y.alternative_titles || {}).ja, ...((y.alternative_titles || {}).synonyms || [])].filter(Boolean).some(t => nombres.has(norma(t))));
            if (x){ salida[c.mu].mal = x; n++; break; }
        }
    }
    console.log('MAL', n);
    let k = 0;
    for (const c of candidatas){
        const x = salida[c.mu].mal; if (!x) continue;
        const r = await pedir(`https://kitsu.io/api/edge/mappings?filter[externalSite]=myanimelist/manga&filter[externalId]=${x.id}&include=item`, { headers: { Accept: 'application/vnd.api+json' } });
        const m = ((r && r.included) || []).find(i => i.type === 'manga');
        if (m){ k++; const p = m.attributes.posterImage || {}; salida[c.mu].kitsu = { id: m.id, media: m.attributes.averageRating, votos: Object.values(m.attributes.ratingFrequencies || {}).reduce((a, b) => a + Number(b || 0), 0), original: p.original, large: p.large, dim: p.meta && p.meta.dimensions && p.meta.dimensions.large }; }
        const g = x.main_picture && x.main_picture.large;
        if (g) salida[c.mu].malMedidas = await medir(g);
    }
    console.log('Kitsu', k);
}
async function abierta(){
    let n = 0;
    for (const c of candidatas){
        const nombres = new Set([c.titulo, ...c.otros].map(norma).filter(Boolean));
        for (const q of latinos(c).slice(0, 2)){
            const d = await pedir(`https://openlibrary.org/search.json?title=${encodeURIComponent(q)}&fields=key,title,author_name,cover_i,edition_count,first_publish_year,language,subject&limit=8`);
            const x = ((d && d.docs) || []).filter(y => y.cover_i && [...nombres].some(t => t.length >= 6 && (norma(y.title) === t || norma(y.title).startsWith(t + ' ')))).slice(0, 4);
            if (x.length){
                n++;
                salida[c.mu].ol = [];
                for (const y of x){ const info = await pedir(`https://covers.openlibrary.org/b/id/${y.cover_i}.json`); salida[c.mu].ol.push({ t: y.title, a: y.author_name, c: y.cover_i, e: y.edition_count, y: y.first_publish_year, l: y.language, w: info && info.width, h: info && info.height, s: (y.subject || []).slice(0, 6) }); }
                break;
            }
        }
    }
    console.log('Open Library', n);
}
async function bangumi(){
    let n = 0;
    for (const c of candidatas){
        const nombres = new Set([c.titulo, ...c.otros].map(norma).filter(Boolean));
        for (const q of nativos(c).slice(0, 2)){
            const d = await pedir('https://api.bgm.tv/v0/search/subjects?limit=8', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keyword: q, filter: { type: [1] } }) });
            const x = ((d && d.data) || []).filter(y => [y.name, y.name_cn].filter(Boolean).some(t => nombres.has(norma(t)))).slice(0, 4);
            if (x.length){
                n++;
                salida[c.mu].bgm = [];
                for (const y of x) salida[c.mu].bgm.push({ id: y.id, n: y.name, cn: y.name_cn, plat: y.platform, f: y.date, img: y.images && y.images.large, m: await medir(y.images && y.images.large), r: y.rating && [y.rating.score, y.rating.total], nsfw: y.nsfw, serie: y.series });
                break;
            }
        }
    }
    console.log('Bangumi', n);
}
await Promise.all([mal(), abierta(), bangumi()].map(p => p.catch(e => console.log('falló', e.message))));
writeFileSync('salida.json', JSON.stringify(salida));
console.log('listo');
