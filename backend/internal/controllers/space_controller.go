package controllers

import (
	"context"
	"errors"
	"net/http"
	"strconv"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/dto"
	"H1-canchas/internal/service"

	"github.com/gin-gonic/gin"
)

type spaceServiceI interface {
	Create(ctx context.Context, name, spaceType string, description *string, pricePerSlot *float64) (int64, error)
	GetAll(ctx context.Context) ([]domain.Space, error)
	GetTypes(ctx context.Context) ([]string, error)
	GetByID(ctx context.Context, id int64) (*domain.Space, error)
	GetSlots(ctx context.Context, spaceID int64, date string) ([]domain.SpaceSlot, error)
	CreateSlot(ctx context.Context, spaceID int64, label string, description *string, startTime, endTime *string) (int64, error)
	Update(ctx context.Context, id int64, name string, description *string, pricePerSlot *float64) error
	SetTypePrice(ctx context.Context, spaceType string, price float64) error
	Deactivate(ctx context.Context, id int64) error
	HardDelete(ctx context.Context, id int64) error
}

type SpaceController struct {
	spaceService spaceServiceI
}

func NewSpaceController(spaceService spaceServiceI) *SpaceController {
	return &SpaceController{spaceService: spaceService}
}
func (h *SpaceController) Create(c *gin.Context) {
	var req dto.CreateSpaceRequest

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "datos inválidos: " + err.Error()})
		return
	}

	id, err := h.spaceService.Create(
		c.Request.Context(),
		req.Name,
		req.Type,
		req.Description,
		req.PricePerSlot,
	)

	if err != nil {
		if errors.Is(err, service.ErrSpaceNameRequired) ||
			errors.Is(err, service.ErrInvalidSpaceType) ||
			errors.Is(err, service.ErrInvalidSpacePrice) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		if errors.Is(err, service.ErrTypePriceDiffers) {
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
			return
		}
		respondInternalError(c, err)
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"id":      id,
		"message": "espacio creado correctamente",
	})
}

// GetAll godoc
// GET /spaces
func (h *SpaceController) GetAll(c *gin.Context) {
	spaces, err := h.spaceService.GetAll(c.Request.Context())
	if err != nil {
		respondInternalError(c, err)
		return
	}

	// Convertimos domain → DTO antes de responder
	response := make([]dto.SpaceResponse, len(spaces))
	for i, s := range spaces {
		response[i] = toSpaceResponse(s)
	}

	c.JSON(http.StatusOK, response)
}

// GetTypes godoc
// GET /space-types
func (h *SpaceController) GetTypes(c *gin.Context) {
	types, err := h.spaceService.GetTypes(c.Request.Context())
	if err != nil {
		respondInternalError(c, err)
		return
	}
	c.JSON(http.StatusOK, types)
}

// GetByID godoc
// GET /spaces/:id
func (h *SpaceController) GetByID(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id inválido"})
		return
	}

	space, err := h.spaceService.GetByID(c.Request.Context(), id)
	if err != nil {
		if errors.Is(err, service.ErrInvalidSpaceID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		if errors.Is(err, service.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "espacio no encontrado"})
			return
		}

		respondInternalError(c, err)
		return
	}

	c.JSON(http.StatusOK, toSpaceResponse(*space))
}

