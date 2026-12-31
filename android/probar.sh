#!/bin/bash
# Abre la app en el celular simulado, la usa un poco y le toma fotos (lo corre .github/workflows/app.yml)
export PATH="$ANDROID_HOME/platform-tools:$PATH"
p=app.vercel.frozen_project.prueba
mkdir -p fotos
foto(){ adb exec-out screencap -p > "fotos/$1.png"; echo "foto: $1"; }
viva(){
    if adb shell pidof $p > /dev/null; then echo "bien: sigue abierta ($1)"; return; fi
    echo "MAL: se cerró ($1)"; adb logcat -d | grep -iE "fatal|panic|slint|frozen|backtrace|AndroidRuntime| F " | tail -80; foto "cerrada"; exit 1
}
adb install -r salida/simulado.apk || exit 1
adb logcat -c
densidad=$(adb shell wm density | grep -o '[0-9]*' | tail -1)
dp(){ echo $(($1 * densidad / 160)); }
toque(){ adb shell input tap "$(dp "$1")" "$(dp "$2")"; }
desliza(){ adb shell input swipe "$(dp 200)" "$(dp "$1")" "$(dp 200)" "$(dp "$2")" "$3"; }
echo "pantalla: $(adb shell wm size | tail -1), densidad $densidad"

# Primero sin internet, para ver el aviso; después vuelve y se debe cargar solo
adb shell cmd connectivity airplane-mode enable; sleep 3
adb shell am start -W -n $p/android.app.NativeActivity
sleep 4; foto 1-sin-conexion; viva "sin conexión"
adb shell cmd connectivity airplane-mode disable
for i in $(seq 1 30); do adb shell ping -c 1 -W 2 frozen-project.vercel.app > /dev/null 2>&1 && break; sleep 2; done; echo "internet a los $((i * 2)) s"
sleep 25; foto 2-catalogo; viva "catálogo"

# Despacio: el celular simulado dibuja sin tarjeta gráfica, y con un toque rápido casi no alcanza a moverse
desliza 700 300 1500; sleep 1; foto 3-bajando; desliza 700 300 1500; desliza 700 300 600; sleep 3; foto 4-mas-abajo; viva "bajar"
for i in 1 2 3 4; do desliza 320 760 1000; done; sleep 2

toque 100 420; sleep 5; foto 5-ficha; viva "ficha"
desliza 700 300 300; sleep 2; foto 6-ficha-abajo
adb shell input keyevent BACK; sleep 2; foto 7-volver; viva "atrás"

toque 200 130; sleep 3; adb shell input text "frieren"; sleep 4; foto 8-buscar; viva "buscar"
adb shell input keyevent BACK; sleep 2; foto 9-sin-teclado

# Cerrarla y volverla a abrir, sin internet
adb shell am force-stop $p
adb shell cmd connectivity airplane-mode enable; sleep 3
adb shell am start -W -n $p/android.app.NativeActivity; sleep 6; foto 10-sin-internet; viva "sin internet"
adb shell cmd connectivity airplane-mode disable

# Salir con atrás y volver
adb shell input keyevent BACK; sleep 2; foto 11-salio
adb shell am start -W -n $p/android.app.NativeActivity; sleep 5; foto 12-volvio; viva "volver a entrar"
adb shell dumpsys meminfo $p | grep -E "TOTAL PSS|TOTAL:|Graphics|Native Heap" | head -6
adb logcat -d | grep -iE "panic|slint" | tail -20
echo "terminó"
