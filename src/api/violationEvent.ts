import request from '../utils/request'
import type { ViolationEvent, PageResult } from '../types'

export const violationEventApi = {
  list: () => request.get<ViolationEvent[]>('/violation-events'),
  
  page: (data: any) => request.post<PageResult<ViolationEvent>>('/violation-events/page', data),
  
  getById: (id: number) => request.get<ViolationEvent>(`/violation-events/${id}`),
  
  create: (data: any) => request.post('/violation-events', data),
  
  update: (id: number, data: any) => request.put(`/violation-events/${id}`, data),
  
  delete: (id: number) => request.delete(`/violation-events/${id}`),
}
