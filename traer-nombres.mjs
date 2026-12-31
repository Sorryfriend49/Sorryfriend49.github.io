// Temporal: baja de MangaUpdates los otros nombres de cada manga, manhwa y manhua del catálogo. No guarda nada en el repositorio.
import { readFile } from 'node:fs/promises';
const ids = JSON.parse(await readFile('datos/ids.json', 'utf8')).obras;
const obras = JSON.parse(await readFile('obras.json', 'utf8')).obras;
const dormir = ms => new Promise(l => setTimeout(l, ms));
let n = 0, mal = 0;
for (const o of obras){
  const g = ids[String(o.ids.anilist)];
  if (!g || !g.mangaupdates) continue;
  for (let intento = 1; intento <= 3; intento++){
    try {
      const r = await fetch('https://api.mangaupdates.com/v1/series/' + g.mangaupdates, { headers: { 'User-Agent': 'FrozenProject/1.0 (+https://github.com/Sorryfriend49/Sorryfriend49.github.io)', Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
      if (r.status === 429 || r.status >= 500){ await dormir(10000 * intento); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const s = await r.json();
      console.log('NOMBRES ' + JSON.stringify([o.ids.anilist, o.tipo, o.titulo, (s.associated || []).map(x => x.title)]));
      n++; break;
    } catch (e){ if (intento === 3){ mal++; console.log('falló', o.titulo, e.message); } else await dormir(2000 * intento); }
  }
  await dormir(1100);
}
console.log(`Listo: ${n} obras, ${mal} fallaron`);
// Y de paso: ¿están ahí estas novelas chinas y coreanas de las que más se habla (por sus series)?
const BUSCAR = ['Hidden Love', 'Tou Tou Cang Bu Zhu', 'The First Frost', 'Nan Hong', 'When I Fly Towards You', 'You Are My Glory', 'To the Sky Kingdom', 'San Sheng San Shi Shi Li Tao Hua', 'Ashes of Love', 'Heavy Sweetness', 'The Story of Minglan', 'Amidst a Snowstorm of Love', 'My Little Happiness', 'A Love So Beautiful', 'Go Ahead', 'The Untamed', 'Legend of the Condor Heroes', 'Return of the Condor Heroes', 'Three-Body Problem', 'San Ti', 'Moonlight Drawn by Clouds', 'Love in the Moonlight', 'The Red Sleeve', 'Perfect Marriage Revenge', 'Lovely Runner', 'Tomorrow\'s Best', 'Cheese in the Trap', 'The Goddess of Everything Else', 'Shadow Slave', 'Supreme Magus', 'The Author\'s POV', 'Infinite Competitive Dungeon Society', 'The World After the Fall', 'Kill the Hero', 'Doom Breaker', 'The Regressed Mercenary Has a Plan', 'Pick Me Up', 'Father, I Don\'t Want This Marriage', 'Your Throne', 'The Broken Ring', 'Betrayal of Dignity', 'Bastian', 'The Maid and the Vampire', 'Pride and Prejudice Under the Moonlight', 'Love Like the Galaxy', 'Till the End of the Moon', 'The Blood of Youth', 'Who Rules the World', 'Story of Kunning Palace', 'The Prisoner of Beauty', 'Whispers of Fate', 'Pursuit of Jade'];
for (const q of BUSCAR){
  try {
    const r = await fetch('https://api.mangaupdates.com/v1/series/search', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'FrozenProject/1.0 (+https://github.com/Sorryfriend49/Sorryfriend49.github.io)' }, body: JSON.stringify({ search: q, type: ['Novel'], perpage: 4 }), signal: AbortSignal.timeout(30000) });
    const d = await r.json();
    console.log('BUSCA ' + JSON.stringify([q, (d.results || []).map(x => [Number(x.record.series_id).toString(36), x.record.title, x.hit_title, x.record.year, x.record.image && x.record.image.width, (x.record.genres || []).map(g => g.genre).join(',')])]));
  } catch (e){ console.log('BUSCA falló', q, e.message); }
  await dormir(1100);
}
// Los nombres en español del cómic de cada novela que no lo tiene en el catálogo
const { comicDe } = await import('./scripts/novelas.mjs');
const novelas = JSON.parse(await readFile('datos/novelas.json', 'utf8')).obras;
const conComic = new Set(Object.values(ids).map(x => x.novela).filter(Boolean));
const pedir = async n => { const r = await fetch('https://api.mangaupdates.com/v1/series/' + n, { headers: { 'User-Agent': 'FrozenProject/1.0 (+https://github.com/Sorryfriend49/Sorryfriend49.github.io)' }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error('HTTP ' + r.status); await dormir(1100); return r.json(); };
for (const o of novelas){
  if (conComic.has(o.ids.mu)) continue;
  try {
    const s = await pedir(o.ids.mu), c = comicDe(s);
    const x = c ? await pedir(c) : null;
    console.log('NOVELA ' + JSON.stringify([o.ids.mu, o.titulo, (s.associated || []).map(a => a.title), x && x.title, x && (x.associated || []).map(a => a.title), c ? null : (s.related_series || []).map(r => [r.relation_type, r.related_series_name])]));
  } catch (e){ console.log('NOVELA falló', o.titulo, e.message); await dormir(3000); }
}
