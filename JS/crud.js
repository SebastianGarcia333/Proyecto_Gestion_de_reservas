// Panel de administrador protegido por rol (solo Administrador verificado contra GET /api/cuenta)
// Endpoints: GET/POST/PUT/DELETE /api/paquetes y /api/destinos.

let paquetes = [];
let mapaDestinos = new Map();
let reservasAdmin = [];
let idPorEliminar = null;
let accesoConfirmado = false;
const campos = ["nombre", "pais", "ciudad", "categoria", "duracion", "cupos", "precio", "descripcion"];
const modalEliminar = obtener("modalEliminar");
const botonConfirmar = obtener("confirmarEliminar");
const entradaArchivo = obtener("imagenArchivo");
const entradaUrl = obtener("imagenUrl");
const vistaImagen = obtener("vistaImagen");
const campoImagen = entradaArchivo.closest("fieldset");
let fotoSubida = null;

function obtener(id) {
    return document.getElementById(id);
}

function formatoPrecio(numero) {
    return "$\u00a0" + Number(numero || 0).toLocaleString("es-CO");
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

function mostrarVistaPrevia(origen) {
    vistaImagen.hidden = !origen;
    if (origen) vistaImagen.src = window.urlImagenDestino(origen, 160);
    else vistaImagen.removeAttribute("src");
}

function mostrarArchivo(foto) {
    fotoSubida = foto;
    entradaUrl.hidden = Boolean(foto);
    entradaUrl.value = "";
    entradaUrl.removeAttribute("aria-invalid");
    obtener("error-imagen").textContent = "";
    obtener("nombreImagen").hidden = !foto;
    obtener("nombreImagen").textContent = foto?.nombre || "";
    obtener("quitarImagen").hidden = !foto;
    obtener("subirImagen").querySelector("span").textContent = foto ? "Cambiar" : "Subir imagen";
    obtener("subirImagen").setAttribute("aria-label", foto ? "Cambiar imagen" : "Subir imagen");
    mostrarVistaPrevia(foto?.origen);
}

// Reducimos la foto antes de enviarla. El catálogo usa una sola versión JPEG por destino.
async function prepararFoto(archivo) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(archivo.type)) {
        throw new Error("Elige una imagen JPG, PNG o WebP.");
    }
    if (archivo.size > 5 * 1024 * 1024) {
        throw new Error("La imagen supera los 5 MB. Elige una más liviana.");
    }

    const foto = new Image();
    const urlTemporal = URL.createObjectURL(archivo);
    try {
        foto.src = urlTemporal;
        await foto.decode();
    } catch {
        throw new Error("No se pudo leer la imagen. Prueba con otra foto.");
    } finally {
        URL.revokeObjectURL(urlTemporal);
    }

    const escala = Math.min(1, 1600 / Math.max(foto.naturalWidth, foto.naturalHeight));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(foto.naturalWidth * escala));
    lienzo.height = Math.max(1, Math.round(foto.naturalHeight * escala));
    const contexto = lienzo.getContext("2d");
    contexto.fillStyle = "#fff";
    contexto.fillRect(0, 0, lienzo.width, lienzo.height);
    contexto.drawImage(foto, 0, 0, lienzo.width, lienzo.height);
    for (const calidad of [0.86, 0.72, 0.55]) {
        const origen = lienzo.toDataURL("image/jpeg", calidad);
        const datos = origen.split(",")[1];
        if (datos && datos.length * 0.75 <= 1024 * 1024) {
            return { nombre: archivo.name, origen, datos };
        }
    }
    throw new Error("No se pudo reducir la imagen. Prueba con una de menor resolución.");
}

