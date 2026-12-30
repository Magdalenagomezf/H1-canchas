import apiClient from './client';
import type { SpaceType, TypeAvailability } from '../types';

/** The times of a type of space on a day. It never says which spaces or how many. */
export const getAvailability = (type: SpaceType, date: string): Promise<TypeAvailability> =>
  apiClient.get<TypeAvailability>('/availability', { params: { type, date } }).then((r) => r.data);
