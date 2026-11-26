const hoy = new Date();
const fSolicitud = document.getElementById("fechaSolicitud");
const fPrimeraCuota = document.getElementById("fechaPrimeraCuota");

if (fSolicitud) {
    fSolicitud.value = hoy.toISOString().split("T")[0];
}
if (fPrimeraCuota) {
    const fechaCuota = new Date(hoy);
    fechaCuota.setMonth(fechaCuota.getMonth() + 1);
    fPrimeraCuota.value = fechaCuota.toISOString().split("T")[0];
}

const inputMonto = document.getElementById("montoPrestamo");
const selectPlazo = document.getElementById("plazoMeses");
const inputTasa = document.getElementById("tasaInteres");
const textoCuota = document.getElementById("cuotaMensualSimulada");
const textoIntereses = document.getElementById("totalInteresesSimulados");
const textoTotal = document.getElementById("totalPagarSimulado");

function calcularSimulacion() {
    const monto = parseFloat(inputMonto.value) || 0;
    const plazo = parseInt(selectPlazo.value, 10) || 12;
    const tasaMensual = (parseFloat(inputTasa.value) || 0) / 100;

    if (monto <= 0 || plazo <= 0) {
        textoCuota.textContent = "$ 0 COP";
        textoIntereses.textContent = "$ 0 COP";
        textoTotal.textContent = "$ 0 COP";
        return;
    }

    let cuota = tasaMensual > 0
        ? monto * (tasaMensual * Math.pow(1 + tasaMensual, plazo)) / (Math.pow(1 + tasaMensual, plazo) - 1)
        : monto / plazo;
    const totalPagar = cuota * plazo;

    textoCuota.textContent = "$ " + Math.round(cuota).toLocaleString("es-CO") + " COP";
    textoIntereses.textContent = "$ " + Math.round(totalPagar - monto).toLocaleString("es-CO") + " COP";
    textoTotal.textContent = "$ " + Math.round(totalPagar).toLocaleString("es-CO") + " COP";
}

inputMonto?.addEventListener("input", calcularSimulacion);
selectPlazo?.addEventListener("change", calcularSimulacion);
inputTasa?.addEventListener("input", calcularSimulacion);

async function leerJson(respuesta) {
    const texto = await respuesta.text();
    try {
        return JSON.parse(texto);
    } catch (error) {
        throw new Error("El servidor no devolvió una respuesta válida");
    }
}

document.getElementById("docSolicitante")?.addEventListener("change", async () => {
    const documento = document.getElementById("docSolicitante").value.trim();
    const nombre = document.getElementById("nombreSolicitante");
    if (!documento) return;

    const respuesta = await fetch(`../api/api_prestamos.php?documento=${encodeURIComponent(documento)}`);
    const resultado = await leerJson(respuesta);
    if (!respuesta.ok || !resultado.success) {
        nombre.value = "";
        alert(resultado.mensaje || resultado.message || "No se encontró el asociado");
        return;
    }

    const asociado = resultado.asociado;
    nombre.value = `${asociado.nombres} ${asociado.apellidos}`;
    alert(
        `${nombre.value} tiene ${asociado.prestamosActuales} préstamo(s). ` +
        `Cupo disponible: $ ${Number(asociado.cupoDisponible).toLocaleString("es-CO")}`
    );
});

document.getElementById("formPrestamos")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const boton = e.target.querySelector('button[type="submit"]');
    boton.disabled = true;

    const datos = {
        documento: document.getElementById("docSolicitante").value.trim(),
        valorPrestamo: document.getElementById("montoPrestamo").value,
        tasaInteres: document.getElementById("tasaInteres").value,
        numeroCuotas: document.getElementById("plazoMeses").value,
        fechaPrestamo: document.getElementById("fechaSolicitud").value
    };

    try {
        const respuesta = await fetch("../api/api_prestamos.php", {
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
            throw new Error(resultado.mensaje || resultado.message || "No se pudo registrar el préstamo");
        }
        document.getElementById("codigoCredito").value = resultado.idPrestamo;
        alert(resultado.mensaje);
    } catch (error) {
        alert(error.message);
    } finally {
        boton.disabled = false;
    }
});
