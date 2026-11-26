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
const descuentoInput = document.getElementById("descuentoRecargo");
const totalNetoTexto = document.getElementById("totalNeto");
const selectPrestamo = document.getElementById("codigoPrestamo");

function totalNeto() {
    const base = parseFloat(montoBaseInput?.value) || 0;
    const extra = parseFloat(descuentoInput?.value) || 0;
    return Math.max(0, base + extra);
}

function calcularTotal() {
    if (totalNetoTexto) {
        totalNetoTexto.textContent = "$ " + totalNeto().toLocaleString("es-CO") + " COP";
    }
}

montoBaseInput?.addEventListener("input", calcularTotal);
descuentoInput?.addEventListener("input", calcularTotal);

async function leerJson(respuesta) {
    const texto = await respuesta.text();
    try {
        return JSON.parse(texto);
    } catch (error) {
        throw new Error("El servidor no devolvió una respuesta válida");
    }
}

async function cargarPrestamos() {
    if (!selectPrestamo) return;
    const respuesta = await fetch("../api/api_prestamos.php");
    if (respuesta.status === 401) {
        window.location.href = "login.html";
        return;
    }
    const resultado = await leerJson(respuesta);
    selectPrestamo.replaceChildren();
    const vacio = document.createElement("option");
    vacio.value = "";
    vacio.textContent = "Seleccione el préstamo";
    vacio.disabled = true;
    vacio.selected = true;
    selectPrestamo.append(vacio);

    if (!respuesta.ok || !resultado.success) {
        vacio.textContent = resultado.mensaje || resultado.message || "No se pudieron cargar los préstamos";
        return;
    }

    (resultado.prestamos || []).forEach((prestamo) => {
        const opcion = document.createElement("option");
        opcion.value = prestamo.idPrestamo;
        opcion.dataset.documento = prestamo.documento;
        opcion.dataset.nombre = `${prestamo.nombres} ${prestamo.apellidos}`;
        opcion.textContent = `#${prestamo.idPrestamo} · ${opcion.dataset.nombre} · ${prestamo.documento}`;
        selectPrestamo.append(opcion);
    });
}

selectPrestamo?.addEventListener("change", () => {
    const opcion = selectPrestamo.selectedOptions[0];
    if (!opcion || !opcion.value) return;
    document.getElementById("documentoAsociado").value = opcion.dataset.documento || "";
    document.getElementById("nombreAsociado").value = opcion.dataset.nombre || "";
});

document.getElementById("formPagos")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const boton = e.target.querySelector('button[type="submit"]');
    const valor = totalNeto();
    if (!selectPrestamo.value || valor <= 0) {
        alert("Seleccione el préstamo e ingrese el valor de la cuota.");
        return;
    }

    boton.disabled = true;
    try {
        const respuesta = await fetch("../api/api_pagos.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                idPrestamo: Number(selectPrestamo.value),
                valorCuota: valor,
                fechaPago: fechaPago.value.slice(0, 10)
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
        document.getElementById("numeroRecibo").value = resultado.idPago;
        alert(resultado.mensaje);
    } catch (error) {
        alert(error.message);
    } finally {
        boton.disabled = false;
    }
});

cargarPrestamos();
