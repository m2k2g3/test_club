const API_URL = "../api/api_prestamos.php";
const dialogPrestamo = document.getElementById("dialogPrestamo");
const form = document.getElementById("formPrestamoDialog");
const inputBuscar = document.getElementById("buscarAsociado");
const mensajeBusqueda = document.getElementById("mensajeBusquedaAsociado");
const inputValor = document.getElementById("valorPrestamo");
const inputTasa = document.getElementById("tasaInteres");
const inputCuotas = document.getElementById("numeroCuotas");
const inputFecha = document.getElementById("fechaPrestamo");
const esAdmin = (localStorage.getItem("rol") || "").toLowerCase() === "admin";

if (!esAdmin) {
    document.getElementById("btnAbrirDialogPrestamo")?.classList.add("d-none");
}

let documentoAsociado = "";
let idSolicitudSeleccionada = null;
let temporizadorBusqueda;

async function leerJson(respuesta) {
    const texto = await respuesta.text();
    try {
        return JSON.parse(texto);
    } catch {
        throw new Error("El servidor no devolvió una respuesta válida");
    }
}

function establecerFechaHoy() {
    const hoy = new Date();
    hoy.setMinutes(hoy.getMinutes() - hoy.getTimezoneOffset());
    inputFecha.value = hoy.toISOString().split("T")[0];
}

async function consultarPorIdentificador(identificador) {
    const limpio = identificador.trim();
    documentoAsociado = "";
    idSolicitudSeleccionada = null;
    if (!limpio) {
        if (mensajeBusqueda) mensajeBusqueda.textContent = "";
        return false;
    }
    if (!/^\d{5,15}$/.test(limpio) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio)) {
        if (mensajeBusqueda) mensajeBusqueda.textContent = "Ingrese una cédula o correo válido.";
        return false;
    }

    try {
        const resp = await fetch(`${API_URL}?identificador=${encodeURIComponent(limpio)}`);
        if (resp.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const data = await leerJson(resp);
        if (!resp.ok || !data.success || !data.asociado) {
            throw new Error(data.mensaje || data.message || "No se encontró el asociado");
        }

        documentoAsociado = String(data.asociado.documento);
        const cupo = Number(data.asociado.cupoDisponible || 0).toLocaleString("es-CO");
        if (mensajeBusqueda) {
            mensajeBusqueda.textContent =
                `${data.asociado.nombres} ${data.asociado.apellidos} · ` +
                `${data.asociado.prestamosActuales} préstamo(s) activo(s) · Cupo: $ ${cupo}`;
        }
        return true;
    } catch (err) {
        if (mensajeBusqueda) mensajeBusqueda.textContent = err.message;
        return false;
    }
}

async function abrirDialog() {
    establecerFechaHoy();
    documentoAsociado = "";
    if (inputBuscar) inputBuscar.value = "";
    if (mensajeBusqueda) mensajeBusqueda.textContent = "";
    dialogPrestamo.showModal();
}

document.getElementById("btnAbrirDialogPrestamo")?.addEventListener("click", abrirDialog);
document.getElementById("btnCerrarDialog")?.addEventListener("click", () => dialogPrestamo.close());
document.getElementById("btnCancelarDialog")?.addEventListener("click", () => dialogPrestamo.close());

dialogPrestamo?.addEventListener("click", (e) => {
    if (e.target === dialogPrestamo) dialogPrestamo.close();
});

inputBuscar?.addEventListener("input", (e) => {
    clearTimeout(temporizadorBusqueda);
    documentoAsociado = "";
    temporizadorBusqueda = setTimeout(
        () => consultarPorIdentificador(e.target.value),
        500
    );
});

inputBuscar?.addEventListener("change", (e) => {
    clearTimeout(temporizadorBusqueda);
    consultarPorIdentificador(e.target.value);
});

form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!documentoAsociado) {
        clearTimeout(temporizadorBusqueda);
        const encontrado = await consultarPorIdentificador(inputBuscar.value);
        if (!encontrado) {
            alert("Busque y seleccione un asociado válido.");
            return;
        }
    }

    const boton = document.getElementById("btnGuardarPrestamo");
    if (boton) boton.disabled = true;

    const payload = {
        documento: documentoAsociado,
        valorPrestamo: inputValor.value,
        tasaInteres: inputTasa.value,
        numeroCuotas: inputCuotas.value,
        fechaPrestamo: inputFecha.value
    };
    if (idSolicitudSeleccionada !== null) {
        payload.idSolicitud = idSolicitudSeleccionada;
    }

    try {
        const resp = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        if (resp.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const data = await leerJson(resp);
        if (!resp.ok || !data.success) {
            throw new Error(data.mensaje || data.message || "No se pudo registrar el préstamo");
        }
        alert(data.mensaje || `Préstamo registrado con el código ${data.idPrestamo}.`);
        window.dispatchEvent(new Event("prestamos:actualizados"));
        dialogPrestamo.close();
    } catch (err) {
        alert(err.message);
    } finally {
        if (boton) boton.disabled = false;
    }
    });

window.addEventListener("solicitud:seleccionada", async (event) => {
    const solicitud = event.detail;
    await abrirDialog();
    idSolicitudSeleccionada = Number(solicitud.idSolicitud);
    inputBuscar.value = solicitud.documento;
    inputValor.value = solicitud.valorSolicitado;
    inputCuotas.value = solicitud.numeroCuotas;
    await consultarPorIdentificador(solicitud.documento);
});