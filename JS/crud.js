// Panel de administrador protegido por rol (solo Administrador verificado contra GET /api/cuenta)
// Endpoints: GET/POST/PUT/DELETE /api/paquetes y /api/destinos.

let paquetes = [];
let mapaDestinos = new Map();
let idPorEliminar = null;
let accesoConfirmado = false;
const campos = ["nombre", "pais", "ciudad", "categoria", "duracion", "cupos", "precio", "descripcion"];
const modalEliminar = obtener("modalEliminar");
const botonConfirmar = obtener("confirmarEliminar");

function obtener(id) {
    return document.getElementById(id);
}

function formatoPrecio(numero) {
    return "$ " + Number(numero || 0).toLocaleString("es-CO");
}

function mostrarMensaje(texto, esError = false) {
    const el = obtener("mensajeGuardado");
    if (!el) return;
    el.textContent = texto;
    el.dataset.error = String(esError);
    el.setAttribute("role", esError ? "alert" : "status");
}

function textoSeguro(valor) {
    return String(valor ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function denegarAcceso(destino) {
    accesoConfirmado = false;
    const panel = obtener("panelAdmin");
    if (panel) panel.hidden = true;
    window.location.replace(destino);
}

// Verifica el JWT y el rol directamente en el backend antes de mostrar el panel.
async function verificarAccesoAdministrador() {
    const token = typeof window.leerToken === "function" ? window.leerToken() : null;
    if (!token) {
        denegarAcceso("login_registro.html");
        return false;
    }

    try {
        const perfil = await window.pedirApi("/api/cuenta");
        const esAdmin = Boolean(perfil?.rol && perfil.rol.toLowerCase() === "administrador");
        if (!esAdmin) {
            denegarAcceso("../index.html");
            return false;
        }

        const sesionActual = window.leerSesion() || {};
        const nombreCompleto = `${perfil.nombre || ""} ${perfil.apellido || ""}`.trim() || sesionActual.nombre;
        window.guardarSesion({
            ...sesionActual,
            id: perfil.id,
            nombre: nombreCompleto,
            soloNombre: perfil.nombre,
            apellido: perfil.apellido,
            correo: perfil.email,
            rol: perfil.rol
        });

        accesoConfirmado = true;
        const avisoCarga = obtener("verificandoAcceso");
        if (avisoCarga) avisoCarga.hidden = true;
        const panel = obtener("panelAdmin");
        if (panel) panel.hidden = false;
        mostrarMensaje(`Sesión de Administrador activa (${nombreCompleto}).`);
        return true;
    } catch (error) {
        if (error?.status === 401 || error?.status === 403 || !window.leerToken()) {
            denegarAcceso("login_registro.html");
        } else {
            const texto = obtener("textoVerificando");
            if (texto) {
                texto.textContent = (error?.message || "No se pudo verificar tu cuenta.") +
                    " Recarga la página en unos segundos.";
            }
        }
        return false;
    }
}

function normalizarItem(paquete) {
    const destino = mapaDestinos.get(paquete.destinoId);
    const categoria = window.extraerCategoria(destino?.descripcion);
    return {
        id: paquete.id,
        destinoId: paquete.destinoId,
        nombre: paquete.titulo,
        ciudad: destino?.ciudad || paquete.nombreDestino || "",
        pais: destino?.pais || "",
        categoria,
        duracion: Number(paquete.duracionDias) || 1,
        cupos: Number(paquete.cuposDisponibles) || 0,
        precio: Number(paquete.precioPorPersona) || 0,
        descripcion: paquete.descripcion || "",
        imagen: paquete.imagenUrl || destino?.imagenUrl || ""
    };
}

function buscarPorId(id) {
    return paquetes.find((item) => item.id === Number(id));
}

async function cargarDesdeApi() {
    obtener("resumen").textContent = "Cargando paquetes desde el servidor...";
    try {
        const [listaPaquetes, listaDestinos] = await Promise.all([
            window.pedirApi("/api/paquetes", { conAuth: false }),
            window.pedirApi("/api/destinos", { conAuth: false }).catch(() => [])
        ]);

        mapaDestinos = new Map();
        if (Array.isArray(listaDestinos)) {
            for (const d of listaDestinos) mapaDestinos.set(d.id, d);
        }

        paquetes = Array.isArray(listaPaquetes) ? listaPaquetes.map(normalizarItem) : [];
        dibujarTabla();
        return true;
    } catch (error) {
        mostrarMensaje(error?.message || "No se pudo cargar el catálogo desde la API.", true);
        obtener("resumen").textContent = "Sin conexión con la API.";
        return false;
    }
}

function validar() {
    let todoBien = true;

    for (const id of campos) {
        const campo = obtener(id);
        if (!campo) continue;
        const valor = campo.value.trim();
        let mensaje = "";

        if (valor === "") {
            mensaje = "Completa este campo.";
        } else if (id === "precio" && (!Number.isFinite(Number(valor)) || Number(valor) <= 0)) {
            mensaje = "Escribe un precio mayor que cero.";
        } else if (id === "duracion" && (!Number.isInteger(Number(valor)) || Number(valor) <= 0)) {
            mensaje = "La duración debe ser un número entero mayor que cero.";
        } else if (id === "cupos" && (!Number.isInteger(Number(valor)) || Number(valor) < 0)) {
            mensaje = "Los cupos deben ser un número entero (0 o más).";
        }

        const span = obtener("error-" + id);
        if (span) span.textContent = mensaje;
        if (mensaje !== "") {
            campo.setAttribute("aria-invalid", "true");
            todoBien = false;
        } else {
            campo.removeAttribute("aria-invalid");
        }
    }

    const campoImagen = obtener("imagenUrl");
    if (campoImagen) {
        const url = campoImagen.value.trim();
        let errImg = "";
        if (url !== "" && !/^https?:\/\/\S+$/i.test(url)) {
            errImg = "Usa una URL válida que empiece con https:// o http://";
        } else if (url.length > 255) {
            errImg = "La URL de imagen no debe superar 255 caracteres.";
        }
        obtener("error-imagen").textContent = errImg;
        if (errImg) {
            campoImagen.setAttribute("aria-invalid", "true");
            todoBien = false;
        } else {
            campoImagen.removeAttribute("aria-invalid");
        }
    }

    return todoBien;
}

function botonAccion(icono, accion, texto, d, funcion, claseExtra) {
    return '<button type="button" class="accion' + claseExtra + '" title="' + accion + '"' +
        ' aria-label="' + accion + ' ' + textoSeguro(d.nombre) + '"' +
        ' onclick="' + funcion + '(' + d.id + ')">' +
        '<i data-lucide="' + icono + '"></i><span class="accion-texto">' + texto + "</span></button>";
}

function dibujarTabla() {
    const texto = obtener("buscar").value.trim().toLowerCase();
    const categoria = obtener("filtroCategoria").value;
    let filas = "";
    let cantidad = 0;

    for (const d of paquetes) {
        const coincide = d.nombre.toLowerCase().includes(texto) ||
            d.ciudad.toLowerCase().includes(texto) ||
            String(d.id).includes(texto);

        if (coincide && (categoria === "" || d.categoria === categoria)) {
            cantidad++;
            const fondo = d.imagen ? `background-image:url('${textoSeguro(d.imagen)}')` : "";
            filas += "<tr>" +
                '<td class="celda-id">#' + d.id + "</td>" +
                '<td><div class="celda-destino">' +
                '<div class="miniatura" style="' + fondo + '"></div>' +
                '<div><p class="destino-nombre">' + textoSeguro(d.nombre) + "</p>" +
                '<p class="destino-meta">' + textoSeguro(d.categoria) + " · " + textoSeguro(d.ciudad) +
                " · " + d.duracion + " días · " + d.cupos + " cupos</p></div></div></td>" +
                '<td class="celda-precio">' + formatoPrecio(d.precio) + "</td>" +
                '<td><div class="celda-acciones">' +
                botonAccion("eye", "Ver detalle", "Ver", d, "verDetalle", "") +
                botonAccion("square-pen", "Editar", "Editar", d, "editar", "") +
                botonAccion("trash-2", "Eliminar", "Eliminar", d, "eliminar", " accion-eliminar") +
                "</div></td></tr>";
        }
    }

    obtener("cuerpoTabla").innerHTML = filas;
    if (window.lucide) {
        lucide.createIcons({ root: obtener("cuerpoTabla") });
        obtener("cuerpoTabla").classList.add("con-iconos");
    }
    obtener("vacio").hidden = cantidad > 0;
    obtener("resumen").textContent = `${paquetes.length} paquetes activos en el catálogo.`;
}

function reiniciarFormulario() {
    obtener("formDestino").reset();
    obtener("idEditando").value = "";
    obtener("destinoIdEditando").value = "";
    obtener("tituloForm").textContent = "Nuevo destino y paquete";
    obtener("botonGuardar").textContent = "Guardar destino";
    obtener("botonCancelar").hidden = true;
    obtener("formDestino").classList.remove("editando");
    obtener("vistaImagen").style.backgroundImage = "";
    for (const id of [...campos, "imagenUrl"]) {
        const campo = obtener(id);
        if (campo) campo.removeAttribute("aria-invalid");
        const err = obtener("error-" + (id === "imagenUrl" ? "imagen" : id));
        if (err) err.textContent = "";
    }
}

async function guardar(evento) {
    evento.preventDefault();
    if (!accesoConfirmado || !validar()) return;

    const paqueteId = obtener("idEditando").value.trim();
    const destinoIdActual = obtener("destinoIdEditando").value.trim();
    const nombre = obtener("nombre").value.trim();
    const pais = obtener("pais").value.trim();
    const ciudad = obtener("ciudad").value.trim();
    const categoria = obtener("categoria").value;
    const duracion = Number(obtener("duracion").value);
    const cupos = Number(obtener("cupos").value);
    const precio = Number(obtener("precio").value);
    const descripcion = obtener("descripcion").value.trim();
    const imagenUrl = obtener("imagenUrl").value.trim();

    const botonGuardar = obtener("botonGuardar");
    const textoOriginal = botonGuardar.textContent;
    botonGuardar.disabled = true;
    botonGuardar.textContent = "Guardando...";

    const destinoPayload = {
        nombre,
        pais,
        ciudad,
        descripcion: `${categoria} · ${descripcion}`,
        imagenUrl: imagenUrl || null,
        activo: true
    };

    try {
        if (paqueteId === "") {
            const destinoCreado = await window.pedirApi("/api/destinos", {
                metodo: "POST",
                cuerpo: destinoPayload
            });

            await window.pedirApi("/api/paquetes", {
                metodo: "POST",
                cuerpo: {
                    destinoId: destinoCreado.id,
                    titulo: nombre,
                    descripcion,
                    precioPorPersona: precio,
                    duracionDias: duracion,
                    cuposDisponibles: cupos
                }
            });

            mostrarMensaje("Destino y paquete creados. Ya están visibles en el catálogo.");
        } else {
            const destinoId = Number(destinoIdActual);
            if (destinoId) {
                await window.pedirApi(`/api/destinos/${destinoId}`, {
                    metodo: "PUT",
                    cuerpo: destinoPayload
                });
            }
            await window.pedirApi(`/api/paquetes/${Number(paqueteId)}`, {
                metodo: "PUT",
                cuerpo: {
                    destinoId,
                    titulo: nombre,
                    descripcion,
                    precioPorPersona: precio,
                    duracionDias: duracion,
                    cuposDisponibles: cupos
                }
            });
            mostrarMensaje("Cambios guardados correctamente.");
        }

        reiniciarFormulario();
        await cargarDesdeApi();
    } catch (error) {
        if (error?.status === 401) {
            denegarAcceso("login_registro.html");
            return;
        }
        mostrarMensaje(error?.message || "No se pudo guardar en el servidor.", true);
    } finally {
        botonGuardar.disabled = false;
        botonGuardar.textContent = textoOriginal;
    }
}

function editar(id) {
    const d = buscarPorId(id);
    if (!d) return;
    reiniciarFormulario();
    obtener("idEditando").value = String(d.id);
    obtener("destinoIdEditando").value = String(d.destinoId);
    obtener("nombre").value = d.nombre;
    obtener("pais").value = d.pais;
    obtener("ciudad").value = d.ciudad;
    obtener("categoria").value = d.categoria;
    obtener("duracion").value = String(d.duracion);
    obtener("cupos").value = String(d.cupos);
    obtener("precio").value = String(d.precio);
    obtener("descripcion").value = d.descripcion;
    obtener("imagenUrl").value = d.imagen;
    obtener("vistaImagen").style.backgroundImage = d.imagen ? `url('${d.imagen}')` : "";
    obtener("tituloForm").textContent = "Editar " + d.nombre;
    obtener("botonGuardar").textContent = "Guardar cambios";
    obtener("botonCancelar").hidden = false;
    obtener("formDestino").classList.add("editando");
    obtener("nombre").focus();
}

function verDetalle(id) {
    const d = buscarPorId(id);
    if (!d) return;
    obtener("detalleTitulo").textContent = d.nombre;
    obtener("detalleMeta").textContent =
        `${d.categoria} · ${d.ciudad}, ${d.pais} · ${d.duracion} días · ${d.cupos} cupos · desde ${formatoPrecio(d.precio)}`;
    obtener("detalleDescripcion").textContent = d.descripcion;
    const foto = obtener("detalleFoto");
    if (d.imagen !== "") {
        foto.style.backgroundImage = `url('${d.imagen}')`;
        foto.hidden = false;
    } else {
        foto.hidden = true;
    }
    new bootstrap.Modal(obtener("modalDetalle")).show();
}

function eliminar(id) {
    const destino = buscarPorId(id);
    if (!destino) return;
    idPorEliminar = id;
    obtener("eliminarTexto").textContent = `Se eliminará el paquete «${destino.nombre}». Esta acción no se puede deshacer.`;
    bootstrap.Modal.getOrCreateInstance(modalEliminar).show();
}

async function confirmarEliminacion() {
    const id = idPorEliminar;
    if (!id || !accesoConfirmado) return;
    idPorEliminar = null;
    bootstrap.Modal.getInstance(modalEliminar).hide();

    try {
        await window.pedirApi(`/api/paquetes/${Number(id)}`, { metodo: "DELETE" });
        if (obtener("idEditando").value === String(id)) reiniciarFormulario();
        await cargarDesdeApi();
        mostrarMensaje("Paquete eliminado correctamente.");
    } catch (error) {
        if (error?.status === 401) {
            denegarAcceso("login_registro.html");
            return;
        }
        mostrarMensaje(error?.message || "No se pudo eliminar el paquete.", true);
    }
}

botonConfirmar.addEventListener("click", confirmarEliminacion);
modalEliminar.addEventListener("show.bs.modal", () => { botonConfirmar.disabled = true; });
modalEliminar.addEventListener("shown.bs.modal", () => { botonConfirmar.disabled = false; });
modalEliminar.addEventListener("hide.bs.modal", () => { idPorEliminar = null; });
obtener("formDestino").addEventListener("submit", guardar);
obtener("buscar").addEventListener("input", dibujarTabla);
obtener("filtroCategoria").addEventListener("change", dibujarTabla);
obtener("botonCancelar").addEventListener("click", reiniciarFormulario);
obtener("imagenUrl").addEventListener("input", (evento) => {
    const url = evento.target.value.trim();
    obtener("error-imagen").textContent = "";
    obtener("vistaImagen").style.backgroundImage = /^https?:\/\/\S+$/i.test(url) ? `url('${url}')` : "";
});

// Si el administrador cierra sesion estando dentro del panel, se retira el acceso al instante.
document.addEventListener("cambioDeSesion", () => {
    if (!accesoConfirmado) return;
    const sesion = window.leerSesion();
    if (!sesion?.token) {
        denegarAcceso("login_registro.html");
    } else if (!sesion.rol || sesion.rol.toLowerCase() !== "administrador") {
        denegarAcceso("../index.html");
    }
});

(async () => {
    const autorizado = await verificarAccesoAdministrador();
    if (autorizado) await cargarDesdeApi();
})();
