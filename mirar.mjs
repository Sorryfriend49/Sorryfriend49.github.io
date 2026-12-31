const MAL = 'https://api.myanimelist.net/v2';
const dormir = ms => new Promise(r => setTimeout(r, ms));
const pedir = async url => {
    for (let i = 1; i <= 4; i++){
        const r = await fetch(url, { headers: { 'X-MAL-CLIENT-ID': process.env.MAL_CLIENT_ID } });
        await dormir(700);
        if (r.ok) return r.json();
        console.log('  respondió', r.status, url.replace(MAL, '').slice(0, 120)); await dormir(4000 * i);
    }
    return null;
};
const CAMPOS = 'id,title,main_picture,alternative_titles,start_date,end_date,mean,rank,popularity,num_list_users,num_scoring_users,media_type,status,genres,num_volumes,num_chapters,authors{first_name,last_name},nsfw,synopsis';
const idiomaDe = o => {
    const n = (o.alternative_titles && o.alternative_titles.ja) || '';
    if (/[\uac00-\ud7a3]/.test(n)) return 'ko';
    if (/[\u3040-\u30ff]/.test(n)) return 'ja';
    if (/[\u4e00-\u9fff]/.test(n)) return 'han';
    return n ? 'otro' : 'nada';
};
const todas = new Map();
for (const tipo of ['novels', 'lightnovels']){
    let url = `${MAL}/manga/ranking?ranking_type=${tipo}&limit=500&fields=${CAMPOS}`;
    let paginas = 0;
    while (url && paginas < 12){
        const d = await pedir(url); if (!d) break;
        d.data.forEach(x => todas.set(x.node.id, { ...x.node, de: tipo }));
        url = d.paging && d.paging.next; paginas++;
    }
    console.log(tipo, paginas, 'páginas; van', todas.size);
}
const lista = [...todas.values()];
const cuenta = {};
lista.forEach(o => { const k = o.media_type + ' ' + idiomaDe(o); cuenta[k] = (cuenta[k] || 0) + 1; });
console.log(cuenta);
const asia = lista.filter(o => ['ko', 'han'].includes(idiomaDe(o))).sort((a, b) => b.num_list_users - a.num_list_users);
for (const m of [200, 500, 1000, 2000, 5000]) console.log('con', m, 'o más:', asia.filter(o => o.num_list_users >= m && idiomaDe(o) === 'ko').length, 'ko,', asia.filter(o => o.num_list_users >= m && idiomaDe(o) === 'han').length, 'han');
asia.slice(0, 160).forEach(o => console.log([o.id, idiomaDe(o), o.media_type, o.title, (o.alternative_titles || {}).en, (o.alternative_titles || {}).ja, (o.start_date || '').slice(0, 4), o.mean, o.num_scoring_users, o.num_list_users, o.num_volumes + 't/' + o.num_chapters + 'c', o.nsfw, (o.main_picture || {}).large ? 'img' : 'SIN'].join(' | ')));
console.log(JSON.stringify(asia[0]).slice(0, 3000));
for (const q of ['Jeonjijeok Dokja Sijeom', 'Omniscient Reader', 'Solo Leveling', 'Tian Guan Ci Fu', 'Mo Dao Zu Shi', 'Ren Zha Fanpai Zijiu Xitong', 'Erha He Ta de Bai Mao Shizun', 'Guimi Zhi Zhu', 'Gu Zhen Ren', 'Jaehon Hwanghu', 'Semantic Error', 'Sha Po Lang', 'Qiang Jin Jiu', 'Quanzhi Gaoshou', 'Xiao Mogu', 'Zhen Hun', 'Qian Qiu', 'Under the Oak Tree', 'Trash of the Count', 'Shadow Slave', 'Quanqiu Gaokao']){
    const d = await pedir(`${MAL}/manga?q=${encodeURIComponent(q)}&limit=10&nsfw=true&fields=id,title,media_type,num_list_users,mean,nsfw,alternative_titles`);
    const n = ((d && d.data) || []).map(x => x.node).filter(x => /novel/.test(x.media_type));
    console.log(q, '→', n.slice(0, 3).map(x => `${x.id} ${x.title} [${x.media_type}, ${x.num_list_users}, ${x.mean}, ${x.nsfw}]`).join(' ; ') || 'NO');
}
