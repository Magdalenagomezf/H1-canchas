package domain

import "errors"

// Repositories return these sentinels when an INSERT or UPDATE hits a unique
// index, so services can map concurrent duplicates to their own domain errors.
var (
	ErrDuplicateEmail     = errors.New("duplicate email")
	ErrDuplicatePhone     = errors.New("duplicate phone")
	ErrDuplicateGoogleSub = errors.New("duplicate google sub")
	// The space already has an active booking for that slot and date.
	ErrDuplicateBooking = errors.New("duplicate active booking")
)
