//! Lo que se baja (y se guarda en el equipo), en hilos aparte para no trabar la interfaz.

use slint::{Rgba8Pixel, SharedPixelBuffer};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::Duration;

const SITIO: &str = "https://frozen-project.vercel.app/";
const HILOS: usize = 6;
/// Si se baja rápido por la rejilla, las portadas que ya pasaron no se piden
const MAX_EN_COLA: usize = 60;

#[derive(Clone)]
pub enum Tarea {
    Lista,
    Ficha { indice: usize, id: String },
    /// «ancho»: el que va a ocupar en la rejilla (None: la de la ficha, como venga)
    Portada { indice: usize, url: String, ancho: Option<u32> },
}

pub enum Llegada {
    Lista { datos: Vec<u8>, de_internet: bool },
    Ficha { indice: usize, datos: Vec<u8> },
    Portada { indice: usize, ancho: Option<u32>, imagen: SharedPixelBuffer<Rgba8Pixel> },
    Fallo { tarea: Tarea, error: String },
}

pub struct Cola {
    tareas: Mutex<Vec<Tarea>>,
    hay: Condvar,
}

impl Cola {
    pub fn nueva(avisar: impl Fn(Llegada) + Send + Sync + 'static) -> Arc<Cola> {
        let cola = Arc::new(Cola { tareas: Mutex::new(Vec::new()), hay: Condvar::new() });
        let avisar = Arc::new(avisar);
        for _ in 0..HILOS {
            let (cola, avisar) = (cola.clone(), avisar.clone());
            std::thread::spawn(move || {
                loop {
                    let tarea = {
                        let mut t = cola.tareas.lock().unwrap();
                        loop {
                            match t.pop() {
                                Some(x) => break x, // la última que se pidió es la que se está viendo
                                None => t = cola.hay.wait(t).unwrap(),
                            }
                        }
                    };
                    hacer(tarea, &*avisar);
                }
            });
        }
        cola
    }

    /// Encarga algo. Devuelve las portadas que se dejaron de pedir porque la cola se llenó
    pub fn pedir(&self, tarea: Tarea) -> Vec<usize> {
        let mut t = self.tareas.lock().unwrap();
        t.push(tarea);
        let mut sobran = Vec::new();
        while t.len() > MAX_EN_COLA {
            let Some(p) = t.iter().position(|x| matches!(x, Tarea::Portada { ancho: Some(_), .. })) else { break };
            if let Tarea::Portada { indice, .. } = t.remove(p) {
                sobran.push(indice);
            }
        }
        drop(t);
        self.hay.notify_one();
        sobran
    }
}

fn hacer(tarea: Tarea, avisar: &(dyn Fn(Llegada) + Send + Sync)) {
    let resultado = match &tarea {
        Tarea::Lista => {
            // Primero lo guardado, que se ve al instante; después, lo de hoy
            if let Some(datos) = guardado("lista.json") {
                avisar(Llegada::Lista { datos, de_internet: false });
            }
            bajar(&format!("{SITIO}datos/lista.json"), Some("lista.json"), false).map(|datos| Llegada::Lista { datos, de_internet: true })
        }
        Tarea::Ficha { indice, id } => {
            let archivo = format!("fichas-{id}.json");
            bajar(&format!("{SITIO}datos/fichas/{id}.json"), Some(&archivo), false)
                .or_else(|e| guardado(&archivo).ok_or(e))
                .map(|datos| Llegada::Ficha { indice: *indice, datos })
        }
        Tarea::Portada { indice, url, ancho } => {
            let nombre = url.rsplit('/').next().unwrap_or("portada");
            let archivo = format!("{}-{nombre}", if url.contains("/large/") { "g" } else { "m" });
            bajar(url, Some(&archivo), true).and_then(|datos| imagen(&datos, *ancho)).map(|imagen| Llegada::Portada { indice: *indice, ancho: *ancho, imagen })
        }
    };
    avisar(resultado.unwrap_or_else(|error| Llegada::Fallo { tarea, error }));
}

