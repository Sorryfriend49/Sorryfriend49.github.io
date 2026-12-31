/* ===================================
   FROZEN PROJECT: ¿este nombre está en español?
   AniList y MangaUpdates guardan los nombres de cada obra en muchos idiomas, sin decir cuál es cuál. La gente la
   busca por el que oyó («Cásate con mi esposo», «La villana retrocede el reloj de arena»), así que esos van primero
   y no se pierden. Se decide por las palabras: las que solo se usan en español suman, y las que solo se usan en
   portugués, francés, italiano, catalán, alemán, inglés o japonés restan. Las que comparten (de, la, que, no, con,
   solo, vida…) no cuentan. Ante la duda, no.
=================================== */
const palabras = texto => new Set(texto.trim().split(/\s+/));

// Sin tildes, como quedan al comparar
const ESPANOL = palabras(`
    el los las del al unos unas mis sus soy eres somos estan estoy cuando donde quien aunque hasta hacia desde despues siempre jamas nadie alguien
    otro otra otros otras muy tambien misma mismo mejor peor aun quizas quiza este estos estas ese esos esas eso aquel aquella nuestro nuestra
    muerte dios dioses diosa cielos infierno demonio demonios diablo corazon corazones sangre
    hombre hombres mujer mujeres chico chica chicos chicas hijo hija hijos hijas hermano hermana hermanos hermanas abuelo abuela
    esposo esposa novio novia amante amantes amigos enemigo enemigos vecino vecina jefe jefa secretaria
    senor senora senorita rey reina reyes emperador emperatriz duquesa conde condesa caballero caballeros doncella heredera heredero
    villano villana villanos villanas heroe heroina heroes guerrero guerreros guerrera mercenario asesino asesina cazador cazadora cazadores jugador jugadora jugadores bruja brujo brujas hechicero espadachin
    maestro maestra alumno alumna estudiante lector escritor profesora entrenador ladron saqueador escultor regresor
    fuego hielo viento sombras oscuridad noche noches manana luna estrella estrellas lluvia nieve invierno verano primavera montana bosque jardin flores roble arbol
    ciudad pueblo mansion castillo palacio torre calabozo mazmorra mazmorras escuela instituto reino tumbas camino viaje hogar puerta
    juego juegos nivel niveles rango historias cuento cuentos leyenda leyendas legendario legendaria cronica cronicas secretos venganza matrimonio boda divorcio promesa mentira mentiras
    reencarne reencarnado reencarnada reencarnacion renacido renacida regreso regresa volvi volver converti convertirse convertido casate caso casarme quiero quiere querido querida puedo puede tengo tiene
    nuevo nueva viejo vieja joven ultima primero primera segundo segunda tercer tercera pequeno pequena bueno buena malo mala loco loca perdido perdida maldito maldita absoluto
    dos tres cuatro cinco seis siete ocho nueve diez cien veces tiempo semana ataque titanes guardianes almas granjero hechiceros espiritu espiritus bestias perro gato gatos lobo zorro conejo pajaro
    manos ojos beso besos sueno suenos destino suerte principio retrocede revierte sobrevivir sobreviviendo matar muere morir llora llorar suplica ruega destinada destinado acabo levantarme solitario
    basura vista tomo barbaro desarrollador inmobiliario horizonte boxeador cataclismo caja dulce danzando recuerdos desaparecido signos afecto pareja trono comida comerte jugo grupo estudio encantadora bromas
    quintillizas boticaria princesa principe trato propuesta laboral marido tuya tuyo fracasa susurra ruso jungla azul estelar temporada belleza blancanieves pelirroja solamente miedo encanta linda demasiado experiencia soledad encontre llegando mision voluntad
    hoja aventura aventuras chico secta regresion bastardo asesinos ninera sirvienta companero suicida
`);

// Finales que en estos idiomas solo tiene el español: maldición, ciudad, sobreviviendo, sentimiento, abuelo, nuevas
const FINALES = /(?:cion(?:es)?|siones|idad(?:es)?|iendo|mientos?|uel[oa]s?|uev[oa]s?|uert[aeo]s?|uer[zd][ao]s?|ier[nrt][ao]s?|ieron|amos|illos?|illas?)$/;

