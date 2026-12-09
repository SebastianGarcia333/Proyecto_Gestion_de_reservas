// Cliente HTTP centralizado (fetch) y manejo de sesion JWT para Pasion Viajera.
(() => {
    const CLAVE_SESION = "pasionViajera_sesion";
    const CATEGORIAS_VALIDAS = ["Playa", "Ciudad", "Montaña", "Naturaleza", "Cultura"];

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
                "No se pudo conectar con la API. Puede estar despertando en Render (tarda hasta un minuto) o sin conexión."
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

    window.CLAVE_SESION_PV = CLAVE_SESION;
    window.CATEGORIAS_PV = CATEGORIAS_VALIDAS;
    window.ErrorApi = ErrorApi;
    window.leerSesion = leerSesion;
    window.leerToken = leerToken;
    window.guardarSesion = guardarSesion;
    window.cerrarSesion = cerrarSesion;
    window.pedirApi = pedirApi;
    window.extraerCategoria = extraerCategoria;
    window.formatearFechaHumana = formatearFechaHumana;
    window.etiquetaEstadoReserva = etiquetaEstadoReserva;
})();