/// Abre la imagen y, si se va a ver más chica, la deja de una vez a su tamaño: se ve nítida y ocupa menos memoria
fn imagen(datos: &[u8], ancho: Option<u32>) -> Result<SharedPixelBuffer<Rgba8Pixel>, String> {
    let mut i = image::load_from_memory(datos).map_err(|e| e.to_string())?.into_rgba8();
    if let Some(ancho) = ancho.filter(|a| i.width() * 20 > a * 21) {
        let alto = (i.height() as u64 * ancho as u64 / i.width() as u64).max(1) as u32;
        i = image::imageops::resize(&i, ancho, alto, image::imageops::FilterType::CatmullRom);
    }
    Ok(SharedPixelBuffer::clone_from_slice(i.as_raw(), i.width(), i.height()))
}

/// Baja una dirección y la guarda. Si «vale_lo_guardado» (las portadas no cambian), no vuelve a bajarla
fn bajar(url: &str, archivo: Option<&str>, vale_lo_guardado: bool) -> Result<Vec<u8>, String> {
    if vale_lo_guardado && let Some(datos) = archivo.and_then(guardado) {
        return Ok(datos);
    }
    // Para probar sin internet: FROZEN_LOCAL es una copia de la página y FROZEN_PORTADAS, una carpeta con portadas
    if let Some(base) = std::env::var_os("FROZEN_LOCAL") {
        let ruta = match url.strip_prefix(SITIO) {
            Some(resto) => Path::new(&base).join(resto),
            None => {
                let nombre = url.rsplit('/').next().unwrap_or("");
                let p = PathBuf::from(std::env::var_os("FROZEN_PORTADAS").unwrap_or_default());
                let grande = p.join("large").join(nombre);
                if url.contains("/large/") && grande.exists() { grande } else { p.join("medium").join(nombre) }
            }
        };
        std::thread::sleep(Duration::from_millis(60));
        return std::fs::read(&ruta).map_err(|e| format!("{}: {e}", ruta.display()));
    }
    static AGENTE: OnceLock<ureq::Agent> = OnceLock::new();
    let agente = AGENTE.get_or_init(|| {
        ureq::Agent::config_builder()
            .timeout_global(Some(Duration::from_secs(25)))
            .user_agent("FrozenProject-app/0.1 (prueba)")
            .build()
            .into()
    });
    let datos = agente.get(url).call().map_err(|e| e.to_string())?.body_mut().with_config().limit(30_000_000).read_to_vec().map_err(|e| e.to_string())?;
    if let (Some(archivo), Some(carpeta)) = (archivo, carpeta()) {
        let _ = std::fs::create_dir_all(&carpeta);
        let _ = std::fs::write(carpeta.join(archivo), &datos);
    }
    Ok(datos)
}

// ---------- Lo guardado en el equipo ----------
static CARPETA: OnceLock<PathBuf> = OnceLock::new();

/// En Android la da el sistema (la carpeta privada de la app)
#[allow(dead_code)]
pub fn usar_carpeta(ruta: PathBuf) {
    let _ = CARPETA.set(ruta);
}

fn carpeta() -> Option<PathBuf> {
    if let Some(c) = CARPETA.get() {
        return Some(c.clone());
    }
    let variable = |n: &str| std::env::var_os(n).filter(|v| !v.is_empty()).map(PathBuf::from);
    let base = if cfg!(windows) { variable("LOCALAPPDATA") } else { variable("XDG_CACHE_HOME").or_else(|| variable("HOME").map(|h| h.join(".cache"))) };
    base.map(|b| b.join("frozen-prueba"))
}

fn guardado(archivo: &str) -> Option<Vec<u8>> {
    std::fs::read(carpeta()?.join(archivo)).ok()
}

/// Memoria que usa el programa ahora, en MB (0 si no se sabe)
pub fn memoria_mb() -> f64 {
    #[cfg(any(target_os = "linux", target_os = "android"))]
    {
        let estado = std::fs::read_to_string("/proc/self/status").unwrap_or_default();
        return estado.lines().find_map(|l| l.strip_prefix("VmRSS:")).and_then(|l| l.trim().trim_end_matches("kB").trim().parse::<f64>().ok()).unwrap_or(0.0) / 1024.0;
    }
    #[allow(unreachable_code)]
    0.0
}
