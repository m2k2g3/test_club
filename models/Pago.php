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
            throw new DomainException("El valor de la cuota debe ser mayor que cero");
        }

        $prestamo = $this->obtenerPrestamo($idPrestamo);
        if (!$prestamo) {
            throw new DomainException("No existe un préstamo con ese código");
        }

        $consultaPagos = $this->conexion->prepare(
            "SELECT COALESCE(SUM(valorCuota), 0) FROM pagos_cuotas WHERE idPrestamo = :idPrestamo"
        );
        $consultaPagos->execute([":idPrestamo" => $idPrestamo]);
        $totalAbonado = (float)$consultaPagos->fetchColumn();

        $valor = (float)$prestamo["valorPrestamo"];
        $tasa = (float)$prestamo["tasaInteres"] / 100;
        $cuotas = max(1, (int)$prestamo["numeroCuotas"]);
        $totalEstimado = $tasa > 0
            ? $valor * ($tasa * pow(1 + $tasa, $cuotas)) /
                (pow(1 + $tasa, $cuotas) - 1) * $cuotas
            : $valor;
        $saldo = max(0, round($totalEstimado) - $totalAbonado);

        if ($saldo <= 0) {
            throw new DomainException("Este préstamo ya está pagado");
        }
        if ($valorCuota > $saldo) {
            throw new DomainException(
                "El abono excede el saldo actual: $" . number_format($saldo, 2)
            );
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
        $sql = "SELECT p.idPrestamo, p.valorPrestamo, p.tasaInteres, p.numeroCuotas,
                       p.idAsociado, a.documento, a.nombres, a.apellidos
                FROM prestamos p
                INNER JOIN asociados a ON p.idAsociado = a.idAsociado
                WHERE p.idPrestamo = :idPrestamo";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([":idPrestamo" => $idPrestamo]);
        $fila = $consulta->fetch();
        return $fila ?: null;
    }
}
