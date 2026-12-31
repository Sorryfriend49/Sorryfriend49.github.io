//! Prueba de la app de Frozen Project en Rust con Slint: el catálogo, el buscador y la ficha.
//! Usa los mismos datos que la página (datos/lista.json y datos/fichas/<id>.json) y los guarda en el
//! equipo: la segunda vez abre sin esperar a internet, y sin conexión sigue funcionando.
//! La interfaz está en ui/app.slint. Aquí se bajan los datos, se filtran y se van pidiendo las portadas.

slint::include_modules!();

mod red;
mod textos;

use red::{Cola, Llegada, Tarea};
use slint::{Color, ComponentHandle, Image, Model, ModelNotify, ModelRc, ModelTracker, VecModel, Weak};
use std::cell::RefCell;
use std::collections::{HashMap, HashSet, VecDeque};
use std::path::PathBuf;
use std::rc::Rc;
use std::sync::Arc;
use std::time::{Duration, Instant};

/// Cuánta memoria pueden ocupar las portadas ya dibujadas que se tienen a mano
const BYTES_EN_MEMORIA: usize = 90_000_000;

// ---------- Los datos, como vienen de la página ----------
#[derive(serde::Deserialize, Default)]
struct Lista {
    #[serde(default)]
    portadas: String,
    #[serde(default)]
    actualizado: Option<String>,
    obras: Vec<ObraLista>,
}

#[derive(serde::Deserialize, Default, Clone)]
#[serde(default)]
struct Titulos {
    romaji: Option<String>,
    ingles: Option<String>,
}

#[derive(serde::Deserialize, Default, Clone)]
#[serde(default)]
struct Resumida {
    puntaje: Option<f64>,
    votos: Option<f64>,
    lectores: Option<f64>,
}

#[derive(serde::Deserialize, Default, Clone)]
#[serde(default)]
struct ObraLista {
    id: String,
    titulo: String,
    titulos: Titulos,
    tipo: String,
    estado: String,
    inicio: Option<String>,
    generos: Vec<String>,
    portada: String,
    #[serde(rename = "portadaGrande")]
    portada_grande: Option<String>,
    color: Option<String>,
    op: Resumida,
}

#[derive(serde::Deserialize, Default)]
#[serde(default)]
struct Autor {
    nombre: String,
    rol: Option<String>,
}

#[derive(serde::Deserialize, Default)]
#[serde(default)]
struct Fuente {
    puntaje: f64,
}

#[derive(serde::Deserialize, Default)]
#[serde(default)]
struct Resumen {
    texto: String,
}

#[derive(serde::Deserialize, Default)]
#[serde(default)]
struct EtiquetaObra {
    nombre: String,
}

#[derive(serde::Deserialize, Default)]
#[serde(default)]
struct Publicados {
    ultimo: Option<f64>,
    tomos: Option<f64>,
}

#[derive(serde::Deserialize, Default)]
#[serde(default)]
struct Comunidad {
    fuentes: HashMap<String, Fuente>,
    resumen: Option<Resumen>,
    etiquetas: Vec<EtiquetaObra>,
    publicados: Option<Publicados>,
}

#[derive(serde::Deserialize, Default)]
#[serde(default)]
struct FichaObra {
    nativo: Option<String>,
    autores: Vec<Autor>,
    fin: Option<String>,
    capitulos: Option<f64>,
    tomos: Option<f64>,
    comunidad: Option<Comunidad>,
}

