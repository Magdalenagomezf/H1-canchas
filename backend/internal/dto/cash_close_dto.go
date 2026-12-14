package dto

import (
	"time"

	"H1-canchas/internal/domain"
)

// CloseDayRequest is what the staff sends to close a day.
type CloseDayRequest struct {
	Date        string   `json:"date" binding:"required"`
	CountedCash *float64 `json:"counted_cash" binding:"required"`
	Notes       *string  `json:"notes,omitempty"`
}

type MethodTotalDTO struct {
	Method string  `json:"method"`
	Total  float64 `json:"total"`
	Count  int     `json:"count"`
}

type CashCloseDTO struct {
	ExpectedCash        float64   `json:"expected_cash"`
	ExpectedTransfer    float64   `json:"expected_transfer"`
	ExpectedPosnet      float64   `json:"expected_posnet"`
	ExpectedMercadoPago float64   `json:"expected_mercado_pago"`
	CountedCash         float64   `json:"counted_cash"`
	CashDifference      float64   `json:"cash_difference"`
	Notes               *string   `json:"notes"`
	ClosedBy            int64     `json:"closed_by"`
	ClosedByName        string    `json:"closed_by_name"`
	ClosedAt            time.Time `json:"closed_at"`
	// Corrections are the admin changes after the close, oldest first.
	Corrections []CorrectionDTO `json:"corrections"`
}

// CashDayDTO is one day of the cash close. Close is null while the day is open.
type CashDayDTO struct {
	Date   string           `json:"date"`
	Totals []MethodTotalDTO `json:"totals"`
	Close  *CashCloseDTO    `json:"close"`
}

func ToCashDayDTO(date string, totals []domain.MethodTotal, close *domain.CashClose, corrections []domain.CashCloseCorrection, difference float64) CashDayDTO {
	out := CashDayDTO{Date: date, Totals: make([]MethodTotalDTO, 0, len(totals))}
	for _, t := range totals {
		out.Totals = append(out.Totals, MethodTotalDTO{Method: t.Method, Total: t.Total, Count: t.Count})
	}
	if close != nil {
		out.Close = &CashCloseDTO{
			ExpectedCash:        close.ExpectedCash,
			ExpectedTransfer:    close.ExpectedTransfer,
			ExpectedPosnet:      close.ExpectedPosnet,
			ExpectedMercadoPago: close.ExpectedMercadoPago,
			CountedCash:         close.CountedCash,
			CashDifference:      difference,
			Notes:               close.Notes,
			ClosedBy:            close.ClosedBy,
			ClosedByName:        close.ClosedByName,
			ClosedAt:            close.ClosedAt,
			Corrections:         toCorrectionDTOs(corrections),
		}
	}
	return out
}

// RecountRequest is the admin correction of a closed day's counted cash.
type RecountRequest struct {
	Date        string   `json:"date" binding:"required"`
	CountedCash *float64 `json:"counted_cash" binding:"required"`
	Reason      string   `json:"reason"`
}

type CloseAmountsDTO struct {
	ExpectedCash        float64 `json:"expected_cash"`
	ExpectedTransfer    float64 `json:"expected_transfer"`
	ExpectedPosnet      float64 `json:"expected_posnet"`
	ExpectedMercadoPago float64 `json:"expected_mercado_pago"`
	CountedCash         float64 `json:"counted_cash"`
}

type CorrectionDTO struct {
	Kind            string          `json:"kind"`
	BookingID       *int64          `json:"booking_id"`
	Detail          string          `json:"detail"`
	Reason          string          `json:"reason"`
	Before          CloseAmountsDTO `json:"before"`
	After           CloseAmountsDTO `json:"after"`
	CorrectedBy     int64           `json:"corrected_by"`
	CorrectedByName string          `json:"corrected_by_name"`
	CorrectedAt     time.Time       `json:"corrected_at"`
}

func toCloseAmountsDTO(a domain.CloseAmounts) CloseAmountsDTO {
	return CloseAmountsDTO(a)
}

func toCorrectionDTOs(cs []domain.CashCloseCorrection) []CorrectionDTO {
	out := make([]CorrectionDTO, 0, len(cs))
	for _, c := range cs {
		out = append(out, CorrectionDTO{
			Kind:            c.Kind,
			BookingID:       c.BookingID,
			Detail:          c.Detail,
			Reason:          c.Reason,
			Before:          toCloseAmountsDTO(c.Before),
			After:           toCloseAmountsDTO(c.After),
			CorrectedBy:     c.CorrectedBy,
			CorrectedByName: c.CorrectedByName,
			CorrectedAt:     c.CorrectedAt,
		})
	}
	return out
}
