document.querySelectorAll("[data-registro]").forEach((form) => {
    form.addEventListener("submit", async function (event) {
        event.preventDefault();

        const btnGuardar = form.querySelector("button[type='submit']");
        const mensajeP = form.querySelector("[role='status']");

        const clave = form.querySelector("[name='clave']").value;
        const claveConfirmar = form.querySelector("[name='clave-confirmar']").value;

        const fallo = validarClaveRegistro(clave, claveConfirmar);
        if (fallo) {
            if (mensajeP) {
                mensajeP.textContent = fallo;
                mensajeP.dataset.tipo = "error";
                mensajeP.style.color = "#ff6b6b";
                mensajeP.style.fontWeight = "bold";
                mensajeP.style.textAlign = "center";
                mensajeP.style.marginTop = "12px";
            }
            return;
        }

        const asociado = Object.fromEntries(new FormData(form).entries());
        delete asociado['clave-confirmar'];

        if (btnGuardar) btnGuardar.disabled = true;

        if (mensajeP) {
            mensajeP.textContent = "Registrando asociado...";
            mensajeP.dataset.tipo = "info";
            mensajeP.style.color = "#ffffff";
        }

        try {
            const urlDestino = form.action || "../api/api_registro.php";
            const response = await fetch(urlDestino, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(asociado)
            });

            const resultado = await response.json();

            if (mensajeP) {
                mensajeP.textContent = resultado.mensaje || resultado.message || "Operación procesada.";
                mensajeP.style.textAlign = "center";
                mensajeP.style.marginTop = "12px";
                mensajeP.style.fontWeight = "bold";
            }

            if (resultado.success || resultado.ok) {
                if (mensajeP) {
                    mensajeP.dataset.tipo = "exito";
                    mensajeP.style.color = "#4eff9d";
                }

                form.reset();

                if (form.dataset.modoModal === "true") {
                    const modal = form.closest(".modal");
                    const instancia = modal && window.bootstrap
                        ? bootstrap.Modal.getInstance(modal)
                        : null;
                    instancia?.hide();
                    form.dispatchEvent(new CustomEvent("registro:exitoso", { bubbles: true }));
                } else {
                    setTimeout(() => {
                        window.location.href = "login.html";
                    }, 2000);
                }
            } else {
                if (mensajeP) {
                    mensajeP.dataset.tipo = "error";
                    mensajeP.style.color = "#ff6b6b";
                }
            }

        } catch (error) {
            console.error("Error al registrar el asociado:", error);
            if (mensajeP) {
                mensajeP.textContent = "Ocurrió un error al comunicarse con el servidor.";
                mensajeP.dataset.tipo = "error";
                mensajeP.style.color = "#ff6b6b";
            }
        } finally {
            if (btnGuardar) btnGuardar.disabled = false;
        }
    });
});
