// Catalogo conectado al backend via fetch (GET /api/paquetes y GET /api/destinos)
(() => {
    const catalogo = document.getElementById("catalogo");
    if (!catalogo) return;

    const filtros = catalogo.querySelector(".filtros-destinos");
    const botones = filtros.querySelectorAll("[data-filtro]");
    const resultados = document.getElementById("catalogoResultados");
    const vacio = document.getElementById("catalogoVacio");
    const cargadorEl = document.getElementById("cargadorCatalogo");
    const mensajeCargadorEl = document.getElementById("mensajeCargadorCatalogo");
    const errorBox = document.getElementById("catalogoError");
    const errorTexto = document.getElementById("catalogoErrorTexto");
    const btnReintentar = document.getElementById("catalogoReintentar");
    const grid = document.getElementById("destinosGrid");
    const cargadorVuelo = window.controlarCargadorVuelo(cargadorEl, mensajeCargadorEl);
    let categoriaActual = "todos";
    let firmaRenderizada = "";
    let cargandoAhora = false;

    function crearCard(paquete, destino) {
        const categoria = window.extraerCategoria(destino?.descripcion);
        const precio = Number(paquete.precioPorPersona) || 0;
        const duracion = Number(paquete.duracionDias) || 1;
        const cupos = Number(paquete.cuposDisponibles);
        const textoCupos = Number.isFinite(cupos) ? ` · ${cupos} cupos` : "";

        const tarjeta = document.createElement("article");
        tarjeta.className = "destino-card";
        tarjeta.dataset.categoria = categoria;
        tarjeta.dataset.destino = paquete.nombreDestino || paquete.titulo;

        tarjeta.innerHTML = '<img class="destino-img" loading="lazy">' +
            '<div class="destino-cuerpo"><p class="destino-categoria"></p>' +
            '<h2></h2><p class="destino-detalle"></p>' +
            '<p class="destino-precio"><small>Desde</small> <span></span></p>' +
            '<button type="button" class="btn-agregar">Agregar a mi viaje <i data-lucide="plus"></i></button></div>';

        const img = tarjeta.querySelector("img");
        img.src = window.urlImagenDestino(paquete.imagenUrl || destino?.imagenUrl, 400) || "../Img/Paisaje.jpg";
        img.alt = "Imagen de " + (paquete.titulo || paquete.nombreDestino || "destino");
        img.addEventListener("error", () => { img.src = "../Img/Paisaje.jpg"; }, { once: true });

        tarjeta.querySelector(".destino-categoria").textContent = categoria;
        tarjeta.querySelector("h2").textContent = paquete.titulo;
        tarjeta.querySelector(".destino-detalle").textContent =
            `${duracion} ${duracion === 1 ? "día" : "días"}${textoCupos} · ${paquete.descripcion || destino?.ciudad || ""}`;
        tarjeta.querySelector(".destino-precio span").textContent = "$ " + precio.toLocaleString("es-CO");

        const agregar = tarjeta.querySelector(".btn-agregar");
        agregar.dataset.id = String(paquete.id);
        agregar.dataset.paqueteId = String(paquete.id);
        agregar.dataset.nombre = paquete.titulo;
        agregar.dataset.precio = String(precio);
        agregar.dataset.dias = String(duracion);
        return tarjeta;
    }

    function pintarCatalogo(paquetes, destinos) {
        const nuevaFirma = JSON.stringify([paquetes, destinos]);
        if (nuevaFirma === firmaRenderizada && grid.querySelector(".destino-card")) {
            return;
        }
        firmaRenderizada = nuevaFirma;

        const mapaDestinos = new Map();
        if (Array.isArray(destinos)) {
            for (const d of destinos) mapaDestinos.set(d.id, d);
        }

        const fragmento = document.createDocumentFragment();
        for (const p of paquetes) {
            fragmento.append(crearCard(p, mapaDestinos.get(p.destinoId)));
        }
        grid.replaceChildren(fragmento);

        if (window.lucide) lucide.createIcons({ root: grid });
        if (typeof window.refrescarBotonesCarrito === "function") window.refrescarBotonesCarrito();
        filtrar(categoriaActual);
    }

    async function actualizarTarjetas() {
        try {
            const { paquetes, destinos } = await window.cargarCatalogoApi();
            pintarCatalogo(paquetes, destinos);
        } catch {
            // Si la conexión falla al regresar, dejamos visibles los últimos destinos cargados.
        }
    }

    async function cargarDestinosDesdeApi({ ignorarCache = false } = {}) {
        if (errorBox) errorBox.hidden = true;
        vacio.hidden = true;

        const cache = !ignorarCache && typeof window.leerCacheCatalogo === "function"
            ? window.leerCacheCatalogo()
            : null;

        if (cache) {
            cargandoAhora = false;
            cargadorVuelo.ocultar();
            pintarCatalogo(cache.paquetes, cache.destinos);
            await actualizarTarjetas();
            return;
        }

        cargandoAhora = true;
        resultados.textContent = "Cargando destinos...";
        grid.replaceChildren(window.crearSkeletonsDestino(3));
        cargadorVuelo.mostrar();

        try {
            const { paquetes, destinos } = await window.cargarCatalogoApi();
            cargandoAhora = false;
            cargadorVuelo.ocultar();
            pintarCatalogo(paquetes, destinos);
        } catch (error) {
            cargandoAhora = false;
            cargadorVuelo.ocultar();
            grid.replaceChildren();
            resultados.textContent = "Sin conexión";
            if (errorTexto) {
                errorTexto.textContent = error?.message || "No pudimos cargar los destinos en este momento.";
            }
            if (errorBox) errorBox.hidden = false;
            vacio.hidden = true;
        }
    }

    function filtrar(categoria) {
        categoriaActual = categoria;
        botones.forEach((boton) => {
            const seleccionado = boton.dataset.filtro === categoria;
            boton.setAttribute("aria-pressed", String(seleccionado));
            boton.classList.toggle("activo", seleccionado);
        });

        if (cargandoAhora || (errorBox && !errorBox.hidden)) return;

        let cantidad = 0;
        catalogo.querySelectorAll(".destino-card").forEach((tarjeta) => {
            const visible = categoria === "todos" || tarjeta.dataset.categoria === categoria;
            tarjeta.hidden = !visible;
            if (visible) cantidad++;
        });

        const detalle = categoria === "todos" ? "para descubrir" : `de ${categoria.toLowerCase()}`;
        resultados.textContent = `${cantidad} ${cantidad === 1 ? "destino" : "destinos"} ${detalle}`;
        vacio.hidden = cantidad > 0;
    }

    botones.forEach((boton) => {
        boton.addEventListener("click", () => filtrar(boton.dataset.filtro));
    });

    if (btnReintentar) {
        btnReintentar.addEventListener("click", () => cargarDestinosDesdeApi({ ignorarCache: true }));
    }

    const verTodos = document.getElementById("catalogoVerTodos");
    if (verTodos) {
        verTodos.addEventListener("click", () => {
            filtrar("todos");
            botones[0].focus();
        });
    }

    function actualizarAlRegresar() {
        if (document.visibilityState !== "visible" || cargandoAhora) return;
        if (firmaRenderizada && (!errorBox || errorBox.hidden)) {
            actualizarTarjetas();
        } else {
            cargarDestinosDesdeApi({ ignorarCache: true });
        }
    }

    document.addEventListener("visibilitychange", actualizarAlRegresar);
    window.addEventListener("pageshow", (evento) => {
        if (evento.persisted) actualizarAlRegresar();
    });

    filtros.hidden = false;
    cargarDestinosDesdeApi();
})();
