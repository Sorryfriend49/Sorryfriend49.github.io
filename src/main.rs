// En Windows, sin la ventana negra de la consola
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Con «--features skia» se dibuja con Skia, si no se pide otra cosa en SLINT_BACKEND
    #[cfg(feature = "skia")]
    if std::env::var_os("SLINT_BACKEND").is_none() && slint::BackendSelector::new().renderer_name("skia".into()).select().is_err() {
        eprintln!("No se pudo usar Skia: se dibuja con lo que haya");
    }
    if let Err(error) = frozen_prueba::correr() {
        eprintln!("No se pudo abrir: {error}");
        std::process::exit(1);
    }
}