// ---------- Lo que la app sabe en cada momento (vive en el hilo de la interfaz) ----------
struct App {
    ventana: Weak<Ventana>,
    cola: Arc<Cola>,
    filas: Rc<Filas>,
    obras: Vec<ObraLista>,
    nombres: Vec<Vec<String>>, // los de cada obra, sin tildes ni mayúsculas, para buscar
    visibles: Vec<usize>,
    texto: String,
    tipo: String,
    columnas: usize,
    ancho: u32, // el de cada portada de la rejilla, en puntos de la pantalla
    portadas: HashMap<usize, Image>,
    recientes: VecDeque<usize>, // las portadas en memoria, de la más vieja a la más nueva
    pedidas: HashSet<usize>,
    abierta: Option<usize>,
    firma: usize, // el tamaño de la última lista, para no rehacer nada si llega la misma
    dia: String,  // de cuándo son los datos que se ven
    intentos: u32,
    reintento: slint::Timer, // uno solo: al ponerlo otra vez, el de antes se olvida
    medida: Option<Medida>,
}

thread_local! {
    static APP: RefCell<Option<App>> = const { RefCell::new(None) };
}

/// Hace algo con la app. Nada de lo que avisa a la interfaz va aquí adentro: al avisarle, vuelve a pedir datos
fn con<R>(hacer: impl FnOnce(&mut App) -> R) -> Option<R> {
    APP.with(|a| a.borrow_mut().as_mut().map(hacer))
}

/// Las filas de la rejilla. Slint solo pide las que se ven, y al pedirlas se encargan sus portadas
struct Filas {
    aviso: ModelNotify,
}

impl Model for Filas {
    type Data = Fila;

    fn row_count(&self) -> usize {
        con(|a| a.visibles.len().div_ceil(a.columnas.max(1))).unwrap_or(0)
    }

    fn row_data(&self, fila: usize) -> Option<Fila> {
        con(|a| {
            let n = a.columnas.max(1);
            let desde = fila * n;
            if desde >= a.visibles.len() {
                return None;
            }
            let hasta = (desde + n).min(a.visibles.len());
            let obras: Vec<Obra> = a.visibles[desde..hasta].to_vec().into_iter().map(|i| a.tarjeta(i)).collect();
            Some(Fila { obras: ModelRc::new(VecModel::from(obras)) })
        })
        .flatten()
    }

    fn model_tracker(&self) -> &dyn ModelTracker {
        &self.aviso
    }
}

impl App {
    fn tarjeta(&mut self, i: usize) -> Obra {
        let portada = self.portadas.get(&i).cloned();
        if portada.is_none() && self.pedidas.insert(i) {
            // La página hace lo mismo: la chica mide 230 de ancho; si se va a ver más grande, se usa la de 460
            let o = &self.obras[i];
            let url = if self.ancho > 240 { portada_grande(o) } else { o.portada.clone() };
            let sobran = self.cola.pedir(Tarea::Portada { indice: i, url, ancho: Some(self.ancho) });
            for s in sobran {
                self.pedidas.remove(&s);
            }
        }
        let o = &self.obras[i];
        let anio = o.inicio.as_deref().unwrap_or("").get(..4).unwrap_or("").to_string();
        Obra {
            indice: i as i32,
            titulo: o.titulo.as_str().into(),
            tipo: textos::tipo(&o.tipo).into(),
            datos: [anio, textos::generos(&o.generos, 2)].iter().filter(|x| !x.is_empty()).cloned().collect::<Vec<_>>().join(" · ").into(),
            puntaje: textos::puntaje(o.op.puntaje).into(),
            lista: portada.is_some(),
            portada: portada.unwrap_or_default(),
            tinte: tinte(o.color.as_deref()),
        }
    }

    /// Las obras que cumplen lo escrito y el tipo; con una búsqueda, primero las que empiezan así
    fn filtrar(&mut self) {
        let q = textos::normalizar(&self.texto);
        let mut halladas: Vec<(u8, usize)> = (0..self.obras.len())
            .filter(|&i| self.tipo.is_empty() || self.obras[i].tipo == self.tipo)
            .filter_map(|i| {
                if q.is_empty() {
                    return Some((0, i));
                }
                self.nombres[i].iter().filter_map(|n| textos::coincide(n, &q)).min().map(|nivel| (nivel, i))
            })
            .collect();
        halladas.sort(); // las obras ya vienen de la más leída a la menos
        self.visibles = halladas.into_iter().map(|(_, i)| i).collect();
    }

