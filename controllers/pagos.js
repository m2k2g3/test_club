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
const selectPagoPrestamo = document.getElementById("codigoPrestamo");

function totalNeto() {
    return Math.max(0, parseFloat(montoBaseInput?.value) || 0);
}

function calcularTotal() {
    if (totalNetoTexto) {
        totalNetoTexto.textContent = "$ " + totalNeto().toLocaleString("es-CO") + " COP";
    }
}

montoBaseInput?.addEventListener("input", calcularTotal);

async function leerJsonPago(respuesta) {
    const texto = await respuesta.text();
    try {
        return JSON.parse(texto);
    } catch (error) {
        throw new Error("El servidor no devolvió una respuesta válida");
    }
}

function formatearCOP(valor) {
    return Number(valor || 0).toLocaleString("es-CO", { style: "currency", currency: "COP" });
}

function mostrarEstadoTabla(cuerpo, columnas, mensaje) {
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
    const pagosPorPrestamo = new Map();
    pagos.forEach((pago) => {
        const idPrestamo = Number(pago.idPrestamo);
        pagosPorPrestamo.set(
            idPrestamo,
            (pagosPorPrestamo.get(idPrestamo) || 0) + (Number(pago.valorCuota) || 0)
        );
    });

    selectPagoPrestamo.replaceChildren();
    const opcionVacia = document.createElement("option");
    opcionVacia.value = "";
    opcionVacia.disabled = true;
    opcionVacia.selected = true;

    if (!prestamos.length) {
        opcionVacia.textContent = "No hay préstamos disponibles";
        selectPagoPrestamo.append(opcionVacia);
        mostrarEstadoTabla(cuerpo, 6, "No hay préstamos registrados.");
        return;
    }

    opcionVacia.textContent = "Seleccione el préstamo";
    selectPagoPrestamo.append(opcionVacia);
    cuerpo.replaceChildren();

    prestamos.forEach((prestamo) => {
        const opcion = document.createElement("option");
        opcion.value = prestamo.idPrestamo;
        opcion.dataset.documento = prestamo.documento;
        opcion.dataset.nombre = `${prestamo.nombres} ${prestamo.apellidos}`;
        opcion.textContent = `#${prestamo.idPrestamo} · ${opcion.dataset.nombre} · ${prestamo.documento}`;
        selectPagoPrestamo.append(opcion);

        const valorPrestamo = Number(prestamo.valorPrestamo) || 0;
        const numeroCuotas = Math.max(1, Number(prestamo.numeroCuotas) || 1);
        const tasaMensual = (Number(prestamo.tasaInteres) || 0) / 100;
        const cuotaEstimada = tasaMensual > 0
            ? valorPrestamo * (tasaMensual * Math.pow(1 + tasaMensual, numeroCuotas)) /
                (Math.pow(1 + tasaMensual, numeroCuotas) - 1)
            : valorPrestamo / numeroCuotas;
        const totalEstimado = Math.round(cuotaEstimada * numeroCuotas);
        const totalAbonado = pagosPorPrestamo.get(Number(prestamo.idPrestamo)) || 0;
        const saldoRestante = Math.max(0, totalEstimado - totalAbonado);
        const fila = document.createElement("tr");

        [
            `#${prestamo.idPrestamo}`,
            formatearCOP(valorPrestamo),
            `${Number(prestamo.tasaInteres) || 0}%`,
            String(prestamo.numeroCuotas),
            formatearCOP(totalAbonado),
            formatearCOP(saldoRestante)
        ].forEach((valor) => {
            const celda = document.createElement("td");
            celda.textContent = valor;
            fila.append(celda);
        });
        cuerpo.append(fila);
    });
}

function mostrarAbonos(pagos) {
    const cuerpo = document.getElementById("tablaAbonos");
    if (!pagos.length) {
        mostrarEstadoTabla(cuerpo, 4, "No hay abonos registrados.");
        return;
    }

    cuerpo.replaceChildren();
    pagos.forEach((pago) => {
        const fila = document.createElement("tr");
        [
            `#${pago.idPago}`,
            `#${pago.idPrestamo}`,
            formatearCOP(pago.valorCuota),
            pago.fechaPago
        ].forEach((valor) => {
            const celda = document.createElement("td");
            celda.textContent = valor ?? "";
            fila.append(celda);
        });
        cuerpo.append(fila);
    });
}

async function consultarApi(url, mensajeError) {
    const respuesta = await fetch(url);
    if (respuesta.status === 401) {
        window.location.href = "login.html";
        return null;
    }

    const resultado = await leerJsonPago(respuesta);
    if (!respuesta.ok || !resultado.success) {
        throw new Error(resultado.mensaje || resultado.message || mensajeError);
    }
    return resultado;
}

async function cargarDatosPagos() {
    const cuerpoPrestamos = document.getElementById("tablaPrestamosResumen");
    const cuerpoAbonos = document.getElementById("tablaAbonos");
    try {
        const [resultadoPrestamos, resultadoPagos] = await Promise.all([
            consultarApi("../api/api_prestamos.php", "No se pudieron cargar los préstamos"),
            consultarApi("../api/api_pagos.php", "No se pudieron cargar los abonos")
        ]);
        if (!resultadoPrestamos || !resultadoPagos) return;

        const prestamos = resultadoPrestamos.prestamos || [];
        const pagos = resultadoPagos.pagos || [];
        mostrarPrestamos(prestamos, pagos);
        mostrarAbonos(pagos);
    } catch (error) {
        mostrarEstadoTabla(cuerpoPrestamos, 6, error.message);
        mostrarEstadoTabla(cuerpoAbonos, 4, error.message);
        selectPagoPrestamo.replaceChildren();
        const opcionError = document.createElement("option");
        opcionError.value = "";
        opcionError.textContent = error.message;
        opcionError.disabled = true;
        opcionError.selected = true;
        selectPagoPrestamo.append(opcionError);
    }
}

window.addEventListener("prestamos:actualizados", cargarDatosPagos);

document.getElementById("formPagos")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const boton = e.target.querySelector('button[type="submit"]');
    const valor = totalNeto();
    if (!selectPagoPrestamo.value || valor <= 0) {
        alert("Seleccione el préstamo e ingrese el valor de la cuota.");
        return;
    }

    boton.disabled = true;
    try {
        const respuesta = await fetch("../api/api_pagos.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                idPrestamo: Number(selectPagoPrestamo.value),
                valorCuota: valor,
                fechaPago: fechaPago.value.slice(0, 10)
            })
        });
        if (respuesta.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const resultado = await leerJsonPago(respuesta);
        if (!respuesta.ok || !resultado.success) {
            throw new Error(resultado.mensaje || resultado.message || "No se pudo registrar la cuota");
        }
        document.getElementById("numeroRecibo").value = resultado.idPago;
        alert(resultado.mensaje);
        await cargarDatosPagos();
    } catch (error) {
        alert(error.message);
    } finally {
        boton.disabled = false;
    }
});

cargarDatosPagos();
calcularTotal();