// GetSlots godoc
// GET /spaces/:id/slots?date=YYYY-MM-DD
func (h *SpaceController) GetSlots(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id inválido"})
		return
	}

	date := c.Query("date")
	slots, err := h.spaceService.GetSlots(c.Request.Context(), id, date)
	if err != nil {
		if errors.Is(err, service.ErrInvalidSpaceID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		if errors.Is(err, service.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "espacio no encontrado"})
			return
		}
		respondInternalError(c, err)
		return
	}

	response := make([]dto.SlotResponse, len(slots))
	for i, s := range slots {
		response[i] = toSlotResponse(s)
	}

	c.JSON(http.StatusOK, response)
}
// CreateSlot godoc — POST /spaces/:id/slots
func (h *SpaceController) CreateSlot(c *gin.Context) {
	spaceID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || spaceID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id inválido"})
		return
	}

	var req dto.CreateSlotRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "datos inválidos: " + err.Error()})
		return
	}

	id, err := h.spaceService.CreateSlot(c.Request.Context(), spaceID, req.Label, req.Description, req.StartTime, req.EndTime)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidSpaceID),
			errors.Is(err, service.ErrSlotLabelRequired):
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		case errors.Is(err, service.ErrNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "espacio no encontrado"})
		default:
			respondInternalError(c, err)
		}
		return
	}

	c.JSON(http.StatusCreated, gin.H{"id": id})
}

// Update godoc — PUT /spaces/:id
func (h *SpaceController) Update(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id inválido"})
		return
	}

	var req dto.UpdateSpaceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "datos inválidos: " + err.Error()})
		return
	}

	err = h.spaceService.Update(c.Request.Context(), id, req.Name, req.Description, req.PricePerSlot)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidSpaceID),
			errors.Is(err, service.ErrSpaceNameRequired),
			errors.Is(err, service.ErrInvalidSpacePrice):
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		case errors.Is(err, service.ErrTypePriceDiffers):
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		case errors.Is(err, service.ErrNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "espacio no encontrado"})
		default:
			respondInternalError(c, err)
		}
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "espacio actualizado"})
}

func (h *SpaceController) Deactivate(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id inválido"})
		return
	}

	err = h.spaceService.Deactivate(c.Request.Context(), id)
	if err != nil {
		if errors.Is(err, service.ErrInvalidSpaceID) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		if errors.Is(err, service.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "espacio no encontrado"})
			return
		}

		respondInternalError(c, err)
		return
	}

	c.Status(http.StatusNoContent)
}

// HardDelete godoc — DELETE /admin/spaces/:id
func (h *SpaceController) HardDelete(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id inválido"})
		return
	}

	if err := h.spaceService.HardDelete(c.Request.Context(), id); err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidSpaceID):
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		case errors.Is(err, service.ErrNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "espacio no encontrado"})
		case errors.Is(err, service.ErrSpaceHasBookings):
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		default:
			respondInternalError(c, err)
		}
		return
	}

	c.Status(http.StatusNoContent)
}

// toSpaceResponse convierte domain.Space → dto.SpaceResponse.
// Es privada porque solo la usa este controller.
func toSpaceResponse(s domain.Space) dto.SpaceResponse {
	return dto.SpaceResponse{
		ID:           s.ID,
		Name:         s.Name,
		Type:         s.Type,
		Description:  s.Description,
		PricePerSlot: s.PricePerSlot,
		CreatedAt:    s.CreatedAt,
	}
}

// toSlotResponse convierte domain.SpaceSlot → dto.SlotResponse.
func toSlotResponse(s domain.SpaceSlot) dto.SlotResponse {
	return dto.SlotResponse{
		ID:          s.ID,
		Label:       s.Label,
		Description: s.Description,
		StartTime:   s.StartTime,
		EndTime:     s.EndTime,
		Available:   s.Available,
	}
}

// SetTypePrice godoc — PUT /prices/:type
// One price for all the spaces of a type; bookings already made keep theirs.
func (h *SpaceController) SetTypePrice(c *gin.Context) {
	var req dto.SetTypePriceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "datos inválidos: " + err.Error()})
		return
	}

	err := h.spaceService.SetTypePrice(c.Request.Context(), c.Param("type"), req.PricePerSlot)
	switch {
	case err == nil:
		c.JSON(http.StatusOK, gin.H{"message": "precio actualizado"})
	case errors.Is(err, service.ErrInvalidSpaceType), errors.Is(err, service.ErrInvalidSpacePrice):
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
	case errors.Is(err, service.ErrNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": "no hay espacios de ese tipo"})
	default:
		respondInternalError(c, err)
	}
}
