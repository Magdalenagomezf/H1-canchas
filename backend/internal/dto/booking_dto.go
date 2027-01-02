package dto

import (
	"time"

	"H1-canchas/internal/domain"
)

// CreateBookingRequest representa lo que manda un customer desde la web.
// El usuario no manda customer_user_id ni created_by porque eso sale del JWT.
// Pide un tipo de espacio y un horario (TypeSlotFields); el sistema asigna el espacio.
type CreateBookingRequest struct {
	TypeSlotFields
	BookingDate string `json:"booking_date" binding:"required"` // formato: "2026-06-15"
}

// CreateManualBookingRequest representa una reserva cargada por recepcionista/admin.
// En este caso el cliente puede no tener cuenta, por eso se piden nombre y teléfono.
type CreateManualBookingRequest struct {
	TypeSlotFields
	BookingDate   string `json:"booking_date" binding:"required"` // formato: "2026-06-15"`
	CustomerName  string `json:"customer_name" binding:"required"`
	CustomerPhone string `json:"customer_phone" binding:"required"`
}

type BookingDetailResponse struct {
	ID          int64     `json:"id"`
	BookingDate string    `json:"booking_date"`
	Status      string    `json:"status"`
	TotalPrice  float64   `json:"total_price"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`

	DepositAmount float64    `json:"deposit_amount"`
	DepositStatus string     `json:"deposit_status"`
	DepositMethod *string    `json:"deposit_method,omitempty"`
	ExpiresAt     *time.Time `json:"expires_at,omitempty"`
	BalanceAmount float64    `json:"balance_amount"`
	BalanceStatus string     `json:"balance_status"`
	BalanceMethod *string    `json:"balance_method,omitempty"`

	Space    SpaceInfo    `json:"space"`
	Slot     SlotInfo     `json:"slot"`
	Customer CustomerInfo `json:"customer"`
	Batch    *BatchInfo   `json:"batch,omitempty"`
}

// BatchInfo identifica que una reserva pertenece a un turno fijo (profesor)
// o a un bloqueo de mantenimiento, en vez de ser una reserva puntual.
type BatchInfo struct {
	ID     int64  `json:"id"`
	Type   string `json:"type"`
	Reason string `json:"reason"`
}

// SpaceInfo has only the type for a customer, and for a batch made by type.
type SpaceInfo struct {
	ID   int64  `json:"id,omitempty"`
	Name string `json:"name,omitempty"`
	Type string `json:"type"`
}

// SlotInfo has no id for a customer: each slot belongs to one space.
type SlotInfo struct {
	ID        int64   `json:"id,omitempty"`
	Label     string  `json:"label"`
	StartTime *string `json:"start_time,omitempty"`
	EndTime   *string `json:"end_time,omitempty"`
}

type CustomerInfo struct {
	UserID   *int64 `json:"user_id,omitempty"`
	Name     string `json:"name"`
	Phone    string `json:"phone"`
	IsManual bool   `json:"is_manual"`
}

func FromBookingDetail(b domain.BookingDetail) BookingDetailResponse {
	customer := CustomerInfo{
		UserID:   b.CustomerUserID,
		IsManual: b.CustomerUserID == nil,
	}

	if b.CustomerUserID != nil {
		// reserva de usuario registrado — usamos datos de la tabla users
		if b.CustomerUserName != nil {
			customer.Name = *b.CustomerUserName
		}
		if b.CustomerUserPhone != nil {
			customer.Phone = *b.CustomerUserPhone
		}
	} else {
		// reserva manual — usamos los campos del booking
		if b.CustomerName != nil {
			customer.Name = *b.CustomerName
		}
		if b.CustomerPhone != nil {
			customer.Phone = *b.CustomerPhone
		}
	}

	var batch *BatchInfo
	if b.BatchID != nil {
		batch = &BatchInfo{ID: *b.BatchID}
		if b.BatchType != nil {
			batch.Type = *b.BatchType
		}
		if b.BatchReason != nil {
			batch.Reason = *b.BatchReason
		}
	}

	return BookingDetailResponse{
		ID:            b.ID,
		BookingDate:   b.BookingDate.Format("2006-01-02"),
		Status:        b.Status,
		TotalPrice:    b.TotalPrice,
		CreatedAt:     b.CreatedAt,
		UpdatedAt:     b.UpdatedAt,
		DepositAmount: b.DepositAmount,
		DepositStatus: b.DepositStatus,
		DepositMethod: b.DepositMethod,
		ExpiresAt:     b.ExpiresAt,
		BalanceAmount: b.BalanceAmount,
		BalanceStatus: b.BalanceStatus,
		BalanceMethod: b.BalanceMethod,
		Space: SpaceInfo{
			ID:   b.SpaceID,
			Name: b.SpaceName,
			Type: b.SpaceType,
		},
		Slot: SlotInfo{
			ID:        b.SlotID,
			Label:     b.SlotLabel,
			StartTime: b.SlotStartTime,
			EndTime:   b.SlotEndTime,
		},
		Customer: customer,
		Batch:    batch,
	}
}

// BookingDetailFor is the booking as a role gets it. Only staff are told which
// space the system assigned.
func BookingDetailFor(role string, b domain.BookingDetail) BookingDetailResponse {
	resp := FromBookingDetail(b)
	if role != domain.RoleReceptionist && role != domain.RoleAdmin {
		resp.Space = SpaceInfo{Type: resp.Space.Type}
		resp.Slot.ID = 0
	}
	return resp
}
