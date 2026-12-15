package domain

import "time"

// MethodTotal is what came in through one payment method on a day.
type MethodTotal struct {
	Method string  `db:"method"`
	Total  float64 `db:"total"`
	Count  int     `db:"count"`
}

// CashClose is the close of one calendar day (Argentina time) for the whole
// venue. Expected* are a snapshot taken when the day was closed.
type CashClose struct {
	ID                  int64     `db:"id"`
	CloseDate           time.Time `db:"close_date"`
	ExpectedCash        float64   `db:"expected_cash"`
	ExpectedTransfer    float64   `db:"expected_transfer"`
	ExpectedPosnet      float64   `db:"expected_posnet"`
	ExpectedMercadoPago float64   `db:"expected_mercado_pago"`
	CountedCash         float64   `db:"counted_cash"`
	Notes               *string   `db:"notes"`
	ClosedBy            int64     `db:"closed_by"`
	ClosedByName        string    `db:"closed_by_name"`
	ClosedAt            time.Time `db:"closed_at"`
}

// Kinds of admin correction of a closed day.
const (
	CorrectionKindCollect = "collect"
	CorrectionKindUndo    = "undo"
	CorrectionKindRecount = "recount"
)

// CloseAmounts are the amounts of a close, before or after a correction.
type CloseAmounts struct {
	ExpectedCash        float64 `json:"expected_cash"`
	ExpectedTransfer    float64 `json:"expected_transfer"`
	ExpectedPosnet      float64 `json:"expected_posnet"`
	ExpectedMercadoPago float64 `json:"expected_mercado_pago"`
	CountedCash         float64 `json:"counted_cash"`
}

// CashCloseCorrection is one admin change to a closed day: what changed,
// who, when and why.
type CashCloseCorrection struct {
	ID              int64
	CloseID         int64
	Kind            string
	BookingID       *int64
	Detail          string
	Reason          string
	Before          CloseAmounts
	After           CloseAmounts
	CorrectedBy     int64
	CorrectedByName string
	CorrectedAt     time.Time
}

// CashVoid is a manual collect an admin voided: it no longer counts in the
// cash of the day it had been paid on, and it shows who voided it and why.
type CashVoid struct {
	BookingID    int64
	Kind         string
	Method       string
	Amount       float64
	CustomerName string
	Reason       string
	VoidedBy     int64
	VoidedByName string
	VoidedAt     time.Time
}