    fn guardar_portada(&mut self, i: usize, imagen: Image) {
        self.pedidas.remove(&i);
        if self.portadas.insert(i, imagen).is_none() {
            self.recientes.push_back(i);
        }
        let cada_una = (self.ancho.min(460) * self.ancho.min(460) * 6) as usize; // 4 bytes por punto, y es 1,5 veces más alta que ancha
        while self.recientes.len() > (BYTES_EN_MEMORIA / cada_una.max(1)).max(40) {
            if let Some(vieja) = self.recientes.pop_front() {
                self.portadas.remove(&vieja);
            }
        }
    }
}

fn portada_grande(o: &ObraLista) -> String {
    o.portada_grande.clone().unwrap_or_else(|| o.portada.replace("/cover/medium/", "/cover/large/"))
}

/// El color de la portada, suave, mientras llega la imagen (como en la página)
fn tinte(color: Option<&str>) -> Color {
    let base = (8.0, 19.0, 34.0);
    let leer = |c: &str| -> Option<(f32, f32, f32)> {
        let n = u32::from_str_radix(c.strip_prefix('#')?, 16).ok()?;
        Some((((n >> 16) & 255) as f32, ((n >> 8) & 255) as f32, (n & 255) as f32))
    };
    let (r, g, b) = color.and_then(leer).unwrap_or((36.0, 80.0, 125.0));
    let mezcla = |a: f32, b: f32| (a * 0.33 + b * 0.67) as u8;
    Color::from_rgb_u8(mezcla(r, base.0), mezcla(g, base.1), mezcla(b, base.2))
}

/// Se rehizo la lista de obras (por un filtro, otra cantidad de columnas o datos nuevos)
fn repintar() {
    let Some((ventana, filas, cuantas, todas)) = con(|a| {
        a.filtrar();
        (a.ventana.clone(), a.filas.clone(), a.visibles.len(), a.obras.len())
    }) else {
        return;
    };
    filas.aviso.reset();
    if let Some(v) = ventana.upgrade() {
        let texto = if todas == 0 {
            "Cargando…".to_string()
        } else if cuantas == 0 {
            "Ninguna obra con esa búsqueda".to_string()
        } else {
            format!("{} {}", textos::miles(cuantas as f64), if cuantas == 1 { "obra" } else { "obras" })
        };
        v.global::<Datos>().set_cuenta(texto.into());
    }
}

