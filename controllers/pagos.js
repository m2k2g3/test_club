const fechaPago = document.getElementById("fechaPago");
if (fechaPago) {
    const now = new Date();
    const mes = String(now.getMonth() + 1).padStart(2, "0");
    const dia = String(now.getDate()).padStart(2, "0");
    const hora = String(now.getHours()).padStart(2, "0");
    const minuto = String(now.getMinutes()).padStart(2, "0");
    fechaPago.value = `${now.getFullYear()}-${mes}-${dia}T${hora}:${minuto}`;
}

const montoBaseInput = document.getElementById("montoBase");
const totalNetoTexto = document.getElementById("totalNeto");
const selectPrestamo = document.getElementById("codigoPrestamo");
const montoActualPrestamo = document.getElementById("montoActualPrestamo");
const modalSolicitudElemento = document.getElementById("modalSolicitudPrestamo");
const modalSolicitudBootstrap = modalSolicitudElemento
    ? new bootstrap.Modal(modalSolicitudElemento)
    : null;
const modalDetalleElemento = document.getElementById("modalDetallePrestamo");
const modalDetalleBootstrap = modalDetalleElemento
    ? new bootstrap.Modal(modalDetalleElemento)
    : null;
const formSolicitud = document.getElementById("formSolicitudPrestamo");
const btnAbonarDetalle = document.getElementById("btnAbonarDetalle");
const esAdminPagos = (localStorage.getItem("rol") || "").toLowerCase() === "admin";
let pagosCargados = [];

modalSolicitudElemento?.addEventListener("hide.bs.modal", () => {
    if (document.activeElement && modalSolicitudElemento.contains(document.activeElement)) {
        document.activeElement.blur();
    }
});

modalDetalleElemento?.addEventListener("hide.bs.modal", () => {
    if (document.activeElement && modalDetalleElemento.contains(document.activeElement)) {
        document.activeElement.blur();
    }
});

function totalNeto() {
    return Math.max(0, parseFloat(montoBaseInput?.value) || 0);
}

function calcularTotal() {
    if (totalNetoTexto) {
        totalNetoTexto.textContent = "$ " + totalNeto().toLocaleString("es-CO") + " COP";
    }
}

montoBaseInput?.addEventListener("input", calcularTotal);

async function leerJson(respuesta) {
    const texto = await respuesta.text();
    try {
        return JSON.parse(texto);
    } catch {
        throw new Error("El servidor no devolvió una respuesta válida");
    }
}

function formatearCOP(valor) {
    return Number(valor || 0).toLocaleString("es-CO", { style: "currency", currency: "COP" });
}

function calcularSaldoRestante(prestamo, totalAbonado) {
    const valorPrestamo = Number(prestamo.valorPrestamo) || 0;
    const numeroCuotas = Math.max(1, Number(prestamo.numeroCuotas) || 1);
    const tasaMensual = (Number(prestamo.tasaInteres) || 0) / 100;
    const cuotaEstimada = tasaMensual > 0
        ? valorPrestamo * (tasaMensual * Math.pow(1 + tasaMensual, numeroCuotas)) /
            (Math.pow(1 + tasaMensual, numeroCuotas) - 1)
        : valorPrestamo / numeroCuotas;
    const totalEstimado = Math.round(cuotaEstimada * numeroCuotas);
    return Math.max(0, totalEstimado - (Number(totalAbonado) || 0));
}

function actualizarMontoActual() {
    if (!montoActualPrestamo || !selectPrestamo) return;
    const opcion = selectPrestamo.selectedOptions[0];
    const saldo = Number(opcion?.dataset.saldo || 0);
    montoActualPrestamo.value = formatearCOP(saldo);
}

function mostrarEstadoTabla(cuerpo, columnas, mensaje) {
    if (!cuerpo) return;
    cuerpo.replaceChildren();
    const fila = document.createElement("tr");
    const celda = document.createElement("td");
    celda.colSpan = columnas;
    celda.className = "cargando-fila";
    celda.textContent = mensaje;
    fila.append(celda);
    cuerpo.append(fila);
}

