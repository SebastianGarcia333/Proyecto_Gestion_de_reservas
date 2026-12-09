(function () {
    const CLAVE_SESION = window.CLAVE_SESION_PV || "pasionViajera_sesion";
    const entrar = document.querySelector("a.btn-sesion");
    const menu = document.querySelector(".menu-cuenta");
    const resumen = menu ? menu.querySelector("summary") : null;
    const ICONO_RESERVAS = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
    const ICONO_ADMIN = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>';

    function obtenerSesion() {
        return typeof window.leerSesion === "function" ? window.leerSesion() : null;
    }

    function rutaHtml(archivo) {
        return location.pathname.includes("/HTML/") ? archivo : "HTML/" + archivo;
    }

    function asegurarEnlace(contenedor, clase, href, icono, texto, visible) {
        const existente = contenedor.querySelector("." + clase);
        if (visible && !existente) {
            const enlace = document.createElement("a");
            enlace.className = "enlace-cuenta " + clase;
            enlace.href = href;
            enlace.innerHTML = icono + "<span>" + texto + "</span>";
            contenedor.insertBefore(enlace, contenedor.querySelector(".cerrar-sesion"));
        } else if (!visible && existente) {
            existente.remove();
        }
    }

    function actualizarEnlacesCuenta(sesion) {
        if (!menu) return;
        const contenedor = menu.querySelector(".opciones-cuenta");
        if (!contenedor) return;

        const autenticado = Boolean(sesion?.token);
        const esAdmin = Boolean(sesion?.rol && sesion.rol.toLowerCase() === "administrador");

        asegurarEnlace(contenedor, "enlace-reservas-cuenta", rutaHtml("reservas.html"), ICONO_RESERVAS, "Mis reservas", autenticado);
        asegurarEnlace(contenedor, "enlace-admin-cuenta", rutaHtml("CRUD.html"), ICONO_ADMIN, "Panel administrador", esAdmin);
    }

    function actualizarMenu() {
        const sesion = obtenerSesion();
        if (entrar) entrar.hidden = Boolean(sesion);
        if (!menu) return;

        menu.hidden = !sesion;
        menu.open = false;

        const nombreCorto = menu.querySelector(".nombre-corto");
        const nombreCuenta = menu.querySelector(".nombre-cuenta");
        if (nombreCorto) nombreCorto.textContent = sesion ? sesion.nombre.trim().split(/\s+/)[0] : "";
        if (nombreCuenta) {
            nombreCuenta.textContent = sesion ? sesion.nombre : "";
            if (sesion?.rol) {
                const rol = document.createElement("span");
                rol.className = "rol-cuenta";
                rol.textContent = sesion.rol;
                nombreCuenta.append(rol);
            }
        }
        actualizarEnlacesCuenta(sesion);
    }

    function sincronizarYNotificar() {
        actualizarMenu();
        document.dispatchEvent(new Event("cambioDeSesion"));
    }

    async function verificarCuentaConApi() {
        const sesion = obtenerSesion();
        if (!sesion?.token || typeof window.pedirApi !== "function") return;

        try {
            const perfil = await window.pedirApi("/api/cuenta");
            if (!perfil) return;
            const nombreCompleto = `${perfil.nombre || ""} ${perfil.apellido || ""}`.trim() || sesion.nombre;
            if (nombreCompleto !== sesion.nombre || perfil.rol !== sesion.rol || perfil.email !== sesion.correo) {
                window.guardarSesion({
                    ...sesion,
                    id: perfil.id,
                    nombre: nombreCompleto,
                    soloNombre: perfil.nombre,
                    apellido: perfil.apellido,
                    correo: perfil.email,
                    rol: perfil.rol
                });
            }
        } catch {
            // Si el token vencio (401), pedirApi cierra sesion automaticamente.
        }
    }

    if (menu) {
        menu.querySelector(".cerrar-sesion").addEventListener("click", () => {
            if (typeof window.cerrarSesion === "function") {
                window.cerrarSesion();
            } else {
                localStorage.removeItem(CLAVE_SESION);
                sincronizarYNotificar();
            }
            if (entrar) entrar.focus();
        });
        document.addEventListener("click", (evento) => {
            if (menu.open && !menu.contains(evento.target)) menu.open = false;
        });
        document.addEventListener("keydown", (evento) => {
            if (menu.open && evento.key === "Escape") {
                menu.open = false;
                if (resumen) resumen.focus();
            }
        });
    }

    document.addEventListener("cambioDeSesion", actualizarMenu);

    window.addEventListener("storage", (evento) => {
        if (evento.key === CLAVE_SESION || evento.key === null) sincronizarYNotificar();
    });
    window.addEventListener("pageshow", (evento) => {
        if (evento.persisted) sincronizarYNotificar();
    });

    window.sesionActual = obtenerSesion;
    sincronizarYNotificar();
    verificarCuentaConApi();
})();
