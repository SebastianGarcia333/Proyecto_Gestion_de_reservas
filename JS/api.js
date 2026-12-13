// Cliente HTTP centralizado (fetch) y manejo de sesion JWT para Pasion Viajera.
(() => {
    const CLAVE_SESION = "pasionViajera_sesion";
    const CLAVE_CATALOGO = "pasionViajera_catalogo_v1";
    const CATEGORIAS_VALIDAS = ["Playa", "Ciudad", "Montaña", "Naturaleza", "Cultura"];
    const FRASES_CARGA_DESTINOS = [
        "Cargando destinos...",
        "Preparando tu catálogo de Colombia...",
        "Buscando experiencias disponibles...",
        "Casi listo para tu próximo viaje..."
    ];
    let promesaCatalogoEnVuelo = null;

    class ErrorApi extends Error {
        constructor(status, mensaje, campos = {}) {
            super(mensaje);
            this.name = "ErrorApi";
            this.status = status;
            this.campos = campos;
        }
    }

    function leerSesion() {
        try {
            const raw = localStorage.getItem(CLAVE_SESION);
            if (!raw) return null;
            const sesion = JSON.parse(raw);
            if (typeof sesion?.nombre !== "string" || !sesion.nombre.trim() ||
                typeof sesion?.correo !== "string" || !sesion.correo.trim()) {
                return null;
            }
            return sesion;
        } catch {
            return null;
        }
    }

    function leerToken() {
        const sesion = leerSesion();
        return typeof sesion?.token === "string" && sesion.token.trim() ? sesion.token.trim() : null;
    }

    function guardarSesion(sesion) {
        localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
        document.dispatchEvent(new Event("cambioDeSesion"));
    }

    function cerrarSesion() {
        localStorage.removeItem(CLAVE_SESION);
        document.dispatchEvent(new Event("cambioDeSesion"));
    }

    async function pedirApi(ruta, { metodo = "GET", cuerpo, conAuth = true } = {}) {
        const encabezados = { Accept: "application/json" };
        if (cuerpo !== undefined) encabezados["Content-Type"] = "application/json";

        const token = conAuth ? leerToken() : null;
        if (token) encabezados["Authorization"] = `Bearer ${token}`;

        let respuesta;
        try {
            respuesta = await fetch(window.API_URL + ruta, {
                method: metodo,
                headers: encabezados,
                body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo)
            });
        } catch {
            throw new ErrorApi(
                0,
                "No pudimos conectar en este momento. Intenta de nuevo en unos segundos."
            );
        }

        if (respuesta.status === 204) return null;
        const datos = await respuesta.json().catch(() => null);
        if (respuesta.ok) return datos;

        if (respuesta.status === 401 && token) {
            cerrarSesion();
            throw new ErrorApi(401, "Tu sesión venció. Vuelve a iniciar sesión.");
        }
        if (respuesta.status === 403) {
            throw new ErrorApi(403, datos?.detail || datos?.mensaje || "Tu cuenta no tiene permiso para hacer esto.");
        }

        const mensaje = datos?.detail || datos?.mensaje || datos?.title || `El servidor respondió ${respuesta.status}.`;
        throw new ErrorApi(respuesta.status, mensaje, datos?.campos || {});
    }

    // Las fotos subidas viven en la API, que tiene un dominio distinto al del sitio.
    // Las fotos de Unsplash se piden al ancho en que se muestran (el original pesa hasta 10 MB
    // y mide más de 6000 px). «ancho» va en píxeles CSS; se pide el doble para pantallas retina.
    function urlImagenDestino(ruta, ancho) {
        if (!ruta) return ruta;
        if (ruta.startsWith("/api/destinos/")) return window.API_URL + ruta;
        if (!ancho) return ruta;
        try {
            const url = new URL(ruta);
            if (url.hostname !== "images.unsplash.com") return ruta;
            url.searchParams.set("w", String(Math.round(ancho * 2)));
            url.searchParams.set("q", "70");
            url.searchParams.set("auto", "format");
            return url.toString();
        } catch {
            return ruta;
        }
    }

    // Lee el prefijo estructurado "Categoria · descripcion" del destino en base de datos.
    function extraerCategoria(descripcionDestino) {
        if (typeof descripcionDestino !== "string") return CATEGORIAS_VALIDAS[3];
        const prefijo = descripcionDestino.split("·")[0].trim().toLowerCase();
        const encontrada = CATEGORIAS_VALIDAS.find((cat) => cat.toLowerCase() === prefijo);
        return encontrada || CATEGORIAS_VALIDAS[3];
    }

    const formatoFechaEs = new Intl.DateTimeFormat("es-CO", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });

    function formatearFechaHumana(isoDate) {
        if (typeof isoDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || "";
        const [anio, mes, dia] = isoDate.split("-").map(Number);
        return formatoFechaEs.format(new Date(anio, mes - 1, dia));
    }

    function etiquetaEstadoReserva(estado) {
        const normalizado = String(estado || "PENDIENTE").toUpperCase();
        if (normalizado === "CONFIRMADA") return { texto: "Confirmada", clase: "estado-confirmada" };
        if (normalizado === "CANCELADA") return { texto: "Cancelada", clase: "estado-cancelada" };
        return { texto: "Pendiente", clase: "estado-pendiente" };
    }

    // Estado del pago en línea de una reserva (ver ResumenPago en el backend).
    function etiquetaEstadoPago(estadoPago) {
        switch (String(estadoPago || "SIN_PAGO").toUpperCase()) {
            case "APROBADO": return { texto: "Pagada", clase: "pago-aprobado" };
            case "EN_PROCESO": return { texto: "Pago en verificación", clase: "pago-en-proceso" };
            case "RECHAZADO": return { texto: "Pago rechazado", clase: "pago-rechazado" };
            case "REEMBOLSADO": return { texto: "Reembolsada", clase: "pago-reembolsado" };
            default: return { texto: "Sin pagar", clase: "pago-sin-pago" };
        }
    }

    function leerCacheCatalogo() {
        try {
            const raw = sessionStorage.getItem(CLAVE_CATALOGO);
            if (!raw) return null;
            const datos = JSON.parse(raw);
            if (!Array.isArray(datos?.paquetes) || datos.paquetes.length === 0) return null;
            return {
                paquetes: datos.paquetes,
                destinos: Array.isArray(datos.destinos) ? datos.destinos : []
            };
        } catch {
            return null;
        }
    }

    function guardarCacheCatalogo(paquetes, destinos) {
        try {
            sessionStorage.setItem(
                CLAVE_CATALOGO,
                JSON.stringify({
                    paquetes,
                    destinos: Array.isArray(destinos) ? destinos : [],
                    guardadoEn: Date.now()
                })
            );
        } catch {
            // Ignora errores de cuota o modo privado sin afectar la vista.
        }
    }

    function invalidarCacheCatalogo() {
        try {
            sessionStorage.removeItem(CLAVE_CATALOGO);
        } catch {
            // Sin impacto si sessionStorage no esta disponible.
        }
    }

    async function cargarCatalogoApi() {
        if (!promesaCatalogoEnVuelo) {
            promesaCatalogoEnVuelo = Promise.all([
                pedirApi("/api/paquetes", { conAuth: false }),
                pedirApi("/api/destinos", { conAuth: false }).catch(() => [])
            ]).then(([paquetes, destinos]) => {
                if (!Array.isArray(paquetes)) {
                    throw new Error("No pudimos leer los destinos disponibles.");
                }
                const listaDestinos = Array.isArray(destinos) ? destinos : [];
                guardarCacheCatalogo(paquetes, listaDestinos);
                return { paquetes, destinos: listaDestinos };
            }).finally(() => {
                promesaCatalogoEnVuelo = null;
            });
        }
        return promesaCatalogoEnVuelo;
    }

    function crearSkeletonsDestino(cantidad = 3) {
        const fragmento = document.createDocumentFragment();
        for (let i = 0; i < cantidad; i++) {
            const card = document.createElement("article");
            card.className = "destino-skeleton";
            card.setAttribute("aria-hidden", "true");
            card.innerHTML =
                '<div class="skeleton-bloque skeleton-foto"></div>' +
                '<div class="skeleton-cuerpo">' +
                '<span class="skeleton-bloque skeleton-linea skeleton-linea--categoria"></span>' +
                '<span class="skeleton-bloque skeleton-linea skeleton-linea--titulo"></span>' +
                '<span class="skeleton-bloque skeleton-linea skeleton-linea--detalle"></span>' +
                '<span class="skeleton-bloque skeleton-linea skeleton-linea--detalle-corta"></span>' +
                '<span class="skeleton-bloque skeleton-linea skeleton-linea--precio"></span>' +
                '<span class="skeleton-bloque skeleton-linea skeleton-linea--boton"></span>' +
                "</div>";
            fragmento.append(card);
        }
        return fragmento;
    }

    function controlarCargadorVuelo(contenedor, elementoMensaje, frases = FRASES_CARGA_DESTINOS) {
        let intervalo = null;
        let cambioTexto = null;
        let indice = 0;

        function detener() {
            clearInterval(intervalo);
            clearTimeout(cambioTexto);
            intervalo = null;
            cambioTexto = null;
            if (elementoMensaje) elementoMensaje.classList.remove("cambiando");
        }

        return {
            mostrar() {
                detener();
                if (!contenedor) return;
                indice = 0;
                if (elementoMensaje) elementoMensaje.textContent = frases[0];
                contenedor.hidden = false;

                if (elementoMensaje && frases.length > 1) {
                    intervalo = setInterval(() => {
                        elementoMensaje.classList.add("cambiando");
                        cambioTexto = setTimeout(() => {
                            indice = (indice + 1) % frases.length;
                            elementoMensaje.textContent = frases[indice];
                            elementoMensaje.classList.remove("cambiando");
                        }, 280);
                    }, 2800);
                }
            },
            ocultar() {
                detener();
                if (contenedor) contenedor.hidden = true;
            }
        };
    }

    window.CLAVE_SESION_PV = CLAVE_SESION;
    window.CATEGORIAS_PV = CATEGORIAS_VALIDAS;
    window.ErrorApi = ErrorApi;
    window.leerSesion = leerSesion;
    window.leerToken = leerToken;
    window.guardarSesion = guardarSesion;
    window.cerrarSesion = cerrarSesion;
    window.pedirApi = pedirApi;
    window.urlImagenDestino = urlImagenDestino;
    window.extraerCategoria = extraerCategoria;
    window.formatearFechaHumana = formatearFechaHumana;
    window.etiquetaEstadoReserva = etiquetaEstadoReserva;
    window.etiquetaEstadoPago = etiquetaEstadoPago;
    window.leerCacheCatalogo = leerCacheCatalogo;
    window.invalidarCacheCatalogo = invalidarCacheCatalogo;
    window.cargarCatalogoApi = cargarCatalogoApi;
    window.crearSkeletonsDestino = crearSkeletonsDestino;
    window.controlarCargadorVuelo = controlarCargadorVuelo;
})();