function mostrarPrestamos(prestamos, pagos) {
    const cuerpo = document.getElementById("tablaPrestamosResumen");
    const btnSolicitar = document.getElementById("btnSolicitarPrestamo");
    const btnAbonoPrincipal = document.getElementById("abrirDialogAbono");
    const pagosPorPrestamo = new Map();
    pagos.forEach((pago) => {
        const idPrestamo = Number(pago.idPrestamo);
        pagosPorPrestamo.set(
            idPrestamo,
            (pagosPorPrestamo.get(idPrestamo) || 0) + (Number(pago.valorCuota) || 0)
        );
    });

    const prestamoSeleccionadoPrevio = selectPrestamo?.value || "";
    const tienePrestamoActivo = prestamos.some((prestamo) => {
        const totalAbonado = pagosPorPrestamo.get(Number(prestamo.idPrestamo)) || 0;
        return calcularSaldoRestante(prestamo, totalAbonado) > 0;
    });

    if (btnSolicitar) {
        btnSolicitar.classList.toggle("d-none", esAdminPagos || tienePrestamoActivo);
    }
    if (btnAbonoPrincipal) {
        btnAbonoPrincipal.classList.toggle("d-none", !tienePrestamoActivo);
    }

    if (selectPrestamo) {
        selectPrestamo.replaceChildren();
        const opcionVacia = document.createElement("option");
        opcionVacia.value = "";
        opcionVacia.disabled = true;
        opcionVacia.selected = !prestamoSeleccionadoPrevio;

        if (!prestamos.length) {
            opcionVacia.textContent = "No hay préstamos disponibles";
            selectPrestamo.append(opcionVacia);
            mostrarEstadoTabla(cuerpo, 7, "No hay préstamos registrados.");
            return;
        }

        opcionVacia.textContent = "Seleccione el préstamo";
        selectPrestamo.append(opcionVacia);
    }

    if (!prestamos.length) {
        mostrarEstadoTabla(cuerpo, 7, "No hay préstamos registrados.");
        return;
    }

    if (cuerpo) cuerpo.replaceChildren();

    prestamos.forEach((prestamo) => {
        const valorPrestamo = Number(prestamo.valorPrestamo) || 0;
        const numeroCuotas = Math.max(1, Number(prestamo.numeroCuotas) || 1);
        const totalAbonado = pagosPorPrestamo.get(Number(prestamo.idPrestamo)) || 0;
        const saldoRestante = calcularSaldoRestante(prestamo, totalAbonado);

        if (selectPrestamo) {
            const opcion = document.createElement("option");
            opcion.value = String(prestamo.idPrestamo);
            opcion.dataset.documento = prestamo.documento ?? "";
            opcion.dataset.nombre = `${prestamo.nombres ?? ""} ${prestamo.apellidos ?? ""}`.trim();
            opcion.dataset.saldo = String(saldoRestante);
            opcion.disabled = saldoRestante <= 0;
            opcion.textContent = `#${prestamo.idPrestamo} · ${opcion.dataset.nombre} · ${opcion.dataset.documento}`;
            if (saldoRestante <= 0) opcion.textContent += " · Pagado";
            if (String(prestamo.idPrestamo) === prestamoSeleccionadoPrevio) {
                opcion.selected = true;
            }
            selectPrestamo.append(opcion);
        }

        if (cuerpo) {
            const fila = document.createElement("tr");
            const valores = [
                `#${prestamo.idPrestamo}`,
                formatearCOP(valorPrestamo),
                `${Number(prestamo.tasaInteres) || 0}%`,
                String(prestamo.numeroCuotas),
                formatearCOP(totalAbonado),
                formatearCOP(saldoRestante)
            ];
            valores.forEach((valor) => {
                const celda = document.createElement("td");
                celda.textContent = valor;
                fila.append(celda);
            });
            const celdaAccion = document.createElement("td");
            const botonDetalle = document.createElement("button");
            botonDetalle.type = "button";
            botonDetalle.className = "btn btn-sm btn-light";
            botonDetalle.innerHTML = '<i class="bi bi-eye"></i> Ver detalles';
            botonDetalle.addEventListener("click", () => abrirDetallePrestamo(prestamo));
            celdaAccion.append(botonDetalle);
            fila.append(celdaAccion);
            cuerpo.append(fila);
        }
    });
}

function abrirDetallePrestamo(prestamo) {
    const pagosPrestamo = pagosCargados.filter(
        (pago) => Number(pago.idPrestamo) === Number(prestamo.idPrestamo)
    );
    const totalAbonado = pagosPrestamo.reduce(
        (total, pago) => total + (Number(pago.valorCuota) || 0),
        0
    );
    const valorPrestamo = Number(prestamo.valorPrestamo) || 0;
    const saldoRestante = calcularSaldoRestante(prestamo, totalAbonado);

    document.getElementById("detalleCodigoPrestamo").textContent = `#${prestamo.idPrestamo}`;
    document.getElementById("detalleValorPrestamo").textContent = formatearCOP(valorPrestamo);
    document.getElementById("detalleTasa").textContent =
        `${Number(prestamo.tasaInteres) || 0}%`;
    document.getElementById("detalleCuotas").textContent = String(prestamo.numeroCuotas);
    document.getElementById("detalleFecha").textContent = prestamo.fechaPrestamo ?? "";
    document.getElementById("detalleTotalAbonado").textContent = formatearCOP(totalAbonado);
    document.getElementById("detalleSaldo").textContent = formatearCOP(saldoRestante);
    if (btnAbonarDetalle) {
        btnAbonarDetalle.dataset.idPrestamo = String(prestamo.idPrestamo);
        btnAbonarDetalle.classList.toggle("d-none", saldoRestante <= 0);
    }

    const cuerpo = document.getElementById("tablaDetalleAbonos");
    if (!pagosPrestamo.length) {
        mostrarEstadoTabla(cuerpo, 3, "Este préstamo no tiene abonos registrados.");
    } else {
        cuerpo.replaceChildren();
        pagosPrestamo.forEach((pago) => {
            const fila = document.createElement("tr");
            [`#${pago.idPago}`, formatearCOP(pago.valorCuota), pago.fechaPago].forEach((valor) => {
                const celda = document.createElement("td");
                celda.textContent = valor ?? "";
                fila.append(celda);
            });
            cuerpo.append(fila);
        });
    }

    modalDetalleBootstrap?.show();
}

