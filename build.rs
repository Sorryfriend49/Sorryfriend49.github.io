fn main() {
    let config = slint_build::CompilerConfiguration::new().with_style("fluent-dark".into());
    slint_build::compile_with_config("ui/app.slint", config).expect("la interfaz no compiló");

    // El ícono y el nombre que muestra Windows
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let mut r = winresource::WindowsResource::new();
        r.set_icon("ui/iconos/icono.ico").set("ProductName", "Frozen Project").set("FileDescription", "Frozen Project (prueba)");
        r.compile().expect("no se pudo poner el ícono");
    }
}
