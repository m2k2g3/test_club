<?php

require_once __DIR__ . '/../config/conexion.php';

class Pago
{
    private PDO $conexion;

    public function __construct(?PDO $conexion = null)
    {
        if ($conexion !== null) {
            $this->conexion = $conexion;
        } else {
            $conexionBD = new Conexion();
            $this->conexion = $conexionBD->conectar();
        }
    }

    public function registrar(float $valorCuota, string $fechaPago, int $idPrestamo): int
    {
        if ($valorCuota <= 0) {
            throw new Exception("El valor de la cuota debe ser mayor que cero");
        }

        $prestamo = $this->obtenerPrestamo($idPrestamo);
        if (!$prestamo) {
            throw new Exception("No existe un préstamo con ese código");
        }

        $sql = "INSERT INTO pagos_cuotas (valorCuota, fechaPago, idPrestamo)
                VALUES (:valorCuota, :fechaPago, :idPrestamo)";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([
            ":valorCuota" => $valorCuota,
            ":fechaPago"  => $fechaPago,
            ":idPrestamo" => $idPrestamo
        ]);

        return (int)$this->conexion->lastInsertId();
    }

    public function listar(?int $idPrestamo = null, ?int $idAsociado = null): array
    {
        $sql = "SELECT pc.idPago, pc.valorCuota, pc.fechaPago, pc.idPrestamo,
                       p.valorPrestamo, a.documento, a.nombres, a.apellidos
                FROM pagos_cuotas pc
                INNER JOIN prestamos p ON pc.idPrestamo = p.idPrestamo
                INNER JOIN asociados a ON p.idAsociado = a.idAsociado";
        $condiciones = [];
        $parametros = [];
        if ($idPrestamo !== null) {
            $condiciones[] = "pc.idPrestamo = :idPrestamo";
            $parametros[":idPrestamo"] = $idPrestamo;
        }
        if ($idAsociado !== null) {
            $condiciones[] = "p.idAsociado = :idAsociado";
            $parametros[":idAsociado"] = $idAsociado;
        }
        if ($condiciones) {
            $sql .= " WHERE " . implode(" AND ", $condiciones);
        }
        $sql .= " ORDER BY pc.fechaPago DESC, pc.idPago DESC";

        $consulta = $this->conexion->prepare($sql);
        $consulta->execute($parametros);
        return $consulta->fetchAll();
    }

    public function obtenerPrestamo(int $idPrestamo): ?array
    {
        $sql = "SELECT p.idPrestamo, p.valorPrestamo, p.idAsociado, a.documento, a.nombres, a.apellidos
                FROM prestamos p
                INNER JOIN asociados a ON p.idAsociado = a.idAsociado
                WHERE p.idPrestamo = :idPrestamo";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([":idPrestamo" => $idPrestamo]);
        $fila = $consulta->fetch();
        return $fila ?: null;
    }
}