btnAbonarDetalle?.addEventListener("click", () => {
    const idPrestamo = btnAbonarDetalle.dataset.idPrestamo;
    if (!idPrestamo) return;

    if (selectPrestamo) selectPrestamo.value = idPrestamo;
    actualizarMontoActual();

    const dialogAbono = document.getElementById("dialogAbono");
    const abrirDialogAbono = () => {
        if (dialogAbono && !dialogAbono.open) dialogAbono.showModal();
    };

    if (modalDetalleElemento?.classList.contains("show")) {
        modalDetalleElemento.addEventListener("hidden.bs.modal", abrirDialogAbono, { once: true });
        modalDetalleBootstrap?.hide();
    } else {
        abrirDialogAbono();
    }
});

function mostrarSolicitudes(solicitudes) {
    const cuerpo = document.getElementById("tablaSolicitudes");
    const encabezadoAccion = document.getElementById("encabezadoSolicitudAccion");
    if (!cuerpo) return;
    encabezadoAccion?.classList.toggle("d-none", !esAdminPagos);
    if (!solicitudes.length) {
        mostrarEstadoTabla(cuerpo, esAdminPagos ? 8 : 7, "No hay solicitudes de préstamo.");
        return;
    }

    cuerpo.replaceChildren();
    solicitudes.forEach((solicitud) => {
        const fila = document.createElement("tr");
        const valores = [
            `#${solicitud.idSolicitud}`,
            `${solicitud.nombres ?? ""} ${solicitud.apellidos ?? ""}`.trim(),
            formatearCOP(solicitud.valorSolicitado),
            String(solicitud.numeroCuotas),
            solicitud.fechaSolicitud,
            solicitud.mensaje,
            normalizarEstadoSolicitud(solicitud.estado)
        ];
        valores.forEach((valor) => {
            const celda = document.createElement("td");
            celda.textContent = valor ?? "";
            fila.append(celda);
        });

        if (esAdminPagos && String(solicitud.estado || "pendiente").toLowerCase() === "pendiente") {
            const celdaAccion = document.createElement("td");
            const botonUsar = document.createElement("button");
            botonUsar.type = "button";
            botonUsar.className = "btn btn-sm btn-light me-2";
            botonUsar.textContent = "Usar solicitud";
            botonUsar.addEventListener("click", () => {
                window.dispatchEvent(new CustomEvent("solicitud:seleccionada", {
                    detail: solicitud
                }));
            });
            celdaAccion.append(botonUsar);

            const botonDenegar = document.createElement("button");
            botonDenegar.type = "button";
            botonDenegar.className = "btn btn-sm btn-danger";
            botonDenegar.textContent = "Denegar";
            botonDenegar.addEventListener("click", () => denegarSolicitud(solicitud.idSolicitud));
            celdaAccion.append(botonDenegar);
            fila.append(celdaAccion);
        }
        cuerpo.append(fila);
    });
}

function normalizarEstadoSolicitud(estado) {
    const estados = {
        pendiente: "Pendiente",
        denegada: "Denegada",
        aprobada: "Aprobada"
    };
    return estados[String(estado || "").toLowerCase()] || estado || "Pendiente";
}

async function denegarSolicitud(idSolicitud) {
    if (!confirm("¿Denegar esta solicitud?")) return;

    try {
        const respuesta = await fetch("../api/api_solicitudes_prestamos.php", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idSolicitud })
        });
        if (respuesta.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const resultado = await leerJson(respuesta);
        if (!respuesta.ok || !resultado.success) {
            throw new Error(resultado.mensaje || resultado.message || "No se pudo denegar la solicitud");
        }
        alert(resultado.mensaje || "Solicitud denegada.");
        await cargarDatosPagos();
    } catch (error) {
        alert(error.message);
    }
}