async function seleccionarArchivo() {
    const archivo = entradaArchivo.files[0];
    if (!archivo) return;
    campoImagen.disabled = true;
    obtener("botonGuardar").disabled = true;
    try {
        const foto = await prepararFoto(archivo);
        // Si se canceló la edición mientras se leía la foto, ya estamos en otro formulario.
        if (entradaArchivo.files[0] === archivo) mostrarArchivo(foto);
    } catch (error) {
        if (entradaArchivo.files[0] === archivo) obtener("error-imagen").textContent = error.message;
    } finally {
        if (entradaArchivo.files[0] === archivo) {
            entradaArchivo.value = "";
            campoImagen.disabled = false;
            obtener("botonGuardar").disabled = false;
        }
    }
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

    const url = entradaUrl.value.trim();
    let errorImagen = "";
    if (url !== "" && !/^https?:\/\/\S+$/i.test(url)) {
        errorImagen = "Usa una URL válida que empiece con https:// o http://";
    } else if (url.length > 255) {
        errorImagen = "La URL de imagen no debe superar 255 caracteres.";
    }
    obtener("error-imagen").textContent = errorImagen;
    if (errorImagen) {
        entradaUrl.setAttribute("aria-invalid", "true");
        todoBien = false;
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
            const foto = d.imagen ? `<img class="miniatura" alt="" width="56" height="56" loading="lazy" decoding="async" src="${textoSeguro(window.urlImagenDestino(d.imagen, 56))}">` :
                '<div class="miniatura"></div>';
            filas += "<tr>" +
                '<td class="celda-id">#' + d.id + "</td>" +
                '<td><div class="celda-destino">' +
                foto +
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
    mostrarArchivo(null);
    campoImagen.disabled = false;
    obtener("botonGuardar").disabled = false;
    for (const id of campos) {
        const campo = obtener(id);
        if (campo) campo.removeAttribute("aria-invalid");
        const err = obtener("error-" + id);
        if (err) err.textContent = "";
    }
}

async function guardar(evento) {
    evento.preventDefault();
    if (!accesoConfirmado || obtener("botonGuardar").disabled || !validar()) return;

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
    const imagenUrl = fotoSubida?.rutaGuardada || entradaUrl.value.trim();

    const botonGuardar = obtener("botonGuardar");
    const formulario = obtener("formDestino");
    formulario.inert = true;
    botonGuardar.disabled = true;
    botonGuardar.textContent = "Guardando...";

    const destinoPayload = {
        nombre,
        pais,
        ciudad,
        descripcion: `${categoria} · ${descripcion}`,
        imagenUrl: imagenUrl || null,
        imagenArchivo: fotoSubida?.datos,
        activo: true
    };

    try {
        const rutaDestino = destinoIdActual ? `/api/destinos/${destinoIdActual}` : "/api/destinos";
        const destino = await window.pedirApi(rutaDestino, {
            metodo: destinoIdActual ? "PUT" : "POST",
            cuerpo: destinoPayload
        });

        // Si falla el segundo paso, al reintentar reutilizamos el destino y la foto ya guardados.
        obtener("destinoIdEditando").value = destino.id;
        if (fotoSubida?.datos) {
            if (!destino.imagenUrl?.startsWith("/api/destinos/")) {
                throw new Error("El servidor no guardó la foto. Revisa la versión de la API e inténtalo de nuevo.");
            }
            mostrarArchivo({ nombre: "Imagen guardada", origen: destino.imagenUrl, rutaGuardada: destino.imagenUrl });
        }

        const rutaPaquete = paqueteId ? `/api/paquetes/${paqueteId}` : "/api/paquetes";
        await window.pedirApi(rutaPaquete, {
            metodo: paqueteId ? "PUT" : "POST",
            cuerpo: {
                destinoId: destino.id,
                titulo: nombre,
                descripcion,
                precioPorPersona: precio,
                duracionDias: duracion,
                cuposDisponibles: cupos
            }
        });
        mostrarMensaje(paqueteId ? "Cambios guardados correctamente." : "Destino y paquete creados. Ya están visibles en el catálogo.");
        if (typeof window.invalidarCacheCatalogo === "function") window.invalidarCacheCatalogo();
        reiniciarFormulario();
        await cargarDesdeApi();
    } catch (error) {
        if (error?.status === 401) {
            denegarAcceso("login_registro.html");
            return;
        }
        mostrarMensaje(error?.message || "No se pudo guardar en el servidor.", true);
    } finally {
        formulario.inert = false;
        botonGuardar.disabled = false;
        botonGuardar.textContent = obtener("idEditando").value ? "Guardar cambios" : "Guardar destino";
    }
}

function editar(id) {
    if (obtener("formDestino").inert) return;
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
    if (d.imagen.startsWith("/api/destinos/")) {
        mostrarArchivo({ nombre: "Imagen guardada", origen: d.imagen, rutaGuardada: d.imagen });
    } else {
        entradaUrl.value = d.imagen;
        mostrarVistaPrevia(d.imagen);
    }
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
        foto.style.backgroundImage = `url("${window.urlImagenDestino(d.imagen, 640)}")`;
        foto.hidden = false;
    } else {
        foto.hidden = true;
    }
    const modal = obtener("modalDetalle");
    const botonOrigen = document.activeElement;
    modal.addEventListener("hidden.bs.modal", () => botonOrigen?.focus(), { once: true });
    bootstrap.Modal.getOrCreateInstance(modal).show();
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
        if (typeof window.invalidarCacheCatalogo === "function") window.invalidarCacheCatalogo();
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
obtener("subirImagen").addEventListener("click", () => entradaArchivo.click());
entradaArchivo.addEventListener("change", seleccionarArchivo);
obtener("quitarImagen").addEventListener("click", () => {
    mostrarArchivo(null);
    entradaUrl.focus();
});
vistaImagen.addEventListener("error", () => { vistaImagen.hidden = true; });
entradaUrl.addEventListener("input", () => {
    const url = entradaUrl.value.trim();
    obtener("error-imagen").textContent = "";
    entradaUrl.removeAttribute("aria-invalid");
    mostrarVistaPrevia(/^https?:\/\/\S+$/i.test(url) ? url : "");
});

// Gestión de reservas de clientes (GET /api/reservas/todas, PATCH confirmar/cancelar)
function mostrarMensajeReservas(texto, esError = false) {
    const el = obtener("mensajeReservasAdmin");
    if (!el) return;
    el.textContent = texto;
    el.dataset.error = String(esError);
}

async function cargarReservasAdmin() {
    const resumen = obtener("resumenReservasAdmin");
    if (!resumen) return;
    resumen.textContent = "Cargando reservas...";

    try {
        const lista = await window.pedirApi("/api/reservas/todas");
        reservasAdmin = Array.isArray(lista) ? lista : [];
        dibujarTablaReservas();
    } catch (error) {
        if (error?.status === 401) {
            denegarAcceso("login_registro.html");
            return;
        }
        mostrarMensajeReservas(error?.message || "No se pudieron cargar las reservas.", true);
        resumen.textContent = "Error al consultar las reservas.";
    }
}

function dibujarTablaReservas() {
    const cuerpo = obtener("cuerpoReservasAdmin");
    const vacio = obtener("vacioReservasAdmin");
    const resumen = obtener("resumenReservasAdmin");
    if (!cuerpo || !vacio || !resumen) return;

    const texto = obtener("buscarReserva").value.trim().toLowerCase();
    const estadoFiltro = obtener("filtroEstadoReserva").value;
    let filas = "";
    let cantidad = 0;

    for (const r of reservasAdmin) {
        const coincide = String(r.id).includes(texto) ||
            String(r.clienteNombre || "").toLowerCase().includes(texto) ||
            String(r.clienteEmail || "").toLowerCase().includes(texto) ||
            String(r.tituloPaquete || "").toLowerCase().includes(texto);

        if (!coincide || (estadoFiltro !== "" && String(r.estado).toUpperCase() !== estadoFiltro)) {
            continue;
        }

        cantidad++;
        const estadoUpper = String(r.estado || "PENDIENTE").toUpperCase();
        const badge = window.etiquetaEstadoReserva(estadoUpper);
        const inicio = window.formatearFechaHumana(r.fechaInicioViaje);
        const fin = window.formatearFechaHumana(r.fechaFinViaje);
        const viajeros = `${r.cantidadViajeros} ${r.cantidadViajeros === 1 ? "viajero" : "viajeros"}`;
        const pagoBadge = window.etiquetaEstadoPago(r.estadoPago);
        const metodos = { TARJETA: "Tarjeta", PSE: "PSE", NEQUI: "Nequi" };
        const partesPago = [];
        if (r.metodoPago && r.metodoPago !== "SIN_ELEGIR") partesPago.push(metodos[r.metodoPago] || r.metodoPago);
        if (r.referenciaPago) partesPago.push(r.referenciaPago);
        if (estadoUpper !== "CANCELADA" && Number(r.totalPagado) > 0 && Number(r.saldoPendiente) > 0) {
            partesPago.push(`falta ${formatoPrecio(r.saldoPendiente)}`);
        }
        const detallePago = partesPago.join(" · ");

        let accionesHtml = "";
        if (estadoUpper === "PENDIENTE") {
            accionesHtml += `<button type="button" class="btn-reserva-admin btn-reserva-confirmar" data-confirmar-reserva="${r.id}">Confirmar</button>`;
        }
        if (estadoUpper !== "CANCELADA") {
            accionesHtml += `<button type="button" class="btn-reserva-admin btn-reserva-cancelar" data-cancelar-reserva-admin="${r.id}">Cancelar</button>`;
        }
        if (accionesHtml === "") {
            accionesHtml = '<span class="sin-acciones">—</span>';
        }

        filas += "<tr>" +
            `<td class="celda-id">#${r.id}</td>` +
            `<td><p class="destino-nombre">${textoSeguro(r.tituloPaquete)}</p>` +
            `<p class="destino-meta">${textoSeguro(r.clienteNombre)} (${textoSeguro(r.clienteEmail)})</p>` +
            `<p class="destino-meta">${textoSeguro(inicio)} – ${textoSeguro(fin)} · ${textoSeguro(viajeros)}</p></td>` +
            `<td class="celda-precio">${formatoPrecio(r.totalPagar)}</td>` +
            `<td><div class="celda-estado-pago"><span class="estado-badge ${badge.clase}">${textoSeguro(badge.texto)}</span>` +
            `<span class="estado-badge ${pagoBadge.clase}">${textoSeguro(pagoBadge.texto)}</span>` +
            (detallePago ? `<span class="detalle-pago">${textoSeguro(detallePago)}</span>` : "") +
            "</div></td>" +
            `<td><div class="celda-acciones">${accionesHtml}</div></td>` +
            "</tr>";
    }

    cuerpo.innerHTML = filas;
    vacio.hidden = cantidad > 0;
    const pendientes = reservasAdmin.filter((r) => String(r.estado).toUpperCase() === "PENDIENTE").length;
    resumen.textContent = `${reservasAdmin.length} ${reservasAdmin.length === 1 ? "reserva total" : "reservas totales"} · ${pendientes} ${pendientes === 1 ? "pendiente" : "pendientes"}.`;
    actualizarContadorPestana("contadorReservas", pendientes, pendientes === 1 ? "pendiente" : "pendientes");
}

async function cambiarEstadoReservaAdmin(reservaId, accion, boton) {
    if (!accesoConfirmado) return;
    const pagada = Number(reservasAdmin.find((r) => r.id === reservaId)?.totalPagado) > 0;
    const reembolso = pagada ? " El pago del cliente se reembolsará (reembolso simulado)." : "";
    if (accion === "cancelar" && !confirm(`¿Cancelar la reserva #${reservaId}? Se devolverán sus cupos al paquete.${reembolso}`)) {
        return;
    }

    const textoOriginal = boton.textContent;
    boton.disabled = true;
    boton.textContent = accion === "confirmar" ? "Confirmando..." : "Cancelando...";
    mostrarMensajeReservas("");

    try {
        await window.pedirApi(`/api/reservas/${reservaId}/${accion}`, { metodo: "PATCH" });
        if (typeof window.invalidarCacheCatalogo === "function") window.invalidarCacheCatalogo();
        mostrarMensajeReservas(
            accion === "confirmar"
                ? `Reserva #${reservaId} confirmada.`
                : `Reserva #${reservaId} cancelada y cupos devueltos al paquete.`
        );
        await Promise.all([cargarReservasAdmin(), cargarDesdeApi()]);
    } catch (error) {
        if (error?.status === 401) {
            denegarAcceso("login_registro.html");
            return;
        }
        mostrarMensajeReservas(error?.message || "No se pudo actualizar la reserva.", true);
        boton.disabled = false;
        boton.textContent = textoOriginal;
    }
}

// Mensajes de contacto (GET /api/contacto, DELETE /api/contacto/{id})
let mensajesContacto = [];

const formatoFechaMensaje = new Intl.DateTimeFormat("es-CO", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit"
});

