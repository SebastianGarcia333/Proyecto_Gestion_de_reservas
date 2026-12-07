// Catalogo conectado al backend via fetch (GET /api/paquetes y GET /api/destinos)
(() => {
    const catalogo = document.getElementById("catalogo");
    if (!catalogo) return;

    const filtros = catalogo.querySelector(".filtros-destinos");
    const botones = filtros.querySelectorAll("[data-filtro]");
    const resultados = document.getElementById("catalogoResultados");
    const vacio = document.getElementById("catalogoVacio");
    const aviso = document.getElementById("catalogoAviso");
    const grid = document.getElementById("destinosGrid");
    let categoriaActual = "todos";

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
        img.src = paquete.imagenUrl || destino?.imagenUrl || "../Img/Paisaje.jpg";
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

    async function cargarDestinosDesdeApi() {
        aviso.textContent = "Cargando catálogo desde el servidor...";
        aviso.hidden = false;

        try {
            const [paquetes, destinos] = await Promise.all([
                window.pedirApi("/api/paquetes", { conAuth: false }),
                window.pedirApi("/api/destinos", { conAuth: false }).catch(() => [])
            ]);

            if (!Array.isArray(paquetes)) throw new Error("Respuesta inválida del catálogo.");

            const mapaDestinos = new Map();
            if (Array.isArray(destinos)) {
                for (const d of destinos) mapaDestinos.set(d.id, d);
            }

            const fragmento = document.createDocumentFragment();
            for (const p of paquetes) {
                fragmento.append(crearCard(p, mapaDestinos.get(p.destinoId)));
            }
            grid.replaceChildren(fragmento);
            aviso.hidden = true;

            if (window.lucide) lucide.createIcons({ root: grid });
            if (typeof window.refrescarBotonesCarrito === "function") window.refrescarBotonesCarrito();
        } catch (error) {
            aviso.textContent = error?.message || "No se pudo cargar el catálogo desde el servidor.";
            aviso.hidden = false;
        }

        filtrar(categoriaActual);
    }

    function filtrar(categoria) {
        categoriaActual = categoria;
        let cantidad = 0;

        catalogo.querySelectorAll(".destino-card").forEach((tarjeta) => {
            const visible = categoria === "todos" || tarjeta.dataset.categoria === categoria;
            tarjeta.hidden = !visible;
            if (visible) cantidad++;
        });

        botones.forEach((boton) => {
            const seleccionado = boton.dataset.filtro === categoria;
            boton.setAttribute("aria-pressed", String(seleccionado));
            boton.classList.toggle("activo", seleccionado);
        });

        const detalle = categoria === "todos" ? "para descubrir" : `de ${categoria.toLowerCase()}`;
        resultados.textContent = `${cantidad} ${cantidad === 1 ? "destino" : "destinos"} ${detalle}`;
        vacio.hidden = cantidad > 0;
    }

    botones.forEach((boton) => {
        boton.addEventListener("click", () => filtrar(boton.dataset.filtro));
    });

    const verTodos = document.getElementById("catalogoVerTodos");
    if (verTodos) {
        verTodos.addEventListener("click", () => {
            filtrar("todos");
            botones[0].focus();
        });
    }

    filtros.hidden = false;
    cargarDestinosDesdeApi();
})();