/// Lo que va llegando de internet (o del disco)
fn llego(que: Llegada) {
    match que {
        Llegada::Lista { datos, de_internet } => {
            let nueva: Lista = match serde_json::from_slice(&datos) {
                Ok(l) => l,
                Err(e) => return avisar(&format!("La lista no se pudo leer: {e}")),
            };
            let dia = nueva.actualizado.as_deref().map(textos::dia_y_mes).unwrap_or_default();
            let repetida = con(|a| a.firma == datos.len()).unwrap_or(false);
            if !repetida {
                let prefijo = nueva.portadas;
                let mut obras: Vec<ObraLista> = nueva.obras.into_iter().filter(|o| !o.id.is_empty() && !textos::tipo(&o.tipo).is_empty()).collect();
                for o in &mut obras {
                    if !o.portada.starts_with("http") {
                        o.portada = format!("{prefijo}{}", o.portada);
                    }
                }
                obras.sort_by(|a, b| b.op.lectores.unwrap_or(0.0).total_cmp(&a.op.lectores.unwrap_or(0.0)));
                con(|a| {
                    a.nombres = obras
                        .iter()
                        .map(|o| [Some(&o.titulo), o.titulos.romaji.as_ref(), o.titulos.ingles.as_ref()].into_iter().flatten().map(|t| textos::normalizar(t)).collect())
                        .collect();
                    a.obras = obras;
                    a.portadas.clear();
                    a.recientes.clear();
                    a.pedidas.clear();
                    a.firma = datos.len();
                });
                repintar();
            }
            avisar(&if de_internet { format!("Datos del {dia}") } else { format!("Datos guardados del {dia}") });
            con(|a| {
                a.dia = dia;
                if de_internet {
                    a.intentos = 0;
                }
            });
            hay_falla(false);
            if let Some(m) = con(|a| a.medida.as_mut().and_then(|m| m.datos_listos())).flatten() {
                m();
            }
        }
        Llegada::Portada { indice, ancho, imagen } => {
            let imagen = Image::from_rgba8(imagen);
            let Some(ancho) = ancho else {
                let (abierta, ventana) = con(|a| (a.abierta == Some(indice), a.ventana.clone())).unwrap_or((false, Weak::default()));
                if let (true, Some(v)) = (abierta, ventana.upgrade()) {
                    let d = v.global::<Datos>();
                    let mut f = d.get_ficha();
                    f.portada = imagen;
                    f.lista = true;
                    d.set_ficha(f);
                }
                return;
            };
            let fila = con(|a| {
                if ancho != a.ancho {
                    return None; // era para el tamaño de antes
                }
                a.guardar_portada(indice, imagen);
                a.visibles.iter().position(|&i| i == indice).map(|p| (p / a.columnas.max(1), a.filas.clone()))
            })
            .flatten();
            if let Some((fila, filas)) = fila {
                filas.aviso.row_changed(fila);
            }
        }
        Llegada::Ficha { indice, datos } => {
            if con(|a| a.abierta == Some(indice)).unwrap_or(false) {
                completar(indice, serde_json::from_slice(&datos).ok());
            }
        }
        Llegada::Fallo { tarea, error } => match tarea {
            Tarea::Lista => {
                eprintln!("lista: {error}");
                let Some((hay, dia)) = con(|a| {
                    a.intentos += 1;
                    // Se vuelve a intentar solo: a los 2 segundos, a los 4, a los 8… hasta una vez por minuto
                    a.reintento.start(slint::TimerMode::SingleShot, Duration::from_secs(2u64.pow(a.intentos.min(6)).min(60)), pedir_lista);
                    (!a.obras.is_empty(), a.dia.clone())
                }) else {
                    return;
                };
                avisar(&if hay { format!("Sin conexión · datos del {dia}") } else { "Sin conexión".to_string() });
                hay_falla(!hay);
            }
            Tarea::Portada { indice, .. } => {
                con(|a| a.pedidas.remove(&indice));
            }
            Tarea::Ficha { indice, .. } => {
                if con(|a| a.abierta == Some(indice)).unwrap_or(false) {
                    completar(indice, None);
                }
            }
        },
    }
}

fn pedir_lista() {
    if let Some(cola) = con(|a| a.cola.clone()) {
        cola.pedir(Tarea::Lista);
    }
}

/// Sin nada que mostrar, se dice en el centro, con un botón para volver a intentar
fn hay_falla(si: bool) {
    if let Some(v) = con(|a| a.ventana.clone()).and_then(|v| v.upgrade()) {
        v.global::<Datos>().set_falla(si);
        if si {
            v.global::<Datos>().set_cuenta("".into());
        }
    }
}

fn avisar(texto: &str) {
    if let Some(v) = con(|a| a.ventana.clone()).and_then(|v| v.upgrade()) {
        v.global::<Datos>().set_aviso(texto.into());
    }
}

