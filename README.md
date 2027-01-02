# Frozen Project

**Reseñas y recomendaciones de manga, manhwa, manhua y novelas (ligeras, coreanas y chinas), según lo que opina la comunidad.**

👉 **[frozen-project.vercel.app](https://frozen-project.vercel.app)**

![Frozen Project](vista-previa.jpg)

Frozen Project es un catálogo para decidir qué leer. En vez de una sola opinión, cada obra junta lo que piensan los lectores de AniList, MyAnimeList, Kitsu y MangaUpdates.

Es un proyecto personal, gratis y sin fines comerciales: no tiene publicidad ni herramientas para seguir lo que haces.

## Qué puedes hacer

- **Buscar y filtrar:** encuentra una obra por cualquiera de sus nombres, filtra por tipo (manga, manhwa, manhua o novela), género, etiqueta, estado, año, extensión (por capítulos o, en las novelas japonesas, por tomos), si tiene anime o edición en español, oculta los géneros que no quieres ver y ordena por popularidad o fecha de salida.
- **Ver lo que opina la comunidad:** un puntaje que combina cuatro comunidades, qué tan confiable es, cómo se reparten los votos, qué se elogia y qué se critica, un resumen corto de las reseñas, sin spoilers y hecho por IA, y sellos como «Aclamada en las 4 comunidades» o «Joya poco conocida».
- **Saber dónde leerla:** solo enlaces oficiales, primero en español o inglés.
- **Saber en qué orden leerla:** sus precuelas y secuelas en orden (JoJo tiene 9 partes), con la obra que estás viendo marcada, y sus historias paralelas y spin-offs. Si un manga salió de una novela (o al revés), un enlace te lleva de una a la otra.
- **Saber si tiene anime:** sus adaptaciones y dónde verlas oficialmente, primero en los servicios que llegan a Latinoamérica y España.
- **Ver qué está de moda:** lo más popular de hoy, de la semana y del mes, y las obras más recientes en salir.
- **Armar tu biblioteca:** marca obras como Leyendo, Por leer, Leído, En pausa, Abandonado o Favorito, anota por qué capítulo vas (con − y +; en las novelas japonesas, por qué tomo) y ponles tu nota del 1 al 10; si salen capítulos después del tuyo, su portada te avisa cuántos (+3) al día hábil siguiente. Funciona sin cuenta (se guarda en tu navegador) y, si entras con Google o Discord, se sincroniza en todos tus dispositivos. También puedes traer tu lista de AniList o MyAnimeList, con tu capítulo y tu nota.
- **Recibir recomendaciones para ti:** con tus favoritas y lo que leíste, el Inicio te muestra obras de la misma historia, del mismo autor, las que recomiendan los lectores de AniList y las parecidas. Se calcula en tu navegador.
- **Escribir reseñas:** cuenta qué te pareció una obra, con tu nota si quieres, responde a las de los demás y marca las que te sirvieron. Las que tienen spoilers avisan antes de abrirse. Leerlas no pide cuenta.
- **Hacer listas y compartirlas:** arma tu top 10 o tus recomendaciones, ordénalas arrastrando y cuenta por qué está cada obra. Pueden ser públicas (salen en «Listas») o privadas (solo las abre quien tenga su enlace). Al mandar el enlace por WhatsApp o Discord sale una imagen con sus portadas, y hay otra, alta, para estados e historias.
- **Compartir una obra:** cada una tiene su propia página (por ejemplo, [frozen-project.vercel.app/obra/berserk/](https://frozen-project.vercel.app/obra/berserk/)). Al mandarla por WhatsApp o Discord salen su portada y su título, y Google la puede encontrar.

## Cómo funciona

La página es un sitio estático (HTML, CSS y JavaScript, sin frameworks ni paso de compilación) publicado en [Vercel](https://vercel.com). Lo único que corre en un servidor son las dos funciones de `api/`, que arman la vista previa de una lista al mandar su enlace. Los datos se actualizan solos y gratis con GitHub Actions:

| Tarea | Cuándo | Qué hace |
|---|---|---|
| `comunidad.yml` | De lunes a viernes, 4:17 a. m. | Trae el catálogo de AniList (con el orden de lectura y el anime), suma hasta 30 mangas, manhwas y manhuas nuevos, hasta 10 novelas japonesas y hasta 5 coreanas o chinas (estas, de MangaUpdates), calcula lo que opina la comunidad, revisa el último capítulo de las que siguen saliendo (en MangaUpdates o, si allí solo se cuentan por tomos, en MangaDex), escribe los resúmenes y arma la lista, las fichas, la página de cada obra y el mapa del sitio |
| `populares.yml` | Todos los días, 5:41 a. m. y 5:41 p. m. | Actualiza la popularidad y la actividad de cada obra y, cada lunes, elige las cinco obras aclamadas que salen en Inicio |
| `mantener-supabase.yml` | Todos los días, 9:23 a. m. | Evita que la base de datos gratuita se pause |
| `medir-gemma.yml` | A mano | Mide qué tan rápido se escriben los resúmenes |
| `k6.yml` | Después de cada cambio de código | Pone al día la huella de los archivos que cambiaron y revisa con pocos lectores simulados que la página en vivo responda bien |

Las horas son de Colombia. GitHub atrasa sus tareas programadas cuando tiene mucha carga (a veces varias horas) y a veces no las corre, así que las tres primeras las lanza [cron-job.org](https://cron-job.org) a su hora, con la API de GitHub (`workflow_dispatch`) y un token que solo puede lanzar tareas de este repositorio. El horario de cada tarea en GitHub queda de respaldo: si un día llegan las dos, la segunda casi no hace trabajo (salta las obras que ya se renovaron y no pasa de las obras nuevas de cada día).

- **Lo que opina la comunidad:** el puntaje combinado pesa a cada comunidad según sus votos. Un modelo BERT multilingüe (con Transformers.js) lee las reseñas para saber qué se elogia y qué se critica, y Gemma 4 (con Ollama) escribe los resúmenes. Todo corre dentro de la misma tarea de GitHub: las reseñas no se mandan a ningún otro servicio.
- **Cuentas:** [Supabase](https://supabase.com), para entrar con Google o Discord y guardar la biblioteca, las reseñas y las listas en tablas con reglas de seguridad por fila. El esquema está en `supabase/esquema.sql`.

Cada cálculo se explica con detalle en [Sobre el sitio](https://frozen-project.vercel.app/#sobre).

## Qué hay en el repositorio

| Archivo o carpeta | Para qué sirve |
|---|---|
| `index.html`, `styles.css` | La página y su diseño |
| `sitio.js` | La navegación entre secciones y las animaciones: al abrir la página, al pasar de una sección a otra y al abrir una ficha (cómo se mueve cada cosa está en `styles.css`, en «Movimiento» y «Entrada») |
| `catalogo.js` | El Inicio, el catálogo y la ficha de cada obra |
| `obra/`, `obra.js`, `sitemap.xml` | La página propia de cada obra (para compartirla y para Google) y el mapa del sitio; las genera `scripts/paginas.mjs`, no se editan a mano |
| `biblioteca.js`, `importar.js`, `cuenta.js` | Mi biblioteca, importar listas y la cuenta |
| `listas.js`, `listas.css` | El apartado Listas; se bajan solo al entrar a él |
| `resenas.js`, `resenas.css` | Las reseñas de los lectores; se bajan al acercarse a ellas en la ficha |
| `perfil.js`, `perfil.css` | Tu perfil: el nombre público y la foto, que se recorta en el navegador y cada quien decide si la muestra; se bajan al crear la cuenta o al abrirla |
| `escribir.js`, `escribir.css` | Lo que comparten las listas, las reseñas y el perfil: ventanas, campos y la revisión de lo que se escribe |
| `api/`, `package.json` | El enlace corto de cada lista (`/l/<código>`), la imagen de su vista previa y la que es para historias, que se hacen con satori y sharp, y la foto de cada lector (`/foto/<código>`) |
| `catalogo.json` | La lista de obras y la de novelas coreanas y chinas; se pueden editar a mano (ver abajo) |
| `obras.json`, `datos/` | Lo que generan las tareas; no se editan a mano |
| `scripts/` | Las tareas que corren en GitHub Actions |
| `supabase/` | El esquema de la base de datos y una prueba de sus reglas |
| `pruebas-k6/` | La prueba de humo con k6 que corre después de cada cambio de código (ver su README); no se publica |
| `vendor/` | La librería de Supabase (supabase-js) y el revisor de fotos: mira en el navegador si una foto de perfil parece contenido para adultos antes de mostrarla (el modelo es el de NSFW JS) |
| `vercel.json` | Cuánto guarda el navegador cada archivo (lo escribe `scripts/versiones.mjs`, ver «Editar la página») y a dónde van los enlaces cortos de las listas y las fotos |
| `letras/` | Las tipografías, con su licencia |
| `googleb0036672334535d5.html` | La verificación de Google Search Console (no borrar) |

## Editar la página

Los estilos, los scripts, las letras y los iconos se piden con la huella de su contenido (`styles.css?v=a41d1639`). Mientras no cambian, el navegador los guarda un año y no vuelve a preguntar por ellos: al volver, una visita pide 3 archivos en vez de 11. Cuando uno cambia, cambia su huella y todos bajan el nuevo.

Por eso, después de editar un archivo de la página:

```bash
node scripts/versiones.mjs   # pone la huella nueva donde haga falta y la regla en vercel.json
```

Si se olvida, GitHub lo hace solo al subir el cambio (`k6.yml`) y guarda la corrección en un minuto.

## Agregar o quitar obras

Las obras nuevas entran solas de lunes a viernes: hasta 30 mangas, manhwas y manhuas, y hasta 10 novelas japonesas, la mitad en tendencia o recién salidas y la mitad de las más leídas que faltan. Las reglas (2.500 lectores o más en AniList, 1.500 si es una novela; puntaje de 60 o más; nunca para adultos) y los cupos están arriba de `scripts/nuevas.mjs`.

En AniList no hay novelas coreanas ni chinas: esas las trae `scripts/novelas.mjs` de MangaUpdates (con el puntaje y la portada de MyAnimeList, si están ahí). Entran hasta 5 al día: primero la novela original de cada manhwa o manhua del catálogo, y después las más populares, sin las de adultos. Las que solo tienen una portada chica esperan, y completan los días en que faltan.

Cada obra se encuentra por todos sus nombres. Los que están en español se juntan de AniList y de MangaUpdates (`scripts/espanol.mjs` los reconoce) y van primero; si falta uno en una novela, se agrega en `"nombres"`, en su línea de `catalogo.json`. Si ninguna se llama como lo que buscaste, la página muestra las que más se parecen.

También se puede hacer a mano en `catalogo.json`:

- **Agregar:** busca la obra en AniList, copia el número de su enlace (en `https://anilist.co/manga/105398/Solo-Leveling` es `105398`) y agrega al final `{ "anilist": 105398 }`.
- **Agregar una novela coreana o china:** búscala en MangaUpdates, copia el código de su dirección (en `https://www.mangaupdates.com/series/bscy5i1/...` es `bscy5i1`) y agrégala en `"novelas"`: `{ "mangaupdates": "bscy5i1" }`. Lo que se puede corregir a mano (nombre, fechas, portada, enlaces) está explicado arriba del archivo.
- **Quitar:** borra su línea. Si había entrado sola, no vuelve.
- **Que nunca entre sola:** pon su número en `"excluidas"`.
- **Corregir su MangaUpdates:** si quedó unida a otra versión de la obra (pasa con las que tienen un remake), pon en su línea `"mangaupdates"` con el código de la serie correcta, el de su dirección (en `https://www.mangaupdates.com/series/lzjwjkf/...` es `"lzjwjkf"`). La tarea, que corre sola al guardar `catalogo.json`, la corrige.

La tarea de GitHub completa el resto (título, autores, géneros, portada, capítulos y dónde leer) y publica la página.

## Revisar las reseñas, las listas y las fotos

Cualquiera con cuenta puede reportar una reseña, una respuesta o una lista. Con tres reportes de personas distintas deja de salir sola. Para revisarlas, en Supabase → Table Editor → `resenas` (o `listas`), ordena por `reportes`:

- **Quitarla:** pon `oculta` en `true`. Solo la sigue viendo quien la escribió, con el aviso de que está oculta.
- **Está bien:** pon `revisada` en `true`. Vuelve a salir, y los reportes ya no la esconden.

El motivo de cada reporte está en `resenas_reportes` y en `listas_reportes`.

Las fotos de perfil también se pueden reportar, y con dos reportes dejan de salir. Para verlas hay una consulta lista en `supabase/esquema.sql`, en «La foto del perfil»; `oculta` y `revisada` funcionan igual, en la tabla `fotos`. A quien le quiten dos en un mes, la base no le deja poner otra hasta que pase.

Si alguien insiste, pon `bloqueado` en `true` en su fila de `perfiles`: no puede publicar nada más.

## Probarlo en tu computador

```bash
git clone https://github.com/Sorryfriend49/Sorryfriend49.github.io.git
cd Sorryfriend49.github.io
python3 -m http.server 8000
```

Luego abre <http://localhost:8000>. Entrar con Google o Discord depende de cómo está configurado Supabase, así que puede no funcionar en local.

Para correr una tarea a mano hace falta Node.js 20 o más:

```bash
npm ci --prefix scripts
node scripts/catalogo.mjs
node scripts/comunidad.mjs   # MyAnimeList es opcional: necesita la variable MAL_CLIENT_ID
node scripts/novelas.mjs     # las coreanas y chinas (también con MAL_CLIENT_ID)
node scripts/lista.mjs
```

## Créditos

- **Datos:** [AniList](https://anilist.co), [MyAnimeList](https://myanimelist.net), [Kitsu](https://kitsu.app), [MangaUpdates](https://www.mangaupdates.com) y [MangaDex](https://mangadex.org) (solo los capítulos de las obras que MangaUpdates cuenta por tomos), y [Bangumi](https://bangumi.tv) (la portada de algunas novelas). Las obras y sus portadas pertenecen a sus autores y editoriales.
- **Modelo de sentimiento:** [BERT multilingüe de NLP Town](https://huggingface.co/nlptown/bert-base-multilingual-uncased-sentiment) (licencia MIT).
- **Resúmenes:** [Gemma 4](https://ai.google.dev/gemma) de Google (licencia Apache 2.0).
- **Tipografías:** Space Grotesk y Poppins, de [Google Fonts](https://fonts.google.com). Van guardadas en `letras/` (con su licencia, la OFL), así la página no espera a otro sitio para empezar a pintar.
- **Cuentas:** [Supabase](https://supabase.com) y su librería supabase-js (licencia MIT).
- **Imagen de las listas:** [satori](https://github.com/vercel/satori) (licencia MPL 2.0) y [sharp](https://sharp.pixelplumbing.com) (licencia Apache 2.0).
