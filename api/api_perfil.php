<?php
session_start();
header("Content-Type: application/json; charset=UTF-8");

require_once __DIR__ . "/../models/Asociado.php";
require_once __DIR__ . "/validacion_clave.php";

function leerDatosPerfil(): array
{
    $datos = json_decode(file_get_contents("php://input"), true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($datos)) {
        http_response_code(400);
        throw new Exception("Error al decodificar JSON: " . json_last_error_msg());
    }
    return $datos;
}

function validarTextoPerfil($valor, string $campo, int $max): string
{
    if (!is_string($valor) || trim($valor) === "" || mb_strlen(trim($valor)) > $max) {
        http_response_code(400);
        throw new Exception("El campo $campo es obligatorio y no puede superar $max caracteres");
    }
    return trim($valor);
}

function validarDatosPerfil(array $datos): array
{
    $documento = trim((string)($datos["documento"] ?? ""));
    if (!preg_match('/^\d{5,15}$/', $documento)) {
        http_response_code(400);
        throw new Exception("El documento debe tener entre 5 y 15 dígitos");
    }

    $fecha = $datos["fechaNacimiento"] ?? null;
    $fechaObj = is_string($fecha) ? DateTime::createFromFormat("!Y-m-d", $fecha) : false;
    if (!$fechaObj || $fechaObj->format("Y-m-d") !== $fecha || $fechaObj > new DateTime("today")) {
        http_response_code(400);
        throw new Exception("Ingrese una fecha de nacimiento válida");
    }

    $genero = $datos["genero"] ?? null;
    if (!in_array($genero, ["Masculino", "Femenino", "Otro"], true)) {
        http_response_code(400);
        throw new Exception("Seleccione un género válido");
    }

    $email = trim((string)($datos["email"] ?? ""));
    $emailConfirmar = trim((string)($datos["email-confirmar"] ?? ""));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 100) {
        http_response_code(400);
        throw new Exception("Ingrese un correo electrónico válido");
    }
    if ($emailConfirmar === "" || strcasecmp($email, $emailConfirmar) !== 0) {
        http_response_code(400);
        throw new Exception("Los correos electrónicos no coinciden");
    }

    $telefono = preg_replace('/[\s-]/', '', (string)($datos["telefono"] ?? ""));
    if (!preg_match('/^\+?\d{7,15}$/', $telefono)) {
        http_response_code(400);
        throw new Exception("Ingrese un teléfono válido (7 a 15 dígitos)");
    }

    $clave = (string)($datos["clave"] ?? "");
    $claveConfirmar = (string)($datos["clave-confirmar"] ?? "");
    validarClaveRegistro($clave, $claveConfirmar, false);

    return [
        "documento"           => $documento,
        "nombres"             => validarTextoPerfil($datos["nombres"] ?? null, "nombres", 60),
        "apellidos"           => validarTextoPerfil($datos["apellidos"] ?? null, "apellidos", 60),
        "fechaNacimiento"     => $fechaObj->format("Y-m-d"),
        "genero"              => $genero,
        "direccionResidencia" => validarTextoPerfil($datos["direccionResidencia"] ?? null, "dirección", 100),
        "ciudad"              => validarTextoPerfil($datos["ciudad"] ?? null, "ciudad", 50),
        "telefono"            => $telefono,
        "email"               => $email,
        "clave"               => $clave
    ];
}

try {
    if (!isset($_SESSION["email"], $_SESSION["rol"], $_SESSION["idAsociado"])) {
        http_response_code(401);
        throw new Exception("Inicie sesión para gestionar su perfil");
    }

    $metodo = $_SERVER["REQUEST_METHOD"];
    if (!in_array($metodo, ["GET", "PUT"], true)) {
        http_response_code(405);
        throw new Exception("Método HTTP no permitido");
    }

    $idAsociado = (int)$_SESSION["idAsociado"];
    if ($idAsociado <= 0) {
        http_response_code(403);
        throw new Exception("No se pudo identificar al asociado");
    }

    $modelo = new Asociado();
    $perfil = $modelo->obtenerPorId($idAsociado);
    if (!$perfil) {
        http_response_code(404);
        throw new Exception("No se encontró el perfil");
    }

    if ($metodo === "GET") {
        echo json_encode([
            "success" => true,
            "perfil"  => $perfil
        ]);
        return;
    }

    $datos = validarDatosPerfil(leerDatosPerfil());
    $datos["idAsociado"] = $idAsociado;
    $datos["rol"] = (string)$_SESSION["rol"];

    if (!$modelo->actualizar($datos)) {
        http_response_code(500);
        throw new Exception("No se pudo actualizar el perfil");
    }

    $_SESSION["email"] = $datos["email"];
    $_SESSION["documento"] = $datos["documento"];

    echo json_encode([
        "success" => true,
        "mensaje" => "Perfil actualizado correctamente.",
        "perfil"  => $modelo->obtenerPorId($idAsociado)
    ]);
} catch (PDOException $e) {
    error_log("api_perfil.php: " . $e->getMessage());
    $codigoDB = (int)($e->errorInfo[1] ?? 0);
    if ($codigoDB === 1062) {
        http_response_code(409);
        $mensaje = "Ya existe un asociado con ese documento o correo";
    } else {
        http_response_code(500);
        $mensaje = "Error en la base de datos";
    }
    echo json_encode(["success" => false, "mensaje" => $mensaje, "message" => $mensaje]);
} catch (Throwable $e) {
    if (http_response_code() === 200) {
        http_response_code(500);
    }
    echo json_encode([
        "success" => false,
        "mensaje" => $e->getMessage(),
        "message" => $e->getMessage()
    ]);
}
