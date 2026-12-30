package domain

import "time"

// TypeSlot is a time in a type of space ("pádel from 18 to 19"), without
// saying which space: the system assigns one. Times are "HH:MM:SS".
type TypeSlot struct {
	SpaceType string
	StartTime string
	EndTime   string
}

// TypeSlotAvailability says whether a time can still be booked in some space
// of a type. It never says how many are left.
type TypeSlotAvailability struct {
	Label     string `db:"label"`
	StartTime string `db:"start_time"`
	EndTime   string `db:"end_time"`
	Available bool   `db:"available"`
}

// TypeAvailability is the day of a type of space. PricePerSlot is nil when no
// active space of the type has slots.
type TypeAvailability struct {
	PricePerSlot *float64
	Slots        []TypeSlotAvailability
}

// TypeBatchBookings is what a batch by type books on each of its dates.
type TypeBatchBookings struct {
	Dates         []time.Time
	CustomerName  string
	CustomerPhone string
	TotalPrice    float64
	DepositAmount float64
	BalanceAmount float64
}
