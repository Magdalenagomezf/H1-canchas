package dto

import "H1-canchas/internal/domain"

// Values of CreateMaintenanceBlockRequest.Scope.
const (
	BlockScopeOne = "one"
	BlockScopeAll = "all"
)

// TypeSlotFields asks for a type of space and a time, and lets the system
// assign the space. Times are "HH:MM" or "HH:MM:SS".
type TypeSlotFields struct {
	SpaceType string `json:"space_type"`
	StartTime string `json:"start_time"`
	EndTime   string `json:"end_time"`
}

// ByType says whether the request is by type of space.
func (f TypeSlotFields) ByType() bool { return f.SpaceType != "" }

func (f TypeSlotFields) TypeSlot() domain.TypeSlot {
	return domain.TypeSlot{SpaceType: f.SpaceType, StartTime: f.StartTime, EndTime: f.EndTime}
}

// TypeAvailabilityResponse is the day of a type of space. It never says how
// many spaces there are or how many are left. PricePerSlot is null when the
// type has no slots.
type TypeAvailabilityResponse struct {
	SpaceType    string                     `json:"space_type"`
	Date         string                     `json:"date"`
	PricePerSlot *float64                   `json:"price_per_slot"`
	Slots        []TypeSlotAvailabilityInfo `json:"slots"`
}

type TypeSlotAvailabilityInfo struct {
	Label     string `json:"label"`
	StartTime string `json:"start_time"`
	EndTime   string `json:"end_time"`
	Available bool   `json:"available"`
}

func FromTypeAvailability(spaceType, date string, a domain.TypeAvailability) TypeAvailabilityResponse {
	slots := make([]TypeSlotAvailabilityInfo, len(a.Slots))
	for i, s := range a.Slots {
		slots[i] = TypeSlotAvailabilityInfo{Label: s.Label, StartTime: s.StartTime, EndTime: s.EndTime, Available: s.Available}
	}
	return TypeAvailabilityResponse{SpaceType: spaceType, Date: date, PricePerSlot: a.PricePerSlot, Slots: slots}
}
