(function () {
    const CLAVE_SESION = window.CLAVE_SESION_PV || "pasionViajera_sesion";
    const entrar = document.querySelector("a.btn-sesion");
    const menu = document.querySelector(".menu-cuenta");
    const resumen = menu ? menu.querySelector("summary") : null;

    function obtenerSesion() {
        return typeof window.leerSesion === "function" ? window.leerSesion() : null;
    }

    function rutaCrud() {
        return location.pathname.includes("/HTML/") ? "CRUD.html" : "HTML/CRUD.html";
    }

    function actualizarEnlaceAdmin(sesion) {
        if (!menu) return;
        const contenedor = menu.querySelector(".opciones-cuenta");
        if (!contenedor) return;

        const existente = contenedor.querySelector(".enlace-admin-cuenta");
        const esAdmin = Boolean(sesion?.rol && sesion.rol.toLowerCase().includes("administrador"));

        if (esAdmin && !existente) {
            const enlace = document.createElement("a");
            enlace.className = "enlace-admin-cuenta";
            enlace.href = rutaCrud();
            enlace.textContent = "Panel administrador";
            contenedor.insertBefore(enlace, contenedor.querySelector(".cerrar-sesion"));
        } else if (!esAdmin && existente) {
            existente.remove();
        }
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
            nombreCuenta.textContent = sesion
                ? (sesion.rol ? `${sesion.nombre} (${sesion.rol})` : sesion.nombre)
                : "";
        }
        actualizarEnlaceAdmin(sesion);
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
