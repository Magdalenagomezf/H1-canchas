package service

import (
	"context"
	"math"
	"strings"
	"time"
	"unicode/utf8"

	"H1-canchas/internal/domain"
)

const maxCloseNotesChars = 500

// CashCloseRepo is what the cash close needs from storage.
type CashCloseRepo interface {
	TotalsByMethod(ctx context.Context, day string) ([]domain.MethodTotal, error)
	GetByDate(ctx context.Context, day string) (*domain.CashClose, error)
	Create(ctx context.Context, c *domain.CashClose) (bool, error)
}

// closeMethods are the payment methods of the close, in the order they are shown.
var closeMethods = []string{
	domain.PaymentMethodCash,
	domain.PaymentMethodTransfer,
	domain.PaymentMethodPosnet,
	domain.PaymentMethodMercadoPago,
}

// CashDay is a day of the cash close: what came in by method (live, from
// the ledger) and the close, if the day was already closed.
type CashDay struct {
	Date   string
	Totals []domain.MethodTotal
	Close  *domain.CashClose
}

type CashCloseService struct {
	repo  CashCloseRepo
	today func() time.Time
}

func NewCashCloseService(repo CashCloseRepo) *CashCloseService {
	return &CashCloseService{repo: repo, today: argToday}
}

// CashDifference is counted minus expected cash: negative means money is missing.
func CashDifference(c *domain.CashClose) float64 {
	return roundCents(c.CountedCash - c.ExpectedCash)
}

func roundCents(v float64) float64 {
	return math.Round(v*100) / 100
}

// GetDay returns the day (YYYY-MM-DD, Argentina time) with its totals by
// method, always the four methods, and its close if there is one.
func (s *CashCloseService) GetDay(ctx context.Context, day string) (*CashDay, error) {
	if _, err := s.parseDay(day); err != nil {
		return nil, err
	}

	totals, err := s.totals(ctx, day)
	if err != nil {
		return nil, err
	}

	close, err := s.repo.GetByDate(ctx, day)
	if err != nil {
		return nil, err
	}

	return &CashDay{Date: day, Totals: totals, Close: close}, nil
}

// Close closes day with the cash the staff member counted. The expected
// amounts are taken from the ledger at this moment and stored with the close.
func (s *CashCloseService) Close(ctx context.Context, day string, countedCash float64, notes *string, closedBy int64) (*CashDay, error) {
	date, err := s.parseDay(day)
	if err != nil {
		return nil, err
	}
	if date.After(s.today()) {
		return nil, ErrCloseDateInFuture
	}
	if countedCash < 0 || math.IsNaN(countedCash) || math.IsInf(countedCash, 0) {
		return nil, ErrInvalidCountedCash
	}
	notes, err = normalizeCloseNotes(notes)
	if err != nil {
		return nil, err
	}

	totals, err := s.totals(ctx, day)
	if err != nil {
		return nil, err
	}

	c := &domain.CashClose{
		CloseDate:   date,
		CountedCash: roundCents(countedCash),
		Notes:       notes,
		ClosedBy:    closedBy,
	}
	for _, t := range totals {
		switch t.Method {
		case domain.PaymentMethodCash:
			c.ExpectedCash = t.Total
		case domain.PaymentMethodTransfer:
			c.ExpectedTransfer = t.Total
		case domain.PaymentMethodPosnet:
			c.ExpectedPosnet = t.Total
		case domain.PaymentMethodMercadoPago:
			c.ExpectedMercadoPago = t.Total
		}
	}

	created, err := s.repo.Create(ctx, c)
	if err != nil {
		return nil, err
	}
	if !created {
		return nil, ErrDayAlreadyClosed
	}

	return s.GetDay(ctx, day)
}

func (s *CashCloseService) parseDay(day string) (time.Time, error) {
	date, err := time.Parse("2006-01-02", day)
	if err != nil {
		return time.Time{}, ErrInvalidCloseDate
	}
	return date, nil
}

// totals returns the four close methods in order, with zero for a method
// that had no payments.
func (s *CashCloseService) totals(ctx context.Context, day string) ([]domain.MethodTotal, error) {
	rows, err := s.repo.TotalsByMethod(ctx, day)
	if err != nil {
		return nil, err
	}

	byMethod := make(map[string]domain.MethodTotal, len(rows))
	for _, r := range rows {
		byMethod[r.Method] = r
	}

	totals := make([]domain.MethodTotal, 0, len(closeMethods))
	for _, m := range closeMethods {
		t := byMethod[m]
		t.Method = m
		t.Total = roundCents(t.Total)
		totals = append(totals, t)
	}
	return totals, nil
}

func normalizeCloseNotes(notes *string) (*string, error) {
	if notes == nil {
		return nil, nil
	}
	trimmed := strings.TrimSpace(*notes)
	if trimmed == "" {
		return nil, nil
	}
	if utf8.RuneCountInString(trimmed) > maxCloseNotesChars {
		return nil, ErrCloseNotesTooLong
	}
	return &trimmed, nil
}
