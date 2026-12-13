// ============================================================
// PASIÓN VIAJERA — Lógica de la página de inicio (JS/inicio.js)
// Buscador de viajes y carga dinámica de destinos desde la API (GET /api/paquetes).
// ============================================================

const menuToggles = document.querySelectorAll(".filtroCatalogo-opcion[aria-controls]");
const destinoValor = document.getElementById("destinoValor");
const destinoMenu = document.getElementById("destinoMenu");
const fechaValor = document.getElementById("fechaValor");
const fechaViaje = document.getElementById("fechaViaje");
const fechaRegreso = document.getElementById("fechaRegreso");
const viajerosValor = document.getElementById("viajerosValor");
const adultosCantidad = document.getElementById("adultosCantidad");
const ninosCantidad = document.getElementById("ninosCantidad");
const viajerosAviso = document.getElementById("viajerosAviso");
const adultosMenos = document.querySelector('[data-contador="adultos"][data-cambio="-1"]');
const ninosMenos = document.querySelector('[data-contador="ninos"][data-cambio="-1"]');
const aumentarControles = document.querySelectorAll('.filtroCatalogo-control[data-cambio="1"]');

const botonBuscar = document.getElementById("botonBuscar");
const seccionDestinos = document.getElementById("destinos");
const destinosGrid = document.getElementById("destinosGrid");
const cargadorInicioEl = document.getElementById("cargadorInicio");
const mensajeCargadorInicioEl = document.getElementById("mensajeCargadorInicio");
const inicioError = document.getElementById("inicioError");
const inicioErrorTexto = document.getElementById("inicioErrorTexto");
const inicioReintentar = document.getElementById("inicioReintentar");
const mensajeFiltro = document.getElementById("destinosFiltro");
const textoMensajeFiltro = document.getElementById("destinosFiltroTexto");
const botonLimpiarFiltro = document.getElementById("destinosFiltroLimpiar");
const cargadorInicio = typeof window.controlarCargadorVuelo === "function"
    ? window.controlarCargadorVuelo(cargadorInicioEl, mensajeCargadorInicioEl)
    : { mostrar() {}, ocultar() {} };
let firmaDestacados = "";

let adultos = 1;
let ninos = 0;
let destinoElegido = "";
const maximoViajeros = 9;

function cerrarMenus() {
    menuToggles.forEach((toggle) => {
        const menu = document.getElementById(toggle.getAttribute("aria-controls"));
        toggle.setAttribute("aria-expanded", "false");
        if (menu) menu.hidden = true;
    });
}

menuToggles.forEach((toggle) => {
    toggle.addEventListener("click", () => {
        const menu = document.getElementById(toggle.getAttribute("aria-controls"));
        if (!menu) return;
        const abrir = menu.hidden;
        cerrarMenus();
        menu.hidden = !abrir;
        toggle.setAttribute("aria-expanded", String(abrir));
    });
});