/// Abre la ficha con lo que ya se sabe; lo demás llega enseguida
fn abrir(indice: usize) {
    let Some((ventana, ficha, cola, tareas)) = con(|a| {
        let o = a.obras.get(indice)?;
        a.abierta = Some(indice);
        let chica = a.portadas.get(&indice).cloned();
        let grande = portada_grande(o);
        let ficha = Ficha {
            titulo: o.titulo.as_str().into(),
            otros: o.titulos.romaji.clone().filter(|r| !r.eq_ignore_ascii_case(&o.titulo)).unwrap_or_default().into(),
            tipo: textos::tipo(&o.tipo).into(),
            estado: textos::estado(&o.estado).into(),
            puntaje: textos::puntaje(o.op.puntaje).into(),
            votos: o.op.votos.map(|v| format!("{} votos", textos::corto(v))).unwrap_or_default().into(),
            lista: chica.is_some(),
            portada: chica.unwrap_or_default(),
            tinte: tinte(o.color.as_deref()),
            ..Default::default()
        };
        let tareas = [Tarea::Ficha { indice, id: o.id.clone() }, Tarea::Portada { indice, url: grande, ancho: None }];
        Some((a.ventana.clone(), ficha, a.cola.clone(), tareas))
    })
    .flatten() else {
        return;
    };
    for t in tareas {
        cola.pedir(t);
    }
    if let Some(v) = ventana.upgrade() {
        let d = v.global::<Datos>();
        d.set_ficha(ficha);
        d.set_abierta(true);
    }
}

fn completar(indice: usize, llegada: Option<FichaObra>) {
    let Some((ventana, obra)) = con(|a| (a.ventana.clone(), a.obras[indice].clone())) else { return };
    let Some(v) = ventana.upgrade() else { return };
    let d = v.global::<Datos>();
    let mut ficha = d.get_ficha();
    let Some(f) = llegada else {
        ficha.aviso = "No se pudo cargar lo demás de esta obra. Revisa tu conexión.".into();
        return d.set_ficha(ficha);
    };
    let c = f.comunidad.unwrap_or_default();
    let mut otros: Vec<String> = Vec::new();
    for t in [Some(ficha.otros.to_string()), f.nativo].into_iter().flatten() {
        if !t.is_empty() && !t.eq_ignore_ascii_case(&obra.titulo) && !otros.contains(&t) {
            otros.push(t);
        }
    }
    ficha.otros = otros.join(" · ").into();
    ficha.resumen = c.resumen.map(|r| r.texto).unwrap_or_default().into();

    let fuentes: Vec<Dato> = [("anilist", "AniList"), ("myanimelist", "MyAnimeList"), ("kitsu", "Kitsu"), ("mangaupdates", "MangaUpdates")]
        .into_iter()
        .filter_map(|(clave, nombre)| c.fuentes.get(clave).map(|x| Dato { nombre: nombre.into(), valor: textos::puntaje(Some(x.puntaje)).into() }))
        .collect();
    ficha.fuentes = ModelRc::new(VecModel::from(fuentes));

    let mut datos: Vec<Dato> = Vec::new();
    let mut poner = |nombre: &str, valor: String| {
        if !valor.is_empty() {
            datos.push(Dato { nombre: nombre.into(), valor: valor.into() });
        }
    };
    let solo = f.autores.iter().all(|a| a.rol.as_deref() == Some("historia y arte"));
    let autores: Vec<String> = f.autores.iter().map(|a| match (&a.rol, solo) {
        (Some(rol), false) => format!("{} ({rol})", a.nombre),
        _ => a.nombre.clone(),
    }).collect();
    poner("Creado por", textos::enumerar(&autores));
    poner("Salió", obra.inicio.as_deref().map(textos::fecha).unwrap_or_default());
    poner("Terminó", f.fin.as_deref().map(textos::fecha).unwrap_or_default());
    let publicados = c.publicados.unwrap_or_default();
    let hasta = |fijo: Option<f64>, van: Option<f64>| match (fijo, van) {
        (Some(n), _) => textos::miles(n),
        (None, Some(n)) if obra.estado != "terminado" => format!("{} hasta ahora", textos::miles(n)),
        (None, Some(n)) => textos::miles(n),
        _ => String::new(),
    };
    if obra.tipo != "novela" {
        poner("Capítulos", hasta(f.capitulos, publicados.ultimo));
    }
    poner("Tomos", hasta(f.tomos, publicados.tomos));
    poner("Géneros", textos::generos(&obra.generos, 9));
    ficha.datos = ModelRc::new(VecModel::from(datos));
    let etiquetas: Vec<slint::SharedString> = c.etiquetas.iter().take(8).map(|e| e.nombre.as_str().into()).collect();
    ficha.etiquetas = ModelRc::new(VecModel::from(etiquetas));
    d.set_ficha(ficha);
}

