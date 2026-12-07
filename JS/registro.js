// Registro de usuario conectado al backend via fetch (POST /api/registro)
const formulario = document.getElementById("formRegistro");

const reglas = [
    {
        id: "nombre",
        valido: (valor) => {
            const partes = valor.trim().split(/\s+/);
            return partes.length >= 2 && partes.every((parte) => /^[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*$/u.test(parte));
        },
        mensaje: "Escribe tu nombre y apellido, usando solo letras."
    },
    {
        id: "telefono",
        valido: (valor) => /^[0-9]{7,15}$/.test(valor),
        mensaje: "El teléfono debe tener solo números (entre 7 y 15 dígitos)."
    },
    {
        id: "correo",
        valido: (valor) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor),
        mensaje: "Escribe un correo válido."
    },
    {
        id: "contrasena",
        valido: (valor) => valor.length >= 8 && valor.length <= 72,
        mensaje: "La contraseña debe tener entre 8 y 72 caracteres."
    },
    {
        id: "confirmarContrasena",
        valido: (valor, usuario) => valor !== "" && valor === usuario.contrasena,
        mensaje: "Las contraseñas no coinciden."
    }
];

function mostrarError(id, mensaje) {
    const campo = document.getElementById(id);
    if (!campo) return;
    campo.setAttribute("aria-invalid", "true");
    const span = document.getElementById("error-" + id);
    if (span) span.textContent = mensaje;
}

function limpiarError(id) {
    const campo = document.getElementById(id);
    if (!campo) return;
    campo.removeAttribute("aria-invalid");
    const span = document.getElementById("error-" + id);
    if (span) span.textContent = "";
}

function obtenerDatosFormulario() {
    return {
        nombre: document.getElementById("nombre").value.trim().replace(/\s+/g, " "),
        telefono: document.getElementById("telefono").value.trim(),
        correo: document.getElementById("correo").value.trim().toLowerCase(),
        contrasena: document.getElementById("contrasena").value,
        confirmarContrasena: document.getElementById("confirmarContrasena").value
    };
}

function validarFormulario(usuario) {
    let esValido = true;
    let primerError = null;

    reglas.forEach((regla) => {
        const campo = document.getElementById(regla.id);
        const valor = usuario[regla.id];

        if (regla.valido(valor, usuario)) {
            limpiarError(regla.id);
        } else {
            mostrarError(regla.id, regla.mensaje);
            esValido = false;
            if (!primerError) primerError = campo;
        }
    });

    if (primerError) primerError.focus();
    return esValido;
}

function separarNombreYApellido(nombreCompleto) {
    const partes = nombreCompleto.trim().split(/\s+/);
    const nombre = partes[0] || "";
    const apellido = partes.slice(1).join(" ") || partes[0] || "";
    return { nombre, apellido };
}

if (formulario) {
    const botonEnviar = formulario.querySelector('button[type="submit"]');

    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        const usuario = obtenerDatosFormulario();
        if (!validarFormulario(usuario)) return;

        const { nombre, apellido } = separarNombreYApellido(usuario.nombre);
        const textoOriginal = botonEnviar ? botonEnviar.textContent : "";
        if (botonEnviar) {
            botonEnviar.disabled = true;
            botonEnviar.textContent = "Creando cuenta...";
        }

        try {
            await window.pedirApi("/api/registro", {
                metodo: "POST",
                cuerpo: {
                    nombre,
                    apellido,
                    email: usuario.correo,
                    contrasena: usuario.contrasena,
                    telefono: usuario.telefono
                },
                conAuth: false
            });

            formulario.reset();

            // Lleva a la pestana de inicio de sesion y precarga el correo recien creado
            const pestanaLogin = document.getElementById("tab-login");
            if (pestanaLogin) pestanaLogin.click();
            const correoLogin = document.getElementById("correoLogin");
            if (correoLogin) {
                correoLogin.value = usuario.correo;
                correoLogin.focus();
            }
            if (typeof mostrarAvisoCuenta === "function") {
                mostrarAvisoCuenta("Cuenta creada", "Ya puedes iniciar sesión con tu correo.", correoLogin);
            }
        } catch (error) {
            if (error?.status === 409) {
                mostrarError("correo", error.message || "Ya existe una cuenta con este correo.");
                document.getElementById("correo").focus();
            } else if (error?.campos && Object.keys(error.campos).length > 0) {
                const mapa = { email: "correo", contrasena: "contrasena", nombre: "nombre", apellido: "nombre", telefono: "telefono" };
                let primerCampo = null;
                for (const [clave, texto] of Object.entries(error.campos)) {
                    const id = mapa[clave] || "correo";
                    mostrarError(id, texto);
                    if (!primerCampo) primerCampo = document.getElementById(id);
                }
                if (primerCampo) primerCampo.focus();
            } else {
                mostrarError("correo", error?.message || "No fue posible crear la cuenta.");
                document.getElementById("correo").focus();
            }
        } finally {
            if (botonEnviar) {
                botonEnviar.disabled = false;
                botonEnviar.textContent = textoOriginal;
            }
        }
    });

    reglas.forEach((regla) => {
        const el = document.getElementById(regla.id);
        if (el) el.addEventListener("input", () => limpiarError(regla.id));
    });

    const campoContrasena = document.getElementById("contrasena");
    if (campoContrasena) {
        campoContrasena.addEventListener("input", () => limpiarError("confirmarContrasena"));
    }
}