function fechaMensaje(valor) {
    const fecha = valor ? new Date(valor) : null;
    return fecha && !Number.isNaN(fecha.getTime()) ? formatoFechaMensaje.format(fecha) : "";
}

function accionesMensajeHtml(id) {
    return `<button type="button" class="boton-eliminar-mensaje" data-eliminar-mensaje="${id}">` +
        '<i data-lucide="trash-2" aria-hidden="true"></i>Eliminar</button>';
}

function mostrarAvisoMensajes(texto, esError = false) {
    const aviso = obtener("avisoMensajesContacto");
    aviso.textContent = texto;
    aviso.dataset.error = String(esError);
    aviso.setAttribute("role", esError ? "alert" : "status");
}

function dibujarMensajesContacto() {
    const lista = obtener("mensajesContacto");
    const estado = obtener("estadoMensajesContacto");
    lista.innerHTML = mensajesContacto.map((mensaje) => {
        const fecha = fechaMensaje(mensaje.fechaEnvio);
        return `<li class="mensaje-contacto" data-mensaje="${mensaje.id}">` +
            '<div class="mensaje-contacto-cabecera"><div>' +
            '<h3>' + textoSeguro(mensaje.asunto || "Sin asunto") + '</h3>' +
            '<p class="destino-meta">' + textoSeguro(mensaje.nombreRemitente) + ' · ' + textoSeguro(mensaje.emailRemitente) + '</p></div>' +
            (fecha ? `<time class="mensaje-contacto-fecha" datetime="${textoSeguro(mensaje.fechaEnvio)}">${textoSeguro(fecha)}</time>` : "") +
            '</div>' +
            '<p class="mensaje-contacto-cuerpo">' + textoSeguro(mensaje.mensaje) + '</p>' +
            '<div class="mensaje-contacto-acciones">' + accionesMensajeHtml(mensaje.id) + '</div></li>';
    }).join("");
    if (window.lucide) lucide.createIcons({ root: lista });

    const total = mensajesContacto.length;
    estado.dataset.error = "false";
    estado.textContent = total ? (total === 1 ? "1 mensaje recibido." : total + " mensajes recibidos.") :
        "Todavía no hay mensajes de contacto.";
    actualizarContadorPestana("contadorMensajes", total, total === 1 ? "mensaje" : "mensajes");
}