// ---------- Para medir (FROZEN_MEDIR=archivo): cuánto tarda en abrir, qué tan fluido baja y cuánta memoria usa ----------
struct Medida {
    archivo: PathBuf,
    inicio: Instant,
    primera: Option<Duration>,
    datos: Option<Duration>,
    cuadros: Vec<Duration>,
    ultimo: Option<Instant>,
    midiendo: bool,
}

impl Medida {
    /// Con los datos puestos, espera a que lleguen las portadas y baja por la rejilla durante 8 segundos
    fn datos_listos(&mut self) -> Option<impl FnOnce() + use<>> {
        if self.datos.is_some() {
            return None;
        }
        self.datos = Some(self.inicio.elapsed());
        Some(|| slint::Timer::single_shot(Duration::from_millis(3500), bajar_solo))
    }
}

fn bajar_solo() {
    let Some(ventana) = con(|a| {
        if let Some(m) = a.medida.as_mut() {
            m.midiendo = true;
            m.cuadros.clear();
            m.ultimo = None;
        }
        a.ventana.clone()
    }) else {
        return;
    };
    if let Some(v) = ventana.upgrade() {
        v.set_bajada(-7200.0);
    }
    slint::Timer::single_shot(Duration::from_secs(8), move || {
        // Una foto de cómo la dibujó este equipo
        if let Some(foto) = ventana.upgrade().and_then(|v| v.window().take_snapshot().ok())
            && let Some(archivo) = con(|a| a.medida.as_ref().map(|m| m.archivo.with_extension("png"))).flatten()
        {
            let _ = image::save_buffer(archivo, foto.as_bytes(), foto.width(), foto.height(), image::ExtendedColorType::Rgba8);
        }
        con(|a| {
            let (memoria, columnas) = (red::memoria_mb(), a.columnas);
            if let Some(m) = a.medida.as_mut() {
                m.midiendo = false;
                m.cuadros.sort();
                let ms = |p: f32| m.cuadros.get(((m.cuadros.len() as f32 - 1.0) * p) as usize).map(|d| d.as_secs_f32() * 1000.0).unwrap_or(0.0);
                let largos = m.cuadros.iter().filter(|d| d.as_millis() > 33).count();
                let texto = format!(
                    "primer cuadro: {} ms\ncatálogo puesto: {} ms\nbajando 8 s: {} cuadros ({:.0} por segundo), mitad en {:.1} ms, 95 % en {:.1} ms, peor {:.1} ms, {} de más de 33 ms\nmemoria: {:.0} MB\ncolumnas: {}\n",
                    m.primera.unwrap_or_default().as_millis(), m.datos.unwrap_or_default().as_millis(), m.cuadros.len(), m.cuadros.len() as f32 / 8.0,
                    ms(0.5), ms(0.95), ms(1.0), largos, memoria, columnas
                );
                let _ = std::fs::write(&m.archivo, texto);
            }
        });
        let _ = slint::quit_event_loop();
    });
}

fn medir_cuadros(ventana: &Ventana) {
    let _ = ventana.window().set_rendering_notifier(|estado, _| {
        if !matches!(estado, slint::RenderingState::AfterRendering) {
            return;
        }
        con(|a| {
            let Some(m) = a.medida.as_mut() else { return };
            let ahora = Instant::now();
            m.primera.get_or_insert(m.inicio.elapsed());
            if m.midiendo {
                if let Some(u) = m.ultimo {
                    m.cuadros.push(ahora - u);
                }
                m.ultimo = Some(ahora);
            }
        });
    });
}

// ---------- Abrir la app ----------
fn puntos(ventana: &Ventana, ancho: f32) -> u32 {
    (ancho * ventana.window().scale_factor()).round().max(1.0) as u32
}

