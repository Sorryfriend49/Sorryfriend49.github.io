# Pruebas con k6

[k6](https://grafana.com/docs/k6/) simula lectores y mide cómo responde la página.

## `humo.js`: prueba de humo

Revisa con pocos lectores a la vez que todo funcione en la página en vivo:

- La portada, los estilos y los scripts, las páginas de términos y privacidad, `robots.txt`, `sitemap.xml` y la página de «no encontrada».
- `datos/lista.json` y `datos/populares.json`: que sean JSON válido y estén al día.
- Fichas y páginas de obra al azar (y siempre Berserk).
- Supabase: que esté despierto, con Google y Discord activos, y que sin entrar no se pueda leer ninguna biblioteca.
- La caché del navegador: que los archivos que se piden con su huella (`?v=`) se guarden un año y que la portada y los datos se revisen en cada visita (ver «Editar la página» en el README principal).
- Cuánto baja una primera visita a Inicio (con el video de fondo) y una repetida, y cuántas caben al mes en el plan gratis de Vercel (100 GB y 1 millón de peticiones). Quien entra directo a otro apartado no baja el video.

Corre sola en GitHub Actions (`.github/workflows/k6.yml`) después de cada cambio de código, no con las actualizaciones de datos. También se puede lanzar a mano desde la pestaña Actions o en el PC:

```
k6 run pruebas-k6/humo.js
k6 run -e PERFIL=celular pruebas-k6/humo.js
k6 run -e BASE_URL=http://127.0.0.1:8765 -e USUARIOS=10 pruebas-k6/humo.js
```

Al terminar deja `resumen-k6.md` y `resumen-k6.json` en la carpeta desde donde se corrió.

## Por qué no es una prueba de carga

Vercel solo permite pruebas de carga en su plan Enterprise y con permiso previo ([su política](https://vercel.com/kb/guide/what-s-vercel-s-policy-regarding-load-testing-deployments)). Por eso, contra `*.vercel.app` el script nunca usa más de 5 lectores a la vez: es tráfico normal. La página es estática y la sirve la red de Vercel, así que lo que se acaba primero no son los usuarios a la vez sino la cuota mensual del plan gratis.

Para Supabase, una prueba de carga debería hacerse en un proyecto aparte, no en el real (así lo recomienda Supabase). El plan gratis permite 2 proyectos activos y ya están Frozen Project y Babylonia Codex.
