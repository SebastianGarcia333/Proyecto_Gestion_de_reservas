// Inicio de sesion conectado al backend via fetch (POST /api/login)
(function () {
    const form = document.getElementById("formLogin");
    if (!form) return;

    const campoCorreo = document.getElementById("correoLogin");
    const campoClave = document.getElementById("contrasenaLogin");
    const botonEnviar = form.querySelector('button[type="submit"]');

    function mostrarError(campo, mensaje) {
        campo.setAttribute("aria-invalid", "true");
        document.getElementById("error-" + campo.id).textContent = mensaje;
    }

    function limpiarError(campo) {
        campo.removeAttribute("aria-invalid");
        document.getElementById("error-" + campo.id).textContent = "";
    }

    form.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        const correo = campoCorreo.value.trim().toLowerCase();
        const contrasena = campoClave.value;
        let primerError = null;

        limpiarError(campoCorreo);
        limpiarError(campoClave);

        // 1. Campos vacios
        if (correo === "") {
            mostrarError(campoCorreo, "Escribe tu correo.");
            primerError = campoCorreo;
        }
        if (contrasena === "") {
            mostrarError(campoClave, "Escribe tu contraseña.");
            primerError = primerError || campoClave;
        }
        if (primerError) {
            primerError.focus();
            return;
        }

        // 2. Formato del correo
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
            mostrarError(campoCorreo, "Escribe un correo válido.");
            campoCorreo.focus();
            return;
        }

        // 3. Autenticacion contra el backend con fetch (POST /api/login)
        const textoOriginal = botonEnviar ? botonEnviar.textContent : "";
        if (botonEnviar) {
            botonEnviar.disabled = true;
            botonEnviar.textContent = "Ingresando...";
        }

        try {
            const respuesta = await window.pedirApi("/api/login", {
                metodo: "POST",
                cuerpo: { email: correo, contrasena },
                conAuth: false
            });

            const usuario = respuesta.usuario || {};
            const nombreCompleto = `${usuario.nombre || ""} ${usuario.apellido || ""}`.trim() || correo;

            window.guardarSesion({
                id: usuario.id,
                nombre: nombreCompleto,
                soloNombre: usuario.nombre || "",
                apellido: usuario.apellido || "",
                correo: usuario.email || correo,
                rol: usuario.rol || "Cliente",
                token: respuesta.token
            });

            // Inicio consume esta marca al llegar, asi el saludo no se repite al recargar.
            window.location.href = "../index.html#sesion-iniciada";
        } catch (error) {
            const mensaje = error?.message || "No se pudo iniciar sesión.";
            mostrarError(campoClave, mensaje);
            campoClave.focus();
        } finally {
            if (botonEnviar) {
                botonEnviar.disabled = false;
                botonEnviar.textContent = textoOriginal;
            }
        }
    });

    campoCorreo.addEventListener("input", () => limpiarError(campoCorreo));
    campoClave.addEventListener("input", () => limpiarError(campoClave));
})();
