package service

import (
	"context"
	"fmt"
	"math"

	"H1-canchas/internal/domain"
)

// All the spaces of a type cost the same (business decision), so the price is
// set for the whole type and never for a single space.

// SetTypePrice changes the price of every active space of a type. Bookings
// already made keep the price they were made at.
func (s *SpaceService) SetTypePrice(ctx context.Context, spaceType string, price float64) error {
	if !isValidSpaceType(spaceType) {
		return ErrInvalidSpaceType
	}
	if !isValidPrice(price) {
		return ErrInvalidSpacePrice
	}
	found, err := s.repo.SetTypePrice(ctx, spaceType, price)
	if err != nil {
		return fmt.Errorf("SpaceService.SetTypePrice: %w", err)
	}
	if !found {
		return ErrNotFound
	}
	return nil
}

// priceForSpace returns the price a new space of the type must have. The first
// space of a type sets it; the others may leave it out, and a different one is
// rejected instead of being ignored.
func (s *SpaceService) priceForSpace(ctx context.Context, spaceType string, price *float64) (float64, error) {
	if price != nil && !isValidPrice(*price) {
		return 0, ErrInvalidSpacePrice
	}
	current, err := s.repo.GetTypePrice(ctx, spaceType)
	if err != nil {
		return 0, fmt.Errorf("SpaceService.priceForSpace: %w", err)
	}
	switch {
	case current == nil && price == nil:
		return 0, ErrInvalidSpacePrice
	case current == nil:
		return *price, nil
	case price != nil && !samePrice(*price, *current):
		return 0, ErrTypePriceDiffers
	}
	return *current, nil
}

// checkPriceUnchanged rejects editing a space with another price. Sending back
// the price the space has is always fine, even if its type has mixed prices.
func (s *SpaceService) checkPriceUnchanged(ctx context.Context, space *domain.Space, price *float64) error {
	if price == nil || (isValidPrice(*price) && samePrice(*price, space.PricePerSlot)) {
		return nil
	}
	_, err := s.priceForSpace(ctx, space.Type, price)
	return err
}

func cents(price float64) float64 { return math.Round(price * 100) }

// samePrice compares in cents, as the database keeps the prices.
func samePrice(a, b float64) bool { return cents(a) == cents(b) }

// isValidPrice: a positive price once rounded to cents.
func isValidPrice(price float64) bool { return cents(price) > 0 }
