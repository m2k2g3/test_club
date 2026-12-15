<?php

function validarClaveRegistro(
    string $clave,
    ?string $confirmarClave = null,
    bool $requerida = true
): void {
    if ($clave === "" && ($confirmarClave === null || $confirmarClave === "") && !$requerida) {
        return;
    }

    if (mb_strlen($clave) < 8) {
        http_response_code(400);
        throw new Exception("La contraseña debe tener al menos 8 caracteres.");
    }

    $reglas = [
        '/[A-Z]/'         => "La contraseña debe incluir al menos una letra mayúscula.",
        '/[a-z]/'         => "La contraseña debe incluir al menos una letra minúscula.",
        '/\d/'            => "La contraseña debe incluir al menos un número.",
        '/[@$!%*?&_\-#]/' => "La contraseña debe incluir al menos un carácter especial."
    ];

    foreach ($reglas as $patron => $mensaje) {
        if (!preg_match($patron, $clave)) {
            http_response_code(400);
            throw new Exception($mensaje);
        }
    }

    if ($confirmarClave !== null && $clave !== $confirmarClave) {
        http_response_code(400);
        throw new Exception("Las contraseñas no coinciden.");
    }
}
