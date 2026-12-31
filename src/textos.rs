//! Los textos como los escribe la página: fechas, puntajes, tipos y búsqueda sin tildes.

use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

pub fn tipo(clave: &str) -> &'static str {
    match clave {
        "manga" => "Manga",
        "manhwa" => "Manhwa",
        "manhua" => "Manhua",
        "novela" => "Novela",
        _ => "",
    }
}

pub fn estado(clave: &str) -> &'static str {
    match clave {
        "terminado" => "Terminada",
        "en-publicacion" => "En publicación",
        "pausado" => "En pausa",
        "cancelado" => "Cancelada",
        "proximamente" => "Por estrenar",
        _ => "",
    }
}

fn genero(clave: &str) -> &str {
    match clave {
        "accion" => "Acción",
        "aventura" => "Aventura",
        "ciencia-ficcion" => "Ciencia ficción",
        "comedia" => "Comedia",
        "chicas-magicas" => "Chicas mágicas",
        "deportes" => "Deportes",
        "drama" => "Drama",
        "fantasia" => "Fantasía",
        "mecha" => "Mecha",
        "misterio" => "Misterio",
        "musica" => "Música",
        "psicologico" => "Psicológico",
        "recuentos-de-la-vida" => "Recuentos de la vida",
        "romance" => "Romance",
        "sobrenatural" => "Sobrenatural",
        "suspenso" => "Suspenso",
        "terror" => "Terror",
        otro => otro,
    }
}

pub fn generos(claves: &[String], cuantos: usize) -> String {
    claves.iter().take(cuantos).map(|g| genero(g)).collect::<Vec<_>>().join(", ")
}

/// 84.6 -> "8,5"
pub fn puntaje(p: Option<f64>) -> String {
    p.map(|p| format!("{:.1}", p / 10.0).replace('.', ",")).unwrap_or_default()
}

/// 10500 -> "10.500"; 1198 -> "1198" (como en español)
pub fn miles(n: f64) -> String {
    let n = n.round() as i64;
    if n < 10_000 { n.to_string() } else { format!("{}.{:03}", n / 1000, n % 1000) }
}

/// 153000 -> "153 mil"; 1200000 -> "1,2 M"
pub fn corto(n: f64) -> String {
    match n {
        n if n >= 1e6 => format!("{:.1} M", n / 1e6).replace('.', ","),
        n if n >= 1e4 => format!("{:.0} mil", n / 1e3),
        n if n >= 1e3 => format!("{:.1} mil", n / 1e3).replace('.', ",").replace(",0 mil", " mil"),
        n => format!("{n:.0}"),
    }
}

/// "2012-07-30" -> "30 jul 2012"
pub fn fecha(iso: &str) -> String {
    const MESES: [&str; 12] = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
    let p: Vec<usize> = iso.split('-').filter_map(|x| x.parse().ok()).collect();
    match p[..] {
        [a, m, d] if (1..=12).contains(&m) => format!("{d} {} {a}", MESES[m - 1]),
        [a, m] if (1..=12).contains(&m) => format!("{} {a}", MESES[m - 1]),
        [a, ..] => a.to_string(),
        _ => String::new(),
    }
}

/// "2012-07-30" -> "30 jul"
pub fn dia_y_mes(iso: &str) -> String {
    let f = fecha(iso);
    f.rsplit_once(' ').map(|(d, _)| d.to_string()).unwrap_or(f)
}

pub fn enumerar(lista: &[String]) -> String {
    match lista {
        [] => String::new(),
        [una] => una.clone(),
        [antes @ .., ultima] => format!("{} y {ultima}", antes.join(", ")),
    }
}

/// Sin tildes, mayúsculas ni signos: "Pokémon" y "pokemon" son lo mismo
pub fn normalizar(texto: &str) -> String {
    let limpio: String = texto.nfd().filter(|c| !is_combining_mark(*c)).flat_map(char::to_lowercase).map(|c| if c.is_alphanumeric() { c } else { ' ' }).collect();
    limpio.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Qué tan bien coincide un nombre con lo buscado: 0 si empieza así, 1 si alguna palabra empieza así, 2 si aparece en
/// otra parte (también escrito sin espacios: "chainsawman")
pub fn coincide(nombre: &str, q: &str) -> Option<u8> {
    if nombre.starts_with(q) {
        return Some(0);
    }
    if q.split(' ').all(|p| nombre.contains(p)) {
        let primera = q.split(' ').next().unwrap_or(q);
        return Some(if nombre.split(' ').any(|p| p.starts_with(primera)) { 1 } else { 2 });
    }
    let junto = q.replace(' ', "");
    (junto.len() >= 3 && nombre.replace(' ', "").contains(&junto)).then_some(2)
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn escribe_como_la_pagina() {
        assert_eq!(puntaje(Some(84.6)), "8,5");
        assert_eq!(miles(1198.0), "1198");
        assert_eq!(miles(10500.0), "10.500");
        assert_eq!(corto(153_000.0), "153 mil");
        assert_eq!(corto(6900.0), "6,9 mil");
        assert_eq!(fecha("2012-07-30"), "30 jul 2012");
        assert_eq!(dia_y_mes("2012-07-30"), "30 jul");
        assert_eq!(enumerar(&["A".into(), "B".into(), "C".into()]), "A, B y C");
    }

    #[test]
    fn busca_sin_tildes() {
        assert_eq!(normalizar("Pokémon: ¡Ōkami!"), "pokemon okami");
        assert_eq!(coincide("chainsaw man", "chainsawman"), Some(2));
        assert_eq!(coincide("attack on titan", "titan"), Some(1));
        assert_eq!(coincide("berserk", "ber"), Some(0));
        assert_eq!(coincide("berserk", "one"), None);
    }
}