async function consultarApi(url, mensajeError) {
    const respuesta = await fetch(url);
    if (respuesta.status === 401) {
        window.location.href = "login.html";
        return null;
    }

    const resultado = await leerJson(respuesta);
    if (!respuesta.ok || !resultado.success) {
        throw new Error(resultado.mensaje || resultado.message || mensajeError);
    }
    return resultado;
}

async function cargarDatosPagos() {
    const cuerpoPrestamos = document.getElementById("tablaPrestamosResumen");
    try {
        const [resultadoPrestamos, resultadoPagos, resultadoSolicitudes] = await Promise.all([
            consultarApi("../api/api_prestamos.php", "No se pudieron cargar los préstamos"),
            consultarApi("../api/api_pagos.php", "No se pudieron cargar los abonos"),
            consultarApi("../api/api_solicitudes_prestamos.php", "No se pudieron cargar las solicitudes")
        ]);
        if (!resultadoPrestamos || !resultadoPagos || !resultadoSolicitudes) return;

        const prestamos = resultadoPrestamos.prestamos || [];
        const pagos = resultadoPagos.pagos || [];
        const solicitudes = resultadoSolicitudes.solicitudes || [];
        pagosCargados = pagos;
        mostrarPrestamos(prestamos, pagos);
        mostrarSolicitudes(solicitudes);

        const idDetalle = Number(new URLSearchParams(window.location.search).get("detalle"));
        const prestamoDetalle = prestamos.find(
            (prestamo) => Number(prestamo.idPrestamo) === idDetalle
        );
        if (prestamoDetalle) abrirDetallePrestamo(prestamoDetalle);
    } catch (error) {
        mostrarEstadoTabla(cuerpoPrestamos, 7, error.message);
        mostrarEstadoTabla(
            document.getElementById("tablaSolicitudes"),
            esAdminPagos ? 8 : 7,
            error.message
        );
        if (selectPrestamo) {
            selectPrestamo.replaceChildren();
            const opcionError = document.createElement("option");
            opcionError.value = "";
            opcionError.textContent = error.message;
            opcionError.disabled = true;
            opcionError.selected = true;
            selectPrestamo.append(opcionError);
        }
    }
}

document.getElementById("formPagos")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const boton = e.target.querySelector('button[type="submit"]');
    const valor = totalNeto();
    const fechaFormateada = fechaPago?.value ? fechaPago.value.slice(0, 10) : "";

    if (!selectPrestamo?.value || valor <= 0 || !fechaFormateada) {
        alert("Seleccione el préstamo, la fecha y el valor de la cuota.");
        return;
    }

    if (boton) boton.disabled = true;
    try {
        const respuesta = await fetch("../api/api_pagos.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                idPrestamo: Number(selectPrestamo.value),
                valorCuota: valor,
                fechaPago: fechaFormateada
            })
        });
        if (respuesta.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const resultado = await leerJson(respuesta);
        if (!respuesta.ok || !resultado.success) {
            throw new Error(resultado.mensaje || resultado.message || "No se pudo registrar la cuota");
        }
        alert(resultado.mensaje);
        const idPrestamo = Number(selectPrestamo.value);
        window.location.href = `prestamos.html?detalle=${encodeURIComponent(idPrestamo)}`;
    } catch (error) {
        alert(error.message);
    } finally {
        if (boton) boton.disabled = false;
    }
});

document.getElementById("btnSolicitarPrestamo")?.addEventListener("click", () => {
    modalSolicitudBootstrap?.show();
});

formSolicitud?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const boton = e.target.querySelector('button[type="submit"]');
    const mensajeEstado = document.getElementById("mensajeSolicitud");
    const datos = Object.fromEntries(new FormData(formSolicitud).entries());
    datos.valorSolicitado = Number(datos.valorSolicitado);
    datos.numeroCuotas = Number(datos.numeroCuotas);

    if (boton) boton.disabled = true;
    if (mensajeEstado) {
        mensajeEstado.textContent = "Enviando solicitud...";
        mensajeEstado.style.color = "#ffffff";
    }

    try {
        const respuesta = await fetch("../api/api_solicitudes_prestamos.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(datos)
        });
        if (respuesta.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const resultado = await leerJson(respuesta);
        if (!respuesta.ok || !resultado.success) {
            throw new Error(resultado.mensaje || resultado.message || "No se pudo enviar la solicitud");
        }

        formSolicitud.reset();
        modalSolicitudBootstrap?.hide();
        alert(resultado.mensaje || "Solicitud enviada al administrador.");
        await cargarDatosPagos();
    } catch (error) {
        if (mensajeEstado) {
            mensajeEstado.textContent = error.message;
            mensajeEstado.style.color = "#ff6b6b";
        }
    } finally {
        if (boton) boton.disabled = false;
    }
});

cargarDatosPagos();
calcularTotal();
selectPrestamo?.addEventListener("change", actualizarMontoActual);
window.addEventListener("prestamos:actualizados", cargarDatosPagos);