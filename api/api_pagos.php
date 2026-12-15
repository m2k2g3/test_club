<?php
session_start();
header("Content-Type: application/json; charset=UTF-8");

require_once __DIR__ . "/../models/Pago.php";

function leerDatos(): array
{
    $datos = json_decode(file_get_contents("php://input"), true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($datos)) {
        http_response_code(400);
        throw new Exception("Error al decodificar JSON: " . json_last_error_msg());
    }
    return $datos;
}

try {
    if (!isset($_SESSION["email"], $_SESSION["rol"])) {
        http_response_code(401);
        throw new Exception("Inicie sesión para registrar pagos");
    }

    $metodo = $_SERVER["REQUEST_METHOD"];
    if (!in_array($metodo, ["GET", "POST"], true)) {
        http_response_code(405);
        throw new Exception("Método HTTP no permitido");
    }

    $pago = new Pago();

    if ($metodo === "GET") {
        $rol = (string)$_SESSION["rol"];
        $idAsociado = $rol === "admin" ? null : (int)($_SESSION["idAsociado"] ?? 0);
        if ($idAsociado !== null && $idAsociado <= 0) {
            http_response_code(403);
            throw new Exception("No se pudo identificar al asociado");
        }
        $idPrestamo = null;
        if (isset($_GET["idPrestamo"]) && $_GET["idPrestamo"] !== "") {
            $idPrestamo = filter_var($_GET["idPrestamo"], FILTER_VALIDATE_INT, ["options" => ["min_range" => 1]]);
            if ($idPrestamo === false) {
                http_response_code(400);
                throw new Exception("Código de préstamo no válido");
            }
        }
        echo json_encode(["success" => true, "pagos" => $pago->listar($idPrestamo, $idAsociado)]);
        return;
    }

    $datos = leerDatos();
    $idPrestamo = filter_var($datos["idPrestamo"] ?? null, FILTER_VALIDATE_INT, ["options" => ["min_range" => 1]]);
    $valor = filter_var($datos["valorCuota"] ?? null, FILTER_VALIDATE_FLOAT);
    $fecha = is_string($datos["fechaPago"] ?? null) ? substr($datos["fechaPago"], 0, 10) : "";
    $fechaObj = DateTime::createFromFormat("!Y-m-d", $fecha);

    if ($idPrestamo === false || $valor === false || !$fechaObj || $fechaObj->format("Y-m-d") !== $fecha) {
        http_response_code(400);
        throw new Exception("Ingrese el código del préstamo, el valor de la cuota y la fecha de pago");
    }

    $idPrestamoValido = (int)$idPrestamo;
    if ($_SESSION["rol"] !== "admin") {
        $idAsociado = filter_var(
            $_SESSION["idAsociado"] ?? null,
            FILTER_VALIDATE_INT,
            ["options" => ["min_range" => 1]]
        );
        if ($idAsociado === false) {
            http_response_code(403);
            throw new Exception("No se pudo identificar al asociado");
        }

        $prestamo = $pago->obtenerPrestamo($idPrestamoValido);
        if (!$prestamo || (int)$prestamo["idAsociado"] !== (int)$idAsociado) {
            http_response_code(403);
            throw new Exception("Solo puedes registrar pagos de tus propios préstamos");
        }
    }

    $idPago = $pago->registrar((float)$valor, $fecha, $idPrestamoValido);
    http_response_code(201);
    echo json_encode([
        "success" => true,
        "idPago"  => $idPago,
        "mensaje" => "Cuota registrada con el recibo " . $idPago . ".",
        "message" => "Cuota registrada con el recibo " . $idPago . "."
    ]);
} catch (DomainException $e) {
    http_response_code(409);
    echo json_encode([
        "success" => false,
        "message" => $e->getMessage(),
        "mensaje" => $e->getMessage()
    ]);
} catch (PDOException $e) {
    error_log("api_pagos.php: " . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "message" => "Error en la base de datos",
        "mensaje" => "Error en la base de datos"
    ]);
} catch (Throwable $e) {
    if (http_response_code() === 200) {
        http_response_code(500);
    }
    echo json_encode([
        "success" => false,
        "message" => $e->getMessage(),
        "mensaje" => $e->getMessage()
    ]);
}
