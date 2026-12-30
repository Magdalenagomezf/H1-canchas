package controllers

import (
	"net/http"

	"H1-canchas/internal/dto"

	"github.com/gin-gonic/gin"
)

// checkTarget makes sure a request says what it books in exactly one way: a
// type of space, or one space (with its slot when slotRequired). On a mistake
// it answers 400 and returns false.
func checkTarget(c *gin.Context, spaceID int64, slotID *int64, slotRequired bool, f dto.TypeSlotFields) bool {
	hasSlot := slotID != nil && *slotID != 0
	msg := ""
	switch {
	case f.ByType() && (spaceID != 0 || hasSlot):
		msg = "mandá space_type o space_id, no los dos"
	case !f.ByType() && (f.StartTime != "" || f.EndTime != ""):
		msg = "falta space_type"
	case !f.ByType() && (spaceID == 0 || (slotRequired && !hasSlot)):
		msg = "falta el espacio o el turno"
	}
	if msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "payload inválido: " + msg})
		return false
	}
	return true
}
