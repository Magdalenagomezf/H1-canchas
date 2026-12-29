-- Recurring lessons and maintenance blocks can target a type of space and a
-- time instead of one specific space and slot: the system assigns the space
-- of each date. Existing batches keep their space_id.
BEGIN;

ALTER TABLE booking_batches
    ALTER COLUMN space_id DROP NOT NULL,
    ADD COLUMN space_type VARCHAR(50) NULL,
    ADD COLUMN start_time TIME NULL,
    ADD COLUMN end_time TIME NULL,
    -- Only for blocks by type: true blocks every space of the type, false blocks one.
    ADD COLUMN all_spaces BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE booking_batches
    -- Exactly one target: a space or a type of space.
    ADD CONSTRAINT booking_batches_target_check
        CHECK ((space_id IS NULL) <> (space_type IS NULL)),
    -- No times means every slot of the day.
    ADD CONSTRAINT booking_batches_times_check
        CHECK ((start_time IS NULL) = (end_time IS NULL)),
    ADD CONSTRAINT booking_batches_type_only_fields_check
        CHECK (space_type IS NOT NULL OR (start_time IS NULL AND NOT all_spaces));

COMMIT;