document.addEventListener("click", (event) => {
    if (event.target instanceof Element && !event.target.closest(".filtroCatalogo-campo")) {
        cerrarMenus();
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") cerrarMenus();
});

// Delegacion para las opciones del buscador de destinos (dinamicas desde la API)
if (destinoMenu) {
    destinoMenu.addEventListener("click", (event) => {
        const opcion = event.target.closest(".filtroCatalogo-destino");
        if (!opcion) return;
        destinoElegido = opcion.dataset.destino || "";
        if (destinoValor) {
            destinoValor.textContent = opcion.querySelector("span").textContent;
        }
        cerrarMenus();
    });
}

function formatearFecha(valor) {
    const [year, month, day] = valor.split("-").map(Number);
    return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short" }).format(new Date(year, month - 1, day));
}

function actualizarTextoFechas() {
    if (!fechaValor || !fechaViaje.value) return;
    fechaValor.textContent = fechaRegreso.value
        ? `${formatearFecha(fechaViaje.value)} – ${formatearFecha(fechaRegreso.value)}`
        : formatearFecha(fechaViaje.value);
}

if (fechaViaje instanceof HTMLInputElement && fechaRegreso instanceof HTMLInputElement) {
    const hoy = new Date();
    const hoyTexto = new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    fechaViaje.min = hoyTexto;
    fechaRegreso.min = hoyTexto;

    fechaViaje.addEventListener("change", () => {
        fechaRegreso.min = fechaViaje.value || hoyTexto;
        if (fechaRegreso.value && fechaRegreso.value < fechaViaje.value) {
            fechaRegreso.value = "";
        }
        actualizarTextoFechas();
    });

    fechaRegreso.addEventListener("change", () => {
        actualizarTextoFechas();
        if (fechaViaje.value && fechaRegreso.value) cerrarMenus();
    });
}

function actualizarViajeros() {
    const total = adultos + ninos;
    if (adultosCantidad) adultosCantidad.textContent = String(adultos);
    if (ninosCantidad) ninosCantidad.textContent = String(ninos);
    if (viajerosValor) {
        const detalleNinos = ninos > 0 ? `, ${ninos} ${ninos === 1 ? "niño" : "niños"}` : "";
        viajerosValor.textContent = `${total} ${total === 1 ? "viajero" : "viajeros"}${detalleNinos}`;
    }
    if (adultosMenos instanceof HTMLButtonElement) adultosMenos.disabled = adultos === 1;
    if (ninosMenos instanceof HTMLButtonElement) ninosMenos.disabled = ninos === 0;
    aumentarControles.forEach((control) => {
        if (control instanceof HTMLButtonElement) control.disabled = total >= maximoViajeros;
    });
    if (viajerosAviso) viajerosAviso.hidden = total !== maximoViajeros;
}

document.querySelectorAll(".filtroCatalogo-control").forEach((control) => {
    control.addEventListener("click", () => {
        const cambio = Number(control.dataset.cambio);
        const total = adultos + ninos;
        if (total + cambio > maximoViajeros) return;

        if (control.dataset.contador === "adultos" && adultos + cambio >= 1) {
            adultos += cambio;
        } else if (control.dataset.contador === "ninos" && ninos + cambio >= 0) {
            ninos += cambio;
        }
        actualizarViajeros();
    });
});

function mostrarDestinos(destino) {
    const tarjetas = document.querySelectorAll("#destinosGrid .destino-card");
    let cantidadVisible = 0;

    tarjetas.forEach((tarjeta) => {
        const coincide = !destino || tarjeta.dataset.destino === destino;
        tarjeta.hidden = !coincide;
        if (coincide) cantidadVisible++;
    });

    if (mensajeFiltro && textoMensajeFiltro) {
        mensajeFiltro.hidden = !destino;
        textoMensajeFiltro.textContent = destino
            ? `Mostrando ${cantidadVisible} ${cantidadVisible === 1 ? "resultado" : "resultados"} para ${destino}`
            : "";
    }
}

function crearTarjetaInicio(paquete, destino) {
    const categoria = window.extraerCategoria(destino?.descripcion);
    const precio = Number(paquete.precioPorPersona) || 0;
    const duracion = Number(paquete.duracionDias) || 1;

    const tarjeta = document.createElement("article");
    tarjeta.className = "destino-card";
    tarjeta.dataset.destino = paquete.nombreDestino || paquete.titulo;
    tarjeta.innerHTML =
        '<img class="destino-img" loading="lazy">' +
        '<div class="destino-cuerpo"><p class="destino-categoria"></p>' +
        '<h3></h3><p class="destino-detalle"></p>' +
        '<p class="destino-precio"><small>Desde</small> <span></span></p>' +
        '<button type="button" class="btn-agregar">Agregar a mi viaje <i data-lucide="plus"></i></button></div>';

    const img = tarjeta.querySelector("img");
    img.src = window.urlImagenDestino(paquete.imagenUrl || destino?.imagenUrl, 400) || "Img/Paisaje.jpg";
    img.alt = "Imagen de " + (paquete.titulo || paquete.nombreDestino || "destino");
    img.addEventListener("error", () => { img.src = "Img/Paisaje.jpg"; }, { once: true });

    tarjeta.querySelector(".destino-categoria").textContent = categoria;
    tarjeta.querySelector("h3").textContent = paquete.titulo;
    tarjeta.querySelector(".destino-detalle").textContent =
        `${duracion} ${duracion === 1 ? "día" : "días"} · ${paquete.descripcion || ""}`;
    tarjeta.querySelector(".destino-precio span").textContent = "$ " + precio.toLocaleString("es-CO");

    const agregar = tarjeta.querySelector(".btn-agregar");
    agregar.dataset.id = String(paquete.id);
    agregar.dataset.paqueteId = String(paquete.id);
    agregar.dataset.nombre = paquete.titulo;
    agregar.dataset.precio = String(precio);
    agregar.dataset.dias = String(duracion);
    return tarjeta;
}

function pintarDestinosDestacados(paquetes, destinos) {
    if (!Array.isArray(paquetes) || paquetes.length === 0) return;

    const destacados = paquetes.slice(0, 4);
    const nuevaFirma = JSON.stringify([destacados, destinos]);
    if (nuevaFirma === firmaDestacados && destinosGrid.querySelector(".destino-card")) {
        return;
    }
    firmaDestacados = nuevaFirma;

    const mapaDestinos = new Map();
    if (Array.isArray(destinos)) {
        for (const d of destinos) mapaDestinos.set(d.id, d);
    }

    const fragCards = document.createDocumentFragment();
    const fragOpciones = document.createDocumentFragment();

    for (const p of destacados) {
        const dest = mapaDestinos.get(p.destinoId);
        fragCards.append(crearTarjetaInicio(p, dest));

        const btn = document.createElement("button");
        btn.className = "filtroCatalogo-destino";
        btn.type = "button";
        btn.dataset.destino = p.nombreDestino || p.titulo;
        btn.innerHTML = '<img alt="" width="68" height="52" loading="lazy"><span></span>';
        const img = btn.querySelector("img");
        img.src = window.urlImagenDestino(p.imagenUrl || dest?.imagenUrl, 68) || "Img/Paisaje.jpg";
        img.addEventListener("error", () => { img.src = "Img/Paisaje.jpg"; }, { once: true });
        btn.querySelector("span").textContent = p.titulo;
        fragOpciones.append(btn);
    }

    destinosGrid.replaceChildren(fragCards);
    if (destinoMenu) destinoMenu.replaceChildren(fragOpciones);
    if (window.lucide) lucide.createIcons({ root: destinosGrid });
    if (typeof window.refrescarBotonesCarrito === "function") window.refrescarBotonesCarrito();
    if (destinoElegido) mostrarDestinos(destinoElegido);
}

async function cargarDestinosDestacados({ ignorarCache = false } = {}) {
    if (!destinosGrid || typeof window.cargarCatalogoApi !== "function") return;
    if (inicioError) inicioError.hidden = true;

    const cache = !ignorarCache && typeof window.leerCacheCatalogo === "function"
        ? window.leerCacheCatalogo()
        : null;

    if (cache) {
        cargadorInicio.ocultar();
        pintarDestinosDestacados(cache.paquetes, cache.destinos);
        window.cargarCatalogoApi()
            .then((datos) => pintarDestinosDestacados(datos.paquetes, datos.destinos))
            .catch(() => {});
        return;
    }

    destinosGrid.replaceChildren(window.crearSkeletonsDestino(4));
    cargadorInicio.mostrar();

    try {
        const { paquetes, destinos } = await window.cargarCatalogoApi();
        cargadorInicio.ocultar();
        pintarDestinosDestacados(paquetes, destinos);
    } catch (error) {
        cargadorInicio.ocultar();
        destinosGrid.replaceChildren();
        if (inicioErrorTexto) {
            inicioErrorTexto.textContent = error?.message || "No pudimos cargar los destinos en este momento.";
        }
        if (inicioError) inicioError.hidden = false;
    }
}

if (inicioReintentar) {
    inicioReintentar.addEventListener("click", () => cargarDestinosDestacados({ ignorarCache: true }));
}

if (botonBuscar) {
    botonBuscar.addEventListener("click", () => {
        cerrarMenus();
        mostrarDestinos(destinoElegido);
        if (seccionDestinos) {
            const reducirMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            seccionDestinos.scrollIntoView({ behavior: reducirMovimiento ? "instant" : "smooth", block: "start" });
        }
    });
}

if (botonLimpiarFiltro) {
    botonLimpiarFiltro.addEventListener("click", () => {
        destinoElegido = "";
        if (destinoValor) destinoValor.textContent = "Elige tu destino";
        mostrarDestinos("");
    });
}

actualizarViajeros();
cargarDestinosDestacados();

const videoPortada = document.querySelector(".hero-section video");
const panelViaje = document.getElementById("panelViaje");

if (videoPortada && panelViaje) {
    let pausadoPorPanel = false;

    panelViaje.addEventListener("show.bs.offcanvas", () => {
        if (!videoPortada.paused) {
            videoPortada.pause();
            pausadoPorPanel = true;
        }
    });

    panelViaje.addEventListener("hidden.bs.offcanvas", () => {
        if (pausadoPorPanel) {
            pausadoPorPanel = false;
            videoPortada.play().catch(() => {});
        }
    });
}