const OTROS = palabras(`
    os um uma uns umas do da dos das ao aos nas em com meu minha meus minhas seu sua seus suas nao sou voce voces eu ele ela eles pelo pela sao foi quando onde quem melhor pior ainda depois ate ja
    senhor senhora mulher homem filho filha irmao irma rei rainha imperador imperatriz vila vilao heroi retornou voltou apos viloes deus deuses ceu jogo jogos leitor lua noite fogo sombra coracao morte cavaleiro cacador feiticeiro lenda segredo vinganca casamento reencarnei voltei conto novo
    le des du et est je il elle nous vous vas ose mon ma mes ton ta sa ses leur dans sur sous avec pour sans aux qui dont pas plus moi toi lui roi reine vie mort monde dieu ciel nuit jour coeur amour homme femme fille garcon frere soeur epee guerrier chasseur joueur royaume legende histoire nouvelle nouveau
    lo gli di della dello delle dei degli nel nella per mio mia tuo suo che non sono piu dal uomo donna figlio figlia fratello sorella re regina principessa imperatore imperatrice cattiva cattivo mondo dio notte giorno cuore amore spada guerriero cacciatore giocatore storia nuovo nuova fine viaggio mese oltre ragazza ragazzo vorrei sfida via
    els les amb dels meva mort mon deu cel nit joc
    der die das den dem ein eine einer ist ich er sie wir ihr mein meine dein sein seine und oder von vom zu zum zur mit ohne fur auf aus bei nach uber unter wie wenn der konig prinz prinzessin kaiser tod leben welt gott nacht tag herz liebe
    the of an is in to my and for with i how who from by on at not was be you your his her our their this that what when where why which will can does did have has are were been it into out up down off over under after before again old last first third one two three please don
    wa wo ga ni ha he mo kara reijou maou yuusha isekai tensei
    yang dan ke dari aku kau itu untuk dengan adalah tidak akan sang ang ng mga
    nie w z na jest jak po od przez bir ve bu icin ile van het een niet
`);
OTROS.delete('dos');                        // también es del español

// Con esta tilde solo son del español: en portugués se escriben «dia» y «mais»
const CON_TILDE = /(?<!\p{L})(?:días?|más)(?!\p{L})/giu;
// Las comparte con otro idioma, pero dos juntas ya son del español: «una historia» no es italiano ni portugués
const A_MEDIAS = palabras('una historia es con por para mi su');
// El artículo portugués al empezar («O Mago Negro…») y los apóstrofos del francés, el italiano y el catalán («L'ultima…»)
const DE_OTRO = /^(?:o|os|as|um|uma)\s|(?<!\p{L})(?:[ldjcnmst]|qu)['’]\p{L}/iu;

const LETRAS = /^[\sa-z0-9áéíóúüñ¿¡!?.,:;…'"’‘“”«»()\-–—/&+%#*]+$/i;
const limpiar = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Lo que se agrega al final de un nombre: «(Novela)», «(Novel)», «(Spanish)»…
const sinAclaracion = t => String(t || '').replace(/\s*\([^()]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
const DICE_ESPANOL = /\([^()]*\b(?:spanish|espa[nñ]ol|castellano)\b[^()]*\)/i;
const DICE_OTRO = /\([^()]*\b(?:portuguese|portugu[eê]s|brazilian|french|italian|german|catalan|english|indonesian|polish|turkish|vietnamese|romaji|tagalog|filipino)\b[^()]*\)/i;
const MAX_NOMBRES = 5;

// Los nombres en español de una serie de MangaUpdates, sin repetir
export function nombresEnEspanol(serie){
    const vistos = new Set();
    return ((serie && serie.associated) || []).map(x => String((x && x.title) || ''))
        .filter(t => DICE_ESPANOL.test(t) || (!DICE_OTRO.test(t) && enEspanol(sinAclaracion(t))))
        .map(sinAclaracion).filter(t => t.length >= 3 && !vistos.has(limpiar(t)) && vistos.add(limpiar(t))).slice(0, MAX_NOMBRES);
}

// true si el nombre está en español
export function enEspanol(nombre){
    const texto = String(nombre || '').trim();
    if (texto.length < 3 || !LETRAS.test(texto)) return false;
    if (DE_OTRO.test(texto)) return false;
    let favor = /[ñ¿¡]/i.test(texto) ? 2 : 0, contra = 0;
    favor += (texto.match(CON_TILDE) || []).length + (/\p{L}\s+y\s+\p{L}/iu.test(texto) ? 1 : 0);
    for (const p of limpiar(texto).split(/[^a-z0-9]+/).filter(Boolean)){
        if (A_MEDIAS.has(p)) favor += .5;
        else if (ESPANOL.has(p) || (p.length > 4 && FINALES.test(p))) favor++;
        else if (OTROS.has(p)) contra++;
    }
    return favor >= 1 && favor > contra * 2;
}
