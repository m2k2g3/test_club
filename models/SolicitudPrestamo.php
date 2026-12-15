<?php

require_once __DIR__ . '/../config/conexion.php';

class SolicitudPrestamo
{
    private PDO $conexion;

    public function __construct(?PDO $conexion = null)
    {
        $this->conexion = $conexion ?? (new Conexion())->conectar();
        $this->crearTabla();
    }

    private function crearTabla(): void
    {
        $sql = "CREATE TABLE IF NOT EXISTS solicitudes_prestamos (
                    idSolicitud INT NOT NULL AUTO_INCREMENT,
                    idAsociado INT NOT NULL,
                    valorSolicitado DECIMAL(12,2) NOT NULL,
                    numeroCuotas INT NOT NULL,
                    mensaje VARCHAR(255) NOT NULL DEFAULT '',
                    estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
                    fechaSolicitud TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (idSolicitud),
                    INDEX idx_solicitudes_asociado (idAsociado)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
        $this->conexion->exec($sql);
    }

    public function registrar(int $idAsociado, float $valor, int $cuotas, string $mensaje): int
    {
        $sql = "INSERT INTO solicitudes_prestamos
                    (idAsociado, valorSolicitado, numeroCuotas, mensaje)
                VALUES (:idAsociado, :valor, :cuotas, :mensaje)";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([
            ':idAsociado' => $idAsociado,
            ':valor'      => $valor,
            ':cuotas'     => $cuotas,
            ':mensaje'    => $mensaje
        ]);
        return (int)$this->conexion->lastInsertId();
    }

    public function listar(?int $idAsociado = null): array
    {
        $sql = "SELECT s.idSolicitud, s.idAsociado, s.valorSolicitado, s.numeroCuotas,
                       s.mensaje, s.estado, s.fechaSolicitud,
                       a.documento, a.nombres, a.apellidos
                FROM solicitudes_prestamos s
                INNER JOIN asociados a ON s.idAsociado = a.idAsociado";
        $parametros = [];
        if ($idAsociado !== null) {
            $sql .= " WHERE s.idAsociado = :idAsociado";
            $parametros[':idAsociado'] = $idAsociado;
        }
        $sql .= " ORDER BY s.fechaSolicitud DESC, s.idSolicitud DESC";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute($parametros);
        return $consulta->fetchAll();
    }
}
