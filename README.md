# Prueba de la app de Frozen Project

Una prueba en Rust con [Slint](https://slint.dev) para saber si la app de PC y de Android puede ser nativa (sin una página adentro). Tiene el catálogo, el buscador, los tipos y la ficha, con los mismos datos de [la página](https://frozen-project.vercel.app).

- `ui/app.slint`: la interfaz.
- `src/lib.rs`: los datos, los filtros y la rejilla (solo se arman las filas que se ven).
- `src/red.rs`: lo que se baja, en hilos aparte, y lo que se guarda en el equipo.
- `src/textos.rs`: fechas, puntajes y búsqueda sin tildes.

`cargo run --release` la abre en el PC. `.github/workflows/app.yml` arma la de Windows y la de Android en GitHub, y abre la de Android en un celular simulado.

Para medir cuánto tarda en abrir y qué tan fluido baja: `FROZEN_MEDIR=medida.txt`.
