package controllers

import (
	"context"
	"errors"
	"net/http"

	"H1-canchas/internal/dto"
	"H1-canchas/internal/service"

	"github.com/gin-gonic/gin"
)

type cashCloseServiceI interface {
	GetDay(ctx context.Context, day string) (*service.CashDay, error)
	Close(ctx context.Context, day string, countedCash float64, notes *string, closedBy int64) (*service.CashDay, error)
	Recount(ctx context.Context, day string, countedCash float64, reason string, adminID int64) (*service.CashDay, error)
}

type CashCloseController struct {
	service cashCloseServiceI
}

func NewCashCloseController(s cashCloseServiceI) *CashCloseController {
	return &CashCloseController{service: s}
}

// GetDay godoc — GET /admin/cash-close?date=YYYY-MM-DD
func (h *CashCloseController) GetDay(c *gin.Context) {
	day, err := h.service.GetDay(c.Request.Context(), c.Query("date"))
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, toCashDayDTO(day))
}

// Close godoc — POST /admin/cash-close
func (h *CashCloseController) Close(c *gin.Context) {
	var req dto.CloseDayRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "payload inválido: " + err.Error()})
		return
	}

	closedBy := c.GetInt64("user_id")
	day, err := h.service.Close(c.Request.Context(), req.Date, *req.CountedCash, req.Notes, closedBy)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusCreated, toCashDayDTO(day))
}

// Recount godoc — PATCH /admin/cash-close (admin only)
func (h *CashCloseController) Recount(c *gin.Context) {
	var req dto.RecountRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "payload inválido: " + err.Error()})
		return
	}

	day, err := h.service.Recount(c.Request.Context(), req.Date, *req.CountedCash, req.Reason, c.GetInt64("user_id"))
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, toCashDayDTO(day))
}

func toCashDayDTO(day *service.CashDay) dto.CashDayDTO {
	var difference float64
	if day.Close != nil {
		difference = service.CashDifference(day.Close)
	}
	return dto.ToCashDayDTO(day.Date, day.Totals, day.Close, day.Corrections, day.Voids, difference)
}

func (h *CashCloseController) handleError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, service.ErrInvalidCloseDate),
		errors.Is(err, service.ErrCloseDateInFuture),
		errors.Is(err, service.ErrInvalidCountedCash),
		errors.Is(err, service.ErrCloseNotesTooLong),
		errors.Is(err, service.ErrCorrectionReasonTooLong):
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})

	case errors.Is(err, service.ErrCorrectionReasonRequired):
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "code": "correction_reason_required"})

	case errors.Is(err, service.ErrNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": "ese día no está cerrado"})

	case errors.Is(err, service.ErrDayAlreadyClosed):
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})

	default:
		c.JSON(http.StatusInternalServerError, gin.H{"error": "error interno"})
	}
}