async function cargarMensajesContacto() {
    const boton = obtener("actualizarMensajes");
    const estado = obtener("estadoMensajesContacto");
    if (!accesoConfirmado || boton.disabled) return;

    boton.disabled = true;
    estado.dataset.error = "false";
    estado.textContent = "Cargando mensajes...";
    try {
        const mensajes = await window.pedirApi("/api/contacto");
        if (!accesoConfirmado) return;
        if (!Array.isArray(mensajes)) throw new Error("No pudimos leer los mensajes.");
        mensajesContacto = mensajes;
        dibujarMensajesContacto();
    } catch (error) {
        if (error?.status === 401) {
            denegarAcceso("login_registro.html");
            return;
        }
        estado.dataset.error = "true";
        estado.textContent = error?.message || "No se pudieron consultar los mensajes.";
    } finally {
        boton.disabled = false;
    }
}

// El primer clic en «Eliminar» pide confirmación dentro de la misma tarjeta.
function pedirConfirmacionMensaje(id) {
    const acciones = document.querySelector(`[data-mensaje="${id}"] .mensaje-contacto-acciones`);
    if (!acciones) return;
    acciones.innerHTML =
        '<p class="mensaje-contacto-pregunta">¿Eliminar este mensaje? No se puede deshacer.</p>' +
        `<button type="button" class="boton-cancelar-eliminar-mensaje" data-cancelar-mensaje="${id}">Cancelar</button>` +
        `<button type="button" class="boton-confirmar-eliminar-mensaje" data-confirmar-mensaje="${id}">` +
        '<i data-lucide="trash-2" aria-hidden="true"></i>Sí, eliminar</button>';
    if (window.lucide) lucide.createIcons({ root: acciones });
    acciones.querySelector("[data-cancelar-mensaje]").focus();
}

