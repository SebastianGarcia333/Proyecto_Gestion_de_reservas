// Mi viaje: selección local y solicitud de reservas a la API.
(() => {
    const claveCarrito = "pasionViajera.carrito";
    const maximoPersonas = 9;
    const panel = document.getElementById("panelViaje");
    const imagenPredeterminada = new URL("../Img/Paisaje.jpg", document.currentScript.src).href;
    let carrito = [];
    let mensajeActual = "";
    let mensajeEsError = false;
    let botonOrigen = null;
    let enviandoReserva = false;
    let guardadaSinRetirar = null;

    function obtener(id) {
        return document.getElementById(id);
    }

    function formatoPrecio(numero) {
        return "$ " + Number(numero || 0).toLocaleString("es-CO", { maximumFractionDigits: 2 });
    }

    function hoyIso() {
        const hoy = new Date();
        return new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    }

    function mostrarAviso(texto, esError = false) {
        mensajeActual = texto;
        mensajeEsError = esError;
        const panelAbierto = panel && panel.matches(".show, .showing");
        document.querySelectorAll("[data-aviso-carrito]").forEach((aviso) => {
            const dentroDelPanel = panel && panel.contains(aviso);
            aviso.hidden = texto === "" || Boolean(dentroDelPanel) !== Boolean(panelAbierto);
            aviso.textContent = texto;
            aviso.dataset.error = String(esError);
            aviso.setAttribute("role", esError ? "alert" : "status");
        });
    }

    function fechaValida(fecha) {
        if (fecha === "") return true;
        if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
        const dia = new Date(fecha + "T00:00:00Z");
        return !Number.isNaN(dia.getTime()) && dia.toISOString().slice(0, 10) === fecha;
    }

    function imagenValida(imagen) {
        if (imagen === "") return true;
        if (typeof imagen !== "string") return false;
        try {
            const url = new URL(imagen);
            return url.protocol === "https:" || url.protocol === "http:";
        } catch {
            return false;
        }
    }

    function destinoValido(d) {
        return d &&
            Number.isInteger(d.paqueteId) && d.paqueteId > 0 &&
            typeof d.id === "string" && d.id.trim() !== "" &&
            typeof d.nombre === "string" && d.nombre.trim() !== "" &&
            typeof d.descripcion === "string" &&
            typeof d.categoria === "string" && d.categoria.trim() !== "" &&
            Number.isInteger(d.duracion) && d.duracion > 0 &&
            Number.isFinite(d.precio) && d.precio > 0 &&
            imagenValida(d.imagen) &&
            Number.isInteger(d.personas) && d.personas >= 1 && d.personas <= maximoPersonas &&
            fechaValida(d.fecha);
    }

    function cargarCarrito() {
        try {
            const texto = localStorage.getItem(claveCarrito);
            const guardados = texto === null ? [] : JSON.parse(texto);
            if (!Array.isArray(guardados)) throw new Error("Selección inválida");
            const ids = new Set();
            const validos = [];
            for (const d of guardados) {
                if (!destinoValido(d) || ids.has(d.id)) continue;
                ids.add(d.id);
                validos.push(d);
            }
            carrito = validos;
            mostrarAviso("");
            return true;
        } catch {
            mostrarAviso("No se pudo leer tu viaje guardado. Revisa el almacenamiento del navegador.", true);
            return false;
        }
    }

    function guardarCarrito(nuevoCarrito) {
        let total = 0;
        for (const d of nuevoCarrito) total += d.precio * d.personas;
        if (!Number.isFinite(total)) {
            mostrarAviso("El importe de este viaje es demasiado grande.", true);
            return false;
        }
        try {
            localStorage.setItem(claveCarrito, JSON.stringify(nuevoCarrito));
            carrito = nuevoCarrito;
            dibujarCarrito();
            return true;
        } catch {
            mostrarAviso("No se pudo guardar tu cambio en el navegador.", true);
            return false;
        }
    }

    function buscarIndice(id) {
        return carrito.findIndex((destino) => destino.id === String(id));
    }

    function crearItem(d, esPagina) {
        const item = document.createElement("li");
        item.className = "viaje-item";
        item.dataset.id = d.id;
        const informacion = '<img class="viaje-item-imagen" loading="lazy">' +
            '<div class="viaje-item-info"><p class="viaje-item-meta"></p><h3></h3>' +
            '<p class="viaje-item-descripcion"></p><p class="viaje-item-precio"></p></div>';
        item.innerHTML = (esPagina ? informacion : '<div class="viaje-item-cabecera">' + informacion + '</div>') +
            '<div class="viaje-item-controles"><div class="campo-viaje">' +
            '<span class="campo-viaje-etiqueta">Personas</span><div class="selector-cantidad" role="group">' +
            '<button type="button" data-accion="restar"><i data-lucide="minus">−</i></button><output></output>' +
            '<button type="button" data-accion="sumar"><i data-lucide="plus">+</i></button></div></div>' +
            '<div class="campo-viaje"><label class="campo-viaje-etiqueta">Fecha de salida</label>' +
            '<input type="date" class="campo-viaje-fecha"></div></div>' +
            '<div class="viaje-item-pie"><button type="button" class="viaje-item-quitar" data-accion="eliminar">Quitar del viaje</button>' +
            '<p class="viaje-item-subtotal"><span>Subtotal</span><strong></strong></p></div>';

        const foto = item.querySelector("img");
        foto.src = window.urlImagenDestino(d.imagen, 120) || imagenPredeterminada;
        foto.alt = "Imagen de " + d.nombre;
        foto.width = esPagina ? 130 : 76;
        foto.height = esPagina ? 190 : 92;
        foto.addEventListener("error", () => { foto.src = imagenPredeterminada; }, { once: true });

        item.querySelector(".viaje-item-meta").textContent = d.categoria + " · " + d.duracion + " días";
        item.querySelector("h3").textContent = d.nombre;
        item.querySelector(".viaje-item-descripcion").textContent = d.descripcion;

        const precio = item.querySelector(".viaje-item-precio");
        precio.textContent = formatoPrecio(d.precio) + " ";
        const unidad = document.createElement("span");
        unidad.textContent = "/ persona";
        precio.append(unidad);
        item.querySelector(".viaje-item-subtotal strong").textContent = formatoPrecio(d.precio * d.personas);

        const prefijo = esPagina ? "reserva" : "panel";
        const etiqueta = item.querySelector("span.campo-viaje-etiqueta");
        etiqueta.id = prefijo + "-personas-" + d.id;
        item.querySelector(".selector-cantidad").setAttribute("aria-labelledby", etiqueta.id);
        item.querySelector("output").textContent = d.personas;
        item.querySelector("output").setAttribute("aria-label", "Personas en " + d.nombre);

        const restar = item.querySelector('[data-accion="restar"]');
        const sumar = item.querySelector('[data-accion="sumar"]');
        restar.disabled = d.personas === 1;
        sumar.disabled = d.personas === maximoPersonas;
        restar.setAttribute("aria-label", "Quitar una persona de " + d.nombre);
        sumar.setAttribute("aria-label", "Agregar una persona a " + d.nombre);
        item.querySelector('[data-accion="eliminar"]').setAttribute("aria-label", "Quitar " + d.nombre + " del viaje");

        const fecha = item.querySelector("input");
        fecha.id = prefijo + "-fecha-" + d.id;
        fecha.min = hoyIso();
        fecha.value = d.fecha;
        item.querySelector("label").htmlFor = fecha.id;
        return item;
    }

    function dibujarCarrito() {
        let personas = 0;
        let total = 0;
        for (const d of carrito) {
            personas += d.personas;
            total += d.precio * d.personas;
        }
        const resumen = carrito.length + (carrito.length === 1 ? " destino · " : " destinos · ") +
            personas + (personas === 1 ? " viajero" : " viajeros");
        const vacio = carrito.length === 0;

        if (obtener("contadorViaje")) {
            obtener("contadorViaje").textContent = carrito.length;
            obtener("contadorViaje").hidden = vacio;
        }
        for (const id of ["panelResumen", "cantidadReserva", "resumenCantidadReserva"]) {
            if (obtener(id)) obtener(id).textContent = resumen;
        }
        for (const id of ["viajeTotal", "totalReserva"]) {
            if (obtener(id)) obtener(id).textContent = formatoPrecio(total);
        }
        for (const id of ["listaViaje", "listaReserva"]) {
            const lista = obtener(id);
            if (!lista) continue;
            const nuevos = document.createDocumentFragment();
            for (const d of carrito) nuevos.append(crearItem(d, id === "listaReserva"));
            lista.replaceChildren(nuevos);
        }
        if (obtener("viajeVacio")) obtener("viajeVacio").hidden = !vacio;
        if (obtener("pieViaje")) obtener("pieViaje").hidden = vacio;
        if (obtener("contenidoReserva")) obtener("contenidoReserva").hidden = vacio;
        if (obtener("reservaVacia")) obtener("reservaVacia").hidden = !vacio;

        const desglose = obtener("desgloseReserva");
        if (desglose) {
            const filas = document.createDocumentFragment();
            for (const d of carrito) {
                const fila = document.createElement("div");
                const nombre = document.createElement("dt");
                const importe = document.createElement("dd");
                nombre.textContent = d.nombre + " × " + d.personas + (d.personas === 1 ? " persona" : " personas");
                importe.textContent = formatoPrecio(d.precio * d.personas);
                fila.append(nombre, importe);
                filas.append(fila);
            }
            desglose.replaceChildren(filas);
        }

        document.querySelectorAll(".btn-agregar").forEach((boton) => {
            const indice = buscarIndice(boton.dataset.id);
            boton.classList.toggle("agregado", indice !== -1);
            boton.disabled = indice !== -1 && carrito[indice].personas === maximoPersonas;
            boton.textContent = boton.disabled ? "Máximo de 9 personas" :
                indice !== -1 ? "Agregar otra persona" : "Agregar a mi viaje";
            boton.setAttribute("aria-label", boton.textContent + ": " + boton.dataset.nombre);
            if (!boton.disabled) boton.insertAdjacentHTML("beforeend", ' <i data-lucide="plus"></i>');
        });
        dibujarIconos();
    }

    function dibujarIconos() {
        if (window.lucide) lucide.createIcons();
    }

    function refrescarCarrito() {
        if (cargarCarrito()) dibujarCarrito();
    }

    function agregarDestino(boton) {
        if (enviandoReserva) return;
        if (!cargarCarrito()) return;
        const tarjeta = boton.closest(".destino-card");
        const paqueteId = Number(boton.dataset.paqueteId);
        const destino = {
            id: String(boton.dataset.id || paqueteId),
            paqueteId,
            nombre: boton.dataset.nombre,
            precio: Number(boton.dataset.precio),
            duracion: Number(boton.dataset.dias),
            categoria: tarjeta.querySelector(".destino-categoria").textContent.trim(),
            descripcion: tarjeta.querySelector(".destino-detalle").textContent.split(" · ").slice(1).join(" · "),
            imagen: tarjeta.querySelector("img")?.src || "",
            personas: 1,
            fecha: ""
        };
        if (!destinoValido(destino)) {
            mostrarAviso("Este destino todavía se está cargando desde el servidor. Intenta de nuevo en un momento.", true);
            return;
        }
        const indice = buscarIndice(destino.id);
        const nuevos = carrito.slice();
        if (indice === -1) {
            nuevos.push(destino);
        } else {
            if (carrito[indice].personas === maximoPersonas) {
                dibujarCarrito();
                mostrarAviso("Puedes seleccionar hasta 9 personas por destino.", true);
                return;
            }
            nuevos[indice] = { ...destino, personas: carrito[indice].personas + 1, fecha: carrito[indice].fecha };
        }
        if (!guardarCarrito(nuevos)) return;
        if (panel && typeof bootstrap !== "undefined") {
            botonOrigen = boton;
            bootstrap.Offcanvas.getOrCreateInstance(panel).show();
        }
        mostrarAviso(destino.nombre + " se agregó a tu viaje.");
    }

    function enfocarControl(listaId, id, accion) {
        const lista = obtener(listaId);
        const item = lista.querySelector('[data-id="' + id + '"]');
        if (!item) {
            const siguiente = lista.querySelector('[data-accion="eliminar"]') ||
                obtener(listaId === "listaReserva" ? "reservaVacia" : "viajeVacio").querySelector("a");
            if (siguiente) siguiente.focus();
            return;
        }
        let control = accion === "fecha" ? item.querySelector("input") : item.querySelector('[data-accion="' + accion + '"]');
        if (control && control.disabled) control = item.querySelector('[data-accion="' + (accion === "sumar" ? "restar" : "sumar") + '"]');
        if (control) control.focus({ preventScroll: true });
    }

    function cambiarItem(elemento, accion) {
        if (enviandoReserva) return;
        const id = elemento.closest(".viaje-item").dataset.id;
        const listaId = elemento.closest("ul").id;
        const fechaElegida = accion === "fecha" ? elemento.value : "";
        if (!cargarCarrito()) return;
        const indice = buscarIndice(id);
        if (indice === -1) {
            dibujarCarrito();
            enfocarControl(listaId, id, accion);
            return;
        }
        const nuevos = carrito.slice();
        let mensaje = "";
        if (accion === "eliminar") {
            nuevos.splice(indice, 1);
            mensaje = carrito[indice].nombre + " se quitó de tu viaje.";
        } else if (accion === "fecha") {
            if (!fechaValida(fechaElegida)) {
                mostrarAviso("Escoge una fecha válida o deja el campo vacío.", true);
                return;
            }
            nuevos[indice] = { ...carrito[indice], fecha: fechaElegida };
            mensaje = fechaElegida ? "Fecha de salida guardada." : "Fecha de salida quitada.";
        } else {
            const personas = carrito[indice].personas + (accion === "sumar" ? 1 : -1);
            if (personas < 1 || personas > maximoPersonas) {
                dibujarCarrito();
                enfocarControl(listaId, id, accion);
                return;
            }
            nuevos[indice] = { ...carrito[indice], personas };
            mensaje = "Personas y total actualizados.";
        }
        if (guardarCarrito(nuevos)) mostrarAviso(mensaje);
        else dibujarCarrito();
        enfocarControl(listaId, id, accion);
    }

    function vaciarCarrito(desdePagina) {
        if (enviandoReserva) return;
        if (!cargarCarrito() || carrito.length === 0) return;
        if (!confirm("¿Quitar todos los destinos de tu viaje?")) return;
        if (!guardarCarrito([])) return;
        mostrarAviso("Tu viaje quedó vacío. Puedes explorar otros destinos.");
        const volver = obtener(desdePagina ? "reservaVacia" : "viajeVacio")?.querySelector("a");
        if (volver) volver.focus();
    }

    let cargandoReservas = false;

    function actualizarBloqueVacio(tieneReservasRegistradas) {
        const bloque = obtener("reservaVacia");
        const titulo = obtener("tituloReservaVacia");
        const texto = obtener("textoReservaVacia");
        if (!bloque || !titulo || !texto) return;

        bloque.classList.toggle("reservas-vacio--compacto", tieneReservasRegistradas);
        if (tieneReservasRegistradas) {
            titulo.textContent = "¿Quieres planear otro viaje?";
            texto.textContent = "Explora el catálogo y agrega nuevos destinos a tu selección.";
        } else {
            titulo.textContent = "Aún no has agregado destinos";
            texto.textContent = "Agrega uno desde el catálogo para revisarlo aquí.";
        }
    }

    async function cancelarReservaPropia(boton) {
        const reservaId = Number(boton.dataset.cancelarReserva);
        const titulo = boton.dataset.tituloReserva || `Reserva #${reservaId}`;
        const aviso = obtener("avisoAccionReserva");
        const pagada = boton.dataset.reservaPagada === "true";
        if (!reservaId) return;
        const consecuencia = pagada
            ? "Los cupos volverán al catálogo y el pago se reembolsará (reembolso simulado)."
            : "Los cupos reservados volverán al catálogo.";
        if (!confirm(`¿Seguro que deseas cancelar «${titulo}»? ${consecuencia}`)) return;

        const textoOriginal = boton.textContent;
        boton.disabled = true;
        boton.textContent = "Cancelando...";
        if (aviso) {
            aviso.textContent = "";
            aviso.dataset.error = "false";
        }

        try {
            await window.pedirApi(`/api/reservas/${reservaId}/cancelar`, { metodo: "PATCH" });
            if (typeof window.invalidarCacheCatalogo === "function") window.invalidarCacheCatalogo();
            if (aviso) {
                aviso.textContent = pagada
                    ? `Reserva #${reservaId} cancelada. El pago quedó reembolsado y los cupos volvieron a estar disponibles.`
                    : `Reserva #${reservaId} cancelada. Los cupos volvieron a estar disponibles.`;
                aviso.dataset.error = "false";
            }
            await cargarReservasConfirmadas();
        } catch (error) {
            if (aviso) {
                aviso.textContent = error?.message || "No se pudo cancelar la reserva.";
                aviso.dataset.error = "true";
            }
            boton.disabled = false;
            boton.textContent = textoOriginal;
        }
    }

    // Abre (o reutiliza) la sesión de pago en la API y lleva al checkout.
    async function pagarReserva(boton) {
        const reservaId = Number(boton.dataset.pagarReserva);
        const aviso = obtener("avisoAccionReserva");
        if (!reservaId || boton.disabled) return;

        const textoOriginal = boton.textContent;
        boton.disabled = true;
        boton.textContent = "Preparando el pago...";
        if (aviso) {
            aviso.textContent = "";
            aviso.dataset.error = "false";
        }
        try {
            const sesion = await window.pedirApi(`/api/reservas/${reservaId}/checkout`, { metodo: "POST" });
            location.href = "pago.html?ref=" + encodeURIComponent(sesion.referencia);
        } catch (error) {
            if (aviso) {
                aviso.textContent = error?.message || "No pudimos iniciar el pago.";
                aviso.dataset.error = "true";
            }
            boton.disabled = false;
            boton.textContent = textoOriginal;
            if (error?.status === 409) await cargarReservasConfirmadas();
        }
    }

    async function cargarReservasConfirmadas() {
        const seccion = obtener("misReservasConfirmadas");
        const lista = obtener("listaReservasApi");
        const estado = obtener("estadoReservasApi");
        if (!seccion || !lista || !estado || cargandoReservas) return;

        const token = typeof window.leerToken === "function" ? window.leerToken() : null;
        if (!token) {
            seccion.hidden = true;
            actualizarBloqueVacio(false);
            return;
        }

        cargandoReservas = true;
        seccion.hidden = false;
        estado.textContent = "Cargando tus reservas desde el servidor...";

        try {
            const [reservas, paquetes] = await Promise.all([
                window.pedirApi("/api/reservas"),
                window.pedirApi("/api/paquetes", { conAuth: false }).catch(() => [])
            ]);

            const mapaPaquetes = new Map();
            if (Array.isArray(paquetes)) {
                for (const p of paquetes) mapaPaquetes.set(p.id, p);
            }

            if (!Array.isArray(reservas) || reservas.length === 0) {
                estado.textContent = "Aún no tienes reservas registradas en tu cuenta.";
                lista.replaceChildren();
                actualizarBloqueVacio(false);
                return;
            }

            actualizarBloqueVacio(true);
            estado.textContent = `${reservas.length} ${reservas.length === 1 ? "reserva registrada" : "reservas registradas"} en tu cuenta.`;
            const frag = document.createDocumentFragment();
            for (const r of reservas) {
                const paquete = mapaPaquetes.get(r.paqueteId);
                const titulo = paquete?.titulo || `Paquete #${r.paqueteId}`;
                const badge = window.etiquetaEstadoReserva(r.estado);
                const fechaInicio = window.formatearFechaHumana(r.fechaInicioViaje);
                const fechaFin = window.formatearFechaHumana(r.fechaFinViaje);
                const viajerosTexto = `${r.cantidadViajeros} ${r.cantidadViajeros === 1 ? "viajero" : "viajeros"}`;
                const precioUnitario = Number(paquete?.precioPorPersona) || (Number(r.totalPagar) / Math.max(1, r.cantidadViajeros));
                const cancelada = String(r.estado || "").toUpperCase() === "CANCELADA";
                const puedeCancelar = !cancelada;
                const estadoPago = String(r.estadoPago || "SIN_PAGO").toUpperCase();
                const etiquetaPago = window.etiquetaEstadoPago(estadoPago);
                const saldo = Number(r.saldoPendiente ?? r.totalPagar);
                const pagado = Number(r.totalPagado || 0);

                const li = document.createElement("li");
                li.className = "reserva-api-item";
                li.innerHTML =
                    '<img class="reserva-api-foto" loading="lazy">' +
                    '<div class="reserva-api-cuerpo">' +
                    '<div class="reserva-api-meta"><span class="reserva-api-codigo"></span><span class="reserva-api-estado"></span></div>' +
                    '<h3 class="reserva-api-titulo"></h3>' +
                    '<p class="reserva-api-detalle"></p>' +
                    '<p class="reserva-api-desglose"></p>' +
                    '</div>' +
                    '<div class="reserva-api-lateral">' +
                    '<p class="reserva-api-total"><strong></strong> <span>COP</span></p>' +
                    '<div class="reserva-api-acciones"></div>' +
                    '</div>';

                const foto = li.querySelector(".reserva-api-foto");
                foto.src = window.urlImagenDestino(paquete?.imagenUrl, 120) || imagenPredeterminada;
                foto.alt = "Imagen de " + titulo;
                foto.addEventListener("error", () => { foto.src = imagenPredeterminada; }, { once: true });

                li.querySelector(".reserva-api-codigo").textContent = `Reserva #${r.id}`;
                const spanEstado = li.querySelector(".reserva-api-estado");
                spanEstado.textContent = badge.texto;
                spanEstado.classList.add(badge.clase);
                // Una reserva cancelada sin pagos no necesita una segunda etiqueta.
                if (!(cancelada && estadoPago === "SIN_PAGO")) {
                    const spanPago = document.createElement("span");
                    spanPago.className = "reserva-api-estado reserva-api-pago " + etiquetaPago.clase;
                    spanPago.textContent = etiquetaPago.texto;
                    li.querySelector(".reserva-api-meta").append(spanPago);
                }

                li.querySelector(".reserva-api-titulo").textContent = titulo;
                li.querySelector(".reserva-api-detalle").textContent = `${fechaInicio} – ${fechaFin} · ${viajerosTexto}`;
                li.querySelector(".reserva-api-desglose").textContent = `${formatoPrecio(precioUnitario)} × ${viajerosTexto}`;
                li.querySelector(".reserva-api-total strong").textContent = formatoPrecio(r.totalPagar);

                if (!cancelada && pagado > 0 && saldo > 0) {
                    const desglose = li.querySelector(".reserva-api-desglose");
                    desglose.textContent += ` · Pagado ${formatoPrecio(pagado)}, falta ${formatoPrecio(saldo)}`;
                }

                const acciones = li.querySelector(".reserva-api-acciones");
                if (!cancelada && estadoPago !== "EN_PROCESO" && saldo > 0) {
                    const btnPagar = document.createElement("button");
                    btnPagar.type = "button";
                    btnPagar.className = "reserva-btn-pagar";
                    btnPagar.dataset.pagarReserva = String(r.id);
                    btnPagar.textContent = pagado > 0 ? "Pagar saldo" : (estadoPago === "RECHAZADO" ? "Reintentar pago" : "Pagar ahora");
                    acciones.append(btnPagar);
                }
                if (r.referenciaPago && ["APROBADO", "EN_PROCESO", "REEMBOLSADO", "RECHAZADO"].includes(estadoPago)) {
                    const enlacePago = document.createElement("a");
                    enlacePago.className = "reserva-btn-consultar";
                    enlacePago.href = `pago.html?ref=${encodeURIComponent(r.referenciaPago)}`;
                    enlacePago.textContent = estadoPago === "EN_PROCESO" ? "Ver pago en verificación"
                        : (estadoPago === "RECHAZADO" ? "Ver intento rechazado" : "Ver comprobante");
                    acciones.append(enlacePago);
                }
                const enlaceConsultar = document.createElement("a");
                enlaceConsultar.className = "reserva-btn-consultar";
                enlaceConsultar.href = `contactenos.html?asunto=${encodeURIComponent(`Reserva #${r.id} - ${titulo}`)}`;
                enlaceConsultar.textContent = "Consultar";
                acciones.append(enlaceConsultar);

                if (puedeCancelar) {
                    const btnCancelar = document.createElement("button");
                    btnCancelar.type = "button";
                    btnCancelar.className = "reserva-btn-cancelar";
                    btnCancelar.dataset.cancelarReserva = String(r.id);
                    btnCancelar.dataset.tituloReserva = titulo;
                    btnCancelar.dataset.reservaPagada = String(pagado > 0);
                    btnCancelar.disabled = estadoPago === "EN_PROCESO";
                    if (btnCancelar.disabled) btnCancelar.title = "Espera el resultado del pago en verificación.";
                    btnCancelar.textContent = "Cancelar reserva";
                    acciones.append(btnCancelar);
                }

                frag.append(li);
            }
            lista.replaceChildren(frag);
        } catch (error) {
            estado.textContent = error?.message || "No se pudieron consultar tus reservas.";
        } finally {
            cargandoReservas = false;
        }
    }

    function mismaSeleccion(a, b) {
        return a.id === b.id && a.paqueteId === b.paqueteId && a.fecha === b.fecha && a.personas === b.personas;
    }

    function retirarReservaGuardada() {
        if (!guardadaSinRetirar) return true;
        // Volvemos a leer el carrito por si se agregó otro viaje desde otra pestaña.
        if (!cargarCarrito() || !guardarCarrito(carrito.filter((item) => !mismaSeleccion(item, guardadaSinRetirar)))) {
            return false;
        }
        guardadaSinRetirar = null;
        return true;
    }

    async function enviarSeleccion(estado) {
        if (!retirarReservaGuardada()) {
            estado.textContent = "Ya se registró una solicitud. Revisa Mis reservas antes de volver a enviar.";
            estado.dataset.error = "true";
            return;
        }
        if (!cargarCarrito() || carrito.length === 0) return;

        const token = window.leerToken();
        if (!token) {
            estado.textContent = "Inicia sesión para solicitar tu reserva.";
            estado.dataset.error = "true";
            return;
        }

        const hoy = hoyIso();
        for (const item of carrito) {
            if (!item.fecha || item.fecha < hoy) {
                estado.textContent = `Elige una fecha de salida hoy o futura para «${item.nombre}».`;
                estado.dataset.error = "true";
                return;
            }
        }

        const seleccion = carrito.slice();
        const registradas = [];
        let motivo = "";
        try {
            for (const item of seleccion) {
                if (!carrito.some((actual) => mismaSeleccion(actual, item))) continue;
                if (window.leerToken() !== token) {
                    throw new Error("Tu sesión cambió. Revisa tu selección antes de continuar.");
                }
                estado.textContent = `Enviando la solicitud para «${item.nombre}»...`;
                const reserva = await window.pedirApi("/api/reservas", {
                    metodo: "POST",
                    cuerpo: {
                        paqueteId: item.paqueteId,
                        fechaInicioViaje: item.fecha,
                        cantidadViajeros: item.personas
                    }
                });
                if (!Number.isInteger(reserva?.id)) {
                    throw new Error(`No pudimos comprobar si «${item.nombre}» se guardó. Revisa Mis reservas antes de reintentar.`);
                }
                registradas.push(item.nombre);
                guardadaSinRetirar = item;
                if (!retirarReservaGuardada()) {
                    throw new Error("Se guardó la solicitud, pero el navegador no pudo actualizar el carrito. Revisa Mis reservas antes de reintentar.");
                }
            }
        } catch (error) {
            motivo = error?.message || "No se pudo completar el envío.";
        }

        const resumenRegistradas = registradas.length
            ? `Solicitudes registradas: ${registradas.join(", ")}. Págalas en línea desde Mis reservas para confirmarlas al instante.`
            : "";
        const pendientes = carrito.filter((item) => !guardadaSinRetirar || !mismaSeleccion(item, guardadaSinRetirar));
        const restantes = pendientes.length ? `En el carrito: ${pendientes.map((item) => item.nombre).join(", ")}.` : "";
        estado.textContent = [resumenRegistradas, motivo, restantes].filter(Boolean).join(" ");
        estado.dataset.error = String(Boolean(motivo));
        if (registradas.length) {
            if (typeof window.invalidarCacheCatalogo === "function") window.invalidarCacheCatalogo();
            await cargarReservasConfirmadas();
        }
    }

    async function solicitarReservaEnApi() {
        const boton = obtener("solicitarReserva");
        const estado = obtener("estadoSolicitudReserva");
        if (!boton || !estado || enviandoReserva) return;

        const etiqueta = boton.querySelector("span");
        const controles = [obtener("listaReserva"), obtener("listaViaje"), obtener("vaciarReserva"), obtener("vaciarViaje")].filter(Boolean);
        enviandoReserva = true;
        boton.disabled = true;
        controles.forEach((control) => { control.inert = true; });
        etiqueta.textContent = "Enviando solicitud...";
        estado.textContent = "";
        estado.dataset.error = "false";

        try {
            if (navigator.locks) {
                // Solo una pestaña puede enviar el carrito de este navegador a la vez.
                await navigator.locks.request(claveCarrito, { ifAvailable: true }, async (bloqueo) => {
                    if (bloqueo) await enviarSeleccion(estado);
                    else estado.textContent = "Ya hay otra pestaña enviando tu solicitud.";
                });
            } else {
                await enviarSeleccion(estado);
            }
        } catch {
            estado.textContent = "No se pudo iniciar el envío. Revisa el carrito e inténtalo de nuevo.";
            estado.dataset.error = "true";
        } finally {
            enviandoReserva = false;
            boton.disabled = false;
            controles.forEach((control) => { control.inert = false; });
            etiqueta.textContent = "Solicitar reserva";
        }
    }

    document.addEventListener("click", (evento) => {
        const agregar = evento.target.closest(".btn-agregar");
        if (agregar) { agregarDestino(agregar); return; }
        const accion = evento.target.closest(".viaje-item [data-accion]");
        if (accion) { cambiarItem(accion, accion.dataset.accion); return; }
        if (evento.target.closest("#vaciarViaje")) vaciarCarrito(false);
        if (evento.target.closest("#vaciarReserva")) vaciarCarrito(true);
        if (evento.target.closest("#solicitarReserva")) solicitarReservaEnApi();
        const cancelar = evento.target.closest("[data-cancelar-reserva]");
        if (cancelar) cancelarReservaPropia(cancelar);
        const pagar = evento.target.closest("[data-pagar-reserva]");
        if (pagar) pagarReserva(pagar);
    });
    document.addEventListener("change", (evento) => {
        if (evento.target.matches(".campo-viaje-fecha")) cambiarItem(evento.target, "fecha");
    });

    if (panel) {
        panel.addEventListener("show.bs.offcanvas", refrescarCarrito);
        panel.addEventListener("shown.bs.offcanvas", () => mostrarAviso(mensajeActual, mensajeEsError));
        panel.addEventListener("hidden.bs.offcanvas", () => {
            mostrarAviso(mensajeEsError ? mensajeActual : "", mensajeEsError);
            if (botonOrigen) {
                const volver = botonOrigen.disabled ? document.querySelector("header .boton-viaje") : botonOrigen;
                if (document.contains(volver)) volver.focus({ preventScroll: true });
                botonOrigen = null;
            }
        });
    }
    window.addEventListener("storage", (evento) => {
        if (evento.key === claveCarrito || evento.key === null) refrescarCarrito();
    });
    window.addEventListener("pageshow", (evento) => {
        if (evento.persisted) refrescarCarrito();
    });
    document.addEventListener("cambioDeSesion", cargarReservasConfirmadas);

    window.refrescarBotonesCarrito = dibujarCarrito;
    refrescarCarrito();
    cargarReservasConfirmadas();
    dibujarIconos();
})();
