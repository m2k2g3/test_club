function validarClaveRegistro(clave, confirmarClave = null, requerida = true) {
    if (!clave && !confirmarClave && !requerida) return null;

    const reglas = [
        { ok: clave.length >= 8, msg: "La contraseña debe tener al menos 8 caracteres." },
        { ok: /[a-z]/.test(clave), msg: "La contraseña debe incluir al menos una letra minúscula." },
        { ok: /[A-Z]/.test(clave), msg: "La contraseña debe incluir al menos una letra mayúscula." },
        { ok: /[0-9]/.test(clave), msg: "La contraseña debe incluir al menos un número." },
        {
            ok: /[@$!%*?&_\-#]/.test(clave),
            msg: "La contraseña debe incluir al menos un carácter especial (@$!%*?&-_#)."
        },
        {
            ok: confirmarClave === null || clave === confirmarClave,
            msg: "Las contraseñas no coinciden."
        }
    ];

    return reglas.find((regla) => !regla.ok)?.msg || null;
}