function cancelarConfirmacionMensaje(id) {
    const acciones = document.querySelector(`[data-mensaje="${id}"] .mensaje-contacto-acciones`);
    if (!acciones) return;
    acciones.innerHTML = accionesMensajeHtml(id);
    if (window.lucide) lucide.createIcons({ root: acciones });
    acciones.querySelector("[data-eliminar-mensaje]").focus();
}

async function eliminarMensajeContacto(id, boton) {
    const tarjeta = boton.closest("[data-mensaje]");
    const botones = tarjeta.querySelectorAll("button");
    botones.forEach((b) => { b.disabled = true; });
    boton.lastChild.textContent = "Eliminando...";

    try {
        await window.pedirApi(`/api/contacto/${id}`, { metodo: "DELETE" });
    } catch (error) {
        if (error?.status === 401) {
            denegarAcceso("login_registro.html");
            return;
        }
        if (error?.status !== 404) {
            botones.forEach((b) => { b.disabled = false; });
            boton.lastChild.textContent = "Sí, eliminar";
            mostrarAvisoMensajes(error?.message || "No se pudo eliminar el mensaje.", true);
            return;
        }
        // 404: otro administrador ya lo había eliminado; se quita igual de la lista.
    }

    // Tras eliminar, el foco pasa al mensaje siguiente (o al anterior) para no perderse.
    const indice = mensajesContacto.findIndex((m) => m.id === id);
    mensajesContacto = mensajesContacto.filter((m) => m.id !== id);
    dibujarMensajesContacto();
    mostrarAvisoMensajes("Mensaje eliminado.");
    const vecino = mensajesContacto[Math.min(indice, mensajesContacto.length - 1)];
    const destinoFoco = vecino ? document.querySelector(`[data-eliminar-mensaje="${vecino.id}"]`) : obtener("actualizarMensajes");
    destinoFoco?.focus();
}

