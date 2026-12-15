const formPerfil = document.getElementById("formPerfil");
const mensajePerfil = document.getElementById("mensajePerfil");
const botonGuardar = document.getElementById("btnGuardarPerfil");

async function leerRespuesta(respuesta) {
    const texto = await respuesta.text();
    try {
        return JSON.parse(texto);
    } catch {
        throw new Error("El servidor no devolvió una respuesta válida");
    }
}

function establecerMensaje(texto, esError = false) {
    if (!mensajePerfil) return;
    mensajePerfil.textContent = texto;
    mensajePerfil.style.color = esError ? "#ff6b6b" : "#4eff9d";
}

function cargarFormulario(perfil) {
    const campos = [
        "documento",
        "nombres",
        "apellidos",
        "fechaNacimiento",
        "genero",
        "direccionResidencia",
        "ciudad",
        "telefono",
        "email"
    ];

    campos.forEach((campo) => {
        const input = formPerfil?.elements.namedItem(campo);
        if (input) input.value = perfil[campo] ?? "";
    });

    const confirmarEmail = formPerfil?.elements.namedItem("email-confirmar");
    if (confirmarEmail) confirmarEmail.value = perfil.email ?? "";

    const clave = formPerfil?.elements.namedItem("clave");
    const confirmarClave = formPerfil?.elements.namedItem("clave-confirmar");
    if (clave) clave.value = "";
    if (confirmarClave) confirmarClave.value = "";

    const perfilRol = document.getElementById("perfilRol");
    if (perfilRol) perfilRol.textContent = perfil.rol || "asociado";
}

async function cargarPerfil() {
    try {
        const respuesta = await fetch("../api/api_perfil.php");
        if (respuesta.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const resultado = await leerRespuesta(respuesta);
        if (!respuesta.ok || !resultado.success) {
            throw new Error(resultado.mensaje || resultado.message || "No se pudo cargar el perfil");
        }
        cargarFormulario(resultado.perfil);
    } catch (error) {
        establecerMensaje(error.message, true);
    }
}

formPerfil?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const datos = Object.fromEntries(new FormData(formPerfil).entries());
    const email = String(datos.email || "").trim();
    const confirmarEmail = String(datos["email-confirmar"] || "").trim();
    const clave = String(datos.clave || "");
    const confirmarClave = String(datos["clave-confirmar"] || "");

    if (email !== confirmarEmail) {
        establecerMensaje("Los correos electrónicos no coinciden.", true);
        return;
    }

    const falloClave = validarClaveRegistro(clave, confirmarClave, false);
    if (falloClave) {
        establecerMensaje(falloClave, true);
        return;
    }

    if (botonGuardar) botonGuardar.disabled = true;
    establecerMensaje("Guardando cambios...");

    try {
        const respuesta = await fetch("../api/api_perfil.php", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(datos)
        });
        if (respuesta.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const resultado = await leerRespuesta(respuesta);
        if (!respuesta.ok || !resultado.success) {
            throw new Error(resultado.mensaje || resultado.message || "No se pudo actualizar el perfil");
        }

        cargarFormulario(resultado.perfil);
        localStorage.setItem("email", resultado.perfil.email);
        localStorage.setItem(
            "nombre",
            `${resultado.perfil.nombres} ${resultado.perfil.apellidos}`.trim()
        );
        establecerMensaje(resultado.mensaje || "Perfil actualizado correctamente.");
    } catch (error) {
        establecerMensaje(error.message, true);
    } finally {
        if (botonGuardar) botonGuardar.disabled = false;
    }
});

cargarPerfil();
