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
}

// CashDayDTO is one day of the cash close. Close is null while the day is open.
type CashDayDTO struct {
	Date   string           `json:"date"`
	Totals []MethodTotalDTO `json:"totals"`
	Close  *CashCloseDTO    `json:"close"`
}

func ToCashDayDTO(date string, totals []domain.MethodTotal, close *domain.CashClose, difference float64) CashDayDTO {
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
		}
	}
	return out
}
