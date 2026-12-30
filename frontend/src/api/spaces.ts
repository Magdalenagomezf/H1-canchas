import apiClient from './client';
import type { Space, SpaceType } from '../types';

/** What can be booked, for everyone. It never says how many spaces there are. */
export const getSpaceTypes = (): Promise<SpaceType[]> =>
  apiClient.get<SpaceType[]>('/space-types').then((r) => r.data);

/** The spaces with their names, only for staff. */
export const getSpaces = (): Promise<Space[]> =>
  apiClient.get<Space[]>('/spaces').then((r) => r.data);

export interface CreateSpacePayload {
  name: string;
  type: SpaceType;
  description?: string;
  price_per_slot?: number; // only for the first space of its type: the others cost the same
}

export const createSpace = (payload: CreateSpacePayload): Promise<Space> =>
  apiClient.post<Space>('/spaces', payload).then((r) => r.data);

export interface UpdateSpacePayload {
  name: string;
  description?: string;
}

export const updateSpace = (id: number, payload: UpdateSpacePayload): Promise<void> =>
  apiClient.put(`/spaces/${id}`, payload).then(() => undefined);

/** Changes the price of all the spaces of a type, for new bookings only. */
export const setTypePrice = (type: SpaceType, price: number): Promise<void> =>
  apiClient.put(`/prices/${type}`, { price_per_slot: price }).then(() => undefined);

export const deleteSpace = (id: number): Promise<void> =>
  apiClient.delete(`/admin/spaces/${id}`).then(() => undefined);
