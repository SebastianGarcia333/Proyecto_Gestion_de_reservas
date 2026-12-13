// Checkout de la pasarela simulada: formulario, procesamiento, verificación y comprobante.
// El número de tarjeta y el CVV solo viajan a la API para decidir el resultado; nunca se guardan.
(() => {
    const referencia = new URLSearchParams(location.search).get("ref") || "";
    const REFERENCIA_VALIDA = /^PV-\d{1,10}-[A-Z0-9]{4,12}$/;
    const ESPERA_MINIMA_MS = 1400;
    const INTERVALO_CONSULTA_MS = 3000;
    const LIMITE_CONSULTA_MS = 3 * 60 * 1000;
    const imagenPredeterminada = new URL("../Img/Paisaje.jpg", document.currentScript.src).href;

    const ICONOS = {
        exito: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
        error: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
        espera: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
        neutro: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>'
    };

    const RESULTADOS = {
        APROBADO: { titulo: "¡Pago aprobado!", tono: "exito" },
        RECHAZADO: { titulo: "Pago rechazado", tono: "error" },
        EN_PROCESO: { titulo: "Pago en verificación", tono: "espera" },
        REEMBOLSADO: { titulo: "Pago reembolsado", tono: "neutro" },
        EXPIRADO: { titulo: "Sesión de pago cerrada", tono: "neutro" },
        PENDIENTE: { titulo: "Pago pendiente", tono: "espera" }
    };

    const CAMPOS_ERROR = {
        numeroTarjeta: "errorNumeroTarjeta",
        titular: "errorTitular",
        vencimiento: "errorVencimiento",
        cvv: "errorCvv",
        banco: "errorBanco",
        tipoPersona: "errorTipoPersona",
        documento: "errorDocumento",
        celular: "errorCelular"
    };

    let pago = null;
    let metodo = "TARJETA";
    let enviando = false;
    let consultaActiva = null;
    let bancos = [];

    const $ = (id) => document.getElementById(id);

    function formatoPrecio(numero) {
        return "$ " + Number(numero || 0).toLocaleString("es-CO", { maximumFractionDigits: 2 });
    }

    function soloDigitos(valor) {
        return String(valor || "").replace(/\D/g, "");
    }

    function formatearFechaHora(iso) {
        if (!iso) return "";
        const fecha = new Date(iso);
        if (Number.isNaN(fecha.getTime())) return iso;
        return fecha.toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short" });
    }

    // ---------- Avisos y vistas ----------

    function mostrarAviso(texto, acciones = [], cargando = false) {
        $("avisoPago").hidden = false;
        $("avisoPago").classList.toggle("pago-aviso--cargando", cargando);
        $("distribucionPago").hidden = true;
        $("textoAvisoPago").textContent = texto;
        const contenedor = $("accionesAvisoPago");
        contenedor.replaceChildren(...acciones);
        contenedor.hidden = acciones.length === 0;
    }

    function enlace(texto, href, principal = false) {
        const a = document.createElement("a");
        a.href = href;
        a.textContent = texto;
        a.className = principal ? "pago-boton" : "pago-boton-secundario";
        return a;
    }

    function boton(texto, alPulsar, principal = false) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = texto;
        b.className = principal ? "pago-boton" : "pago-boton-secundario";
        b.addEventListener("click", alPulsar);
        return b;
    }

    function mostrarVista(nombre) {
        for (const vista of ["vistaFormulario", "vistaProcesando", "vistaResultado"]) {
            $(vista).hidden = vista !== nombre;
        }
    }

    // En celular el panel queda debajo del resumen: lo traemos a la vista si quedó fuera.
    function asegurarVisible(vista) {
        const elemento = vista.closest(".pago-panel") || vista;
        const caja = vista.getBoundingClientRect();
        if (caja.top < 80 || caja.top > window.innerHeight * 0.6) {
            const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches;
            elemento.scrollIntoView({ block: "start", behavior: suave ? "smooth" : "auto" });
        }
    }

    function pintarResumen(p) {
        const foto = $("fotoPago");
        foto.src = window.urlImagenDestino(p.imagenUrl, 360) || imagenPredeterminada;
        foto.alt = "Imagen de " + p.paqueteTitulo;
        foto.addEventListener("error", () => { foto.src = imagenPredeterminada; }, { once: true });

        $("reservaPago").textContent = "#" + p.reservaId;
        $("tituloResumenPago").textContent = p.paqueteTitulo;
        $("destinoPago").textContent = p.destino;
        $("fechasPago").textContent =
            `${window.formatearFechaHumana(p.fechaInicioViaje)} – ${window.formatearFechaHumana(p.fechaFinViaje)}`;
        $("viajerosPago").textContent = `${p.cantidadViajeros} ${p.cantidadViajeros === 1 ? "viajero" : "viajeros"}`;
        $("totalReservaPago").textContent = formatoPrecio(p.totalReserva);

        // Abonos anteriores (por ejemplo, un pago parcial registrado en oficina).
        const aprobado = p.estadoPago === "APROBADO";
        const previo = Number(p.totalReserva) - Number(p.saldoPendiente) - (aprobado ? Number(p.monto) : 0);
        const mostrarPrevio = (p.estadoPago === "PENDIENTE" || aprobado) && previo > 0;
        $("filaAbonadoPago").hidden = !mostrarPrevio;
        if (mostrarPrevio) $("abonadoPago").textContent = formatoPrecio(previo);

        document.querySelector(".pago-resumen-total dt").textContent = aprobado ? "Total pagado" : "Total a pagar";
        $("montoPago").textContent = formatoPrecio(p.monto);
        $("referenciaPago").textContent = p.referencia;
        $("botonPagar").querySelector("span").textContent = "Pagar " + formatoPrecio(p.monto);
    }

    // ---------- Formulario ----------

    function elegirMetodo(nuevo, enfocar = false) {
        metodo = nuevo;
        document.querySelectorAll(".pago-metodos [role='tab']").forEach((pestana) => {
            const activa = pestana.dataset.metodo === nuevo;
            pestana.setAttribute("aria-selected", String(activa));
            pestana.tabIndex = activa ? 0 : -1;
            if (activa && enfocar) pestana.focus();
        });
        document.querySelectorAll(".pago-formulario").forEach((form) => { form.hidden = form.dataset.metodo !== nuevo; });
        limpiarErrores();
        if (nuevo === "PSE") cargarBancos();
    }

    async function cargarBancos() {
        if (bancos.length) return;
        const select = $("banco");
        try {
            bancos = await window.pedirApi("/api/pagos/bancos-pse");
            for (const banco of bancos) {
                const opcion = document.createElement("option");
                opcion.value = banco.codigo;
                opcion.textContent = banco.nombre;
                select.append(opcion);
            }
        } catch (error) {
            mostrarErrorCampo("banco", error?.message || "No pudimos cargar la lista de bancos.");
        }
    }

    function franquicia(numero) {
        if (/^4/.test(numero)) return "VISA";
        if (/^3[47]/.test(numero)) return "AMEX";
        const dos = Number(numero.slice(0, 2));
        const cuatro = Number(numero.slice(0, 4));
        if ((dos >= 51 && dos <= 55) || (cuatro >= 2221 && cuatro <= 2720)) return "MASTERCARD";
        if (dos === 36 || dos === 38 || (cuatro >= 3000 && cuatro <= 3059)) return "DINERS";
        return "";
    }

    function pasaLuhn(numero) {
        let suma = 0;
        let doblar = false;
        for (let i = numero.length - 1; i >= 0; i--) {
            let digito = Number(numero[i]);
            if (doblar) {
                digito *= 2;
                if (digito > 9) digito -= 9;
            }
            suma += digito;
            doblar = !doblar;
        }
        return suma % 10 === 0;
    }

    function formatearTarjeta(numero) {
        const grupos = franquicia(numero) === "AMEX" ? [4, 6, 5] : [4, 4, 4, 4, 3];
        const partes = [];
        let inicio = 0;
        for (const largo of grupos) {
            if (inicio >= numero.length) break;
            partes.push(numero.slice(inicio, inicio + largo));
            inicio += largo;
        }
        return partes.join(" ");
    }

    function actualizarTarjeta() {
        const campo = $("numeroTarjeta");
        const numero = soloDigitos(campo.value).slice(0, 19);
        campo.value = formatearTarjeta(numero);
        const marca = franquicia(numero);
        const etiqueta = { VISA: "Visa", MASTERCARD: "Mastercard", AMEX: "Amex", DINERS: "Diners" }[marca] || "";
        $("franquiciaTarjeta").textContent = etiqueta;
        $("franquiciaTarjeta").dataset.marca = marca.toLowerCase();
        $("cvv").maxLength = marca === "AMEX" ? 4 : 3;
    }

    function recolectar() {
        if (metodo === "TARJETA") {
            return {
                metodo,
                numeroTarjeta: soloDigitos($("numeroTarjeta").value),
                titular: $("titular").value.trim(),
                vencimiento: $("vencimiento").value.trim(),
                cvv: soloDigitos($("cvv").value),
                cuotas: Number($("cuotas").value) || 1
            };
        }
        if (metodo === "PSE") {
            return {
                metodo,
                banco: $("banco").value,
                tipoPersona: document.querySelector("input[name='tipoPersona']:checked")?.value || "",
                documento: soloDigitos($("documento").value)
            };
        }
        return { metodo, celular: soloDigitos($("celular").value) };
    }

    // Las mismas reglas que valida la API, para avisar antes de enviar.
    function validar(datos) {
        const errores = {};
        if (datos.metodo === "TARJETA") {
            if (!datos.numeroTarjeta) errores.numeroTarjeta = "Escribe el número de la tarjeta.";
            else if (datos.numeroTarjeta.length < 13 || !pasaLuhn(datos.numeroTarjeta)) {
                errores.numeroTarjeta = "El número de la tarjeta no es válido.";
            }
            if (datos.titular.length < 3) errores.titular = "Escribe el nombre como aparece en la tarjeta.";
            const partes = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(datos.vencimiento);
            if (!partes) {
                errores.vencimiento = "Escribe el vencimiento como MM/AA.";
            } else {
                const hoy = new Date();
                const vence = (2000 + Number(partes[2])) * 12 + Number(partes[1]);
                if (vence < hoy.getFullYear() * 12 + hoy.getMonth() + 1) errores.vencimiento = "La tarjeta está vencida.";
            }
            const largoCvv = franquicia(datos.numeroTarjeta) === "AMEX" ? 4 : 3;
            if (datos.cvv.length !== largoCvv) errores.cvv = `El CVV debe tener ${largoCvv} dígitos.`;
        } else if (datos.metodo === "PSE") {
            if (!datos.banco) errores.banco = "Elige tu banco.";
            if (!/^\d{5,12}$/.test(datos.documento)) errores.documento = "Escribe un documento de 5 a 12 dígitos.";
        } else if (!/^3\d{9}$/.test(datos.celular)) {
            errores.celular = "Escribe un celular de 10 dígitos que empiece por 3.";
        }
        return errores;
    }

    function mostrarErrorCampo(campo, mensaje) {
        const idError = CAMPOS_ERROR[campo];
        if (!idError) return false;
        $(idError).textContent = mensaje;
        const entrada = $(campo) || document.querySelector(`[name='${campo}']`);
        if (entrada) entrada.setAttribute("aria-invalid", "true");
        return true;
    }

    function limpiarErrores() {
        document.querySelectorAll(".pago-error").forEach((e) => { e.textContent = ""; });
        document.querySelectorAll("[aria-invalid='true']").forEach((e) => e.removeAttribute("aria-invalid"));
    }

    function enfocarPrimerError() {
        const campo = document.querySelector(".pago-formulario:not([hidden]) [aria-invalid='true']");
        if (campo) campo.focus();
    }

    function textosProcesando(datos) {
        if (datos.metodo === "PSE") {
            const banco = bancos.find((b) => b.codigo === datos.banco)?.nombre || "tu banco";
            return [`Conectando con ${banco}...`, "Estamos autorizando el débito con PSE."];
        }
        if (datos.metodo === "NEQUI") return ["Enviando la solicitud a Nequi...", "Revisa la notificación en tu celular."];
        return ["Procesando tu pago...", "Estamos validando la tarjeta con el banco emisor."];
    }

    async function pagar() {
        if (enviando || !pago) return;
        limpiarErrores();
        const datos = recolectar();
        const errores = validar(datos);
        if (Object.keys(errores).length) {
            for (const [campo, mensaje] of Object.entries(errores)) mostrarErrorCampo(campo, mensaje);
            enfocarPrimerError();
            return;
        }

        enviando = true;
        const [titulo, texto] = textosProcesando(datos);
        $("tituloProcesando").textContent = titulo;
        $("textoProcesando").textContent = texto;
        mostrarVista("vistaProcesando");
        asegurarVisible($("vistaProcesando"));
        const esperaMinima = new Promise((listo) => setTimeout(listo, ESPERA_MINIMA_MS));

        try {
            const [respuesta] = await Promise.all([
                window.pedirApi(`/api/pagos/${encodeURIComponent(pago.referencia)}/procesar`, { metodo: "POST", cuerpo: datos }),
                esperaMinima
            ]);
            // Los datos sensibles no se quedan en la página después de pagar.
            $("numeroTarjeta").value = "";
            $("cvv").value = "";
            pago = respuesta;
            pintarResumen(pago);
            mostrarResultado(pago);
        } catch (error) {
            await esperaMinima;
            mostrarVista("vistaFormulario");
            const campos = error?.campos || {};
            const marcados = Object.entries(campos).filter(([campo, mensaje]) => mostrarErrorCampo(campo, mensaje));
            if (marcados.length) {
                enfocarPrimerError();
            } else {
                $("errorGeneralPago").textContent = error?.message || "No pudimos procesar el pago.";
            }
            // Si la sesión ya no admite pagos (409), mostramos su estado real.
            if (error?.status === 409) await refrescar();
        } finally {
            enviando = false;
        }
    }

    // ---------- Resultado ----------

    function describirMedio(p) {
        if (p.metodoPago === "TARJETA") return `${p.franquicia || "Tarjeta"} •••• ${p.ultimosDigitos || ""}`.trim();
        if (p.metodoPago === "PSE") return `PSE · ${p.franquicia || ""}`;
        if (p.metodoPago === "NEQUI") return `Nequi •••• ${p.ultimosDigitos || ""}`;
        return "Sin definir";
    }

    function mostrarResultado(p) {
        const datos = RESULTADOS[p.estadoPago] || RESULTADOS.EXPIRADO;
        const icono = $("iconoResultado");
        icono.innerHTML = ICONOS[datos.tono];
        icono.dataset.tono = datos.tono;
        $("vistaResultado").dataset.tono = datos.tono;
        $("tituloResultado").textContent = datos.titulo;
        $("detalleResultado").textContent = p.detalleEstado || "";

        const conComprobante = ["APROBADO", "RECHAZADO", "EN_PROCESO", "REEMBOLSADO"].includes(p.estadoPago);
        $("comprobantePago").hidden = !conComprobante;
        if (conComprobante) {
            $("compReferencia").textContent = p.referencia;
            $("filaAutorizacion").hidden = !p.codigoAutorizacion;
            $("compAutorizacion").textContent = p.codigoAutorizacion || "";
            $("compMedio").textContent = describirMedio(p);
            $("compValor").textContent = formatoPrecio(p.monto) + " COP";
            $("compFecha").textContent = formatearFechaHora(p.fechaActualizacion);
            $("compCliente").textContent = p.clienteNombre;
            $("compReserva").textContent = window.etiquetaEstadoReserva(p.estadoReserva).texto;
        }

        const acciones = [];
        const reservaActiva = String(p.estadoReserva).toUpperCase() !== "CANCELADA";
        if ((p.estadoPago === "RECHAZADO" || p.estadoPago === "EXPIRADO") && reservaActiva && Number(p.saldoPendiente) > 0 && esPropio(p)) {
            acciones.push(boton(p.estadoPago === "RECHAZADO" ? "Intentar de nuevo" : "Iniciar un nuevo pago", nuevoIntento, true));
        }
        acciones.push(enlace("Ver mis reservas", "reservas.html", acciones.length === 0 || p.estadoPago === "APROBADO"));
        $("accionesResultado").replaceChildren(...acciones);

        $("verificandoResultado").hidden = p.estadoPago !== "EN_PROCESO";
        mostrarVista("vistaResultado");
        $("tituloResultado").focus({ preventScroll: true });
        asegurarVisible($("vistaResultado"));
        if (p.estadoPago === "EN_PROCESO") consultarHastaResolver();
    }

    function esPropio(p) {
        const sesion = window.leerSesion();
        return Boolean(sesion?.correo) && sesion.correo.toLowerCase() === String(p.clienteEmail).toLowerCase();
    }

    async function nuevoIntento(evento) {
        const disparador = evento.currentTarget;
        disparador.disabled = true;
        disparador.textContent = "Preparando el pago...";
        try {
            const sesion = await window.pedirApi(`/api/reservas/${pago.reservaId}/checkout`, { metodo: "POST" });
            location.replace("pago.html?ref=" + encodeURIComponent(sesion.referencia));
        } catch (error) {
            $("detalleResultado").textContent = error?.message || "No pudimos iniciar un nuevo pago.";
            disparador.disabled = false;
            disparador.textContent = "Intentar de nuevo";
        }
    }

    function consultarHastaResolver() {
        if (consultaActiva) return;
        const inicio = Date.now();
        const ciclo = async () => {
            if (Date.now() - inicio > LIMITE_CONSULTA_MS) {
                consultaActiva = null;
                $("verificandoResultado").hidden = true;
                $("detalleResultado").textContent =
                    "La verificación está tardando más de lo normal. Revisa el estado más tarde en Mis reservas.";
                return;
            }
            try {
                const actual = await window.pedirApi(`/api/pagos/${encodeURIComponent(pago.referencia)}`);
                if (actual.estadoPago !== "EN_PROCESO") {
                    consultaActiva = null;
                    pago = actual;
                    pintarResumen(pago);
                    mostrarResultado(pago);
                    return;
                }
            } catch {
                // Un fallo de red puntual no detiene la espera: se reintenta en el siguiente ciclo.
            }
            consultaActiva = setTimeout(ciclo, INTERVALO_CONSULTA_MS);
        };
        consultaActiva = setTimeout(ciclo, INTERVALO_CONSULTA_MS);
    }

    // ---------- Inicio ----------

    function mostrarSegunEstado(p) {
        if (p.estadoPago === "PENDIENTE" && esPropio(p)) {
            mostrarVista("vistaFormulario");
            elegirMetodo(metodo);
            return;
        }
        if (p.estadoPago === "PENDIENTE") {
            p = { ...p, detalleEstado: "El cliente todavía no ha completado este pago." };
        }
        mostrarResultado(p);
    }

    async function refrescar() {
        try {
            const actual = await window.pedirApi(`/api/pagos/${encodeURIComponent(referencia)}`);
            pago = actual;
            pintarResumen(pago);
            if (actual.estadoPago !== "PENDIENTE") mostrarResultado(actual);
        } catch {
            // Se conserva el mensaje de error que ya se mostró.
        }
    }

    async function iniciar() {
        if (!window.leerToken()) {
            mostrarAviso("Inicia sesión con la cuenta de la reserva para completar el pago.",
                [enlace("Iniciar sesión", "login_registro.html", true), enlace("Volver a Mis reservas", "reservas.html")]);
            return;
        }
        if (!REFERENCIA_VALIDA.test(referencia)) {
            mostrarAviso("El enlace de pago no es válido. Inicia el pago desde Mis reservas.",
                [enlace("Ir a Mis reservas", "reservas.html", true)]);
            return;
        }

        mostrarAviso("Cargando tu pago...", [], true);
        try {
            pago = await window.pedirApi(`/api/pagos/${encodeURIComponent(referencia)}`);
        } catch (error) {
            mostrarAviso(error?.message || "No pudimos cargar el pago.", [enlace("Ir a Mis reservas", "reservas.html", true)]);
            return;
        }

        $("avisoPago").hidden = true;
        $("distribucionPago").hidden = false;
        pintarResumen(pago);
        mostrarSegunEstado(pago);
    }

    // Pestañas accesibles: clic, flechas, Inicio y Fin.
    const pestanas = Array.from(document.querySelectorAll(".pago-metodos [role='tab']"));
    pestanas.forEach((pestana, indice) => {
        pestana.addEventListener("click", () => elegirMetodo(pestana.dataset.metodo));
        pestana.addEventListener("keydown", (evento) => {
            const destinos = { ArrowRight: indice + 1, ArrowLeft: indice - 1, Home: 0, End: pestanas.length - 1 };
            if (!(evento.key in destinos)) return;
            evento.preventDefault();
            const siguiente = pestanas[(destinos[evento.key] + pestanas.length) % pestanas.length];
            elegirMetodo(siguiente.dataset.metodo, true);
        });
    });

    $("numeroTarjeta").addEventListener("input", actualizarTarjeta);
    $("vencimiento").addEventListener("input", (evento) => {
        const digitos = soloDigitos(evento.target.value).slice(0, 4);
        evento.target.value = digitos.length > 2 ? `${digitos.slice(0, 2)}/${digitos.slice(2)}` : digitos;
    });
    for (const id of ["cvv", "documento"]) {
        $(id).addEventListener("input", (evento) => { evento.target.value = soloDigitos(evento.target.value); });
    }
    $("celular").addEventListener("input", (evento) => {
        const digitos = soloDigitos(evento.target.value).slice(0, 10);
        evento.target.value = digitos.replace(/^(\d{3})(\d{1,3})?(\d{1,4})?$/, (_, a, b, c) => [a, b, c].filter(Boolean).join(" "));
    });
    document.querySelectorAll(".pago-formulario").forEach((form) => {
        form.addEventListener("submit", (evento) => { evento.preventDefault(); pagar(); });
        // Enter en cualquier campo paga, como en un formulario con botón de envío.
        form.addEventListener("keydown", (evento) => {
            if (evento.key === "Enter" && evento.target.matches("input")) {
                evento.preventDefault();
                pagar();
            }
        });
        form.addEventListener("input", (evento) => {
            const idError = CAMPOS_ERROR[evento.target.name];
            if (idError) $(idError).textContent = "";
            evento.target.removeAttribute("aria-invalid");
            $("errorGeneralPago").textContent = "";
        });
    });
    $("botonPagar").addEventListener("click", pagar);
    document.addEventListener("cambioDeSesion", () => {
        if (!window.leerToken()) iniciar();
    });

    iniciar();
})();
