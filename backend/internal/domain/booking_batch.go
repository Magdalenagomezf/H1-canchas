package domain

import "time"

// BookingBatch agrupa un conjunto de bookings creados juntos siguiendo un
// patrón de fechas: un turno fijo semanal para un profesor, o un bloqueo
// de mantenimiento en un rango de días. Cada booking generado queda
// referenciado por bookings.batch_id, lo que permite cancelar toda la
// serie de una sola vez en lugar de una por una.
type BookingBatch struct {
	ID        int64     `db:"id"`
	Type      string    `db:"type"`
	SpaceID   *int64    `db:"space_id"` // nil when the batch targets a type of space (SpaceType)
	SlotID    *int64    `db:"slot_id"` // nil = todos los turnos activos del espacio (solo maintenance)
	Weekday   *int      `db:"weekday"` // 0=domingo .. 6=sábado, solo recurring_teacher
	StartDate time.Time `db:"start_date"`
	EndDate   time.Time `db:"end_date"`
	Reason    string    `db:"reason"`
	CreatedBy int64     `db:"created_by"`
	Status    string    `db:"status"`
	CreatedAt time.Time `db:"created_at"`

	// Batches by type: the system assigns the space of each date.
	SpaceType *string `db:"space_type"`
	StartTime *string `db:"start_time"` // "HH:MM:SS"; nil = every slot of the day (only maintenance)
	EndTime   *string `db:"end_time"`
	AllSpaces bool    `db:"all_spaces"` // maintenance: block every space of the type instead of one
}

const (
	BatchTypeRecurringTeacher = "recurring_teacher"
	BatchTypeMaintenance      = "maintenance"

	BatchStatusActive    = "active"
	BatchStatusCancelled = "cancelled"
)