obtener("mensajesContacto").addEventListener("click", (evento) => {
    const eliminar = evento.target.closest("[data-eliminar-mensaje]");
    if (eliminar) {
        mostrarAvisoMensajes("");
        pedirConfirmacionMensaje(Number(eliminar.dataset.eliminarMensaje));
        return;
    }
    const cancelar = evento.target.closest("[data-cancelar-mensaje]");
    if (cancelar) {
        cancelarConfirmacionMensaje(Number(cancelar.dataset.cancelarMensaje));
        return;
    }
    const confirmar = evento.target.closest("[data-confirmar-mensaje]");
    if (confirmar && !confirmar.disabled) {
        eliminarMensajeContacto(Number(confirmar.dataset.confirmarMensaje), confirmar);
    }
});

// Pestañas del panel: Destinos, Reservas y Mensajes. La pestaña activa queda en la URL (#reservas).
const pestanas = Array.from(document.querySelectorAll("[data-pestana]"));

function actualizarContadorPestana(id, cantidad, sufijo) {
    const contador = obtener(id);
    if (!contador) return;
    contador.hidden = !cantidad;
    contador.innerHTML = cantidad ? `${cantidad}<span class="visually-hidden"> ${sufijo}</span>` : "";
}

function activarPestana(nombre, { enfocar = false, guardar = true } = {}) {
    const elegida = pestanas.find((p) => p.dataset.pestana === nombre) || pestanas[0];
    for (const pestana of pestanas) {
        const activa = pestana === elegida;
        pestana.setAttribute("aria-selected", String(activa));
        pestana.tabIndex = activa ? 0 : -1;
        obtener(pestana.getAttribute("aria-controls")).hidden = !activa;
    }
    if (enfocar) elegida.focus();
    if (guardar) history.replaceState(null, "", "#" + elegida.dataset.pestana);
}

pestanas.forEach((pestana, indice) => {
    pestana.addEventListener("click", () => activarPestana(pestana.dataset.pestana));
    pestana.addEventListener("keydown", (evento) => {
        const destinos = { ArrowRight: indice + 1, ArrowLeft: indice - 1, Home: 0, End: pestanas.length - 1 };
        if (!(evento.key in destinos)) return;
        evento.preventDefault();
        const siguiente = pestanas[(destinos[evento.key] + pestanas.length) % pestanas.length];
        activarPestana(siguiente.dataset.pestana, { enfocar: true });
    });
});

window.addEventListener("hashchange", () => activarPestana(location.hash.slice(1), { guardar: false }));
activarPestana(location.hash.slice(1), { guardar: false });

obtener("actualizarMensajes").addEventListener("click", cargarMensajesContacto);
obtener("buscarReserva").addEventListener("input", dibujarTablaReservas);
obtener("filtroEstadoReserva").addEventListener("change", dibujarTablaReservas);
obtener("cuerpoReservasAdmin").addEventListener("click", (evento) => {
    const btnConfirmar = evento.target.closest("[data-confirmar-reserva]");
    if (btnConfirmar) {
        cambiarEstadoReservaAdmin(Number(btnConfirmar.dataset.confirmarReserva), "confirmar", btnConfirmar);
        return;
    }
    const btnCancelar = evento.target.closest("[data-cancelar-reserva-admin]");
    if (btnCancelar) {
        cambiarEstadoReservaAdmin(Number(btnCancelar.dataset.cancelarReservaAdmin), "cancelar", btnCancelar);
    }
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
    if (autorizado) {
        await Promise.all([cargarDesdeApi(), cargarReservasAdmin(), cargarMensajesContacto()]);
    }
})();