pub fn correr() -> Result<(), slint::PlatformError> {
    let inicio = Instant::now();
    let ventana = Ventana::new()?;
    // Para ver cómo queda en otro tamaño: FROZEN_TAMANO=390x844
    if let Some((w, h)) = std::env::var("FROZEN_TAMANO").ok().and_then(|t| t.split_once('x').and_then(|(w, h)| Some((w.parse::<f32>().ok()?, h.parse::<f32>().ok()?)))) {
        ventana.window().set_size(slint::LogicalSize::new(w, h));
    }
    let filas = Rc::new(Filas { aviso: ModelNotify::default() });
    let cola = Cola::nueva(|llegada| {
        let _ = slint::invoke_from_event_loop(move || llego(llegada));
    });
    let medida = std::env::var_os("FROZEN_MEDIR").map(|a| Medida { archivo: a.into(), inicio, primera: None, datos: None, cuadros: Vec::new(), ultimo: None, midiendo: false });
    let midiendo = medida.is_some();
    APP.with(|a| {
        *a.borrow_mut() = Some(App {
            ventana: ventana.as_weak(),
            cola: cola.clone(),
            filas: filas.clone(),
            obras: Vec::new(),
            nombres: Vec::new(),
            visibles: Vec::new(),
            texto: String::new(),
            tipo: String::new(),
            columnas: ventana.get_columnas().max(2) as usize,
            ancho: puntos(&ventana, ventana.get_ancho_tarjeta()),
            portadas: HashMap::new(),
            recientes: VecDeque::new(),
            pedidas: HashSet::new(),
            abierta: None,
            firma: 0,
            dia: String::new(),
            intentos: 0,
            reintento: slint::Timer::default(),
            medida,
        })
    });
    if midiendo {
        medir_cuadros(&ventana);
    }

    let d = ventana.global::<Datos>();
    d.set_filas(ModelRc::from(filas as Rc<dyn Model<Data = Fila>>));
    d.on_buscar(|t| {
        con(|a| a.texto = t.to_string());
        repintar();
    });
    d.on_filtrar(|t| {
        con(|a| a.tipo = t.to_string());
        repintar();
    });
    let v = ventana.as_weak();
    d.on_rejilla(move |n, ancho| {
        let Some(v) = v.upgrade() else { return };
        let ancho = puntos(&v, ancho);
        let cambio = con(|a| {
            // Si el tamaño cambió de verdad, las portadas se vuelven a armar a su medida (ya están guardadas)
            let otro_tamano = ancho.abs_diff(a.ancho) * 8 > a.ancho;
            if otro_tamano {
                a.ancho = ancho;
                a.portadas.clear();
                a.recientes.clear();
                a.pedidas.clear();
            }
            std::mem::replace(&mut a.columnas, n.max(1) as usize) != n as usize || otro_tamano
        });
        if cambio.unwrap_or(false) {
            repintar();
        }
    });
    d.on_abrir(|i| abrir(i as usize));
    d.on_reintentar(|| {
        hay_falla(false);
        if let Some(v) = con(|a| a.ventana.clone()).and_then(|v| v.upgrade()) {
            v.global::<Datos>().set_cuenta("Cargando…".into());
        }
        pedir_lista();
    });
    let v = ventana.as_weak();
    d.on_cerrar(move || {
        con(|a| a.abierta = None);
        if let Some(v) = v.upgrade() {
            v.global::<Datos>().set_abierta(false);
        }
    });
    cola.pedir(Tarea::Lista);
    ventana.run()
}

#[cfg(target_os = "android")]
#[unsafe(no_mangle)]
fn android_main(app: slint::android::AndroidApp) {
    if let Some(carpeta) = app.internal_data_path() {
        red::usar_carpeta(carpeta.join("guardado"));
    }
    if slint::android::init(app).is_ok() {
        let _ = correr();
    }
}
